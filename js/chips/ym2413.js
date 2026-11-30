/*
 * Yamaha YM2413 (OPLL), as MAME 0.264's ymfm models it. References below are
 * to 3rdparty/ymfm/src/ at tag mame0264. Register fields and musical units
 * are in Yamaha's YM2413 Application Manual, pp. 8-18, Tables III-1 to III-7.
 * addressW / dataW latch bytes. read() returns zero on either port. Each
 * step(out) fills two streams (melody, percussion) at sampleRate(clock) Hz.
 * Values use MAME's stream units, signed integer output divided by 32768.
 */
import { state } from '../util.js';

// The 144 approved instrument bytes from ymfm_opl.cpp:2063-2086. David Viens
// (plgDavid), April 2015, Hubert Lamontagne's May 19-21 2015 revision.
// https://github.com/plgDavid/misc/wiki/Copyright-free-OPLL(x)-ROM-patches
// MAME's device wrapper can override this ymfm default (ymopl.cpp:206-226).
const PATCH = Uint8Array.of(
  0x71,0x61,0x1e,0x17,0xef,0x7f,0x00,0x17,  // violin
  0x13,0x41,0x1a,0x0d,0xf8,0xf7,0x23,0x13,  // guitar
  0x13,0x01,0x99,0x00,0xf2,0xc4,0x11,0x23,  // piano
  0x31,0x61,0x0e,0x07,0x98,0x64,0x70,0x27,  // flute
  0x22,0x21,0x1e,0x06,0xbf,0x76,0x00,0x28,  // clarinet
  0x31,0x22,0x16,0x05,0xe0,0x71,0x0f,0x18,  // oboe
  0x21,0x61,0x1d,0x07,0x82,0x8f,0x10,0x07,  // trumpet
  0x23,0x21,0x2d,0x14,0xff,0x7f,0x00,0x07,  // organ
  0x41,0x61,0x1b,0x06,0x64,0x65,0x10,0x17,  // horn
  0x61,0x61,0x0b,0x18,0x85,0xff,0x81,0x07,  // synthesizer
  0x13,0x01,0x83,0x11,0xfa,0xe4,0x10,0x04,  // harpsichord
  0x17,0x81,0x23,0x07,0xf8,0xf8,0x22,0x12,  // vibraphone
  0x61,0x50,0x0c,0x05,0xf2,0xf5,0x29,0x42,  // synthesizer bass
  0x01,0x01,0x54,0x03,0xc3,0x92,0x03,0x02,  // acoustic bass
  0x41,0x41,0x89,0x03,0xf1,0xe5,0x11,0x13,  // electric guitar
  0x01,0x01,0x18,0x0f,0xdf,0xf8,0x6a,0x6d,  // bass drum
  0x01,0x01,0x00,0x00,0xc8,0xd8,0xa7,0x48,  // hi-hat / snare
  0x05,0x01,0x00,0x00,0xf8,0xaa,0x59,0x55   // tom / cymbal
);

// Generate both logarithmic tables from their mathematical definitions.
// Phase samples are centred on half steps, so phase zero is slightly above
// zero. The rectified half repeats that same sample (ymfm_opl.cpp:447-456).
const LOG_SIN = Uint16Array.from({ length: 512 }, (_, i) =>
  Math.round(-256 * Math.log2(Math.sin((i + 0.5) * Math.PI / 512))));
const EXP = Uint16Array.from({ length: 256 }, (_, i) =>
  4 * Math.round(1024 * 2 ** ((255 - i) / 256)));
const MULT2 = [1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 20, 24, 24, 30, 30];
const KEY_LEVEL = Uint8Array.from({ length: 16 }, (_, i) => i ? Math.ceil(24 + 8 * Math.log2(i)) : 0);
const VIBRATO = [8, 4, 0, -4, -8, -4, 0, 4];
const DRUM_KEY = [16, 16, 1, 8, 4, 2];   // modulator, carrier for each of the last three channels
const DAMP = 0, ATTACK = 1, DECAY = 2, SUSTAIN = 3, RELEASE = 4;

// A rate selects a tick divider and an eight-tick pulse pattern
// (ymfm_fm.ipp:138-166,675-735). At rate 48 the base increment becomes
// one per tick. Higher rates double it, with extra pulses on selected ticks.
const INC = Uint8Array.from({ length: 64 * 8 }, (_, i) => {
  const rate = i >> 3, tick = i & 7, fraction = rate & 3;
  if (rate < 2) return 0;
  if (rate < 48) {
    const pattern = rate < 8 ? (rate >= 6 ? 0xee : 0xaa) : [0xaa, 0xba, 0xee, 0xfe][fraction];
    return (pattern >> tick) & 1;
  }
  if (rate >= 60) return 8;
  const extra = ([0, 0x88, 0xaa, 0xee][fraction] >> tick) & 1;
  return (1 + extra) << ((rate - 48) >> 2);
});
const rateOf = (nibble, ksr) => nibble ? Math.min(63, nibble * 4 + ksr) : 0;

const OP_STATE = ['phase', 'attenuation', 'stage', 'key'];
class Operator {
  constructor() {
    this.rates = new Uint8Array(5);
    this.steps = new Uint32Array(8);  // phase increment for each PM octant
    this.reset();
  }
  reset() {
    this.phase = 0;
    this.attenuation = 1023;
    this.stage = RELEASE;
    this.key = false;
  }
  // Decode the patch on register changes (ymfm_opl.cpp:569-674).
  configure(patch, base, side, fnum, block, volume, longRelease) {
    const flags = patch[base + side], shape = patch[base + 3];
    this.halfWave = (shape >> (3 + side)) & 1;
    this.am = (flags & 128) !== 0;
    const multiple = MULT2[flags & 15];
    for (let i = 0; i < 8; i++) {
      const pm = flags & 64 ? (VIBRATO[i] * (fnum >> 6)) >> 1 : 0;
      const fine = (8 * fnum + pm) & 4095;
      this.steps[i] = (((fine << block) >> 2) * multiple) >> 1;
    }
    const ksl = patch[base + 2 + side] >> 6;
    const keyLevel = Math.max(0, KEY_LEVEL[fnum >> 5] - 8 * (7 - block));
    this.level = 8 * volume + (ksl ? keyLevel << ksl : 0);

    const ad = patch[base + 4 + side], sr = patch[base + 6 + side];
    const keyCode = 2 * block + (fnum >> 8);
    const ksr = (flags & 16) ? keyCode : keyCode >> 2;
    const held = (flags & 32) !== 0;
    const rr = rateOf(sr & 15, ksr);
    this.sustainLevel = (sr >> 4) === 15 ? 992 : (sr >> 4) * 32;
    this.rates[DAMP] = 48;
    this.rates[ATTACK] = rateOf(ad >> 4, ksr);
    this.rates[DECAY] = rateOf(ad & 15, ksr);
    this.rates[SUSTAIN] = held ? 0 : rr;
    this.rates[RELEASE] = longRelease ? 20 : held ? rr : 28;
  }
  attack() {
    this.stage = ATTACK;
    this.phase = 0;
    if (this.rates[ATTACK] >= 62) this.attenuation = 0;
  }
  setKey(down) {
    if (down === this.key) return;
    this.key = down;
    if (!down) this.stage = RELEASE;
    else if (this.attenuation < 512) this.stage = DAMP;
    else this.attack();
  }
  clock(counter, octant) {
    if (this.stage === ATTACK && this.attenuation === 0) this.stage = DECAY;
    if (this.stage === DECAY && this.attenuation >= this.sustainLevel) this.stage = SUSTAIN;
    const rate = this.rates[this.stage];
    const shift = Math.max(0, 11 - (rate >> 2));
    if (rate && !(counter & ((1 << shift) - 1))) {
      const amount = INC[rate * 8 + ((counter >> shift) & 7)];
      if (this.stage === ATTACK) {
        if (rate < 62) this.attenuation -= Math.ceil((this.attenuation + 1) * amount / 16);
      } else {
        this.attenuation = Math.min(1023, this.attenuation + amount);
        if (this.stage === DAMP && this.attenuation >= 512) this.attack();
      }
    }
    this.phase = (this.phase + this.steps[octant]) >>> 0;
  }
  // ymfm_fm.ipp:470-489,768-784. Phase is in 1/1024 turns here.
  sample(phase, am) {
    if (this.attenuation > 896) return 0;
    if (this.halfWave && (phase & 512)) phase = 0;
    const env = Math.min(1023, this.attenuation + this.level + (this.am ? am : 0));
    const log = LOG_SIN[phase & 511] + 4 * env;
    const magnitude = EXP[log & 255] >> (log >> 8);
    return (phase & 512) ? -magnitude : magnitude;
  }
}

const CHIP_STATE = ['address', 'regs', 'egClock', 'amClock', 'pmClock', 'noise', 'dirty',
  'refreshIn', 'active', 'previousMod', 'lastMod'];
// A copy of the approved table for the MAME diagnostic's instrument-data socket.
export const instrumentData = () => PATCH.slice();

export class YM2413 {
  constructor() {
    this.regs = Array(64).fill(0);
    this.ops = Array.from({ length: 18 }, () => new Operator());
    this.feedback = new Uint8Array(9);
    this.previousMod = Array(9).fill(0);
    this.lastMod = Array(9).fill(0);
    this.out = new Float32Array(2);
    this.address = this.egClock = this.amClock = this.pmClock = 0;
    this.noise = 1;
    this.reset();
  }
  // Warm reset retains the address latch, envelope clock and free-running
  // oscillators (ymfm_opl.cpp:441-470,1957-1961; ymfm_fm.ipp:1219-1238).
  reset() {
    this.regs.fill(0);
    for (const op of this.ops) op.reset();
    this.lastMod.fill(0);
    this.previousMod.fill(0);
    this.dirty = true;
    this.refreshIn = this.active = 0;
  }
  sampleRate(clock) { return Math.floor(clock / 72); }
  addressW(v) { this.address = v & 255; }
  dataW(v) {
    if (this.address < 64) this.regs[this.address] = v & 255;
    this.dirty = true;
  }
  read() { return 0; }    // either port, including after a write (ymfm_opl.h:828)

  configure() {
    for (let ch = 0; ch < 9; ch++) {
      const control = this.regs[32 + ch], iv = this.regs[48 + ch];
      const fnum = this.regs[16 + ch] + ((control & 1) << 8);
      const drum = (this.regs[14] & 32) && ch >= 6;
      const inst = drum ? ch + 10 : iv >> 4;
      const patch = inst ? PATCH : this.regs, base = inst ? (inst - 1) * 8 : 0;
      this.feedback[ch] = patch[base + 3] & 7;
      for (let side = 0; side < 2; side++) {
        let volume = patch[base + 2] & 63;
        if (side) volume = (iv & 15) * 4;
        else if (drum && ch >= 7) volume = (iv >> 4) * 4;
        this.ops[2 * ch + side].configure(patch, base, side, fnum, (control >> 1) & 7, volume, control & 32);
      }
    }
  }
  prepare() {
    if (this.dirty) this.configure();
    this.dirty = false;
    this.refreshIn = 4096;
    this.active = 0;
    const drums = this.regs[14] & 32 ? this.regs[14] : 0;
    for (let i = 0; i < 18; i++) {
      const ch = i >> 1, op = this.ops[i];
      const key = (this.regs[32 + ch] & 16) || (i >= 12 && (drums & DRUM_KEY[i - 12]));
      op.setKey(Boolean(key));
      if (op.stage !== RELEASE || op.attenuation < 896) this.active |= 1 << ch;
    }
  }

  // Channels 7 and 8 share a phase selector and the current noise bit.
  // ymfm_fm.ipp:1120-1169,1342-1348 uses operator indices 13 and 17 for
  // the selector, but operator 14 for the hi-hat/snare channel itself.
  drumPair(ch, am) {
    const hhPhase = this.ops[13].phase >>> 10, cymPhase = this.ops[17].phase >>> 10;
    const select = ((hhPhase >> 2) ^ (hhPhase >> 7) | hhPhase >> 3 | (cymPhase >> 5) ^ (cymPhase >> 3)) & 1;
    const first = this.ops[ch * 2], second = this.ops[ch * 2 + 1];
    let a, b;
    if (ch === 7) {
      const noise = (this.noise >>> 23) & 1;
      a = (select << 9) | ((noise ^ select) ? 0x34 : 0xd0);
      b = ((first.phase & (1 << 18)) ? 512 : 256) ^ (noise << 8);
    } else {
      a = first.phase >>> 10;
      b = 256 + (select << 9);
    }
    const sum = (first.sample(a, am) >> 5) + (second.sample(b, am) >> 5);
    return 2 * Math.max(-257, Math.min(256, sum));
  }

  step(out = this.out) {
    if (this.dirty || this.refreshIn-- === 0) this.prepare();
    this.egClock = (this.egClock + 1) & 0x3fffffff;
    const octant = this.pmClock >> 10;
    this.pmClock = (this.pmClock + 1) & 8191;
    const t = this.amClock;
    const am = (t < 6720 ? t : 13503 - t) >> 7;
    this.amClock = t === 13439 ? 0 : t + 1;
    const n = this.noise;
    this.noise = ((n << 1) | (((n >>> 22) ^ (n >>> 8) ^ (n >>> 7) ^ n) & 1)) >>> 0;

    // All phases advance before percussion reads across channels.
    for (let i = 0; i < 18; i++) this.ops[i].clock(this.egClock, octant);
    let melody = 0, rhythm = 0;
    const drums = this.regs[14] & 32;
    for (let ch = 0; ch < 9; ch++) {
      const delayed = this.lastMod[ch], older = this.previousMod[ch];
      this.previousMod[ch] = delayed;
      if (!(this.active & (1 << ch))) continue;
      if (drums && ch >= 7) { rhythm += this.drumPair(ch, am); continue; }
      const mod = this.ops[2 * ch], carrier = this.ops[2 * ch + 1];
      const fb = this.feedback[ch];
      const offset = fb ? (delayed + older) >> (10 - fb) : 0;
      const current = mod.sample((mod.phase >>> 10) + offset, am);
      this.lastMod[ch] = current;
      const bd = drums && ch === 6;
      const phase = (carrier.phase >>> 10) + ((bd ? current : delayed) >> 1);
      const dac = carrier.sample(phase, am) >> 5;
      if (bd) rhythm += 2 * dac;
      else melody += dac;
    }
    out[0] = Math.trunc(melody * 128 / 9) / 32768;
    out[1] = Math.trunc(rhythm * 128 / 9) / 32768;
    return out;
  }

  saveState() {
    const s = state.save(this, CHIP_STATE);
    s.operators = this.ops.map(op => state.save(op, OP_STATE));
    return s;
  }
  loadState(s) {
    state.load(this, s, CHIP_STATE);
    for (let i = 0; i < 18; i++) state.load(this.ops[i], s.operators[i], OP_STATE);
    this.configure();
  }
}
