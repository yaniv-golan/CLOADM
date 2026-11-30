// Run the machine-code output call on each device. A transfer may take over
// permanently or return a replacement character and destination address.
const assert = require('node:assert/strict');
const { Basic } = require('./basic/harness.js');
const { rom } = require('../tools/build-basic.js').buildBasic();
const target = 0x6100, slot = 0x16A;
function start(dev, op, handler) {
  const b = new Basic(rom);
  assert.ok(b.waitOk());
  const m = b.m, r = m.ram, c = m.cpu;
  r[0x6F] = dev;
  r.set(handler, target);
  const addr = op === 0x16 ? target - slot - 3 : target;
  r.set([op, addr >> 8, addr & 255], slot);
  r.set([0xAD, 0x9F, 0xA0, 2, 0x20, 0xFE], 0x6000);
  c.cc |= 0x50;
  c.a = 65;
  c.b = 0x53;
  c.x = 0x7000;
  c.s = 0x7800;
  c.jump(0x6000);
  return m;
}
function until(m, pc) {
  for (let i = 0; i < 50000 && m.cpu.pc !== pc; i++) m.cpu.step();
  assert.equal(m.cpu.pc, pc);
}
for (const dev of [0, 254, 255]) {
  for (const op of [0x7E, 0xBD, 0x16]) {
    const m = start(dev, op, [0x20, 0xFE]);
    until(m, target);
    assert.equal(m.cpu.a, 65);
    if (dev === 0) assert.equal(m.cpu.x, m.read(0x88) * 256 + m.read(0x89));
    if (dev === 254) assert.equal(m.cpu.x, 0xFF20);
    if (dev === 255) assert.equal(m.cpu.x, 0x1DA);
    if (op === 0xBD) assert.equal(m.read(m.cpu.s) * 256 + m.read(m.cpu.s + 1), slot + 3);
  }
  const x = dev === 0 ? 0x480 : 0x6200;
  const m = start(dev, 0x7E, [0x86, 66, 0x8E, x >> 8, x & 255, 0x39]);
  const writes = [];
  m.busTaps.addWriteTap({ start: 0xFF02, end: 0xFF02 }, (_, v) => writes.push(v));
  until(m, 0x6004);
  assert.deepEqual([m.cpu.a, m.cpu.b, m.cpu.x], [65, 0x53, 0x7000]);
  if (dev === 254) assert.equal(writes.at(-1), 66);
  else assert.equal(m.ram[x], 66);
}
console.log('12/12 passed');
