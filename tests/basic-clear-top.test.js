// Run: node tests/basic-clear-top.test.js
//
// CLEAR n,top: the top given is the last byte BASIC may use, so the top of BASIC's memory ($27-$28, one past the
// string space) is stored as top - 1 [BB 532, on the original: CLEAR 200,&H6FFF leaves $27-$28 at $6FFE]; ours stored
// the top itself. The string space, n bytes, sits below it ($21-$22 its bottom), whether the top is written in decimal
// or with &H (ours lost n when the top was hexadecimal: the digits of a &H number are counted in the same temporary,
// and the string space came out 1,039 bytes). A CLEAR with no top leaves the top where it was.
// The top may be 1 to $8000 (the RAM BASIC uses in 32K mode); 0 and anything above $8000 are refused with ?FC ERROR and
// change nothing [OWN: not measured on the original] (0 must not wrap to $FFFF, which put the stack in the I/O).
// Mutants: the top stored as given; CLEAR's size and top in each other's temporaries again (the size lost to &H); the
// range check gone (CLEAR 200,0 then sets the top at $FFFF).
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
// the edges: a refusal shows ?FC ERROR, and the top and the string space stay as they were
const refused = (r, cmd) => {
  const x = runCase(r, `${cmd}\nPRINT PEEK(39)*256+PEEK(40);PEEK(33)*256+PEEK(34)\n`, { guard: false });
  if (x.status !== 'ok') return x.status;
  const t = x.transcript, k = t.lastIndexOf(cmd);
  return `${t[k + 1]} / ${t[t.length - 2]}`;
};
check('CLEAR 200,&H8000: the top $7FFF (32767), the highest', after(rom, 'CLEAR 200,&H8000') === ' 32767  32567', JSON.stringify(after(rom, 'CLEAR 200,&H8000')));
for (const cmd of ['CLEAR 200,0', 'CLEAR 0,0', 'CLEAR 200,&H8001']) {
  check(`${cmd}: ?FC ERROR, the top and the string space as they were`, refused(rom, cmd) === '?FC ERROR /  32766  32566', JSON.stringify(refused(rom, cmd)));
}

for (const setup of ['', 'DIM Z(4)\n']) {
  const cmd = setup + 'CLEAR 200,Z(0)+28000';
  check((setup ? 'declared' : 'implicit') + ' array in CLEAR top preserves all 200 string bytes',
    after(rom, cmd) === ' 27999  27799', JSON.stringify(after(rom, cmd)));
}

const mutant = (edit) => buildBasic({ edit: (f, s) => (f === 'strfunc.inc' ? edit(s) : s) }).rom;
const asGiven = mutant((s) => {
  const from = /^        SUBD    #1 .*\n/m;
  if (!from.test(s)) throw new Error('mutant source not found');
  return s.replace(from, '');
});
check('mutant "the top stored as given": CLEAR 200,&H6FFF no longer leaves $6FFE', after(asGiven, 'CLEAR 200,&H6FFF') !== CASES[1][1], JSON.stringify(after(asGiven, 'CLEAR 200,&H6FFF')));
// Restore the old storage contract for the two scratch-clobber mutants.
function temporarySize(s, swap = false) {
  const start = s.indexOf('CLEAR   BEQ'), end = s.indexOf('CL3     JSR', start);
  let clear = s.slice(start, end);
  const push = /^        PSHS    D +; top evaluation.*\n/m;
  if (start < 0 || end < start || !push.test(clear) || !clear.includes('SUBD    ,S++')) throw new Error('CLEAR mutant source not found');
  clear = clear.replace(push, '').replace('SUBD    ,S++', 'SUBD    <TMPPT2');
  if (swap) clear = clear.replace(/TMPPT2|TMPCNT/g, name => name === 'TMPPT2' ? 'TMPCNT' : 'TMPPT2');
  return s.slice(0, start) + clear + s.slice(end);
}
const swapped = mutant(s => temporarySize(s, true));
check('mutant "the size in the &H digits\' temporary": CLEAR 200,&H6FFF\'s string space no longer 200 bytes', after(swapped, 'CLEAR 200,&H6FFF') !== CASES[1][1], JSON.stringify(after(swapped, 'CLEAR 200,&H6FFF')));
check('mutant "the size in the &H digits\' temporary": a decimal top still right (the mutant is that bug alone)', after(swapped, 'CLEAR 200,28000') === CASES[3][1], JSON.stringify(after(swapped, 'CLEAR 200,28000')));

const lostArraySize = mutant(temporarySize);
check('mutant saving the size in the array-index temporary loses the reservation',
  after(lostArraySize, 'CLEAR 200,Z(0)+28000') === ' 27999  27999');

const unchecked = mutant((s) => {
  const from = /^        LBMI    FCERR +; only tops.*\n/m;
  if (!from.test(s)) throw new Error('mutant source not found');
  return s.replace(from, '');
});
check('mutant "no range check": CLEAR 200,0 no longer refused', refused(unchecked, 'CLEAR 200,0') !== '?FC ERROR /  32766  32566', JSON.stringify(refused(unchecked, 'CLEAR 200,0')));

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
