// Key-echo firmware, our own, for checking host typing on the screen without a BASIC ROM (AGENTS.md section 1):
// it scans the keyboard matrix as the machines' BASIC does and writes the character each newly pressed key
// stands for to the text screen, so what a person typed can be read back from video RAM. The no-ROM stub cannot
// serve here: its POLCAT reads key codes from the host directly and never sees the matrix.
//
// The decoding is the machines' keyboard legends, written here independently of js/machines/keyboards.js'
// charToKeys (the code under test):
//  * unshifted, a key types its legend: the digits, : ; , - . / @, the letters, SPACE, and UP as ^;
//  * SHIFT on the digit and punctuation keys gives the upper legend of the bit-paired keycaps - 1! 2" 3# 4$ 5%
//    6& 7' 8( 9) :* ;+ ,< -= .> /? (MAME 0.264 PORT_CHAR pairs in src/mame/trs/dragon.cpp dragon_keyboard,
//    coco3.cpp coco3_keyboard and mc10.cpp mc10/alice; the same legends are printed on the keycaps);
//  * SHIFT with DOWN, RIGHT and CLEAR gives [ ] and \ (Color BASIC's keyboard table: KEYIN's shifted
//    control-key codes $5B, $5D, $5C, "Color BASIC Unravelled II"), as on the Dragon, whose BASIC shares it;
//  * anything else SHIFTed - a letter, 0, @, UP - is written in inverse video, the way the CoCo shows a SHIFTed
//    letter (lower case), so a stray SHIFT is visible on the screen;
//  * ENTER starts the next line; other keys (BREAK, LEFT, CTRL ...) write nothing.
// The key positions come from js/machines/keyboards.js' matrices, which tests/input.test.js and the MAME
// comparisons (tools/mame-diff) check against MAME's ports.
const UPPER = { 1: '!', 2: '"', 3: '#', 4: '$', 5: '%', 6: '&', 7: "'", 8: '(', 9: ')', ':': '*', ';': '+', ',': '<', '-': '=', '.': '>', '/': '?' };
const SHIFT_CTRL = { DOWN: '[', RIGHT: ']', CLEAR: '\\' };
const ENTER = 0xFF;
// the VDG's code for an ASCII character in normal video (the 6847's character set: @.._ are $40-$5F, space..?
// are $60-$7F in normal video, and the low six bits alone are inverse video)
const vdg = (ch) => { const c = ch.charCodeAt(0); return c >= 0x40 ? c : c + 0x40; };
const inverse = (code) => code & 0x3F;

// the two 56-byte tables, row * 8 + column -> VDG code (0: nothing), unshifted and SHIFTed
function tables(pos) {
  const plain = new Array(56).fill(0), shifted = new Array(56).fill(0);
  for (const [name, [r, c]] of Object.entries(pos)) {
    const i = r * 8 + c;
    if (name === 'ENTER') { plain[i] = shifted[i] = ENTER; continue; }
    const legend = name === 'SPACE' ? ' ' : name === 'UP' ? '^' : name.length === 1 ? name : null;
    if (legend) plain[i] = vdg(legend);
    if (name === 'SPACE') shifted[i] = vdg(' ');
    else if (UPPER[name]) shifted[i] = vdg(UPPER[name]);
    else if (SHIFT_CTRL[name]) shifted[i] = vdg(SHIFT_CTRL[name]);
    else if (legend) shifted[i] = inverse(vdg(legend));
  }
  return { plain, shifted };
}
const hex = (b) => `$${b.toString(16).padStart(2, '0').toUpperCase()}`;
const fcb = (bytes) => {
  let out = '';
  for (let i = 0; i < bytes.length; i += 8) out += `        FCB     ${bytes.slice(i, i + 8).map(hex).join(',')}\n`;
  return out;
};

// The 6809 scan loop, either way. PLAIN logs every key that is down now and was not on the pass before.
// STRICT is OUR OWN MODEL of a stricter keyboard routine, not any ROM's code: it reads every column first and
// ignores a newly pressed key while any other key (SHIFT aside) is down with it, remembering it as seen, so it is
// never new again until it is let go. That is the behaviour the Dragon 32's BASIC showed in a user's report
// (CLOAD typed fast: D went down 1 frame before A came up, sat on the matrix for 5 frames with its column read 10
// times, and was never taken). It stands in for that ROM, which the tests cannot use (AGENTS.md section 1), to
// show the host side presses a rolled key alone (js/machines/keyqueue.js).
const PLAIN_SCAN = `MAIN    CLRB
COL     LDX     #STROBE
        LDA     B,X
        STA     $FF02
        LDA     $FF00
        COMA
        ANDA    #$7F            ; bit 7 is the joystick comparator
        CMPB    #7
        BNE     NOSH
        ANDA    #$3F            ; SHIFT is not a key of its own
NOSH    STA     NOW
        LDX     #PREV
        LDA     B,X
        COMA
        ANDA    NOW
        STA     NEW             ; down now and not before
        LDA     NOW
        STA     B,X
        STB     COLN
        CLR     ROWN
RLOOP   LSR     NEW
        BCC     RNEXT
        BSR     KEY
RNEXT   INC     ROWN
        LDA     ROWN
        CMPA    #7
        BNE     RLOOP
        LDB     COLN
        INCB
        CMPB    #8
        BNE     COL
        BRA     MAIN`;
const STRICT_SCAN = `MAIN    CLR     CNT             ; strict: first every column into NOWS, counting the keys down (SHIFT aside)
        CLRB
SCOL    LDX     #STROBE
        LDA     B,X
        STA     $FF02
        LDA     $FF00
        COMA
        ANDA    #$7F
        CMPB    #7
        BNE     SNOSH
        ANDA    #$3F
SNOSH   LDX     #NOWS
        STA     B,X
SBIT    LSRA
        BCC     SNB
        INC     CNT
SNB     TSTA
        BNE     SBIT
        INCB
        CMPB    #8
        BNE     SCOL
        CLRB
COL     LDX     #NOWS
        LDA     B,X
        STA     NOW
        LDX     #PREV
        LDA     B,X
        COMA
        ANDA    NOW
        STA     NEW             ; down now and not before
        LDA     NOW
        STA     B,X             ; remembered either way: a key ignored now is not new on the next pass
        STB     COLN
        LDA     CNT
        CMPA    #1
        BNE     NEXTC           ; another key is down with it: the new key is ignored
        CLR     ROWN
RLOOP   LSR     NEW
        BCC     RNEXT
        BSR     KEY
RNEXT   INC     ROWN
        LDA     ROWN
        CMPA    #7
        BNE     RLOOP
NEXTC   LDB     COLN
        INCB
        CMPB    #8
        BNE     COL
        BRA     MAIN`;

// 6809 (Dragon and CoCo): PIA0 port B drives the columns, port A reads the rows; SHIFT is row 6 of column 7
// strict: the STRICT scan above (6809 only)
function source6809(pos, strict = false) {
  const { plain, shifted } = tables(pos);
  return `* keyecho (6809), generated by tools/keyecho/gen-keyecho.js
SCREEN  EQU     $0400
        ORG     $3000
START   ORCC    #$50
        LDS     #$3000
        CLR     $FF03           ; PIA0 B: DDR next
        LDA     #$FF
        STA     $FF02           ; every column an output
        LDA     #$04
        STA     $FF03
        CLR     $FF01           ; PIA0 A: DDR next
        CLR     $FF00           ; every row an input
        LDA     #$04
        STA     $FF01
        LDX     #SCREEN
        LDA     #$60            ; space
CLS     STA     ,X+
        CMPX    #SCREEN+512
        BNE     CLS
        LDX     #SCREEN
        STX     CURSOR
        LDX     #PREV
        LDB     #8
CLRP    CLR     ,X+
        DECB
        BNE     CLRP
${strict ? STRICT_SCAN : PLAIN_SCAN}
KEY     LDA     #$7F            ; SHIFT read when the key is found, as BASIC's KEYIN does: column 7 alone,
        STA     $FF02           ; row 6 (the matrix only changes between frames, so the two reads agree)
        LDA     $FF00
        COMA
        ANDA    #$40
        STA     SHIFT
        LDA     ROWN
        LSLA
        LSLA
        LSLA
        ADDA    COLN
        LDX     #PLAIN
        TST     SHIFT
        BEQ     K1
        LDX     #SHIFTED
K1      LDA     A,X
        BEQ     KDONE
        LDX     CURSOR
        CMPA    #$FF
        BNE     KPUT
        TFR     X,D
        ADDD    #32
        ANDB    #$E0
        TFR     D,X
        BRA     KEND
KPUT    STA     ,X+
KEND    CMPX    #SCREEN+512
        BLO     KST
        LDX     #SCREEN
KST     STX     CURSOR
KDONE   RTS
STROBE  FCB     $FE,$FD,$FB,$F7,$EF,$DF,$BF,$7F
CURSOR  FDB     0
SHIFT   FCB     0
NOW     FCB     0
NEW     FCB     0
ROWN    FCB     0
COLN    FCB     0
PREV    RMB     8
${strict ? 'NOWS    RMB     8\nCNT     FCB     0\n' : ''}PLAIN
${fcb(plain)}SHIFTED
${fcb(shifted)}        END     START
`;
}

// 6803 (MC-10, Alice): port 1 ($02) strobes the columns, $BFFF reads rows 0-5, port 2 ($03) bit 1 row 6;
// SHIFT is row 6 of column 7 (js/machines/mc10.js, MAME-verified by tools/mame-diff/mc10)
function source6803(pos) {
  const { plain, shifted } = tables(pos);
  return `* keyecho (6803), generated by tools/keyecho/gen-keyecho.js
SCREEN  EQU     $4000
        ORG     $5000
START   SEI
        LDS     #$4FFF
        LDAA    #$FF
        STAA    $00             ; DDR1: every column strobe an output
        STAA    $02
        LDX     #SCREEN
        LDAA    #$60
CLS     STAA    0,X
        INX
        CPX     #SCREEN+512
        BNE     CLS
        LDX     #SCREEN
        STX     CURSOR
        LDX     #PREV
        LDAB    #8
CLRP    CLR     0,X
        INX
        DECB
        BNE     CLRP
MAIN    CLRB
COL     STAB    COLN
        LDX     #STROBE
        ABX
        LDAA    0,X
        STAA    $02
        LDAA    $BFFF
        COMA
        ANDA    #$3F            ; rows 0-5
        STAA    NOW
        LDAA    $03
        COMA
        ANDA    #$02            ; row 6
        BEQ     NOR6
        LDAB    COLN
        CMPB    #7
        BEQ     NOR6            ; SHIFT is not a key of its own
        LDAA    NOW
        ORAA    #$40
        STAA    NOW
NOR6    LDX     #PREV
        LDAB    COLN
        ABX
        LDAA    0,X
        COMA
        ANDA    NOW
        STAA    NEW
        LDAA    NOW
        STAA    0,X
        CLR     ROWN
RLOOP   LSR     NEW
        BCC     RNEXT
        BSR     KEY
RNEXT   INC     ROWN
        LDAA    ROWN
        CMPA    #7
        BNE     RLOOP
        LDAB    COLN
        INCB
        CMPB    #8
        BNE     COL
        BRA     MAIN
KEY     LDAA    #$7F            ; SHIFT read when the key is found, as BASIC's KEYIN does: column 7 alone,
        STAA    $02             ; row 6 on port 2 bit 1
        LDAA    $03
        COMA
        ANDA    #$02
        STAA    SHIFT
        LDAB    ROWN
        ASLB
        ASLB
        ASLB
        ADDB    COLN
        LDX     #PLAIN
        TST     SHIFT
        BEQ     K1
        LDX     #SHIFTED
K1      ABX
        LDAA    0,X
        BEQ     KDONE
        LDX     CURSOR
        CMPA    #$FF
        BNE     KPUT
        STX     TMP
        LDD     TMP
        ADDD    #32
        ANDB    #$E0
        STD     TMP
        LDX     TMP
        BRA     KEND
KPUT    STAA    0,X
        INX
KEND    CPX     #SCREEN+512
        BCS     KST
        LDX     #SCREEN
KST     STX     CURSOR
KDONE   RTS
STROBE  FCB     $FE,$FD,$FB,$F7,$EF,$DF,$BF,$7F
CURSOR  FDB     0
TMP     FDB     0
SHIFT   FCB     0
NOW     FCB     0
NEW     FCB     0
ROWN    FCB     0
COLN    FCB     0
PREV    RMB     8
PLAIN
${fcb(plain)}SHIFTED
${fcb(shifted)}        END     START
`;
}

// keyecho for a machine: { cpu, source } from its profile and keyboard matrix; { strict: true } for the STRICT
// scan (our model of a routine that ignores a key pressed while another is down; 6809 machines only)
function keyecho(Emu, profileId, { strict = false } = {}) {
  const p = Emu.profiles[profileId], pos = Emu.keyboards[p.keyboard];
  if (strict && p.family === 'mc10') throw new Error('keyecho: the strict scan is written for the 6809 machines only');
  return p.family === 'mc10' ? { cpu: '6803', source: source6803(pos) } : { cpu: '6809', source: source6809(pos, strict) };
}
function keyechoBinary(Emu, profileId, opts = {}) {
  const { cpu, source } = keyecho(Emu, profileId, opts);
  const res = Emu.assemble(source, cpu);
  if (!res.ok) throw new Error(`keyecho ${profileId}: ${JSON.stringify(res.errors)}`);
  return Emu.toBinary(res, { format: 'dragondos' });
}
// what the screen must hold after typing text (one line, no ENTER): each character's VDG code in normal video,
// a letter in its capital; an upper-case letter typed with Shift is the machine's SHIFTed letter (inverse)
const expectedCodes = (text) => [...text].map((ch) => (/[A-Z]/.test(ch) ? inverse(vdg(ch)) : vdg(ch.toUpperCase())));

// The legends of a keyboard as character -> { key, shift }: the key whose legend the character is, and whether
// that legend is the key's SHIFTed one (the 6847 shows $20-$5F, so the characters are those)
function legends(Emu, layout) {
  const pos = Emu.keyboards[layout], { plain, shifted } = tables(pos), byIndex = {};
  for (const [name, [r, c]] of Object.entries(pos)) byIndex[r * 8 + c] = name;
  const out = {};
  for (let ch = 32; ch < 0x60; ch++) {
    const s = String.fromCharCode(ch), i = plain.indexOf(vdg(s)), j = shifted.indexOf(vdg(s));
    if (i >= 0) out[s] = { key: byIndex[i], shift: false };
    else if (j >= 0) out[s] = { key: byIndex[j], shift: true };
  }
  return out;
}
// every printable character a machine's keyboard can type, in ASCII order from '!' (lower-case letters too)
function printable(Emu, profileId) {
  const want = legends(Emu, Emu.profiles[profileId].keyboard);
  let t = '';
  for (let c = 33; c < 127; c++) { const ch = String.fromCharCode(c); if (want[ch.toUpperCase()] && (c < 0x60 || /[a-z]/.test(ch))) t += ch; }
  return t;
}

module.exports = { keyecho, keyechoBinary, expectedCodes, tables, vdg, inverse, legends, printable };
