// Run: node tests/basic-cassette-phase.test.js
// The clean-room cassette against the recorded displays, ASCII-load motor starts and SKIPF's TIMER line.
const { buildBasic } = require('../tools/build-basic.js');
const { compare } = require('../tools/basic-bb/compare.js');
const { check, tally, built, real: record, caseText, runCase } = require('./basic/basic-ram-lib.js');
const rom = built.rom;
const tokens = require('../basic/tokens.json');
const words = [...tokens.statements, ...tokens.functions].map((entry) => entry.word);
check('a complete keyword uniquely identifies an entry in the published token tables',
  words.every((word, i) => words.every((other, j) => i === j || !other.startsWith(word))));

// Each window has its own origin (the first motor start). Keep the comparator's one-field limit.
const startsMatch = (r, reference, window, runs) => {
  const tape = r.tapes?.find((t) => t.name === window);
  const expected = reference.tapes.find((t) => t.name === window);
  return r.status === 'ok' && tape?.motor.length === expected.motor.length &&
    runs.every((run) => Math.abs(tape.motor[run - 1].start - expected.motor[run - 1].start) <= 1);
};
const changed = (file, from, to) => buildBasic({ edit: (f, src) => {
  if (f !== file) return src;
  if (!src.includes(from)) throw new Error('mutant source missing: ' + from);
  return src.replace(from, to);
} }).rom;
// the keyword search's return on tape input: after a complete word, the conditional branch to KSNEXT that only typed
// input takes, so that it walks on through the tables. Made unconditional, tape input walks them all too. Found by
// its target and a signed or unsigned condition; if no such branch is found the mutant's checks below fail instead
// of the test stopping
let lookupFound = false;
const slowLookup = buildBasic({ edit: (f, src) => {
  if (f !== 'crunch.inc') return src;
  return src.replace(/^(\s+)B(LE|LS|LO|LT)(\s+)KSNEXT\b/m, (m0, a, cc, b) => { lookupFound = true; return `${a}BRA${b}KSNEXT`; });
} }).rom;
check('the keyword search\'s mutant finds its branch to KSNEXT', lookupFound);
for (const [batch, name, window, run] of [
  ['bb4', 'cas-save-load', 'cload-motor', 5],
  ['bb12', 'cas-cload-clear', 'cload-two', 6],
]) {
  const ref = record(batch + '-real.jsonl', name), text = caseText(name);
  const onTime = (r) => startsMatch(r, ref, window, [run]);
  check(batch + ' ' + name + ': ASCII load motor start ' + run + ' within one field', onTime(runCase(rom, text)));
  const late = runCase(slowLookup, text);
  const start = (r) => r.tapes?.find((t) => t.name === window)?.motor[run - 1]?.start;
  check(name + ' mutant: a full keyword search makes the motor late', late.status === 'ok' && start(late) > start(ref) + 1);
}

const display = 'cas-display', displayRef = record('bb5-real.jsonl', display), displayText = caseText(display);
const matchesBlink = (r) => {
  // Measure from the clear to the namefile blink, then from each blink to the next. Each frame tag is integral.
  const phases = (x) => x.flags.filter((f) => ['s', 'S ONE', 's ONE'].includes(f.row)).slice(0, 3)
    .map((f, i, flags) => f.frame - (i ? flags[i - 1].frame : x.clears[0].frame));
  const g = phases(r), w = phases(displayRef);
  return r.status === 'ok' && g.length === 3 && w.length === 3 &&
    g.every((v, i) => Math.abs(v - w[i]) <= 1) &&
    r.shots?.length === displayRef.shots.length &&
    r.shots.every((p, i) => p.name === displayRef.shots[i].name && p.sha256 === displayRef.shots[i].sha256);
};
check('bb5 cas-display: the three search-blink intervals and all five exact pictures', matchesBlink(runCase(rom, displayText)));
const earlyBlink = changed('cassette.inc', 'CRLONG  LDB     #192', 'CRLONG  LDB     #4');
check('bb5 cas-display mutant: the first leader byte makes the search blink too early', !matchesBlink(runCase(earlyBlink, displayText)));

const skip = 'cas-skipf-end', skipRef = record('bb11-real.jsonl', skip), skipText = caseText(skip);
const skipMatches = (r) => compare(new Map([[skip, skipRef]]), new Map([[skip, r]])).same === 1;
check('bb11 cas-skipf-end: the TIMER line, clears and four tape windows agree', skipMatches(runCase(rom, skipText)));

const lateReturn = changed('cassette.inc', '        JSR     CSKIP\n        JMP     <ZCASOFF',
  '        JSR     CSKIP\n        LDX     #2300\n        JSR     DELAYX\n        JMP     <ZCASOFF');
const timerRow = (r) => r.clears?.[0]?.screen.find((line) => /^ \d+  \d+  \d+  \d+  \d+$/.test(line));
const slowSkip = runCase(lateReturn, skipText);
check('bb11 cas-skipf-end mutant: waiting an extra field on return changes the five TIMER readings',
  slowSkip.status === 'ok' && !!timerRow(slowSkip) && timerRow(slowSkip) !== timerRow(skipRef));
const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
