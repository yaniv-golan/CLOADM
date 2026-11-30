// A recorded graphics page survives a return to text. A one-bit mismatch must fail replay.
const { buildBasic } = require('../tools/build-basic.js');
const { runCase } = require('./basic/harness.js');
const { lintCase } = require('../tools/basic-bb/lint.js');
const { compare } = require('../tools/basic-bb/compare.js');
const assert = require('node:assert/strict');

const text = 'PMODE 4,1:PCLS\nPOKE 1536,129:POKE 7679,66\nPRINT "TEXT"\n#graphics-page before\nPOKE 7679,67\n#graphics-page after\n';
assert.deepEqual(lintCase(text), []);
assert.ok(lintCase('PCLEAR 1\n' + text).length);
assert.ok(lintCase('#graphics-page').length);
const result = runCase(buildBasic().rom, text);
assert.equal(result.status, 'ok');
assert.deepEqual(result.graphicsPages.map(p => p.name), ['before', 'after']);
const expected = Buffer.alloc(6144);
expected[0] = 129;
expected[6143] = 66;
assert.deepEqual(Buffer.from(result.graphicsPages[0].base64, 'base64'), expected);
expected[6143]++;
assert.deepEqual(Buffer.from(result.graphicsPages[1].base64, 'base64'), expected);

const record = pages => new Map([['page', { status: 'ok', transcript: [], graphicsPages: pages }]]);
const [before, after] = result.graphicsPages;
assert.equal(compare(record([before]), record([before])).same, 1);
for (const wrong of [[], [after], [{ ...after, name: before.name }], [{ ...before, name: 'wrong' }]]) {
  assert.deepEqual(compare(record([before]), record(wrong)).report, ['page: graphics pages differ']);
}
// A two-page record whose SECOND page differs must be reported: a comparison that skipped a later page
// (for instance by checking only the first, or only as many pages as it likes) would call this the same.
const flip = Buffer.from(after.base64, 'base64');
flip[100] ^= 1;
const afterFlipped = { ...after, base64: flip.toString('base64') };
assert.equal(compare(record([before, after]), record([before, after])).same, 1);
for (const wrong of [[before, afterFlipped], [before], [before, { ...after, name: 'wrong' }]]) {
  assert.deepEqual(compare(record([before, after]), record(wrong)).report, ['page: graphics pages differ']);
}
console.log('all passed');
