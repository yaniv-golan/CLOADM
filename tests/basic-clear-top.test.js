// Run: node tests/basic-clear-top.test.js
//
// CLEAR n,top: the top given is the last byte BASIC may use, so the top of BASIC's memory ($27-$28, one past the
// string space) is stored as top - 1 [BB 532, on the original: CLEAR 200,&H6FFF leaves $27-$28 at $6FFE]; ours stored
// the top itself. The string space, n bytes, sits below it ($21-$22 its bottom), whether the top is written in decimal
// or with &H (ours lost n when the top was hexadecimal: the digits of a &H number are counted in the same temporary,
// and the string space came out 1,039 bytes). A CLEAR with no top leaves the top where it was.
// Mutants: the top stored as given; CLEAR's size and top in each other's temporaries again (the size lost to &H).
const { buildBasic } = require('../tools/build-basic.js');
const { runCase } = require('./basic/harness.js');

let n = 0, fail = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };

// what PRINT gives after the commands: the top ($27-$28) and the string space's bottom ($21-$22)
const after = (rom, cmd) => {
  const r = runCase(rom, `${cmd}\nPRINT PEEK(39)*256+PEEK(40);PEEK(33)*256+PEEK(34)\n`);
  return r.status === 'ok' ? r.transcript[r.transcript.length - 2] : r.status;
};
const CASES = [
  ['REM', ' 32766  32566', 'a fresh machine: the top 32766, 200 bytes of string space below it'],
  ['CLEAR 200,&H6FFF', ' 28670  28470', 'CLEAR 200,&H6FFF: the top $6FFE (28670), 200 bytes below it'],
  ['CLEAR 100,&H7000', ' 28671  28571', 'CLEAR 100,&H7000: the top $6FFF (28671), 100 bytes below it'],
  ['CLEAR 200,28000', ' 27999  27799', 'CLEAR 200,28000: the top 27999, 200 bytes below it'],
  ['CLEAR 200,&H6FFF:CLEAR 50', ' 28670  28620', 'CLEAR 50 after CLEAR 200,&H6FFF: the top stays at $6FFE, 50 bytes below it'],
];
const { rom } = buildBasic();
for (const [cmd, want, what] of CASES) check(what, after(rom, cmd) === want, JSON.stringify(after(rom, cmd)));

const mutant = (edit) => buildBasic({ edit: (f, s) => (f === 'strfunc.inc' ? edit(s) : s) }).rom;
const asGiven = mutant((s) => {
  const from = /^        SUBD    #1 .*\n/m;
  if (!from.test(s)) throw new Error('mutant source not found');
  return s.replace(from, '');
});
check('mutant "the top stored as given": CLEAR 200,&H6FFF no longer leaves $6FFE', after(asGiven, 'CLEAR 200,&H6FFF') !== CASES[1][1], JSON.stringify(after(asGiven, 'CLEAR 200,&H6FFF')));
const swapped = mutant((s) => {
  const a = s.indexOf('CLEAR   BEQ'), b = s.indexOf('CL3     JSR');
  if (a < 0 || b < a) throw new Error('mutant source not found');
  return s.slice(0, a) + s.slice(a, b).replace(/TMPPT2|TMPCNT/g, (m) => (m === 'TMPPT2' ? 'TMPCNT' : 'TMPPT2')) + s.slice(b);
});
check('mutant "the size in the &H digits\' temporary": CLEAR 200,&H6FFF\'s string space no longer 200 bytes', after(swapped, 'CLEAR 200,&H6FFF') !== CASES[1][1], JSON.stringify(after(swapped, 'CLEAR 200,&H6FFF')));
check('mutant "the size in the &H digits\' temporary": a decimal top still right (the mutant is that bug alone)', after(swapped, 'CLEAR 200,28000') === CASES[3][1], JSON.stringify(after(swapped, 'CLEAR 200,28000')));

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
