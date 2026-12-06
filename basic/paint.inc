* PAINT colours each horizontal span as soon as it is found. A pending scan
* holds a pixel mask, the span width minus one, and two neighbour addresses.
* U advances one native pixel. A start on the fill colour can revisit a span
* up to its border; new seeds on adjacent rows must still be open [BB bb18].
PBORD   EQU     BINVAL+1
PSTOP   EQU     USKIND
PLBASE  EQU     TMPPTR
PLMASK  EQU     TMPCNT
PLEN    EQU     TMPCNT+1
PCOUNT  EQU     USPOS
* The parsed coordinates are available as scratch after GPIXAD.
PWIDE   EQU     GXY
PFIRST  EQU     GXY+1
PWIDTH  EQU     GXY+3
PENDPG  EQU     USFLG
PBIT    EQU     GXY+2
POTHER  EQU     USK
PSEG    EQU     USEXP
PSCAN   EQU     USDSC
PSMASK  EQU     USNA
PROWRET EQU     TMPPT2
PAINT   JSR     GXYRP
        JSR     FGOPT
        PSHS    B
        JSR     OPTCOL
        JSR     COLVAL
        STB     <PBORD
        PULS    B
        JSR     COLVAL
        STB     <GCOLB
        LDA     <GXY+1
        LDB     <GXY+3
        JSR     GPIXAD
        PSHS    A,X
        LDX     #270            ; fixed PAINT setup cost, calibrated with bb18
        JSR     DELAYX
        LDX     <GMENT
        LDA     1,X
        LSRA
        LSRA
        LSRA
        ADDA    <GBEG
        CLRB
        STD     <PENDPG
        LDB     2,X
        ANDB    #$30
        STB     <PWIDTH
        DECB
        STB     <PWIDE
        BSR     PNSTEP
PNMODE  CLR     <PSTOP
        PULS    A,X
        CLRB
        PSHS    B,DP,X,Y       ; zero mask marks the bottom of the work stack
        BSR     PTEST
        BNE     PNSTART
        COM     <PSTOP
        BSR     PBOUND
        BEQ     PNPOP
        TST     <PBORD
        BNE     PNSTART
        LEAU    >PNOLD-PNMONO,U  ; slower native-pixel step on a filled row against border zero
PNSTART BSR     PNFILL
PNWORK  STD     <PSEG
        STY     <POTHER
        BSR     PROW
        LDX     <POTHER
        BSR     PROW
PNPOP   PULS    D,X,Y
        TSTA
        BNE     PNWORK
        RTS

PNSTEP  LDA     3,X
        STA     <PFIRST
        LDU     #PNMONO
        ASLA
        BPL     PNSTRT
        LEAU    1,U            ; enter at the first of two shifts for two-bit pixels
PNSTRT  RTS

* PTEST accepts only a fresh seed. PBOUND checks the border alone. Both save
* the mask for PLOTM, which returns with A changed.
PHORIZ  TST     <PSTOP
        BNE     PBOUND
PTEST   STA     <PBIT
        LDB     ,X
        EORB    <GCOLB
        BITB    <PBIT
        BEQ     PNTRET
PBOUND  STA     <PBIT
        LDB     ,X
        EORB    <PBORD
        BITB    <PBIT
PNTRET  RTS

* Find the left edge, paint right, then return the two neighbouring rows.
PNFILL
PNLEFT  STX     <PLBASE
        STA     <PLMASK
        TSTA
        BPL     PNLSH
        TFR     X,D
        BITB    <PWIDE
        BEQ     PNRUN
        LEAX    -1,X
        LDA     #1
        LDB     <PFIRST
        ASLB
        BPL     PNLTEST
        LDA     #3
        BRA     PNLTEST
PNLSH   LDB     <PFIRST
        ASLB
        BPL     PNL1
        ASLA
PNL1    ASLA
PNLTEST BSR     PHORIZ
        BNE     PNLEFT
PNRUN   LDX     <PLBASE
        LDA     <PLMASK
        LDB     #-1
        STB     <PLEN
        STA     <PBIT
PNPIX   JSR     PLOTM
        LDA     <PBIT
        INC     <PLEN
        JSR     ,U
        BEQ     PNFULL
        BSR     PHORIZ
        BNE     PNPIX
        JSR     PNENDS
PNFULL  LDX     <PLBASE
        LDB     <PWIDTH
        NEGB
        LEAY    B,X
        NEGB
        LEAX    B,X
        LDD     <PLMASK
PNDONE  RTS

* Save the return address while pending scans grow on S. Check room before
* painting each new span. A span wider than its parent can open a path back
* around it, so give each direction its own pending scan. U is a ROM address
* and serves as an out-of-page neighbour for a one-direction scan.
PROW    CMPX    <GBEG
        BLO     PNDONE
        CMPX    <PENDPG
        BHS     PNDONE
        PULS    D
        STD     <PROWRET
        LDD     <PSEG
        INCB
        STB     <PCOUNT
PNNEXT  BSR     PTEST
        BEQ     PNADV
        STX     <PSCAN
        STA     <PSMASK
        JSR     CHKSTK
        BSR     PNFILL
        CMPB    <PSEG+1
        BLS     PNBOTH
PNSPLIT PSHS    D,Y,U
        JSR     CHKSTK
        PSHS    D,X,U
        BRA     PNKEEP
PNBOTH  PSHS    D,X,Y
PNKEEP  LDX     <PSCAN
        LDA     <PSMASK
PNADV   DEC     <PCOUNT
        BEQ     PNEXIT
        JSR     ,U
        BRA     PNNEXT
PNEXIT  JMP     [PROWRET]
