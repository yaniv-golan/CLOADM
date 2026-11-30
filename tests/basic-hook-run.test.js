// Exercise the public RAM transfers via the interpreter and numbered line lookup.
const assert = require('node:assert/strict');
const { Basic } = require('./basic/harness.js');
const { rom } = require('../tools/build-basic.js').buildBasic();
const target = 0x6200;
const ops = [0x7E, 0xBD, 0x16]; // JMP, JSR, LBRA
let passed = 0;
function machine() {
  const b = new Basic(rom);
  assert.ok(b.waitOk());
  b.type('10 PRINT 1\n');
  b.run(10);
  return b;
}
function transfer(slot, op) {
  const dst = op === 0x16 ? target - slot - 3 : target;
  return [op, dst >> 8, dst & 255];
}
function stop(b, slot, op) {
  b.m.ram.set([0x1A, 0x50, 0x20, 0xFE], target);
  b.m.ram.set(transfer(slot, op), slot);
}
function reached(b, slot, op) {
  assert.ok(b.until(() => b.m.cpu.pc === target + 2, { limit: 400 }), slot.toString(16));
  if (op === 0xBD) assert.equal(b.m.read(b.m.cpu.s) * 256 + b.m.read(b.m.cpu.s + 1), slot + 3);
  passed++;
}
for (const slot of [0x173, 0x176, 0x194]) {
  for (const op of ops) {
    const b = machine();
    b.type('RUN 10'); // plant after the command's echo
    stop(b, slot, op);
    b.type('\n');
    reached(b, slot, op);
    assert.deepEqual([b.m.cpu.a, b.m.cpu.b], [0, 10]);
  }
}
{
  const b = machine(), r = b.m.ram;
  b.type('300 PRINT "OTHER"\n');
  b.run(10);
  // Each hook increments its own cell and returns. The second replaces the
  // line number with 300. The third records this D before the line lookup.
  const routines = [
    [0x173, 0x6300, [0x7C, 0x64, 0, 0x39]],
    [0x176, 0x6310, [0x7C, 0x64, 1, 0xCC, 1, 44, 0x39]],
    [0x194, 0x6320, [0x7C, 0x64, 2, 0xFD, 0x64, 3, 0x39]],
  ];
  for (const [slot, addr, body] of routines) {
    r.set([0x7E, addr >> 8, addr & 255], slot);
    r.set(body, addr);
  }
  b.type('RUN 10\n');
  assert.ok(b.waitOk());
  assert.deepEqual([...r.slice(0x6400, 0x6405)], [1, 1, 1, 1, 44]);
  assert.ok(b.screen().includes('OTHER'));
  passed++;
}
{
  const b = machine();
  for (const [index, slot] of [0x173, 0x176, 0x194].entries()) {
    const sub = 0x6300 + 4 * index;
    b.m.ram.set([0x7E, sub >> 8, sub & 255], slot);
    b.m.ram.set([0x7C, 0x64, index, 0x39], sub);
  }
  b.type('RUN\n');
  assert.ok(b.waitOk());
  assert.deepEqual([...b.m.ram.slice(0x6400, 0x6403)], [1, 1, 1]);
  passed++;
}
console.log(`${passed}/${passed} passed`);
