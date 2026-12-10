* ---------------- numeric functions ----------------
* Our own approximations [OWN]: arguments reduced (SIN, COS and TAN in turns, LOG and EXP in base 2, as the
* original's low bits show [BB bb10 fn-last-bit, fn-trig-big; bb2 fn-sqr-bits]), then series evaluated by
* Horner's rule; the constants come from tools/basic-consts.js.
* tests/basic-math.test.js checks them against exact values over many arguments.


* GIVABF: FAC = D, a signed 16-bit integer
GIVABF  CLR     <FACSGN
        TSTA
        BPL     GIV1
        COM     <FACSGN
        JSR     NEGD
* GIV1: FAC = the unsigned 16-bit integer in D, with the sign FACSGN already holds
GIV1    STD     <FACM
        CLR     <FACM+2
        CLR     <FACM+3
        LDA     #128+16
FLT1    STA     <FACEXP
        CLR     <FACEXT
        JMP     NORM

* FPNX10: FACM = FACM x 10 + A (32 bits), a byte at a time from the last, the carry on the stack. First it waits
* as long as the original takes for a digit beyond what ours takes [BB bb10 time-literals, time-ops: X=1 to X=655361,
* VAL and READ of 32767 and 1]: nothing while the number so far is 0, FIZERO steps of 5 cycles for a 0, and for
* another digit FIDLY less FIBYT for each byte of the number so far that is 0 (from its top), plus FINRM for each
* place the digit is below 8 (1: three, 2-3: two, 4-7: one)
FIDLY   EQU     158             ; a digit's wait (FPNX10), in steps of 5 cycles: see there
FIBYT   EQU     12
FINRM   EQU     15
FIZERO  EQU     109
FIDP    EQU     40
FIFST   EQU     22
FPNX10  LDX     <FACM+2
        BNE     FPW0
        LDX     <FACM
        BNE     FPW0
        LDB     #FIFST          ; 0 so far: the digit is the number, after FIFST steps
FPF1    DECB
        BNE     FPF1
        STA     <FACM+3
        CLRA
        RTS
FPW0    LDX     #FACM
        LDB     #FIDLY
FPW1    TST     ,X+
        BNE     FPW2
        SUBB    #FIBYT
        BRA     FPW1
FPW2    TST     <FPDP           ; after the point, FIDP steps less
        BEQ     FPW2A
        SUBB    #FIDP
FPW2A   TSTA
        BNE     FPW3
        LDB     #FIZERO
FPW3    PSHS    A
FPW4    BEQ     FPN1            ; (a 0, or 8 or more)
        CMPA    #8
        BHS     FPN1
        ADDB    #FINRM
        ASLA
        BRA     FPW4
FPN1    LDX     <FACM           ; preserve comparison time near the 32-bit digit boundary
        CMPX    #$1999
        BNE     FPWAIT
        ADDB    #3
        ABX                     ; 20 cycles at the boundary, then X is reloaded
FPWAIT  DECB
        BNE     FPWAIT
        LDX     #FACM+4         ; the saved digit becomes the carry slot
FPX1    LDA     ,-X
        LDB     #10
        MUL
        ADDB    ,S
        ADCA    #0
        STB     ,X
        STA     ,S
        CMPX    #FACM
        BNE     FPX1
        PULS    A,PC

* FTRUNC: FAC with its fraction dropped (towards 0). FRACNZ: minus the number of nonzero dropped parts (0 to -4); TRSGN: the sign.
FTRUNC  JSR     ROUND
        CLR     <FRACNZ
        LDA     <FACSGN
        STA     <TRSGN
        LDA     <FACEXP
        BEQ     FTR9
        CMPA    #160
        BHS     FTR9            ; 2^32 and up: whole already
        CMPA    #129
        BHS     FTR1
        DEC     <FRACNZ         ; below 1: 0, after a wait as the original's [BB bb10 time-int: INT(.5)]
        LDA     #INTB1
        BSR     FTRW
        JMP     FZERO
FTR1    LDB     #160
        SUBB    <FACEXP         ; bits to clear, 1-31: a wait of 23 cycles each, as the original's INT takes [BB
        TFR     B,A             ; bb10 time-int: INT of 3.5, 1000.5, 1E6+.5 and 1E9+.5]
        BSR     FTRW
        LDX     #FACM+3
FTR2    CMPB    #8
        BLO     FTR3
        TST     ,X
        BEQ     FTR2A
        DEC     <FRACNZ
FTR2A   CLR     ,X
        LEAX    -1,X
        SUBB    #8
        BRA     FTR2
FTR3    TSTB
        BEQ     FTR9
        DECA                    ; FTRW returned A zero; start the mask at $FF
FTR4    LSLA
        DECB
        BNE     FTR4
        PSHS    A
        COMA
        ANDA    ,X
        BEQ     FTR5
        DEC     <FRACNZ
FTR5    PULS    A
        ANDA    ,X
        STA     ,X
FTR9    RTS
INTB1   EQU     19
RNDDLY  EQU     19              ; 500 calls with the statement and expression hooks in place
* FTRW: a wait of A x 19 cycles (A not 0). Keeps B.
FTRW    PSHS    D
        PULS    D
        DECA
        BNE     FTRW
        RTS
* FINT: FAC rounded down (INT)
FINT    BSR     FTRUNC
        TST     <TRSGN
        BPL     FTR9
        TST     <FRACNZ
        BEQ     FTR9
        LDX     #FPM1
        JMP     FADDX

* INT(x), FIX(x), SGN(x) (ABS(x) is in vars.inc)
FIX     JSR     <ZFNARGN
        BRA     FTRUNC

* FNARGN: ( numeric expression )
FNARGN  JSR     <ZLPAREN
        JSR     <ZEVNUM
        JMP     <ZRPAREN
* FMULX, FADDX: FAC = [X] x FAC, [X] + FAC, for the packed number at X. FDIVX: [X] / FAC. FSUBX: [X] - FAC.
* The packed-operand entry points are in fp.inc.
* FPRUN: do the steps that follow the call, a byte each, up to a 0 byte; the code after it then goes on. A step
* is an operation (bits 7-5) on a packed number (bits 4-0): 1-7 are FPT1-FPT6 and POLYV, 8 and up the constants
* from FPCON on. Keeps nothing but the stack.
F_STO   EQU     $20             ; store FAC (rounded)
F_LD    EQU     $40             ; FAC = it
F_MUL   EQU     $60             ; FAC = it x FAC
F_ADD   EQU     $80             ; FAC = it + FAC
F_RDIV  EQU     $A0             ; FAC = FAC / it
F_DIVX  EQU     $C0             ; FAC = it / FAC
F_SUBX  EQU     $E0             ; FAC = it - FAC
K_2PI   EQU     (TWOPI-FPCON)/5+8
K_QTR   EQU     (QUARTR-FPCON)/5+8
K_LN2   EQU     (LN2-FPCON)/5+8
K_ILN2  EQU     (INVLN2-FPCON)/5+8
K_SQR3  EQU     (SQRT3-FPCON)/5+8
K_SQRH  EQU     (SQRHLF-FPCON)/5+8
K_SQR2  EQU     (SQRT2-FPCON)/5+8
K_PIO2  EQU     (PIO2-FPCON)/5+8
K_PIO6  EQU     (PIO6-FPCON)/5+8
K_M1    EQU     (FPM1-FPCON)/5+8
K_HALF  EQU     (FPHALF-FPCON)/5+8
FPRUN   PULS    U
FPR1    LDB     ,U+
        BEQ     FPR3
        PSHS    B,U
        ANDB    #$1F
        LDX     #FPT1-5
        CMPB    #8
        BLO     FPR2
        LDX     #FPCON-40
FPR2    LDA     #5
        MUL
        ABX
        PULS    B
        LSRB
        LSRB
        LSRB
        LSRB
        ANDB    #$0E
        LDU     #FPOPS-2
        JSR     [B,U]
        PULS    U
        BRA     FPR1
FPR3    JMP     ,U
* GIVUNS: D (unsigned) into FAC, a number
GIVUNS  CLR     <FACSGN
        CLR     <VALTYP
        JMP     GIV1

* POLY: FAC = c0 x^(n-1) + ... + c(n-1) for the variable x in FAC, the B coefficients packed at X (highest first)
* A = the step from one coefficient to the next: 5, or 10 for every other one of the table.
POLY    PSHS    D,X
        JSR     <ZFPRUN
        FCB     F_STO+7,0       ; POLYV
        LDX     2,S
        JSR     MOVFM
        DEC     1,S
PL1     JSR     <ZFPRUN
        FCB     F_MUL+7,0
        LDX     2,S
        LDB     ,S
        ABX
        STX     2,S
        JSR     FADDX
        DEC     1,S
        BNE     PL1
        PULS    D,X,PC
* ODDPOL: FAC = x P(x^2), P as POLY
* (A and B as POLY; bit 7 of A set: P(-x^2))
ODDPOL  PSHS    D,X
        JSR     <ZFPRUN
        FCB     F_STO+4,F_MUL+4,0       ; x kept; x^2
        PULS    D,X
        TSTA
        BPL     OP1
        ANDA    #$7F
        JSR     FNEG
OP1     BSR     POLY
        JSR     <ZFPRUN
        FCB     F_MUL+4,0
        RTS

* MSNAME: MSVAR's PTRGET, for a name in a DRAW or PLAY string that starts with a letter; anything else there (X=Q$;)
* is ?FC ERROR, as every other fault in the string, not PTRGET's ?SN [BB bb16 draw-equals-substrings].
MSNAME  JSR     <ZCHRGOT        ; skip spaces at the borrowed text pointer (DRAW X N$;)
        CMPA    #'A'
        LBHS    PTRGET
        JMP     <ZFCERR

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

        INCLUDE "mathpacked.inc"
LOGFC   JMP     <ZFCERR
* LOG(x): x = m 2^e with m in [1/2, 1); t = 1 - sqrt 2 / (m + sqrt 1/2); log2 m = t P(t^2) - 1/2 (LOGSER, four
* terms); then (log2 m + e) ln 2, each step rounded: base 2, as the original (its SQR(144) is 12 - 3 x 2^-28 and
* SQR(65536) 256 exactly, with EXP's base 2 below) [BB bb2 fn-sqr-bits]; the reduction's - 1/2 cancels near 1, as
* the original's (its LOG(1.1) is 27 units from the nearest, and LOG(.5) and LOG(2) one unit either side of ln 2) [BB
* bb10 fn-last-bit]. The two summation orders are described at LOGONE and LOGADD.
FLOG    TST     <FACSGN
        BMI     LOGFC
        LDA     <FACEXP
        BEQ     LOGFC
        SUBA    #128
        STA     <LOGE
        LDA     #128
        STA     <FACEXP
        JSR     <ZFPRUN         ; m; + sqrt 1/2; sqrt 2 over that; 1 - that: t
        FCB     F_ADD+K_SQRH,F_DIVX+K_SQR2,F_SUBX+K_ONE,0
        LDX     #64             ; 512 cycles: LOG(.625) no faster than the original's [BB bb14b time-math: 172
        JSR     CW0             ; fields for 120 passes, 18 of them the loop; ours 170 without the wait]
        LDX     #LOGSER
        LDD     #$0504
        JSR     ODDPOL          ; t P(t^2)
        JSR     <ZFPRUN
        FCB     F_STO+3,0       ; p = t P(t^2)
        LDB     <LOGE
        CMPB    #1
        LBEQ    LOGONE          ; cancellation for 1 <= x < 2
        SEX
        JSR     GIVABF
        JMP     LOGADD          ; combine e - 1/2 first, exactly

        INCLUDE "public.inc"

FPOPS   FDB     MOVMF,MOVFM,FMULX,FADDX,FDIVR,FDIVX,FSUBX

* STR$(n): the number as PRINT shows it, without the space after
STRS    JSR     <ZFNARGN
        JSR     FOUT
STRZ    CLRB                    ; the 0-terminated text at X as a string
STZ1    TST     B,X
        BEQ     STZ2
        INCB
        BRA     STZ1
STZ2    JMP     STRCPY


* SIN(x) in turns, as the original [BB bb10 fn-last-bit: every SIN, COS and TAN bit for bit; fn-trig-big]:
* f = x / 2 pi less its INT (from 2^32 turns on f is 0: SIN(1E10) is 0; at 1E9 a sixteenth of a turn,
* SIN(1E9) .707106781), then folded to v (half turns, from -1/2 to 1/2, sin(pi v) = sin(2 pi f)) by the steps
* g = 2f, or 2f - 1 with the sign changed from 1 on, |1/2 - g|, 1/2 less that (each rounded: SIN(.001) is 82
* units below the nearest, as v rounded at 1/2 - g's place gives); then v x the series in v^2 (SINSER). COS(x) is
* SIN(x + pi/2), x + pi/2 rounded (COS(1E9) .923879533, COS(-1E9) .707106781). TAN(x) is SIN(x) over the sine of
* 1/4 - f turns (1 more when that is below 0): the same f, not COS(x) (TAN(1E9) is 1; TAN(100) 35 units off SIN(100)
* / COS(100))
FCOS    JSR     <ZFPRUN
        FCB     F_ADD+K_PIO2,0
FSIN    BSR     SINRED
* SINF: the sine of f turns, f in FAC from 0 to below 1
SINF    TST     <FACEXP         ; g = 2f
        BEQ     SF1
        INC     <FACEXP
SF1     LDX     #FPONE
        JSR     FCMPM
        STA     <QUAD           ; 1 below 1; 0 or $FF from 1 on: the sign changed
        BGT     SF2
        JSR     <ZFPRUN         ; g - 1 (as 2 - 2f, the sign aside)
        FCB     F_ADD+K_M1,0
SF2     JSR     <ZFPRUN
        FCB     F_SUBX+K_HALF,0
        CLR     <FACSGN
        JSR     <ZFPRUN
        FCB     F_SUBX+K_HALF,0
        LDX     #SINSER
        LDD     #$0506
        JSR     ODDPOL
        DEC     <QUAD
        LBNE    FNEG
        RTS
* SINRED: FAC = x / 2 pi less its INT, from 0 to below 1
SINRED  JSR     <ZFPRUN
        FCB     F_RDIV+K_2PI,F_STO+1,0
        JSR     FINT
        JSR     <ZFPRUN
        FCB     F_SUBX+1,F_STO+5,0      ; (kept for TAN)
        RTS
FTAN    BSR     SINRED
        BSR     SINF
        JSR     <ZFPRUN         ; the sine kept; 1/4 - f
        FCB     F_STO+6,F_LD+5,F_SUBX+K_QTR,0
        TST     <FACSGN
        BPL     FTN1
        JSR     <ZFPRUN
        FCB     F_ADD+K_ONE,0
FTN1    BSR     SINF
        JSR     <ZFPRUN
        FCB     F_DIVX+6,0
        RTS

* ATN(x): |x| > 1 uses pi/2 - ATN(1/x); above tan(pi/12) it uses pi/6 + ATN((x sqrt 3 - 1)/(x + sqrt 3));
* then x - x^3/3 + x^5/5 - ...
FATN    LDA     <FACSGN
        STA     <ATSGN
        CLR     <FACSGN
        CLR     <ATINV
        CLR     <ATADD
        LDX     #FPONE
        JSR     FCMPM
        BPL     AT1
        INC     <ATINV          ; 1/x
        JSR     FDIV
AT1     LDX     #TANP12
        JSR     FCMPM
        BPL     AT2
        INC     <ATADD
        JSR     <ZFPRUN           ; x; x + sqrt 3; x again; x sqrt 3; - 1; / (x + sqrt 3)
        FCB     F_STO+1,F_ADD+K_SQR3,F_STO+2,F_LD+1,F_MUL+K_SQR3,F_ADD+K_M1,F_RDIV+2,0
AT2     LDX     #ODDTAB
        LDD     #$850A
        INCLUDE "atn-series-call.inc" ; production: JSR A,X, signed $85 reaches ODDPOL
AT2DONE TST     <ATADD
        BEQ     AT3
        JSR     <ZFPRUN
        FCB     F_ADD+K_PIO6,0
AT3     TST     <ATINV
        BEQ     AT4
        JSR     <ZFPRUN
        FCB     F_SUBX+K_PIO2,0 ; pi/2 - it
AT4     TST     <FACEXP
        BEQ     AT5
        LDA     <ATSGN
        STA     <FACSGN
AT5     RTS

* FPOWER: FAC = ARG ^ FAC, always EXP(e LOG |base|), as the original's: its 2^2 is 4 and a unit, 2^-1 just under
* .5, 2^66 44 units over, while 2^30 and 2^60 come out exact [BB bb13c fn-log-pow, bb10 num-print-big]. A base
* below 0 takes a whole exponent (else ?FC ERROR) and gives the result's sign by its parity ((-2)^3 is -8 and a
* unit there; the whole exponent's parity, so (-1)^32769 is -1.00000529 [BB bb14b fn-pow-odd]); a base of 0 gives
* 1 to the power 0, ?/0 ERROR below 0, else 0 [BB bb13c].
FPOWER  JSR     <ZFPRUN
        FCB     F_STO+5,0       ; the exponent
        JSR     MOVFA
        JSR     <ZFPRUN
        FCB     F_STO+6,0       ; the base
PW5     CLR     <PWSGN          ; (SQR: FPT5 .5, FPT6 and FAC the number)
        TST     <FACEXP
        BNE     PW1
        LDX     #FPT5           ; 0 to a power: 1 to 0, ?/0 ERROR below 0, else 0
        LDA     ,X
        BEQ     PW0
        TST     1,X
        LBMI    DZERR
        JMP     FZERO
PW0     JSR     <ZFPRUN
        FCB     F_LD+K_ONE,0
        RTS
PW1     TST     <FACSGN
        BPL     PW6
        JSR     <ZFPRUN         ; below 0: the exponent whole, its parity the sign
        FCB     F_LD+5,0
        JSR     FTRUNC
        LDB     <FRACNZ         ; sign-extend the negative count to A=$FF, or A=$00 for a whole power
        SEX                     ; [BB bb27-probes-real.json; tests/basic/fc/fc-018e.md]
        LBNE    FCERR
        LDA     <FACEXP
        CMPA    #128+32         ; 2^32 and up: even (the mantissa holds no lower bit)
        BHI     PW2
        JSR     QINT            ; |y| as a 32-bit integer, its lowest bit into PWSGN (0 from PW5)
        LSR     <FACM+3
        ROL     <PWSGN
PW2     JSR     <ZFPRUN
        FCB     F_LD+6,0
        CLR     <FACSGN
PW6     JSR     FLOG
        JSR     <ZFPRUN
        FCB     F_MUL+5,0
        JSR     FEXP
        TST     <PWSGN
        BEQ     AT5             ; shared return
        JMP     FNEG

* RND(x): the next number of the generator, seed = seed x $40E64DAB + $05B0658B (mod 2^32), the original's sequence
* [BB bb8 rnd-seq: inferred from its values, docs/clean-room-basic.md section 5]. RND(0) gives the new seed as a
* fraction from 0 to below 1, the product's bits 40-47 its guard byte (rounded when stored); a negative argument
* makes the seed its mantissa's four bytes, then gives what RND(0) gives [BB]; an exponent byte of 0 is 0 whatever
* its sign bit [BB bb9 rnd-neg]. RND(n) for n above 0 takes one step and gives INT(f x INT(n) + 1), f the fraction
* rounded, the product rounded before the 1 is added, the sum rounded before INT: RND(1.5) is 1 where f x 1.5 is
* 1.2, RND(1) is 2 where f is 1 - 2^-32 [BB bb9 rnd-args].
RNDF    TST     <FACEXP         ; (RNDF: RND of FAC)
        BEQ     RN1             ; 0, whatever its sign [BB bb9 rnd-neg]
        TST     <FACSGN
        BPL     RN1
        LDD     <FACM           ; reseed
        STD     SEED
        LDD     <FACM+2
        STD     SEED+2
        CLR     <FACEXP         ; then as RND(0) [BB bb8 rnd-seq]
RN1     LDB     #RNDDLY         ; RND's wait [BB bb9 rnd-timing]
RNW     DECB
        BNE     RNW
        JSR     <ZFPRUN
        FCB     F_STO+5,0
        LDD     SEED            ; seed x $40E64DAB: FMUL's 64-bit product
        STD     <FACM
        LDD     SEED+2
        STD     <FACM+2
        LDD     #$40E6
        STD     <ARGM
        LDD     #$4DAB
        STD     <ARGM+2
        JSR     MULMAN
        LDD     <PROD+6         ; its low 32 bits + $05B0658B: the seed, and the fraction's mantissa
        ADDD    #$658B
        STD     SEED+2
        STD     <FACM+2
        LDD     <PROD+4
        ADCB    #$B0
        ADCA    #$05
        STD     SEED
        STD     <FACM
        LDA     <PROD+2         ; the guard byte
        STA     <FACEXT
        CLR     <FACSGN
        LDA     #128
        STA     <FACEXP
        JSR     NORM
        LDX     #FPT5
        TST     ,X
        BEQ     RN9             ; RND(0)
        JSR     <ZFPRUN         ; f, rounded; n
        FCB     F_STO+4,F_LD+5,0
        JSR     FTRUNC          ; INT(n)
        JSR     <ZFPRUN         ; x f (f the right operand: the product's time hangs on its bits, as the original's
        FCB     F_STO+5,F_LD+4,F_MUL+5,F_ADD+K_ONE,0     ; [BB bb9 rnd-timing]), + 1
        JMP     FTRUNC


* MOVFM: FAC = the packed number at X. Keep X; use D. (fp.inc's, beside MOVAM; here so that a routine starts at
* $A000: docs/clean-room-basic.md section 3)
MOVFM   LDD     ,X
        STA     <FACEXP         ; the exponent
        SEX
        STA     <FACSGN         ; the sign: bit 7 of the first mantissa byte
        ORB     #$80
        STB     <FACM
        LDD     2,X
        STD     <FACM+1
        LDA     4,X
        STA     <FACM+3
        CLR     <FACEXT         ; the guard byte
RN9     RTS
