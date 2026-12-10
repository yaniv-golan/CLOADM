* ---------------- string functions, CLEAR ----------------
* Each function starts on the character after its token [UM for what each returns].

* COMBYT: a ',' and an expression 0-255 into B
COMBYT  JSR     <ZCOMMA
        JMP     <ZGETBYT
* STRFN: ( string expression ): X = the string, B = its length (FRESTR)
STRFN   JSR     <ZLPAREN
STRFN1  JSR     EVSTR
        JSR     <ZRPAREN
        JMP     FRESTR
* LEN(s$)
LEN     BSR     STRFN
        BRA     GIVB
* ASC(s$): the first character's code (?FC ERROR for an empty string)
ASC     BSR     STRFN
        TSTB
        LBEQ    ASCFC
        LDB     ,X
        BRA     GIVB
* CHR$(n)
CHRS    JSR     <ZLPAREN
        JSR     <ZGETBYT
        PSHS    B
        JSR     <ZRPAREN
        FCB     $8C             ; keep the character already stacked, skip PSHS A
CHR1    PSHS    A
        LDB     #1              ; start [BB bb8 ram-ptr25])
        JSR     GETSPA
        PULS    A
        STA     ,X
        JMP     MKTMP
* LEFT$(s$, n), RIGHT$(s$, n), MID$(s$, m [, n])
LEFTS   BSR     STRARG
        BSR     COMBYT
        STB     <SBCNT
        CLR     <SBSTRT
        BRA     SUBEND
RIGHTS  BSR     STRARG
        BSR     COMBYT
        STB     <SBCNT
        LDX     ,S
        LDB     ,X              ; the start: length - n, or 0
        SUBB    <SBCNT
        BCC     RS1
        CLRB
RS1     STB     <SBSTRT
        BRA     SUBEND
* GIVNUM: a function's numeric result D (signed 16-bit) into FAC
GIVB    CLRA                    ; (GIVB: B, 0-255)
GIVNUM  CLR     <VALTYP
        JMP     GIVABF
* STRARG: ( string expression : STRPTR, and the descriptor pushed under the caller's return address
STRARG  JSR     <ZLPAREN
        JSR     EVSTR
        PULS    U
        LDX     <STRPTR
        PSHS    X
        JMP     ,U
* STRCPY: a new temporary string holding the B bytes at X (not in the string space)
STRCPY  PSHS    X
        JSR     GETSPA
        PULS    U
        PSHS    B,X
        JSR     CPYSS
        JMP     PULMK

MIDDLY  EQU     1
MIDS    BSR     STRARG
        LDB     #MIDDLY         ; MID$'s wait [BB ram-pointers2: B$=MID$("HELLO",2,2)+"X"]
MID1    DECB
        BNE     MID1
        BSR     COMBYT
        TSTB
        LBEQ    STRFC           ; the first character is 1
        DECB
        STB     <SBSTRT
        LDB     #255
        STB     <SBCNT
        JSR     <ZCHKCOM
        BNE     SUBEND
        JSR     <ZCHRGET
        JSR     <ZGETBYT
        STB     <SBCNT
SUBEND  JSR     <ZRPAREN
        PULS    X
* SUBSTR: SBCNT characters from SBSTRT of the string of the descriptor at X (as many as there are)
SUBSTR  PSHS    X
        LDB     ,X
        SUBB    <SBSTRT
        BHI     SS1
        CLRB                    ; starting past the end: empty
SS1     CMPB    <SBCNT
        BHS     SS2
        STB     <SBCNT
SS2     LDB     <SBCNT
        JSR     GETSPA          ; (may move the string: its address is read after)
        LDU     ,S
        LDU     2,U
        PSHS    B,X
        LDB     <SBSTRT
        CLRA
        LEAU    D,U
        LDB     ,S
        JSR     CPYSS
        PULS    B,U
        PULS    X
        PSHS    B,U
        JMP     FREMK           ; the argument's temporary freed, then the result made

* RSTTMP resets the string descriptor stack and the variable lookup flags at statement entry.
RSTTMP  PSHS    X               ; (and PTRGET's modes: a new statement starts)
        LDX     #TMPDSC
        STX     <TEMPPT
        CLR     <DIMFLG
        CLR     <VARCRE
        PULS    X,PC

* VAL(s$): the number at the start of the string (0 if there is none), read in place with a 0 put after it for
* the while. An error in the number (?OV ERROR) leaves that 0 there: after 40 X=VAL("1E99") the line lists as
* 40 X=VAL("1E99 [BB bb1 review-fixes]. A string that starts with & (after spaces) is read as &H and &O are in an
* expression: VAL("&HFFFF") is 65535, VAL("&H10000") ?OV ERROR, VAL("&O8") 8, VAL("-&H10") 0 [BB bb10 num-val-hex]
VAL     JSR     STRFN
        LDU     <TXTPTR
        PSHS    U
        LEAU    -1,X
        STU     <TXTPTR
        ABX
        LDA     ,X
        PSHS    X,A
        CLR     ,X
        JSR     <ZCHRGET
        CMPA    #'&'
        BNE     VAL1
        JSR     HEXLIT
        BRA     VAL2
VAL1    JSR     FIN
VAL2    PULS    A,X
        STA     ,X
        PULS    D
        STD     <TXTPTR
        CLR     <VALTYP
        RTS

* INSTR([start,] s$, t$): where t$ first appears in s$ from position start, or 0
INSTR   JSR     <ZLPAREN
        LDB     #1
        STB     <SBSTRT
        JSR     EVAL
        TST     <VALTYP
        BNE     IN1
        JSR     CNVBYT
        TSTB
        BEQ     STRFC
        STB     <SBSTRT
        JSR     <ZCOMMA
        JSR     EVSTR
IN1     LDX     <STRPTR
        PSHS    X
        JSR     <ZCOMMA
        JSR     STRFN1          ; t$: X, B
        STX     <TMPPTR
        STB     <SBCNT
        PULS    X
        JSR     FRETMP          ; s$: X, B
        STB     <TMPCNT
        LDB     <SBSTRT         ; positions start-1 .. len(s) - len(t)
        DECB
        STB     <TMPCNT+1
IN2     LDA     <TMPCNT         ; room left for t$ from here? None (the start past s$'s end): 0, an empty t$ too
        SUBA    <TMPCNT+1       ; [BB bb16 str-instr-empty-edges: INSTR(1,"","") and INSTR(3,"AB","") are 0]
        BLS     INNO
        CMPA    <SBCNT
        BLO     INNO
        LDB     <SBCNT
        BEQ     INYES           ; an empty t$ is found at once
        PSHS    X
        LDB     <TMPCNT+1
        CLRA
        LEAX    D,X
        LDB     <SBCNT
        LDU     <TMPPTR
IN3     LDA     ,X+
        CMPA    ,U+
        BNE     IN4
        DECB
        BNE     IN3
        PULS    X
        BRA     INYES
STRFC   JMP     <ZFCERR
IN4     PULS    X
        INC     <TMPCNT+1
        BRA     IN2
INYES   LDB     <TMPCNT+1
        INCB
        FCB     $21
INNO    CLRB
        JMP     GIVB

* STRING$(n, c) or STRING$(n, c$): n of the character
STRNGS  JSR     <ZLPAREN
        JSR     <ZGETBYT
        PSHS    B
        JSR     <ZCOMMA
        JSR     EVAL
        TST     <VALTYP
        BNE     SG1
        JSR     CNVBYT
        BRA     SG2
SG1     JSR     FRESTR
        TSTB
        BEQ     STRFC
        LDB     ,X
SG2     PSHS    B
        JSR     <ZRPAREN
        LDB     1,S
        JSR     GETSPA
        PULS    A
        PSHS    X
        TSTB
        BEQ     SG4
SG3     STA     ,X+
        DECB
        BNE     SG3
SG4     PULS    X
        PULS    B
        BRA     IKMK

* HEX$(n): n (0-65535) in hexadecimal, no leading zeros
HEXS    JSR     <ZFNARGN
        JSR     GETADR
        LDX     #FBUFFR+4       ; write from the units nibble towards the most significant one
        CLR     ,X
HXS1    PSHS    B
        ANDB    #15
        ADDB    #'0'
        CMPB    #'9'
        BLS     HXS2
        ADDB    #7
HXS2    STB     ,-X
        PULS    B
        LSRA
        RORB
        LSRA
        RORB
        LSRA
        RORB
        LSRA
        RORB
        BNE     HXS1            ; the shifted low byte, then the high byte
        TSTA
        BNE     HXS1
        JMP     STRZ            ; at least one digit, including for zero
SPACERR JMP     OMERR

* INKEY$: the key pressed since the last look, or an empty string
INKEY   JSR     KEYIN
        LBNE    CHR1
IK1     CLRB
IKMK    JMP     MKTMP

* CLEAR [string space [, top of memory]]: no variables, the string space set, the stack emptied [UM]
CLEAR   BEQ     CL3
        JSR     EVADR
        STD     <TMPPT2         ; preserve the visible scratch word
        PSHS    D               ; top evaluation may allocate an array and reuse both parser temporaries
        LDD     <MEMTOP
        STD     <TMPCNT         ; the top: as it was, or as given
        JSR     <ZCHKCOM
        BNE     CL1
        JSR     EVADR0
        SUBD    #1              ; the top given is the last byte used: stored as top - 1 [BB 532]
        LBMI    FCERR           ; only tops 1 through $8000 give a nonnegative top minus one
        STD     <TMPCNT
CL1     JSR     ENDCHK
        LDD     <TMPCNT         ; the new bottom of the string space: top - size, above the variables
        SUBD    ,S++            ; subtract the saved string space and release its stack word
        BLO     SPACERR
        PSHS    D
        LDD     <VARTAB
        ADDD    #128
        CMPD    ,S
        PULS    D
        BHI     SPACERR
        STD     <STRBOT
        LDD     <TMPCNT
        STD     <MEMTOP
CL3     JSR     CLRVAR
        LDS     <STRBOT
        JMP     NEWSTT

* MSSTR: the string expression at the text pointer as the command string of DRAW and PLAY
* (mini.inc; here so that a routine starts at $A000: docs/clean-room-basic.md section 3)
MSSTR   JSR     EVFREE
        STX     <MSPTR
        STB     <MSCNT
        CLR     <MSDEP
        RTS
