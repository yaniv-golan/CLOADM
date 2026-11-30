#!/usr/bin/env node
// Where does the SuperSprite FM+'s sound go? One steady FM note and one steady PSG note, the machine's DAC silent,
// run four ways: the CoCo's sound mux selecting the cartridge (mux 2) and not (mux 0), each with PIA1 CB2 (SOUND_ENABLE,
// the SNDEN line) high and low. MAME writes a WAV each time; the levels compared are the recording's.
//
//   node tools/mame-diff/ssfm/routing.js [--model dragon64] [--keep]
//
// Run under MAME 0.264 (the version every comparison here uses). Our firmware only.
//
// ---- the cases ------------------------------------------------------------------------------------------
// ---- what this measures ---------------------------------------------------------------------------------------
// The card has its OWN speaker in MAME (dragon_msx2.cpp:119-121, the YM2413 and the YM2149 routed to it at 1.0), which
// -wavwrite mixes like any other speaker: the card is NOT on the machine's sound mux, and nothing gates its output.
// The card ADDS to the machine's level: in all eight mux/SNDEN cases the recording's DC is exactly the machine's own
// level (the no-card run) plus the card's idle speaker DC plus the note's mean, to the last unit of 16-bit rounding.
// What the mux changes is only the machine's own source (the DAC at mux 0 and 1, the cassette bias at 2 and 3), which
// the card is summed with -- never replacing it.
//
// SNDEN (PIA1 CB2) does not gate the card: the minimal case below holds it LOW from reset, never raises it, and writes
// one PSG note; the note is in the recording (card adds about -4090 to the machine's -8191). That matches
// dragon_msx2.cpp, whose handlers carry no CB2 or sound-enable test.
//
// The firmware drives PIA0 CRA/CRB (the mux: CA2 = SEL1, CB2 = SEL2) and PIA1 CRB (CB2 = SNDEN) per case. Each run is
// a fresh machine from reset, so the PIA control registers start at their power-on values.
const fs = require('fs'), path = require('path'), os = require('os');
const { runMame } = require('../lib/mame');
const { loadEmu, romImage, writeProfileRoms, writeRoms } = require('../lib/firmware');
const { workDir } = require('../lib/workdir');
const { readWav } = require('../cart/audio');
const { instrumentData } = require('../../../js/chips/ym2413.js');

// The firmware, built per case with its mux control-register values written in.
// Each case sets PIA0's CRA (CA2: SOUNDMUX_SEL1) and CRB (CB2: SOUNDMUX_SEL2), and PIA1's CRB (CB2: SOUNDMUX_ENABLE,
// the SNDEN line). Bit 5 = C2 is an output, bit 4 = set/reset mode, bit 3 = the level (MC6821 manual; the SSC's MUXON
// uses the same three stores).
// Both notes are started from register writes and left running (key-on with RR=0 holds a steady level); the machine's
// DAC is left at 0 by never touching PIA1's data registers, and the cassette stays off.
function source(c, { note = true, programFirst = false, psgOnly = false } = {}) {
  const L = [];
  const op = (s) => L.push('        ' + s);
  const base = 0xff70;
  for (const [name, off] of Object.entries({ FM: 6, FMD: 7, VRAM: 8, CTRL: 9, PAL: 10, IND: 11, PSG: 12, PSGD: 13, VIDEO: 14 }))
    L.push(`${name} EQU ${base + off}`);
  const hex = (v) => '$' + v.toString(16).toUpperCase().padStart(2, '0');
  L.push(
    '        ORG $A000',
    'RESET   ORCC #$50',
    '        LDS #$3F00',
    ...(programFirst ? [
      // PIA1 CB2 HIGH while the card's registers are written, then the case's value: if only the DECODE is gated, the
      // note this leaves running stays audible with SNDEN low
      '        LDA #$38', '        STA $FF23',
    ] : [
      `        LDA #${hex(c.p0cra)}`, '        STA $FF01',      // PIA0 CRA -> CA2 (SOUNDMUX_SEL1)
      `        LDA #${hex(c.p0crb)}`, '        STA $FF03',      // PIA0 CRB -> CB2 (SOUNDMUX_SEL2)
      `        LDA #${hex(c.p1crb)}`, '        STA $FF23',      // PIA1 CRB -> CB2 (SOUNDMUX_ENABLE, SNDEN)
    ]),
    // the card's own registers: display off, sound on
    '        LDD #$81', '        JSR REG',                  // R#1: display off (bit 6 clear), 16K, no IRQ
    '        LDD #$02', '        JSR REG',                  // R#8: sprites off
    ...(psgOnly ? [
      // the minimal case: one PSG note, its six registers written in one stretch, nothing else touched
      '        LDD #$0000', '        JSR SSG',
      '        LDD #$0102', '        JSR SSG',
      '        LDD #$07F8', '        JSR SSG',
      '        LDD #$080F', '        JSR SSG',
    ] : note ? [
    // steady FM: one tone, key-on, release rate 0 (a held note)
    '        LDD #$1081', '        JSR REG',                // F-Number low
    '        LDD #$2000', '        JSR REG',                // block 4, F-Number high 0: a mid tone
    '        LDD #$3010', '        JSR REG',                // instrument 1, volume 0 = loudest
    '        LDD #$20AA', '        JSR REG',                // key-on, sustain, no decay envelope
    // steady PSG: channel A tone, no envelope, full volume
    '        LDD #$0000', '        JSR SSG',               // tone A fine
    '        LDD #$0102', '        JSR SSG',               // tone A coarse
    '        LDD #$07F8', '        JSR SSG',               // mixer: tone A on, noise off (active low)
    '        LDD #$080F', '        JSR SSG',               // volume A = 15
    ] : []),
    ...(programFirst ? [
      `        LDA #${hex(c.p0cra)}`, '        STA $FF01',
      `        LDA #${hex(c.p0crb)}`, '        STA $FF03',
      `        LDA #${hex(c.p1crb)}`, '        STA $FF23',
    ] : []),
    'HOLD    BRA HOLD',
    'REG     STA CTRL', '        STB CTRL', '        RTS',
    'SSG     STA PSG', '        STB PSGD', '        RTS',
    '        ORG $BFF2', '        FDB HOLD,HOLD,HOLD,HOLD,HOLD,HOLD,RESET',
    '        END RESET');
  return L.join('\n') + '\n';
}

const CASES = [
  // mux = SOUNDMUX_SEL1 (PIA0 CA2, high) | SOUNDMUX_SEL2 (PIA0 CB2, high): the CoCo's sound source selector, from
  // PIA0 CRA (CA2) and CRB (CB2). SNDEN is PIA1 CB2 (the ENABLE bit). C2 is an output when bit 5 is set and its level
  // is bit 3, so $30 = low and $38 = high.
  { id: 'mux0-snden-on', mux: 0, p0cra: 0x30, p0crb: 0x30, p1crb: 0x38 },
  { id: 'mux0-snden-off', mux: 0, p0cra: 0x30, p0crb: 0x30, p1crb: 0x30 },
  { id: 'mux1-snden-on', mux: 1, p0cra: 0x38, p0crb: 0x30, p1crb: 0x38 },
  { id: 'mux1-snden-off', mux: 1, p0cra: 0x38, p0crb: 0x30, p1crb: 0x30 },
  { id: 'mux2-snden-on', mux: 2, p0cra: 0x30, p0crb: 0x38, p1crb: 0x38 },
  { id: 'mux2-snden-off', mux: 2, p0cra: 0x30, p0crb: 0x38, p1crb: 0x30 },
  { id: 'mux3-snden-on', mux: 3, p0cra: 0x38, p0crb: 0x38, p1crb: 0x38 },
  { id: 'mux3-snden-off', mux: 3, p0cra: 0x38, p0crb: 0x38, p1crb: 0x30 },
];

function trace(model, c, { note = true, card = true, programFirst = false, psgOnly = false } = {}) {
  const E = loadEmu(), profile = E.profiles[model];
  if (!profile.options.ssfmPort) throw new Error(`No SuperSprite FM+ option on ${model}`);
  const asm = E.assemble(source(c, { note, programFirst, psgOnly }), '6809');
  if (!asm.ok) throw new Error(JSON.stringify(asm.errors));
  const slots = {};
  for (const s of profile.roms) slots[s.id] = s.chip ? new Uint8Array(s.size) : romImage(asm, s.at, s.size, 0x12);
  const work = workDir(`${model}-ssfm-routing-${c.id}${note ? '' : '-silent'}${card ? '' : '-nocard'}${programFirst ? '-first' : ''}`);
  return {
    work, system: profile.mame, args: card ? ['-ext', 'ssfm'] : ['-ext', ''], seconds: 6, slots, asm, case: c,
    install() {
      writeProfileRoms(work, profile, slots);
      writeRoms(work, 'ym2413', { 'ym2413_instruments.bin': instrumentData() });
    },
    machine() {
      const m = E.createMachine(model, { mameCompat: true });
      m.setRoms(slots);
      if (card) m.insertCartridge(new E.SuperSpriteFM());
      m.reset(true);
      return m;
    },
  };
}

// the RMS and peak of a span of samples, per channel
function stats(channels, from, to, rate) {
  const a = channels[0].subarray(Math.floor(from * rate), Math.floor(to * rate));
  let sum = 0, peak = 0, mean = 0;
  for (const v of a) { sum += v * v; peak = Math.max(peak, Math.abs(v)); mean += v; }
  return { rms: Math.sqrt(sum / Math.max(1, a.length)), peak, dc: Math.round(mean / Math.max(1, a.length)) };
}

function main() {
  const args = process.argv.slice(2);
  const model = args.includes('--model') ? args[args.indexOf('--model') + 1] : 'dragon64';
  const rows = [];
  const grid = [];
  for (const c of CASES) for (const note of [true, false]) for (const card of [true, false]) grid.push({ c, note, card, programFirst: false });
  // ...and the program-first check: the card's registers written while PIA1 CB2 is high, then the case's mux value.
  // If SNDEN only gates the card's DECODE, the note plays anyway with SNDEN low.
  for (const c of CASES) if (c.id.endsWith('-snden-off')) grid.push({ c, note: true, card: true, programFirst: true });
  // ...and the minimal case, SNDEN at the case's value from reset, one PSG note only (no FM, no VDP registers)
  for (const c of CASES) if (c.id === 'mux0-snden-on' || c.id === 'mux0-snden-off')
    for (const card of [true, false]) grid.push({ c, note: true, card, programFirst: false, psgOnly: true });
  for (const { c, note, card, programFirst, psgOnly = false } of grid) {
    const t = trace(model, c, { note, card, programFirst, psgOnly });
    t.install();
    const wav = path.join(t.work, `${c.id}.wav`);
    const run = runMame({ ...t, lua: '', args: [...t.args, '-nocompressor', '-samplerate', '48000', '-wavwrite', wav] });
    if (!fs.existsSync(wav)) throw new Error(`no WAV: ${run.output.slice(-600)}`);
    const keep = process.env.ROUTING_KEEP || path.join(os.tmpdir(), 'ssfm-routing-wav'); const name = `${model}-${c.id}${note ? '' : '-silent'}${card ? '' : '-nocard'}${programFirst ? '-first' : ''}.wav`;
    if (keep) fs.copyFileSync(wav, path.join(keep, name));
    const r = readWav(wav);
    const rate = r.rate;
    // the note runs from ~0.05 s to the end; the first 40 ms are MAME's resampler latency
    const mame = stats(r.channels, 0.40, 1.40, rate);
    // ours: the same firmware's machine, its emitted levels through our AudioOutput
    const E = loadEmu(), m = t.machine();
    const chunks = [];
    const out = new E.AudioOutput(rate, { buffered: () => 0, write: (ch) => chunks.push(ch.slice()) }, { highPass: false });
    out.volume = 1;
    for (let i = 0; i < Math.ceil(1.6 * m.fps); i++) { m.runFrame(); out.push(m.audioEvents, m.frameCycles, m.fps); }
    let n = 0, pos = 0;
    const pcm = new Float32Array(Math.ceil(1.6 * rate));
    for (const ch of chunks) { const k = Math.min(pcm.length - pos, ch.length); pcm.set(ch.subarray(0, k), pos); pos += k; }
    const o = Float32Array.from(pcm, (v) => Math.round(v * 32767));
    let osum = 0; for (let i = Math.floor(0.4 * rate); i < Math.floor(1.4 * rate); i++) osum += o[i];
    const ours = Object.assign(stats([o], 0.40, 1.40, rate), { dc: Math.round(osum / Math.floor(rate)) });
    const dc = (() => { const a = r.channels[0].subarray(Math.floor(0.4 * rate), Math.floor(1.4 * rate)); let s = 0; for (const v of a) s += v; return Math.round(s / a.length); })();
    rows.push({ case: c.id, mux: c.mux, card, note, programFirst, psgOnly, mameDC: dc, mameRMS: Math.round(mame.rms), mamePeak: mame.peak, ourDC: ours.dc, ourRMS: Math.round(ours.rms), ourPeak: ours.peak });
  }
  console.log(JSON.stringify(rows, null, 1));
}

if (require.main === module) main();
module.exports = { source, trace, CASES };
