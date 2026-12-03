// The power readings, screens and transcripts are compared with the recorded probe. The motor intervals are pinned
// to our own readings, which differ from the recorded ones (docs/clean-room-basic.md section 12, an open deviation):
// the pin turns any change red, it does not say they match.
const assert = require('node:assert/strict');
const { buildBasic } = require('../tools/build-basic.js');
const { powers, power, readTape, cassette } = require('./basic/basic-bb27-lib.js');
const { rom } = buildBasic();
assert.deepEqual(powers(rom), power.readings);
const open = {
  damaged: [[0, 137.46], [137.52, 151.16], [342.41, 35.66]],
  control: [[0, 137.46], [137.52, 151.16], [342.41, 35.64], [380.65, 33.12]],
};
for (const [mode, intervals] of Object.entries(open)) {
  const observed = readTape(rom, mode === 'damaged');
  assert.deepEqual(observed.screen, cassette[mode].screen);
  assert.deepEqual(observed.transcript, cassette[mode === 'damaged' ? 'transcriptDamaged' : 'transcriptControl']);
  assert.deepEqual(observed.motor, intervals.map(([start, length]) => ({ start, length })));
}
// A TSTB takes the same branch for a fractional count but leaves A unchanged.
const mutant = buildBasic({ edit: (file, src) => file === 'mathfn.inc'
  ? src.replace(/(LDB +<FRACNZ[^\n]*\n +)SEX\b/, '$1TSTB') : src });
const altered = powers(mutant.rom);
assert.ok(altered.some((r, i) => r.calls[0].a !== power.readings[i].calls[0].a));
assert.deepEqual(altered.map(r => r.screen), power.readings.map(r => r.screen));
const count = power.readings.length + Object.keys(open).length + 1;
console.log(`${count}/${count} passed`);
