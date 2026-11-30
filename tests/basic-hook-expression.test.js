// Transfer before evaluating the expression at BASIC's text pointer. Stop in
// a RAM stub so preceding keyboard echo and the result display cannot count.
const assert = require('node:assert/strict');
const { Basic } = require('./basic/harness.js');
const { rom } = require('../tools/build-basic.js').buildBasic();
const slot = 0x18B, target = 0x6100;
for (const command of ['PRINT 3+4', 'PRINT 1/0', 'CSAVE "HOOK"', null]) {
  for (const op of [0x7E, 0xBD, 0x16]) {
    const b = new Basic(rom), m = b.m;
    assert.ok(b.waitOk());
    if (command) b.type(command);
    const addr = op === 0x16 ? target - slot - 3 : target;
    m.ram.set([0x1A, 0x50, 0x20, 0xFE], target);
    m.ram.set([op, addr >> 8, addr & 255], slot);
    if (command) b.type('\n');
    else m.reset(false);
    assert.ok(b.until(() => m.cpu.pc === target + 2, { limit: 100 }), command);
    if (op === 0xBD) assert.equal(m.read(m.cpu.s) * 256 + m.read(m.cpu.s + 1), slot + 3);
  }
}
console.log('12/12 passed');
