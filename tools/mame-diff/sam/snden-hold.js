// --snden-hold: the sound level while SNDEN (PIA1 CB2) is on and off, mux by mux, against MAME's -wavwrite.
//
// snden-hold.asm drives twenty windows, each separated by a long gap from the firmware's own delay loop. The level in
// each is a PREDICTION of MAME 0.264's source (coco.cpp update_sound(), dac.cpp), not a fit to this run: the level is
// recomputed while SNDEN is high -- for EVERY mux (0 the DAC, 1 the cassette bias, 2 the cartridge bias, 3 zero) --
// because the guard is `(status & SOUNDMUX_ENABLE) != 0` and SOUNDMUX_ENABLE is SNDEN alone; while SNDEN is low the
// level holds whatever it was. Every window's level, on both sides, must equal its prediction within TOL.
//
// What the windows test:
//   w1..w4   mux0 ON, OFF, and two DAC writes that land inside the off window: the level must hold through both
//   w5       ON again: the value written while off applies now (it was never lost)
//   w6..w8   OFF, then the 1-bit sound (PB1) high and low: it cannot be disabled, it adds a fixed step
//   w9..w11  an enabled control, then a hold across a DAC write in a second off window
//   w12..w13 mux0 ON at 0.2422, then mux3 ON with a DAC write: mux3 recomputes to 0 (the guard is SNDEN alone); a
//            model that held outside the DAC mux would keep 0.2422 here
//   w14..w16 mux0 ON at 0.2422, then mux3 with SNDEN off (a hold after dropping from mux3 keeps 0.2422), then mux0
//            off with a DAC write (still a hold, across the mux change)
//   w17..w18 mux0 ON at 0.2422, then mux2 ON with a DAC write: the cartridge bias recomputes to 0
//   w19..w20 mux0 ON at 0.2422, then mux1 ON: the cassette bias recomputes to 0
//
// Our machine's level is in its own scale (DAC 63 is 1.0, the 1-bit adds 32/63); MAME's is the source's
// (-1 + dac/16)*0.125 for the 6-bit DAC plus +-0.125 for the 1-bit (dac.cpp: the mapper scales to 0..2, dac_gain_bw
// doubles it, the range is -1..1, and the route is 0.125). A and B below take ours to MAME's scale; both are the
// source's constants, not a fit.
//
// Windows: ours gives the tick each phase starts; MAME's run is the same firmware, so its windows are those ticks
// shifted by ONE global offset, fitted on MAME's first step. Each window's mean is its middle 50%, and the spread
// is reported so a window that straddles a step shows instead of being averaged away.
//
// Why not sample by sample: MAME resamples its stream through its own filter and starts its sample clock elsewhere
// (alpha/sound-compare.js).
const fs = require('fs'), path = require('path');
const { loadEmu, assembleFile, romImage, writeProfileRoms } = require('../lib/firmware');
const { runMame } = require('../lib/mame');
const { workDir, keepWorkDir } = require('../lib/workdir');
const { readWav } = require('../alpha/sound-compare.js');

const RATE = 48000;
const TOL = 0.02;             // PCM units; the plateaus measure with sd 0.0000, so this is loose
const A = 63 / 16 * 0.125;    // MAME_UNIT (sam/dac-sound.js): our level 1 is MAME's 63/16 x 0.125
const B = -0.25;              // MAME's floor: DAC 0 (-0.125) plus PB1 low (-0.125)

// MAME's predictions from the source
const pred6 = (dac) => (-1 + dac / 16) * 0.125;   // dac.cpp: mapper d/64*2, gain dac_gain_bw 2.0, range -1..1, route 0.125
const ONEBIT = 0.125;
const BIAS = pred6(32) - ONEBIT;   // the cassette / cartridge 0x20 bias (32 on the DAC), PB1 low -> 0.0000
const PRED = [
  pred6(63) - ONEBIT,   // 1  mux0 ON, DAC 63                                    0.2422
  pred6(63) - ONEBIT,   // 2  mux0 OFF: hold                                     0.2422
  pred6(63) - ONEBIT,   // 3  mux0 OFF, write DAC 0: hold                        0.2422
  pred6(63) - ONEBIT,   // 4  mux0 OFF, write DAC 16: hold                       0.2422
  pred6(16) - ONEBIT,   // 5  mux0 ON: the value written while off applies      -0.1250
  pred6(16) - ONEBIT,   // 6  mux0 OFF: hold                                    -0.1250
  pred6(16) + ONEBIT,   // 7  mux0 OFF, PB1 high                                +0.1250
  pred6(16) - ONEBIT,   // 8  mux0 OFF, PB1 low                                 -0.1250
  pred6(63) - ONEBIT,   // 9  mux0 ON, DAC 63 (enabled control)                  0.2422
  pred6(63) - ONEBIT,   // 10 mux0 OFF: hold                                     0.2422
  pred6(63) - ONEBIT,   // 11 mux0 OFF, write DAC 0: hold                        0.2422
  pred6(63) - ONEBIT,   // 12 mux0 ON, DAC 63 (nonzero base)                     0.2422
  pred6(0) - ONEBIT,    // 13 mux3 ON, write DAC 16: recompute (mux3's DAC 0)   -0.2500
  pred6(63) - ONEBIT,   // 14 mux0 ON, DAC 63 (nonzero again)                    0.2422
  pred6(63) - ONEBIT,   // 15 SNDEN OFF then mux3: hold after sound drops        0.2422
  pred6(63) - ONEBIT,   // 16 mux0 OFF, write DAC 16: hold (across the mux)      0.2422
  pred6(63) - ONEBIT,   // 17 mux0 ON, DAC 63 (nonzero)                          0.2422
  BIAS,                 // 18 mux2 ON, write DAC 16: recompute (cart bias)       0.0000
  pred6(63) - ONEBIT,   // 19 mux0 ON, DAC 63 (nonzero)                          0.2422
  BIAS,                 // 20 mux1 ON: recompute (cassette bias)                 0.0000
];
const NAMES = [
  'mux0 ON DAC 63', 'mux0 OFF hold', 'mux0 OFF write DAC 0 hold', 'mux0 OFF write DAC 16 hold', 'mux0 ON the write applies',
  'mux0 OFF hold', 'mux0 OFF PB1 high (1-bit)', 'mux0 OFF PB1 low', 'mux0 ON DAC 63 control', 'mux0 OFF hold',
  'mux0 OFF write DAC 0 hold',
  'mux0 ON DAC 63 base', 'mux3 ON write DAC 16 (recompute 0)', 'mux0 ON DAC 63 base', 'mux3 OFF hold after mux3',
  'mux0 OFF write DAC 16 hold', 'mux0 ON DAC 63 base', 'mux2 ON write DAC 16 (cart bias)', 'mux0 ON DAC 63 base',
  'mux1 ON (cassette bias)',
];

// run the firmware on our machine: the level held through each window, the tick each phase starts, the machine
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
      if (last > 1) levels[last - 2] = before;      // the level that held through the window just ended
      starts[last - 1] = m.frameBase;
    }
  }
  levels[last - 1] = m.soundLevel;
  return { m, levels, starts, halted: m.cpu.pc === halt };
}

function compare(profileId, { work = workDir(`${profileId}-snden-hold`), keep = false, oursOnly = false } = {}) {
  if (keep) keepWorkDir(work, '--keep');
  const Emu = loadEmu(), profile = Emu.profiles[profileId];
  const asm = assembleFile(path.join(__dirname, 'snden-hold.asm'), '6809');
  const image = romImage(asm, 0x8000, 0x4000, 0x12);
  const slots = {};
  for (const sl of profile.roms) if (!sl.chip) slots[sl.id] = image.slice(sl.at - 0x8000, sl.at - 0x8000 + sl.size);
  const o = ourRun(profileId, slots, (k) => asm.symbols.get(k));
  if (!o.halted) { console.log(`[${profileId} snden hold] our firmware did NOT reach HALT`); return 1; }

  let failed = 0;
  const report = (k, mame, sd) => {
    const pred = PRED[k], our = A * o.levels[k] + B;
    const okOurs = Math.abs(our - pred) <= TOL;
    const okMame = mame === null || Math.abs(mame - pred) <= TOL;
    if (!okOurs || !okMame) failed++;
    console.log(`[${profileId} snden hold] ${okOurs && okMame ? 'ok  ' : 'FAIL'} ${String(k + 1).padStart(2)} ` +
      `${NAMES[k].padEnd(25)} ours ${our.toFixed(4).padStart(7)}  MAME ${(mame === null ? '-' : mame.toFixed(4)).padStart(7)}` +
      `${sd === undefined ? '' : `  sd ${sd.toFixed(4)}`}  predicted ${pred.toFixed(4).padStart(7)}`);
  };
  if (oursOnly) {
    for (let k = 0; k < PRED.length; k++) report(k, null);
    console.log(`[${profileId} snden hold] ${failed ? `${failed} windows FAIL` : 'every window matches the source (ours only)'}`);
    return failed ? 1 : 0;
  }

  fs.mkdirSync(work, { recursive: true });
  writeProfileRoms(work, profile, slots);
  const wavFile = path.join(work, 'mame.wav');
  try { fs.unlinkSync(wavFile); } catch (e) { /* none */ }
  runMame({ work, system: profile.mame, lua: '', seconds: Math.ceil(o.m.frameBase / o.m.tickHz) + 2,
    args: ['-ext', '', '-wavwrite', wavFile, '-samplerate', String(RATE)] });
  const w = readWav(wavFile);
  if (w.rate !== RATE) { console.log(`[${profileId} snden hold] MAME wrote ${w.rate} Hz, not ${RATE}`); return 1; }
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
  console.log(`[${profileId} snden hold] ${failed ? `${failed} windows FAIL` : 'every window matches the source'}`);
  return failed ? 1 : 0;
}

// the machine the firmware runs on, for the regression gate (no MAME): its sound level events are hashed there
function setup(profileId) {
  const Emu = loadEmu(), profile = Emu.profiles[profileId];
  const asm = assembleFile(path.join(__dirname, 'snden-hold.asm'), '6809');
  const image = romImage(asm, 0x8000, 0x4000, 0x12);
  const slots = {};
  for (const sl of profile.roms) if (!sl.chip) slots[sl.id] = image.slice(sl.at - 0x8000, sl.at - 0x8000 + sl.size);
  const m = Emu.createMachine(profileId, { mameCompat: true });
  m.setRoms(slots); m.reset(true);
  return { m, halt: asm.symbols.get('HALT'), PHASE: asm.symbols.get('PHASE') };
}

module.exports = { compare, setup, PRED, NAMES };
