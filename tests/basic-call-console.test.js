// Machine code calls the console entries with sentinel registers and watches the PIA pins.
const assert = require('node:assert/strict');
const { Basic } = require('./basic/harness.js');
const { rom } = require('../tools/build-basic.js').buildBasic();
const b = new Basic(rom);
assert.ok(b.waitOk());
const m = b.m, c = m.cpu, r = m.ram;
function call(slot, a) {
  r.set([0xAD, 0x9F, 0xA0, slot], 0x6000);
  c.cc |= 0x50;
  c.a = a;
  c.b = 0x67;
  c.x = 0x7654;
  c.s = 0x7800;
  c.jump(0x6000);
  c.step();
  let cycles = 0;
  while (c.pc !== 0x6004 && cycles < 45000) cycles += c.step();
  assert.equal(c.pc, 0x6004);
  assert.deepEqual([c.b, c.x], [0x67, 0x7654]);
  return cycles;
}
call(0, 255);
assert.deepEqual([c.a, c.cc & 4], [0, 4]);
m.setKey('1', true);
call(0, 0);
assert.deepEqual([c.a, c.cc & 4], [49, 0]);
call(0, 255);
assert.deepEqual([c.a, c.cc & 4], [0, 4]);
m.setKey('1', false);
r[0x6F] = 254;
r[0x9C] = 12;
const writes = [];
m.busTaps.addWriteTap({ start: 0xFF20, end: 0xFF20 }, (_, v) => writes.push(v & 2));
for (const [ch, col] of [[65, 13], [66, 14], [13, 0]]) {
  writes.length = 0;
  call(2, ch);
  assert.equal(c.a, ch);
  assert.equal(r[0x9C], col);
  assert.deepEqual(writes, [2, 0]);
}
console.log('6/6 passed');
