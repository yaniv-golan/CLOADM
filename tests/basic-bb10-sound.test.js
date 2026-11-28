// Run: node tests/basic-bb10-sound.test.js
//
// The clean-room BASIC's PLAY against the original's black-box records (docs/clean-room-basic.md sections 7, 12 and
// 14), replayed on ours through the black-box harness:
//  * bb10 snd-play-dac: the transcript (?FC ERROR for O1C- and O5B+) and every tone's period, writes and levels, but the
//    first level of a tone that starts from where the sound before it stopped (timing luck: open);
//  * bb2 snd-play-length: a pause's writes as many as the original's;
//  * mutants, each of which turns one of these red.
// The rest of bb10: tests/basic-bb10.test.js.
const { check, rom, rec, caseText, soundDiffs, pauseWrites, mutants, tally } = require('./basic/basic-bb10-lib.js');
const { runCase } = require('./basic/harness.js');

{
  const o = runCase(rom, caseText('snd-play-dac'));
  check('bb10 snd-play-dac: the transcript as the original\'s (?FC ERROR for O1C- and O5B+)', JSON.stringify(o.transcript) === JSON.stringify(rec('snd-play-dac').transcript));
  const d = soundDiffs(o);
  check('bb10 snd-play-dac: every tone as the original\'s but where its first level, the last sound\'s, differs', d.length === 0, d.slice(0, 3).join(' | '));
  // four writes a period, three levels (the middle, the high, the low) for a note heard after one at its own volume
  const a = o.sounds.find((s) => s.name === 'o5b').tones[0];
  check('bb10 snd-play-dac: O5B four writes a period, 3 levels 16-46', Math.abs(a.writes / a.periods - 4) < 0.05 && a.levels === 3 && a.low === 16 && a.high === 46, `${a.writes} writes, ${a.periods} periods, ${a.levels} levels`);
}
{
  const d = pauseWrites(rom);
  check('bb2 snd-play-length: a pause and the note after it make as many writes as on the original', d.length === 0, d.join(' | '));
}
// Preserve the complete bb2 comparisons and each bb12 tone's duration and DAC-write count.
// bb12's first levels and inter-line silences remain open and are reported by the full replay.
const fs = require('fs'), path = require('path');
const { buildBasic } = require('../tools/build-basic.js');
const { compare, compareSounds } = require('../tools/basic-bb/compare.js');
function recording(batch, name) {
  return fs.readFileSync(path.join(__dirname, 'basic/bb', batch + '-real.jsonl'), 'utf8')
    .trim().split('\n').map(JSON.parse).find((r) => r.case === name);
}
const sound = recording('bb2', 'snd-sound'), lengths = recording('bb2', 'snd-play-length'), stop = recording('bb12', 'snd-play-stop');
function replayCase(image, r) { return runCase(image, caseText(r.case)); }
function sameCase(original, got) {
  const name = original.case;
  return compare(new Map([[name, original]]), new Map([[name, got]])).same === 1;
}
function fieldResidual(sounds) {
  // These ten single tones include the gate-on event. t200 is split and the program has several gates.
  return sounds.filter((s) => s.name !== 'program' && s.name !== 't200').map((s) => {
    if (s.tones.length !== 1) return NaN;
    const t = s.tones[0];
    return (t.length - (t.writes - 2) * t.period / 4) % 111;
  });
}
const oursSound = replayCase(rom, sound);
check('bb2 snd-sound including the two t200 segments', sameCase(sound, oursSound));
for (const [label, sounds] of [['recording', sound.sounds], ['clean-room', oursSound.sounds]]) {
  const residuals = fieldResidual(sounds);
  check(label + ': all ten SOUND durations have residue 13 modulo 111', residuals.length === 10 && residuals.every((v) => v === 13), residuals.join(', '));
}
check('bb2 snd-play-length including pause8 and T255', sameCase(lengths, replayCase(rom, lengths)));
function durationsAgree(image) {
  const got = replayCase(image, stop);
  if (got.status !== 'ok' || got.sounds.length !== stop.sounds.length) return false;
  return stop.sounds.every((s, i) => {
    const g = got.sounds[i];
    if (s.name !== g.name || s.tones.length !== g.tones.length) return false;
    return s.tones.every((tone, j) => {
      const lines = compareSounds([{ ...s, tones: [tone] }], [{ ...g, tones: [g.tones[j]] }]);
      return !lines.some((line) => /: length | writes \(more than /.test(line));
    });
  });
}
check('bb12 snd-play-stop: all 31 typed and program durations and write counts', durationsAgree(rom));
function mutantImage(file, from, to) {
  return buildBasic({ edit: (f, source) => {
    if (f !== file) return source;
    if (!source.includes(from)) throw new Error('missing mutant site: ' + from);
    return source.replace(from, to);
  } }).rom;
}
const lateRefresh = mutantImage('sound.inc', 'LDY     TIMER\nSDCHECK', 'LDY     TIMER\n        NOP\nSDCHECK');
check('two extra cycles on a field change break the SOUND residual', fieldResidual(replayCase(lateRefresh, sound).sounds).some((v) => v !== 13));
const floor = mutantImage('play.inc', 'LDD     #PLAYW-1\n        LDX     #0', 'LDD     #PLAYW\n        LDX     #$FFFF');
check('rounding down breaks the recorded bb12 durations or write counts', !durationsAgree(floor));
mutants([
  ['a pause written four times as often', 'play.inc', 'PPER    EQU     3460 ', 'PPER    EQU     865 ', 'snd-play-length'],
  ['a tone written twice a period (no middle level)', 'sound.inc', 'TN1     LDA     #VMID           ; 2  the middle\n        STA     ,Y              ; 4', 'TN1     LDA     #VMID           ; 2  the middle\n        NOP\n        NOP', 'snd-play-dac'],
]);
const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
