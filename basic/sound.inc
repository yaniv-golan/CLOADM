* LLIST [range]: the normal output router reads DEVNUM for every character.
LLIST   LDA     #$FE
        STA     <DEVNUM
        JMP     LIST            ; (it ends through READY, which ends the printer's output: PRTEND)


* E10INC, E10DEC: FPE10 + 1, - 1. E10ADJ: FPE10 + B (signed). The new value is in D too.
E10INC  LDB     #1
        FCB     $8C             ; (CMPX #: skips the LDB)
E10DEC  LDB     #-1
E10ADJ  SEX
        ADDD    <FPE10
        STD     <FPE10
        RTS

* ---------------- sound: the tone loop, SOUND, AUDIO, JOYSTK ----------------
* docs/clean-room-basic-p2.md sections 6 and 7. The hardware [HW: js/machines/cocopia.js]: the 6-bit DAC is PIA 1
* port A bits 2-7; the speaker hears it when the multiplexer selects it (PIA 0 CA2 and CB2 low) and sound is on
* (PIA 1 CB2 high). The multiplexer also picks what the joystick comparator (PIA 0 PA7) sees: CB2 the joystick (low
* the right one), CA2 the axis (low x). The wave is our own square wave [OWN, decision 3]; its pitch, length and
* loudness are what must match the original. SOUND's period (SNDP0, SNDPK), the delay before its gate and the
* gate-on MULs are set by instruction cycles, not equates; the rest are equates here (the PLAY ones in play.inc).

VMID    EQU     124             ; the DAC byte at the wave's middle: level 31, a pause's level [OWN]
SNDH    EQU     252             ; SOUND's levels: 63 and 0, full scale [BB bb2 snd-sound, snd-audio, snd-timer]
SNDL    EQU     0
SNDU    EQU     4               ; SOUND's unit: 4 fields (0.08 s) [BB bb2 snd-sound d1-d20: 4d-1 to 4d fields]
SNDP0   EQU     100             ; SOUND t's period: SNDP0 + SNDPK x (256 - t) cycles [BB bb2 snd-sound: 5,200 at t = 1,
SNDPK   EQU     20              ;   4,220, 3,220, 2,220, 1,220, 120 at 50, 100, 150, 200, 255; exact]. The tone loop's
*                                   instruction cycles set them (SDNEXT), not these values: the tests check one by the other
TOVH    EQU     67              ; PLAY cycles per period outside the delay loops

* AUDIO ON: the cassette input to the speaker (the multiplexer: CA2 high, CB2 low), sound on [UM; HW]; AUDIO OFF:
* sound off, the multiplexer as it is [BB bb2 snd-audio: off with the multiplexer still on the cassette]
AUDIO   CMPA    #T_ON
        BEQ     AU1
        CMPA    #T_OFF
        LBNE    SNERR
        BSR     SNDOFF
        BRA     AU2
AU1     LDB     #$3C            ; PIA 0 control A: CA2 output high
        BSR     SNDSEL
AU2     JMP     <ZCHRGET
* SNDDAC: the multiplexer to the DAC and sound on; SNDSEL: the same with B as PIA 0's control A (CB2, the other
* half of the multiplexer, is always low outside JOYSTK); SNDOFF: sound off. Keep A, X, Y, U.
SNDDAC  LDB     #$34
SNDSEL  STB     PIA0CA
        LDB     #$3C            ; PIA 1 CB2 high: sound on
        FCB     $8C             ; (CMPX #: skips the LDB)
SNDOFF  LDB     #$34            ; PIA 1 CB2 low: sound off
        STB     PIA1CB
        RTS

* SOUND t,d: tone t (1-255, higher is higher) for d (1-255) units [UM]; it ends with the DAC low and sound off, the
* multiplexer on the DAC [BB bb2 snd-audio, snd-timer: the next sound starts from level 0]
SOUND   JSR     <ZGETBYT
        TSTB
        BEQ     SNFC
        PSHS    B
        JSR     COMBYT
        TSTB
        BEQ     SNFC
        LDA     #SNDU
        MUL
        ADDD    TIMER
        TFR     D,X
        PULS    B
        NEGB
        PSHS    B,X
* Allow the output to settle after the hook calls [BB bb2 snd-sound].
        LDB     #90
        BSR     SD1
        LDY     TIMER
        LDU     #PIA1A
        BSR     SNDDAC
        MUL                     ; 22 gate-on setup cycles: the simple bb2 tones give residue 13 (see section 7)
        MUL
* k = 256 - pitch. Four five-cycle waits per period. The ordinary path takes 100 + 20k cycles.
* A field costs the handler's 104 plus the conditional seven-cycle LDY. Mask IRQ across the
* deadline sample and first rising crossing so the surcharge belongs to one measured period.
SDNEXT  LDA     #VMID
        STA     ,U
        BSR     SDWAIT
        LDA     #SNDH
        STA     ,U
        ANDCC   #$EF
        BSR     SDWAIT
        LDA     #VMID
        STA     ,U
        LDB     ,S
SD2     DECB
        BNE     SD2
SDLOW   ABX                     ; B just counted down to zero: three cycles with X and CC intact
        CLRA                    ; SNDL
        STA     ,U
        ORCC    #$10
        CMPY    TIMER
        BEQ     SDCHECK
        LDY     TIMER
SDCHECK CMPY    1,S             ; signed difference from the deadline, also across TIMER wrap
        BPL     SDDONE
        LDB     ,S
SD3     DECB
        BNE     SD3
        BRA     SDNEXT
SDDONE  ANDCC   #$EF
        LEAS    3,S
        BRA     SNDOFF
SDWAIT  LDB     2,S
SD1     DECB
        BNE     SD1
        RTS
* The DRAW letters and SNFC together fill the space before the pinned CLSDEF entry.
DRLET   FCC     "UERFDGLH"      ; the directions, an eighth of a turn apart clockwise
SNFC    JMP     <ZFCERR

* JOYSTK(n): axis n (0 right x, 1 right y, 2 left x, 3 left y), 0-63 [UM]. JOYSTK(0) reads all four and keeps them;
* 1-3 give what it kept [UM; BB]. Each axis by successive approximation on the DAC, from bit 5 down: a bit stays if
* the comparator says the axis is at or above the value tried [HW]. Sound is off while it reads, and the multiplexer
* goes back to the DAC after [OWN].
JOYSTK  JSR     <ZFNARGN
        JSR     CNVBYT
        CMPB    #3
        BHI     SNFC
        TSTB
        BNE     JY4
        BSR     JOYIN
        CLRB
JY4     LDX     #JOYV
        LDB     B,X
        JMP     GIVB

JOYIN   LDX     #12
        LDB     <JYSEEN
        BNE     JYWAIT
        INC     <JYSEEN
        LDX     #1018
        ABX                     ; B=0 on the initial settling path, three cycles
JYWAIT  LBSR    DELAYX
JYAGAIN LDU     #PIA0CA
        LDA     PIA1CB
        PSHS    A               ; the sound switch
        LDD     #$3435
        STA     PIA1CB
        LDX     #JOYV                     ; PIA 0 control A and B: axis 0
JY1     STA     ,U
        STB     2,U
        PSHS    D
        CLRB
        LDA     #$80
        PSHS    A
JY2     STA     ,S
        ORB     ,S
        STB     PIA1A
        TST     -1,U
        BPL     JYLOW
        FCB     $8C             ; CMPX immediate takes the cycles of EORB ,S
JYLOW   EORB    ,S
        LSRA
        CMPA    #2
        BHI     JY2
        LEAS    1,S
        LSRB
        LSRB
        STB     ,X+
        PULS    D
        EORA    #8              ; the other axis
        BITA    #8
        BNE     JY1
        EORB    #8              ; the other joystick
        BITB    #8
        BNE     JY1
        STA     ,U
        STB     2,U          ; the multiplexer back to the DAC
        PULS    A
        STA     PIA1CB
        RTS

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
