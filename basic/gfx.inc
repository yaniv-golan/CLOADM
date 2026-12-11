* ---------------- graphics: pages, modes and points ----------------
* docs/clean-room-basic-p2.md sections 3 and 5. A page is 1.5K; page p (1-8) starts at $0600 + (p-1) x $600 [OWN];
* the pages PCLEAR reserves end where the program starts, so the last reserved page ends at TXTTAB-1 and a mode's
* pages fit when their end's high byte is at most TXTTAB's [OWN]. Coordinates are 0-255 by 0-191 in every mode [UM].
* GMENT points at the current mode's GMTAB entry, GBEG is its start page's address; GCOLB is the colour byte every
* plot writes (the colour in every pixel of a byte); GCSS is 4 x the colour set (0 or 4).

* GMTAB: four bytes a mode [HW: mc6847.js GMODES, sam6883.js]: the VDG bits / 2 (A/G, GM2-0; CSS goes in between),
* the pages' length in 256-byte units x 8 + the SAM's V, the bytes a row ($10 or $20) + 2 if y is halved + 1 if x is
* halved, and the first pixel's mask ($80 two colours, $C0 four)
GMTAB   FCB     $58,6*8+3,$13,$80       ; PMODE 0: 128 x 96, 2 colours, 1 page (RG2)
        FCB     $60,12*8+4,$23,$C0      ; PMODE 1: 128 x 96, 4 colours, 2 pages (CG3)
        FCB     $68,12*8+5,$11,$80      ; PMODE 2: 128 x 192, 2 colours, 2 pages (RG3)
        FCB     $70,24*8+6,$21,$C0      ; PMODE 3: 128 x 192, 4 colours, 4 pages (CG6)
        FCB     $78,24*8+6,$20,$80      ; PMODE 4: 256 x 192, 2 colours, 4 pages (RG6)
GMTEND  EQU     *               ; (tools/build-basic.js: no mode's row is over GET and PUT's 256 bits)

* Public field service. A hardware field IRQ saves the full register frame.
GIRQRET RTI
        RMB     1
GAMEIRQ LDA     PIA0CB
        BPL     GIRQRET
        JMP     GIACK

* PMODE m[,p]: the mode (0-4) and start page (default the current one) for drawing [UM]; ?FC ERROR if the pages go
* past the reserved ones [BB]. It does not change what is shown (SCREEN does), and sets the default colours.
PMODE   JSR     <ZGETBYT
        CMPB    #4
        BHI     GFC
        ASLB
        ASLB
        LDX     #GMTAB
        ABX
        PSHS    X
        JSR     <ZCHKCOM
        BNE     PMOD1
        JSR     COMBYT
        BSR     PGADR
        FCB     $8C             ; (CMPX #: skips the LDA)
PMOD1     LDA     <GBEG
        PULS    X
        BSR     SETPM
        BCS     GFC
* PMDEF: the default colours of the mode and set [OWN; BB]: two colours, foreground the set's (1 or 5) and
* background black; four colours, the set's last and first (4 and 1, or 8 and 5)
PMDEF   LDA     <GCSS
        INCA
        LDX     <GMENT
        LDB     3,X
        ASLB
        BPL     PD1             ; two colours
        TFR     A,B
        ADDA    #3
        FCB     $21             ; (BRN: skips the CLRB)
PD1     CLRB
        STD     <FGCOL           ; FGCOL, then BGCOL
        RTS

ASCFC   LDX     <STRPTR         ; temporary literal vs stored variable, tests/basic/fc/fc-018e.md: ASC("")
        CLRA
        CMPX    #TMPEND
        BHS     GFC
        LDA     2,X             ; high byte of its string address
GFC     JMP     <ZFCERR

* SETPM: make X's mode, starting at the page whose address's high byte is A, the current one; C set (and nothing
* changed) if its pages go past the reserved ones
SETPM   PSHS    A
        LDB     1,X
        LSRB
        LSRB
        LSRB
        ADDB    ,S
        STB     ,S              ; the high byte of the pages' end
        LDB     <TXTTAB
        CMPB    ,S+
        BCS     SP1
        STX     <GMENT
        CLRB
        STD     <GBEG
SP1     RTS

* PCPAGE reads a page number and falls through to the address check.
* PGADR: page B (1 up to the reserved pages, else ?FC ERROR) -> A = its address's high byte
PCPAGE  JSR     <ZGETBYT
PGADR   DECB
        LDA     #6
        MUL
        TSTA
        BNE     GFC
        ADDB    #12             ; the page's end, + 6
        BCS     GFC
        CMPB    <TXTTAB
        BHI     GFC
        SUBB    #6
        TFR     B,A
        RTS

* PCOPY a TO b: copy page a to page b, each reserved [UM; BB]
* Copy 768 words. The initial count is 767*64+22. After the last subtraction
* D is $FFD6 and the borrow ends the loop. B then supplies 214 passes through
* SD1, bringing both whole-loop bb20 readings to 526 fields.
PCOPY   BSR     PCPAGE
        CLRB
        PSHS    D
        LDB     #T_TO
        JSR     SYNCHR
        BSR     PCPAGE
        CLRB
        TFR     D,Y
        PULS    U
        LDD     #$BFD6
PCWORD  LDX     ,U++
        STX     ,Y++
        SUBD    #64
        BCC     PCWORD
        JMP     SD1

* PCLEAR n: reserve n pages (1-8) [UM]: the program moves to just after them, the variables are cleared as CLEAR
* clears them, and a program goes on from the next statement [OWN; BB]. ?OM ERROR if the program would not fit.
* If the current mode's pages are no longer all reserved, it becomes PMODE 0,1 [OWN; BB].
PCLEAR  JSR     <ZGETBYT
        DECB
        CMPB    #7
        BHI     GFC
        LDA     #6
        MUL
        ADDB    #12             ; the new start: $0601 + n x $600
        TFR     B,A
        LDB     #1
        SUBD    <TXTTAB
        PSHS    D               ; how far it moves
        ADDD    <VARTAB
        ADDD    #128            ; room as CLEAR keeps it
        CMPD    <STRBOT
        LBHI    OMERR
        LDU     <TXTTAB
        LDD     <VARTAB
        SUBD    <TXTTAB
        TFR     D,Y             ; the program and its end link
        TFR     U,D
        ADDD    ,S
        TFR     D,X
        STX     <TXTTAB
        BSR     MOVBLK
        LDX     <TXTTAB
        CLR     -1,X            ; the 0 before the program
        LDD     <VARTAB
        ADDD    ,S
        STD     <VARTAB
        JSR     DIRCHK
        BEQ     PCL1
        LDD     <TXTPTR         ; in a program: the text pointer moves with it
        ADDD    ,S
        STD     <TXTPTR
PCL1    LEAS    2,S
        JSR     RELINK
        LDX     <GMENT
        LDA     <GBEG
PCL2    JSR     SETPM
        BCC     PCL3
        LDX     #GMTAB
        LDA     #6
        BRA     PCL2
PCL3    JMP     CL3             ; CLEAR's end: no variables, the stack emptied, the next statement

* MOVBLK: move Y bytes (1 or more) from U to X, either way round; BLKCPY: copy them forward
MOVBLK  PSHS    U
        CMPX    ,S++
        BLS     BLKCPY
        TFR     Y,D
        LEAU    D,U
        LEAX    D,X
MB1     LDA     ,-U
        STA     ,-X
        LEAY    -1,Y
        BNE     MB1
        RTS
BLKCPY  LDA     ,U+
        STA     ,X+
        LEAY    -1,Y
        BNE     BLKCPY
GCR     RTS                     ; shared successful colour check

* PCLS [c] uses the background if the colour is omitted. COLVAL leaves the
* packed fill byte in B and the mode descriptor in X. Keep the forward copy
* for a zero byte to preserve PAINT timing and the picture seen on BREAK.
* For a nonzero byte, repeat the first byte at 15 E per remaining byte.
PCLS    BEQ     PC0
        BSR     GETCL0
        BRA     PC1
PC0     LDB     <BGCOL
PC1     BSR     COLVAL
        LDA     1,X
        LDU     <GBEG
        STB     ,U
        LSRA
        LSRA
        LSRA
        CLRB
        SUBD    #1
        TFR     D,Y
        LEAX    1,U
        LDA     ,U
        BEQ     BLKCPY
PCFILL  STA     ,X+
        LEAY    ,-Y
        BNE     PCFILL
        RTS

* COLOR f[,b]: the foreground and background colours, 0-8 [UM]
COLOR   BSR     GETCL0
        STB     <FGCOL
        LDB     <BGCOL
        BSR     OPTCOL
        STB     <BGCOL
        RTS

* GETCOL: a ',' and a colour 0-8 into B; GETCL0: a colour without the ',' (?FC ERROR above 8 [BB])
* OPTCOL: the same when a ',' follows; B is kept when none does (the caller's default)
FGOPT   LDB     <FGCOL
OPTCOL  JSR     <ZCHKCOM
        BNE     GCR
GETCOL  JSR     <ZCOMMA
GETCL0  JSR     <ZGETBYT
        CMPB    #8
        BLS     GCR
GFC2    JMP     <ZFCERR

* COLVAL: colour B -> B = that colour in every pixel of a byte of the current mode: two colours, the foreground (all
* ones) for an odd colour and black for an even one [BB bb2 gfx-modes, gfx-color, gfx-ppoint]; four colours, the
* 2-bit value (c - 1) AND 3 four times
COLVAL  LDX     <GMENT
        LDA     3,X
        ASLA
        BMI     CV4
        ANDB    #1
        NEGB
        RTS
CV4     DECB
        ANDB    #3
        LDA     #$55
        MUL
        RTS

* PSET (x,y[,c]): the point in colour c, the foreground by default; PRESET (x,y): in the background [UM]. Neither
* moves the last point [BB bb2 gfx-line pmode4-boxes: LINE -(x,y) after PSET starts from the last LINE's end].
PSET    BSR     GXYGET
        BSR     FGOPT
        BRA     PS1
PRESET  BSR     GXYGET
        LDB     <BGCOL
PS1     BSR     RPKEEP
        BSR     COLVAL
        STB     <GCOLB
        LDA     <GXY+1
        LDB     <GXY+3
* PLOT: pixel (A = x 0-255, B = y 0-191) to the colour byte GCOLB: the one routine every drawing statement plots with
PLOT    BSR     GPIXAD
* PLOTM: the pixels of mask A in the byte at X to GCOLB's (keeps X, Y, U)
PLOTM   LDB     <GCOLB
        EORB    ,X
        PSHS    B
        ANDA    ,S+
        EORA    ,X
        STA     ,X
        RTS

* GPIXAD: pixel (A = x, B = y) -> X = its byte, A = its mask [HW: 8 pixels a byte, or 4 of two bits, the leftmost
* in the top bits]. x and y are halved where the mode halves them (GPIXM: x and y already in the mode's pixels); in
* four colours x' x 2 is the pixel's bit offset.
GPIXM   PSHS    D
        LDX     <GMENT
        BRA     GP2
GPIXAD  PSHS    D               ; x, y
        LDX     <GMENT
        LDA     2,X
        LSRA
        BCC     GP1
        LSR     ,S
GP1     LSRA
        BCC     GP2
        LSR     1,S
GP2     LDA     3,X
        BITA    #$40
        BEQ     GP3
        ASL     ,S
GP3     PSHS    A               ; the first pixel's mask, the bit offset in the row, y'
        LDA     2,X
        ANDA    #$30
        LDB     2,S
        MUL
        ADDD    <GBEG
        TFR     D,X
        LDB     1,S
        LSRB
        LSRB
        LSRB
        ABX
        LDB     1,S
        ANDB    #7
        PULS    A
        FCB     $21             ; BRN consumes the next one-byte instruction
GP4     LSRA
GP5     DECB
        BPL     GP4
        LEAS    2,S
        RTS

* RPKEEP: the ')' at the text pointer, keeping D (and X)
RPKEEP  PSHS    D
        JSR     <ZRPAREN
        PULS    D,PC

* LSTXY: a point (x,y into the last point; GETXY: (x,y into the 4 bytes at U, each 16-bit, up to the ')' or the
* ',' after y. A = x, B = y. Each is 0-65535 (?FC ERROR otherwise), x above 255 taken as 255 and y above 191 as
* 191 [BB bb2 gfx-errors, gfx-clip: PSET(256,0), PSET(0,192) and LINE to x 300 are no error, nothing is drawn
* outside the picture, and PPOINT(256,0) and PPOINT(0,192) then read the points set at the edge].
GXYRP   BSR     GXYGET          ; (x,y) into GXY, and the ')' after it
        JMP     <ZRPAREN
LSTXY   LDU     #LASTX
        BRA     GETXY
GXYGET  LDU     #GXY            ; (x,y into GXY
GETXY   PSHS    U
        JSR     <ZLPAREN
        LDX     #255
        BSR     GXYPT
        STD     [,S]
        JSR     <ZCOMMA
        LDX     #191
        BSR     GXYPT
        PULS    U
        STD     2,U
        LDA     1,U
        RTS
* GXYPT: a number 0-65535, at most X
GXYPT   PSHS    X
        JSR     <ZEVNUM
        JSR     GETADR
        CMPD    ,S
        BLS     GXY1
        LDD     ,S
GXY1    PULS    X,PC

* PPOINT (x,y): the colour of a point [UM]: in four colours 1-4 or 5-8 by the colour set; in two, 0 for black,
* else the set's colour (1 or 5) [OWN; BB]
PPOINT  BSR     GXYGET
        BSR     RPKEEP
        BSR     GPIXAD
        TFR     A,B
        ANDB    ,X
PP1     BITA    #1
        BNE     PP2
        LSRA
        LSRB
        BRA     PP1
PP2     DECA                    ; 0 two colours, 2 four
        BEQ     PP3
        INCB
PP3     TSTB
        BEQ     PP4
        ADDB    <GCSS
PP4     JMP     GIVB

* SCREEN t[,c]: text (0) or graphics (any other) with colour set c (0, or 1 for any other; default 0) [UM; BB bb2
* gfx-errors: SCREEN 2 and SCREEN 1,2 are no error]
SCRNST  JSR     <ZGETBYT
        PSHS    B
        CLRB
        JSR     <ZCHKCOM
        BNE     SCR1
        JSR     COMBYT
        TSTB
        BEQ     SCR1
        LDB     #4
SCR1     STB     <GCSS
        PULS    B
        TSTB
        BEQ     TXTSCR
        LDX     #36             ; graphics SCREEN setup, bb17 and bb20
        JSR     DELAYX
* GSHOW: show the current mode and pages: PIA1 PB3-PB7 (CSS, GM0-2, A/G) by read-modify-write, keeping PB0-PB2
* (PB2 selects the ROM in 32K mode, PB1 is the single-bit sound) [HW], then the SAM's V and F
GSHOW   LDX     <GMENT
        LDA     ,X
        ORA     <GCSS
        ASLA
        LDB     1,X
        ANDB    #7
        PSHS    B
        LDB     <GBEG
        PSHS    A
        LDA     PIA1B
        ANDA    #7
        ORA     ,S+
        STA     PIA1B
* the SAM: V0-V2 then F0-F6 (the display's address / 512), each by its clear or set address from $FFC0 [HW]
        CLRA
        ASLB
        ROLA
        ASLB
        ROLA
        ORB     ,S+
        BRA     SETSAM
* Text mode always has V=0 and the display address $0400.
TXTSCR  LDA     PIA1B
        ANDA    #7
        STA     PIA1B
        MUL                     ; settle before the first SAM write
        NOP
        MUL
        LDD     #SCREEN/64
SETSAM  LDX     #$FFC0
SAM1     LSRA
        RORB
        BCC     SAM2
        LEAX    1,X
        STA     ,X+
        BRA     SAM3
SAM2     STA     ,X++
SAM3     CMPX    #$FFD4
        BLO     SAM1
        RTS

* PIA 0: port A in (keyboard rows), port B out (keyboard columns); CB1 (field sync) interrupts
PIATAB  FCB     $01,$00         ; control register A: the DDR
        FCB     $00,$00         ; port A all inputs
        FCB     $01,$34         ; CA2 output low, data register, CA1 interrupt off
        FCB     $03,$00
        FCB     $02,$FF         ; port B all outputs
        FCB     $03,$35         ; CB2 output low, data register, CB1 interrupt on (falling edge)
        FCB     $02,$FF         ; no column driven
* PIA 1: PA1-PA7 and PB3-PB7 are outputs. Preload PB2 high in the data latch; while an input,
* the pulled-up ROM select keeps the Dragon 64 in 32K mode. PB1 is an input (one-bit sound off).
        FCB     $21,$00
        FCB     $20,$FE
        FCB     $21,$34         ; CA2 (motor) low, data register
        FCB     $23,$04         ; data register
        FCB     $22,$04         ; PB2 = 1, VDG text mode
        FCB     $23,$00         ; the DDR
        FCB     $22,$F8
        FCB     $23,$37         ; CB2 (sound) low, data register, CART interrupts on its rising edge
PIATBE  RMB     0


FORDEC  JSR     MOVAF           ; x + x/4, then multiply by eight; all bits of the sum fit in the guard byte
        DEC     <ARGEXP
        DEC     <ARGEXP
        JSR     FADD
        DEC     <FPE10+1        ; here FPE10 runs from -9 to at worst -47
        LDA     <FACEXP
        ADDA    #3
        STA     <FACEXP
        CMPA    #155            ; [2^26, 2^27) straddles the lower limit 1E8
        BLO     FORDEC
        JMP     FO3


* PRTEND: the output back on the screen and DEVNUM 0 (LLIST's end; NEWLIN, so READY and ERROR too)
PRTEND  CLR     <DEVNUM
* PRTOFF: output back to the screen (ZCHROUT to CHROUT), after LLIST or PRINT #-2 sent it to the printer, and before
* any message (NEWLIN, at READY and ERROR). Uses X only.
PRTOFF  LDX     #CHROUT
        STX     <ZCHROUT+1
        RTS

* SGN(x), from mathfn.inc. The published call table goes at $A000, between PRTOFF's return and SGN.
SGN     CLRB
        TST     <FACEXP
        BEQ     SGN1
        INCB
        TST     <FACSGN
        BPL     SGN1
        NEGB
SGN1    SEX
        JMP     GIVABF
