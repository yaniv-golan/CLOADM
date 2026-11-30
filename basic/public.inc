* The low RAM clear and vector installation are complete. Warm reset
* bypasses this initialization. Keep X for the character-fetch copy.
HOOKINI LDU     #HOOKS
        LDD     #$394B          ; RTS, 75 slots/bytes to fill
HKFILL  STA     ,U+
        DECB
        BNE     HKFILL
        LDU     #ZCHRGET
        RTS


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

FPOPS   FDB     MOVMF,MOVFM,FMULX,FADDX,FDIVR,FDIVX,FSUBX
