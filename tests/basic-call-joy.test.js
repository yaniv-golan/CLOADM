// Call the public word from RAM. Measure from entry to RTS, excluding the
// caller's 12-cycle indirect JSR. Mask interrupts while counting cycles.
const assert = require('node:assert/strict');
const { Basic } = require('./basic/harness.js');
const { rom } = require('../tools/build-basic.js').buildBasic();
const b = new Basic(rom);
assert.ok(b.waitOk());
const m = b.m, c = m.cpu;
m.ram.set([0xAD, 0x9F, 0xA0, 0x0A], 0x6000);
for (const [i, axes] of [[0, 63, 19, 42], [63, 0, 42, 19], [0, 0, 0, 0], [63, 63, 63, 63]].entries()) {
  [m.joy[0][0], m.joy[0][1], m.joy[1][0], m.joy[1][1]] = axes;
  c.cc |= 0x50;
  c.s = 0x7000;
  c.jump(0x6000);
  c.step();
  let cycles = 0;
  while (c.pc !== 0x6004 && cycles < 10000) cycles += c.step();
  assert.deepEqual([...m.ram.slice(0x15A, 0x15E)], axes);
  assert.equal(cycles, i === 0 ? 9280 : 1220);
}
console.log('4/4 passed');
