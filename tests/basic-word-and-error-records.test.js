// Replay recorded keyword boundaries and ?FC hook registers with the clean-room build.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { rom } = require('../tools/build-basic.js').buildBasic();
const { Basic, runCase } = require('./basic/harness.js');
const { compare } = require('../tools/basic-bb/compare.js');
const read = file => fs.readFileSync(path.join(__dirname, 'basic', file), 'utf8');
const records = read('bb/bb23-real.jsonl').trim().split('\n').map(JSON.parse);
for (const record of records) {
  const got = runCase(rom, read(`cases/${record.case}.bas`));
  const verdict = compare(new Map([[record.case, record]]), new Map([[record.case, { ...got, case: record.case }]]));
  assert.equal(verdict.same, 1, verdict.report.join('\n'));
}
// Read the reference columns, leaving historical measurements in the document intact.
const rows = [...read('fc/fc-018e.md').replaceAll('**', '').matchAll(/^\| `([^`]+)` \| (\d+) (\d+) \| [^|]* \| \?FC ERROR \|/gm)];
assert.equal(rows.length, 31);
for (const [, statement, a, registerB] of rows) {
  const b = new Basic(rom);
  assert.ok(b.waitOk());
  b.type('CLS\n');
  assert.ok(b.waitOk());
  const seen = [];
  b.m.addProbe(pc => { if (pc === 0x18E) seen.push([b.m.cpu.a, b.m.cpu.b]); });
  b.type(statement + '\n');
  assert.ok(b.waitOk());
  assert.ok(b.screen().some(line => line.trim() === '?FC ERROR'), statement);
  assert.deepEqual(seen, [[Number(a), Number(registerB)]], statement);
}
const total = records.length + rows.length;
console.log(`${total}/${total} passed`);
