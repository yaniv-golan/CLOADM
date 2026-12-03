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

