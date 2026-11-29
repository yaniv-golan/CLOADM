* ---------------- PAINT ----------------
* Scan each horizontal run in mode pixels. D holds its row and column. Push
* one seed at the left end of each open stretch above, then below, so the
* LIFO order and the three bytes per pending seed (including the sentinel)
* preserve the CHKSTK threshold. A byte of uniform border or fill colour
* cannot contain another seed. Uniform zero bytes also need only one test. PNBYTE is its last native column modulo 8 or 4.
PL      EQU     TMPPTR
PR      EQU     TMPPTR+1
PYMAX   EQU     TMPCNT
PXMAX   EQU     TMPCNT+1
PBORD   EQU     BINVAL+1
PNBYTE  EQU     USPOS
PFLAG   EQU     BINVAL
PAINT   JSR     GXYRP
        LDB     <FGCOL
        JSR     OPTCOL
        PSHS    B
        JSR     OPTCOL
        JSR     COLVAL
        STB     <PBORD
        PULS    B
        JSR     COLVAL
        STB     <GCOLB
        LDX     <GMENT
        LDA     #7
        LDB     3,X
        ASLB
        BPL     PNW
        LSRA
PNW     STA     <PNBYTE
        LDA     #255            ; sentinel row; DP supplies the third stack byte
        PSHS    A,B,DP
        LDD     #$BFFF
        STD     <PYMAX          ; halve these inclusive native limits along with the seed
        LDA     <GXY+3
        LDB     <GXY+1
        PSHS    D
        LDA     2,X
        LSRA
        BCC     PN1
        LSR     <PXMAX
        LSR     1,S
PN1     LSRA
        BCC     PN2
        LSR     <PYMAX
        LSR     ,S
PN2     PULS    D
PNSEED  BSR     PTEST
        BEQ     PNPOP
PNLEFT  TSTB
        BEQ     PNRUN
        DECB
        BSR     PTEST
        BNE     PNLEFT
        INCB
PNRUN   STB     <PL
PNPIX   PSHS    D
        BSR     PNTEST
        BEQ     PNEND
        TSTA                    ; the high bit is set only for the first pixel
        BPL     PNONE
        TST     ,X              ; every pixel of an all-zero byte is open here
        BNE     PNONE
        LDA     #$FF
        LDB     <PNBYTE
        ORB     1,S
        STB     1,S
PNONE   JSR     PLOTM
        PULS    D
        CMPB    <PXMAX
        BEQ     PNFULL
        INCB
        BRA     PNPIX
PNEND   PULS    D
        DECB
PNFULL  STB     <PR
        TSTA
        BEQ     PNDOWN
        DECA
        BSR     PROW
        INCA
PNDOWN  CMPA    <PYMAX
        BEQ     PNPOP
        INCA
        BSR     PROW
PNPOP   PULS    A,B,DP
        CMPA    #255
        BNE     PNSEED
        RTS

* PTEST leaves Z set for fill or border. PNTEST also returns the pixel mask.
PTEST   PSHS    D
        BSR     PNTEST
        PULS    D,PC
PNTEST  EXG     A,B
        JSR     GPIXM
        PSHS    A
        LDB     ,X
        EORB    <GCOLB
        BITB    ,S
        BEQ     PNRET
        LDB     ,X
        EORB    <PBORD
        BITB    ,S
PNRET   PULS    A,PC

* Return address in Y while the pending stretches grow on the stack.
PROW    PULS    Y
        CLR     <PFLAG
        LDB     <PL
PNNEXT  BSR     PTEST
        BEQ     PNCLOSE
        TST     <PFLAG
        BNE     PNBULK
        COM     <PFLAG
        JSR     CHKSTK
        PSHS    A,B,DP
        BRA     PNBULK
PNCLOSE CLR     <PFLAG
PNBULK  PSHS    A
        LDA     ,X              ; every pixel here has the same open/closed state
        BEQ     PNSKIP
        CMPA    <GCOLB
        BEQ     PNSKIP
        CMPA    <PBORD
        BNE     PNKEEP
PNSKIP  ORB     <PNBYTE
PNKEEP  PULS    A
PNADV   CMPB    <PR
        BHS     PNEXIT
        INCB
        BRA     PNNEXT
PNEXIT  JMP     ,Y
