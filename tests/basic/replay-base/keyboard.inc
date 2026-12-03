* ---------------- the keyboard ----------------
* The matrix [HW, js/machines/keyboards.js]: PIA 0 port B drives a column low, port A reads the rows (a
* pressed key reads 0). A key's code is row * 8 + column. SHIFT is column 7, row 6.

* KEYIN: scan the keyboard once. A = the character of a key newly pressed (Z clear), or A = 0 (Z set).
* Keeps B, X, U. Leaves PIA 0 port B at 0, every column low, so a key held reads 0 in $FF00 straight after [BB 561].
KEYIN   PSHS    B,X,U
        LDX     #KIPUBLIC
        BRA     KISTART
KIWAIT  PSHS    B,X,U
        LDX     #KIROT
        BRA     KISTART
KISTART LDU     #ROLLTB
        LDD     #$FFFE
        STD     <KEYTMP         ; no new key, first column low
KI1     STB     PIA0B
        LDA     PIA0A
        COMA
        ANDA    #$7F            ; bit 7 is the joystick comparator
        CMPB    #$7F
        BNE     KI2
        ANDA    #$BF            ; SHIFT is not a key of its own
KI2     PSHS    A
        EORA    ,U
        ANDA    ,S              ; the keys newly down in this column
        BEQ     KI4
        TST     <KEYTMP
        BPL     KI4             ; one new key per scan
        STB     <KEYTMP+1       ; save the strobe while B forms the contact number
        STA     <KEYTMP
        TFR     U,D
        SUBB    #ROLLTB-256     ; U addresses this column's rollover byte
        LDA     <KEYTMP
KI3     LSRA
        BCS     KI3A
        ADDB    #8              ; eight contacts per row
        BRA     KI3
KI3A    STB     <KEYTMP
        LDB     <KEYTMP+1
KI4     PULS    A
        STA     ,U+
        JMP     ,X
KIPUBLIC TFR    B,B             ; retain the published routine's 64-cycle strobe interval
KIROT   ASLB
        INCB                    ; shift in a one; INCB preserves the shifted-out bit
        BCS     KI1
        LDB     <KEYTMP
        BMI     KINONE
* KIDELAY selects the character masks within the original 300-pass debounce.
        LDX     #300
        BSR     KIDELAY
        LDA     <KEYTMP
        ANDA    #7
        LDX     #BITTAB
        LDA     A,X
        COMA
        STA     PIA0B
        LDA     PIA0A
        COMA
        BRN     *
        LSRB
        LSRB
        LSRB
        ANDA    B,X
        BNE     KI6
        LDA     B,X             ; B is still the row when the key bounces
        COMA
        LDB     <KEYTMP
        ANDB    #7
        LDU     #ROLLTB
        ANDA    B,U
        STA     B,U
        MUL                     ; preserve the public bounce-to-strobe interval
        NOP
        BRA     KINONE
* B selects a mask plane directly with the active-low SHIFT bit. X marks
* the shift state for the letter-case check below.
KI6     BRN     *
        LDA     #$7F
        STA     PIA0B
        LDB     PIA0A
        ANDB    #$40
        BNE     KI7
        LDX     #BITTAB+1
KI7     LDA     <KEYTMP
        EORA    B,U
        BMI     KINONE          ; the unassigned contacts decode with bit 7 set
        TSTA                    ; SHIFT-0 toggles case (C, which TSTA clears, is not read after: KI8 compares again)
        BNE     KI8
        COM     CASEFL
        BRA     KINONE
KI8     CMPA    #'A'
        BLO     KIOK
        CMPA    #'Z'
        BHI     KIOK
        CMPX    #BITTAB         ; a letter: lower case in lower-case mode unless shifted
        BNE     KIOK
        TST     CASEFL          ; (0: lower case; 255, or anything else, upper case [BB bb6; OWN])
        BNE     KIOK
        ORA     #$20
KIOK    CLRB                    ; every column left low, as the original leaves $FF02 [BB 561]
        STB     PIA0B
        TSTA
        PULS    B,X,U,PC
KINONE  CLRB                    ; (2 cycles, as LDB #0; CLRA below sets every flag again)
        STB     PIA0B
        CLRA
        PULS    B,X,U,PC

* B is row * 8 + column. U selects the first range ending above B.
* Each skipped range spends exactly three pairs of 5 and 3 cycles, the same
* instruction boundaries as three DELAYX passes. Setup and the matching
* comparison spend two pairs, paid for by reducing X from 300 to 298.
KIDELAY LEAX    -2,X
        LDU     #KSHIFT
KIRUN   CMPB    <KENDKEY-KSHIFT,U
        BLO     DELAYX
        LEAU    1,U
        BRN     *
        LEAX    -3,X
        BRA     KIRUN

* DELAYX: X passes of a countdown (8 cycles each; X = 0 is 65,536). X ends 0.
DELAYX  LEAX    -1,X
        BNE     DELAYX
        RTS

* KEYWT: wait for a key with the cursor blinking at CURPOS. A = the key. Keeps the other registers.
* [OWNER-SPEC, BB; docs/clean-room-basic.md, "The cursor"] The cursor is the screen byte itself: each pass is a
* cursor update, then a scan. An update counts BLINK down (unsigned: 0 goes to 255); when it reaches 0 it is
* reloaded with 50 and bit 6 of the byte at the address in CURPOS (read from RAM every time) is toggled; then a
* delay of KEYDLY ($0097-$0098) passes less 55 (1,063 at a cold start), so that a whole pass takes the 9,177 cycles
* or so the original's does [BB] (ours scans the keyboard more slowly). A key accepted: $60 is written where the cursor is, and BLINK is left as it is.
KEYWT   PSHS    B,X
KW1     DEC     <BLINK
        BNE     KW2
        LDB     #50             ; (B, which KEYWT keeps: each instruction the cycles A's would take, each write at
        STB     <BLINK          ; the same cycle)
        LDX     <CURPOS
        LDB     ,X
        EORB    #$40
        STB     ,X
KW2     LDX     <KEYDLY         ; 1,118 at a cold start [OWNER-SPEC: the delay; BB bb10 scr-prompt-idle: 4, 94]
        LEAX    -55,X           ; replace the former slot inspection with three delay passes
        BSR     DELAYX
        JSR     KIWAIT          ; save six cycles in each of the eight column intervals
        PULS    B,X
        JSR     $0164
        JSR     $0167
        PSHS    B,X
        CMPX    #0              ; four cycles keep the cursor-to-cursor cadence
        TSTA
        BEQ     KW1
        LDB     #$60
        LDX     <CURPOS
        STB     ,X
        PULS    B,X,PC

* BRKTST: C set if BREAK is down; SHIFT-@ pauses here until another key is pressed [UM]. The dispatcher and LIST use only carry and X.
BRKTST  LDA     #$FB            ; column 2: BREAK is row 6
        STA     PIA0B
        LDA     PIA0A
        BITA    #$40
        BEQ     BRKDN
        LDA     #$FE            ; column 0: @ is row 2
        STA     PIA0B
        LDA     PIA0A
        BITA    #$04
        BNE     BRKNO
        LDA     #$7F            ; with SHIFT?
        STA     PIA0B
        LDA     PIA0A
        BITA    #$40
        BNE     BRKNO
BRKP1   JSR     KEYIN           ; wait for SHIFT-@ to be let go and another key pressed
        BEQ     BRKP1
        CMPA    #$13
        BEQ     BRKP1
        CMPA    #3
        BEQ     BRKYES
BRKNO   ANDCC   #$FE
BRKX    LDA     #$FF            ; (the keyboard's columns back up; LDA and STA leave C as it is)
        STA     PIA0B
        RTS
BRKDN   LDA     ROLLTB+2        ; BREAK counts as already down, so the editor does not see it again
        ORA     #$40
        STA     ROLLTB+2
BRKYES  ORCC    #1
        BRA     BRKX
