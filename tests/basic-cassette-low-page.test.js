// CLOADM writes a three-block contiguous CSAVEM recording over RAM pages 1–3, including $012E.
// Only the assembled clean-room BASIC and the emulated cassette deck take part on either machine.
const assert = require('node:assert/strict');
const { boot, insert, record, sha, tok } = require('./basic/basic-cassette-lib.js');

const start = 0x0100, limit = 0x0340, tagAddress = 0x012E;
const hex = (v, width = 2) => '$' + v.toString(16).toUpperCase().padStart(width, '0');
const word = (a) => [a >> 8, a & 255];

function makeTape(payload, source) {
  const writer = boot();
  // CSAVEM constructs its header at $01DA and uses $012E while preparing it. For a native $0100
  // namefile, restore the source when the first data block begins (after the motor has masked IRQs,
  // before the guest computes its checksum). All three data blocks and their framing come from CSAVEM.
  let staged = false;
  if (source === start) {
    const type = tok('CBTYP');
    const remove = writer.m.busTaps.addWriteTap({ start: 0xFF21, end: 0xFF21 }, (_address, value) => {
      if ((value & 8) && writer.m.ram[type] === 1) {
        writer.m.ram.set(payload, start);
        staged = true;
        remove();
      }
    });
  } else writer.m.ram.set(payload, source);
  const h = (n) => '&H' + n.toString(16).toUpperCase();
  const tape = record(writer, `CSAVEM "LOW",${h(source)},${h(source + payload.length - 1)},${h(source)}`);
  const blocks = tape.blocks;
  assert.equal(staged, source === start);
  assert.equal(tape.bad, 0);
  assert.deepEqual(blocks.map((b) => [b.type, b.data.length, b.ok]),
    [[0, 15, true], [1, 255, true], [1, 255, true], [1, 66, true], [255, 0, true]]);
  assert.deepEqual([...blocks[0].data], [...Buffer.from('LOW     '), 2, 0, 0, ...word(source), ...word(source)]);
  assert.deepEqual([...blocks[1].data, ...blocks[2].data, ...blocks[3].data], [...payload]);
  return tape.bytes;
}

function mismatch(ram, payload) {
  if (!ram) return 'no snapshot';
  const i = payload.findIndex((v, j) => v !== ram[j]);
  return i < 0 ? 'all match' : `${hex(start + i, 4)} expected ${hex(payload[i])}, got ${hex(ram[i])}`;
}

function checkLoad(tag, source) {
  const reader = boot(), m = reader.m;
  // Retain the running ROM's own interrupt vectors, ROM hooks and editor state. Give the cassette
  // buffer and third block changing bytes. Keep the direct command area at $02DC..$030F blank so
  // BASIC finds the terminator when it returns from the cassette command.
  const payload = m.ram.slice(start, limit);
  for (let a = tok('BLKBUF'); a < limit; a++) {
    payload[a - start] = a >= 0x02DC && a < 0x0310 ? 0 : (a * 73 + 29) & 255;
  }
  payload[tagAddress - start] = tag;
  const tape = makeTape(payload, source);
  for (let a = 0x0310; a < limit; a++) m.ram[a] = payload[a - start] ^ 255;
  insert(reader, tape);

  const readBlock = tok('CRBLK'), type = tok('CBTYP');
  let stored = 0, tagSeen, afterData, atEof, returnPc, returnStack;
  let motorOn = m.deck.motor;
  const stops = [], postEof = [];
  const removeWrite = m.busTaps.addWriteTap({ start, end: limit - 1 }, (address, value, old) => {
    if (atEof && old !== value) postEof.push({ address, value });
    if (address !== start + stored || m.ram[type] !== 1) return;
    if (address === tagAddress) tagSeen = value;
    if (++stored === payload.length) afterData = m.ram.slice(start, limit);
  }, { old: true });
  const removeMotor = m.busTaps.addWriteTap({ start: 0xFF21, end: 0xFF21 }, (_address, value) => {
    const on = !!(value & 8);
    if (motorOn && !on && stored > 0 && stored < payload.length) stops.push(stored);
    motorOn = on;
  });
  // Snapshot at the return from the EOF read with the checksum Z flag set. Switching the motor off
  // then allows the field IRQ to change the TIMER bytes at $0112/$0113 before the next OK.
  const removeProbe = m.addProbe((pc) => {
    if (pc === readBlock) {
      const sp = m.cpu.s;
      returnPc = (m.ram[sp] << 8) | m.ram[sp + 1];
      returnStack = sp + 2;
    } else if (pc === returnPc && m.cpu.s === returnStack) {
      if (m.ram[type] === 0xFF && (m.cpu.cc & 4) && stored === payload.length) atEof = m.ram.slice(start, limit);
      returnPc = undefined;
    }
  });
  reader.record();
  reader.type((source === start ? 'CLOADM "LOW"' : 'CLOADM "LOW",&HD100') + '\n');
  const ok = reader.waitOk(), screen = reader.transcript();
  removeWrite(); removeMotor(); removeProbe();
  const dataCheck = mismatch(afterData, payload), eofCheck = mismatch(atEof, payload);
  console.log(`$012E=${hex(tag)}, namefile load=${hex(source, 4)}, effective=${hex(start, 4)}, block sizes=255+255+66, ` +
    `checksums OK, stored=${stored}/${payload.length}, tag written=${tagSeen === undefined ? 'none' : hex(tagSeen)}, ` +
    `inter-block motor stops=${JSON.stringify(stops)}, at last byte=${dataCheck}, at EOF=${eofCheck}, prompt=${ok}, ` +
    `screen=${JSON.stringify(screen)}, payload SHA-256=${sha(payload)}, CAS SHA-256=${sha(tape)}`);
  if (atEof) console.log(`Changed destination writes from EOF to prompt: ${postEof.map(({ address, value }) => hex(address, 4) + '=' + hex(value)).join(', ')}`);
  assert.equal(tagSeen, tag);
  assert.deepEqual(stops, [], 'contiguous file stopped its motor between data blocks');
  assert.equal(stored, payload.length);
  assert.equal(dataCheck, 'all match');
  assert.equal(eofCheck, 'all match');
  assert.ok(ok && screen.at(-1) === 'OK' && !screen.some((s) => s.includes('ERROR')));
  const timer = tok('TIMER');
  assert.ok(postEof.every(({ address }) => address === timer || address === timer + 1),
    'only the running TIMER may change in the destination between EOF and the prompt');
}

const cases = [[0x00, start], [0xB4, start], [0xFF, start], [0xB4, 0x3000]];
let passed = 0;
for (const [tag, source] of cases) {
  try {
    checkLoad(tag, source);
    passed++;
  } catch (e) {
    console.log(`FAIL $012E=${hex(tag)}: ${e.message}`);
  }
}
console.log(`\n${passed}/${cases.length} passed`);
process.exitCode = passed === cases.length ? 0 : 1;
