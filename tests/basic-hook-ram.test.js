// The hook area is writable machine code. Force a BASIC cold start on a
// running machine so zero-initialized host RAM cannot hide a missing clear.
const assert = require('node:assert/strict');
const { Basic } = require('./basic/harness.js');
const { rom } = require('../tools/build-basic.js').buildBasic();
const b = new Basic(rom);
assert.ok(b.waitOk({ limit: 600 }));
const m = b.m, r = m.ram;
r.fill(0xA5, 0x100, 0x1B0);
r[0x71] = 0;
m.reset(false);
b.run(10);
const hooks = () => [...r.slice(0x15E, 0x1A9)];
assert.deepEqual(hooks(), Array(75).fill(0x39));
for (const a of [0x1AA, 0x1AD, 0x1AE, 0x1AF]) assert.equal(r[a], 0);
const planted = hooks();
for (let a = 0x15E; a < 0x1A9; a += 3) {
  r.set([0x7E, 0x60, 0], a);
  planted.splice(a - 0x15E, 3, 0x7E, 0x60, 0);
}
r[0x6000] = 0x39;
m.reset(false);
b.run(10);
assert.deepEqual(hooks(), planted);
b.type('PRINT USING "###.##";SQR(9):PRINT LEFT$("ABC",2)\n');
assert.ok(b.waitOk({ limit: 600 }));
assert.deepEqual(hooks(), planted);
console.log('3/3 passed');
