// Yamaha V9958 as MAME 0.264 emulates it (src/devices/video/v9938.cpp and .h).
// read/write port 0..3; step(n) consumes whole 21.477272 MHz input clocks. getFrame()
// exposes a live, tightly packed, opaque RGBA view in CLOADM byte order, ready for hashing.
// Callback onInt(level) carries the interrupt level. The caller owns bus decoding and time.
import { startCommand, stopCommand, runCommand, tickCommand, MAX_COMMAND } from './v9958-command.js';
import { drawSprites } from './v9958-sprites.js';
import { state } from '../util.js';
import { adjust, bankAddress, drawBackground, initialPalette, rgb3, G6, G7, TEXT1 } from './v9958-video.js';

const LINE_CLOCKS = 1368, WIDTH = 544;
const registerMask = [0x7e,0x7b,0x7f,0xff,0x3f,0xff,0x3f,0xff,0xfb,0xbf,7,3,255,255,7,15,
  15,0xbf,255,255,255,255,255,255,0,127,63,7];
const keys = ['vram','r','s','palette','pixels','mode','colourMode','fieldLines','height','top','line','phase',
  'command','credit','commandExpansion','rng','address','ahead','control','paletteByte','blink','blinkCount','irq'];

export class V9958 {
  constructor({onInt = null, randomBit = null} = {}) {
    this.onInt = onInt;
    this.randomBit = randomBit;
    this.vram = new Uint8Array(0x20000);
    this.r = new Uint8Array(48);
    this.s = new Uint8Array(10);
    this.palette = new Uint32Array(16);
    this.pens = new Uint32Array(16);
    this.pixels = new Uint32Array(594 * WIDTH).fill(0xff000000);
    this.command = this.commandExpansion = null;
    this.credit = 1;
    this.spriteLine = new Uint8Array(256);
    this.rng = 0x9d14abd7; // machine.cpp:73,833–840, isolated machine RNG unless the host supplies its bit
    this.colourMode = 0; // latched by R#25; MAME does not reset this latch on a warm reset
    this.mode = TEXT1;
    this.fieldLines = 262; // PAL screen wiring configures the screen, R#9 selects the line counter (v9938.cpp:116–145,252–271).
    this.blink = false;
    this.blinkCount = 0;
    this.reset();
  }

  reset() { // v9938.cpp:678–756; VRAM survives reset
    this.r.fill(0); this.s.fill(0); this.palette.set(initialPalette); this.pens.set(this.palette);
    this.s[1] = 4; this.s[2] = 12; this.s[4] = 254; this.s[6] = 252;
    this.address = this.ahead = this.phase = this.line = 0;
    this.control = this.paletteByte = -1;
    this.height = 192; this.top = this.fieldLines === 313 ? 53 : 26;
    this.irq = false;
    if (this.onInt) this.onInt(false);
  }

  physical(a) { return this.mode === G6 || this.mode === G7 ? bankAddress(a) : a; }
  advanceAddress() { // 407–441, 537–564
    this.address = (this.address + 1) & 0x3fff;
    if (!this.address && (this.r[0] & 12)) this.r[14] = (this.r[14]+1) & 7;
  }
  read(port) { // 386–511
    switch (port & 3) {
      case 0: {
        this.control = -1;
        const old = this.ahead;
        this.ahead = this.r[45] & 64 ? 255 : this.vram[this.physical((this.r[14] << 14) + this.address)];
        this.advanceAddress();
        return old;
      }
      case 1: {
        this.control = -1;
        const n = this.r[15];
        if (n > 9) return 255;
        if (n === 2) {
          let bit;
          if (this.randomBit) bit = this.randomBit() & 1;
          else {
            this.rng = (Math.imul(this.rng,1664525) + 1013904223) >>> 0;
            bit = (this.rng >>> 16) & 1;
          }
          this.s[2] = (this.s[2] & ~32) | (bit << 5);
        }
        const value = this.s[n];
        if (n === 7) {
          this.s[2] &= ~128;
          runCommand(this);
          this.s[7] = this.r[44];
        }
        if (!n) this.s[0] &= 31;
        if (n === 1) this.s[1] &= 254;
        this.updateInt();
        return value;
      }
      default: return 255;
    }
  }

  write(port, value) { // 513–603
    value &= 255;
    switch (port & 3) {
      case 0:
        this.control = -1;
        if (!(this.r[45] & 64)) this.vram[this.physical((this.r[14] << 14) + this.address)] = value;
        this.advanceAddress();
        break;
      case 1: {
        const first = this.control;
        if (first < 0) { this.control = value; break; }
        this.control = -1;
        if (!(value & 128)) {
          this.address = ((value & 63) << 8) + first;
          if (!(value & 64)) this.read(0);
        } else if (!(value & 64)) this.setRegister(value & 63,first);
        break;
      }
      case 2:
        if (this.paletteByte < 0) this.paletteByte = value;
        else {
          const n = this.r[16], b = this.paletteByte;
          this.palette[n] = this.pens[n] = rgb3((b >> 4) & 7,value & 7,b & 7);
          this.paletteByte = -1;
          this.r[16] = (n+1) & 15;
        }
        break;
      case 3: {
        const index = this.r[17] & 63;
        if (index !== 17) this.setRegister(index,value);
        if (!(this.r[17] & 128)) this.r[17] = (index+1) & 63;
        break;
      }
    }
  }

  setRegister(n, value) { // 824–907; changing R#15 discards a half-written palette pair
    if (n > 46) return;
    if (n < registerMask.length) {
      value &= registerMask[n];
      if (value === this.r[n]) return;
    }
    this.r[n] = value;
    if (n < 2) {
      const old = this.mode;
      this.mode = ((this.r[0] & 14) << 1) | ((this.r[1] >> 3) & 3);
      if (this.command && old !== this.mode) stopCommand(this);
      this.updateInt();
    }
    if (n === 44) {
      this.s[2] &= ~128;
      this.s[7] = value;
      runCommand(this);
      this.r[44] = value; // register_write finishes after the transfer (v9938.cpp:893–906)
    }
    if (n === 25) this.colourMode = value & 24;
    if (n === 46) startCommand(this,value);
    if (n === 15) this.paletteByte = -1;
  }

  updateInt() { // 789–817; MAME re-drives the level even if it hasn't changed
    this.irq = !!(((this.r[0] & 16) && (this.s[1] & 1)) || ((this.r[1] & 32) && (this.s[0] & 128)));
    if (this.onInt) this.onInt(this.irq);
  }

  step(clocks = 1) {
    if (!Number.isSafeInteger(clocks) || clocks < 0) throw new RangeError('V9958 clocks must be a nonnegative integer');
    clocks += this.phase;
    while (clocks >= LINE_CLOCKS) {
      clocks -= LINE_CLOCKS;
      this.phase = 0;
      this.scanLine();
    }
    this.phase = clocks;
  }

  scanLine() { // 175–271, 1903–1958, 2065–2095; line zero is sampled at clock 1368.
    tickCommand(this);
    const y = this.line-this.top;
    if (y === 0) this.s[2] &= ~64;
    if (y === this.height) { this.s[2] |= 64; this.s[0] |= 128; }
    const max = this.fieldLines === 313 ? 255 : (this.height === 212 ? 234 : 244);
    if (y >= 0 && y <= max && ((y+this.r[23]) & 255) === this.r[19]) this.s[1] |= 1;
    else if (!(this.r[0] & 16)) this.s[1] &= 254;
    this.updateInt();
    if (this.line === this.fieldLines-16) {
      this.s[2] ^= 2;
      const on = this.r[13] >> 4, off = this.r[13] & 15;
      if (!on || !off) this.blink = !!on;
      else if (this.blinkCount <= 1) {
        this.blink = !this.blink;
        this.blinkCount = 10*(this.blink ? on : off);
      } else this.blinkCount--;
    } else if (this.line < this.fieldLines-16) {
      const weave = this.r[9] & 8;
      const start = WIDTH*(this.line*2 + (weave ? (this.s[2] >> 1) & 1 : 0));
      const row = this.pixels.subarray(start,start+WIDTH);
      const active = !!(this.r[1] & 64) && !(this.s[2] & 64);
      drawBackground(this,row,y,active);
      if (active) drawSprites(this,row,y);
      if (!weave) this.pixels.copyWithin(start+WIDTH,start,start+WIDTH);
    }
    if (++this.line === this.fieldLines) {
      this.line = 0;
      this.fieldLines = this.r[9] & 2 ? 313 : 262;
      this.height = this.r[9] & 128 ? 212 : 192;
      this.top = (this.fieldLines === 313 ? 53 : 26) - (this.height-192)/2 + adjust(this.r[18] >> 4);
    }
  }

  getFrame() { // v9938.h:73–85 and v9938.cpp:252–270; five scanlines cropped at each edge
    const height = this.fieldLines === 313 ? 568 : 466;
    return {width:WIDTH,height,data:this.pixels.subarray(WIDTH*10, WIDTH*(10+height))};
  }
  saveState() { return state.save(this,keys); }
  loadState(data) {
    this.commandExpansion = null;
    state.load(this,data,keys);
    // A restored command is untrusted input (Machine.checkRestored): runCommand() indexes its cost table by
    // `code`, and a code outside the card's own (0-15, what a $F0-$FF command word can set) is refused rather than
    // read as undefined (a damaged file's `code: 5.5` reached costs[5.5][column] and threw on every frame).
    if (this.command) {
      const c = this.command;
      if (!Number.isInteger(c.code) || c.code < 0 || c.code > MAX_COMMAND) throw new Error('snapshot: the V9958 command code is out of range');
      if (!Number.isInteger(c.op) || c.op < 0 || c.op > 15) throw new Error('snapshot: the V9958 command op is out of range');
      for (const k of ['sx', 'sy', 'dx', 'dy', 'nx', 'ny', 'stepX', 'stepY'])
        if (typeof c[k] !== 'number' || !Number.isFinite(c[k]) || Math.abs(c[k]) > 0x100000) throw new Error(`snapshot: the V9958 command's "${k}" is out of range`);
    }
    const creditMax = 0x100000;     // tickCommand() holds it around 13662; a snapshot may hold a frame's accumulation
    this.credit = state.num(this.credit, 'credit', -creditMax, creditMax);
    this.pens.set(this.palette);
    if (this.onInt) this.onInt(this.irq);
  }
}
