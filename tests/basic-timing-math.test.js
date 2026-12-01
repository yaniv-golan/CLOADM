// Run: node tests/basic-timing-math.test.js
//
// EXP, LOG, SQR and ^ against the original's speed (docs/clean-room-basic.md section 10, item 14): bb14b time-math,
// 120 passes each of the empty loop (A=X), A=EXP(X) with X=2, A=LOG(Y) with Y=.625, A=SQR(Z) with Z=3, A=Z^H with
// H=.5 and A=X^N with N=10. Every loop the original's count of fields or up to 8% more, never fewer: EXP has no wait
// (its own work is already the original's or slower), LOG waits 512 cycles (LOG(.625) is 2 fields faster in 120 passes
// without it), and SQR and ^ follow through LOG and EXP. A mutant without LOG's wait must make a loop faster.
const { check, tally, cases, mutants } = require('./basic/basic-timing-lib.js');

cases(['time-math', 'time-math2']);
mutants([
  ['LOG without its wait', 'time-math', 'mathfn.inc', '        LDX     #64             ; 512 cycles', '        LDX     #1              ; 512 cycles'],
]);

const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
