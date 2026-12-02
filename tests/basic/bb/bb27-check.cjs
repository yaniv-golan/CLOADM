// Run directly to compare the clean-room image against both recorded probes.
const assert = require('node:assert/strict');
const { Basic, Emu, tapeDeck } = require('../harness.js');
const { buildBasic } = require('../../../tools/build-basic.js');
const [power, cassette] = require('./bb27-probes-real.json').programs;
const hex = n => '$' + n.toString(16).padStart(2, '0').toUpperCase();
function fresh(rom) {
  const b = new Basic(rom);
  assert.ok(b.cleanStart());
  b.record();
  return b;
}
function powers(rom) {
  return power.readings.map(({ line }) => {
    const b = fresh(rom), calls = [];
    b.m.addProbe(pc => {
      if (pc === 0x018e) calls.push({ a: hex(b.m.cpu.a), b: hex(b.m.cpu.b) });
    });
    b.type(line + '\n');
    assert.ok(b.waitOk());
    return { line, screen: b.screen(), calls };
  });
}
function readTape(rom, damaged) {
  const b = fresh(rom);
  const lines = Array.from({ length: 63 }, (_, i) => 'L' + String(i + 1).padStart(2, '0'));
  const data = Buffer.from([...lines, 'ZZ', 'M1', 'M2', 'M3', ''].join('\r'), 'ascii');
  const cas = Uint8Array.from(Emu.buildCas([{ name: 'D', type: 'data', ascii: true, data }]));
  assert.deepEqual([...Emu.casBlocks(cas)].map(k => [k.start, k.type, k.data.length, k.end]), cassette.file.blocks.map(k => [k.start, k.type, k.length, k.end]));
  if (damaged) {
    const { fileOffset, valueBefore, valueAfter } = cassette.file.damage;
    assert.equal(hex(cas[fileOffset]), valueBefore);
    cas[fileOffset] = parseInt(valueAfter.slice(1), 16);
  }
  assert.deepEqual([...Emu.casBlocks(cas)].map(k => k.ok), [true, true, !damaged, true]);
  const deck = tapeDeck(b);
  deck.mount(cas);
  for (const line of cassette.listing) {
    b.type(line + '\n');
    if (line !== 'RUN') b.run(10);
  }
  assert.ok(b.waitOk({ limit: 3000 }));
  b.run(250);
  return { screen: b.screen(), transcript: b.transcript(), motor: deck.summary('read').motor };
}
function checkTape(got, mode) {
  const ref = cassette[mode];
  assert.deepEqual(got.screen, ref.screen);
  assert.deepEqual(got.transcript, cassette[mode === 'control' ? 'transcriptControl' : 'transcriptDamaged']);
  assert.deepEqual(got.motor, ref.motor);
}
module.exports = { powers, power, readTape, checkTape };
if (require.main === module) {
  const { rom } = buildBasic();
  const observed = { powers: powers(rom), damaged: readTape(rom, true), control: readTape(rom, false) };
  console.log(JSON.stringify(observed));
  assert.deepEqual(observed.powers, power.readings);
  for (const mode of ['damaged', 'control']) {
    try {
      checkTape(observed[mode], mode);
      console.log(mode + ' cassette matched');
    } catch (error) {
      process.exitCode = 1;
      console.error(mode + ' cassette: ' + error.message);
    }
  }
}
