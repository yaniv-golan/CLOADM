// Run: node tests/basic-timing-sound.test.js
//
// SOUND and PLAY against the original's speed (docs/clean-room-basic.md section 2): bb20's SOUND at two pitches and
// two lengths, and PLAY of one note, three notes and one note at tempo 1, 5 passes each.
// Every loop the original's count of fields or up to 8% more, never fewer, or listed open in
// tests/basic/basic-timing-lib.js (OPEN) with today's reading, faster or slower: the exact list of what is still to
// be matched. A mutant of the statement's speed must put a loop outside the range.
const { check, tally, cases, mutants } = require('./basic/basic-timing-lib.js');

cases(['time-snd-sound', 'time-snd-play']);
mutants([
  ['SOUND a 16th of its length', 'time-snd-sound', 'sound.inc', '        LDA     #SNDU', '        LDA     #SNDU/16'],
]);

const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
