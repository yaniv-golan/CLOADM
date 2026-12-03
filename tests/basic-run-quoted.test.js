// The three filename commands typed on a Dragon 64 without DOS (bb21).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildBasic } = require('../tools/build-basic.js');
const { runCase } = require('./basic/harness.js');

const dir = path.join(__dirname, 'basic');
const name = 'dos-nodisk-load';
const expected = fs.readFileSync(path.join(dir, 'bb', 'bb21-real.jsonl'), 'utf8')
  .trim().split('\n').map(line => JSON.parse(line)).find(row => row.case === name);
const program = fs.readFileSync(path.join(dir, 'cases', name + '.bas'), 'utf8');
const actual = runCase(buildBasic().rom, program);
for (const field of ['status', 'transcript', 'flags', 'clears']) {
  assert.deepEqual(actual[field], expected[field], field);
}
console.log('all quoted RUN checks passed');
