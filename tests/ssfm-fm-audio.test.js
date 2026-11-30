// Run: node tests/ssfm-fm-audio.test.js
//
// A single FM register write reaches the card's audio (634 finding 3). The card's own contribution is
// speakerLevel() = (fmLevel + psgLevel) / MAME_UNIT (js/machines/ssfm.js); a keyed OPLL note must move it, and never
// past one carrier's peak divided by MAME_UNIT. The machine's output must then follow: two identical machines, one
// keyed and one not, differ in their audio samples, because the machine's own DAC level is the same on both and the
// difference is the card's contribution alone (which is small - MAME gives the card a speaker of its own, and the
// SSFM audio comparison scores the machine's level, not the chip taps: ssfm/compare.js).
//
// The expected bound is derived from the register meaning and the chip's own scale, not from this run: the OPLL's
// carrier `dac` peaks at 256 and the chip scales it by trunc(melody*128/9)/32768 = 0.1111 of full scale
// (js/chips/ym2413.js:259); the card divides its stream by MAME_UNIT as it joins the machine (ssfm.js speakerLevel).
// The mutant "FM data writes dropped" leaves the card's output at its quiet level, which the note check fails on.
const assert = require('node:assert/strict');
const E = require('./load')();
const base = 0xff70;                       // the card's native base (a CoCo 2B has no Multi-Pak option here: native)
const MAME_UNIT = 63 / 16 * 0.125;         // js/machines/alpha.js
const CHIP_PEAK = Math.trunc(256 * 128 / 9) / 32768;
const CARD_PEAK = CHIP_PEAK / MAME_UNIT;   // the card's own output for one carrier at full scale
function fresh() {
  const m = E.createMachine('coco2b');
  const card = new E.SuperSpriteFM();
  m.insertCartridge(card); m.reset(true);
  m.write(base + 12, 7); m.write(base + 13, 0);    // PSG mixer R7 = 0: all SSG channels off, the card carries FM alone
  return { m, card };
}
const patch = [[0, 0x21], [1, 0x22], [2, 0x1d], [3, 0x07], [4, 0x82], [5, 0x8f], [6, 0x10], [7, 0x07]];
function keyOn(m) {
  const fm = (r, v) => { m.write(base + 6, r); m.write(base + 7, v); };
  for (const [r, v] of patch) fm(r, v);
  fm(0x20, 5); fm(0x30, 0x10); fm(0x10, 0xaa); fm(0x20, 0x17);
}
// the card's output over a real sounding stretch: cycles, so the OPLL's own samples are covered
function cardPeak(m, card, quiet) {
  let peak = 0;
  for (let f = 0; f < 6; f++) for (let k = 0; k < 1500; k++) { m.runCycles(m.cycle + 1); peak = Math.max(peak, Math.abs(card.speakerLevel() - quiet)); }
  return peak;
}
{
  const { m, card } = fresh();
  const quiet = card.speakerLevel();
  keyOn(m);
  const peak = cardPeak(m, card, quiet);
  // THE ASSERTION IS THE AUDIO, not a register readback: a keyed note the chip never received would leave the card's
  // output at its quiet level (peak 0). The registers are shown for the report only, so that "FM data writes dropped"
  // is caught here rather than by a readback that happens to run first.
  const readback = `regs $20=$${card.fm.regs[0x20].toString(16)} $10=$${card.fm.regs[0x10].toString(16)}`;
  assert.ok(peak > 0, `the card's output moves once the FM note is keyed (peak ${peak}; ${readback})`);
  assert.ok(peak <= CARD_PEAK + 1e-9,
    `the note never exceeds one OPLL carrier's ${CARD_PEAK.toFixed(4)} at the card's output (peak ${peak.toFixed(4)}; ${readback})`);
}
{
  const samples = (key) => {
    const { m, card } = fresh();
    if (key) keyOn(m);
    const rate = 48000, chunks = [];
    const out = new E.AudioOutput(rate, { buffered: () => 0, write: (c) => chunks.push(c.slice()) }, { highPass: false });
    out.volume = 1;
    for (let f = 0; f < 9; f++) { m.runFrame(); out.push(m.audioEvents, m.frameCycles, m.fps); }
    return chunks.flatMap((c) => Array.from(c));
  };
  const a = samples(true), b = samples(false);
  let moved = false;
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (Math.abs(a[i] - b[i]) > 1e-4) { moved = true; break; }
  assert.ok(moved, 'the keyed note changes the machine\'s audio samples (compared with an identical un-keyed machine)');
}
{
  // the mutant this test guards: FM data writes dropped. The chip never sees the key, and the card's output never moves.
  const { m, card } = fresh();
  const quiet = card.speakerLevel();
  const wasData = card.fm.dataW.bind(card.fm);
  card.fm.dataW = () => {};
  keyOn(m);
  const peak = cardPeak(m, card, quiet);
  card.fm.dataW = wasData;
  assert.equal(card.fm.regs[0x20], 0, 'with data writes dropped the chip never saw the key');
  assert.equal(peak, 0, 'the mutant leaves the card\'s output unmoved, so the note check fails it');
}
console.log('all FM register writes reach the card\'s audio checks passed');
