* Gapped data-file reader diagnostic (tools/mame-diff/tape, written for CLOADM; no BASIC ROM code or data in it),
* installed in place of the BASIC ROM.
*
* Reads a file block by block the way BASIC reads a gapped DATA file (OPEN "I",#-1 then INPUT#-1): for every
* block, the namefile included, it switches the motor on and waits about half a second (60000 x 8 cycles) before
* it looks for a block, as BASIC's CASON does, reads the block, switches the motor off and spends a while with it
* (BASIC handing the buffer to INPUT#-1) before the next one (Color BASIC Unravelled II, CASON/CSRDON). The tape
* moves only while the motor runs, so each block needs a leader longer than the wait in front of it: on a real
* tape the leader the writer put there after its own wait.
* Each block read goes in a table at $1000, 4 bytes: type, length, checksum good (1) or bad (0), first data byte;
* Y is the 16-bit sum of every data byte of the data blocks (type 1). It stops after the end-of-file block, or when
* no block starts within about 4 s (the end of the tape). In HALT: U = the end of the table.
* tests/tape-gapped.test.js and run-tape.js run it on our machine and in MAME (cloadm.asm's bit reader).
TABLE   EQU     $1000
BYTE    EQU     $0100
BITS    EQU     $0102
TYPE    EQU     $0103
LEN     EQU     $0104
SUM     EQU     $0105
FIRST   EQU     $0106
TOUT    EQU     $0107           ; high byte of the wait for an edge
        ORG     $8000
RESET   ORCC    #$50
        LDS     #$7F00
        CLRA
        TFR     A,DP
        CLR     $FF21           ; PIA1 port A: PA0 (cassette in) input, the rest outputs
        LDA     #$FE
        STA     $FF20
        LDA     #$34            ; motor off
        STA     $FF21
        LDU     #TABLE
        LDY     #0
NEXT    JSR     CASON
        JSR     BLOCK
        LDA     #$34            ; motor off
        STA     $FF21
        LDX     #20000          ; the block handed on, with the motor stopped
HOLD    LEAX    -1,X
        BNE     HOLD
        LDA     TYPE
        CMPA    #$FF
        BNE     NEXT
END     LDA     #$34            ; (also from RDBIT: no edge for about 4 s)
        STA     $FF21
HALT    BRA     HALT

* motor on, then 60000 x 8 cycles (about 0.54 s) before anything is read: a little less than the writer's wait
* (gapwrite.asm, 65536 x 8), as a reader's must be for it to land in the silence before a short leader rather than past it
CASON   LDA     #$3C
        STA     $FF21
        LDX     #60000
CDLY    LEAX    -1,X
        BNE     CDLY
        RTS

* one block: sync on $3C, then type, length, data, checksum; recorded in the table, data bytes summed into Y
BLOCK   CLR     BYTE
SYNC    JSR     RDBIT
        ROR     BYTE
        LDA     BYTE
        CMPA    #$3C
        BNE     SYNC
        JSR     RDBYTE
        STA     TYPE
        STA     SUM
        JSR     RDBYTE
        STA     LEN
        ADDA    SUM
        STA     SUM
        CLR     FIRST
        LDB     LEN
        BEQ     BKSUM
        JSR     RDBYTE
        STA     FIRST
        BRA     BKADD
BKLP    JSR     RDBYTE
BKADD   PSHS    A
        LDA     TYPE
        CMPA    #$01
        PULS    A
        BNE     BKNOY
        LEAY    A,Y             ; (A is a byte: add it unsigned)
        TSTA
        BPL     BKNOY
        LEAY    256,Y
BKNOY   ADDA    SUM
        STA     SUM
        DECB
        BNE     BKLP
BKSUM   JSR     RDBYTE
        LDB     #1
        CMPA    SUM
        BEQ     BKREC
        CLRB
BKREC   LDA     TYPE
        STA     ,U+
        LDA     LEN
        STA     ,U+
        STB     ,U+
        LDA     FIRST
        STA     ,U+
        RTS

RDBYTE  PSHS    B
        LDB     #8
        STB     BITS
RBLP    JSR     RDBIT
        ROR     BYTE
        DEC     BITS
        BNE     RBLP
        LDA     BYTE
        PULS    B,PC

* one bit -> C: a cycle timed rising edge to rising edge (cloadm.asm's), under 31 counts is a 1. No edge for
* 4 x 65536 counts: the end of the tape
RDBIT   PSHS    A,X
        CLR     TOUT
        LDX     #0
RB1     LDA     $FF20           ; wait while high
        LEAX    1,X
        BEQ     RBT1
RB1C    LSRA
        BCS     RB1
RB2     LDA     $FF20           ; then while low: the next rising edge ends the cycle
        LEAX    1,X
        BEQ     RBT2
RB2C    LSRA
        BCC     RB2
        CMPX    #31             ; 18 cycles a count: a 1 is about 21 counts, a 0 about 41
        PULS    A,X,PC
RBT1    BSR     TICK
        BRA     RB1C
RBT2    BSR     TICK
        BRA     RB2C
TICK    INC     TOUT
        PSHS    A
        LDA     TOUT
        CMPA    #4
        PULS    A
        BHS     ENDT
        RTS
ENDT    LEAS    7,S             ; (TICK's return, RDBIT's A, X and return)
        JMP     END

        ORG     $BFF0
        FDB     RESET,RESET,RESET,RESET,RESET,RESET,RESET,RESET
