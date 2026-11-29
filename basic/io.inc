* ---------------- READ, DATA, RESTORE, INPUT, LINE INPUT ----------------

* GETITM: the next item of a list (DATA, or a typed INPUT line) for a variable of type VALTYP, the text pointer on
* the character before it. A number by FIN; a string in quotes, or up to the next ',' (and ':' when ITMCOL is
* set) or the end. The text pointer ends on the character after the item. C set if a number was badly formed.
GETITM  JSR     <ZCHRGET
        TST     <VALTYP
        BNE     GI2
        JSR     FIN
        JSR     <ZCHRGOT          ; a number must end the item
        BEQ     GIOK0
        CMPA    #','
        BEQ     GIOK
        ORCC    #1
        RTS
GIOK0   TST     <ITMCOL         ; (CHRGOT's Z is also set by ':' and ELSE: in a typed line those are text)
        BNE     GIOK
        NEGA
        RTS
GI2     CMPA    #'"'
        BNE     GI4
        JSR     STRLIT          ; in quotes: as a literal (the text pointer ends past it and the spaces after)
        BRA     GIOK
GI4     LDX     <TXTPTR
        PSHS    X               ; to the next ',' (or ':')
        CLRB
GI5     LDA     ,X
        BEQ     GI6
        TST     <ITMCOL         ; a record from the tape: to its end, commas too [BB bb4 cas-files: HELLO,42]
        BMI     GI5A
        CMPA    #','
        BEQ     GI6
        CMPA    #':'
        BNE     GI5A
        TST     <ITMCOL
        BNE     GI6
GI5A    INCB
        LEAX    1,X
        BRA     GI5
GI6     STX     <TXTPTR
        PULS    X
        JSR     MKTMP
GIOK    ANDCC   #$FE
        RTS

* READ variable, ...: each takes the next DATA item (?OD ERROR when there are no more)
READ    LDA     #1
        STA     <ITMCOL
RD1     BSR     RD6             ; 12 cycles per DATA item [BB time-ops: READ 32767]
        JSR     PTRNEW
        PSHS    X
        LDD     <TXTPTR         ; the program's text pointer kept; the DATA pointer used instead
        PSHS    D
        LDX     <DATPTR
        LDA     ,X
        CMPA    #','
        BEQ     RD4
* the next DATA statement: from here to its token (a function's byte after $FF is skipped)
RD2     JSR     NXTOK
        BNE     RD3F
        LDD     ,X              ; the end of a line: the next one
        BNE     RD2A
        LDB     #ERR_OD
        JMP     <ZERROR
RD2A    LDD     2,X
        STD     <DATLIN
        LEAX    4,X
        BRA     RD2
RD3F    CMPA    #T_DATA
        BNE     RD2
        LEAX    -1,X            ; on the DATA token: the item follows
RD4     STX     <TXTPTR
        JSR     GETITM
        BCC     RD5
        LDD     <DATLIN         ; a bad number in DATA: ?SN ERROR in the DATA's line
        STD     <CURLIN
        JMP     <ZSNERR
RD5     LDD     <TXTPTR
        STD     <DATPTR
        PULS    D
        STD     <TXTPTR
        PULS    X
        JSR     ASSIGN
        JSR     <ZCHKCOM
        BNE     RD6
        JSR     <ZCHRGET
        BRA     RD1
RD6     RTS

* INPUT ["prompt";] variable, ...: "? " (after the prompt), then a line typed; items separated by commas;
* "??" asks for more when the line ran out, ?REDO when a number was badly formed (the whole INPUT again),
* ?EXTRA IGNORED when there were too many [UM]. Only in a program (?ID ERROR). BREAK stops the program.
* INPUT #-1, LINE INPUT #-1: the same from the cassette data file open for input (cassette.inc), a record (a line
* ended by a carriage return) where a line is typed: no prompt, a string item runs to the record's end, commas and
* all; past the file's end ?IE ERROR [BB bb4 cas-files]; a bad number ?FD ERROR [OWN].
* ITMCOL is $FF while it reads the tape.
INPUT   LDB     #1
        BRA     INP0
LNINP   CLRB                    ; LINE INPUT: the whole line into one string
INP0    STB     <INPKND
        JSR     DIRCHK
        LBEQ    IDERR
        CLR     <ITMCOL
        JSR     <ZCHRGOT
        CMPA    #'#'
        BNE     INP0A
        LDB     #$FF            ; (open for input)
        JSR     CDEV
        STA     <ITMCOL
        NEG     <INPKND         ; (INPUT $FF: no "? ")
        JSR     <ZCOMMA
        BRA     INP1
INP0A   CMPA    #'"'
        BNE     INP1
        JSR     STRLIT          ; the prompt
        LDB     #';'
        JSR     SYNCHR
        JSR     FRESTR
        JSR     PRTN
INP1    LDD     <TXTPTR         ; where the variables are listed
        STD     <INPVAR
        STD     INPST
INP2    TST     <INPKND
        BLE     INP2A
        JSR     PRMSG
        FCN     "? "
INP2A   JSR     INLINE
        LDX     #LINBUF-1
        STX     INPPTR
        LDD     <INPVAR
        STD     <TXTPTR
        TST     <INPKND
        BEQ     LNI1
* each variable takes the next item
INP3    JSR     PTRNEW
        PSHS    X
        LDD     <TXTPTR
        STD     <INPVAR
        LDX     INPPTR
        STX     <TXTPTR
        CMPX    #LINBUF-1       ; the first item
        BEQ     INP3B
        LDA     ,X              ; the typed line ran out: ?? and another
        CMPA    #','
        BEQ     INP3B
INP3A   TST     <ITMCOL
        BMI     INP3C
        JSR     PRMSG
        FCN     "?? "
INP3C   BSR     INLINE
        LDX     #LINBUF-1
        STX     <TXTPTR
INP3B   JSR     GETITM
        BCC     INP4
        TST     <ITMCOL
        LBMI    FDERR
        LEAS    2,S             ; ?REDO: the whole INPUT again
        JSR     PRMSG
        FCC     "?REDO"
        FCB     13,0
        LDD     INPST
        STD     <INPVAR
        BRA     INP2
INP4    LDD     <TXTPTR
        STD     INPPTR
        LDD     <INPVAR
        STD     <TXTPTR
        PULS    X
        JSR     ASSIGN
        JSR     <ZCHKCOM
        BNE     INP5
        JSR     <ZCHRGET
        BRA     INP3
INP5    TST     <ITMCOL         ; anything left over? (from the tape: the rest of the record dropped, no message
        BMI     INP6            ; [BB bb8 cas-data2])
        LDX     INPPTR
        LDA     ,X
        BEQ     INP6
        JSR     PRMSG
EXIGN   FCC     "?EXTRA IGNORED" ; (a fixed message: interface data, docs/clean-room-basic.md section 1)
        FCB     13,0
INP6    RTS
* LINE INPUT: the whole line, as typed
LNI1    JSR     PTRNEW
        JSR     CHKSTR
        PSHS    X
        LDX     #LINBUF
        CLRA                    ; (a line can be longer than 127 characters: D, not B, indexes it)
        CLRB
LNI2    TST     D,X
        BEQ     LNI3
        INCB
        BRA     LNI2
LNI3    JSR     MKTMP           ; (STRKEEP copies it: a typed line is not program text)
        PULS    X
        JMP     ASSIGN
* INLINE: a line typed for INPUT; BREAK stops the program
INLINE  TST     <ITMCOL         ; (a record from the tape)
        LBMI    CRDLN
        JSR     LINEIN
        LBCS    STOPIN
        RTS

* LINE: LINE INPUT when INPUT follows, otherwise the graphics LINE (line.inc)
LINE    CMPA    #T_INPUT
        LBNE    GLINE
        JSR     <ZCHRGET
        JMP     LNINP
* EXEC [address]: call machine code (it returns with RTS); without an address, the last one given, or at a cold start
* EXRTS's RTS (boot.inc) [UM] (misc.inc's;
* here, above the published call table, so that a routine starts at $A000: docs/clean-room-basic.md section 3)
EXEC    BEQ     EXC1
        JSR     EVADR
        STD     <EXECAD
EXC1    LDX     <EXECAD
        LBEQ    FCERR           ; 0 POKEd into $9D-$9E: not run [OWN]
        JSR     ,X
        JMP     <ZCHRGOT
* the statements and functions that come later in this phase, or in P2 (interp.inc's; here, above the published call
* table, so that a routine starts at $A000: docs/clean-room-basic.md section 3)
UNIMPL  JMP     <ZFCERR
