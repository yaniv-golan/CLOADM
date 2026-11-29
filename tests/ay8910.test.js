// AY-3-8910 / 8912 sound generator (js/chips/ay8910.js). Expected values come from the General Instrument
// AY-3-8910/8912 Programmable Sound Generator Data Manual (1979), section 3 ("Architecture", registers 0 to 17, numbered in octal as the manual does):
//   tone frequency    fT = fCLOCK / (16 TP), TP the 12-bit period (R1 bits 0-3, R0)            (3.2, eq. 1)
//   noise frequency   fN = fCLOCK / (16 NP), NP 5 bits                                         (3.3, eq. 2)
//   envelope          one cycle of 16 steps takes 256 EP clocks (fE = fCLOCK / (256 EP))       (3.6, eq. 4)
//   mixer             R7 bits 0-2 tone off, 3-5 noise off (active low enables); bit 6 port A output (3.4, 3.7)
//   amplitude         regs 010-012 bits 0-3 level, bit 4 M: the envelope instead (3.5)
//   envelope shapes   reg 015 bits CONT, ATT, ALT, HOLD; the 10 distinct waveforms of figure 7      (3.6)
// The chip runs as MAME's stream does, one step per 8 clocks; the noise register and output levels follow
// MAME 0.264 (ay8910.cpp), which the Dragon Alpha comparison checks against MAME's own recording
// (tools/mame-diff/alpha/sound-compare.js).
const Emu = require('./load')();
const { AY8910, AY_VOLUME } = require('../js/chips/ay8910.js');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
void Emu;

const CLOCK = 1e6, STEP = 8;   // samples per second = CLOCK / STEP
const reg = (ay, r, v) => { ay.addressW(r); ay.dataW(v); };
const read = (ay, r) => { ay.addressW(r); return ay.dataR(); };
const out = new Float32Array(3);

// ---- registers
{
  const writes = [];
  const ay = new AY8910({ portAWrite: (v) => writes.push(v), portARead: () => 0x5A });
  check('reset puts $FF on port A (register 7 written for the first time, port A an input)', writes.join() === '255');
  for (let r = 0; r < 16; r++) reg(ay, r, (r * 37 + 11) & 0xff);
  const back = [];
  for (let r = 0; r < 16; r++) back.push(read(ay, r));
  check('registers 0-13 and 15 read back the byte written (the AY-3-8912 as MAME has it)', back.every((v, r) => r === 14 || v === ((r * 37 + 11) & 0xff)), back.join(','));
  check('register 14 reads the port A input', back[14] === 0x5A);
  ay.addressW(0x13);
  check('an address with a non-zero upper nibble deselects the chip: reads $FF', ay.dataR() === 0xff);
  ay.dataW(0x00);
  check('... and data writes are ignored', read(ay, 3) === ((3 * 37 + 11) & 0xff));
  writes.length = 0;
  reg(ay, 7, 0x3F); reg(ay, 14, 0x21);
  check('register 14 written while port A is an input: nothing on the port', writes.length === 0);
  reg(ay, 7, 0x7F);
  check('register 7 bit 6 set: port A drives register 14', writes.join() === '33');
  reg(ay, 14, 0x02);
  check('register 14 written while port A is an output: on the port', writes.join() === '33,2');
  reg(ay, 7, 0x3F);
  check('port A back to input: the port sees $FF', writes.join() === '33,2,255');
}

// ---- tone: fT = fCLOCK / (16 TP)
function toneFreq(tp) {
  const ay = new AY8910();
  reg(ay, 0, tp & 0xff); reg(ay, 1, tp >> 8); reg(ay, 7, 0x3E); reg(ay, 8, 15);
  let prev = null, edges = 0;
  const n = 200000;
  for (let i = 0; i < n; i++) { const v = ay.step(out)[0]; if (prev !== null && v > prev) edges++; prev = v; }
  return edges / (n / (CLOCK / STEP));
}
for (const tp of [1, 100, 0x100, 0xFFF]) {
  const want = CLOCK / (16 * tp), got = toneFreq(tp);
  check(`tone period ${tp}: ${want.toFixed(2)} Hz`, Math.abs(got - want) <= want * 0.002 + 1 / 1.6, got.toFixed(2));
}
check('tone period 0 plays as period 1 (MAME: max(1, period))', Math.abs(toneFreq(0) - CLOCK / 16) < 50);
check('the coarse period has 4 bits: $1F00 plays as $F00', Math.abs(toneFreq(0x1F00) - CLOCK / (16 * 0xF00)) < 0.1);

// ---- mixer: a channel with tone and noise both off outputs its level (sampled sound)
{
  const ay = new AY8910();
  reg(ay, 7, 0x3F); reg(ay, 8, 9);
  const v = new Set();
  for (let i = 0; i < 1000; i++) v.add(ay.step(out)[0]);
  check('tone and noise off: a steady level, the volume\'s', v.size === 1 && v.has(AY_VOLUME[9]));
  reg(ay, 8, 0);
  check('volume 0 is the lowest level', ay.step(out)[0] === AY_VOLUME[0]);
}
check('levels rise with the volume, from -0.125 to 0.375 (MAME\'s normalised table)', AY_VOLUME.every((v, i) => i === 0 || v > AY_VOLUME[i - 1])
  && Math.abs(AY_VOLUME[0] + 0.125) < 1e-6 && Math.abs(AY_VOLUME[15] - 0.375) < 1e-6);

// ---- noise: fN = fCLOCK / (16 NP), a 17-bit shift register (period 2^17 - 1 shifts)
{
  const ay = new AY8910();
  reg(ay, 6, 1); reg(ay, 7, 0x37); reg(ay, 8, 15);
  // the shift register moves once every 2 NP steps; its sequence repeats after 2^17 - 1 moves
  const seen = [ay.rng];
  for (let i = 0; i < 4; i++) { ay.step(out); seen.push(ay.rng); }
  check('NP = 1: the register shifts every second step (fN = fCLOCK / 16)', seen[1] === seen[0] && seen[2] !== seen[1] && seen[3] === seen[2] && seen[4] !== seen[3], seen.join(','));
  const start = ay.rng;
  let moves = 0, prev = ay.rng;
  for (let i = 0; i < 2 * 131072 + 4; i++) { ay.step(out); if (ay.rng !== prev) { moves++; prev = ay.rng; if (ay.rng === start) break; } }
  check('the noise register repeats after 131071 shifts (17 bits, maximal length)', moves === 131071, String(moves));
}

// ---- envelope: 16 steps per ramp, a ramp every 256 EP clocks; the shapes of figure 7
const ENV_SHAPES = {   // per ramp: d down, u up, l stays low, h stays high
  0x0: 'dlll', 0x1: 'dlll', 0x2: 'dlll', 0x3: 'dlll', 0x4: 'ulll', 0x5: 'ulll', 0x6: 'ulll', 0x7: 'ulll',
  0x8: 'dddd', 0x9: 'dlll', 0xA: 'dudu', 0xB: 'dhhh', 0xC: 'uuuu', 0xD: 'uhhh', 0xE: 'udud', 0xF: 'ulll',
};
function envelope(shape, ep) {
  const ay = new AY8910();
  reg(ay, 11, ep & 0xff); reg(ay, 12, ep >> 8); reg(ay, 7, 0x3F); reg(ay, 8, 0x10); reg(ay, 13, shape);
  const vols = [];
  const perStep = 16 * ep / STEP;          // 16 EP clocks per step
  for (let i = 0; i < 64 * perStep; i++) { if (i % perStep === 0) vols.push(ay.envs[0].volume); ay.step(out); }
  return vols;
}
for (const [shape, want] of Object.entries(ENV_SHAPES)) {
  const v = envelope(+shape, 1), ramps = [0, 1, 2, 3].map((k) => v.slice(k * 16, k * 16 + 16));
  // a ramp: 16 steps from 15 down to 0 or 0 up to 15; or held low (0) or high (15)
  const kind = (r) => (r.every((x, i) => x === 15 - i) ? 'd' : r.every((x, i) => x === i) ? 'u' : r.every((x) => x === 0) ? 'l' : r.every((x) => x === 15) ? 'h' : '?');
  const got = ramps.map(kind).join('');
  check(`envelope shape ${(+shape).toString(16).toUpperCase()}: ${want}`, got === want, `${got} (${v.slice(0, 20).join(' ')})`);
}
{
  const v = envelope(0x0C, 3);
  check('envelope period 3: one 16-step ramp in 256 x 3 clocks (sawtooth repeats every 16 steps)', v[0] === v[16] && v[1] === v[17] && v[15] !== v[0]);
}

// ---- snapshots: a playing chip saved and restored continues identically
{
  const a = new AY8910();
  reg(a, 0, 77); reg(a, 2, 33); reg(a, 6, 5); reg(a, 7, 0x30); reg(a, 8, 0x10); reg(a, 9, 12); reg(a, 11, 3); reg(a, 13, 0x0E);
  for (let i = 0; i < 5000; i++) a.step(out);
  const b = new AY8910();
  b.loadState(JSON.parse(JSON.stringify(a.saveState())));
  let same = true;
  for (let i = 0; i < 20000; i++) { const x = Array.from(a.step(out)), y = Array.from(b.step(new Float32Array(3))); if (x.join() !== y.join()) { same = false; break; } }
  check('saveState / loadState (through JSON) continue sample for sample', same);
}

// ---- the envelope table is MAME's m_env_table, not its volume table
// ay8910.cpp:1237-1238 builds a separate table for the envelope: build_single_table(..., m_par_env,
// normalize, m_env_table, 0) - zero_is_off = 0 for the ENVELOPE even on the AY type, whose volume
// table (line 1237) gets m_zero_is_off = 1. The two differ only in whether the level-0 resistor
// counts as driven, and that moves steps 1-14 by up to 0.0046 of the range (the ends agree).
//
// The values below are computed here from the published resistor network (MAME's ay8910_param,
// Matthew Westcott's 2001 measurements, ay8910.cpp:719-725), NOT read back from js/chips/ay8910.js,
// so a table change in the chip cannot make this test agree with itself. The 16 measured levels are
// MAME 0.264's own -wavwrite of a plain dgnalpha playing them on a triangle envelope
// (tests/fixtures/ay8910/dgnalpha-envelope-levels.json), which is the independent oracle for the same
// table. They are reproducible from the repository:
//   node tools/mame-diff/run.js dgnalpha --env-levels
// records alpha/env-levels.asm in MAME 0.264 (our own firmware, no ROMs) and prints the 16 plateau
// medians beside the committed values, agreeing within 0.005 of the range normalised over each one's
// own range. alpha/env-levels.js extracts them; its step grid is the firmware's own envelope period,
// never the fixture.
const AY_RES = [15950, 15350, 15090, 14760, 14275, 13620, 12890, 11370,
  10600, 8590, 7190, 5985, 4820, 3945, 3017, 2345];
const AY_RUP = 800000, AY_RDOWN = 8000000, AY_RL = 1000;
// MAME's build_single_table(rl, par, normalize = 1, tab, zero_is_off). Returns the divider ratio
// normalised 0..1 over its own range (MAME then scales it to -0.25..0.25; the shape is what matters).
function ayTable(zeroIsOff) {
  const t = AY_RES.map((res, j) => {
    let rt = 1 / AY_RDOWN + 1 / AY_RL;
    let rw = 1 / res; rt += 1 / res;
    if (j !== 0 || !zeroIsOff) { rw += 1 / AY_RUP; rt += 1 / AY_RUP; }
    return rw / rt;
  });
  const min = Math.min(...t), max = Math.max(...t);
  return t.map((v) => (v - min) / (max - min));
}
const ENV_LEVELS = ayTable(false);   // m_env_table: zero_is_off = 0
const VOL_LEVELS = ayTable(true);    // m_vol_table: zero_is_off = 1 (the AY's fixed volume)
check('the envelope and volume tables differ at the intermediate steps, and agree at the ends',
  ENV_LEVELS[0] === VOL_LEVELS[0] && ENV_LEVELS[15] === VOL_LEVELS[15]
  && Math.max(...ENV_LEVELS.map((v, j) => Math.abs(v - VOL_LEVELS[j]))) > 0.004,
  `max step ${Math.max(...ENV_LEVELS.map((v, j) => Math.abs(v - VOL_LEVELS[j]))).toFixed(5)}`);
// The AY's envelope output follows m_env_table: drive the envelope through all 16 steps (shape 0x0C,
// period 0: one step per chip step) with tone and noise both off on the channel, record the output at
// each step, and compare the shape with MAME's formula. Keyed by the envelope volume the chip reports,
// so the order the shape visits them in does not matter.
{
  const ay = new AY8910();
  reg(ay, 7, 0x3F); reg(ay, 8, 0x10);         // channel A on the envelope, tone and noise disabled
  reg(ay, 11, 0); reg(ay, 12, 0);             // period 0: one envelope step per chip step
  reg(ay, 13, 0x0C);                          // CONT=1, ATT=1, ALT=0: an up ramp
  const byVolume = new Array(16);
  // step() advances the envelope and then outputs that step, so the volume to key by is the one read
  // AFTER the step (reading it before gives the previous step's volume).
  for (let i = 0; i < 32; i++) { const o = ay.step(out)[0]; const v = ay.envs[0].volume; if (byVolume[v] === undefined) byVolume[v] = o; }
  check('all 16 envelope steps were reached', byVolume.every((v) => v !== undefined));
  const min = Math.min(...byVolume), max = Math.max(...byVolume);
  const got = byVolume.map((v) => (v - min) / (max - min));
  const err = Math.max(...got.map((v, j) => Math.abs(v - ENV_LEVELS[j])));
  const errVol = Math.max(...got.map((v, j) => Math.abs(v - VOL_LEVELS[j])));
  check('the AY envelope follows MAME\'s m_env_table (zero_is_off = 0), not its volume table',
    err < 1e-3 && err < errVol, `max error ${err.toFixed(6)} against m_env_table, ${errVol.toFixed(6)} against the volume table`);
  // and the measured MAME recording agrees with m_env_table twice as well as with the volume table
  const measured = require('./fixtures/ay8910/dgnalpha-envelope-levels.json');
  const mMin = Math.min(...measured), mMax = Math.max(...measured);
  const mn = measured.map((v) => (v - mMin) / (mMax - mMin));
  const eEnv = Math.max(...mn.map((v, j) => Math.abs(v - ENV_LEVELS[j])));
  const eVol = Math.max(...mn.map((v, j) => Math.abs(v - VOL_LEVELS[j])));
  check('MAME 0.264\'s measured dgnalpha envelope levels fit m_env_table better than the volume table',
    eEnv < eVol && eEnv < 0.005, `max residual ${eEnv.toFixed(6)} against m_env_table, ${eVol.toFixed(6)} against the volume table`);
}
// The fixed-volume table is unchanged: MAME builds it with zero_is_off = 1, the existing AY_VOLUME.
{
  const ay = new AY8910({ output: 'legacy' });
  reg(ay, 7, 0x3F); reg(ay, 8, 9);
  check('the fixed-volume table is still the AY volume table (zero_is_off = 1)',
    ay.step(out)[0] === AY_VOLUME[9]);
}

// ---- single output (the Speech/Sound Pak's AY-3-8913, coco_ssc.cpp's AY8910_SINGLE_OUTPUT)
// The expected values are MAME 0.264's own recording, not this code: `coco -ext ssc -wavwrite` with ssc-tone.asm
// (volumes A = 12, B = 6, C = 0, the Pak's x2 gain, 32767 full scale) held four levels for about 120,000 samples
// each, recorded in docs/verification.md: 10,371 (both tones low), 11,110 (B high), 16,407 (A high), 16,994 (both).
{
  const { aySingleLevel } = require('../js/chips/ay8910.js');
  const lsb = (levels) => Math.trunc(Math.fround(2 * aySingleLevel(levels)) * 32767);
  const got = [[0, 0, 0], [0, 6, 0], [12, 0, 0], [12, 6, 0]].map(lsb);
  check('single output: the four levels MAME recorded for volumes 12 and 6', got.join() === '10371,11110,16407,16994', got.join());
  // the network is not a sum: the steps 739, 5297 and 587 are what MAME recorded, and no affine map of a sum fits them
  check('single output: the levels do not add (A+B above silence < A above it + B above it)',
    got[3] - got[0] < (got[2] - got[0]) + (got[1] - got[0]), got.join());
  // THE TEST THAT TELLS A NETWORK FROM A SUM, THROUGH THE CHIP'S OWN OUTPUT PATH. It drives step(), not
  // aySingleLevel alone: the summed output this replaced lived in step(), so a table-only check would not see it
  // come back. Set the mixer to fixed volumes ($3F), then A and B in turn, and read what step() writes.
  //   summed: B's contribution is the same whether or not A drives (the terms do not interact) -> equal.
  //   network: A's pull-up current is shared out, so B's contribution SHRINKS while A drives -> 587 against 739.
  // Every offset a sum could carry cancels in a difference, so no scaled or offset sum can satisfy this.
  // Compared as integer LSB at the Pak's scale (x2 gain, 32767 full scale), never as raw floats: the samples are
  // 32-bit and differ in the last bits, so a raw `!==` would pass on rounding rather than on the physics.
  const chip = new AY8910({ output: 'single' });
  const one = new Float32Array(1);
  const levelAt = (a, b) => {
    reg(chip, 8, a); reg(chip, 9, b); chip.step(one);
    return Math.trunc(Math.fround(one[0] * 2) * 32767);
  };
  reg(chip, 7, 0x3F); reg(chip, 10, 0);
  const sil = levelAt(0, 0), bOnly = levelAt(0, 6), aOnly = levelAt(12, 0), both = levelAt(12, 6);
  const stepB = bOnly - sil, bWhileA = both - aOnly;
  check('single output: a network, not a sum (B\'s step shrinks while A drives, through step())',
    bWhileA !== stepB, `B alone ${stepB}, B while A drives ${bWhileA} LSB`);
  const ay = new AY8910({ output: 'single' });
  reg(ay, 7, 0x3F); reg(ay, 8, 12); reg(ay, 9, 6);
  const o = new Float32Array(1);
  check('single output: step() writes the one output', ay.step(o)[0] === aySingleLevel([12, 6, 0]));
  // an envelope channel counts as driving even at step 0 (MAME's 3D table: n counts a channel on the envelope),
  // so it is not the level of a silent fixed-volume channel
  check('single output: an envelope channel at level 0 is not a silent channel',
    aySingleLevel([0, 0, 0], [true, false, false]) > aySingleLevel([0, 0, 0]));
  let threw = null;
  try { new AY8910({ output: 'stereo' }); } catch (e) { threw = e; }
  check('an unknown output mode is refused', threw && /unknown output mode/.test(threw.message), threw && threw.message);
  check('the legacy table is unchanged for the Alpha (default mode)', new AY8910().output === 'legacy');
}

console.log(fail ? `${fail} failed` : 'all passed');
process.exitCode = fail ? 1 : 0;
