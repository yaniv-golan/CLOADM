// Emit an original 6809 BASIC-socket diagnostic for either J3 setting, in parts that each run from reset.
//
// MAME 0.264's 6809 runs on a whole-Hz clock (894886 Hz = XTAL / 32 rounded down), 0.38 ppm slower than the GIME's
// video timing, so an HS edge reaches its CPU one cycle earlier every 2,603,183 cycles (coco3/gen-vsc.js:59-63,
// docs/verification.md). Our mameCompat CoCo 3 does not model that slip. So each part HALTs well inside ONE
// window between two slips, and a lockstep comparison of a part can be exact: part A carries the firmware that
// costs milliseconds (the 128K fill), and the later parts skip it with a smaller fill and go straight to their own
// registers and memory.
//
// The parts are cumulative in what they set up, not in what they check: each one resets the VDP registers it uses and
// fills only the memory it writes or reads.
const MODES = [
  ['Text 1',0,0x50], ['Text 2',4,0x50], ['Multicolour',0,0x48], ['G1',0,0x40],
  ['G2',2,0x40], ['G3',4,0x40], ['G4',6,0x40], ['G5',8,0x40],
  ['G6',10,0x40], ['G7',14,0x40], ['YJK',14,0x40,8], ['YJK+YAE',14,0x40,24]
];
const PHASE = 0x600;
// Each part: what it is called in the report. A carries the 128K fill and the sound chips, B and C the display
// modes, D the sprites and the command engine, E the motherboard's own picture.
const NAMES = { A: 'setup, palette and sound', B: 'modes 1-6', C: 'modes 7-12', D: 'sprites, commands and interrupts', E: 'motherboard pictures' };
const PARTS = ['A', 'B', 'C', 'D', 'E'];

// A part's firmware. A part is chosen by name, so one generator makes all five.
function source(part = 'A', options = {}) {
  const { mpi = false, coco3 = false } = options;
  const base = mpi ? 0xff50 : 0xff70, code = [];
  const emit = (...lines) => code.push(...lines);
  const op = (s) => emit('        '+s);
  const reg = (r,v) => { op('LDD #'+((v<<8)|(128+r))); op('JSR REG'); };
  const pair = (label,r,v) => { op('LDD #'+((r<<8)|v)); op('JSR '+label); };
  const store = (addr,value) => { op('LDA #'+value); op('STA '+addr); };
  const status = (n,addr) => { reg(15,n); op('LDA CTRL'); op('STA '+addr); };
  const address = (n,write) => {
    reg(14,n>>14); store('CTRL',n&255); store('CTRL',((n>>8)&63)|(write?64:0));
  };
  const bytes = (addr,values) => { address(addr,true); for(const v of values) store('VRAM',v); };
  for (const [name,off] of Object.entries({FM:6,FMD:7,VRAM:8,CTRL:9,PAL:10,IND:11,PSG:12,PSGD:13,VIDEO:14}))
    emit(name+' EQU '+(base+off));
  emit(`        ; part ${part}: ${NAMES[part]}`, '        ORG $A000','RESET   ORCC #$50','        LDS #$3F00','        LDX #$0600',
    'ZERO    CLR ,X+','        CMPX #$0680','        BNE ZERO');
  if (mpi) { store('$FF90',4); store('$FF7F',0x33); } // INIT0.SCS on CoCo 3

  if (part === 'A') {
    // The motherboard's sound path, before the card's chips: SNDEN on, the DAC written, and the mux switched
    // between 0 (the DAC) and 2 (the cartridge's 32-step bias). This is the machine's own level, and it is what the
    // audio comparison scores (ssfm/compare.js audio: our machine's output, not the card's chip taps). Without it
    // the firmware writes no PIA1 register at all and the machine's level never moves, so a bug in the sound path
    // could not change a single sample of the comparison.
    // The idiom is tools/mame-diff/sam/snden-hold.asm's, where MAME 0.264 verified it: PA2-PA7 the DAC (DDRA $FC),
    // PB1 an output (DDRB $02), then CRB $3C (CB2 an output, set/reset, bit 3 set) for SNDEN high. SEL2 comes from
    // PIA0 CB2 ($FF03), so $3C there selects mux 2 and $34 mux 0. Each block holds long enough for MAME's 20 ms
    // sound update to settle before the next change.
    op('LDA #$FC'); op('STA $FF20');            // PIA1 DDRA: PA2..PA7 the DAC (the CRs still select the DDR)
    op('LDA #$02'); op('STA $FF22');            // PIA1 DDRB: PB1 an output (the 1-bit sound line, kept low)
    op('LDA #$34'); op('STA $FF21');            // PIA1 CRA: data register selected
    op('LDA #$34'); op('STA $FF23');            // PIA1 CRB: CB2 output, set/reset, bit 3 clear -> SNDEN low for now
    op('LDA #$34'); op('STA $FF03');            // PIA0 CRB: CB2 $34 -> SEL2 low -> mux 0
    op('CLR $FF22');                            // PIA1 ORB: PB1 low
    // 0.5 s at mux 0 with SNDEN on and the DAC at 63: MAME's level is DAC 63 - PB1 = +0.2422.
    op('LDA #$3C'); op('STA $FF23');            // SNDEN high
    op('LDA #$FC'); op('STA $FF20');            // the DAC at 63
    op('LBSR PAUSE');
    // 0.5 s at mux 2 with SNDEN on: the cartridge's bias replaces the DAC, so MAME's level is DAC 32 - PB1 = 0.0000.
    // A model that holds instead of recomputing (or that ignores the mux) differs here by a whole DAC step.
    op('LDA #$3C'); op('STA $FF03');            // PIA0 CRB: SEL2 high -> mux 2
    op('LBSR PAUSE');
    // and back to mux 0 at the DAC's other end, so the level returns to a value the first block did not have.
    op('LDA #$34'); op('STA $FF03');            // mux 0 again
    op('LDA #$00'); op('STA $FF20');            // the DAC at 0: MAME's level is DAC 0 - PB1 = -0.2500
    op('LBSR PAUSE');
    // The most memory and the most time: the 128 KiB fill through the incrementing CPU port, the palette, the sound
    // chips and their instruments.
    reg(0,6); reg(1,64); reg(9,2); address(0,true);
    op('LDA #2'); op('CLRB');
    emit('BANK    LDX #0','PATTERN STB VRAM','        INCB','        LEAX -1,X','        BNE PATTERN','        DECA','        BNE BANK');
    for (const [i,n,v] of [[0,0xffff,0xa5],[1,0x10000,0x5a],[2,0x1ffff,0x39]]) {
      bytes(n,[v]); address(n,false); op('LDA VRAM'); op('STA '+(0x610+i));
    }
    reg(0,14); bytes(0x202,[0x36,0xc9]); reg(0,6);
    for (const [i,n] of [0x101,0x10101].entries()) { address(n,false); op('LDA VRAM'); op('STA '+(0x613+i)); }
    // Both halves of the palette port, a fixed indirect index (bit 7) then sequential writes.
    reg(16,6); store('PAL',0x70); store('PAL',2);
    reg(17,0x87); store('IND',0x26); store('IND',0xf6);
    reg(17,2); for (const v of [0,0x7f,0,0x38,0,0xf6]) store('IND',v);
    op('LDA FM'); op('STA $0615'); op('LDA FMD'); op('STA $0616');
    pair('SSG',0,16); pair('SSG',1,0); op('LDA PSGD'); op('STA $0617');
    pair('SSG',6,7); pair('SSG',7,0x32); pair('SSG',8,16); pair('SSG',9,12);
    pair('SSG',11,32); pair('SSG',12,0);
    for (const [r,v] of [0xf1,0xe1,0x10,7,0xf3,0xe2,0x74,0x72].entries()) pair('OPLL',r,v);
    // Each patch gets an audible key-off/key-on interval; the user patch sets AM and PM.
    for(let n=0;n<16;n++) {
      pair('OPLL',0x20,5); pair('OPLL',0x30,n<<4); pair('OPLL',0x10,0xaa);
      pair('OPLL',0x20,0x17); pair('SSG',13,n); op('JSR NOTE');
    }
    for (let ch=6;ch<9;ch++) { pair('OPLL',0x10+ch,0xa0); pair('OPLL',0x20+ch,7); pair('OPLL',0x30+ch,0x22); }
    pair('OPLL',14,0x3f); op('JSR NOTE'); pair('OPLL',14,0);
  } else {
    // PIA1's directions and controls at reset, as real software sets them (580): PA2-PA7 the DAC, PB1 the 1-bit line,
    // the control registers on the data register, SNDEN low and mux 0. B, C and D use no DAC value, but a comparison
    // firmware must not depend on the power-on DDR either.
    op('LDA #$FC'); op('STA $FF20');
    op('LDA #$02'); op('STA $FF22');
    op('LDA #$34'); op('STA $FF21');
    op('LDA #$34'); op('STA $FF23');
    op('LDA #$34'); op('STA $FF03');
    op('CLR $FF22');
    // Only the memory these parts write or read: R#14's first 16 KiB bank, which holds the demo bytes SEED writes,
    // the sprite bytes and the command parameters and results. MAME's VRAM starts zeroed and every other bank is left
    // at zero on both sides, so a part that does not fill one still compares like for like.
    reg(0,6); reg(1,64); reg(9,2); address(0,true);
    op('LDA #1'); op('CLRB');
    emit('FILL    LDX #0','PATFILL STB VRAM','        INCB','        LEAX -1,X','        BNE PATFILL','        DECA','        BNE FILL');
    reg(0,6);
  }

  // ---- modes 1-12: one displayed field each, the VDP's own plane ----
  const [firstMode, lastMode] = part === 'B' ? [1, 6] : part === 'C' ? [7, 12] : [0, -1];
  // NOTE-MUTANT: when options.note is set, part B plays one note of the card's sound before its modes, so the audio
  // comparison can see the card at all (the stock part B never programs the chips). Used by mutants2.cjs.
  if (options.note) {
    for (const [r, v] of [0xf1, 0xe1, 0x10, 7, 0xf3, 0xe2, 0x74, 0x72].entries()) pair('OPLL', r, v);
    pair('OPLL', 0x20, 5); pair('OPLL', 0x30, 0x10); pair('OPLL', 0x10, 0xaa);
    pair('OPLL', 0x20, 0x17); pair('SSG', 13, 3); op('JSR NOTE');
    for (let ch = 6; ch < 9; ch++) { pair('OPLL', 0x10 + ch, 0xa0); pair('OPLL', 0x20 + ch, 7); pair('OPLL', 0x30 + ch, 0x22); }
    pair('OPLL', 14, 0x3f); op('JSR NOTE'); pair('OPLL', 14, 0);
  }
  if (firstMode) {
    store('VIDEO',0); reg(8,2);
    MODES.forEach(([,r0,r1,r25=0],i) => {
      const n = i + 1;
      if (n < firstMode || n > lastMode) return;
      reg(0,r0); reg(1,r1); reg(25,r25); reg(9,2|(i%2?128:0)|(i===8?8:0));
      reg(23,i*3); reg(26,i); reg(27,i&7);
      store('$0600',n); op('JSR HOLD');
    });
  }

  // ---- sprites, collision, the command engine, the logical functions, the interrupt pair ----
  if (part === 'D') {
    store('$0600',13); reg(25,0); reg(23,0); reg(26,0); reg(27,0); reg(9,2);
    // Same eight solid pattern rows, coincident sprites. Read S0 AFTER one
    // field cleared old flags and a fresh field raised collision and overflow.
    reg(6,3); reg(8,0);
    for (const [i,n] of [5,9].entries()) {
      reg(0,i?6:0); reg(1,64); reg(5,0x3c);
      bytes(0x1800,Array(8).fill(255));
      if(i) bytes(0x1c00,Array(9*16).fill(6));
      const attrs=[]; for(let k=0;k<n;k++) attrs.push(40,40,0,6);
      attrs.push(i?216:208); bytes(0x1e00,attrs);
      op('JSR HOLD'); status(0,'$0620'); op('JSR HOLD'); status(0,0x621+i);
    }
    // Command parameters SX,SY,DX,DY,NX,NY,CLR,ARG via P#3. S#2
    // carries MAME's random horizontal-retrace bit, so the strict trace exposes it as well.
    reg(8,2); reg(0,6); reg(15,2);
    for(let n=4;n<=15;n++) {
      op('JSR SEED'); op('JSR PARAM'); reg(46,n<<4);
      if(n===10) { reg(15,7); for(let k=0;k<8;k++) { op('JSR GAP'); op('LDA CTRL'); op('STA '+(0x650+k)); } reg(15,2); }
      if(n===11||n===15) for(let k=0;k<8;k++) { op('JSR GAP'); reg(44,0x31+k); }
      op('JSR WAITCE'); op('STA '+(0x630+n));
      address(2,false); op('LDA VRAM'); op('STA '+(0x670+n));
    }
    for (const logic of [0,1,2,3,4,8,9,10,11,12]) {
      op('JSR SEED'); op('JSR PARAM'); reg(46,0x50|logic);
      address(2,false); op('LDA VRAM'); op('STA '+(0x660+logic));
    }
    // Execute every documented logical function (and its transparent variant)
    // for each other command that combines pixels. Record the first destination
    // byte, including a second pass with a zero source to distinguish transparency.
    op('LDU #$0700'); op('LDY #OPCODES');
    emit('LOGNEXT LDA ,Y+'); op('CMPA #$FF'); op('LBEQ LOGDONE'); op('STA $0640');
    for (const zero of [false,true]) {
      op('JSR SEED'); op('JSR PARAM');
      if (zero) { bytes(0,[0,0]); reg(44,0); }
      op('LDA $0640'); op('LDB #$AE'); op('JSR REG'); op('ANDA #$F0'); op('CMPA #$B0');
      const after=zero?'READYZ':'READYC'; op('LBNE '+after);
      for(let k=0;k<8;k++) { op('JSR GAP'); reg(44,zero?0:5); }
      emit(after+'   JSR STATUS2'); op('JSR WAITCE'); address(2,false); op('LDA VRAM'); op('STA ,U+');
    }
    op('LBRA LOGNEXT'); emit('LOGDONE NOP');
    // An active command stopped before completion. Then a line and a vertical
    // NMI. Read BOTH interrupt sources in the handler; the trace dates each edge.
    reg(15,2); op('JSR PARAM'); reg(41,1); reg(43,1); reg(46,0x80); reg(46,0); op('JSR WAITCE');
    status(0,'$0624'); status(1,'$0625'); reg(19,80); reg(0,22); reg(1,96);
    op('JSR HOLD'); reg(0,6); reg(1,64);
  }

  // ---- the motherboard's picture, both screens shown ----
  if (part === 'E') {
    // A deterministic motherboard CG1 picture, SAM V=1, F=0. Its 1536 bytes end just before the results.
    op('LDX #0'); emit('HOSTPIX TFR X,D'); op('EORB #$A5'); op('STB ,X+'); op('CMPX #$0600'); op('BNE HOSTPIX');
    // PIA1 DDRA first, as real software sets it (580): PA2-PA7 are the DAC, and MAME reads the OR latch, so the
    // data write below only means a DAC value once the pins are outputs.
    op('LDA #$FC'); op('STA $FF20');
    store('$FF23',0); store('$FF22',0xf8); store('$FF23',0x34); store('$FF22',0x80);
    op('STA $FFC1'); op('STA $FFC2'); op('STA $FFC4'); store('VIDEO',1); store('$0600',14); op('JSR HOLD');
    // Headless MAME publishes the completed VDG bitmap on the next mode write.
    store('$FF03',0); store('$FF02',255); store('$FF03',0x34); store('$FF02',0); op('LDA $FF02'); emit('ENDVDG  LDA $FF03'); op('BPL ENDVDG');
    store('$FF22',0xf0); store('$0600',16); op('JSR HOLD');
    store('VIDEO',0); store('$0600',15); op('JSR HOLD');
  }

  store('$0600',0xff);
  emit('HALT    BRA HALT','REG     STA CTRL','        STB CTRL','        RTS',
    'OPLL    STA FM','        STB FMD','        RTS','SSG     STA PSG','        STB PSGD','        RTS',
    'PARAM   LDD #$2091','        JSR REG','        LDX #ARGS','        LDB #14',
    'APPLY   LDA ,X+','        STA IND','        DECB','        BNE APPLY','        RTS',
    'ARGS    FCB 0,0,0,0,4,0,0,0,4,0,2,0,5,0',
    'OPCODES FCB '+[7,8,9,11].flatMap(cmd=>[0,1,2,3,4,8,9,10,11,12].map(fn=>cmd*16+fn)).concat(255).join(','),
    'STATUS2 LDD #$028F','        JSR REG','        RTS',
    'SEED    LDD #$008E','        JSR REG','        CLRA','        LDB #64','        JSR REG',
    '        LDA #$36','        STA VRAM','        LDA #$94','        STA VRAM','        LDA #$A7','        STA VRAM','        RTS',
    'WAITCE  LDA CTRL','        BITA #1','        BNE WAITCE','        RTS',
    'NOTE    LDX #2500','        BRA DELAY','GAP     LDX #80','        BRA DELAY','HOLD    LDX #23000',
    // PAUSE: long enough that MAME's sound manager (one update every 20 ms) records each level for a settled span,
    // and short enough that the three of them plus part A's fill stay inside one clock-slip window.
    'PAUSE   LDX #9000',
    'DELAY   LEAX -1,X','        BNE DELAY','        RTS',
    'NMI     LDD #$008F','        JSR REG','        LDA CTRL','        BPL NOTVB','        INC $0628',
    'NOTVB   LDD #$018F','        JSR REG','        LDA CTRL','        BITA #1','        BEQ NOTLN','        INC $0629',
    'NOTLN   RTI','        ORG $BFF2','        FDB UNUSED,UNUSED,UNUSED,UNUSED,UNUSED,NMI,RESET',
    'UNUSED  RTI');
  // The CoCo 3 uses all 32 KiB of its ROM, including the vectors at its top.
  if (coco3) emit('        ORG $FFF2','        FDB UNUSED,UNUSED,UNUSED,UNUSED,UNUSED,NMI,RESET');
  emit('        END RESET');
  return code.join('\n')+'\n';
}
if (require.main === module) {
  const part = (process.argv[2] || 'A').toUpperCase();
  if (!PARTS.includes(part)) throw new Error(`usage: gen-diag.js [${PARTS.join('|')}] [--multi] [--coco3]`);
  process.stdout.write(source(part, { mpi: process.argv.includes('--multi'), coco3: process.argv.includes('--coco3') }));
}
module.exports = { source, MODES, PHASE, PARTS, NAMES };
