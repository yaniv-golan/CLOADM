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

* Enter the block scanner with the motor as the caller left it. The
* internal reader leaves the received checksum in A and Z from CMPA.
BLKIN   LDX     <CBPTR
        LDB     #4
        JSR     CRSCAN
        PSHS    CC
        STA     <CRSUM
        LDA     <CBTYP
        PULS    CC
        ORCC    #1
        RTS

WRTLDR  JSR     CMSTD
        JSR     CWLEAD
        LDA     #$55
        ORCC    #5
        RTS

BLKOUT  LDX     <CBPTR
        JSR     CW2
        LDA     #$55
        ORCC    #5
        RTS

* The low RAM clear and vector installation are complete. Warm reset
* bypasses this initialization. Keep X for the character-fetch copy.
HOOKINI LDU     #HOOKS
        LDA     #$39
HKFILL  STA     ,U+
        CMPU    #HOOKS+75
        BNE     HKFILL
        LDU     #ZCHRGET
        RTS

* POS returns the column of the text cursor.
POS     LDB     <CURPOS+1
        ANDB    #31
        JMP     GIVB
