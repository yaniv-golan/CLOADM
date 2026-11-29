; snden-hold.asm: what happens to the sound level while SNDEN (PIA1 CB2) is OFF? Our own firmware, no ROM code, in
; place of the BASIC ROM.
;
; WHY THE OFF PATH MATTERS. PIA1's CB2 pin is the sound enable. It is an OUTPUT only while CRB bit 5 is set; with bit
; 5 clear the pin is an input and the chip does not drive it. MAME 0.264 (6821pia.cpp control_b_w, set_out_cb2) keeps
; the LAST OUTPUT VALUE in m_out_cb2 and coco.h's snden() reads that latch. An earlier version of this firmware wrote
; CRB = 0 for its "off" windows and therefore never disabled sound in MAME at all; every window here uses an OUTPUT
; path instead, so the level it measures is one SNDEN really controls.
;
;   ON   = CRB $3C: CB2 an OUTPUT, set/reset mode, bit 3 set  -> CB2 high -> sound enabled
;   OFF  = CRB $34: CB2 an OUTPUT, set/reset mode, bit 3 clear -> CB2 low  -> sound disabled
;   CRB = 0 (CB2 an INPUT) is a THIRD path and is not exercised here: MAME's control_b_w leaves the latch where it
;   is for that write, and port_b_w's strobe branch drives it high on a later PORT write. Our machine does not model
;   that path yet; it belongs to a follow-up.
;
; The question is answered WITHIN one recording on each side (each window's level against the same run's other
; windows), so nothing depends on matching MAME's sample clock, scale or offset. The predictions are MAME 0.264's,
; from coco.cpp update_sound() + dac.cpp: DAC_6BIT_BINARY_WEIGHTED gain 0.125 over -1..1 with dac_gain_bw 2.0, so
; one DAC step is 0.0078 and DAC 0 is -0.1250, DAC 32 is 0.0000, DAC 63 is 0.3672; DAC_1BIT is -1..1 gain 0.125, so
; PB1 high adds +0.25 to PB1 low. update_sound() recomputes m_analog_audio_level only while SNDEN is high AND the mux
; selects the DAC; in every other state it HOLDS the last value. (In code: `if ((status & SOUNDMUX_ENABLE) != 0)
; m_analog_audio_level = ...`, where SOUNDMUX_ENABLE is set only for SNDEN high with both mux selects low.)
;
;  w  action                                                  MAME predicts
;  1  ON, DAC 63                                               0.2422
;  2  OFF, no write (hold)                                     0.2422
;  3  OFF, write DAC 0 inside the off window (hold)            0.2422
;  4  OFF, write DAC 16 inside the off window (hold)           0.2422
;  5  ON: the value written while off applies now             -0.1250  (DAC 16, PB1 low)
;  6  OFF, no write (hold)                                    -0.1250
;  7  OFF, PB1 high (the 1-bit sound is always connected)      0.1250  (DAC 16 + 1 bit)
;  8  OFF, PB1 low                                            -0.1250
;  9  ON, DAC 63 (control: the level IS recomputed while on)   0.2422
; 10  OFF, no write (hold)                                     0.2422
; 11  OFF, write DAC 0 (hold)                                  0.2422
;
; PHASE counts the windows in order; the comparison finds each window by its phase.
SEG     EQU     4
PHASE   EQU     $0F00
        ORG     $A000
START   ORCC    #$50
        LDS     #$0E00
        CLR     PHASE
; PIA0 CA2/CB2 as outputs, set/reset mode, low (SEL1/SEL2 select the DAC); PIA0 CRB keeps its data register selected
        LDA     #$34
        STA     $FF01
        STA     $FF03
; PIA1: PA2-PA7 the DAC (DDRA $FC), PB1 an output (DDRB $02), CRA and CRB data registers selected, CB2 low.
; The DDR writes must come while the CRs still select the DDR (bit 2 clear); the $34 writes then select the data
; registers, and the following CLR $FF20 writes PA (the DAC) rather than DDRA.
        LDA     #$FC
        STA     $FF20
        LDA     #$02
        STA     $FF22
        LDA     #$34
        STA     $FF21
        STA     $FF23
        CLR     $FF20
; w1: ON, DAC 63
        INC     PHASE
        LDA     #$3C
        STA     $FF23
        LDA     #$FC
        STA     $FF20
        LBSR    WAIT
; w2: OFF, no write: does the level hold?
        INC     PHASE
        LDA     #$34
        STA     $FF23
        LBSR    WAIT
; w3: still OFF, write DAC 0 inside the off window
        INC     PHASE
        CLR     $FF20
        LBSR    WAIT
; w4: still OFF, write DAC 16 inside the off window (this is the value w5 should show)
        INC     PHASE
        LDA     #$40
        STA     $FF20
        LBSR    WAIT
; w5: ON: the write made while off applies now
        INC     PHASE
        LDA     #$3C
        STA     $FF23
        LBSR    WAIT
; w6: OFF again, no write
        INC     PHASE
        LDA     #$34
        STA     $FF23
        LBSR    WAIT
; w7: still OFF, PB1 high: the 1-bit sound cannot be disabled
        INC     PHASE
        LDA     #$02
        STA     $FF22
        LBSR    WAIT
; w8: still OFF, PB1 low again
        INC     PHASE
        CLR     $FF22
        LBSR    WAIT; w9: ON, DAC 63 (control: the level is recomputed while enabled)
        INC     PHASE
        LDA     #$3C
        STA     $FF23
        LDA     #$FC
        STA     $FF20
        LBSR    WAIT
; w10: OFF, no write: hold at 63
        INC     PHASE
        LDA     #$34
        STA     $FF23
        LBSR    WAIT
; w11: still OFF, write DAC 0: still a hold, so the level must NOT move yet
        INC     PHASE
        CLR     $FF20
        LBSR    WAIT
HALT    BRA     HALT
WAIT    LDY     #SEG*12000
W1      LEAY    -1,Y
        BNE     W1
        RTS
        ORG     $BFF2
        FDB     START,START,START,START,START,START,START
