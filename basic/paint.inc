* ---------------- PAINT ----------------
* Scan each horizontal run in mode pixels. D holds its row and column. Push
* one seed at the left end of each open stretch above, then below, so the
* LIFO order and the three bytes per pending seed (including the sentinel)
* preserve the CHKSTK threshold. A byte of uniform border or fill colour
* cannot contain another seed. PNBYTE is its last native column modulo 8 or 4.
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
        LDA     <GXY+3
        LDB     <GXY+1
        PSHS    D               ; native seed below the native limits
        LDD     #$BFFF
        PSHS    D
        LDA     2,X
        LSRA
        BCC     PN1
        LSR     1,S
        LSR     3,S
PN1     LSRA
        BCC     PN2
        LSR     ,S
        LSR     2,S
PN2     PULS    D
        STD     <PYMAX
        PULS    D
        BRA     PNSEED
PNPOP   PULS    A,B,DP
        CMPA    #255
        BEQ     PNDONE
PNSEED  BSR     PTEST
        BEQ     PNPOP
PNLEFT  TSTB
        BEQ     PNRUN
        DECB
        BSR     PTEST
        BNE     PNLEFT
        INCB
PNRUN   STB     <PL
PNPIX   BSR     PMARK
        BEQ     PNEND
        CMPB    <PXMAX
        BEQ     PNFULL
        INCB
        BRA     PNPIX
PNEND   DECB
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
        BRA     PNPOP
PNDONE  RTS

* PTEST leaves Z set on border or paint, PMARK also paints an open pixel.
PMARK   PSHS    D
        BSR     PNTEST
        BEQ     PNREST
        JSR     PLOTM
        ANDCC   #$FB
PNREST  PULS    D,PC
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
        BNE     PNADV
        COM     <PFLAG
        JSR     CHKSTK
        PSHS    A,B,DP
        BRA     PNADV
PNCLOSE CLR     <PFLAG
        PSHS    A
        LDA     ,X              ; a uniformly blocked byte cannot start a seed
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
