/*
 * General Instrument AY-3-8910 / AY-3-8912 programmable sound generator, as MAME 0.264 emulates it
 * (src/devices/sound/ay8910.cpp, ay8910.h; the default AY type: 4-bit volumes, 16-step envelope at half rate,
 * no expanded mode). Used by the Dragon Alpha (AY-3-8912: port A only) and the Speech/Sound Pak (AY-3-8913,
 * single output). The YM2149 type has separate 16-level fixed and 32-level envelope DACs, three outputs,
 * and a clock-select input. Its default pin 26 is low as on the SuperSprite FM+ (dragon_msx2.cpp:88-99,119-121).
 *
 * Registers (latched address, then data): 0-5 tone periods A/B/C (fine, coarse 4 bits), 6 noise period
 * (5 bits), 7 enable (tone bits 0-2 and noise bits 3-5 active low, port A/B output bits 6/7), 8-10 volumes
 * (bit 4: use the envelope), 11-12 envelope period, 13 envelope shape, 14-15 ports A/B. A register reads
 * back as the full byte written (MAME masks unused bits only on the AY8910 and AY8914, not the AY8912). An
 * address with a non-zero upper nibble deselects the chip: data writes are ignored and reads give $FF.
 * Writing register 14 calls portAWrite(value) when port A is an output (register 7 bit 6); changing that bit
 * calls it with the register (output) or $FF (input), as does the first write to register 7 after reset.
 * Reading register 14 takes portARead().
 *
 * Sound: step() advances the generators by one sample of MAME's stream (clock / 8). A channel is gated by
 * (tone | tone disabled) & (noise | noise disabled), so a channel with both disabled outputs its volume level
 * (how sampled sound is played). What step() writes depends on the output mode, fixed at construction:
 *  - 'legacy' (the default; MAME's AY8910_LEGACY_OUTPUT, the Dragon Alpha's AY-3-8912): three outputs, one per
 *    channel, each from MAME's legacy table (build_single_table, normalised: -0.125 for silence up to 0.375 at
 *    volume 15). A channel on the envelope uses m_env_table (zero_is_off 0), a fixed-volume one m_vol_table
 *    (zero_is_off 1); the two differ only at the intermediate levels (AY_ENVELOPE and AY_VOLUME below).
 *  - 'single' (MAME's AY8910_SINGLE_OUTPUT alone, as coco_ssc.cpp:181 builds the Speech/Sound Pak's
 *    AY-3-8913): ONE output, out[0]. The three channels' output resistors meet at one pin, so the level is
 *    the resistor network as a whole (MAME's build_3D_table), not a sum of three channel levels. set_flags()
 *    replaces the default LEGACY flag, so the table is NOT normalised: it is the divider ratio itself, 0.158
 *    with every channel off up to 0.562 with all three at volume 15 (aySingleLevel below).
 */
import { state } from '../util.js';

// ay8910_param: Matthew Westcott's measurements as MAME models them (r_up, r_down, resistors per level)
const PARAM = { rUp: 800000, rDown: 8000000, res: [15950, 15350, 15090, 14760, 14275, 13620, 12890, 11370,
  10600, 8590, 7190, 5985, 4820, 3945, 3017, 2345] };
// build_single_table(rl = 1000, normalize = 1, zero_is_off = 1)
function volumeTable(param, zeroIsOff, rl = 1000) {
  const temp = [];
  for (let j = 0; j < param.res.length; j++) {
    let rt = 1 / param.rDown + 1 / rl;
    let rw = 1 / param.res[j];
    rt += 1 / param.res[j];
    if (j !== 0 || !zeroIsOff) { rw += 1 / param.rUp; rt += 1 / param.rUp; }
    temp.push(rw / rt);
  }
  const min = Math.min(...temp), max = Math.max(...temp);
  return Float32Array.from(temp, (v) => ((v - min) / (max - min) - 0.25) * 0.5);   // MAME's samples are floats
}
// The AY's fixed-volume table: build_single_table(..., m_par, normalize, m_vol_table, m_zero_is_off)
// with m_zero_is_off = 1 for the AY type (ay8910.cpp:1237, 1594).
export const AY_VOLUME = volumeTable(PARAM, true);
// The AY's ENVELOPE table: build_single_table(..., m_par_env, normalize, m_env_table, 0), where
// zero_is_off is 0 for the envelope on every type (ay8910.cpp:1238). A level-0 envelope step keeps the
// pull-up in the network, which is the datasheet's DC offset for a channel on the envelope. It differs
// from AY_VOLUME at steps 1-14 by up to 0.0046 of the range and agrees at both ends. MAME 0.264's own
// -wavwrite of the Dragon Alpha on an envelope fits this table twice as well as AY_VOLUME
// (tests/ay8910.test.js, tests/fixtures/ay8910/dgnalpha-envelope-levels.json).
export const AY_ENVELOPE = volumeTable(PARAM, false);

// Measured YM2149 resistor ladders (ay8910.cpp:618-635). The 16 fixed resistors
// are the odd entries of the 32-level ladder. Each table has its own zero reference.
const YM_RES = [103350, 73770, 52657, 37586, 32125, 27458, 24269, 21451, 18447, 15864, 14009,
  12371, 10506, 8922, 7787, 6796, 5689, 4763, 4095, 3521, 2909, 2403, 2043, 1737, 1397,
  1123, 925, 762, 578, 438, 332, 251];
const YM_ENV = volumeTable({ rUp: 630, rDown: 801, res: YM_RES }, false);
const YM_FIXED = volumeTable({ rUp: 630, rDown: 801, res: YM_RES.filter((_, i) => i % 2) }, false);

// The single-output level (MAME's build_3D_table with normalize = 0, zero_is_off = 1, rl = 1000 and the AY's
// envelope resistors equal to its volume resistors). The three channels' resistor ladders are in parallel
// between the supply and a 1 kOhm load, so the output is the divider ratio rw / rt of the whole network. A
// channel counts as driving (its pull-up resistor in the network) when its level is not 0 OR it is on the
// envelope - so an envelope channel at step 0 is not the same as a silent fixed-volume channel. MAME keeps its
// samples as 32-bit floats, so the table is a Float32Array. Index: env bits (one per channel) << 12, then the
// three 4-bit levels, channel C highest.
function singleTable(rl = 1000) {
  const tab = new Float32Array(8 << 12);
  for (let e = 0; e < 8; e++) {
    for (let j = 0; j < 0x1000; j++) {
      const lv = [j & 15, (j >> 4) & 15, j >> 8];
      let n = 0, rw = 0, rt = 3 / PARAM.rDown + 1 / rl;
      for (let c = 0; c < 3; c++) {
        if (lv[c] !== 0 || (e >> c) & 1) n++;
        rw += 1 / PARAM.res[lv[c]];
        rt += 1 / PARAM.res[lv[c]];
      }
      rw += n / PARAM.rUp;
      rt += n / PARAM.rUp;
      tab[(e << 12) | j] = rw / rt;
    }
  }
  return tab;
}
let SINGLE = null;
// levels: [a, b, c] (0-15, the level each channel puts on its ladder); env: [a, b, c] booleans
export function aySingleLevel(levels, env = [false, false, false]) {
  if (!SINGLE) SINGLE = singleTable();
  return SINGLE[((env[0] ? 1 : 0) | (env[1] ? 2 : 0) | (env[2] ? 4 : 0)) << 12 | levels[0] | levels[1] << 4 | levels[2] << 8];
}

const STATE = ['active', 'latch', 'regs', 'lastEnable', 'tones', 'envs', 'prescaleNoise', 'countNoise', 'rng', 'volEnabled'];

export class AY8910 {
  constructor({ type = 'ay', pin26Low = type === 'ym2149', portAWrite = null,
    portARead = type === 'ay' ? () => 0xff : null, output = 'legacy' } = {}) {
    if (type !== 'ay' && type !== 'ym2149') throw new Error('unknown PSG type ' + type);
    if (type === 'ym2149' && output !== 'legacy') throw new Error('YM2149 requires three-channel output');
    this.type = type;
    // ay8910.cpp:1359-1366,1592-1597. Each step advances the stream one tick.
    this.clockDivider = type === 'ym2149' && pin26Low ? 16 : 8;
    this.envMask = type === 'ay' ? 15 : 31;
    this.envDivider = type === 'ay' ? 2 : 1;
    this.fixedTable = type === 'ay' ? AY_VOLUME : YM_FIXED;
    this.envTable = type === 'ay' ? AY_ENVELOPE : YM_ENV;
    if (output !== 'legacy' && output !== 'single') throw new Error(`AY8910: unknown output mode "${output}"`);
    this.output = output;
    this.portAWrite = portAWrite;
    this.portARead = portARead;
    this.regs = new Array(16).fill(0);
    this.tones = [0, 1, 2].map(() => ({ period: 0, volume: 0, count: 0, dutyCycle: 0, output: 0 }));
    this.envs = [0, 1, 2].map(() => ({ period: 0, count: 0, step: 0, volume: 0, hold: 0, alternate: 0, attack: 0, holding: 0 }));
    this.volEnabled = [0, 0, 0];
    this.reset();
  }
  // ay8910_reset_ym
  reset() {
    this.active = false;
    this.latch = 0;
    this.rng = 1;
    for (const t of this.tones) Object.assign(t, { period: 0, volume: 0, count: 0, dutyCycle: 0, output: 0 });
    for (const e of this.envs) Object.assign(e, { period: 0, count: 0, step: 0, volume: 0, hold: 0, alternate: 0, attack: 0, holding: 0 });
    this.countNoise = 0;
    this.prescaleNoise = 0;
    this.lastEnable = -1;
    for (let i = 0; i < 14; i++) this.writeReg(i, 0);
  }

  // ---------------- bus (BDIR/BC1 decoded by the board)
  addressW(v) {
    this.active = (v >> 4) === 0;
    if (this.active) this.latch = v & 0x0f;
  }
  dataW(v) { if (this.active) this.writeReg(this.latch, v & 0xff); }
  dataR() {
    if (!this.active) return 0xff;
    if (this.latch === 14 && this.portARead) this.regs[14] = this.portARead() & 0xff;
    return this.regs[this.latch];
  }
  peek(r) { return this.regs[r & 15]; }

  writeReg(r, v) {
    this.regs[r] = v;
    const R = this.regs;
    switch (r) {
      case 0: case 1: this.tones[0].period = R[0] | ((R[1] & 0xf) << 8); break;
      case 2: case 3: this.tones[1].period = R[2] | ((R[3] & 0xf) << 8); break;
      case 4: case 5: this.tones[2].period = R[4] | ((R[5] & 0xf) << 8); break;
      case 8: case 9: case 10: this.tones[r - 8].volume = v; break;
      case 11: case 12: this.envs[0].period = R[11] | (R[12] << 8); break;
      case 7:
        if (this.lastEnable === -1 || ((this.lastEnable ^ v) & 0x40)) { if (this.portAWrite) this.portAWrite(v & 0x40 ? R[14] : 0xff); }
        this.lastEnable = v;
        break;
      case 13: {
        // envelope_t::set_shape with the chip's step mask
        const e = this.envs[0];
        e.attack = v & 0x04 ? this.envMask : 0;
        if (!(v & 0x08)) { e.hold = 1; e.alternate = e.attack; } else { e.hold = v & 1; e.alternate = v & 2; }
        e.step = this.envMask; e.holding = 0; e.volume = e.step ^ e.attack;
        break;
      }
      case 14: if ((R[7] & 0x40) && this.portAWrite) this.portAWrite(v); break;
      default: break;    // 6 noise period, 15 port B (no port B on the AY-3-8912)
    }
  }

  // ---------------- sound: one sample of MAME's stream (sound_stream_update)
  sampleRate(clock) { return Math.floor(clock / this.clockDivider); }

  step(out) {
    const R = this.regs;
    for (const t of this.tones) {
      const period = Math.max(1, t.period);
      t.count += 1;
      while (t.count >= period) { t.dutyCycle = (t.dutyCycle - 1) & 0x1f; t.output = t.dutyCycle & 1; t.count -= period; }
    }
    if (++this.countNoise >= (R[6] & 0x1f)) {
      this.countNoise = 0;
      this.prescaleNoise ^= 1;
      if (!this.prescaleNoise) this.rng = (this.rng >>> 1) | (((this.rng ^ (this.rng >>> 3)) & 1) << 16);
    }
    const noise = this.rng & 1;
    for (let c = 0; c < 3; c++) this.volEnabled[c] = (this.tones[c].output | ((R[7] >> c) & 1)) & (noise | ((R[7] >> (3 + c)) & 1));
    for (const e of this.envs) {
      if (!e.holding) {
        if (++e.count >= e.period * this.envDivider) {
          e.count = 0;
          e.step--;
          if (e.step < 0) {
            if (e.hold) { if (e.alternate) e.attack ^= this.envMask; e.holding = 1; e.step = 0; }
            else { if (e.alternate && (e.step & (this.envMask + 1))) e.attack ^= this.envMask; e.step &= this.envMask; }
          }
        }
      }
      e.volume = e.step ^ e.attack;
    }
    if (this.output === 'single') {
      const lv = [0, 0, 0], env = [false, false, false];
      for (let c = 0; c < 3; c++) {
        const t = this.tones[c];
        env[c] = (t.volume & 0x10) !== 0;
        lv[c] = this.volEnabled[c] ? (env[c] ? this.envs[0].volume : t.volume & 0x0f) : 0;
      }
      out[0] = aySingleLevel(lv, env);
      return out;
    }
    for (let c = 0; c < 3; c++) {
      const t = this.tones[c];
      const env = (t.volume & 0x10) !== 0;
      const level = env ? this.envs[0].volume : t.volume & 15;
      out[c] = (env ? this.envTable : this.fixedTable)[this.volEnabled[c] ? level : 0];
    }
    return out;
  }

  saveState() {
    const s = state.save(this, STATE);
    if (this.type === 'ym2149') { s.type = this.type; s.clockDivider = this.clockDivider; }
    return s;
  }
  loadState(s) {
    if ((s.type ?? 'ay') !== this.type) throw new Error('PSG snapshot type mismatch');
    if (this.type === 'ym2149' && s.clockDivider !== this.clockDivider) throw new Error('YM2149 clock pin mismatch');
    for (const k of ['tones', 'envs', 'volEnabled', 'regs']) state.int(s[k]?.length, k, this[k].length, this[k].length);
    state.load(this, s, STATE);
    // (step's loop runs count / period times)
    for (const t of this.tones) { state.int(t.period, 'tones.period', 0, 0xFFF); state.num(t.count, 'tones.count', 0, 0x1000); }
  }
}
