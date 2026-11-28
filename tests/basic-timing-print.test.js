// Run: node tests/basic-timing-print.test.js
//
// Printing a number, and the printer, against the original's speed (docs/clean-room-basic.md section 2): bb14
// time-print-num, 300 passes each of CLS and PRINT N; and PRINT N for N = 5, 55, 555, 5555 and -5, and CLS and PRINT
// alone; and bb14 time-printer, the empty loop, 300 bytes through PRINT #-2, and LLIST 1-9 with the PRINT TIMER typed
// after it. Every loop the original's count of fields or more, never fewer; and up to 8% more but for 555 and 5555,
// which ours prints 5 and 12% slower (a digit's own cost, open: section 2). A number of one digit waits about 1,170
// cycles after it is printed, a printer's byte 122, and a line of LLIST 4,750; mutants without each wait must make a
// loop faster than the original's.
const { check, tally, judge, built, within, mutant, LABELS } = require('./basic/basic-timing-lib.js');

const SLOW = { 'time-print-num': new Set([4, 5, 6, 7]), 'time-printer': new Set() };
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
for (const [what, name, file, from, to] of [
  ['a number of one digit without its wait', 'time-print-num', 'print.inc', '        LDX     #145            ;', '        LDX     #1              ;'],
  ['a printer\'s byte without its wait', 'time-printer', 'printer.inc', 'PRO2    LDB     #24             ;', 'PRO2    LDB     #1              ;'],
  ['a line of LLIST without its wait', 'time-printer', 'program.inc', '        LDX     #593            ;', '        LDX     #1              ;'],
]) {
  const r = judge(mutant(file, from, to), name);
  check(`mutant "${what}": a ${name} loop faster than the original's`, !atLeast(r), JSON.stringify(r.got));
}

const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
