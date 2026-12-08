// A binary namefile can request gaps even when its data overwrites the public gap flag.
const assert = require('node:assert/strict');
const { boot, Emu, insert, tok } = require('./basic/basic-cassette-lib.js');

const start = 0x012E, end = 0x02D8; // Include CFGAP and the cassette buffer, below the direct command.
function makeTape(payload) {
  const tape = Emu.buildCas([{ name: 'GAPS', type: 'binary', load: start, exec: start, data: payload }]);
  const header = Emu.casBlocks(tape).next().value;
  assert.deepEqual(Array.from(header.data.slice(8, 11)), [2, 0, 0]);
  tape[header.start + 3 + 10] = 0xFF; // $3C, type, length, then namefile byte 10.
  tape[header.end - 1] = (tape[header.end - 1] + 0xFF) & 0xFF;
  const blocks = [...Emu.casBlocks(tape)];
  assert.deepEqual(blocks.map(b => [b.type, b.data.length, b.ok]),
    [[0, 15, true], [1, 255, true], [1, payload.length - 255, true], [255, 0, true]]);
  return tape;
}

function checkLoad(value) {
  const reader = boot(), m = reader.m;
  // Keep live interrupt vectors and RAM hooks intact. The remainder is distinct across blocks.
  const payload = m.ram.slice(start, end);
  payload[0] = value;
  for (let address = tok('BLKBUF'); address < end; address++) {
    payload[address - start] = (address * 73 + 29) & 255;
  }
  insert(reader, makeTape(payload));

  const type = tok('CBTYP'), stored = [], stops = [];
  let motorOn = m.deck.motor;
  const removeWrite = m.busTaps.addWriteTap({ start, end: end - 1 }, (address, byte) => {
    if (m.ram[type] === 1 && address === start + stored.length) stored.push(byte);
  });
  const removeMotor = m.busTaps.addWriteTap({ start: 0xFF21, end: 0xFF21 }, (_, byte) => {
    const on = !!(byte & 8);
    if (motorOn && !on) stops.push([m.ram[type], stored.length]);
    motorOn = on;
  });
  reader.record();
  reader.type('CLOADM "GAPS"\n');
  const ok = reader.waitOk();
  removeWrite();
  removeMotor();
  const screen = reader.transcript();
  assert.ok(ok && screen.at(-1) === 'OK' && !screen.some(line => line.includes('ERROR')), JSON.stringify(screen));
  assert.deepEqual(stored, Array.from(payload), 'ordered destination writes');
  assert.deepEqual(m.ram.slice(start, end), payload, 'destination RAM at the prompt');
  // Distinguish the last data stop from the EOF stop at the same byte count.
  assert.deepEqual(stops, [[0, 0], [1, 255], [1, payload.length], [255, payload.length]],
    'one motor stop after the namefile, each data block, and EOF');
  console.log(`ok   $012E=$${value.toString(16).toUpperCase().padStart(2, '0')}, ${stored.length} bytes, stops=${JSON.stringify(stops)}`);
}

for (const value of [0, 0xB4, 0xFF]) checkLoad(value);
console.log('all gapped CLOADM checks passed');
