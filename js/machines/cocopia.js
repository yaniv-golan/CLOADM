/*
 * The two-PIA I/O board shared by the Dragons and every Color Computer (CoCo 3 included):
 * PIA0 scans the keyboard and joystick comparator and raises IRQ; PIA1 drives the 6-bit DAC, the
 * cassette motor and single-bit sound, reads the cassette input and raises FIRQ.
 *
 * Model differences are options:
 *   noTapeHigh  the cassette comparator reads high with no tape inserted (CoCo 3, as in MAME)
 *   pb1Input    PIA1 port B input (printer busy, RAM size sense, ...)
 *   onChange    extra work after any PIA output change (CoCo 3: GIME keyboard interrupt)
 *
 * Hi-Res joystick interfaces (option hires: 'none' | 'tandy-right' | 'tandy-left' | 'max3-right' | 'max3-left', MAME's
 * HIRES_INTF_TAG) replace the comparator for the joystick in that port: the hardware does not settle at once
 * but after a time that says where the stick is, and the machine sees that as PA7 (JOYIN) going high when
 * the time is up. The two interfaces are different circuits (MAME 0.264 src/mame/trs/coco.cpp,
 * poll_hires_joystick and the transition timers in keyboard_changed):
 *   Tandy Hi-Res    stopped while the DAC is below $20 (the module is idle), started when it reaches $20
 *                   and then, when it stops, waits 535 + 5850 x position microseconds
 *   CoCo Max 3      selected by a PIA0 data bit ($04 right port, $08 left) instead of the DAC, same idea,
 *                   waits 380 + 2885 x position microseconds
 * The position is the joystick axis in 0..1 (MAME: the 10-bit axis / 1023); the delay is measured from the
 * moment the circuit starts, and the module counts down in emulated time, so a program that reads JOYIN in a
 * loop sees it change at that moment. Nothing here is sampled at reset.
 */
// MAME 0.264 src/mame/trs/coco.cpp keyboard_changed, exactly: joystick.input() returns the 10-bit axis
// (0..1023), value = axis / 1023.0, then value = 535 + 5850 * value (Tandy) or 380 + 2885 * value (Max 3),
// and attotime::from_usec((s64)value) TRUNCATES that to WHOLE MICROSECONDS. The truncation matters: it moves
// the deadline by up to a microsecond, which is up to one machine tick, and a rounded-up deadline lands on the
// next polling loop. tests/input.test.js pins this down at a position whose time is not a whole microsecond.
const HIRES_TIME = {
  tandy: (axis) => Math.trunc(535 + 5850 * (axis / 1023)),   // whole microseconds, truncated as MAME does
  max3: (axis) => Math.trunc(380 + 2885 * (axis / 1023)),
};
// the machine's 0..63 axis as MAME's 10-bit one (machine.js: joy is 0..63; MAME's input ports are 0..1023)
const tenBit = (v) => Math.round((v * 1023) / 63);
// "The Rat" mouse (MAME 0.264 coco3.cpp INPUT_PORTS_START( coco_rat_mouse )): each axis is 2 bits, a
// quadrature count in 0..3, and the comparator answers against MAME's table (coco.cpp poll_joystick,
// joy_rat_table). MAME reads it as IPT_MOUSE_X/Y, so a host mouse position 0..1 maps onto the four counts.
const RAT_TABLE = [15, 24, 42, 33];

// The no-ROM stub's PIA setup, through the machine's own write w(address, value), the same on a Dragon, a CoCo 1/2 and
// a CoCo 3: PIA0 keyboard in and the field-sync IRQ on; PIA1 motor off, sound on, the DAC at mid and text mode. On a
// CoCo (rs232Mark), PA1 is the RS-232 out to the serial printer: mark (high) goes into the output register BEFORE the
// DDR makes PA1 an output, as a printer routine leaves the line between characters. Made an output with 0 there, the
// line dropped to space and the 600-baud printer read the drop as a start bit and printed a NUL at every start (MAME
// 0.264 too: tools/mame-diff/sam/printer-stubinit.asm, run.js coco --printer --stub-init). A Dragon's port A is its
// parallel printer's: the setup leaves PA1 low and never pulses it, so it prints nothing (under config.mameCompat,
// nothing past the byte every reset prints: tools/mame-diff/sam/spec.js printer, atReset).
function stubPias(w, { rs232Mark }) {
  const pa = rs232Mark ? 0x82 : 0x80;
  w(0xFF01, 0x00); w(0xFF00, 0x00); w(0xFF01, 0x34);
  w(0xFF03, 0x00); w(0xFF02, 0xFF); w(0xFF03, 0x35);   // FS IRQ enabled
  if (rs232Mark) { w(0xFF21, 0x34); w(0xFF20, pa); }
  w(0xFF21, 0x00); w(0xFF20, 0xFE); w(0xFF21, 0x34);   // motor off
  w(0xFF23, 0x00); w(0xFF22, 0xFE); w(0xFF23, 0x3C);   // sound enabled
  w(0xFF20, pa); w(0xFF22, 0x04);                      // DAC mid (and on a CoCo the RS-232 out still at mark), text mode
}

function wireCocoPias(m, { noTapeHigh = false, pb1Input, onChange = null, hires = 'none' }) {
  const p0 = m.pia0, p1 = m.pia1;
  p0.onIrq = () => m.setLine('pia0', 'irq', p0.irqA() || p0.irqB());
  p1.onIrq = () => m.setLine('pia1', 'firq', p1.irqA() || p1.irqB());
  // a Hi-Res interface in one port: which joystick and which circuit
  const hiresPort = hires === 'none' ? -1 : hires.endsWith('left') ? 1 : 0;
  const hiresKind = hires.startsWith('max3') ? 'max3' : hires.startsWith('rat') ? 'rat' : 'tandy';
  // The Rat answers like the joystick comparator but against joy_rat_table: its own 2-bit count per axis
  const rat = (axis, v) => RAT_TABLE[Math.max(0, Math.min(3, Math.round((v || 0) * 3)))];
  // MAME 0.264 (coco.cpp keyboard_changed) re-arms the one-shot on the *falling edge* of the select
  // signal: a write that takes it from high to low starts a fresh wait; a write that leaves it low does
  // not. JOYIN (PIA0 PA7) is high when the wait is over (or no interface is fitted), low while it runs
  // (`joyin = remaining.is_zero() || remaining.is_never()`), so a program starts the wait and polls JOYIN
  // until it goes high.
  // The Rat is a comparator, not a one-shot: it never arms
  const hiresJet = { armed: false, due: -1 };
  const hiresSelect = () => {
    if (hiresPort < 0) return true;      // no interface: the line reads as idle (never started)
    if (hiresKind === 'max3') return hiresPort === 0 ? (p0.a.outValue() & 0x04) !== 0 : (p0.a.outValue() & 0x08) !== 0;
    return (p1.a.outValue() >> 2) >= 0x20;
  };
  const hiresUpdate = () => {
    const sel = hiresSelect();
    if (!sel && !hiresJet.armed) {
      hiresJet.armed = true;
      // the wait runs from the write that took the select low (MAME arms its timer in the write handler),
      // for the time MAME's own formula gives for this axis, truncated to whole microseconds
      const axis = m.joy[hiresPort][p0.a.c2() ? 1 : 0];
      hiresJet.due = m.ioTime() + Math.round(HIRES_TIME[hiresKind](tenBit(axis)) * m.tickHz / 1e6);
    } else if (sel) {
      hiresJet.armed = false;            // a low-to-high transition re-arms the edge detector, not the wait
    }
  };
  // How often the program has read the joystick comparator (the page's "This program reads the joystick." hint,
  // js/ui/touch-keys.js): a read of PIA0's row port with the sound disabled (PIA1 CB2 low) and the DAC moved since the
  // previous read -- what a joystick routine does, stepping the DAC towards the pot and reading PA7 after each step. A
  // keyboard scan leaves the DAC alone, and a program playing the DAC enables the sound. (The sound enable is only a
  // heuristic: which pot the comparator sees is the analogue mux, PIA0 CA2 and CB2, and the comparator itself never
  // looks at the sound enable; a joystick read with the sound on is simply not counted, so the hint fails safe.)
  // Only counted: nothing the machine does depends on it, and it is not machine state (no snapshot holds it).
  const probe = m.joyProbe = { reads: 0, dac: -1 };
  p0.a.input = () => {
    const dacNow = p1.a.outValue() >> 2;
    if (!p1.b.c2() && dacNow !== probe.dac) probe.reads++;
    probe.dac = dacNow;
    let rows = 0x7F & ~m.scanKeys(p0.b.outValue());
    if (m.fire[0]) rows &= ~0x01;
    if (m.fire[1]) rows &= ~0x02;
    // joystick comparator: DAC (PIA1 PA2-7) against the selected pot (mux PIA0 CB2 side, CA2 axis).
    // A Hi-Res interface in that port answers for its joystick instead: JOYIN is high until it fires.
    const joy = p0.b.c2() ? 1 : 0;
    if (joy === hiresPort && hiresKind === 'rat') {
      // the mouse's own position, converted to the comparator's table
      const dac = p1.a.outValue() >> 2;
      if (dac <= rat(p0.a.c2() ? 1 : 0, m.mouse ? m.mouse[p0.a.c2() ? 'y' : 'x'] : 0.5)) rows |= 0x80;
    } else if (joy === hiresPort) {
      // the read sees the bus at the time of its own access, not the CPU's position after it (as every other
      // time-dependent I/O here does): MAME's timer would have expired before the read's cycle
      if (!hiresJet.armed || m.ioTime() >= hiresJet.due) rows |= 0x80;   // expired or idle: high
    } else {
      const dac = p1.a.outValue() >> 2;
      if (m.joy[joy][p0.a.c2() ? 1 : 0] >= dac) rows |= 0x80;
    }
    return rows;
  };
  // for snapshots and tests: the interface fitted, and its one-shot (js/machines/sam.js, coco3.js save it)
  m.hires = { port: hiresPort, kind: hiresKind, jet: hiresJet, update: hiresUpdate, select: hiresSelect };
  p0.b.input = () => 0xFF & ~m.keyColsForRows(p0.a.outValue());
  p1.a.input = () => ((noTapeHigh && !m.deck.tape) || m.deck.level() ? 0x01 : 0x00) | 0xFE;   // PA0: cassette in
  p1.b.input = pb1Input;
  const changed = () => {
    m.deck.setMotor(p1.a.pin());   // the motor follows CA2's PIN, not its latch (MAME coco.cpp pia1_ca2_w)
    m.deck.output((p1.a.outValue() >> 2) / 63);   // the DAC drives the cassette output too
    updateSound(m);
    if (hiresPort >= 0 && hiresKind !== 'rat') hiresUpdate();
    if (onChange) onChange();
  };
  p0.onChange = changed; p1.onChange = changed;
}

// sound: the DAC when the analogue mux selects it and sound is enabled (PIA1 CB2), plus the
// single-bit output (PIA1 PB1 as an output) at 32 DAC steps, the weight of the DAC's top bit: the Tandy service
// manual's parts list gives the DAC's resistors R10-R15 as 10K to 324K and the single-bit R22 as 10K (as cited in
// MAME 0.264's coco12.cpp), and MAME's -wavwrite agrees (tools/mame-diff/sam/dac-sound.js; docs/verification.md)
//
// The DAC's level is HELD while sound is disabled (SNDEN, PIA1 CB2, low): a low-pass filter holds it, and MAME
// 0.264 stores and holds the last value on purpose (coco.cpp update_sound(): "we will store and hold the last used
// analog audio output value while the audio is disabled, to avoid introducing artifacts in software such as
// Tandy's Popcorn and Sock Master's Donkey Kong"). MAME's guard is `(status & SOUNDMUX_ENABLE) != 0`, and
// SOUNDMUX_ENABLE is SNDEN ALONE -- so while SNDEN is high the level is recomputed for EVERY mux, not only the DAC's:
// mux 0 the DAC, mux 1 (SEL1) the cassette's AC-coupled bias at 32 DAC steps, mux 2 (SEL2) the cartridge's bias at
// 32 steps, mux 3 (both) 0. While SNDEN is low it holds whatever it last was, whatever the mux. So a write that
// lands while sound is disabled changes nothing, and the value written then applies at the next enabled recompute.
// The 1-bit output is added on top whatever SNDEN says, because it cannot be disabled (coco.cpp pia1_pb_changed()).
// tools/mame-diff/sam/snden-hold.asm checks all of it against MAME's -wavwrite (run.js <profile> --snden-hold).
// the level MAME's update_sound() recomputes while SNDEN is high, for the mux as it stands: mux 0 (neither SEL) the
// DAC, mux 1 (SEL1) the cassette's AC-coupled bias at 32 DAC steps, mux 2 (SEL2) the cartridge's bias, the same 32
// steps, mux 3 (both SELs) 0. (MAME: dac_sound = status == SOUNDMUX_ENABLE ? the DAC : 0; cassette_sound = 0x20 only
// at ENABLE|SEL1; cart_sound = 0x20 only at ENABLE|SEL2; 0 otherwise. In this machine's units 0x20 of 0x3F is 32/63.)
function dacLevelFor(m) {
  const p0 = m.pia0;
  const mux = (p0.b.c2() ? 2 : 0) | (p0.a.c2() ? 1 : 0);
  if (mux === 0) return (m.pia1.a.outValue() >> 2) / 63;
  if (mux === 1 || mux === 2) return 32 / 63;   // the cassette's bias, the cartridge's bias
  return 0;                                     // both SELs: the DAC, the cassette and the cart are all off
}
// the level a version 1 to 5 file's machine held, for its restore (machine.js's version note, "6:"): a build before
// this one recomputed the level on every write while SNDEN was high and held 0 while it was low, so such a file's
// level is what that build's last update left: the recomputed level while SNDEN is high, else 0.
function deriveDacLevel(m) { return m.pia1.b.c2() ? dacLevelFor(m) : 0; }
function updateSound(m) {
  const p1 = m.pia1;
  // the guard is SNDEN ALONE, so while it is high the level is recomputed for EVERY mux (dacLevelFor); while it is low
  // it holds whatever it last was, whatever the mux (MAME: "we will store and hold the last used analog audio output
  // value while the audio is disabled"). So a write that lands while sound is off changes nothing, and the value
  // written then applies at the next enabled recompute.
  if (p1.b.c2()) m.dacLevel = dacLevelFor(m);
  let lvl = m.dacLevel;
  if ((p1.b.ddr & 0x02) && (p1.b.or & 0x02)) lvl += 32 / 63;
  m.setSoundLevel(lvl);
}

// the C2 latch a version 1 to 6 file's build answered from the control byte (js/chips/mc6821.js's c2() before this
// build): bit 5 set is an output, set/reset (bit 4) takes bit 3, strobe idles high, and a bit 5 of 0 read as low. That
// build kept no latch, so this is exactly the level its machine saw, and it is what the restored one now holds.
function deriveC2(side, d) {
  if (!(d.cr & 0x20)) return false;
  if (d.cr & 0x10) return !!(d.cr & 0x08);
  return true;
}
export { wireCocoPias, stubPias, dacLevelFor, deriveDacLevel, deriveC2 };
