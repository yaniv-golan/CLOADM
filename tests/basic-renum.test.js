// Run: node tests/basic-renum.test.js
// RENUM's three walks must agree on the suffix. With references growing and shrinking
// on the same line, LIST also checks the line links and the untouched remainder.
// Then its range and room checks, each with a mutant that must fail it [OWN]: the last new number 63999 is allowed
// (one line, and two from 63990 in steps of 5), a reference to 64000 is ?SN ERROR and one to 63999 is not, new
// numbers running into a line before old are ?FC ERROR, as is a
// last number past 63999 (60000 in steps of 10000: past 65535, the addition's carry), and references that grow past
// the memory left are ?OM ERROR. None of RENUM's errors leaves the program half renumbered: a pass that changes
// nothing checks every reference first [OWN]. The ?OM ERROR and a ?SN ERROR after other references leave the program
// as it was, as does a growth that only the peak, not the end, fails (references growing, then one shrinking); a
// reference of more than 127 digits (leading zeros) is rewritten as any other. Each with a mutant.
// And the records renum (bb2), renum-errors and renum-wrap (bb15), replayed whole: ours identical to the original's
// (a reference of 64000 and more ?SN ERROR, the program unchanged), with a mutant without the reference's check.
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

// A last new number past 65535 and one past 63999 are both ?FC ERROR, as on the original [BB bb15 renum-errors],
// before any change to the stored program.
const original = ['1 REM FIRST', '2 GOTO 1', '3 REM LAST'];
for (const [command, error] of [['RENUM 10,0,33000', '?FC ERROR'], ['RENUM 63999,0,1', '?FC ERROR']]) {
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
  ['a reference to 64000 is ?SN ERROR, the program unchanged', ['5 GOTO 64000', '10 REM END'], 'RENUM', ['?SN ERROR', 'OK', 'LIST', '5 GOTO 64000', '10 REM END', 'OK']],
  ['a reference to 63999 is renumbered as any other (no such line: left as it is)', ['5 GOTO 63999', '10 REM END'], 'RENUM', ['OK', 'LIST', '10 GOTO 63999', '20 REM END', 'OK']],
  ['RENUM 60000,0,10000 on two lines: 70000, ?FC ERROR', ['1 REM A', '2 REM B'], 'RENUM 60000,0,10000', ['?FC ERROR', 'OK', 'LIST', '1 REM A', '2 REM B', 'OK']],
];
const OM = ['1 ON A GOTO ' + refs, '2 REM', 'CLEAR 24850'];
// an error that leaves the program as it was: the transcript after the command is the error and then what LIST gave
// with a command that changes nothing in its place (a long line's listing takes several screen lines)
const unchanged = (rom2, lines, command, error) =>
  JSON.stringify(after(rom2, lines, command)) === JSON.stringify([error, ...after(rom2, lines, 'A=0')]);
const omOk = (rom2) => unchanged(rom2, OM, 'RENUM 10000,0,1', '?OM ERROR');
// the 30 references grow by 4 each, then line 2's 197 digits shrink to 5: the end fits, the peak does not (CLEAR
// 24610 to 24675 on this layout; 24640 is the middle)
const PEAK = ['1 ON A GOTO ' + refs, '2 GOTO ' + '0'.repeat(196) + '2', 'CLEAR 24640'];
const peakOk = (rom2) => unchanged(rom2, PEAK, 'RENUM 10000,0,1', '?OM ERROR');
// a reference of 64000 after one already renumbered, the first the same length (RENUM 20) or longer (RENUM 100)
const LATE = ['5 GOTO 10', '10 GOTO 64000'];
const lateOk = (rom2) => ['RENUM 20', 'RENUM 100'].every((c) => unchanged(rom2, LATE, c, '?SN ERROR'));
// 200 digits: more than 127, and a change in length of -198, below -128
const LONG = ['5 GOTO ' + '0'.repeat(198) + '10', '10 REM'];
const longOk = (rom2) => JSON.stringify(after(rom2, LONG, 'RENUM')) === JSON.stringify(['OK', 'LIST', '10 GOTO 20', '20 REM', 'OK']);
// LINGET and RENUM now share the digit accumulator. These test mutations
// replace its equivalent high-byte guard with a 16-bit off-by-one limit.
const digitGuard = '        CMPA    #25             ; $1900 * 10 = 64000\n        BHS     SYNERR';
const limitAt = max => '        CMPD    #' + max + '\n        BHI     SYNERR';
const mutant = (from, to, file = 'program.inc') => buildBasic({ edit: (f, t) => {
  if (f !== file) return t;
  if (!t.includes(from)) throw new Error(`mutant source not found: ${from}`);
  return t.replace(from, to);
} }).rom;
let n = 0;
for (const [what, lines, command, want] of CHECKS) {
  assert.deepEqual(after(rom, lines, command), want, what); n++;
}
assert.ok(omOk(rom), 'references growing past the memory left: ?OM ERROR, the program as it was'); n++;
assert.ok(peakOk(rom), 'references growing past the memory left, then shrinking below it: ?OM ERROR, the program as it was'); n++;
assert.ok(lateOk(rom), 'a reference of 64000 after one renumbered (RENUM 20 and 100): ?SN ERROR, the program as it was'); n++;
assert.ok(longOk(rom), 'a reference of 200 digits: renumbered'); n++;
for (const [what, from, to, fails, file] of [
  ['RNCOUNT counts by 2', 'RNCOUNT LEAY    1,Y', 'RNCOUNT LEAY    2,Y', (r) => JSON.stringify(after(r, CHECKS[1][1], CHECKS[1][2])) !== JSON.stringify(CHECKS[1][3])],
  ['63999 itself refused (BLO)', '        BLS     RNB0', '        BLO     RNB0', (r) => JSON.stringify(after(r, CHECKS[0][1], CHECKS[0][2])) !== JSON.stringify(CHECKS[0][3])],
  ['a line before old equal to new allowed (BHI)', '        BHS     RNFC\n        BRA     RNW3', '        BHI     RNFC\n        BRA     RNW3', (r) => JSON.stringify(after(r, CHECKS[2][1], CHECKS[2][2])) !== JSON.stringify(CHECKS[2][3])],
  ['the addition\'s carry ignored', '        BCS     RNFC', '        BRN     RNFC', (r) => JSON.stringify(after(r, CHECKS[5][1], CHECKS[5][2])) !== JSON.stringify(CHECKS[5][3])],
  ['64000 taken as a reference (6400)', digitGuard, limitAt(6400), (r) => JSON.stringify(after(r, CHECKS[3][1], CHECKS[3][2])) !== JSON.stringify(CHECKS[3][3]), 'interp.inc'],
  ['63999 refused as a reference (6398)', digitGuard, limitAt(6398), (r) => JSON.stringify(after(r, CHECKS[4][1], CHECKS[4][2])) !== JSON.stringify(CHECKS[4][3]), 'interp.inc'],
  ['no room check as references grow', '        JSR     ROOMCK', '        NOP\n        NOP\n        NOP', (r) => !omOk(r)],
  ['no checking pass (RNTOP cleared)', '        STD     <RNTOP          ;', '        CLR     <RNTOP          ;', (r) => !omOk(r) && !lateOk(r)],
  ['each growth checked alone, not added up (RNTOP kept)', '        STD     <RNTOP\n        PULS    U', '        NOP\n        NOP\n        PULS    U', (r) => !peakOk(r)],
  ['the checking pass copies same-length digits', '        TST     <RNTOP\n        BNE     RNRNO', '        NOP\n        NOP\n        NOP\n        NOP', (r) => !lateOk(r)],
  ['the old digits\' count signed', '        LEAU    D,U             ; source', '        LEAU    B,U             ; source', (r) => !longOk(r)],
  ['the change in length from B alone', '        SBCA    #0', '        SEX\n        NOP', (r) => !longOk(r)],
]) {
  assert.ok(fails(mutant(from, to, file)), `mutant "${what}" must fail its check`); n++;
}

// the records renum (bb2), renum-errors and renum-wrap (bb15), replayed whole
const recordOf = (file, name) => fs.readFileSync(path.join(__dirname, `basic/bb/${file}-real.jsonl`), 'utf8').trim().split('\n')
  .map((l) => JSON.parse(l)).find((r) => r.case === name);
const same = (rom2, file, name) => {
  const replay = runCase(rom2, fs.readFileSync(path.join(__dirname, `basic/cases/${name}.bas`), 'utf8'));
  return compare(new Map([[name, recordOf(file, name)]]), new Map([[name, { ...replay, case: name }]]));
};
for (const [file, name] of [['bb2', 'renum'], ['bb15', 'renum-errors'], ['bb15', 'renum-wrap']]) {
  const cmp = same(rom, file, name);
  assert.equal(cmp.same, 1, `${file} ${name}: ours identical to the original's record: ${cmp.report.slice(0, 3).join(' | ')}`); n++;
}
assert.equal(same(mutant(digitGuard, limitAt(65535), 'interp.inc'), 'bb15', 'renum-wrap').same, 0,
  'mutant "a reference of 64000 and more taken": renum-wrap no longer identical'); n++;
assert.equal(same(mutant('        BCS     RNFC', '        BRN     RNFC'), 'bb15', 'renum-errors').same, 0,
  'mutant "the last number\'s carry ignored": renum-errors no longer identical'); n++;

console.log(`${n}/${n} passed`);
