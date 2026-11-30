// Run: node tests/basic-bb15-fout.test.js
// Replay the complete bb15 keyboard program, including all 151 printed operands, line wraps,
// echoed input and OK prompts. The former repeated-1E9 rule must change the recorded output.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildBasic } = require('../tools/build-basic.js');
const { runCase } = require('./basic/harness.js');

const read = file => fs.readFileSync(path.join(__dirname, 'basic', file), 'utf8');
const row = read('bb/bb15-real.jsonl').trim().split('\n').map(line => JSON.parse(line))
  .find(item => item.case === 'num-tiny-print');
assert.equal(row.status, 'ok');
const program = read('cases/num-tiny-print.bas');
const original = buildBasic().rom;
const observed = runCase(original, program);
assert.equal(observed.status, 'ok');
assert.deepEqual(observed.transcript, row.transcript);
console.log('ok   num-tiny-print reproduces the full bb15 transcript');

// Replace the one-time step after E10ADJ with the former back edge. Two independent
// witnesses distinguish it, one FIN result and one product with last printed digit 2.
const repeat = buildBasic({ edit(file, source) {
  if (file !== 'fpconv.inc') return source;
  const compare = '        JSR     FCMPP\n        BLE     FOFIX\n        LDB     #P_E9\n        JSR     FMULP';
  const start = source.indexOf(compare);
  const end = source.indexOf('\nFOFIX\n', start) + 1;
  assert.ok(start >= 0 && end > start && source.slice(start, end).includes('JSR     E10ADJ'), 'large-step path');
  const entry = source.lastIndexOf('\n', start - 2) + 1;
  assert.match(source.slice(entry, start), /^\w*\s+CLRB\b/);
  const afterAdjust = source.indexOf('\n', source.indexOf('JSR     E10ADJ', start)) + 1;
  assert.ok(afterAdjust > start && afterAdjust <= end);
  const labeled = source.slice(0, entry) + 'FOMUT   CLRB\n' + source.slice(start, afterAdjust);
  return labeled + '        BRA     FOMUT\n' + source.slice(end);
} }).rom;
const witnesses = [
  ['A=5E-39', ' 5.00000001E-39', ' 5E-39'],
  ['A=VAL("1E-37")*7', ' 7.00000002E-37', ' 7.00000001E-37'],
];
for (const [assignment, expected, repeated] of witnesses) {
  const result = rom => {
    const r = runCase(rom, assignment + ':PRINT A\n');
    assert.equal(r.status, 'ok');
    return r.transcript.at(-2);
  };
  assert.equal(result(original), expected);
  assert.equal(result(repeat), repeated);
}
console.log('ok   repeated large-step mutant fails both bb15 witnesses');
console.log('\n3/3 passed');
