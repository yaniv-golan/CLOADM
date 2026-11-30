* Machine-code tape entry points [OWNER-SPEC step 3b].
* Wait for an actual alternating byte. With no transitions CRBIT never
* supplies such a window. Leave the remainder of the leader to BLKIN.
CSRDON  JSR     CMSTD
CSRWAIT JSR     CRBIT
        ROR     <CBYTE
        LDA     <CBYTE
        CMPA    #$55
        BNE     CSRWAIT
        LDB     #11
        CLRA
        ORCC    #1
        RTS
