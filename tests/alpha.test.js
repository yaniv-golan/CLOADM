// Dragon Professional (Alpha) board wiring (js/machines/alpha.js), checked against MAME 0.264's dgnalpha.cpp
// as written there (the full behaviour, instruction by instruction, is compared with MAME by
// tools/mame-diff/run.js dgnalpha [--board | --fdc alphafdc | --sound | --video]):
//   ROM banks (dragon64_state::page_rom), PIA2 at $FF24 (pia2_pa_w: AY bus control, ROM switch gated by PIA2's
//   port B DDR bit 2), the modem stub at $FF28, the $FF30 mirror, the WD2797 reversed at $FF2C, INTRQ to NMI
//   through PIA2 CA2 (fdc_intrq_w), the AY's port A as the drive latch (psg_porta_write), drives 0 and 1 fitted.
const Emu = require('./load')();

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const throws = (name, fn, re) => { let msg = null; try { fn(); } catch (e) { msg = e.message; } check(name, msg !== null && re.test(msg), msg === null ? 'did not throw' : msg); };

// a boot ROM that loops at $A000; markers in both banks
const boot = new Uint8Array(0x2000).fill(0xB0);
boot.set([0x20, 0xFE]);                      // $A000: BRA *
boot[0x1FFE] = 0xA0; boot[0x1FFF] = 0x00;    // reset vector -> $A000
const basic = new Uint8Array(0x4000).fill(0xC0);
basic[0] = 0xB1; basic[0x2000] = 0xB2; basic[0x3FFE] = 0xA0; basic[0x3FFF] = 0x00;
const m = Emu.createMachine('dgnalpha');
m.setRoms({ boot, basic });
m.reset(true);
const r = (a) => m.read(a), w = (a, v) => m.write(a, v);
const bank = () => [r(0x8000), r(0xA002)].map((v) => v.toString(16)).join(' ');

check('profile: in the Dragon section of the menu, two ROM sockets', /^Dragon/.test(Emu.profiles.dgnalpha.name) && Emu.profiles.dgnalpha.roms.map((s) => s.id).join() === 'boot,basic');
check('after reset the boot bank: $8000-$9FFF reads 00, $A000-$BFFF the boot ROM', bank() === '0 b0', bank());
// PIA2 PA2 switches only while PIA2's port B DDR bit 2 is set
w(0xFF25, 0x00); w(0xFF24, 0x04);                       // DDRA = $04: PA2 low, DDRB bit 2 clear
check('PIA2 PA2 low with its port B DDR bit 2 clear: no switch (MAME tests port_b_z_mask)', bank() === '0 b0', bank());
w(0xFF27, 0x00); w(0xFF26, 0x04);                       // DDRB = $04
w(0xFF25, 0x04); w(0xFF24, 0x00);                       // PA = 00
check('PIA2 PA2 low with DDRB bit 2 set: the BASIC bank', bank() === 'b1 c0', bank());
w(0xFF24, 0x04);
check('PIA2 PA2 high: the boot bank again', bank() === '0 b0', bank());
// PIA1 PB2 as an output switches too; a DDR change to input leaves the bank as it was (a latch)
w(0xFF23, 0x00); w(0xFF22, 0x04);                       // PIA1 DDRB = $04, out 0
check('PIA1 PB2 an output, low: the BASIC bank', bank() === 'b1 c0', bank());
w(0xFF22, 0x00);                                        // DDRB = 0: PB2 an input
check('PIA1 PB2 back to an input: the bank stays (page_rom is only called for an output)', bank() === 'b1 c0', bank());
w(0xFF24, 0x04);
check('a PIA2 port A write switches it back', bank() === '0 b0', bank());

// $FF30 mirror, modem
w(0xFF35, 0x3C);
check('$FF30-$FF3F mirrors $FF20-$FF2F (PIA2 CRA through $FF35)', r(0xFF25) === 0x3C && r(0xFF35) === 0x3C);
check('the modem at $FF28-$FF2B reads $FF', [0xFF28, 0xFF29, 0xFF2A, 0xFF2B, 0xFF38].every((a) => r(a) === 0xFF));
w(0xFF2E, 0x5A); for (let i = 0; i < 5; i++) m.runFrame();
check('the WD2797 track register is at $FF2E (registers reversed: data $FF2C ... status $FF2F)', r(0xFF2E) === 0x5A && r(0xFF3E) === 0x5A);

// the AY through PIA2: port B its bus, port A $07 address, $05 write, $06 read
const ay = (reg, val) => {
  w(0xFF27, 0x00); w(0xFF26, 0xFF); w(0xFF27, 0x04);
  w(0xFF26, reg); w(0xFF24, 0x07); w(0xFF24, 0x04);
  w(0xFF26, val); w(0xFF24, 0x05); w(0xFF24, 0x04);
};
const ayRead = (reg) => {
  w(0xFF27, 0x00); w(0xFF26, 0xFF); w(0xFF27, 0x04);
  w(0xFF26, reg); w(0xFF24, 0x07); w(0xFF24, 0x04);
  w(0xFF27, 0x00); w(0xFF26, 0x00); w(0xFF27, 0x04);
  w(0xFF24, 0x06); w(0xFF24, 0x04);
  return r(0xFF26);
};
w(0xFF25, 0x00); w(0xFF24, 0x07); w(0xFF25, 0x34); w(0xFF24, 0x04);
ay(8, 0x0B);
check('an AY register written and read back through PIA2', ayRead(8) === 0x0B);
check('register 14 reads the port A input (00 on the Alpha)', ayRead(14) === 0x00);
ay(14, 0x21); ay(7, 0x7F);
check('AY port A $21 (output): drive 0, single density, the motors on', m.fdc.wd.floppy === m.fdc.drives[0] && m.fdc.wd.dden === true && m.fdc.drives[0].mon === 0 && m.fdc.drives[1].mon === 0);
ay(14, 0x02);
check('AY port A $02: drive 1, double density', m.fdc.wd.floppy === m.fdc.drives[1] && m.fdc.wd.dden === false);
ay(14, 0x04);
check('AY port A $04: drive 2 is not fitted, so no drive', m.fdc.wd.floppy === null);
ay(14, 0x0A);
check('two select bits: the higher drive wins ($0A -> drive 3, not fitted)', m.fdc.wd.floppy === null);
throws('drive 2 takes no disk (not fitted)', () => m.fdc.mount(2, { bytes: new Uint8Array(10), format: 'vdk' }), /no drive 2 \(drives 0-1\)/);

// INTRQ -> NMI, gated by PIA2 CA2 as INTRQ rises
const nmi = () => m.interrupts.level('alphafdc', 'nmi');
w(0xFF25, 0x34);                        // CA2 output, low
r(0xFF2F); w(0xFF2F, 0xD8);             // force interrupt, immediate: INTRQ
m.runFrame();
check('INTRQ with PIA2 CA2 low: no NMI', !nmi());
w(0xFF2F, 0xD0); m.runFrame();         // a new command: INTRQ falls (D8 holds it until then)
w(0xFF25, 0x3C);                        // CA2 high
w(0xFF2F, 0xD8); m.runFrame();
check('INTRQ with PIA2 CA2 high: NMI', nmi());
w(0xFF2F, 0xD0); m.runFrame();
check('INTRQ falls: NMI released', !nmi());
w(0xFF25, 0x04);                        // CA2 an input: pulled up
w(0xFF2F, 0xD8); m.runFrame();
check('INTRQ with PIA2 CA2 an input (pulled up): NMI', nmi());
w(0xFF2F, 0xD0); m.runFrame();
w(0xFF25, 0x34);
w(0xFF2F, 0xD8); m.runFrame();
w(0xFF25, 0x3C); m.runFrame();
check('raising CA2 while INTRQ is already high does not raise NMI (only INTRQ edges count)', !nmi());

// snapshots carry the Alpha's own state
{
  const s = Emu.state.toJSON(m.snapshot());
  const b = Emu.restoreSnapshot(Emu.state.fromJSON(s), m.roms);
  check('snapshot: ROM bank, PIA2, CA2, AY and the disk latch come back', b.romBank === m.romBank && b.pia2Ca2 === m.pia2Ca2 && b.ay.peek(8) === 0x0B
    && b.fdc.dskreg === m.fdc.dskreg && b.pia2.a.cr === m.pia2.a.cr);
  const snap = Emu.state.fromJSON(s);
  delete snap.state.alpha;
  throws('a snapshot without the Alpha state is refused', () => Emu.restoreSnapshot(snap, m.roms), /missing "alpha"/);
}

// ---- SAM fast rate and the exact-time clock (the crash: a program setting R1/R0 made every frame throw
// "cannot be converted to a BigInt", found by the cloud untrusted-input builder) ----
// The hardware model times a speed-change cycle at 15, 17 or 25 of the 16 crystal clocks a tick holds (the
// data sheet's stretched cycles; js/machines/sam.js stepTime), so at a non-zero rate ioTime() lands between
// ticks and Machine.clockUnits' ioTime()+1 is not a whole number of units. clockUnits' contract counts WHOLE
// units up to the current bus access, so sam.js anchors it at the last whole tick: which is what the WD2797's
// timers (js/chips/attoclock.js, whose BigInt they feed) need - its power-on RESTORE re-arms a timer every
// few ms. At the slow rate the anchor is ioTime() itself, so nothing moves (the control checks that exactly).
{
  // the repro's shape: set the SAM rate from RAM, then loop. R1 (fast everywhere) makes every cycle of the
  // loop fast, so every instruction is rate-timed and the entry's slow->fast stretched cycle (15 of the 16
  // crystal clocks a tick holds) puts ioTime between ticks for good
  const prog = Emu.assemble(' ORG $3000\n ORCC #$50\n LDD #$FFD9\n STD $FFD8\n LDA $1020\n ADDA #1\n BRA $300B\n');
  if (!prog.ok) throw new Error('fast-rate test does not assemble');
  const fm = Emu.createMachine('dgnalpha');
  fm.setRoms({ boot, basic });
  fm.reset(true);
  fm.ram.set(prog.segments[0].data, prog.segments[0].addr);
  fm.jump(prog.segments[0].addr);
  // 60 frames at the fast rate: no throw (each one runs the FDC's timers through BigInt)
  let threw = null;
  for (let i = 0; i < 60 && threw === null; i++) {
    try { fm.runFrame(); } catch (e) { threw = e.message; }
  }
  check('60 frames at the fast rate run (the clock never feeds a fraction to BigInt)', threw === null, threw === null ? `cycle ${fm.cycle}` : threw);
  check('ioTime is fractional at the fast rate (the stretched cycles are real hardware)', fm.ioTime() % 1 !== 0, `ioTime ${fm.ioTime()}`);
  check('clockUnits is a whole number (anchored at the last whole tick)', Number.isInteger(fm.clockUnits()), `clockUnits ${fm.clockUnits()}`);
  check('now() is integral attoseconds', fm.fdc.clock.now() % 1n === 0n);
  // the anchor's VALUE, not just that it is whole: exactly the last whole tick + 1, and tickAt(0) the same
  // point. floor, not ceil or round: ceil would put a timer armed at an access inside a stretched cycle up
  // to 15/16 of a tick LATE (past the tick the access is in), round the same for fractions over 1/2 - and
  // an unanchored tickAt would schedule fast-rate timers off the fraction while clockUnits floors it.
  {
    // over a run of frames, so the assertion sees ioTime at every phase of a tick's fraction (round and
    // ceil agree with floor while the fraction is under 1/2: one moment is not enough to tell them apart)
    let okFloor = true, okTickAt = true, sawHigh = false, sawLow = false, worst = '';
    for (let i = 0; i < 12; i++) {
      const ioT = fm.ioTime();
      const frac = ioT - Math.floor(ioT);
      if (frac > 0.5) sawHigh = true; else if (frac > 0) sawLow = true;
      if (fm.clockUnits() !== Math.floor(ioT) + 1) { okFloor = false; worst = `clockUnits ${fm.clockUnits()}, ioTime ${ioT}`; }
      if (fm.tickAt(0) !== fm.clockUnits()) { okTickAt = false; worst = worst || `tickAt(0) ${fm.tickAt(0)}, clockUnits ${fm.clockUnits()}`; }
      fm.runFrame();
    }
    check('clockUnits is exactly floor(ioTime())+1 at the fast rate, every frame', okFloor, worst);
    check('...and the sweep saw the fraction above 1/2 (round would differ)', sawHigh, sawHigh ? '' : `only fractions <= 1/2 seen (low ${sawLow})`);
    check('tickAt(0) is the same anchor as clockUnits, every frame', okTickAt, worst);
    // an armed timer's machine event sits at its own expiry: pending.at is the tick tickOf computed from the
    // same anchor, so reschedule() must have placed it where tickAt says
    const wd = fm.fdc.wd;
    const armed = wd.tGen.enabled() || wd.tCmd.enabled() || wd.tSector.enabled() || wd.tTrack.enabled();
    const pending = fm.fdc.clock.pending;
    check('an armed timer has a machine event pending', armed && pending !== null,
      armed ? (pending === null ? 'no pending event' : `at ${pending.at}`) : 'no timer armed');
    if (armed && pending) {
      // the earliest timer's expiry, converted to a tick from the CURRENT anchor, is the pending event's at
      const e = fm.fdc.clock.earliest();
      const want = fm.fdc.clock.tickOf(e.expire);
      check('the pending event is at the earliest timer expiry, tickOf-converted from the same anchor',
        Math.abs(pending.at - want) < 1e-6, `pending.at ${pending.at}, tickOf(expire) ${want}`);
    }
  }
  // the WD2797's power-on RESTORE has its timers armed (it re-arms them every few ms: the machinery that
  // crashed); they must have RUN at the fast rate. A drive is not selected at reset (the AY's port A is
  // $FF: drive 3, not fitted), so the RESTORE stays busy against no floppy - as on the real machine; its
  // settling with a drive is compared against MAME (run.js dgnalpha --fdc alphafdc).
  const armed = fm.fdc.wd.tGen.enabled() || fm.fdc.wd.tCmd.enabled();
  check('the WD2797 timers stayed armed and ran through the fast rate', armed, armed ? '' : 'no timer running after 60 frames');
  // leaving the rate: R1 clear, the clock integral again, more frames run
  fm.write(0xFFD8, 0);
  let after = null;
  for (let i = 0; i < 60 && after === null; i++) {
    try { fm.runFrame(); } catch (e) { after = e.message; }
    if (!Number.isInteger(fm.clockUnits())) after = `clockUnits ${fm.clockUnits()}`;
  }
  check('leaving the fast rate: 60 more frames, clockUnits whole', after === null, after === null ? `cycle ${fm.cycle}` : after);
  check('back at the slow rate ioTime is whole again', fm.ioTime() % 1 === 0, `ioTime ${fm.ioTime()}`);
  // control: the same loop WITHOUT setting the rate is the old path exactly - ioTime whole, and the device
  // clock's now() equal to the old formula (ioTime+1) x unitAttos, bit for bit (the unit is unchanged)
  const slow = Emu.assemble(' ORG $3000\n ORCC #$50\n LDA $1020\n ADDA #1\n BRA $3006\n');
  const sm = Emu.createMachine('dgnalpha');
  sm.setRoms({ boot, basic });
  sm.reset(true);
  sm.ram.set(slow.segments[0].data, slow.segments[0].addr);
  sm.jump(slow.segments[0].addr);
  let sthrew = null;
  for (let i = 0; i < 60 && sthrew === null; i++) { try { sm.runFrame(); } catch (e) { sthrew = e.message; } }
  const ioT = sm.ioTime();
  check('control: the loop at rate 00 runs as before, ioTime whole', sthrew === null && ioT % 1 === 0, `cycle ${sm.cycle}`);
  check('control: the slow-rate device clock is exactly the old (ioTime+1) x unit',
    sm.fdc.clock.now() === BigInt(ioT + 1) * sm.unitAttos,
    `now ${sm.fdc.clock.now()} want ${BigInt(ioT + 1) * sm.unitAttos}`);
}

console.log(fail ? `${fail} failed` : 'all passed');
process.exitCode = fail ? 1 : 0;
