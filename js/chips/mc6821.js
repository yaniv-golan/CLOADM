/* MC6821 Peripheral Interface Adapter */
import { state } from '../util.js';

// MAME 0.264 src/devices/machine/6821pia.cpp (identical in MAME master), which this follows:
//   control_a_w :730-777  CA2's latch is loaded like CB2's (below) while it is an output; an INPUT (CRA5=0) tells its
//                         handler 1 (`else if (ca2_was_output) { m_ca2_handler(1); }`) and leaves the latch alone
//   control_b_w :778-807  `bool temp; if (c2_set_mode(m_ctl_b)) temp = c2_set(m_ctl_b); else temp = true;
//                         set_out_cb2(temp);` -- the latch is loaded on EVERY write, whatever bit 5 says, and 1
//                         unconditionally in strobe mode
//   port_b_w    :690-705  a port B data write in strobe mode drives CB2 low, then back high if bit 3
//   port_a_r    :395-419  a port A read in strobe mode drives CA2 low, then back high if bit 3
//   port_b_r    :425-460  a port B read that clears an active CB1 flag, in strobe mode with the CB1 restore bit,
//                         drives CB2 high
//   cb2_output() :1084-1089 / ca2_output() :954-963 return the LATCH; cb2_output_z() :1096-1099 and
//                         ca2_output_z() :965-977 return what the PIN would be (the latch, or high while an input)
//   device_reset :135-172 `m_out_ca2 = 0` (:144), `m_out_cb2 = 0` (:151), then `m_ca2_handler(1)` (:167) and NOT the
//                         CB2 handler
// The machine reads the LATCH (coco.h:198-200 sel1()/sel2()/snden()), so what matters here is the latch: a value the
// written control byte does not determine on its own, because a port-B write or read moves it too.
class Port {
  constructor() {
    this.ddr = 0; this.or = 0; this.cr = 0;
    this.irq1 = false; this.irq2 = false;
    this.c1 = true; // current C1 input level
    this.outC2 = false; // C2's OUTPUT LATCH (MAME's m_out_ca2 / m_out_cb2)
    this.input = () => 0xFF;
    // called with outValue() when the output register is written, and when a DDR write changes the DDR (as MAME's
    // 6821pia.cpp calls a port's output callback: port_a_w, ddr_a_w)
    this.onOutput = null;
  }
  // value on the port pins: outputs driven, inputs from peripheral
  value() { return (this.or & this.ddr) | (this.input() & ~this.ddr & 0xFF); }
  // value seen by the peripheral on output pins (inputs float high)
  outValue() { return (this.or & this.ddr) | (~this.ddr & 0xFF); }
  // C2's latch, as MAME's cb2_output()/ca2_output() return it. (MAME's *_output_z() is the other reading -- the pin,
  // high while an input -- and the CoCo machines do not use it: the sound mux, the cassette motor and SNDEN all read
  // the latch.)
  c2() { return this.outC2; }
  irq() { return (this.irq1 && (this.cr & 0x01) !== 0) || (this.irq2 && (this.cr & 0x28) === 0x08); }
}

const PORT_STATE = ['ddr', 'or', 'cr', 'irq1', 'irq2', 'c1', 'outC2'];

class MC6821 {
  saveState() { const S = state; return { a: S.save(this.a, PORT_STATE), b: S.save(this.b, PORT_STATE) }; }
  // `derive`: called with a side ('a' or 'b') and its saved port state when the file predates the C2 latch (snapshot
  // version 7, js/machines/machine.js's version note): the latch then restores to what that build's c2() would have
  // answered from the control byte, which is the level its machine was left at.
  loadState(s, derive = null) {
    const S = state;
    for (const side of ['a', 'b']) {
      const d = s[side];
      if (derive && !('outC2' in d)) d.outC2 = derive(side, d);
      S.load(this[side], d, PORT_STATE);
    }
  }

  constructor() {
    this.a = new Port();
    this.b = new Port();
    this.onChange = null; // called after any register write
    this.onIrq = null;    // called when irq state may have changed
  }
  reset() {
    for (const s of [this.a, this.b]) { s.ddr = 0; s.or = 0; s.cr = 0; s.irq1 = s.irq2 = false; s.outC2 = false; }
    this.notifyIrq();
    if (this.onChange) this.onChange();
    // port A's pins are all inputs now, pulled high, which its output callback sees (MAME 6821pia.cpp
    // device_reset: out_a(0xff))
    if (this.a.onOutput) this.a.onOutput(this.a.outValue());
    // MAME 0.264 6821pia.cpp device_reset gives the two C2 lines DIFFERENT reset treatment, and this reset keeps
    // the difference that matters:
    //   :144  m_out_ca2 = 0;            -- CA2's latch cleared
    //   :151  m_out_cb2 = 0;            -- CB2's latch cleared
    //   :167  if (!m_ca2_handler.isunset()) m_ca2_handler(1);  -- CA2's handler told 1
    // (and no m_cb2_handler call anywhere in the function). So after reset MAME's CA2 PIN reads as pulled up (an
    // input) and CB2's reads 0. Both latches are cleared above, which is MAME's :144 and :151.
    //
    // The handler call at :167 needs no model here. The CoCo wiring (js/machines/cocopia.js changed()) is the only
    // consumer of the state, and it DERIVES the sound from the latches on every change (p0.a.c2(), p0.b.c2(),
    // p1.b.c2()); it does not act on the handler's argument, which is why MAME's own pia0_ca2_w / pia1_cb2_w
    // ignore theirs and just call update_sound(). With both latches 0 that derivation is MAME's: the mux on mux 0
    // (both selects low) and SNDEN low. And the pin-vs-latch distinction (:167 makes the PIN high while the latches
    // are 0) has no consumer, because coco.h:198-200 reads ca2_output()/cb2_output() -- the LATCH -- and not
    // ca2_output_z(). The first window of sam/cb2-crb.js confirms it: after reset and the firmware's prime, MAME
    // and ours both sit at 0.2422.
    //
    // If a machine ever reads the PIN (a *_output_z() consumer) or acts on a C2 handler's argument, this is the
    // place to add MAME's :167 asymmetry.
  }
  notifyIrq() { if (this.onIrq) this.onIrq(); }
  irqA() { return this.a.irq(); }
  irqB() { return this.b.irq(); }

  read(reg) {
    const s = (reg & 2) ? this.b : this.a;
    if (reg & 1) return (s.cr & 0x3F) | (s.irq1 ? 0x80 : 0) | (s.irq2 ? 0x40 : 0);
    if (s.cr & 0x04) {
      const v = s.value();
      // a read in strobe mode can reset C2 high: port A always (then low again unless bit 3), port B only when it
      // clears an active CB1 flag and the CRB's CB1-restore bit is clear
      if ((reg & 2) && s.irq1 && !(s.cr & 0x10) && !(s.cr & 0x08)) s.outC2 = true;
      else if (!(reg & 2) && (s.cr & 0x20) && !(s.cr & 0x10)) s.outC2 = !!(s.cr & 0x08);
      if (s.irq1 || s.irq2) { s.irq1 = s.irq2 = false; this.notifyIrq(); }
      return v;
    }
    return s.ddr;
  }
  write(reg, v) {
    const s = (reg & 2) ? this.b : this.a;
    let out = false;
    if (reg & 1) {
      s.cr = v & 0x3F;
      // control_b_w (778-807): the CB2 latch is loaded on EVERY write, whatever bit 5 says -- bit 3 in set/reset
      // mode (bit 4), 1 in strobe mode.
      // control_a_w (730-777): the CA2 latch is loaded only WHILE it is an output (bit 5); a write that makes it an
      // input leaves the latch alone and merely tells the handler 1. The two sides really differ here, and one
      // recording tells them apart (sam/cb2-crb.asm's w26 and w32).
      if ((reg & 2) || (s.cr & 0x20)) s.outC2 = (s.cr & 0x10) ? !!(s.cr & 0x08) : true;
      this.notifyIrq();
    }
    else if (s.cr & 0x04) {
      s.or = v; out = true;
      // a port B data write in strobe mode drives CB2 low, then back high if bit 3 (port_b_w). Port A's write has no
      // such branch (port_a_w): CA2 strobes on a READ instead.
      if ((reg & 2) && !(s.cr & 0x10)) s.outC2 = !!(s.cr & 0x08);
    }
    else { out = s.ddr !== v; s.ddr = v; }
    if (this.onChange) this.onChange();
    if (out && s.onOutput) s.onOutput(s.outValue());
  }
  // set C1 input line level for a side ('a' or 'b')
  setC1(side, level) {
    const s = this[side];
    if (s.c1 === level) return;
    s.c1 = level;
    const rising = !!(s.cr & 0x02);
    if (level === rising) { s.irq1 = true; this.notifyIrq(); }
  }
}

export { MC6821 };
