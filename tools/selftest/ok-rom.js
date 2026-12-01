// A ROM image for the ROM self-test's own tests (tests/selftest.test.js and the browser check's url group), our own
// code and never a real dump (AGENTS.md section 1). It stands in for the CoCo's Color BASIC (the 8K "bas" socket at
// $A000) and is BASIC in nothing but its first word: it clears the 32x16 text screen at $0400 (the SAM's display
// offset set to it, as BASIC does), shows "OK" on the top line and then reads the keyboard forever (all columns driven
// low, the rows read), so typed keys are taken but answered by nothing. The self-test must therefore find the OK
// prompt and fail every check after it: a known count of passes, which a self-test that passed what it should fail,
// or a page that showed the wrong count, would not reproduce.
const SOURCE = `
        ORG     $A000
START   ORCC    #$50            ; no interrupts
        LDS     #$7F00
        CLR     $FF01           ; PIA0 A: the data direction register...
        CLR     $FF00           ; ...all inputs (the keyboard rows)
        LDA     #$04
        STA     $FF01           ; ...then the data register
        CLR     $FF03           ; PIA0 B: the data direction register...
        LDA     #$FF
        STA     $FF02           ; ...all outputs (the keyboard columns)
        LDA     #$04
        STA     $FF03           ; ...then the data register
        STA     $FFC9           ; SAM F1: the display at $0400
        LDX     #$0400
        LDA     #$60            ; a space
CLS     STA     ,X+
        CMPX    #$0600
        BNE     CLS
        LDD     #$4F4B          ; "OK" in the VDG's codes
        STD     $0400
        CLR     $FF02           ; every column low
SCAN    LDA     $FF00           ; read the rows, forever
        BRA     SCAN
        ORG     $BFFE
        FDB     START
`;
// the 8K image: the code at $A000, the reset vector at its end ($BFFE, which the SAM maps to $FFFE), $39 (RTS) elsewhere
function okRom(Emu) {
  const res = Emu.assemble(SOURCE, '6809');
  if (!res.ok) throw new Error(`ok-rom: ${JSON.stringify(res.errors)}`);
  const rom = new Uint8Array(0x2000).fill(0x39);
  for (const s of res.segments) rom.set(s.data, s.addr - 0xA000);
  return rom;
}
module.exports = { okRom, SOURCE };
