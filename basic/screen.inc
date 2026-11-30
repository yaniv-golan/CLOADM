* ---------------- the text screen ----------------
* 32 x 16 at $0400 [HW]. VDG codes: $40-$7F normal, $00-$3F inverse; so ASCII $20-$3F shows as $60-$7F,
* $40-$5F as itself, and lower case ($60-$7F) as the inverse upper-case letter [HW, UM].

* CHROUT: print the character in A. Keeps every register. Anything printed shows the text screen again [BB bb2
* gfx-text-return: a picture goes at PRINT and INPUT, not in an INKEY$ loop] (and so at the OK prompt and an error).
* DEVNUM $FF: to the tape instead (CSAVE ,A: cassette.inc); $FE: to the printer, a POKE 111,254 too [BB bb13a
* famous-pokes: "TO THE PRINTER" and its carriage return on the printer, nothing on the screen].
CHROUT  PSHS    D,X
        LDB     <DEVNUM
        BNE     CHRDEV
CHRS1   JSR     TXTSCR
        LDA     ,S
        LDX     <CURPOS
        JSR     $016A           ; the hook may replace the character and cursor address
        CMPA    #13
        BEQ     CHRCR
        CMPA    #8
        BEQ     CHRBS
        CMPA    #32
        BLO     CHRDON          ; other control characters print nothing
        TSTA
        BMI     CHRPUT          ; semigraphics blocks as they are
        CMPA    #$60
        BLO     CHRUP
        SUBA    #$60            ; lower case: inverse
        BRA     CHRPUT
CHRUP   ORA     #$40            ; digits and punctuation need bit six, capitals already have it
CHRPUT  STA     ,X+             ; (output leaves the cursor's countdown alone [BB reconcile])
CHRCHK  CMPX    #SCREND
        BLO     CHRDON
        BSR     SCROLL
CHRDON  STX     <CURPOS
        PULS    D,X,PC
* carriage return: blank the rest of the line and go to the start of the next
CHRCR   TFR     X,D
        ADDD    #32
        ANDB    #$E0
        PSHS    D
        LDA     #$60
CHRCR1  STA     ,X+
        CMPX    ,S
        BLO     CHRCR1
        LEAS    2,S
        BRA     CHRCHK
* backspace: one cell back, blanked (never above the screen's start)
CHRBS   CMPX    #SCREEN
        BEQ     CHRDON
        LDA     #$60
        STA     ,-X
        BRA     CHRDON
CHRDEV  INCB
        LBEQ    CHRTAP
        INCB
        BNE     CHRS1
CHRPRT  PULS    D,X             ; the printer (printer.inc; it keeps every register)
        JMP     PRTOUT

* SCROLL: move the screen up a line, blank the bottom line, and move X up a line
SCROLL  PSHS    D,U
        LDB     #11             ; 57 cycles more: the original's move up takes about 50 more than ours [BB bb13c
SCRW    DECB                    ; time-screen: 300 at the bottom row, 115 fields there, 114 here without it]
        BNE     SCRW
        LDU     #SCREEN
SCRL1   LDD     32,U
        STD     ,U++
        CMPU    #SCREND-32
        BLO     SCRL1
        LDD     #$6060
SCRL2   STD     ,U++
        CMPU    #SCREND
        BLO     SCRL2
        LEAX    -32,X
        PULS    D,U,PC

* CLS: clear the screen and home the cursor; CLSC: the same, filled with D's bytes
CLSC    PSHS    D,X
        BRA     CLSF
CLS     PSHS    D,X
        LDD     #$6060
CLSF    LDX     #SCREEN
        STX     <CURPOS
CLS1    STD     ,X++
        CMPX    #SCREND
        BLO     CLS1
        PULS    D,X,PC

* CRLF: a carriage return
CRLF    PSHS    A
        LDA     #13
CRLF1   JSR     <ZCHROUT
        PULS    A,PC

* NEWLIN: a carriage return unless the cursor is at the start of a line
NEWLIN  JSR     PRTEND          ; (READY and ERROR: their text on the screen, and DEVNUM 0, after LLIST's BREAK too)
        PSHS    A
        LDA     <CURPOS+1
        ANDA    #31
        PULS    A               ; (the flags stay)
        BNE     CRLF
        RTS

* PRTSTR: print the 0-terminated string at X; X ends past the 0
PRTSTR  LDA     ,X+
        BEQ     PRTSD
        JSR     <ZCHROUT
        BRA     PRTSTR
PRTSD   RTS
* PRMSG: print the 0-terminated text that follows the call; the code after the text goes on. Uses A, X.
PRMSG   PULS    X
        BSR     PRTSTR
        JMP     ,X

* SPACE: print a space
SPACE   PSHS    A
        LDA     #32
        BRA     CRLF1

* LINPRT: print D as an unsigned decimal number, no spaces. Keeps every register.
LINPRT  PSHS    D,X,U
        BSR     LINSTR
        JSR     PRTN
        PULS    D,X,U,PC
* LINSTR: D as unsigned decimal digits (no leading zeros): X = them (in FBUFFR, the last at FBUFFR+18), B = how
* many. Uses FACM (a line number is only printed between statements) and U32DEC's work.
LINSTR  STD     <FACM+2
        CLRA
        CLRB
        STD     <FACM
        JMP     U32DEC

* EDPUT: LSTLIN's characters into the line at TMPPTR. Keeps every register.
* (edit.inc's; here so that a routine starts at $A000: docs/clean-room-basic.md section 3)
EDPUT   PSHS    X
        LDX     <TMPPTR
        CMPX    #LINBUF+LINMAX
        BHS     EDP1
        STA     ,X+
        STX     <TMPPTR
EDP1    PULS    X,PC

* PRTOFF: output back to the screen (ZCHROUT to CHROUT), after LLIST or PRINT #-2 sent it to the printer, and before
* any message (NEWLIN, at READY and ERROR). Uses X only.
PRTOFF  LDX     #CHROUT
        STX     <ZCHROUT+1
        RTS

* CHRSCN: $800C's routine: A written to the text screen whatever $6F (DEVNUM) says, as on the original [BB 561];
* CHROUT's screen path, keeping every register as it does.
CHRSCN  PSHS    D,X
        JMP     CHRS1
