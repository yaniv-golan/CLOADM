// Run: node tests/basic-bb10-cas-timing.test.js
//
// bb10 cas-timing (tests/basic/bb/bb10-real.jsonl) replayed on the clean-room BASIC (docs/clean-room-basic.md sections
// 7, 12 and 14): identical to the original's record (the blocks written, the motor's runs within a field, the
// transcript), no block written faster, and mutants of the cassette's waits, each of which turns it red. The rest of
// bb10: tests/basic-bb10.test.js.
const { identical, mutants, tally } = require('./basic/basic-bb10-lib.js');

identical(['cas-timing']);
// Equivalent under the 0.4.3 deck, so not run: no wait after the motor starts to read (CRBLK   BSR     CMSTD to
// CRBLK   JSR     CASON). The deck now plays each block's gap and leader itself, so the reader waits on the leader and
// the motor's start wait shows in no recorded case: against bb25 cas-timing (the record taken on the 0.4.3 deck) every
// motor run of the mutant is within 0.2 field of ours. bb10's record, where blocks after a stop were missed, made it
// visible on the deck before. The wait (CDELAY) stays as it is. The motor-stop fix (the original stops the motor after
// the third data block and starts it again for the end of file, bb25 cas-timing's 5 runs) is to bring a record where
// that restart's wait shows, and to run this mutant against it there.
mutants([
  ['a character to the tape at the old pace', 'cassette.inc', 'CTDLY   EQU     7  ', 'CTDLY   EQU     34 ', 'cas-timing'],
  ['a record read with no wait', 'cassette.inc', 'CRDDLY  EQU     245 ', 'CRDDLY  EQU     1 ', 'cas-timing'],
]);
const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
