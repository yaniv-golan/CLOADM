* ---------------- PLAY ----------------
* docs/clean-room-basic-p2.md section 6. PLAY s$: the music commands [UM]: A-G a note, # or + after it sharp, - flat;
* N n (or n alone) note 1-12 of the octave; O n octave 1-5, O+ up one, O- down one, O> double and O< halve; L n length 1/n, with dots; T n
* tempo 1-255 (T> double, T< halve); V n volume 0-31; P n a pause of length 1/n; X var$; a substring; =var; for any number. Dots after a
* length extend it (PLDUR); a dot anywhere else, or a bare > or <, is
* ?FC ERROR after what came before it has played [BB bb2 snd-play-length dot-note, dot-both, pause-dot;
* snd-play-persist octave-modifiers]. The settings last from one PLAY to the next until CLRVAR (RUN, NEW, CLEAR, cold
* start) sets the defaults again: O3, L4, T2 and the default volume [UM; BB bb2 snd-play-persist; the octave BB
* snd-play-pitch default-a: the first PLAY's A is octave 3's, though the manual says O2]. Out of range or an unknown
* command: ?FC ERROR, sound off [BB]. BREAK is not checked [BB bb2 snd-timer break-play].

* the constants the black-box measures fix [BB bb2 snd-play-pitch, snd-play-length, snd-play-volume]
NOTEA   EQU     44000           ; octave 3's A in 1/100 Hz, for a CPU clock of 894,886 Hz (the NTSC machines'): the
*                                 45 measured periods fit 894886/NOTEA from 2033.53 to 2033.89 cycles
NOTEP   EQU     894886*1600/NOTEA ; octave 3's A, 16 x its period in cycles (32,541; 435.0 Hz on the Dragon)
PRND    EQU     40              ; in quarter cycles: the period is rounded down on its grid from 10 cycles above it
NGR3    EQU     20              ; octaves 3-5: the grid, 20 cycles; the period NAD3 more
NAD3    EQU     3
NGR1    EQU     32              ; octaves 1-2: the grid 32 cycles, NAD1 more
NAD1    EQU     11
PLAYW   EQU     255             ; ceil(255 / (L x T)) fields [BB bb12 snd-play-stop, bb10 snd-play-dac long]
PVDEF   EQU     58              ; the default volume: the levels 46 and 17 (V15 gives 46 and 16) [BB snd-play-volume]
PPER    EQU     3460            ; a pause's period: four writes of the middle level, the sound left on [BB bb2 snd-play-length
*                                 pause4, pause8, pause16: a write every 865 cycles or so through the pause]

PLCOUNT EQU     USKIND
PLDIVIS EQU     USEXP

* TONE: PLAY period D, X positive fields, levels in U (high, low). Two equal eight-cycle
* delay loops and one fine loop give P = TOVH + 16k + 5(j+1). For n = P - TOVH, j = (13n-1) & 15
* because 5 x 13 = 1 mod 16. The shortest PLAY period leaves a positive k.
* U addresses k (0-1), the levels (2-3), j (4), the field deadline (5-6) and the saved period (7-8).
* When the field deadline passes the period still completes; PYEND then sets the idle high level.
TONE    PSHS    D
        TFR     X,D
        ADDD    TIMER
        PSHS    D               ; the end
        LDD     2,S
        SUBD    #TOVH
        TFR     D,X             ; n
        LDA     #13
        MUL
        DECB
        ANDB    #15             ; j
        PSHS    B
        INCB
        LDA     #5
        MUL
        PSHS    D               ; 5 (j + 1)
        TFR     X,D
        SUBD    ,S++
        LSRA
        RORB
        LSRA
        RORB
        LSRA
        RORB
        LSRA
        RORB                    ; k
        PSHS    U               ; the levels
        PSHS    D
        TFR     S,U
        LDY     #PIA1A
* one period: 23 + 5 + 20 + 19 = 67 cycles, TOVH, besides the delay loops' passes. The interrupt is held off from
* reading TIMER to the first level's write, so a field that ends the note never lengthens a period that is completed.
TN1     LDA     #VMID           ; 2  the middle
        STA     ,Y              ; 4
        LDA     2,U             ; 5  the first level
        STA     ,Y              ; 4
        ANDCC   #$EF            ; 3
        LDX     ,U              ; 5
TN1A    LEAX    -1,X            ; 5
        BNE     TN1A            ; 3
        LDB     4,U             ; 5
TN1B    DECB                    ; 2  (j + 1 passes)
        BPL     TN1B            ; 3
        LDA     #VMID           ; 2  the middle
        STA     ,Y              ; 4
        LDA     3,U             ; 5  the second level
        STA     ,Y              ; 4
        LDX     ,U              ; 5
TN2     LEAX    -1,X            ; 5
        BNE     TN2             ; 3
        ORCC    #$10            ; 3
        LDD     TIMER           ; 6  (TIMER is at $0112, out of the direct page)
        SUBD    5,U             ; 7
        BMI     TN1             ; 3
        LEAS    9,S
        ANDCC   #$EF
        RTS

* the cassette's errors: the motor stops; a program half loaded is cleared (CLDBAS 1; 0 for ?DS ERROR, which keeps
* the lines loaded before it [BB bb8 cas-multi]). B = the error. ?IO ERROR leaves the file open (CLDBAS $FF), at its
* end (EOF(-1) is -1 [BB bb8 cas-left-open]): OPEN, CSAVE and SKIPF are then ?AO ERROR, and the file stays open
* [BB bb5 cas-errors: SKIPF after a CLOAD that met a bad block]
CLFM    LDB     #ERR_FM
        FCB     $8C             ; (CMPX #: skips the next LDB)
CLOM    LDB     #ERR_OM
        FCB     $8C             ; (CMPX #: skips the next LDB)
CLDS    LDB     #ERR_DS
        FCB     $8C             ; (CMPX #: skips the next LDB)
CLIO    LDB     #ERR_IO
CASERR  JSR     <ZCASOFF
        TST     <CLDBAS         ; (1 or 2: a program loading; $FF, $FE: a data file, kept)
        BLE     CE1
        JSR     NEWPRG
CE1     CLR     <CLDBAS
        CMPB    #ERR_IO
        BNE     CE2
        DEC     <CLDBAS
        LDA     #$FF            ; (CBTYP the end of file's, nothing in hand)
        STA     <CBTYP
        CLR     <CBLEN
CE2     JMP     <ZERROR

* P n: a pause of length 1/n [UM], without the length's dots [OWN]: a tone of period PPER with both halves at the
* middle level, so nothing is heard and the sound stays on [BB bb2 snd-play-length
* pause4: a pause and the note after it are one run]
PYP     BSR     PBYTE
        BEQ     PFC
        CLRA
        LBSR    PLDUR
        LDU     #VMID*256+VMID
        LDD     #PPER
        JMP     TONE

PYV     BSR     PBYTE           ; V 0-31: the levels 31 + V and 31 - V; V0 silent [UM 1-31; BB bb2 snd-play-volume]
        CMPB    #31
        BHI     PFC
        ASLB
        ASLB
        STB     <PLVOL
        RTS

* O n, O+, O-: the octave 1-5
PYO     JSR     MSGET
        BCS     PYO1
        CMPA    #'+'
        BEQ     PYUP
        CMPA    #'-'
        BEQ     PYDN
        JSR     MSBACK
PYO1    BSR     PONUM
        BRA     PYO2
PYUP    LDB     <PLOCT
        INCB
        BRA     PYO2
PYDN    LDB     <PLOCT
        DECB
PYO2    DECB
        CMPB    #4
        BHI     PFC
        INCB
        STB     <PLOCT
        RTS

PTNUM   JSR     MSNUM
        BCC     PNUMOK
        LDX     #PLTMP
* Close the preceding note before changing the setting so the transition
* retains the last sounding cycles of the old note. SNDDAC keeps X.
PREL    JSR     SNDOFF
        JSR     SNDDAC
        LDB     ,X
        JSR     MSGET           ; end gives $FF, which fails both comparisons
        CMPA    #'>'
        BEQ     PDBL
        CMPA    #'<'
        BNE     PFC
        LSRB
        RTS

* The two already-invalid edge spellings keep their 29-cycle error path.
* Give middle-octave errors time to recover the keyboard field phase. At O3
* the additional 800 cycles preserve the length of the following bb16 note.
PYBAD   LDA     >PLOCT
        DECA
        ANDA    #3
        LDB     #80
        MUL
        INCB
PYERRWT DECB
        BNE     PYERRWT
PFC     LBSR    PYEND
UNIMPL  JMP     <ZFCERR

* PBYTE: a number 0-255 into B, Z set for 0 (?FC ERROR if there is none, or for a value out of range)
PBYTE   JSR     MSNUM
        BCS     PFC
PNUMOK  TSTB
        RTS

* L n (1-255) and its dots; T n (1-255); V n
PYL     BSR     PBYTE
        BEQ     PFC
        STB     <PLLEN
        CLRB                    ; the dots that follow
PDT1    JSR     MSGET           ; (keeps B)
        BCS     PDT3
        CMPA    #'.'
        BNE     PDT2
        CMPB    #8              ; one more dot, up to 8: each adds half the last part, nothing after 8 halvings, so
        ADCB    #0              ;   more change nothing; uncapped, 129 dots to 255 added nothing and 256 wrapped to 0 [OWN]
        BRA     PDT1
PDT2    JSR     MSBACK
PDT3    STB     PLDOT
        RTS

* EXEC calls the supplied or saved machine-code address. A zero address is ?FC.
EXEC    BEQ     EXC1
        JSR     EVADR
        STD     <EXECAD
EXC1    LDX     <EXECAD
        BEQ     UNIMPL          ; 0 POKEd into $9D-$9E: not run [OWN]
        JSR     ,X
        JMP     <ZCHRGOT

* Keep the ordinary numeric O and T paths at PBYTE's cycle count. Only a
* missing number can introduce a relative operator [BB bb16].
PONUM   JSR     MSNUM
        BCC     PNUMOK
        LDX     #PLOCT
        BRA     PREL

PYT     BSR     PTNUM
        BEQ     PFC
        STB     <PLTMP
        RTS

* Keyboard bit masks. The final $80 is the immediate SUBA opcode at PYLN.
BITTAB  FCB     $01,$02,$04,$08,$10,$20,$40

* a letter A-G, or a number alone (a note number; anything else gives ?FC ERROR from PBYTE)
PYLN    SUBA    #'A'
        CMPA    #'G'-'A'
        BLS     PYLET
        JSR     MSBACK
* N n: note 1-12
PYN     BSR     PBYTE
        DECB
        CMPB    #11
        BHI     PFC
        INCB
        BRA     PYNOTE

PDBL    ASLB
        BCS     PFC
PYRET   RTS

PYFL    DECB
        DECB
PYSH    INCB
* The validated note is already an index in this octave. Reproduce the
* setup time before the first DAC write. The saved octave counts the shifts.
PYNOTE  DECB
        CMPB    #11
        BHI     PYBAD
        LDA     <PLOCT
        PSHS    A
        ASLB
        LDX     #NTPER
        LDX     B,X
        CMPA    #3              ; (C set below octave 3; the loads keep it)
        LDD     #NGR3*256+(NGR3-NAD3)
        BCC     PYN2
        LDD     #NGR1*256+(NGR1-NAD1)
PYN2    PSHS    D               ; on stack: grid, grid minus period offset, octave
        MUL                     ; two multiplies and a short call spend 34 cycles
        MUL
        BSR     PYRET           ; D is dead until the transfer from X
        TFR     X,D
PYN3    TST     2,S             ; seven cycles per octave
        DEC     2,S
        BEQ     PYN4
        LSRA
        RORB
        BRA     PYN3
PYN4    ADDD    #PRND
        LSRA
        RORB
        LSRA
        RORB                    ; y, in cycles
        PSHS    D
* Both pitch grids divide 640. Remove groups before finding the remainder, shortening note setup
* [BB bb2 snd-play-pitch numbers; the pitch and both grids are unchanged].
PYNGR   SUBD    #640
        BCC     PYNGR
        ADDD    #640
PYN5    SUBB    2,S             ; y's remainder on the grid
        SBCA    #0
        BCC     PYN5
        ADDB    3,S             ; (remainder - grid) + (grid - NAD)
        NEGB
        SEX
        ADDD    ,S++            ; y rounded down to the grid, plus NAD
        LEAS    3,S
        PSHS    D               ; the period
        LDB     <PLLEN
        LDA     PLDOT
        BSR     PLDUR
        BSR     PLEVS
        TFR     D,U
        PULS    D
        JMP     TONE

PYLET   LDX     #NTLET
        LDB     A,X
        JSR     <<MSGET-NTLET,X  ; X points at the seven note letters
        BCS     PYNOTE
        CMPA    #'-'
        BEQ     PYFL
        CMPA    #'#'
        BEQ     PYSH
        CMPA    #'+'
        BEQ     PYSH
        JSR     MSBACK
        BRA     PYNOTE

* PLDUR borrows USKIND and USEXP during the call. MSDEP and MSPTR stay live.
PLDUR   STA     <PLCOUNT
        LDA     <PLTMP
        MUL
        STD     <PLDIVIS
        LDD     #PLAYW-1
        LDX     #0
PLDIV   LEAX    1,X
        SUBD    <PLDIVIS
        BCC     PLDIV
        TFR     X,D
        LDA     <PLCOUNT
        CMPA    #2
        BEQ     PLDTWO
        TFR     B,A
PLD3    DEC     >PLCOUNT        ; seven cycles as for the former stack counter
        BMI     PLD4
        LSRA
        STA     <PLDIVIS
        ADDB    <PLDIVIS
        BCC     PLD3
PLDCAP  LDB     #255
PLD4    CLRA
PLD5    TFR     D,X
        RTS

* PYEND: sound off, then the volume's high level on the DAC, unheard: where the next sound starts from [BB bb2
* snd-audio: sound off after PLAY; snd-play-volume v1, v0: the next PLAY starts from the last one's high level]
PYEND   JSR     SNDOFF
        BSR     PLEVS
        STA     PIA1A
        RTS

* SQR(x): x^.5, through ^'s EXP(.5 LOG x) [BB]: the original prints SQR(1E10) as 99999.9999 (bb1, fn-math), so it
* is not a square root rounded once.
FSQR    JSR     <ZFPRUN
        FCB     F_STO+6,F_LD+K_HALF,F_STO+5,F_LD+6,0
        JMP     PW5
