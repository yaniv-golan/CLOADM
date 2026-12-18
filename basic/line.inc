* ---------------- LINE: lines, boxes and filled boxes ----------------
* docs/clean-room-basic-p2.md section 5. One line routine (LINETO) draws for LINE, DRAW and CIRCLE, in the mode's
* own pixels; BF and PAINT share the native pixel-mask step. The algorithms are general published ones, their
* details aligned with the original's black-box pictures (bb2 gfx-line, gfx-circle, gfx-clip).

* ENDPT: '-' and a point (x,y) into the 4 bytes at U, and the ')'
ENDPT   LDB     #T_MINUS
        JSR     SYNCHR
        JSR     GETXY
        JMP     <ZRPAREN

* Clip the signed coordinate at X to the inclusive byte bound B.
LNCLIP  LDA     ,X
        BMI     LCZERO
        BNE     LCMAX
        CMPB    1,X
        BHS     LCDONE
LCMAX   CLRA
        STD     ,X
LCDONE  RTS
LCZERO  CLR     ,X
        CLR     1,X
        RTS


* LINE [(x1,y1)]-(x2,y2),PSET|PRESET[,B|BF] [UM]: from the last point when the start is left out; PSET draws in
* the foreground colour, PRESET in the background. B draws the box with those corners, BF fills it. The corners
* are read as PSET's (clamped to the picture); PSET or PRESET left out, or another word, or anything but B or BF
* after its ',': ?SN ERROR [UM; BB bb2 gfx-errors]. The last point ends at (x2,y2) [OWN; BB].
GLINE   CMPA    #'('
        BNE     GL1
        JSR     LSTXY
        JSR     <ZRPAREN
GL1     LEAS    -4,S
        LEAU    ,S
        BSR     ENDPT
        JSR     <ZCOMMA
        LDB     <FGCOL
        CMPA    #T_PSET
        BEQ     GL2
        LDB     <BGCOL
        CMPA    #T_PRESET
        BNE     GLSN
GL2     JSR     LINECOL
        JSR     <ZCHRGET
        PULS    X,Y             ; the end
        CMPA    #','
        BNE     LINETO
        JSR     <ZCHRGET
        CMPA    #'B'
        BNE     GLSN
        JSR     <ZCHRGET
        CMPA    #'F'
        BEQ     BFILL
* the box: (x1,y1) to (x2,y1), (x2,y2), (x1,y2) and back [OWN; BB the order, which no picture shows]
        LDD     <LASTY
        LDU     <LASTX
        PSHS    D,U,X,Y         ; 0,S y1, 2,S x2, 4,S y2, 6,S x1
        TFR     D,Y
        BSR     LINETO          ; (x2,y1)
        LDY     4,S
        BSR     LINETO          ; (x2,y2)
        LDX     6,S
        BSR     LINETO          ; (x1,y2)
        LDY     ,S
        BSR     LINETO          ; (x1,y1)
        LEAS    2,S
        PULS    X,Y,U
BF0     STX     <LASTX
        STY     <LASTY
        RTS

GLSN    JMP     <ZSNERR

* Each axis has four bytes at Y. Keep the current full coordinate, native
* distance, signed full step and native minimum. BF uses the last byte.
* X starts at the end and U at the start. Rotate each halving bit into
* bit 7 so it survives the subtraction. After two axes bit 5 marks BF.
LNAXIS  BSR     LNCLIP
        EXG     X,U
        BSR     LNCLIP
        LDA     1,U
        LDB     10,S
        LSRB
        ROR     10,S
        LDB     1,X
        BCC     LA1
        LSRA
        LSRB
LA1     STB     ,Y
        STA     3,Y
        SUBA    ,Y
        BCS     LA2
        STB     3,Y
        LDB     #1
        BRA     LA3
LA2     NEGA
        LDB     #-1
LA3     STD     1,Y
        TST     10,S
        BPL     LA4
        ASL     ,Y
        ASL     2,Y
LA4     LEAY    4,Y
        LEAX    2,X
        LEAU    2,U
        EXG     X,U
        RTS

* LINETO: a line from the last point to (X, Y), 16-bit signed, in the colour byte GCOLB; the last point ends at
* (X, Y). Both ends are first clamped to the picture (x 0-255, y 0-191), so a line to a point off the picture runs
* along its edge and the last point ends on it [BB bb2 gfx-clip: circles past each edge draw along it, DRAW "F30"
* from 240,180 ends at 255,191]. The line is drawn in the mode's own pixels [BB bb2 gfx-line, gfx-defaults: in
* PMODE 0-3 the ends are halved as the mode halves each axis, and the steps are whole pixels of the mode]: a halved
* axis runs on even values in steps of 2, from its ends with their low bits cleared. Bresenham's integer algorithm:
* step along the major axis (x when the deltas are equal); the error term starts at half the major delta, less one
* half when the major axis runs forwards (so a point exactly half way between two rows or columns goes to the one
* further along, as if the line were always drawn towards the major axis's larger end [BB bb2 gfx-line pmode3-lines
* and the chords of gfx-circle]), loses the minor delta at each step, and when it goes negative gets the major delta
* back and the minor axis steps. Both ends are drawn.
BFILL   JSR     <ZCHRGET
        LDB     #$80
        FCB     $21             ; BRN consumes CLRB
LINETO  CLRB
        LDU     <GMENT
        ORB     2,U
        PSHS    B,X,Y
        LEAS    -8,S
        LEAY    ,S
        LEAX    9,S
        LDU     #LASTX
        LDB     #255
        BSR     LNAXIS
        LDB     #191
        BSR     LNAXIS
        LDB     8,S
        BITB    #$20
        BNE     LFRECT
        LEAU    -8,Y
        LEAY    -4,Y
        LDA     1,Y
        CMPA    1,U
        BHI     LT1
        EXG     U,Y
        LDA     1,Y
LT1     CMPB    #8              ; PMODE 4 is $20 rotated twice
        BNE     LTGEN
        TST     1,U
        BEQ     LFSTART
* Error and remaining pixels share one word. Zero in the count means 256.
LTGEN   TFR     A,B
        INCB
        TST     2,Y
        BMI     LT1A
        DECA
LT1A    LSRA
        PSHS    D
LT2     LDA     2,S
        LDB     6,S
        JSR     PLOT
        DEC     1,S
        BEQ     LT4
        LDA     ,S
        SUBA    1,U
        BCC     LT3
        ADDA    1,Y
        LDB     ,U
        ADDB    2,U
        STB     ,U
LT3     STA     ,S
        LDB     ,Y
        ADDB    2,Y
        STB     ,Y
        BRA     LT2
LT4     LEAS    11,S
* All three paths return the clamped endpoint. Keep the call and return
* cost here for isolated one-pixel PAINT after a tiny box (bb18b).
LTEND   PULS    X,Y
        JSR     BF0
        RTS

* Inclusive native rectangle. Map one pixel per row and use PAINT's step.
LFRECT  LDX     <GMENT
        JSR     PNSTEP
        INC     1,S
        INC     5,S
LFROW   LDA     3,S
        LDB     7,S
        JSR     GPIXM
        LDB     1,S
        PSHS    B
BFPIX   PSHS    A
        JSR     PLOTM
        MUL                     ; 22 cycles per native pixel, bb19 BF
        MUL
        PULS    A
        JSR     ,U
        DEC     ,S
        BNE     BFPIX
        PULS    A
        INC     7,S
        DEC     5,S
        BNE     LFROW
        LEAS    9,S
        BRA     LTEND

* PMODE 4 straight lines. Map once and follow the caller's direction.
* PLOTM leaves the last colour XOR in B. Keep the major coordinate add
* for the half-carry bit seen at the next statement hook. U still points
* at the minor record, just as on the general path. 3,S is the x delta.
LFSTART INCA
        PSHS    D
        LDA     2,S
        LDB     6,S
        JSR     GPIXAD
LFPIX   PSHS    A
        JSR     PLOTM
        PULS    A
        DEC     ,S
        BEQ     LT4
        LDB     ,Y
        ADDB    2,Y
        STB     ,Y
        TST     3,S
        BEQ     LFV
        TST     2,Y
        BMI     LFLEFT
        LSRA
        BCC     LFPIX
        LEAX    1,X
        RORA
        BRA     LFPIX
LFLEFT  ASLA
        BCC     LFPIX
        LEAX    -1,X
        ROLA
        BRA     LFPIX
LFV     LDB     #32
        TST     2,Y
        BPL     LFADV
        NEGB
LFADV   LEAX    B,X
        BRA     LFPIX
