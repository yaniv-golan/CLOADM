const assert = require('node:assert/strict');
const { AY8910 } = require('../js/chips/ay8910.js');
const ym = (options) => new AY8910({ type: 'ym2149', ...options });
const reg = (chip, r, v) => { chip.addressW(r); chip.dataW(v); };
const out = new Float32Array(3);

// MAME 0.264 ay8910.cpp:618-635,819-854. Independent nodal solution:
// Vout/Vs = Rload_parallel_down / (Rload_parallel_down + Rup_parallel_ladder).
const resistors = [103350,73770,52657,37586,32125,27458,24269,21451,18447,15864,14009,12371,
  10506,8922,7787,6796,5689,4763,4095,3521,2909,2403,2043,1737,1397,1123,925,762,578,438,332,251];
function expected(levels) {
  const ground = 1 / (1 / 1000 + 1 / 801);
  const volts = levels.map(r => ground / (ground + 630 * r / (630 + r)));
  return volts.map(v => Math.fround(0.5 * (v - volts[0]) / (volts.at(-1) - volts[0]) - 0.125));
}
const fixed = expected(resistors.filter((_, i) => i % 2 === 1));
const envelope = expected(resistors);
const a = ym();
reg(a, 7, 63);
for (let v = 0; v < 16; v++) {
  reg(a, 8, v);
  assert.equal(a.step(out)[0], fixed[v], 'fixed volume ' + v);
}
// Period two holds each level for two ticks, so the first step after the shape
// write can observe the initial zero level. Exercise both turnarounds.
reg(a, 8, 16); reg(a, 11, 2); reg(a, 13, 14);
for (let t = 1; t <= 128; t++) {
  const index = Math.floor(t / 2) % 64;
  assert.equal(a.step(out)[0], envelope[index < 32 ? index : 63 - index], 'triangle tick ' + t);
}
for (const [chip, rate] of [[ym(), 223721], [ym({ pin26Low: false }), 447443], [new AY8910(), 447443]]) {
  assert.equal(chip.sampleRate(3579545), rate);
  reg(chip, 0, 5); reg(chip, 7, 62); reg(chip, 8, 15);
  const rising = [];
  let last = 0;
  for (let i = 0; i < 100; i++) {
    const v = chip.step(out)[0];
    if (v > last) rising.push(i);
    last = v;
  }
  assert.equal(rising.length, 10);
  assert.equal(rising[9] - rising[0], 90);
}
reg(a, 0, 13); reg(a, 6, 7); reg(a, 7, 0); reg(a, 9, 14);
for (let i = 0; i < 297; i++) a.step(out);
const b = ym();
const saved = JSON.parse(JSON.stringify(a.saveState()));
b.loadState(saved);
const other = new Float32Array(3);
for (let i = 0; i < 1024; i++) assert.deepEqual(a.step(out), b.step(other));
assert.throws(() => new AY8910().loadState(saved), /type/);
assert.throws(() => ym({ output: 'single' }), /output/);
reg(a, 14, 0x43); a.addressW(14); assert.equal(a.dataR(), 0x43);
reg(a, 15, 0x69); a.addressW(15); assert.equal(a.dataR(), 0x69);
console.log('all YM2149 checks passed');
