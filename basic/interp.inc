* ---------------- the main loop and the statement runner ----------------

* READY: print OK and take lines
READY   JSR     $01A3           ; direct completion, including a tape load
        CLR     <DIMFLG         ; also clear interrupted variable lookups after an error
        CLR     <VARCRE
        LDS     <BASESP         ; (above it: the FOR and GOSUB frames CONT needs, or nothing)
        JSR     NEWLN0
        JSR     PRMSG
        FCC     "OK"
        FCB     13,0
* MAIN: one typed line: a numbered line goes into the program, anything else runs at once
MAIN    LDS     <BASESP
        CLR     <JMPFLG
        JSR     LINEIN
        BCS     MAIN            ; BREAK: the line is dropped
MAINLN  LDD     #$FFFF          ; (EDIT's line comes in here)
        STD     <CURLIN
        JSR     TOKLINE          ; tokenize and position the input pointer
        BEQ     MAIN            ; an empty line
        BCC     DIRECT
        JSR     <ZLINGET          ; a line number: BINVAL
        JSR     EDLINE          ; store, replace or delete the line
        BRA     MAIN
NEWEOL  JSR     DIRCHK
        BEQ     DIREND          ; the end of a direct line
        LDD     1,X             ; the next line's link: 0 is the end of the program
        BEQ     PRGEND
        LDD     3,X
        STD     <CURLIN
        LEAX    4,X
        STX     <TXTPTR
NEWTRC  TST     <TRCFLG
        BNE     TRCPRT
NEWST1  JSR     $01A3           ; a following colon or numbered line
        JSR     BRKTST
        BCC     NEWST2
        JMP     STOPBK
* EXECST: run the statement starting with A (CHRGET's flags)
EXECST  BEQ     EXRTS           ; an empty statement
        JSR     $019A           ; the next statement
        JSR     $0197           ; an actual statement, including one following a text load
        TSTA
        BPL     EXLET           ; a variable: LET
        CMPA    #T_SLAST        ; the words that are not statements (TO, THEN, the operators): ?SN ERROR
        BHI     EXEXT
        ASLA                    ; (the token's bit 7 goes: twice its place in the table)
        LDX     #STMTDS
        LDX     A,X
        JSR     <ZCHRGET        ; past the token
        JMP     ,X
NEWST2  LDX     #TMPDSC         ; RSTTMP
        STX     <TEMPPT
        STS     <FRMSP          ; the stack and the text where this statement starts (BREAK in INPUT)
        LDX     <TXTPTR
        STX     <STMTXT
        JSR     <ZCHRGET
        BSR     EXECST
        TST     <JMPFLG
        BEQ     NEWSTT
NEWJMP  CLR     <JMPFLG
        BRA     NEWTRC
* NEWSTT: the next statement. Statements are called from here and return here (RTS) with the text pointer
* on the character after them; the stack below this point holds only FOR and GOSUB frames. A statement that
* jumps (GOTO and the others) points the text pointer at the byte before a line's text and sets JMPFLG.
NEWSTT  LDX     <TXTPTR
        LDA     ,X
        BEQ     NEWEOL
        CMPA    #':'
        BEQ     NEWST1
        CMPA    #T_ELSE         ; the end of a THEN part: the rest of the line is skipped
        BNE     EXSN            ; something after a complete statement (the ?SN shared)
        JSR     REM
        BRA     NEWSTT
DIRECT  LDX     <TXTPTR
        LEAX    -1,X
        STX     <TXTPTR
        BRA     NEWST1

DIREND  JMP     READY
PRGEND  JSR     END1            ; the end of the program is an END: CONT there ends again [BB bb1 flow-cont]
* TRON: each line's number in brackets as it starts [UM]
TRCPRT  LDA     #'['
        JSR     <ZCHROUT
        LDD     <CURLIN
        JSR     LINPRT
        LDA     #']'
        JSR     <ZCHROUT
        BRA     NEWST1

EXLET   JMP     LET
EXEXT   CMPA    #$FF
        BNE     EXSN
EXFUNC  JSR     <ZCHRGET        ; a function name as a statement: TIMER = n
        CMPA    #T_TIMERF
        BNE     EXSN
        JSR     <ZCHRGET
        JMP     TIMERS
EXRTS   RTS

CONT    BNE     EXSN
        LDD     <OLDTXT
        LBEQ    CNERR
CONT1   STD     <TXTPTR
        LDD     <OLDLIN
        STD     <CURLIN
        LDS     <BASESP
        TST     <CONTMD
        BNE     NEWST2
CONT2   JMP     NEWSTT



* Both RAM entries fetch through TXTPTR and the patchable jump before reaching here.
CGREST  CMPA    #' '
        BEQ     CGSPACE
        NOP                     ; two cycles per non-space fetch [BB timing loops]
CGFLAG  CMPA    #T_ELSE         ; ELSE ends a statement too
        BEQ     CG2
        CMPA    #':'
        BHS     CG2             ; ':' and above: no digit; Z set for ':'
        SUBA    #'0'
        SUBA    #-'0'           ; C set for '0'-'9', Z set for 0; A unchanged
CG2     RTS
EXSN    JMP     <ZSNERR

* CHKCOM: CHRGOT, and Z set for a ','
CHKCOM  JSR     <ZCHRGOT
        CMPA    #','
        RTS
* ENDCHK: the statement must end here (?SN ERROR)
ENDCHK  JSR     <ZCHRGOT
        BNE     EXSN
        RTS
* SYNCHR: the character at the text pointer must be B; take it and the next one. SYNEQ: it must be =
LPAREN  LDB     #'('            ; LPAREN, RPAREN, COMMA: the character must be ( ) or , ; take it
        FCB     $8C             ; (CMPX #: skips the next LDB, as the two below)
RPAREN  LDB     #')'
        FCB     $8C
COMMA   LDB     #','
        FCB     $8C
SYNEQ   LDB     #T_EQ
SYNCHR  CMPB    [TXTPTR]
        BNE     EXSN
CGSPACE JMP     <ZCHRGET        ; spaces and matched punctuation both advance the RAM fetcher
* Align the visible prompt cursor with the reference field after normal line output.
CLRTOP  LDX     #666            ; two extra eight-cycle passes pay for the shared return
        CLRA
        CLRB
        LBRA    DELAYX          ; X and D return zero at the same cold-start cycle

LINROOM RMB     1               ; one available byte before the line-number reader

* LINGET: a line number at the text pointer into BINVAL (and D); ?SN ERROR at 64000 and over [UM].
* Leaves the text pointer on the first character after it, with CHRGOT's flags.
LINGET  CLRA
        CLRB
        STD     <BINVAL
        JSR     <ZCHRGOT
        BRA     LGMORE
LG1     SUBA    #'0'
        BSR     LGDIG
        JSR     <ZCHRGET
LGMORE  BCS     LG1
LG2     LDD     <BINVAL
        RTS

* Append one decimal digit in A to BINVAL, rejecting line numbers above 63999.
LGDIG   STA     <RNLEN
        LDD     <BINVAL
        CMPA    #25             ; $1900 * 10 = 64000
        BHS     EXSN
        ASLB                    ; x 10
        ROLA
        ASLB
        ROLA
        ADDD    <BINVAL
        ASLB
        ROLA
        ADDB    <RNLEN
        ADCA    #0
        STD     <BINVAL
        RTS

* ---------------- END, STOP, CONT, REM, TRON, TROFF ----------------
* CONTMD: 0 = CONT goes on after the statement at OLDTXT (STOP, END); 1 = OLDTXT is just before a statement
* (BREAK). BASESP keeps the stack as it was, so the FOR and GOSUB frames are there for CONT.
END     BNE     GOSN
END1    CLR     <CONTMD
        BSR     DIRCHK
        BEQ     ENDRUN
        LDD     <TXTPTR
        STD     <OLDTXT
        LDD     <CURLIN
        STD     <OLDLIN
        LEAX    2,S             ; (under NEWSTT's return address: the frames)
        STX     <BASESP
ENDRUN  BRA     STOP3

STOP    BNE     GOSN
        CLR     <CONTMD
        LEAX    2,S
        BRA     STOP0X
STOPIN  LDD     <STMTXT         ; BREAK while INPUT waits: CONT runs the INPUT again
        STD     <TXTPTR
        LDX     <FRMSP
        FCB     $8C             ; skip TFR S,X with the saved frame pointer in X
STOPBK  TFR     S,X             ; BRKTST has already returned to the dispatcher
STOPB1  LDA     #1
        STA     <CONTMD
STOP0X  STX     <BASESP
STOP0   BSR     DIRCHK
        BEQ     STOP1
        STD     <OLDLIN
        LDD     <TXTPTR
        STD     <OLDTXT
STOP1   JSR     PRMSG
        FCB     13              ; one CR whatever the column: an empty line at the start of a line, else it ends
*                                 the line [BB bb1 flow-cont, bb2 flow-stop-col]
        FCN     "BREAK"
        BSR     DIRCHK
        BEQ     STOP2
        JSR     PRTIN
STOP2   JSR     CRLF
STOP3   JMP     READY



* DIRCHK: D = the line running; Z set in direct mode
DIRCHK  LDD     <CURLIN
        CMPD    #$FFFF
        RTS

* NXTOK: the next byte of the line at X outside strings, function tokens' second bytes and remarks; Z set at the
* end of the line (X is then past its 0)
NXTOK   LDA     ,X+
        BEQ     NXT9
        CMPA    #'"'
        BNE     NXT2
NXT1    LDA     ,X+
        BEQ     NXT9
        CMPA    #'"'
        BNE     NXT1
        BRA     NXTOK
NXT2    CMPA    #$FF
        BNE     NXT3
        LEAX    1,X
        BRA     NXTOK
NXT3    CMPA    #T_REM
        BEQ     NXT4
        CMPA    #T_APOS
        BNE     NXT9
NXT4    LDA     ,X+
        BNE     NXT4
NXT9    RTS
* The GO/RETURN and END/STOP error branches can all reach this jump.
GOSN    JMP     <ZSNERR

* ---------------- GOTO, GOSUB, RETURN ----------------
* GO TO n / GO SUB n
GO      CMPA    #T_SUB
        BEQ     GOSUB
        CMPA    #T_TO
        BNE     GOSN
GOTO    JSR     <ZCHRGET
GOTO1   BCC     GOSN
        JSR     <ZLINGET
* JUMPTO: go to line BINVAL (?UL ERROR if there is none)
JUMPTO  JSR     FNDLIN          ; X = the line, C set if found
        LBCC    ULERR
JMP1    LEAX    3,X             ; the byte before the line's text
        STX     <TXTPTR
        LDD     <BINVAL
        STD     <CURLIN
        INC     <JMPFLG
        RTS
GSDLY   EQU     53              ; GOSUB's delay: 5 cycles a step (with RETURN's 24 for the statement's end)

* a GOSUB frame on the stack: marker, CURLIN, TXTPTR (on the character after the line number) [OWN]
GOSUB   JSR     <ZCHRGET
        BCC     GOSN
        JSR     <ZLINGET
GOSUB1  PULS    U               ; NEWSTT's return address (ON ... GOSUB comes in here, its line in BINVAL)
        LDB     #GSDLY          ; a delay: ours would be faster than the original otherwise [BB ram-pointers2,
GSD1    DECB                    ; 2026-11-26: 500 GOSUB/RETURN passes take 83 fields on it]
        BNE     GSD1
        BSR     CHKSTK
        LDB     #T_GO           ; the frame, from the marker up
        LDX     <CURLIN
        LDY     <TXTPTR
        PSHS    B,X,Y
        PSHS    U
        BRA     JUMPTO

RETURN  BNE     GOSN
        PULS    U
RET1    CMPS    <STRBOT
        BHS     RGERR
        LDA     ,S
        CMPA    #T_GO
        BEQ     RET2
        LEAS    FORSIZ,S        ; a FOR frame inside the subroutine: dropped
        BRA     RET1
RET2    LDD     1,S             ; back after the line number, then on to the end of the GOSUB statement as DATA
        STD     <CURLIN         ; goes: what stands there now is passed over [BB bb8 ram-ptr25: a direct GOSUB whose
        LDX     3,S             ; INPUT reply was written over the typed line comes back to OK, no error]
        LEAS    5,S
        PSHS    U
        LBRA    DS1
RGERR   LDB     #ERR_RG
        JMP     <ZERROR

* CHKSTK: room for another frame (and expression work) between the arrays and the stack, or ?OM ERROR
CHKSTK  PSHS    D
        TFR     S,D
        SUBD    #64
        CMPD    <ARYEND
        BLO     CHKOM
        PULS    D,PC
CHKOM   JMP     OMERR

FORSIZ  EQU     17

* ---------------- RUN, NEW, CLS ----------------
* RUN [n]: a cassette file open is closed first, as CLOSE does [BB bb8 cas-data-errors: an output file's last block
* and end of file written before the program's own OPEN]
RUN     BEQ     RUN1
        BCC     RUNARG
        JSR     <ZLINGET          ; RUN n
        JSR     RUNHKS
        JSR     CLRVAR
        LDS     <STRBOT
        BSR     JUMPTO
        JMP     NEWJMP
RUN1    JSR     RUNHKS
        LDX     <TXTTAB
        LEAX    -1,X            ; the 0 before the program: NEWSTT takes the first line
        STX     <TXTPTR
        CLRA
        CLRB
        STD     <CURLIN
        JMP     CL3

* A quoted filename without DOS gives ?UL [BB bb21 dos-nodisk-load].
RUNARG  CMPA    #'"'
        LBEQ    ULERR
        JMP     <ZSNERR
