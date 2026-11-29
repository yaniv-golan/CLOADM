// alpha/env-levels.js: extract the AY-3-8912's 16 envelope levels from a MAME -wavwrite recording of
// alpha/env-levels.asm, and compare them with tests/fixtures/ay8910/dgnalpha-envelope-levels.json.
//
// env-levels.asm puts channel A on the envelope with the tone and noise gates off, so the channel's level is one
// envelope step and holds for a whole envelope period: each of the 16 levels is a flat plateau. The ramp climbs
// one level per step into level 15, and the top plateau is held for two steps (the triangle's turn).
//
// The grid has two parts, and neither comes from the fixture:
//   - the step time is the firmware's own, from its envelope period register and the chip's timing:
//     period $2000 x m_step 2 / the envelope clock (the AY stream is clock/8, so 1 MHz / 8 = 125 kHz);
//     the recording must show its plateaus that far apart, and the extractor fails if it does not.
//   - the ramp starts 15 steps before the top plateau, whose start the recording gives directly.
// Each level is the median of the middle of its window: the median rejects MAME's slow DC drift and the ~234 Hz
// ripple of its output path, neither of which follows the envelope.
//
//   node tools/mame-diff/run.js dgnalpha --env-levels        record our firmware in MAME 0.264 and compare
//   node tools/mame-diff/alpha/env-levels.js <mame.wav>      extract from a recording already made
//
// The committed fixture is only read, never written.
const fs = require('fs'), path = require('path');
const { loadEmu, assembleFile, romImage, writeRoms } = require('../lib/firmware');
const { runMame } = require('../lib/mame');
const { workDir, keepWorkDir } = require('../lib/workdir');
const FIXTURE = path.join(__dirname, '../../../tests/fixtures/ay8910/dgnalpha-envelope-levels.json');
const RATE = 48000;
const LEVELS = 16;
// env-levels.asm registers 11 and 12 write the envelope period as $2000; the AY steps the envelope every
// period x m_step stream samples, m_step = 2 on the AY (MAME's set_type: PSG_TYPE_AY), and the stream runs at
// the chip clock / 8 (js/machines/alpha.js: the AY at 1 MHz, 125 kHz stream).
const ENV_PERIOD = 0x2000, ENV_STEP = 2, AY_STREAM_HZ = 1000000 / 8;
const STEP = ENV_PERIOD * ENV_STEP / AY_STREAM_HZ;    // 0.131072 s
const TOL = 0.004;          // a 25 ms level that moves more than this is a step, not ripple
const MIN_PLATEAU = 0.060;  // a plateau shorter than this is a step edge the smoothing split, not a level
const TRIM = 0.030;         // seconds skipped at each end of a window (a step's edge is smeared over a few ms)
const SPACING_TOL = 0.010;  // the recording's plateau spacing must agree with the firmware's step within this
const FLAT = 0.10;          // a window varying by more than this share of the range means the grid is wrong

function readWav(file) {
  const b = fs.readFileSync(file);
  let p = 12, fmt = null, data = null;
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4), size = b.readUInt32LE(p + 4);
    if (id === 'fmt ') fmt = { channels: b.readUInt16LE(p + 10), rate: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22) };
    if (id === 'data') data = b.subarray(p + 8, p + 8 + size);
    p += 8 + size + (size & 1);
  }
  if (!fmt || !data || fmt.bits !== 16) throw new Error(`${file}: not a 16-bit PCM WAV`);
  const n = data.length / 2 / fmt.channels, out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = data.readInt16LE(i * 2 * fmt.channels) / 32768;
  return { rate: fmt.rate, samples: out };
}
const median = (a) => { const s = Float64Array.from(a).sort(); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// the flat plateaus of a recording, in seconds: [{ start, end, level }]
function plateaus(samples, rate) {
  const B = Math.max(1, Math.round(0.005 * rate));      // 5 ms blocks
  const nb = Math.floor(samples.length / B);
  const blk = new Float64Array(nb);
  for (let i = 0; i < nb; i++) blk[i] = median(samples.subarray(i * B, (i + 1) * B));
  // a 5-block (25 ms) rolling median: removes the ~234 Hz ripple without moving a step's edge more than ~10 ms
  const sm = new Float64Array(nb);
  for (let i = 0; i < nb; i++) sm[i] = median(blk.subarray(Math.max(0, i - 2), Math.min(nb, i + 3)));
  const segs = [];
  let start = 0;
  for (let i = 1; i < nb; i++) {
    const cur = median(sm.subarray(start, i));
    if (Math.abs(sm[i] - cur) > TOL) { segs.push([start, i, cur]); start = i; }
  }
  segs.push([start, nb, median(sm.subarray(start, nb))]);
  const merged = [];
  for (const s of segs) {
    if (merged.length && Math.abs(s[2] - merged[merged.length - 1][2]) <= TOL) merged[merged.length - 1][1] = s[1];
    else merged.push(s.slice());
  }
  return merged.map(([a, b, level]) => ({ start: a * B / rate, end: b * B / rate, level }))
    .filter((p) => p.end - p.start >= MIN_PLATEAU);
}

// the 16 envelope levels, and the grid they were read on
function levels(samples, rate) {
  const pl = plateaus(samples, rate);
  if (pl.length < 18) throw new Error(`only ${pl.length} plateaus: the recording does not show the ramp`);
  const top = Math.max(...pl.map((p) => p.level));
  // the FIRST time the envelope reaches level 15: the triangle's peak, which the firmware holds for two steps. The
  // attack-hold pass later reaches 15 too and holds it much longer (until its shape is written), so the longest
  // top plateau is the wrong one to anchor on.
  const peak = pl.filter((p) => p.level > top - TOL).reduce((a, b) => (b.start < a.start ? b : a));
  // the recording must step where the firmware says: compare the spacings between the ramp's plateau starts
  const ramp = pl.filter((p) => p.start < peak.start);
  const gaps = ramp.slice(-8).map((p, i, a) => (i ? p.start - a[i - 1].start : NaN)).filter((g) => g > 0 && g < 2);
  const observed = median(gaps);
  if (!(Math.abs(observed - STEP) <= SPACING_TOL)) {
    throw new Error(`the recording steps every ${(observed * 1000).toFixed(1)} ms, but env-levels.asm's period $${ENV_PERIOD.toString(16)} gives ${(STEP * 1000).toFixed(1)} ms: the recording is not of this firmware`);
  }
  const t0 = peak.start - (LEVELS - 1) * STEP;          // the step up into level 0
  const range = top - Math.min(...pl.map((p) => p.level));
  const out = [], flat = [];
  for (let k = 0; k < LEVELS; k++) {
    const a = Math.max(0, Math.round((t0 + k * STEP + TRIM) * rate));
    const b = Math.min(samples.length, Math.round((t0 + (k + 1) * STEP - TRIM) * rate));
    if (b - a < rate * 0.005) throw new Error(`level ${k}: ${((b - a) / rate * 1000).toFixed(0)} ms of window, too short to read`);
    const w = samples.subarray(a, b), m = median(w);
    let q = 0; for (let i = 0; i < w.length; i++) q += (w[i] - m) ** 2;
    out.push(m); flat.push(Math.sqrt(q / w.length) / range);
  }
  const worst = Math.max(...flat);
  if (worst > FLAT) throw new Error(`the grid is not flat: a window varies by ${(worst * 100).toFixed(1)}% of the range`);
  return { levels: out, step: STEP, observed, rampStart: t0, peakStart: peak.start, plateaus: pl.length, flatness: worst };
}

// compare a recording with the committed fixture, each normalised over its own range as the test does
function compareWithFixture(file) {
  const wav = readWav(file), got = levels(wav.samples, wav.rate);
  const measured = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  const norm = (v, lo, hi) => (v - lo) / (hi - lo);
  const gI = [Math.min(...got.levels), Math.max(...got.levels)];
  const fI = [Math.min(...measured), Math.max(...measured)];
  const raw = Math.max(...got.levels.map((v, j) => Math.abs(v - measured[j])));
  const err = Math.max(...got.levels.map((v, j) => Math.abs(norm(v, ...gI) - norm(measured[j], ...fI))));
  console.log(`envelope step ${(got.step * 1000).toFixed(2)} ms (the recording steps every ${(got.observed * 1000).toFixed(2)} ms) over ${got.plateaus} plateaus; ramp starts ${got.rampStart.toFixed(4)} s, peak at ${got.peakStart.toFixed(4)} s; the worst window varies by ${(got.flatness * 100).toFixed(2)}% of the range`);
  console.log('plateau medians, channel 0 (committed fixture beside):');
  got.levels.forEach((v, j) => console.log(`  level ${String(j).padStart(2)}: ${v.toFixed(6)}  (${measured[j].toFixed(6)})`));
  const ok = err < 0.005;
  console.log(`against the fixture, each normalised over its own range: ${err.toFixed(6)} at most (raw ${raw.toFixed(6)}) - ${ok ? 'reproduced' : 'NOT reproduced (over 0.005)'}`);
  return ok;
}

function compare(profileId, { work = workDir(`${profileId}-env-levels`), keep = false } = {}) {
  if (keep) keepWorkDir(work, '--keep');
  const Emu = loadEmu(), profile = Emu.profiles[profileId];
  const asm = assembleFile(path.join(__dirname, 'env-levels.asm'), '6809');
  const slots = { boot: romImage(asm, 0xA000, 0x2000, 0x00), basic: new Uint8Array(0x4000).fill(0x12) };
  // the firmware must reach its HALT, or the recording is not of the whole program
  const m = Emu.createMachine(profileId, { mameCompat: true });
  m.setRoms(slots); m.reset(true);
  const halt = asm.symbols.get('HALT');
  for (let f = 0; f < 60 * 12 && m.cpu.pc !== halt; f++) m.runFrame();
  if (m.cpu.pc !== halt) { console.log(`[${profileId} env-levels] our firmware did NOT reach HALT`); return 1; }
  // MAME records the same firmware as a plain dgnalpha's boot ROM (no -ext), as the browser's machine runs it
  fs.mkdirSync(work, { recursive: true });
  const files = {};
  for (const sl of profile.roms) files[sl.files[0]] = slots[sl.id];
  writeRoms(work, profile.mame, files);
  const wavFile = path.join(work, 'mame.wav');
  try { fs.unlinkSync(wavFile); } catch (e) { /* none */ }
  runMame({ work, system: profile.mame, lua: '', seconds: 12, args: ['-ext', '', '-wavwrite', wavFile, '-samplerate', String(RATE)] });
  const wav = readWav(wavFile);
  if (wav.rate !== RATE) throw new Error(`MAME wrote ${wav.rate} Hz, not ${RATE}`);
  const silence = median(wav.samples.subarray(wav.samples.length - RATE));
  if (Math.abs(silence) < 0.10) throw new Error(`the recording ends at ${silence.toFixed(4)}, not the AY's silent level: MAME stopped before the firmware silenced and halted`);
  let ok;
  try { ok = compareWithFixture(wavFile); } finally { if (!keep) try { fs.unlinkSync(wavFile); } catch (e) { /* none */ } }
  return ok ? 0 : 1;
}

module.exports = { compare, compareWithFixture, levels, plateaus, readWav, FIXTURE, RATE, STEP };

if (require.main === module) {
  const file = process.argv[2];
  if (!file) { console.log('usage: node tools/mame-diff/alpha/env-levels.js <mame.wav>  (or run.js dgnalpha --env-levels)'); process.exitCode = 2; }
  else process.exitCode = compareWithFixture(file) ? 0 : 1;
}
