* Gapped data-file writer diagnostic (tools/mame-diff/tape, written for CLOADM; no BASIC ROM code or data in it),
* installed in place of the BASIC ROM.
*
* Writes a DATA file the way BASIC writes one opened for output on tape (OPEN "O",#-1,"D": FOR I=1 TO 100:
* PRINT#-1,I: NEXT: CLOSE#-1): the text of the numbers 1 to 100 as PRINT#-1 puts them (a space, the digits, a
* space and a carriage return) collected in a 255-byte buffer, and every block written on its own, which is what
* the namefile's gap flag ($FF) says: the motor relay on (PIA1 CA2), about half a second (65536 x 8 cycles) for
* the motor to get up to speed, the leader, the block, the motor off; then the next buffer is filled with the motor
* stopped. Blocks: the namefile (name "D",
* type 1 data, ASCII $FF, gaps $FF), a full data block of 255 bytes, one of 237 and the end-of-file block.
*
* What each block looks like on the tape (AGENTS.md 4.6; docs/verification.md, "Cassette"): measured by the
* maintainers in the raw recording samples of CLOADM running a user-supplied Dragon 64 BASIC ROM (OPEN"O",#-1 +
* PRINT#-1, 100 numbers): motor on, ~503 ms silence, 4-12 bytes of $55, then the block, per block. The CPU core is
* lockstep-verified against MAME, so the leader is the ROM's own output. Here: the motor on, about half a second with
* nothing written (the wait), 8 bytes of $55, then the block ($3C, type, length, data, checksum, $55). A reader that waits as long
* after starting the motor finds that leader on a real tape, the two waits lining up; a .CAS file keeps the bytes
* and not the silence, so a player must put a leader back in front of each block (js/media/cassette.js tapeGaps).
* tests/tape-gapped.test.js builds the same stream independently (spec.js gappedStream) and requires the capture
* to decode to it; gapread.asm reads it back as INPUT#-1 does. Bits as csave.asm writes them (one sine cycle of
* 8 steps on the 6-bit DAC, PIA1 PA2-7). Ends in HALT.
CNT     EQU     $0100           ; bits left in the byte
SUM     EQU     $0101           ; block checksum
NUM     EQU     $0102           ; the number being printed, 1..100
PLACE   EQU     $0103           ; DIGIT's place value
LEAD    EQU     $0104           ; a digit has been printed (no leading zeros)
BUF     EQU     $0200           ; the 255-byte output buffer
LEADN   EQU     8               ; $55 bytes in front of each block's $3C
        ORG     $8000
RESET   ORCC    #$50
        LDS     #$7F00
        CLRA
        TFR     A,DP
        CLR     $FF21           ; PIA1 port A: DAC bits and PA1 as outputs, PA0 (cassette in) input
        LDA     #$FE
        STA     $FF20
        LDA     #$34            ; data register, CA2 low: motor off
        STA     $FF21
        LDA     #$82            ; DAC at mid level, PA1 high
        STA     $FF20
* ---- OPEN: the namefile ----
        LDX     #NAMEF
        LDA     #$00
        LDB     #NAMEFE-NAMEF
        JSR     GBLOCK
* ---- PRINT#-1,I for I = 1 to 100 ----
        LDY     #BUF
        CLR     NUM
NUMLP   INC     NUM
        LDA     #$20            ; the sign position
        JSR     PUTC
        CLR     LEAD
        LDA     NUM
        LDB     #100
        JSR     DIGIT
        LDB     #10
        JSR     DIGIT
        ADDA    #$30            ; the units digit, always
        JSR     PUTC
        LDA     #$20
        JSR     PUTC
        LDA     #$0D
        JSR     PUTC
        LDA     NUM
        CMPA    #100
        BNE     NUMLP
* ---- CLOSE: what is left in the buffer, then the end-of-file block ----
        TFR     Y,D
        SUBD    #BUF
        TSTB
        BEQ     NOREST
        LDX     #BUF
        LDA     #$01
        JSR     GBLOCK
NOREST  LDA     #$FF
        CLRB
        JSR     GBLOCK
HALT    BRA     HALT

* the digit of A for the place value in B (100 or 10), unless it is a leading zero; A = the remainder
DIGIT   STB     PLACE
        LDB     #$30
DGLP    CMPA    PLACE
        BLO     DGOUT
        SUBA    PLACE
        INCB
        BRA     DGLP
DGOUT   CMPB    #$30
        BNE     DGPUT
        TST     LEAD
        BEQ     DGRET
DGPUT   PSHS    A
        TFR     B,A
        JSR     PUTC
        PULS    A
        INC     LEAD
DGRET   RTS

* one character into the buffer (Y); a full buffer is written as a data block. All registers but Y preserved.
PUTC    STA     ,Y+
        CMPY    #BUF+255
        BNE     PCRET
        PSHS    A,B,X
        LDX     #BUF
        LDA     #$01
        LDB     #255
        JSR     GBLOCK
        LDY     #BUF
        PULS    A,B,X
PCRET   RTS

* one block on its own: A = type, B = length, X = data. Motor on, the wait (the tape runs silent), a short leader of
* LEADN $55 bytes, $3C type length data checksum $55, motor off. Y preserved.
GBLOCK  PSHS    A,B,X,Y
        LDA     #$3C            ; motor on
        STA     $FF21
        LDX     #0              ; 65536 x 8 cycles for the motor to get up to speed
WAIT    LEAX    -1,X
        BNE     WAIT
        LDB     #LEADN
LDLP    LDA     #$55
        JSR     WRBYTE
        DECB
        BNE     LDLP
        LDA     #$3C
        JSR     WRBYTE
        LDA     ,S              ; type
        STA     SUM
        JSR     WRBYTE
        LDA     1,S             ; length
        JSR     WRBYTE
        ADDA    SUM
        STA     SUM
        LDB     1,S
        LDX     2,S
        TSTB
        BEQ     BKEND
BKLP    LDA     ,X+
        JSR     WRBYTE
        ADDA    SUM
        STA     SUM
        DECB
        BNE     BKLP
BKEND   LDA     SUM
        JSR     WRBYTE
        LDA     #$55
        JSR     WRBYTE
        LDA     #$34            ; motor off
        STA     $FF21
        PULS    A,B,X,Y,PC

* write the byte in A, least significant bit first; A is preserved (csave.asm's)
WRBYTE  PSHS    A,B,X
        LDB     #8
        STB     CNT
WBIT    LSRA
        PSHS    A
        LDB     #12             ; 0: 1200 Hz
        BCC     WCYC
        LDB     #3              ; 1: 2400 Hz
WCYC    LDX     #SINE
WSTEP   LDA     ,X+
        STA     $FF20
        PSHS    B
WDLY    DECB
        BNE     WDLY
        PULS    B
        CMPX    #SINEE
        BNE     WSTEP
        PULS    A
        DEC     CNT
        BNE     WBIT
        PULS    A,B,X,PC

* one cycle of the sine on the DAC (bits 7-2), PA1 kept high
SINE    FCB     $82,$DA,$FE,$DA,$82,$2A,$06,$2A
SINEE
* namefile: name "D", type 1 (data), ASCII, gapped, no addresses
NAMEF   FCC     "D       "
        FCB     $01,$FF,$FF,$00,$00,$00,$00
NAMEFE

        ORG     $BFF0
        FDB     RESET,RESET,RESET,RESET,RESET,RESET,RESET,RESET
