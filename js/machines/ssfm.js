// SuperSprite FM+, MAME 0.264 src/devices/bus/coco/dragon_msx2.cpp:29–44
// (J3/J4/J5), 89–104 (native decode), 115–125 (clocks, NMI and speaker),
// 133–188 (SCS and the inverted video selector). There is no cartridge ROM.
import { SlotDevice, devices } from './bus.js';
import { V9958 } from '../chips/v9958.js';
import { YM2413 } from '../chips/ym2413.js';
import { AY8910 } from '../chips/ay8910.js';
import { hzToAttos, NEVER } from '../chips/attotime.js';
import { MAME_UNIT } from './alpha.js';

const XTAL = 21477272;
const VDP_TICK = hzToAttos(XTAL);
const LINE = 1368n * VDP_TICK; // v9938.cpp:707, update_line every two HTOTALs
const SOUND_CLOCK = Math.floor(XTAL / 6);

export class SuperSpriteFM extends SlotDevice {
  constructor() {
    super('ssfm');
    this.vdp = new V9958();
    this.vdp.onInt = level => { if (this.host) this.lines.set('nmi', level); };
    this.fm = new YM2413();
    this.psg = new AY8910({ type: 'ym2149', pin26Low: true });
    this.fmPeriod = hzToAttos(this.fm.sampleRate(SOUND_CLOCK));
    this.psgPeriod = hzToAttos(this.psg.sampleRate(SOUND_CLOCK));
    this.psgOut = new Float32Array(3);
    this.fmNext = this.psgNext = 0n;
    this.fmLevel = this.psgLevel = 0;
    this.view = 'main';
    this.picture = null; // a live view of the VDP buffer, rebuilt when R#9 changes geometry
    this.scan = this.clock.timer('scan', () => {
      this.vdp.step(1368 - this.vdp.phase);
      this.audioUntil(this.clock.now());
      this.scan.adjust(LINE);
    });
  }
  attach(host) {
    super.attach(host);
    // Insertion may happen on a running machine. A restored card already has
    // its next scanline in the restored machine queue.
    if (!this.scan.enabled()) this.reset(false);
  }
  get name() { return 'SuperSprite FM+'; }
  // MAME gives the card a speaker of its own, routed at unity (dragon_msx2.cpp:119-121: the YM2413 and the
  // YM2149, each add_route(ALL_OUTPUTS, "speaker", 1.0)), so what it emits is in MAME's stream units, not the
  // machine's. Its level therefore joins the machine's at unity in THOSE units: speakerLevel() divides by
  // MAME_UNIT (js/machines/alpha.js, the one definition) as it hands a level to the host, so the machine's one sum
  // and its one conversion to MAME's scale cover both, and the machine's own output is untouched.
  get speaker() { return 'own'; }
  get screenCard() { return this; }
  get locked() { return this.host.config.ssfmVideoLock === 'locked'; }
  select(view) { if (!this.locked) this.view = view; }
  reset(hard) {
    super.reset(hard);
    const start = hard ? this.clock.timeAt(this.host.powerOnTick()) : this.clock.now();
    if (!hard && this.scan.enabled()) this.audioUntil(start);
    this.vdp.reset();
    this.fm.reset();
    this.psg.reset();
    this.view = this.host.config.ssfmFirstScreen;
    this.fmNext = this.psgNext = start;
    this.fmLevel = this.psgLevel = 0;
    this.host.cartSound(this.clock.tickOf(start), 0);
    this.scan.adjust(start + LINE - this.clock.now());
  }
  // Mix the two OPLL outputs and all three SSG channels at unity. Each source
  // holds its level until its next sample. Deliver equal-time changes together.
  // The chips report in MAME's stream units; this is what the machine's one sum takes (see get speaker). The rule
  // reads `speaker` rather than assuming it, so a card declared 'machine' would report its raw stream and the two
  // could never disagree.
  speakerLevel(raw = this.fmLevel + this.psgLevel) { return this.speaker === 'own' ? raw / MAME_UNIT : raw; }
  audioUntil(end) {
    while (this.fmNext < end || this.psgNext < end) {
      const at = this.fmNext < this.psgNext ? this.fmNext : this.psgNext;
      const old = this.speakerLevel();
      if (this.fmNext === at) {
        const out = this.fm.step();
        this.fmLevel = out[0] + out[1];
        this.fmNext += this.fmPeriod;
      }
      if (this.psgNext === at) {
        const out = this.psg.step(this.psgOut);
        this.psgLevel = out[0] + out[1] + out[2];
        this.psgNext += this.psgPeriod;
      }
      const level = this.speakerLevel();
      if (level !== old) this.host.cartSound(this.clock.tickOf(at), level);
    }
  }
  syncAudio(tick) { this.audioUntil(this.clock.timeAt(tick)); }
  catchUp() {
    // The host processes due line timers before an I/O access. Advance the
    // fraction of the open line as well, without firing a line callback twice.
    const now = this.clock.now();
    const phase = Number((now - (this.scan.expire - LINE)) / VDP_TICK);
    if (phase > this.vdp.phase) this.vdp.step(Math.min(1367, phase) - this.vdp.phase);
    this.audioUntil(now);
  }
  offset(a) {
    const base = this.host.config.ssfmPort === 'mpi' ? 0xff56 : 0xff76;
    return a >= base && a <= base + 8 ? a - base : -1;
  }
  readIO(a) {
    const p = this.offset(a);
    if (p >= 0 && p !== 6 && p !== 8) {
      this.catchUp();
      if (p < 2) return this.fm.read(p);
      if (p < 6) return this.vdp.read(p-2);
      return this.psg.dataR();
    }
    return a >= 0xff40 && a < 0xff60 ? 0 : undefined;
  }
  writeIO(a, value) {
    const p = this.offset(a);
    if (p < 0) return false;
    this.catchUp();
    if (p === 0) this.fm.addressW(value);
    else if (p === 1) this.fm.dataW(value);
    else if (p < 6) this.vdp.write(p-2, value);
    else if (p === 6) this.psg.addressW(value);
    else if (p === 7) this.psg.dataW(value);
    else this.select(value & 1 ? 'main' : 'v9958');
    return true;
  }
  getFrame() {
    if (!this.picture || this.picture.fieldLines !== this.vdp.fieldLines) {
      this.picture = { ...this.vdp.getFrame(), aspect:4/3, fieldLines:this.vdp.fieldLines };
    }
    return this.picture;
  }
  saveState() {
    return { ...super.saveState(), view: this.view, vdp: this.vdp.saveState(),
      fm: this.fm.saveState(), psg: this.psg.saveState(),
      fmNext: String(this.fmNext), psgNext: String(this.psgNext),
      fmLevel: this.fmLevel, psgLevel: this.psgLevel };
  }
  // A restored snapshot is untrusted input (Machine.checkRestored). Each chip's next sample time must be at or just
  // after the machine's present time: audioUntil() produces every sample between it and now, so a time far in the
  // past (a hand-written "-1e23", a damaged file) would loop for billions of iterations and hang the tab
  // (ssfm.js:71). Like GamesMaster's stream.checkAt (carts.js), the bound is that distance and a few frames; each
  // level must be a finite number, and the screen one the card has. The chips' own ranges are checked by their
  // loadState (ay8910.js, ym2413.js).
  checkRestored() {
    if (!this.host) return;
    // The device's host (a slot) has no frame length; its own clock answers machine time exactly (attoclock now()).
    // "A few frames" is measured in the card's sound clock, which the card owns: this many PSG samples either side.
    const now = this.clock.now(), frame = Number(this.psgPeriod) * 4_000;
    for (const [name, t] of [['fmNext', this.fmNext], ['psgNext', this.psgNext]]) {
      if (typeof t !== 'bigint') throw new Error(`snapshot: "${name}" is not a time`);
      const late = now - t;                        // > 0: the next sample starts before the present
      if (late > frame || t - now > frame) throw new Error(`snapshot: "${name}" is out of range`);
    }
    // the card's own scanline timer (its only timer): due one line from now, never far in the past or ahead
    if (this.scan.expire < NEVER) {
      const early = now - this.scan.expire, ahead = this.scan.expire - now;
      if (early > LINE || ahead > 2n * LINE) throw new Error('snapshot: the scanline timer is out of range');
    }
    for (const [k, max] of [['fmLevel', 16], ['psgLevel', 16]]) {     // 16 OPLL channels + 3 SSG at -1..1
      if (!Number.isFinite(this[k])) throw new Error(`snapshot: "${k}" is not a finite level`);
      if (Math.abs(this[k]) > max) throw new Error(`snapshot: "${k}" is out of range`);
    }
    if (this.view !== 'main' && this.view !== 'v9958') throw new Error('snapshot: the screen must be "main" or "v9958"');
  }
  static fromState(s) {
    const card = new SuperSpriteFM();
    card.loadState(s);
    card.vdp.loadState(s.vdp);
    card.fm.loadState(s.fm);
    card.psg.loadState(s.psg);
    card.view = s.view;
    card.fmNext = BigInt(s.fmNext); card.psgNext = BigInt(s.psgNext);
    card.fmLevel = s.fmLevel; card.psgLevel = s.psgLevel;
    return card;
  }
}
devices.ssfm = SuperSpriteFM;
