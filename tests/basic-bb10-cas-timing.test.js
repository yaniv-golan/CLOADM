// Run: node tests/basic-bb10-cas-timing.test.js
//
// cas-timing replayed on the clean-room BASIC (docs/clean-room-basic.md sections 7, 12 and 14) against the original's
// record taken on the 0.4.3 deck (tests/basic/bb/bb25-real.jsonl; bb10's, from the deck before, kept as history): as
// the record (the blocks written, the motor's runs within a field, the transcript) but its one open difference, no
// block written faster, and mutants of the cassette's waits, each of which turns it red. The rest of
// bb10: tests/basic-bb10.test.js.
const { identical, mutants, tally } = require('./basic/basic-bb10-lib.js');

identical(['cas-timing']);
// Equivalent under the 0.4.3 deck, so not run: no wait after the motor starts to read (CRBLK   BSR     CMSTD to
// CRBLK   JSR     CASON). The deck now plays each block's gap and leader itself, so the reader waits on the leader and
// the motor's start wait shows in no recorded case: against bb25 cas-timing (the record taken on the 0.4.3 deck) every
// motor run of the mutant is within 0.2 field of ours. bb10's record, where blocks after a stop were missed, made it
// visible on the deck before. The wait (CDELAY) stays as it is. The fix for the original's fifth motor run in the data read
// (bb25 cas-timing: a stop and a restart ours lacks) is to bring a record where a restart's wait shows, and to run this
// mutant against it there.
mutants([
  ['a character to the tape at the old pace', 'cassette.inc', 'CTDLY   EQU     7  ', 'CTDLY   EQU     34 ', 'cas-timing'],
  ['a record read with no wait', 'cassette.inc', 'CRDDLY  EQU     245 ', 'CRDDLY  EQU     1 ', 'cas-timing'],
]);
const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
