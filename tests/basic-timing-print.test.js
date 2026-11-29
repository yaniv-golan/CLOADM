// Run: node tests/basic-timing-print.test.js
//
// Printing a number, and the printer, against the original's speed (docs/clean-room-basic.md section 2): bb14
// time-print-num, 300 passes each of CLS and PRINT N; and PRINT N for N = 5, 55, 555, 5555 and -5, and CLS and PRINT
// alone; and bb14 time-printer, the empty loop, 300 bytes through PRINT #-2, and LLIST 1-9 with the PRINT TIMER typed
// after it. Every loop the original's count of fields or more, never fewer, and up to 8% more. A whole number waits
// in FOUT 7 x (5861 - 38 x its exponent byte) cycles, less the more digits it has (fpconv.inc FOPAD, FOSLP), a
// printer's byte 122, and a line of LLIST 6,640; mutants of the number's wait 200 steps shorter and without each of
// the others must make a loop faster than the original's, and one without the number's slope (every digit count
// waiting as long as the largest wait) a loop more than 8% slower.
const { check, tally, judge, built, within, mutant, LABELS } = require('./basic/basic-timing-lib.js');

const SLOW = { 'time-print-num': new Set(), 'time-printer': new Set() };
const atLeast = (r) => r.got.length === r.want.length && r.got.every((g, i) => g >= r.want[i]);
for (const name of ['time-print-num', 'time-printer']) {
  const r = judge(built.rom, name);
  check(`${name}: the record has its ${LABELS[name].length} counts`, r.want.length === LABELS[name].length, JSON.stringify(r.want));
  LABELS[name].forEach((label, i) => {
    const slow = SLOW[name].has(i);
    check(slow ? `${name} ${label}: the original's ${r.want[i]} fields or more (open: slower)` : `${name} ${label}: the original's ${r.want[i]} fields or up to 8% more`,
      r.got[i] != null && (slow ? r.got[i] >= r.want[i] : within(r.got[i], r.want[i])), `${r.got[i]}`);
  });
}
for (const [what, name, file, from, to, faster] of [
  ['a whole number\'s wait 200 steps shorter', 'time-print-num', 'fpconv.inc', 'FOPAD   EQU     5861', 'FOPAD   EQU     5661', true],
  ['a whole number\'s wait without its slope', 'time-print-num', 'fpconv.inc', 'FOSLP   EQU     38', 'FOSLP   EQU     0', false],
  ['a printer\'s byte without its wait', 'time-printer', 'printer.inc', 'PRO2    LDB     #24             ;', 'PRO2    LDB     #1              ;', true],
  ['a line of LLIST without its wait', 'time-printer', 'program.inc', '        LDX     #830            ;', '        LDX     #1              ;', true],
]) {
  const r = judge(mutant(file, from, to), name);
  if (faster) check(`mutant "${what}": a ${name} loop faster than the original's`, !atLeast(r), JSON.stringify(r.got));
  else check(`mutant "${what}": a ${name} loop more than 8% slower`, r.got.some((g, i) => g > r.want[i] * 1.08), JSON.stringify(r.got));
}

const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
