// Run: node tests/basic-renum.test.js
// RENUM's three walks must agree on the suffix. With references growing and shrinking
// on the same line, LIST also checks the line links and the untouched remainder.
// Then its range and room checks, each with a mutant that must fail it [OWN]: the last new number 63999 is allowed
// (one line, and two from 63990 in steps of 5), new numbers running into a line before old are ?FC ERROR, as is a
// last number past 63999 (60000 in steps of 10000: past 65535, the addition's carry), and references that grow past
// the memory left are ?OM ERROR (which leaves the program half renumbered: open, docs/clean-room-basic.md section 10).
// And the bb2 record renum, replayed whole: ours identical to the original's.
const assert = require('node:assert/strict');
const { buildBasic } = require('../tools/build-basic.js');
const { runCase } = require('./basic/harness.js');
const { compare } = require('../tools/basic-bb/compare.js');
const fs = require('fs'), path = require('path');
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

// the range and room checks [OWN], each against a mutant of its rule
const after = (rom2, lines, command) => {
  const r = runCase(rom2, [...lines, command, 'LIST'].join('\n') + '\n');
  return r.status === 'ok' ? r.transcript.slice(r.transcript.lastIndexOf(command) + 1) : [r.status];
};
const refs = Array(30).fill(2).join(',');
const CHECKS = [
  ['RENUM 63999 on one line: its last number 63999 is allowed', ['1 REM A'], 'RENUM 63999', ['OK', 'LIST', '63999 REM A', 'OK']],
  ['RENUM 63990,0,5 on two lines: 63990 and 63995', ['1 REM A', '2 REM B'], 'RENUM 63990,0,5', ['OK', 'LIST', '63990 REM A', '63995 REM B', 'OK']],
  ['RENUM 10,20 with line 10 kept: the new 10 runs into it, ?FC ERROR', ['10 REM A', '20 REM B', '30 REM C'], 'RENUM 10,20', ['?FC ERROR', 'OK', 'LIST', '10 REM A', '20 REM B', '30 REM C', 'OK']],
  ['RENUM 60000,0,10000 on two lines: 70000, ?FC ERROR', ['1 REM A', '2 REM B'], 'RENUM 60000,0,10000', ['?FC ERROR', 'OK', 'LIST', '1 REM A', '2 REM B', 'OK']],
];
const OM = ['1 ON A GOTO ' + refs, '2 REM', 'CLEAR 24850'];
const omOk = (rom2) => { const r = runCase(rom2, [...OM, 'RENUM 10000,0,1'].join('\n') + '\n'); return r.status === 'ok' && r.transcript.slice(r.transcript.lastIndexOf('RENUM 10000,0,1') + 1)[0] === '?OM ERROR'; };
const mutant = (from, to) => buildBasic({ edit: (f, t) => {
  if (f !== 'program.inc') return t;
  if (!t.includes(from)) throw new Error(`mutant source not found: ${from}`);
  return t.replace(from, to);
} }).rom;
let n = 0;
for (const [what, lines, command, want] of CHECKS) {
  assert.deepEqual(after(rom, lines, command), want, what); n++;
}
assert.ok(omOk(rom), 'references growing past the memory left: ?OM ERROR'); n++;
for (const [what, from, to, fails] of [
  ['RNCOUNT counts by 2', 'RNCOUNT LEAY    1,Y', 'RNCOUNT LEAY    2,Y', (r) => JSON.stringify(after(r, CHECKS[1][1], CHECKS[1][2])) !== JSON.stringify(CHECKS[1][3])],
  ['63999 itself refused (BLO)', '        BLS     RNB0', '        BLO     RNB0', (r) => JSON.stringify(after(r, CHECKS[0][1], CHECKS[0][2])) !== JSON.stringify(CHECKS[0][3])],
  ['a line before old equal to new allowed (BHI)', '        BHS     RNFC\n        BRA     RNW3', '        BHI     RNFC\n        BRA     RNW3', (r) => JSON.stringify(after(r, CHECKS[2][1], CHECKS[2][2])) !== JSON.stringify(CHECKS[2][3])],
  ['the addition\'s carry ignored', '        BCS     RNFC', '        BRN     RNFC', (r) => JSON.stringify(after(r, CHECKS[3][1], CHECKS[3][2])) !== JSON.stringify(CHECKS[3][3])],
  ['no room check as references grow', '        JSR     ROOMCK', '        NOP\n        NOP\n        NOP', (r) => !omOk(r)],
]) {
  assert.ok(fails(mutant(from, to)), `mutant "${what}" must fail its check`); n++;
}

// the bb2 record renum, replayed whole
const record = fs.readFileSync(path.join(__dirname, 'basic/bb/bb2-real.jsonl'), 'utf8').trim().split('\n')
  .map((l) => JSON.parse(l)).find((r) => r.case === 'renum');
const replay = runCase(rom, fs.readFileSync(path.join(__dirname, 'basic/cases/renum.bas'), 'utf8'));
const cmp = compare(new Map([['renum', record]]), new Map([['renum', { ...replay, case: 'renum' }]]));
assert.equal(cmp.same, 1, `bb2 renum: ours identical to the original's record: ${cmp.report.slice(0, 3).join(' | ')}`); n++;

console.log(`${n}/${n} passed`);
