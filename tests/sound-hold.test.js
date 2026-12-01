// The 6-bit DAC's sound level while SNDEN (PIA1 CB2) is off, and PIA C2's latch, as MAME 0.264 has them.
//
// The oracle is MAME 0.264's own source and its -wavwrite recording of the same firmware
// (tools/mame-diff/sam/snden-hold.asm, run.js <profile> --snden-hold): coco.cpp update_sound() recomputes
// m_analog_audio_level while `(status & SOUNDMUX_ENABLE) != 0`, i.e. while SNDEN is high, for EVERY mux, and holds it
// while SNDEN is low; dac.cpp's mapping plus coco12.cpp's routes give one DAC step = 1/63 of the machine's scale; and
// 6821pia.cpp keeps C2's OUTPUT latch across control writes that make it an input, with port_b_w's strobe branch
// driving it high.
//
// Every expected value below is a level MAME's recording showed (snden-hold.js PRED), expressed in this machine's
// units (DAC 63 = 1.0, the 1-bit sound adds 32/63) and with the 1-bit sound off unless the case says otherwise.
const Emu = require('./load')();
const { assemble } = require('../js/asm/assembler.js');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };

// a Dragon 64 whose ROM is `program` (our firmware, in place of BASIC)
function machine(program) {
  const m = Emu.createMachine('dragon64'), img = new Uint8Array(0x4000).fill(0x12);
  for (const sg of assemble(program, '6809').segments) img.set(sg.data, sg.addr - 0x8000);
  const slots = {};
  for (const sl of m.profile.roms) slots[sl.id] = img.slice(sl.at - 0x8000, sl.at - 0x8000 + sl.size);
  m.setRoms(slots); m.reset(true);
  return m;
}
const run = (m, frames = 30) => { for (let f = 0; f < frames; f++) m.runFrame(); return m.soundLevel; };
// every level the machine reported, in order (audioEvents is the frame's list, cleared each frame, so collect across
// frames): a machine that recomputes while sound is off emits a level there, a holding machine emits nothing
const runEvents = (m, frames = 30) => {
  const out = [];
  for (let f = 0; f < frames; f++) {
    m.runFrame();
    for (let i = 1; i < m.audioEvents.length; i += 2) out.push(m.audioEvents[i]);
  }
  return out;
};
const ON = '        LDA #$3C\n        STA $FF23\n';    // CB2 an output, high: sound enabled
const OFF = '        LDA #$34\n        STA $FF23\n';    // CB2 an output, low: sound disabled (a real edge)
const DAC = (n) => `        LDA #$${(n << 2).toString(16).padStart(2, '0').toUpperCase()}\n        STA $FF20\n`;
// setup: the mux on the DAC, PA2-PA7 outputs, PB1 an output but low, CB2 an output low
const setup = `
        ORCC #$50
        LDS  #$0E00
        LDA  #$34
        STA  $FF01
        STA  $FF03
        LDA  #$FC
        STA  $FF20
        LDA  #$02
        STA  $FF22
        LDA  #$34
        STA  $FF21
        STA  $FF23
        CLR  $FF20
`;
const prog = (body) => `        ORG $8000\n${setup}${body}\nL       BRA L\n        ORG $BFFE\n        FDB $8000\n`;
const near = (a, b) => Math.abs(a - b) < 1e-9;

// Each case: [name, body, the phase to read at, expected level there]. The body writes a PHASE byte at each step and
// the level is read while PHASE still holds that step, so a write made while sound is OFF is observed BEFORE
// anything turns sound back on. That is what tells a hold from a recompute: a machine that recomputed from 0 on every
// write shows 0 at the step after an off-window write, while a holding machine still shows the old level. (A case
// that only ends with sound off cannot tell the two apart: the recomputing machine never recomputed at all.)
// Expected levels are MAME's, from snden-hold.js's PRED, in this machine's units.
const L63 = 63 / 63, L16 = 16 / 63, ONE = 32 / 63;   // this machine's DAC 63, DAC 16, and the 1-bit's weight
const step = (n) => `        LDA #$${n.toString(16).toUpperCase().padStart(2, '0')}\n        STA $0600\n`;
const cases = [
  // the hold: a DAC write that lands while SNDEN is off leaves the level alone, read at the very next step
  ['on at 63, off, write DAC 16 while off: 63 is held', ON + DAC(63) + OFF + step(1) + DAC(16) + step(2), 2, L63],
  ['on at 63, off, write DAC 0 while off: 63 is held', ON + DAC(63) + OFF + step(1) + DAC(0) + step(2), 2, L63],
  ['on at 32, then off: 32 is held, not silence', ON + DAC(32) + OFF + step(1), 1, 32 / 63],
  ['on at 0, then off: 0 is held', ON + DAC(0) + OFF + step(1), 1, 0],
  // ...and the value written while off was never lost: the next enabled write of it is the level
  ['a write made while off applies when sound comes back on', ON + DAC(63) + OFF + DAC(16) + ON, undefined, L16],
  // the 1-bit sound cannot be disabled, and is added whatever the held DAC level is
  ['off, PB1 high adds the 1-bit to the held level', ON + DAC(16) + OFF + `        LDA #$02\n        STA $FF22\n` + step(1), 1, L16 + ONE],
  ['off, PB1 low again: back to the held level', ON + DAC(16) + OFF + `        LDA #$02\n        STA $FF22\n        CLR $FF22\n` + step(1), 1, L16],
  // a non-DAC mux is a RECOMPUTE, not a hold
  ['the cassette input on the mux recomputes to its bias', ON + `        LDA #$3C\n        STA $FF01\n` + step(1), 1, 32 / 63],
  ['...and with SNDEN off it holds that bias', ON + `        LDA #$3C\n        STA $FF01\n` + step(1) + OFF + step(2), 2, 32 / 63],
  // the guard is SNDEN ALONE, so while sound is ON every mux recomputes, not only the DAC's: the cart mux (SEL2) to
  // its bias, both SELs to 0 -- each entered from a DAC 63 level, so a model that HELD outside the DAC mux shows 63
  ['the cart mux (SEL2) recomputes to its 32-step bias while sound is on', ON + DAC(63) + `        LDA #$3C\n        STA $FF03\n` + step(1), 1, 32 / 63],
  ['both SELs (mux 3) recompute to 0 while sound is on', ON + DAC(63) + `        LDA #$3C\n        STA $FF01\n        STA $FF03\n` + step(1), 1, 0],
  ['...and mux 3 with sound off holds the 0 it last had', ON + DAC(63) + `        LDA #$3C\n        STA $FF01\n        STA $FF03\n` + step(1) + OFF + step(2), 2, 0],
];
// run until PHASE holds `phase` (or to the end when undefined), then report the level
function levelAt(m, phase, frames = 40) {
  for (let f = 0; f < frames; f++) {
    m.runFrame();
    if (phase !== undefined && m.ram[0x0600] === phase) return m.soundLevel;
  }
  return m.soundLevel;
}
for (const [name, body, phase, want] of cases) {
  const lvl = levelAt(machine(prog(body)), phase);
  check(name, near(lvl, want), `got ${lvl.toFixed(4)}, want ${want.toFixed(4)}`);
}

// C2's latch is state: a snapshot taken while sound is off keeps both the latch and the held level
const body = ON + DAC(32) + OFF;
const src = machine(prog(body));
run(src, 5);
const restored = machine(prog(body));
restored.loadState(Emu.state.fromJSON(Emu.state.toJSON(src.saveState())));
check(`a snapshot keeps the held level (${src.soundLevel.toFixed(4)} = ${restored.soundLevel.toFixed(4)})`,
  near(src.soundLevel, restored.soundLevel) && near(src.soundLevel, 32 / 63));
run(src, 10); run(restored, 10);
check('and the machine goes on from it', near(src.soundLevel, restored.soundLevel) && near(src.soundLevel, 32 / 63));

console.log(fail ? `${fail} sound-hold check(s) failed` : 'all sound-hold checks passed');
if (fail) process.exitCode = 1;
