* ---------------- the program in memory ----------------
* A line: link to the next line (2), line number (2), crunched text, 0. The program ends with a 0 link;
* VARTAB is just past it [MBF; docs/clean-room-basic.md section 3].

* FNDLIN: find line BINVAL. X = the line (or the first line after it, or the end link); C set if found.
* Uses D (= BINVAL).
FNDLIN  LDD     <BINVAL
        LDX     <TXTTAB
FL1     TST     ,X
        BEQ     FLNO            ; the end (a link's high byte is never 0)
        CMPD    2,X
        BEQ     FLYES
        BLO     FLNO
        LDX     ,X
        BRA     FL1
FLYES   ORCC    #1
        RTS
FLNO    ANDCC   #$FE
        RTS

* EDLINE: a typed line BINVAL with its text at TXTPTR (crunched, 0-terminated): store it, replace the line
* with that number, or delete it when the text is empty.
EDLINE  BSR     FNDLIN
        BCC     ED2
* delete the old line: move everything after it down
        PSHS    X
        LDU     ,X              ; the next line
        EXG     X,U
        BSR     MOVDN
        PULS    X
ED2     LDY     <TXTPTR
        LDA     ,Y
        BEQ     EDDONE          ; nothing to insert
* the new line's size: 4 + the text and its 0
        LDD     #4
ED3     ADDD    #1
        TST     ,Y+
        BNE     ED3
        STD     <TMPCNT
        ADDD    <VARTAB
        ADDD    #64
        PSHS    D
        TFR     S,D
        CMPD    ,S++
        BHI     ED4
        BSR     RELINK          ; (the deletion is kept)
        BSR     CLRVAR
        JMP     OMERR
* open a gap at X: copy from the top down
ED4     LDU     <VARTAB
        LEAY    ,U
        PSHS    X
        LDD     <TMPCNT
        LEAY    D,Y
        STY     <VARTAB
ED5     CMPU    ,S
        BLS     ED6
        LDA     ,-U
        STA     ,-Y
        BRA     ED5
ED6     PULS    X
        LDD     <BINVAL
        STD     2,X
        LEAU    4,X
        LDY     <TXTPTR
ED7     LDA     ,Y+
        STA     ,U+
        BNE     ED7
EDDONE  BSR     RELNKX          ; (the lines before X have not moved: their links stand)
        BRA     CLRVAR

* MOVDN: the bytes from X up to VARTAB moved down to U on; VARTAB is then their new end
MVD1    LDA     ,X+
        STA     ,U+
MOVDN   CMPX    <VARTAB
        BLO     MVD1
        STU     <VARTAB
        RTS

* RELNKE: a program just loaded: it ends at the first line whose link is 0, the end marker, and anything loaded
* after that is not part of it (VARTAB moves down to just past the marker) [BB corpus: the original lists no line
* past it]; then RELINK
RELNKE  LDX     <TXTTAB
RE1     CMPX    <VARTAB
        BHS     RELINK          ; no end marker: the program is all that was loaded
        LDD     ,X
        BEQ     RE3
        LEAX    4,X
RE2     TST     ,X+
        BNE     RE2
        BRA     RE1
RE3     LEAX    2,X
        STX     <VARTAB
* RELINK: rewrite every line's link from the line's own length (RELNKX: from the line at X on)
RELINK  PSHS    D,X,U
        LDX     <TXTTAB
        BRA     RL0
RELNKX  PSHS    D,X,U
RL0     LDD     <VARTAB
        SUBD    #2
        STD     <TMPPTR         ; the end link
RL1     CMPX    <TMPPTR
        BHS     RL3
        LEAU    4,X
RL2     TST     ,U+
        BNE     RL2
        STU     ,X
        TFR     U,X
        BRA     RL1
RL3     CLRA
        CLRB
        STD     ,X
        PULS    D,X,U,PC

* NEWPRG: an empty program
NEWPRG  LDX     <TXTTAB
        CLR     ,X+
        CLR     ,X+
        STX     <VARTAB
* CLRVAR: no variables, all string space free, DATA from the start, CONT impossible, PLAY's defaults
CLRVAR  PSHS    D
        LDD     <VARTAB
        STD     <ARYTAB
        STD     <ARYEND
        LDD     <MEMTOP
        STD     <FRETOP
        BSR     RESTOR          ; DATA from the start
        CLRA
        CLRB
        STD     <OLDTXT
        LDD     <STRBOT         ; CONT impossible: no frames kept
        STD     <BASESP
        BSR     PLINIT          ; PLAY's defaults, then the temporary strings freed (play.inc)
        PULS    D,PC

* RESTORE: READ starts again from the program's first DATA [UM]. It takes no line number: RESTORE 20 is
* ?SN ERROR (what follows it is left for the statement runner) [BB bb1 io-data]
* (here, beside CLRVAR, its other caller, so that a routine starts at $A000: section 3)
RESTOR  LDD     <TXTTAB
        SUBD    #1
        STD     <DATPTR
        RTS

* Keyboard matrix ranges (exclusive ends) and XOR masks. The normal masks
* follow the shifted ones by $40, the value of the unpressed SHIFT input.
* PLAY's 49 bytes fit between the planes. KEYIN takes either mask in one read.
* Ranges: 0, 1-11, punctuation, @, A-O, P-Z, arrows, space, ENTER, CLEAR,
* BREAK and the unused contacts. A negative decoded byte means no character.
* The encoding, to edit a key:
*  * a key's contact is its row x 8 + its column (KEYIN's B); its character is the contact XOR the mask of the first
*    range whose end (KENDKEY, exclusive) is above the contact, from KSHIFT with SHIFT down, KPLAIN without;
*  * a range is a run of contiguous contacts that share one XOR mask, in each plane;
*  * a decoded 0 is SHIFT-0's case toggle (no key gives NUL); a decoded byte with bit 7 set is silent (no character);
*  * changing one key usually splits a range: a byte more in KENDKEY and in each plane, which breaks the $40 between
*    KSHIFT and KPLAIN (tools/build-basic.js refuses the build), so PLAY's bytes between the planes must shrink to
*    match;
*  * the last end must stay above 54, the highest contact KEYIN can give;
*  * KENDKEY must sit right before KSHIFT: KEYIN reaches it at an 8-bit offset from KSHIFT (KIRUN), and the debounce's
*    cycle count relies on that instruction's length.
* The whole map, contact by contact, is written out in tests/basic-key-strobe.test.js (its plain and shifted arrays),
* which checks these tables against it.
KENDKEY FCB     1,12,16,17,32,43
        FCB     44,45,46,47,48,49,50,51,56
KSHIFT  FCB     $00,$20,$30,$03,$50,$70
        FCB     $74,$77,$38,$73,$0F,$3D,$6D,$31,$80

* PLAY's note table and defaults (play.inc's; here, beside CLRVAR, PLINIT's caller, so that a routine starts at
* $A000: section 3)
* NTPER: octave 1's twelve notes, C first, as 4 x the period in cycles, NOTEP x 2^((9-k)/12) / 4 [OWN: equal
* temperament; BB: with PYNOTE's grid it gives every measured period to the cycle], the ratio 2^((9-k)/12) x 65536
* rounded. Octave o's note: x = NTPER >> (o - 1); its period is (x + PRND) / 4 rounded down to the octave's grid
* NGR, plus the octave's NAD.
NTPER   FDB     (NOTEP*2*110218/65536+1)/2      ; C
        FDB     (NOTEP*2*104032/65536+1)/2      ; C#
        FDB     (NOTEP*2*98193/65536+1)/2       ; D
        FDB     (NOTEP*2*92682/65536+1)/2       ; D#
        FDB     (NOTEP*2*87480/65536+1)/2       ; E
        FDB     (NOTEP*2*82570/65536+1)/2       ; F
        FDB     (NOTEP*2*77936/65536+1)/2       ; F#
        FDB     (NOTEP*2*73562/65536+1)/2       ; G
        FDB     (NOTEP*2*69433/65536+1)/2       ; G#
        FDB     (NOTEP*2*65536/65536+1)/2       ; A
        FDB     (NOTEP*2*61858/65536+1)/2       ; A#
        FDB     (NOTEP*2*58386/65536+1)/2       ; B
* NTLET: the note number (1-12, C = 1) of the letters A-G
NTLET   FCB     10,12,1,3,5,6,8

* PLINIT: PLAY's defaults [UM; BB], then the temporary strings freed (CLRVAR's last step, which calls it)
PLINIT  LDD     #3*256+4
        STD     >PLOCT           ; O3, L4
        LDD     #2*256+PVDEF
        STD     >PLTMP           ; T2, the default volume
        CLR     PLDOT
        JMP     RSTTMP

KPLAIN  FCB     $30,$30,$20,$50,$50,$70
        FCB     $75,$26,$25,$27,$0F,$3D,$3D,$31,$80

* ---------------- LIST ----------------
* LIST, LIST n, LIST n-, LIST -n, LIST n-m [UM]
LIST    BSR     RANGE
LS4     LDD     ,X
        BEQ     LSDONE
        LDD     2,X
        CMPD    <TMPCNT
        BHI     LSDONE
        BSR     LSTLIN
        JSR     BRKTST
        BCS     LSDONE
        LDX     ,X
        BRA     LS4
LSDONE  JMP     READY           ; LIST and LLIST end the line, in a program too: what follows them is not run [BB
*                                 bb13c stmt-list-end: LIST:PRINT 1 prints no 1, 10 LIST:PRINT 2 runs no 2 or 3]
LSSN    JMP     <ZSNERR
* RANGE: n, n-, -n, n-m or nothing at the text pointer: from TMPPT2 to TMPCNT (0-65535 when not given)
RANGE   CLRA
        CLRB
        STD     <TMPPT2         ; from: 0
        COMA
        COMB
        STD     <TMPCNT         ; to: 65535
        JSR     <ZCHRGOT
        BEQ     RG3
        BCC     RG1
        JSR     <ZLINGET
        STD     <TMPPT2
        STD     <TMPCNT
        JSR     <ZCHRGOT
        CMPA    #T_MINUS
        BNE     RG3
RG1     CMPA    #T_MINUS
        BNE     LSSN
        JSR     <ZCHRGET
        BEQ     RG2             ; n-
        BCC     LSSN
        JSR     <ZLINGET
        STD     <TMPCNT
        BRA     RG3
RG2     LDD     #$FFFF
        STD     <TMPCNT
RG3     JSR     <ZCHRGOT
        BNE     LSSN
        LDD     <TMPPT2         ; and X: the first line of the range (FNDLIN)
        STD     <BINVAL
        JMP     FNDLIN

* DEL n, DEL n-m, DEL -m, DEL n-: the lines in the range go [UM]
DEL     BEQ     LSSN            ; (a range is needed)
        BSR     RANGE
        STX     <TMPPTR         ; the first to go
DL1     LDD     ,X
        BEQ     DL2
        LDD     2,X
        CMPD    <TMPCNT
        BHI     DL2
        LDX     ,X
        BRA     DL1
DL2     LDU     <TMPPTR         ; X: the first to stay; move the rest down over the gap
        JSR     MOVDN
        JSR     RELINK
        JMP     RNEND

* LSTLIN: print the line at X: its number, a space, the text with its keywords spelt out. At most 249 characters
* of the text are shown (a longer line comes only from a tape), and a line that ends at the right edge of the
* screen is followed by no carriage return of its own (no empty row) [BB corpus: the real records of 36 programs]
LSTLIN  PSHS    X
        LDD     2,X
        JSR     LINPRT
        JSR     SPACE
        CLR     <LSTCNT
        LEAX    4,X
LL1     LDA     ,X+
        BEQ     LL3
        BPL     LL2
        LDU     #KWSTMT
        CMPA    #$FF
        BNE     LL1A
        LDA     ,X+
        LDU     #KWFUNC
LL1A    BSR     PRTKW
        BRA     LL1
LL2     CMPA    #':'            ; the ':' stored before ELSE and ' is not shown
        BNE     LL2A
        LDB     ,X
        CMPB    #T_ELSE
        BEQ     LL1
        CMPB    #T_APOS
        BEQ     LL1
LL2A    BSR     LSTCH
        BRA     LL1
LL3     LDA     <DEVNUM         ; (to the tape, CSAVE ,A: every line ends with its carriage return, at the
        INCA                    ; original's pace, LSDLY [BB bb10 cas-ascii-save, cas-timing: the motor's stop
        BNE     LL3B            ; between the namefile and the text])
        LDX     #LSDLY
        JSR     DELAYX
LL3A    JSR     CRLF
LL4     PULS    X,PC
LL3B    TST     <DEVNUM         ; on the printer (LLIST): a wait of 6,640 cycles after each line, so that a listing
        BPL     LL3C            ; on the printer is no faster than the original's [BB bb14 time-printer: LLIST 1-9
        LDX     #830            ; and the PRINT TIMER typed after it count 82 fields there; ours 82 from 720 passes
LL3D    LEAX    -1,X            ; to 950, this the middle]
        BNE     LL3D
LL3C    JSR     COLMN           ; (the printer's column on the printer: LLIST)
        BEQ     LL4
        BRA     LL3A
* LSTCH: A to the screen, unless 249 characters of the line are out already. Keeps X, U.
LSTCH   LDB     <LSTCNT
        CMPB    #249
        BHS     LSTC1
        INCB
        STB     <LSTCNT
        JMP     <ZCHROUT

* PRTKW: print the keyword of token A from the table at U (the words in token order from $80, each one's last
* letter with bit 7 set). Keeps X.
PRTKW   SUBA    #$80
PK1     TST     ,U
        BEQ     PKNONE
        DECA
        BMI     PK3
PK2     TST     ,U+
        BPL     PK2
        BRA     PK1
PK3     LDA     ,U+
        PSHS    A
        ANDA    #$7F
        BSR     LSTCH
        TST     ,S+
        BPL     PK3
LSTC1   RTS
PKNONE  LDA     #'!'            ; a token with no keyword (cannot be typed)
        BRA     LSTCH

* ---------------- RENUM ----------------
* RENUM [new [, old [, step]]]: the lines from old on (all, by default) are numbered from new (10) in steps of step
* (10), and every reference to them after GO TO, GO SUB, THEN and ELSE (and in ON's lists) follows [UM]; a number
* after RUN or RESTORE is left as it is [BB bb2 renum]. ?FC ERROR when the new numbers would run into the lines
* before old or past 63999 (or 65535: bb15 renum-errors), or the step is 0; ?SN ERROR for a reference of 64000 or
* more (bb15 renum-wrap). A pass that changes nothing comes first, so neither error, nor ?OM ERROR as the references
* grow, leaves the program half renumbered [OWN]. A reference to a line that does not exist is left as it is [OWN].
RENUM   LDD     #10
        STD     <RNNEW
        STD     <RNINC
        CLRA
        CLRB
        STD     <RNOLD
        JSR     <ZCHRGOT
        BEQ     RNA3
        BCC     RNA1
        JSR     <ZLINGET
        STD     <RNNEW
RNA1    JSR     <ZCHKCOM
        BNE     RNA3
        JSR     <ZCHRGET
        BCC     RNA2
        JSR     <ZLINGET
        STD     <RNOLD
RNA2    JSR     <ZCHKCOM
        BNE     RNA3
        JSR     <ZCHRGET
        JSR     <ZLINGET
        STD     <RNINC
RNA3    JSR     ENDCHK
        LDD     <RNINC
        BEQ     RNFC
        LDU     #RNCOUNT
        LDY     #0
        BSR     RNWALK
        LEAY    ,Y
        LBEQ    RNEND
        LDD     <RNNEW          ; the last new number: new + (count - 1) x step, by additions; past 65535 or 63999:
RNC1    LEAY    -1,Y            ; ?FC ERROR [BB bb15 renum-errors: RENUM 10,0,33000 on three lines]
        BEQ     RNC2
        ADDD    <RNINC
        BCS     RNFC
        BRA     RNC1
RNC2    CMPD    #63999
        BLS     RNB0
RNFC    JMP     <ZFCERR
* Run U's operation on each line from RNOLD on. Before the cut, the old
* numbers must fit below RNNEW. The preflight checks this before any edit.
RNWALK  LDX     <TXTTAB
RNW1    LDD     ,X
        BEQ     RNRET
        LDD     2,X
        CMPD    <RNOLD
        BHS     RNW2
        CMPD    <RNNEW
        BHS     RNFC
        BRA     RNW3
RNW2    JSR     ,U
RNW3    LDX     ,X
        BRA     RNW1
RNCOUNT LEAY    1,Y
RNRET   RTS
RNB0    LDD     <VARTAB         ; first a pass that changes nothing: every reference parsed (?SN ERROR) and the
        STD     <RNTOP          ;   room for each growth checked (?OM ERROR) where the rewrite will check it
* the references, by the old numbers (the lines keep them until the end)
RNSCAN  LDX     <TXTTAB
RNB1    LDD     ,X
        BEQ     RNB9
        LEAX    4,X
RNB2    JSR     NXTOK
        BEQ     RNB1
RNB5    CMPA    #T_DATA
        BNE     RNB6
RNBD    LDA     ,X              ; DATA: up to the next ':'
        BEQ     RNB2
        LEAX    1,X
        CMPA    #':'
        BNE     RNBD
        BRA     RNB2
RNB6    CMPA    #T_GO
        BNE     RNB7
        BSR     RNSPC
        CMPA    #T_TO
        BEQ     RNB6A
        CMPA    #T_SUB
        BNE     RNB2
RNB6A   LEAX    1,X
RNBL    BSR     RNREF           ; a list: ON ... GO TO a, b, c
        BSR     RNSPC
        CMPA    #','
        BNE     RNB2
        LEAX    1,X
        BRA     RNBL
RNB7    CMPA    #T_THEN
        BEQ     RNB8
        CMPA    #T_ELSE
        BNE     RNB2
RNB8    BSR     RNREF
        BRA     RNB2
RNB9    TST     <RNTOP          ; after the checking pass (RNTOP's high byte nonzero), the rewriting one
        BEQ     RNB10
        CLR     <RNTOP
        BRA     RNSCAN
* the new numbers
RNB10   LDU     #RNPUT
        LDY     <RNNEW
        BSR     RNWALK
RNEND   JSR     CLRVAR
        JMP     TXREADY
RNPUT   STY     2,X
RNSTEP  LDD     <RNINC
        LEAY    D,Y
RNS1    RTS
* RNSPC: X past spaces
RNSPC   LDA     ,X
        CMPA    #' '
        BNE     RNS1
        LEAX    1,X
        BRA     RNSPC
* RNREF: a line number at X (after spaces), if any, rewritten as its line's new number; X ends after it
RNREF   BSR     RNSPC
        PSHS    X               ; where the digits start
        CLRA
        CLRB
        STD     <BINVAL
RNR1    LDA     ,X
        SUBA    #'0'
        CMPA    #9
        BHI     RNR2
        LEAX    1,X
        PSHS    A
        LDD     <BINVAL         ; x 10 + the digit; 64000 and more: ?SN ERROR, as a line number typed [BB bb15
        CMPD    #6399           ; renum-wrap: GOTO 65541, 65536, 65535 and 99999]
        LBHI    SYNERR
        LSLB
        ROLA
        LSLB
        ROLA
        ADDD    <BINVAL
        LSLB
        ROLA
        ADDB    ,S+
        ADCA    #0
        STD     <BINVAL
        BRA     RNR1
RNR2    TFR     X,D
        SUBD    ,S              ; the old digits' length
        STB     <RNLEN
        BEQ     RNRNO           ; no number here
        LDY     <RNNEW
        LDU     #RNMATCH
        JSR     RNWALK          ; on a match RNMATCH drops its own return
        BNE     RNR5            ; end link loads zero, RNMATCH returns with Z clear
RNRNO   PULS    X
        LDB     <RNLEN
        ABX
        RTS
RNMATCH CMPD    <BINVAL
        BNE     RNSTEP
        LEAS    2,S
        LDB     #1
        RTS
RNR5    TFR     Y,D
        JSR     LINSTR          ; X: the new digits, B: how many
        STX     <TMPPT2         ; keep LINSTR's pointer across either move
        PSHS    B
        LDU     1,S
        CLRA                    ; (the old digits can be more than 127: unsigned)
        LDB     <RNLEN
        LEAU    D,U             ; source: the text after the old digits
        LDB     ,S
        SUBB    <RNLEN          ; the change in length, -254 to 4
        BEQ     RNR8
        SBCA    #0
        LEAX    D,U             ; destination: the text after the new digits
        PSHS    U
        TST     <RNTOP
        BNE     RNCK
        ADDD    <VARTAB         ; (the checking pass made the same check at this depth: no ROOMCK here)
        LDU     <VARTAB
        STD     <VARTAB
        TFR     U,D
        SUBD    ,S              ; bytes to move, including the program's end link
        TFR     D,Y
        PULS    U
        JSR     MOVBLK          ; overlapping spans: up from the end, down from the start
RNR8    PULS    B
        TST     <RNTOP
        BNE     RNRNO           ; checking: nothing changes
        LDU     ,S++            ; the digits' start: the new digits go there
        LDX     <TMPPT2
        JSR     CPYXU
        TFR     U,X
        JMP     RELINK          ; (the links again: the text moved)
RNCK    ADDD    <RNTOP          ; checking: the end the program would have, at the rewrite's stack depth
        JSR     ROOMCK
        STD     <RNTOP
        PULS    U
        BRA     RNR8
