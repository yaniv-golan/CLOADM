* ---------------- crunching: keywords to tokens ----------------
* CRUNCH: LINBUF (0-terminated) to CRNBUF, keywords replaced by their tokens (functions as $FF and the
* token; ELSE and ' as ':' and the token, a ':' that LIST does not show). Strings in quotes, REM and ' remarks
* and DATA up to the next ':' are copied as typed; '?' is PRINT [UM]. The longest keyword that matches wins.
* The result ends with three 0 bytes.
CRUNCH  PSHS    X,Y,U
        LDX     #LINBUF
        LDU     #CRNBUF
        CLR     <INQUOT
CR1     LDA     ,X
        LBEQ    CRDONE
        CMPA    #'"'
        BEQ     CRQUOT
        TST     <INQUOT
        BEQ     CR2
        CMPA    #':'            ; DATA: as typed up to a ':'
        BNE     CRCOPY
        CLR     <INQUOT
        BRA     CRCOPY
CR2     CMPA    #'&'            ; &H and &O numbers: their digits and letters as typed
        BNE     CR2A
        STA     ,U+
        LEAX    1,X
CRH1    LDA     ,X
        CMPA    #'0'
        BLO     CR1
        CMPA    #'9'
        BLS     CRH2
        CMPA    #'A'
        BLO     CR1
        CMPA    #'Z'
        BHI     CR1
CRH2    STA     ,U+
        LEAX    1,X
        BRA     CRH1
CR2A    CMPA    #'?'
        BNE     CR3
        LDA     #T_PRINT
        BRA     CRCOPY
CR3     CMPA    #' '
        BEQ     CRCOPY
        BSR     KWMAT
        BCS     CRTOK
        LDA     ,X
        BRA     CRCOPY
CRTOK   LDB     #$FF
        TST     <KWFN
        BNE     CR3B
        LDB     #':'            ; ELSE and ' are stored with a ':' before them [BB bb1 probe-tokens]
        CMPA    #T_ELSE
        BEQ     CR3B
        CMPA    #T_APOS
        BNE     CR4
CR3B    STB     ,U+
CR4     STA     ,U+
        LDB     <KWLEN
        ABX
        TST     <KWFN
        BNE     CR1
        CMPA    #T_REM
        BEQ     CRREST
        CMPA    #T_APOS
        BEQ     CRREST
        CMPA    #T_DATA
        BNE     CR1
        INC     <INQUOT
        BRA     CR1
CRCOPY  STA     ,U+
        LEAX    1,X
        BRA     CR1
CRQUOT  STA     ,U+             ; a string: copied with its quotes
        LEAX    1,X
        LDA     ,X
        BEQ     CRDONE
        CMPA    #'"'
        BNE     CRQUOT
        BRA     CRCOPY
* A remark copies raw characters, including the terminator. Tape input charges the copying separately from the
* keyword search. The three pauses in bb8 cas-multi's LONG bound the cost of the long REM tails.
REMDLY  EQU     52              ; 260 cycles of countdown per copied byte [OWN fit]
CRREST  TST     <CLDBAS
        BLE     CRRAW
        LDB     #REMDLY
CRPAD   DECB
        BNE     CRPAD
CRRAW   LDA     ,X+
        STA     ,U+
        BNE     CRREST
        LEAU    -1,U
CRDONE  CLR     ,U+
        CLR     ,U+
        CLR     ,U+
        PULS    X,Y,U,PC

* KWMAT: the keyword at X, the first complete one found: no word in the tables prefixes another, so it is the only one.
* Its first character is in A (a digit starts none, so it is not looked up: a program as text loads its lines about as
* fast as the original does [BB bb8 cas-multi]). C set if one matches: A = its token, KWFN nonzero for a function,
* KWLEN its length. Keeps X, U.
KWMAT   PSHS    X,U
        CMPA    #'0'            ; (a digit starts none: not looked up)
        BLO     KW0
        CMPA    #'9'
        BLS     KWNO
KW0     CLR     <KWLEN
        LDU     #KWSTMT
        LDY     #$80
        BSR     KWSCAN
        LDU     #KWFUNC
        LDY     #$180
        BSR     KWSCAN
KWEND   LDA     <KWTOK
        LDB     <KWLEN
        NEGB                    ; C set exactly when a keyword length was saved
        PULS    X,U,PC
KWNO    CLRB
        PULS    X,U,PC
* KWSCAN: compare the text at the saved X (2,S) with each entry at U. Y's low byte is the token and its high
* byte selects the table (0 statement, 1 function). No word in the two published tables prefixes another
* (tested), so a complete match already identifies the token. Tape input returns to KWMAT at once. Typed input
* finishes the table walks to retain its line-entry pace [BB bb8 cas-cloadm2, bb11 cas-skipf-end].
KWSCAN  LDA     ,U
        BEQ     KSDONE
        LDX     2,S             ; the text (KWMAT's saved X)
KS2     LDA     ,U+
        PSHS    A
        ANDA    #$7F
        CMPA    ,X+
        BNE     KSMISS
        TST     ,S+
        BPL     KS2
* A complete word. Save its length, token and table.
        TFR     X,D
        SUBD    2,S
        STB     <KWLEN
        TFR     Y,D
        STB     <KWTOK
        STA     <KWFN
        TST     <CLDBAS
        BLE     KSNEXT
        LEAS    2,S             ; discard the return into KWMAT and use its common result path
        BRA     KWEND
KSNEXT  LEAY    1,Y
        BRA     KWSCAN
KSMISS  TST     ,S+
        BMI     KSNEXT          ; that was the last letter
KSM1    TST     ,U+
        BPL     KSM1
        BRA     KSNEXT
KSDONE  RTS
