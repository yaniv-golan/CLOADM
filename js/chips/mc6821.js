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
//   ca1_w       :900-923  a CA1 edge, with CA2 an output in strobe mode, the CA1-restore bit clear and the latch at
//                         0, sets the latch to 1 (`if (c2_output(m_ctl_a) && c2_strobe_mode(m_ctl_a) &&
//                         strobe_c1_reset(m_ctl_a) && !m_out_ca2) set_out_ca2(true);`, :916-917). cb1_w :1025-1049 has
//                         NO such branch -- it says so (:1040-1043) and CB2's restore happens in port_b_r instead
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
  // C2's latch, as MAME's cb2_output()/ca2_output() return it, and the PIN, as *_output_z() do.
  c2() { return this.outC2; }
  // The level on C2's PIN: the latch while it is an output, pulled up (1) while it is an input (MAME's ca2_output_z:
  // `m_out_ca2 | c2_input(m_ctl_a)`; cb2_output_z is `!c2_output`, the same test). The CoCo machines read the LATCH
  // for the sound mux and SNDEN (coco.h:198-200), but the cassette motor follows the PIN: coco.cpp pia1_ca2_w is
  // called from set_out_ca2 (a latch change) AND, on device_reset (:167), with 1, and the motor's handler only sees
  // the pin's level. A CA2 with CRA5 clear is an input and reads high, so the motor is ON after reset and after a
  // control write takes CA2 from output to input -- where the latch stays wherever it last was (control_a_w :761-766
  // then tells the handler 1, `else if (ca2_was_output) m_ca2_handler(1);`, so the handler re-reads the pin as high).
  pin() { return this.outC2 || !(this.cr & 0x20); }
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
    // MAME 0.264 6821pia.cpp device_reset gives the two C2 lines DIFFERENT reset treatment:
    //   :144  m_out_ca2 = 0;            -- CA2's latch cleared
    //   :151  m_out_cb2 = 0;            -- CB2's latch cleared
    //   :167  if (!m_ca2_handler.isunset()) m_ca2_handler(1);  -- CA2's handler told 1
    // (and no m_cb2_handler call anywhere in the function). Both latches are cleared above, which is :144 and :151.
    //
    // :167 is MODELLED, through the pin every consumer that is not the sound mux reads: with the control bytes at 0
    // both CA2s are inputs and their pins read high (ca2_output_z), so the CoCo board's motor -- whose handler
    // coco.cpp pia1_ca2_w calls with the pin's level -- is ON after reset, and OFF once a control write makes CA2 an
    // output driving it low. See Port.pin() and cocopia.js changed(). The remaining handler asymmetry does not need a
    // model: pia0_ca2_w, pia0_cb2_w and pia1_cb2_w (the sound) ignore their argument and just call update_sound(),
    // which cocopia.js derives from the LATCHES on every change (p0.a.c2(), p0.b.c2(), p1.b.c2()); and nothing reads
    // cb2_output_z()'s pin. The first window of sam/cb2-crb.js confirms the sound side: after reset and the
    // firmware's prime, MAME and ours both sit at 0.2422.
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
      const was = s.outC2;
      if ((reg & 2) && s.irq1 && !(s.cr & 0x10) && !(s.cr & 0x08)) s.outC2 = true;
      else if (!(reg & 2) && (s.cr & 0x20) && !(s.cr & 0x10)) s.outC2 = !!(s.cr & 0x08);
      // MAME's port_a_r/port_b_r move the latch through set_out_ca2/set_out_cb2, and each calls its handler
      // (coco.cpp pia0_ca2_w/pia0_cb2_w/pia1_cb2_w -> update_sound). So a read that moves the latch must tell the
      // machine: without this the sound, mux, SNDEN and the motor stay stale until the next write.
      if (s.outC2 !== was && this.onChange) this.onChange();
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
      // input leaves the latch alone and tells the handler 1 only when it was an output before it
      // (`else if (ca2_was_output) m_ca2_handler(1);`, :761-766). The two sides really differ here, and one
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
    if (level === rising) {
      s.irq1 = true; this.notifyIrq();
      // ca1_w :915-917: CA2 an output in strobe mode, the CA1-restore bit clear (CRA3, `strobe_c1_reset`) and the
      // latch at 0 -> the edge sets it to 1. CB1 has no such branch (cb1_w :1040-1043), so this is the A side only.
      // PIA0 CA1 is HSYNC, so this runs once a line and, without it, SEL1 stays low where MAME restores it.
      if (side === 'a' && (s.cr & 0x20) && !(s.cr & 0x10) && !(s.cr & 0x08) && !s.outC2) {
        s.outC2 = true;
        if (this.onChange) this.onChange();
      }
    }
  }
}

export { MC6821 };
