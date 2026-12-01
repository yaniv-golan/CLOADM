// --cb2-crb: the PIA's four control lines against MAME's -wavwrite. cb2-crb.asm walks PIA1's CRB through the values
// whose CB2 behaviour the chip has to get right (and, for the last windows, PIA0's CRA/CRB), one window each, with
// a port B write / read between some of them. The sound level in each window says whether SNDEN and each mux select
// line are high, so ONE recording checks all four lines.
//
// Every window's expected level is a PREDICTION from MAME 0.264's source (6821pia.cpp control_a_w/control_b_w,
// port_b_w/port_b_r, cb2_output; coco.cpp update_sound + dac.cpp), not a fit to this run:
//   control_b_w: latch = CRB4 ? CRB3 : 1, on EVERY write;   port_b_w: in strobe mode latch = 0, then CRB3
//   control_a_w: CA2 an output only with CRA5; set/reset -> CRA3, strobe -> 1 (if it was 0), an INPUT -> pulled
//                high and its handler told 1
//   update_sound: while SNDEN high recompute for the mux (0 DAC, 1/2 the 0x20 biases, 3 zero); while low hold.
//
// The level scale: ours is DAC value / 63 (plus 32/63 for PB1); MAME's is (-1 + dac/16) * 0.125 (+-0.125 for PB1),
// so A = 63/16 * 0.125 and B = -0.25 take ours to MAME's (the constants sam/dac-sound.js and snden-hold.js use).
const fs = require('fs'), path = require('path');
const { loadEmu, assembleFile, romImage, writeProfileRoms } = require('../lib/firmware');
const { runMame } = require('../lib/mame');
const { workDir, keepWorkDir } = require('../lib/workdir');
const { readWav } = require('../alpha/sound-compare.js');

const RATE = 48000;
const TOL = 0.02;              // PCM units; the plateaus measure with sd 0.0000
const A = 63 / 16 * 0.125;
const B = -0.25;
const pred6 = (dac) => (-1 + dac / 16) * 0.125;
const ONEBIT = 0.125;
const D63 = pred6(63) - ONEBIT;   // 0.2422: mux 0 at DAC 63, PB1 low
const BIAS = pred6(32) - ONEBIT;  // 0.0000: the cassette / cartridge 0x20 bias
const ZERO = pred6(0) - ONEBIT;   // -0.2500: mux 3

// each window: its name and the level MAME's source predicts. HOLD means "the same level as the window before"
// (SNDEN low holds; a write that changes nothing holds too). Filled in below with the running value.
const NAMES = [
  'prime ON DAC 63', 'CRB $00 (bits 5,4 clear) DAC 0',
  'prime ON DAC 63', 'CRB $04 (data register) DAC 0',
  'prime ON DAC 63', 'CRB $10 (set/reset bit3=0) DAC 0',
  'prime ON DAC 63', 'CRB $18 (set/reset bit3=1, bit5=0) DAC 0',
  'prime ON DAC 63', 'CRB $20 (bit5, strobe) DAC 0',
  'prime ON DAC 63', 'CRB $24 + port B write DAC 0',
  'prime ON DAC 63', 'CRB $38 (set/reset bit3=1) DAC 0',
  'prime ON DAC 63', 'port B read under CRB $38 DAC 0',
  'prime ON DAC 63', 'CRB $30 (set/reset bit3=0) DAC 0',
  'prime ON DAC 63', 'P0 CRA $3C -> SEL1 (mux 1)',
  'prime ON DAC 63', 'P0 CRB $3C -> SEL2 (mux 2)',
  'prime ON DAC 63', 'both SELs (mux 3)',
  'prime ON DAC 63', 'P0 CRA $00 (input, pulled up) -> mux 1',
  'mux 0, SNDEN on, DAC 63', 'P0 CRB $00 (input): SEL2 latch loads 1 -> mux 2',
  'prime ON DAC 63', 'both SELs low -> mux 0, DAC 63',
  'mux 1 (SEL1), DAC 0', 'P0 CRA $00 (input): SEL1 latch HOLDs -> mux 1, DAC 63 ignored',
  'prime ON DAC 63', 'SEL2 high (mux 2), DAC 0', 'P0 CRB $00 (input): SEL2 latch HOLDs -> mux 2',
  'prime ON DAC 63', 'P0 CRA $24 (CA2 out, strobe, bit3 clear): a CA1 (HSYNC) edge restores SEL1 -> mux 1',
];
// the running level each window should hold, from the source (see the header's rules)
const PRED = [];

function ourRun(id, slots, symbolOf) {
  const Emu = loadEmu();
  const m = Emu.createMachine(id, { mameCompat: true });
  m.setRoms(slots); m.reset(true);
  const PHASE = symbolOf('PHASE'), halt = symbolOf('HALT');
  const levels = [], starts = [];
  let last = 0;
  for (let f = 0; f < 60 * 60 && m.cpu.pc !== halt; f++) {
    const before = m.soundLevel;
    m.runFrame();
    if (m.ram[PHASE] !== last) {
      last = m.ram[PHASE];
      if (last > 1) levels[last - 2] = before;
      starts[last - 1] = m.frameBase;
    }
  }
  levels[last - 1] = m.soundLevel;
  return { m, levels, starts, halted: m.cpu.pc === halt };
}

// The image MAME and our machine see, at the profile's own ROM window: the SAM machines have BASIC from $8000 (a
// 16K slot) and the CoCo 3 from $C000 (a 32K one), so the same firmware source is assembled ORG $A000 and placed at
// (ROM base - $A000) inside each slot. The firmware's ORG is what MAME's ROM image equally holds.
function install(profile, asm) {
  const slot0 = profile.roms.find((r) => !r.chip);
  const base = slot0.at;                      // $8000 on a Dragon/CoCo 1-2, $C000 on the CoCo 3
  const image = romImage(asm, base, slot0.size, 0x12);
  const slots = {};
  for (const sl of profile.roms) if (!sl.chip) slots[sl.id] = image.slice(sl.at - base, sl.at - base + sl.size);
  return { image, slots, base };
}

function compare(profileId, { work = workDir(`${profileId}-cb2-crb`), keep = false, oursOnly = false } = {}) {
  if (keep) keepWorkDir(work, '--keep');
  const Emu = loadEmu(), profile = Emu.profiles[profileId];
  const asm = assembleFile(path.join(__dirname, 'cb2-crb.asm'), '6809');
  const { image, slots } = install(profile, asm);
  const o = ourRun(profileId, slots, (k) => asm.symbols.get(k));
  if (!o.halted) { console.log(`[${profileId} cb2 crb] our firmware did NOT reach HALT`); return 1; }

  let failed = 0;
  const report = (k, mame, sd) => {
    const pred = PRED[k], our = A * o.levels[k] + B;
    const okOurs = Math.abs(our - pred) <= TOL;
    const okMame = mame === null || Math.abs(mame - pred) <= TOL;
    if (!okOurs || !okMame) failed++;
    console.log(`[${profileId} cb2 crb] ${okOurs && okMame ? 'ok  ' : 'FAIL'} ${String(k + 1).padStart(2)} ` +
      `${NAMES[k].padEnd(34)} ours ${our.toFixed(4).padStart(7)}  MAME ${(mame === null ? '-' : mame.toFixed(4)).padStart(7)}` +
      `${sd === undefined ? '' : `  sd ${sd.toFixed(4)}`}  predicted ${pred.toFixed(4).padStart(7)}`);
  };
  if (oursOnly) {
    for (let k = 0; k < PRED.length; k++) report(k, null);
    console.log(`[${profileId} cb2 crb] ${failed ? `${failed} windows FAIL` : 'every window matches the source (ours only)'}`);
    return failed ? 1 : 0;
  }

  fs.mkdirSync(work, { recursive: true });
  writeProfileRoms(work, profile, slots);
  const wavFile = path.join(work, 'mame.wav');
  try { fs.unlinkSync(wavFile); } catch (e) { /* none */ }
  runMame({ work, system: profile.mame, lua: '', seconds: Math.ceil(o.m.frameBase / o.m.tickHz) + 2,
    args: ['-ext', '', '-wavwrite', wavFile, '-samplerate', String(RATE)] });
  const w = readWav(wavFile);
  if (w.rate !== RATE) { console.log(`[${profileId} cb2 crb] MAME wrote ${w.rate} Hz, not ${RATE}`); return 1; }
  const M = w.samples;
  const tickToSamp = (t) => Math.floor(t / o.m.tickHz * RATE);
  const sampOf = o.starts.map((t) => (t === undefined ? undefined : tickToSamp(t)));
  const firstStep = (() => { for (let i = 1; i < M.length; i++) if (Math.abs(M[i] - M[i - 1]) > TOL) return i; return -1; })();
  const shift = firstStep >= 0 && sampOf[0] !== undefined ? firstStep - sampOf[0] : 0;
  const win = (k) => {
    const a = sampOf[k], b = sampOf[k + 1] === undefined ? M.length : sampOf[k + 1];
    if (a === undefined) return { mean: NaN };
    const s0 = a + shift, s1 = b + shift;
    if (!(s1 > s0)) return { mean: NaN };
    const lo = s0 + Math.floor((s1 - s0) * 0.25), hi = s0 + Math.floor((s1 - s0) * 0.75);
    let sum = 0, n = 0, sq = 0;
    for (let i = Math.max(0, lo); i < Math.min(M.length, hi); i++) { sum += M[i]; n++; sq += M[i] * M[i]; }
    const mean = sum / n;
    return { mean, sd: Math.sqrt(Math.max(0, sq / n - mean * mean)) };
  };
  for (let k = 0; k < PRED.length; k++) {
    const v = win(k);
    report(k, Number.isNaN(v.mean) ? null : v.mean, v.sd);
  }
  if (!keep) try { fs.unlinkSync(wavFile); } catch (e) { /* none */ }
  console.log(`[${profileId} cb2 crb] ${failed ? `${failed} windows FAIL` : 'every window matches the source'}`);
  return failed ? 1 : 0;
}

function setup(profileId) {
  const Emu = loadEmu(), profile = Emu.profiles[profileId];
  const asm = assembleFile(path.join(__dirname, 'cb2-crb.asm'), '6809');
  const { slots } = install(profile, asm);
  const m = Emu.createMachine(profileId, { mameCompat: true });
  m.setRoms(slots); m.reset(true);
  return { m, halt: asm.symbols.get('HALT'), PHASE: asm.symbols.get('PHASE') };
}

module.exports = { compare, setup, PRED, NAMES };

// The prediction for every window, from the source: a prime is ON at DAC 63 (D63); each test window's DAC 0 is
// taken by the level only if SNDEN is high there (else it holds D63), and the four PIA0 windows recompute for their
// mux. See the firmware header for the rule each one tests.
PRED.push(
  D63, ZERO,           // w1..w2   CRB $00: MAME's strobe branch loads 1 -> ON, so DAC 0 is taken
  D63, ZERO,           // w3..w4   CRB $04 (data register, strobe): ON
  D63, D63,            // w5..w6   CRB $10 (set/reset, bit3 0): OFF -> hold; agrees today
  D63, ZERO,           // w7..w8   CRB $18 (set/reset, bit3 1, bit5 0): ON  <- ours says OFF today
  D63, ZERO,           // w9..w10  CRB $20 (bit5, strobe): ON
  D63, D63,            // w11..w12 CRB $24 + a port B data write: the strobe branch -> 0 -> OFF -> hold
  D63, ZERO,           // w13..w14 CRB $38 (set/reset, bit3 1): ON
  D63, ZERO,           // w15..w16 a port B read under $38: no CB1 flag pending, so nothing moves -> ON
  D63, D63,            // w17..w18 CRB $30 (set/reset, bit3 0): OFF -> hold
  D63, BIAS,           // w19..w20 SEL1 -> mux 1
  D63, BIAS,           // w21..w22 SEL2 -> mux 2
  D63, ZERO,           // w23..w24 both -> mux 3
  D63, D63,            // w25..w26 CRA an input: MAME tells the handler 1 but does NOT clear the latch, and sel1()
                       //          reads the latch, so mux 0 (verified against MAME)
  D63, BIAS,           // w27..w28 CRB $00 from mux 0: the strobe branch loads 1 -> SEL2 -> mux 2
  D63, D63,            // w29..w30 mux 0 at DAC 63
  BIAS, BIAS,          // w31..w32 mux 1: the DAC 63 is NOT taken -> SEL1's latch held high
  D63, BIAS, BIAS,     // w33..w35 prime, then mux 2, then CRB $00: SEL2's latch holds -> mux 2
  D63, BIAS,           // w36..w37: w36 is the prime itself (mux 0, DAC 63 -> D63), before the CRA $24 write. w37 is
                       //          after P0 CRA $24 (CA2 output, strobe, bit 3 clear: latch 0) AND a HSYNC edge on
                       //          CA1: MAME's ca1_w :916-917 restores the latch to 1 -> SEL1 high -> mux 1 (the
                       //          bias, DAC ignored). WITHOUT the restore SEL1 stays 0 -> w37 would read D63 (0.2422).
                       //          MAME 0.264 and ours both give 0.0000 here (run.js dragon64 --cb2-crb, 0.264 container).
);
