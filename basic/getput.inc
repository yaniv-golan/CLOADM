* ---------------- GET and PUT ----------------
* docs/clean-room-basic-p2.md section 8. The rectangle is taken in the mode's own pixels (corners in 256 x 192
* coordinates, clamped to the picture and halved where the mode halves them). Its bits (1 or 2 a pixel), row by row
* with no bits left over at a row's end, are packed into the numeric array's elements as plain bytes, from the first
* element's first byte on [BB bb2 gfx-getarray put-numbers, gfx-getput pmode4-coarse]; the bits after the last
* pixel's are left as they were [OWN]. GET with G is exact to the pixel; without it, the rectangle is widened to
* the whole bytes its ends are in [BB bb2 gfx-getput]. After GET, an element of the array is ?BS ERROR [BB bb2
* gfx-getarray: PRINT A(0) after GET]: GET sets bit 7 of the array's count of dimensions, which the element lookup
* then never matches, and the header's length is taken from the other 7 bits [OWN]. An array too small for the
* rectangle: ?FC ERROR [OWN, by whole bytes a row]; one not DIMmed: ?FC ERROR [BB bb2 gfx-errors].
* PUT's actions [UM]: PSET copies, PRESET copies inverted, AND and OR combine with the screen, NOT inverts the
* screen; PSET when none is given [UM; BB bb2 gfx-getput]; any other word: ?SN ERROR. The rectangles of GET and PUT
* are each the corners given: PUT does not take its size from the array.
* Work: TMPPTR the array's next byte (GPRB its next bit), BINVAL the bits a row, TMPCNT BITCPY's two masks.
DMASK   EQU     TMPCNT
SMASK   EQU     TMPCNT+1
GPBUF   EQU     TMPPTR

* GET (x1,y1)-(x2,y2),A[,G]; PUT (x1,y1)-(x2,y2),A[,action] [UM]
GETST   LDB     #$FF
        FCB     $21             ; (BRN: skips the CLRB)
PUTST   CLRB
        STB     <GPDIR
        JSR     GXYRP
        LEAS    -4,S
        LEAU    ,S
        JSR     ENDPT
        JSR     <ZCOMMA
        JSR     VNAME
        JSR     <ZCHKNUM
        JSR     GPARY
        PSHS    X               ; 0,S the array, 2,S x2, 4,S y2
        LDB     #%10001100         ; (GET copies the screen as PSET does; bit 7: GET without G, PUT with no action)
        JSR     <ZCHKCOM
        BNE     GQ4
        JSR     <ZCHRGET
        TST     <GPDIR
        BEQ     GQ1
        LDB     #%1100
        CMPA    #'G'
        BEQ     GQ3
GPSN    JMP     <ZSNERR
* GPRANGE: map both endpoints into mode pixels before sorting (C set: divide by two).
GPRANGE BCC     SORT
        LSRA
        LSRB
* SORT: A = the smaller of A and B, B the larger
SORT    PSHS    B
        CMPA    ,S+
        BLS     SO1
        EXG     A,B
SO1     RTS

GQ1     LDX     #GPACT
GQ2     TST     ,X
        BEQ     GPSN
        CMPA    ,X++
        BNE     GQ2
GQ2A    LDB     -1,X
GQ3     JSR     <ZCHRGET
GQ4     STB     <GPLUT
* the columns, in the mode's own pixels; GET without G takes whole bytes: its rectangle widened to the bytes its ends
* are in [BB bb2 gfx-getput pmode4-coarse: GET(19,17)-(28,30) without G holds x 16-31]
        LDU     <GMENT
        LDA     2,U
        LSRA                    ; C: x is halved
        LDA     <GXY+1
        LDB     3,S
        BSR     GPRANGE
        STA     <GXY+1
        LDA     <GPLUT
        ANDA    <GPDIR
        TSTA
        BPL     GQ5B            ; PUT and exact GET keep their endpoints
        LSR     <GPDIR          ; positive for the byte loop, negative for exact GET
        LDA     3,U             ; $80 or $C0 becomes $F8 or $FC
        ASRA
        ASRA
        ASRA
        ASRA
        ANDA    <GXY+1
        STA     <GXY+1          ; rounding the start suffices. Ceil(bits/8) includes the last byte.
GQ5B    SUBB    <GXY+1         ; pixels minus one
        LDA     3,U
        ASLA                    ; four colours: two bits per pixel
        BPL     GQ6
        ASLB
        INCB
GQ6     CLRA
        ADDD    #1
        STD     <BINVAL         ; BITCPY needs the actual count, up to 256
        LDA     2,U
        LSRA
        LSRA                    ; C: y is halved
        LDA     <GXY+3
        LDB     5,S
        BSR     GPRANGE
        STA     <GXY+3
        SUBB    <GXY+3
        INCB
        STB     <GPROWS
        LDA     <BINVAL+1
        DECA                    ; bits minus one fits a byte, including a full row
        LSRA
        LSRA
        LSRA
        INCA                    ; ceil(bits / 8)
        MUL
        PSHS    D
        LDX     2,S
        LDB     4,X             ; its dimensions (bit 7: GET has used it)
        ASLB
        ADDB    #5              ; its header's length
        PSHS    B
        LDD     2,X
        SUBB    ,S
        SBCA    #0              ; the elements' bytes
        CMPD    1,S
        BLO     GPFC
        TST     <GPDIR
        BEQ     GQ7A
        LDA     4,X             ; GET: an element of the array is ?BS ERROR from now on [BB bb2 gfx-getarray]
        ORA     #$80
        STA     4,X
GQ7A    PULS    B,U
        ABX
        STX     <GPBUF
        LDA     #$80
        STA     <GPRB           ; the array's next bit
* each row: GET from the screen to the array, PUT from the array to the screen; the array's bits run on from one
* row to the next, with no bits left over at a row's end [BB bb2 gfx-getput pmode4-coarse, the PUT of a 10-pixel
* wide rectangle]
GQ8     LDA     <GXY+1
        LDB     <GXY+3
        JSR     GPIXM
        LDU     <GPBUF
        LDB     <GPDIR
        BGT     GTGET
        STA     <SMASK
        LDB     <SMASK
        LSRB
        COMB
        ANDB    <SMASK          ; first bit = mask AND NOT (mask >> 1)
        LDA     <GPRB
        TST     <GPDIR
        BNE     GQ9
        EXG     X,U
        EXG     A,B
GQ9     STD     <DMASK          ; (and SMASK)
        LDY     <BINVAL
        BSR     BITCPY
        LDA     <SMASK          ; PUT: the array is the source
        TST     <GPDIR
        BEQ     GQ9A
        EXG     X,U             ; GET: the array is the destination
        LDA     <DMASK
GQ9A    STX     <GPBUF
        STA     <GPRB
GTNEXT  INC     <GXY+3
        DEC     <GPROWS
        BNE     GQ8
        LEAS    6,S
GA3     RTS

* GPARY: X = the numeric array VARNAM (its name, size, dimensions...); ?FC ERROR if there is none [BB bb2
* gfx-errors: GET into an array not DIMmed]
GPARY   JSR     ARYFND
        BCS     GA3
GPFC    JMP     <ZFCERR

* A whole byte even for a short last group. The low byte of 256 decrements to 255.
GTGET   LDB     <BINVAL+1
        DECB
GTCOPY  LDA     ,X+
        STA     ,U+
        JSR     COLMN           ; discarded result. Normal output costs 28 cycles, preserving B, X, U.
        SUBB    #8
        BCC     GTCOPY
        STU     <GPBUF
        BRA     GTNEXT

* BITCPY: Y bits from X (from bit SMASK on) to U (from bit DMASK on), each new bit GPLUT's for the two old ones
BITCPY  LDB     <GPLUT
        LDA     ,X
        ANDA    <SMASK
        BEQ     BC1
        LSRB                    ; the source selects a pair of results
        LSRB
BC1     LDA     ,U
        ANDA    <DMASK
        BEQ     BC2
        LSRB                    ; the old destination selects one of that pair
BC2     LSRB
        LDB     <DMASK          ; preserve the selected bit in carry
        BCS     BC5
        COMB
        ANDB    ,U
        FCB     $8C             ; (CMPX #: skips the ORB)
BC5     ORB     ,U
        STB     ,U
        LSR     <SMASK
        BNE     BC6
        ROR     <SMASK
        LEAX    1,X
BC6     LSR     <DMASK
        BNE     BC7
        ROR     <DMASK
        LEAU    1,U
BC7     LEAY    -1,Y
        BNE     BITCPY
        RTS

        RMB     6               ; keep GETITM and all later code fixed
