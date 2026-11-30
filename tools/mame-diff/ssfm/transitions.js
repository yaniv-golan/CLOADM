// Run: node tools/mame-diff/ssfm/transitions.js dragon64 [--part=A] [--multi]
//
// What it measures: whether MAME 0.264's resampler explains the SuperSprite FM+ card's audio residual. It builds a
// per-stream model of MAME's chain and scores it against MAME's own recording, two ways, so the two counts in
// docs/verification.md are reproducible.
//
// The model reproduces src/emu/sound.cpp (tag mame0264) for each chip stream: the stream runs faster than 48 kHz (FM
// 49,715 Hz, step 1.036; PSG 223,721 Hz, step 4.66 - both read from the card's own sample periods below, not
// hard-coded), so resampler_sound_update takes the OVERSAMPLED branch, "sum the
// energy" (:1028-1051, output.put at :1049) - a box average of the input samples over each output period - after a
// fixed `1 + floor(step)` input-sample delay (:974, applied at :994). Each output sample averages the chip's held level
// over its own period on an ABSOLUTE 48 kHz grid that never resets per frame. The card's two chip streams and the
// machine's DAC level are each box-averaged this way, summed, mapped to the recording's units (MAME_UNIT and -0.25,
// ssfm/compare.js), and compared sample by sample with MAME's -wavwrite.
//
// Two rules are printed: the every-sample rule (|d| > 2 PCM LSB, as ssfm/compare.js scores) and the steady rule
// (ssc/audio.js: both sides hold one value over three samples). They measure disjoint sets: the steady rule skips every
// transition, which is where the every-sample differences are. The output is the evidence that a faithful model of
// MAME's own output stage does not close the residual. No ROM is read: the firmware is the diagnostic
// tools/mame-diff/ssfm/gen-diag.js builds.
//
// Two modelling assumptions, stated because they are not sourced:
//  - the motherboard's DAC level is box-averaged with NO delay (MAME generates the machine's own sound at the output
//    rate via update_sound, not through this resampler; the delay hardly matters on part A, where the machine's level
//    is static through the sound activity);
//  - the value before a stream's first breakpoint is HELD (MAME's buffer is primed with 0; only the first samples of
//    each stream are affected, and this comparison skips the first samples anyway).
const path = require('path');
const { runMame } = require('../lib/mame');
const { readWav } = require('../cart/audio');
const { loadEmu } = require('../lib/firmware');
const { keepWorkDir } = require('../lib/workdir');
const { trace } = require('./spec');

const [id = 'dragon64', ...flags] = process.argv.slice(2);
const part = (flags.find((f) => f.startsWith('--part=')) || '--part=A').slice(7);
const multi = flags.includes('--multi');
const rate = 48000, seconds = 8, n = rate * seconds, TOL = 2;
const MAP_A = 63 / 16 * 0.125, MAP_B = -0.25;             // MAME_UNIT and MAME's floor (ssfm/compare.js)
const tot = (lv) => Math.trunc(Math.max(-1, Math.min(1, MAP_A * lv + MAP_B)) * 32767);

const t = trace(id, { multi, part });
t.install();
const wav = path.join(t.work, 'mame.wav');
runMame({ ...t, seconds: seconds + 1, lua: '', args: [...t.args, '-nocompressor', '-samplerate', String(rate), '-wavwrite', wav] });
const ref = readWav(wav);

// tap each chip's per-sample output (its value and the exact time it starts) and the machine's own level
const E = loadEmu(), m = t.machine(), card = m.screenCard;
// the card's chip stream rates, read from its own sample periods (attoseconds), not hard-coded
const FM_RATE = Math.round(1e18 / Number(card.fmPeriod)), PSG_RATE = Math.round(1e18 / Number(card.psgPeriod));
const fmS = [], psgS = [], mach = [];
const fmStep = card.fm.step.bind(card.fm), psgStep = card.psg.step.bind(card.psg);
card.fm.step = () => { const at = Number(card.fmNext) / 1e18; const o = fmStep(); fmS.push([at, o[0] + o[1]]); return o; };
card.psg.step = (out) => { const at = Number(card.psgNext) / 1e18; const o = psgStep(out); psgS.push([at, o[0] + o[1] + o[2]]); return o; };
const wasSet = m.setSoundLevel.bind(m);
m.setSoundLevel = (lv) => { mach.push([m.cycle / m.tickHz, lv]); return wasSet(lv); };
for (let f = 0; f < Math.ceil((seconds + 0.05) * m.fps); f++) m.runFrame();
if (m.cpu.pc !== t.haltPc) { console.log(`[${t.label}] our firmware did not reach HALT (pc $${m.cpu.pc.toString(16)})`); process.exitCode = 1; throw new Error('did not reach HALT'); }

// mean of a step signal over [t0,t1), from its breakpoints (times, values), continuing at index k
function meanOver(times, vals, t0, t1, k) {
  let acc = 0, at = t0, j = k;
  while (j + 1 < times.length && times[j + 1] < t1) { const c = Math.max(times[j + 1], t0); acc += vals[j] * (c - at); at = c; j++; }
  acc += vals[j] * (t1 - at);
  return { m: acc / (t1 - t0), k: j };
}
// a stream box-averaged on the absolute 48 kHz grid, delayed by `lat` seconds (MAME's 1+floor(step) input samples)
function boxStream(times, vals, lat) {
  const out = new Float64Array(n); let k = 0;
  for (let i = 0; i < n; i++) {
    const t0 = i / rate - lat, t1 = (i + 1) / rate - lat;
    while (k + 1 < times.length && times[k + 1] <= t0) k++;
    const r = meanOver(times, vals, t0, t1, k); out[i] = r.m; k = r.k;
  }
  return out;
}
const fmBox = boxStream(fmS.map((x) => x[0]), fmS.map((x) => x[1]), (1 + Math.floor(FM_RATE / rate)) / FM_RATE);
const psgBox = boxStream(psgS.map((x) => x[0]), psgS.map((x) => x[1]), (1 + Math.floor(PSG_RATE / rate)) / PSG_RATE);
const machBox = boxStream(mach.map((x) => x[0]), mach.map((x) => x[1]), 0);
const O = new Int32Array(n);
for (let i = 0; i < n; i++) O[i] = tot(machBox[i] + (fmBox[i] + psgBox[i]) / MAP_A);
const M = ref.channels[0];

let every = 0, everyN = 0;
for (let i = 6; i < n - 6; i++) { everyN++; if (Math.abs(M[i] - O[i]) > TOL) every++; }
function steady(shift) {
  let over = 0, cmp = 0;
  for (let i = 100; i < n - 100; i++) {
    const o = O[i - shift];
    if (O[i - shift - 1] !== o || O[i - shift + 1] !== o) continue;
    if (M[i - 1] !== M[i] || M[i + 1] !== M[i]) continue;
    cmp++; if (Math.abs(M[i] - o) > TOL) over++;
  }
  return { over, cmp };
}
let plateauOver = 0, plateauN = 0, transOver = 0, transN = 0;
for (let i = 4; i < n - 4; i++) {
  const flat = M[i - 1] === M[i] && M[i + 1] === M[i] && M[i - 2] === M[i] && M[i + 2] === M[i];
  const bad = Math.abs(M[i] - O[i]) > TOL;
  if (flat) { plateauN++; if (bad) plateauOver++; } else { transN++; if (bad) transOver++; }
}
const s0 = steady(0), s1 = steady(1);
console.log(`[${t.label}] per-stream resampler model (box + 1+floor(step) delay, absolute grid):`);
console.log(`[${t.label}] every sample: ${every} of ${everyN} over ${TOL} PCM LSB`);
console.log(`[${t.label}] plateaus (MAME flat over 5): ${plateauOver} of ${plateauN} over; transitions: ${transOver} of ${transN} over`);
console.log(`[${t.label}] steady rule: ${s0.over} of ${s0.cmp} (shift 0), ${s1.over} of ${s1.cmp} (shift 1)`);
keepWorkDir(t.work, 'paired WAV recordings');
