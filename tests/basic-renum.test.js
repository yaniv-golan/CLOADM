// Run: node tests/basic-renum.test.js
// RENUM's three walks must agree on the suffix. With references growing and shrinking
// on the same line, LIST also checks the line links and the untouched remainder.
const assert = require('node:assert/strict');
const { buildBasic } = require('../tools/build-basic.js');
const { runCase } = require('./basic/harness.js');
const { rom } = buildBasic();

function transcript(commands) {
  const r = runCase(rom, commands.join('\n') + '\n');
  assert.equal(r.status, 'ok');
  return r.transcript;
}

const mixed = transcript([
  '1 GOTO 1', '2 IF A THEN 4000 ELSE 14', '14 ON A GOSUB 2,4000,99',
  '4000 REM LAST', 'RENUM 20,2,3', 'LIST',
]);
assert.deepEqual(mixed.slice(mixed.lastIndexOf('LIST') + 1), [
  '1 GOTO 1', '20 IF A THEN 26 ELSE 23', '23 ON A GOSUB 20,26,99', '26 REM LAST', 'OK',
]);

// Preserve the snapshot's distinction between MUL16's overflow and a new line
// above 63999. Both errors must precede any change to the stored program.
const original = ['1 REM FIRST', '2 GOTO 1', '3 REM LAST'];
for (const [command, error] of [['RENUM 10,0,33000', '?OM ERROR'], ['RENUM 63999,0,1', '?FC ERROR']]) {
  const t = transcript([...original, command, 'LIST']);
  assert.deepEqual(t.slice(t.indexOf(command) + 1), [error, 'OK', 'LIST', ...original, 'OK']);
}

console.log('all passed');
