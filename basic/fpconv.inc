* ---------------- numbers to and from text, and integers ----------------

* FOUT and EXP load X with these scales and call FCMPM through a five-bit offset.
        INCLUDE "mathscales.inc"
* EXP2TAB ends in the 1 at POWTAB. FIN and FOUT need four scales.
* Give each scale a slot; POWX's indexing and its timing stay the same.
POWTAB  FCB     $81,$00,$00,$00,$00
FPTEN   FCB     $84,$20,$00,$00,$00
FP1E8   FCB     $9B,$3E,$BC,$20,$00
FP1E9   FCB     $9E,$6E,$6B,$28,$00
P_E8    EQU     (FP1E8-POWTAB)/5
P_E9    EQU     (FP1E9-POWTAB)/5
K_ONE   EQU     (POWTAB-FPCON)/5+8
FPONE   EQU     POWTAB          ; 1

* FCMPP: compare the scale in slot B with FAC (A and the flags as FCMP: > 0 when FAC is below it)
* FCMPM: compare the packed number at X with FAC, as FCMP
FCMPP   BSR     POWX
FCMPM   JSR     MOVAM
        BRA     FCMP
        INCLUDE "expmin.inc"
        INCLUDE "expmax.inc"
* FCMP: compare ARG with FAC (FAC rounded first). A = $FF if ARG < FAC, 0 if equal, 1 if ARG > FAC; the flags
* as after TSTA.
* (B holds a sign: negative gives $FF, the less-than answer. Uses X.)
FCMP    JSR     ROUND
        LDB     <ARGSGN
        LDA     <ARGEXP
        BNE     FC1
        LDA     <FACEXP         ; ARG is 0: the answer is the opposite of FAC's sign
        BEQ     FCEQ            ; (both 0: A is 0)
        LDB     <FACSGN
        BRA     FCINV
FC1     LDA     <FACEXP
        BEQ     FCSA            ; FAC is 0: the answer is ARG's sign
        CMPB    <FACSGN
        BNE     FCSA            ; different signs: ARG's too
        LDA     <ARGEXP         ; the same sign: compare the magnitudes
        CMPA    <FACEXP
        BNE     FC2
        LDX     <ARGM
        CMPX    <FACM
        BNE     FC2
        LDX     <ARGM+2
        CMPX    <FACM+2
        BEQ     FCEQ0
FC2     BHI     FCSA            ; |ARG| > |FAC|: ARG's sign; below it, the opposite
FCINV   COMB
FCSA    SEX
        BRN     *
        ORA     #1
        RTS
FCEQ0   CLRA
FCEQ    RTS

* POWX: X = the packed scale in slot B of POWTAB. Keeps B.
POWX    PSHS    B
        LDA     #5
        MUL
        LDX     #POWTAB
        LEAX    D,X
        PULS    B,PC
* FMULP: multiply by the scale in slot B. FDIVP: divide by it.
FMULP   BSR     POWX
        JMP     FMULX
* FDIVR: FAC = FAC / the packed number at X
FDIVP   BSR     POWX
FDIVR   PSHS    X
        JSR     MOVAF
        PULS    X
        JSR     MOVFM
        JMP     FDIV

* FOUT branches here for a nonzero value. Its first scale comparison uses a short call.
FO2     CLRA
        CLRB
        STD     <FPE10
* Scale FAC into [1E8, 1E9): below 1 take one step of 1E9, then single steps of 10, each rounded. More steps
* of 1E9 print 5E-39 as 5E-39 where the recorded value is 5.00000001E-39 [BB bb15 num-tiny-print]. The
* original prints 1E5 - 6 x 2^-15 (its SQR(1E10)) as 99999.9999, as four such steps do and one product by 1E4 does
* not [BB bb1 fn-math, bb2 fn-sqr-bits]. From 1E9 up only steps of 10: it prints 8E37's bytes (254,112,189,194,30)
* as 8E+37 and 9.99999999E17's (188,94,11,107,58) as 9.99999999E+17, as 29 and 9 single quotients by 10 give and
* steps of 1E9 do not [BB bb10 num-print-big, bb9 rnd-args]
        LDB     #P_E9
        BSR     FCMPP
        BLE     FOFIX           ; 1E9 and up
* below 1E9. A whole number has its digits as they are: no scaling, the same nine digits less the zeros that
* would end them. It is one when the exponent and the mantissa's trailing 0 bits reach 32 bits (128 + 32).
* (PRINT USING's exponent form wants all nine digits in FPDIG: it sets FONINE)
* A whole number waits 7 x (FOPAD - FOSLP x its exponent byte) cycles, none from 155 up: the original's time to print
* a number hardly changes with its digits, ours grows by about 1,000 cycles a digit, so the wait shrinks as the number
* grows [BB bb14 time-print-num: 300 passes of PRINT 5; 300 fields, 55; 292, 555; 296, 5555; 288; ours 302, 299, 298,
* 299; bb13c time-ops STR$(I) 285 and LEN(STR$(I)) 314, ours 289 and 314; ram-pointers2 STR$(I) 174, ours 176; bb10
* scr-prompt-idle's blink identical]. Those three hold it on both sides: a few steps either way moves one of them
* out (docs/clean-room-basic.md section 2, "A whole number's wait by its size")
FOPAD   EQU     5861
FOSLP   EQU     38
        TST     <FONINE
        BNE     FOU0A
        LDA     <FACEXP
        LDX     #FACM+4
FOI1    ADDA    #8              ; (a byte of the mantissa is not 0: the first is $80 or more)
        LDB     ,-X
        BEQ     FOI1
FOI2    DECA
        ASLB
        BNE     FOI2
        CMPA    #128+32
        BLO     FOU0A
        LDA     #FOSLP          ; the wait: FOSLP x the exponent byte - FOPAD, counted up to 0, 7 cycles a step
        LDB     <FACEXP
        MUL
        SUBD    #FOPAD
        BPL     FOI4            ; (none: a number of 2^26 and more)
FOI3    ADDD    #1
        BNE     FOI3
FOI4
        JSR     QINT
        BRA     FO6
* ---------------- FOUT: FAC as text ----------------
* FBUFFR gets ' ' or '-', then the number: up to nine significant digits, trailing zeros dropped; fixed point
* from 0.01 up to below 1E9, otherwise d.ddddE+nn [UM; the bounds to be confirmed by black-box runs].
* Returns X = FBUFFR, the text 0-terminated.
FOUT    LDU     #FBUFFR+1
        LDA     #' '
        TST     <FACSGN
        BPL     FO1
        LDA     #'-'
FO1     STA     -1,U            ; (FBUFFR: the cycles of an extended store, a byte less)
        CLR     <FACSGN
        JSR     ROUND
        TST     <FACEXP
        BNE     FO2
        LDA     #'0'
        STA     ,U+
        LBRA    FOEND
FOU0A   LDB     #P_E8
        JSR     FCMPP
        BLE     FOFIX           ; already in range
        CLRB                    ; below 1: x 1E9 once
        JSR     FCMPP
        BLE     FOFIX
        LDB     #P_E9
        JSR     FMULP
        LDB     #-9
        JSR     E10ADJ
        BRA     FOSMALL         ; the three original cycles when the value used only one large step
FOQUICK JMP     FORDEC
FOSMALL CLRB
        JSR     FCMPP
        BGT     FOQUICK         ; still below 1: another decimal place is needed
FOFIX
FO3     LDX     #FP1E8          ; while FAC < 1E8: x 10
        JSR     <<FCMPM-FP1E8,X
        BLE     FO4
        INCB                    ; FCMPM leaves B zero on this positive path
        JSR     FMULP
        JSR     E10DEC
        BRA     FO3
FO4     LDX     #FP1E9          ; while FAC >= 1E9: / 10
        JSR     <<FCMPM-FP1E9,X
        BGT     FO5
        LDB     #1
        JSR     FDIVP
        JSR     E10INC
        BRA     FO4
FO5     LDX     #FPHALF         ; + 0.5, and the integer part: nine digits
        JSR     FADDX
        LDX     #FP1E9          ; rounded up to 1000000000: 100000000 and one more place (compared before the
*                                 integer is taken: QINT rounds as FCMPM does, then only drops the fraction)
        JSR     <<FCMPM-FP1E9,X
        BGT     FO5B
        LDX     #FP1E8
        JSR     MOVFM
        JSR     E10INC
FO5B    JSR     QINT
* the digits into FPDIG, by PRINT USING's decimal converter: X = the first of them, nine for a scaled number
* (its integer is 100000000-999999999), and a whole number's own
FO6     LDU     #FPDIG+9
        JSR     U32DU
* how many digits matter: trailing zeros dropped
        DECB
FO10    LDA     B,X
        CMPA    #'0'
        BNE     FO11
        DECB
        BNE     FO10
FO11    INCB
        LDA     <FPND           ; (U32DU's count)
        STB     <FPND           ; significant digits, 1-9
        TFR     A,B             ; E: the decimal exponent of the first digit
        DECB
        CLRA
        ADDD    <FPE10
        STD     <FPE10
        LDU     #FBUFFR+1       ; (the arithmetic above uses U)
        CMPD    #-2
        BLT     FOSCI
        CMPD    #8
        BGT     FOSCI
* fixed point
        TSTA
        BMI     FOFR            ; E < 0: a fraction
        INCB                    ; E + 1 digits before the point
        JSR     CPYXU
        LDB     <FPE10+1
        INCB
        CMPB    <FPND
        BHS     FOEND           ; nothing after the point
        LDA     #'.'
        STA     ,U+
        LDB     <FPND
        SUBB    <FPE10+1
        DECB
        BRA     FOCP
FOFR    LDA     #'.'
        STA     ,U+
        LDB     <FPE10+1        ; -E - 1 zeros
        NEGB
        DECB
        BEQ     FOF2
        LDA     #'0'
FOF1    STA     ,U+
        DECB
        BNE     FOF1
FOF2    LDB     <FPND
FOCP    JSR     CPYXU
        BRA     FOEND
* d.ddddE+nn
FOSCI   LDA     ,X+
        STA     ,U+
        LDB     <FPND
        DECB
        BEQ     FOS2
        LDA     #'.'
        STA     ,U+
        JSR     CPYXU
FOS2    LDD     <FPE10
        BSR     EXPOUT
FOEND   CLR     ,U
        LDX     #FBUFFR
        RTS
* EXPOUT: E, the sign and two digits of the exponent D (-99 to 99) to U on
EXPOUT  PSHS    A
        LDA     #'E'
        STA     ,U+
        LDA     #'+'
        TST     ,S+
        BPL     EXO1
        LDA     #'-'
        NEGB
EXO1    STA     ,U+
        LDA     #'0'-1
EXO2    INCA
        SUBB    #10
        BHS     EXO2
        ADDB    #'0'+10
        STD     ,U++
        RTS


* ---------------- FIN: text to a number ----------------
* FIN: the number at the text pointer (CHRGOT's character first) into FAC: an optional sign, digits with
* an optional point, an optional exponent E[+|-]digits; spaces between are skipped (CHRGET). The digits are
* kept exactly (in FACM, as an integer) while they fit in 32 bits; the first that does not is kept too, the
* integer then shifted right into the guard byte (FPDROP places) and rounded when it is next used, as the original
* reads 4294967296 as 2^32 [BB bb9 rnd-args: RND(4294967296)]; later digits only count as places. Leaves the
* text pointer on the first character after the number.
FIN     CLR     <FPDP
        CLR     <FPDROP
        CLR     <FACEXT
        CLRA
        CLRB
        STD     <FPE10
        STD     <FACM
        STD     <FACM+2
        JSR     <ZCHRGOT
        BSR     FISGN
        STB     <FPSGNI         ; (the carry is still CHRGET's: a digit)
FI1     BCS     FIDIG
        CMPA    #'.'
        BNE     FI3
        TST     <FPDP
        LBNE    FIEND
        COM     <FPDP
        JSR     <ZCHRGET
        BRA     FI1
FIDIG   SUBA    #'0'
        TST     <FPDROP
        BNE     FIIGN
* FPNX10 returns the high byte of the full product plus digit in A.
* Charge the usual fitting-digit path its original comparison time.
        JSR     FPNX10
        TSTA
        BNE     FIDR1
FID2    TST     <FPDP
        BEQ     FINX
        JSR     E10DEC
        BRA     FINX
FIDR1   INC     <FPDROP         ; shifted right until they fit, the bits out into the guard byte
        LSRA
        ROR     <FACM
        ROR     <FACM+1
        ROR     <FACM+2
        ROR     <FACM+3
        ROR     <FACEXT
        TSTA
        BNE     FIDR1
        BRA     FID2
FIIGN   TST     <FPDP           ; a digit not kept is still a place before the point
        BNE     FINX
        JSR     E10INC
FINX    JSR     <ZCHRGET
        BRA     FI1
* FISGN: a sign at A (the character at the text pointer)? It is taken. B = $FF for a minus, 0 otherwise; A and the
* flags are the next character's (CHRGET's) after a sign, the same one's (CHRGOT's) without
FISGN   CLRB
        CMPA    #'-'
        BEQ     FISM
        CMPA    #T_MINUS
        BNE     FISP
FISM    COMB
        BRA     FISN
FISP    CMPA    #'+'
        BEQ     FISN
        CMPA    #T_PLUS
        BNE     FIE11           ; share FIN's unchanged-character exit
FISN    JMP     <ZCHRGET
* the exponent
FI3     CMPA    #'E'
        BNE     FIEND
        CLR     <FPEX
        JSR     <ZCHRGET
        BSR     FISGN
        STB     <FPEXS
FIE4    BCC     FIE6
        SUBA    #'0'            ; x 10 + the digit, in a byte that wraps: "1E997" is 1E-27, no ?OV ERROR
        PSHS    A               ; [BB bb2 str-val-cut]
        LDA     <FPEX
        LDB     #10
        MUL
        ADDB    ,S+
        STB     <FPEX
        JSR     <ZCHRGET
        BRA     FIE4
FIE6    LDB     <FPEX           ; a signed byte
        SEX
        TST     <FPEXS
        BEQ     FIE7
        JSR     NEGD
FIE7    ADDD    <FPE10
        STD     <FPE10
* the integer, then the places
FIEND   CLR     <FACSGN         ; the integer, 2^FPDROP x FACM with the guard byte
        LDA     #128+32
        LDX     <FACM           ; (below 256: its byte moved to the top first, NORM's shortest way)
        BNE     FIEN1
        TST     <FACM+2
        BNE     FIEN1
        LDB     <FACM+3
        STB     <FACM
        CLR     <FACM+3
        LDA     #128+8
FIEN1   ADDA    <FPDROP
        STA     <FACEXP
        JSR     NORM
FIE8    LDD     <FPE10          ; one product or quotient by 10 a place, each rounded, as the original: it
        BEQ     FIE10           ; reads 1E38 and 1E30 two units above the nearest, 1E-30, 1.00000001 and .999999999
        BMI     FIE9            ; one above, as these steps do [BB bb9 rnd-args, rnd-neg]
        SUBD    #1
        STD     <FPE10
        LDB     #1
        JSR     FMULP
        BRA     FIE8
FIE9    ADDD    #1
        STD     <FPE10
        LDB     #1
        JSR     FDIVP
        BRA     FIE8
FIE10   CLR     <FPDP           ; (FDIV's wait is for the places only)
        LDA     <FPSGNI
        STA     <FACSGN
        TST     <FACEXP
        BNE     FIE11
        CLR     <FACSGN
FIE11   JMP     <ZCHRGOT

* QINT: FACM = the integer part of |FAC| (truncated), for |FAC| below 2^32. Keeps the sign.
QINT    JSR     ROUND
        LDB     #128+32
        SUBB    <FACEXP         ; places to shift right
        BLS     QI3             ; (not reached: |FAC| >= 2^32)
        CMPB    #40
        BLO     QI0
        LDB     #40             ; below 1/256: 0 all the same, at once
        BRA     QI1
QI0     CMPB    #17             ; below 32768: 19 cycles for each place under 15 bits, as the original's
        BLS     QI1             ; conversion to an integer takes [BB bb10 time-ops: X=I AND 1; bb12 time-loopb:
        TFR     B,A             ; a 15-bit number waits nothing (PEEK(28928+I AND 32767) against PEEK(I AND
        SUBA    #17             ; 32767)); ram-pointers2: MID$("HELLO",2,2)]
QIW     PSHS    D
        PULS    D
        DECA
        BNE     QIW
QI1     SUBB    #24
        BLO     QI2
        LDA     <FACM           ; below 256: the top byte alone, shifted in A
        INCB
        FCB     $21             ; BRN consumes the next one-byte instruction
QIB1    LSRA
QIB2    DECB
        BNE     QIB1
        STA     <FACM+3
        CLRA
        STD     <FACM
        STA     <FACM+2
        STA     <FACEXT
        RTS
QI2     ADDB    #24
        PSHS    X
        LDX     #FACM
        JSR     SHFTR
        CLR     <FACEXT         ; (the bits shifted out of the integer)
        PULS    X
QI3     RTS
