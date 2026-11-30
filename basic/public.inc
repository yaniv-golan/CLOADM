* Indirect CHROUT keeps the machine caller's registers. Only a transition
* into printer output primes the PIA. Keyboard hooks see the character.
PUBOUT  PSHS    D,X
        JSR     $0167
        LDB     <DEVNUM
        CMPB    <LASTDEV
        BEQ     PUBSEND
        STB     <LASTDEV
        CMPB    #$FE
        BNE     PUBSEND
        LDX     #1606
PUBWAIT STB     PIA0B
        TFR     B,B
        LEAX    -1,X
        BNE     PUBWAIT
        LDB     #49
        JSR     SD1             ; five cycles per pass after the last port write
PUBSEND JSR     CHROUT
        PULS    D,X,PC

* Preserve the parsed line number through each RUN hook. The numbered
* form of RUN looks up the updated D after closing the cassette.
RUNHKS  LDD     <BINVAL
        JSR     $0173
        JSR     $0176
        JSR     $0194
        STD     <BINVAL
        JMP     CLO1

FPOPS   FDB     MOVMF,MOVFM,FMULX,FADDX,FDIVR,FDIVX,FSUBX
