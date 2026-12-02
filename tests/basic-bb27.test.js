// The full motor timestamps are also compared by tests/basic/bb/bb27-check.cjs.
const assert = require('node:assert/strict');
const { buildBasic } = require('../tools/build-basic.js');
const { powers, power, readTape } = require('./basic/bb/bb27-check.cjs');
const cassette = require('./basic/bb/bb27-probes-real.json').programs[1];
const { rom } = buildBasic();
assert.deepEqual(powers(rom), power.readings);
for (const mode of ['damaged', 'control']) {
  const observed = readTape(rom, mode === 'damaged');
  assert.deepEqual(observed.screen, cassette[mode].screen);
  assert.deepEqual(observed.transcript, cassette[mode === 'damaged' ? 'transcriptDamaged' : 'transcriptControl']);
  assert.equal(observed.motor.length, cassette[mode].motor.length);
}
console.log('7/7 passed');
