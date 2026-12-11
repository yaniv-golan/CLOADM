// Run: node tests/basic-timing-line.test.js
//
// LINE against the original's speed (docs/clean-room-basic.md section 2): the bb19 records, 200 passes each in
// PMODE 4 of across, down and 45-degree lines of three lengths, two slopes, PSET and PRESET, and B and BF boxes.
// Every loop the original's count of fields or up to 8% more, never fewer, or listed open in
// tests/basic/basic-timing-lib.js (OPEN) with today's reading, faster or slower: the exact list of what is still to
// be matched. A mutant of the statement's speed must put a loop outside the range.
const { check, tally, cases, mutants } = require('./basic/basic-timing-lib.js');

cases(['time-line-h', 'time-line-v', 'time-line-d45', 'time-line-slope', 'time-line-preset', 'time-line-box', 'time-line-bf']);
mutants([
  ['LINE with a wait of its own', 'time-line-d45', 'd64basic.asm', 'LINE    CMPA    #T_INPUT', 'LINE    LDX     #3000\n        JSR     DELAYX\n        CMPA    #T_INPUT'],
]);

const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
