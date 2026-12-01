// Run: node tests/basic-bb10-cas-timing.test.js
//
// cas-timing replayed on the clean-room BASIC (docs/clean-room-basic.md sections 7, 12 and 14) against the original's
// record taken on the 0.4.3 deck (tests/basic/bb/bb25-real.jsonl; bb10's, from the deck before, kept as history): as
// the record (the blocks written, the motor's runs within a field, the transcript) including all five read runs, no
// block written faster, and mutants of the cassette's waits, each of which turns it red. The rest of
// bb10: tests/basic-bb10.test.js.
const { identical, mutants, tally } = require('./basic/basic-bb10-lib.js');

identical(['cas-timing']);
mutants([
  ['a character to the tape at the old pace', 'cassette.inc', 'CTDLY   EQU     7  ', 'CTDLY   EQU     34 ', 'cas-timing'],
  ['a record read with no wait', 'cassette.inc', 'CRDDLY  EQU     285 ', 'CRDDLY  EQU     1 ', 'cas-timing'],
]);
// The gap and leader can absorb a missing spin-up wait without changing the
// length of the motor run. Measure the first PIA sample after the EOF restart.
const { Basic, Emu } = require('./basic/harness.js');
const { buildBasic } = require('../tools/build-basic.js');
const { check, rom } = require('./basic/basic-bb10-lib.js');
function eofSample(image) {
  const b = new Basic(image), m = b.m;
  if (!b.waitOk()) throw new Error('boot');
  b.type('10 INPUT #-1,A$:PRINT A$;EOF(-1)\n');
  b.run(8); // a stored line returns to the editor without printing OK
  const tape = Emu.buildCas([{ name: 'D', type: 'data', ascii: true, gap: true, data: Buffer.from('Z\r') }], { family: 'dragon' });
  m.deck.insert(new Emu.Tape(tape, m.tickHz, 'test', m.profile.tape));
  b.type('OPEN "I",#-1,"D"\n');
  if (!b.waitOk() || (m.read(0xFF21) & 8)) throw new Error('OPEN');
  const starts = [];
  let firstSample, started;
  m.busTaps.addWriteTap({ start: 0xFF21, end: 0xFF21 }, (_, v) => {
    if (v & 8) { started = m.ioTime(); starts.push(started); } else started = undefined;
  });
  m.busTaps.addReadTap({ start: 0xFF20, end: 0xFF20 }, () => {
    if (started !== undefined && firstSample === undefined) firstSample = m.ioTime() - started;
  });
  b.type('GOTO 10\n');
  if (!b.waitOk() || !b.screen().some(l => /^Z *-1/.test(l.trim())) || (m.read(0xFF21) & 8)) throw new Error('EOF / record: ' + b.screen().join('|'));
  if (starts.length !== 1 || firstSample === undefined) throw new Error('expected one sampled restart');
  return firstSample;
}
const noWait = buildBasic({ edit: (f, t) => f === 'cassette.inc' ? t.replace('CRBLK   BSR     CMSTD', 'CRBLK   JSR     CASON') : t }).rom;
const waited = eofSample(rom), early = eofSample(noWait);
// 57062 passes of eight E cycles are the cold-start delay in this firmware.
const spinUp = 57062 * 8;
check('EOF restart waits before sampling, removing its wait samples early', waited >= spinUp && early < spinUp, `${waited} and ${early} cycles`);
const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
