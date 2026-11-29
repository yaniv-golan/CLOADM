; snden-hold.asm: what the sound level does while SNDEN (PIA1 CB2) is on and off, mux by mux. Our own firmware, no
; ROM code, in place of the BASIC ROM.
;
; THE GUARD. MAME 0.264's coco.cpp update_sound() recomputes m_analog_audio_level ONLY while
; `(status & SOUNDMUX_ENABLE) != 0`, and SOUNDMUX_ENABLE is SNDEN ALONE (coco.h snden() -> PIA1 CB2's latch). So:
;   * SNDEN high: the level is recomputed for EVERY mux -- mux 0 (neither SEL) the DAC, mux 1 (SEL1) the cassette's
;     0x20 bias, mux 2 (SEL2) the cartridge's 0x20 bias, mux 3 (both SELs) 0;
;   * SNDEN low: the level is HELD, whatever the mux (MAME: "we will store and hold the last used analog audio output
;     value while the audio is disabled, to avoid introducing artifacts in software such as Tandy's Popcorn and
;     Sock Master's Donkey Kong").
; SNDEN is PIA1 CB2's OUTPUT LATCH (6821pia.cpp keeps m_out_cb2 and cb2_output() returns it): an earlier version of
; this firmware wrote CRB = 0 for its "off" windows and never disabled sound in MAME at all; every window here uses an
; OUTPUT path, so the level it measures is one SNDEN really controls.
;
;   ON   = CRB $3C: CB2 an OUTPUT, set/reset mode, bit 3 set  -> CB2 high -> sound enabled
;   OFF  = CRB $34: CB2 an OUTPUT, set/reset mode, bit 3 clear -> CB2 low  -> sound disabled
;   mux: SEL1 = PIA0 CA2 ($FF01), SEL2 = PIA0 CB2 ($FF03), each $3C high / $34 low:
;        mux 0 = neither ($34/$34), mux 1 = SEL1 only, mux 2 = SEL2 only, mux 3 = both ($3C/$3C).
;
; The level is answered WITHIN one recording on each side (each window against the same run's other windows), so
; nothing depends on matching MAME's sample clock, scale or offset. Predictions are MAME 0.264's coco.cpp update_sound()
; + dac.cpp: the 6-bit DAC (gain 0.125 over -1..1, dac_gain_bw 2.0) maps 0..63 to (-1 + dac/16) x 0.125, so one step is
; 0.125/16 = 0.0078: DAC 0 is -0.1250, DAC 16 is 0.0000, DAC 63 is 0.3672; the 1-bit sound (PB1 low, -1..1 gain 0.125)
; then adds -0.125, so DAC 63 reads 0.2422. The cassette/cart 0x20 biases go through the same DAC as the value 32,
; giving 0.0000 after PB1; mux 3 (both SELs) is 0.
;
;  w  action                                                          MAME predicts
;  1  mux0 ON, DAC 63                                                  0.2422
;  2  mux0 OFF, no write (hold)                                        0.2422
;  3  mux0 OFF, write DAC 0 inside the off window (hold)               0.2422
;  4  mux0 OFF, write DAC 16 inside the off window (hold)              0.2422
;  5  mux0 ON: the value written while off applies now                -0.1250  (DAC 16, PB1 low)
;  6  mux0 OFF, no write (hold)                                       -0.1250
;  7  mux0 OFF, PB1 high (the 1-bit sound is always connected)         0.1250  (DAC 16 + 1 bit)
;  8  mux0 OFF, PB1 low                                               -0.1250
;  9  mux0 ON, DAC 63 (control: the level IS recomputed while on)      0.2422
; 10  mux0 OFF, no write (hold)                                        0.2422
; 11  mux0 OFF, write DAC 0 (hold)                                     0.2422
; 12  mux0 ON, DAC 63                                                  0.2422
; 13  mux3 ON, write DAC 16 (recompute: mux3's DAC value is 0)    -0.2500  (a hold would keep 0.2422)
; 14  mux0 ON, DAC 63                                                  0.2422
; 15  SNDEN OFF, then mux3 (hold after sound drops, kept across it)    0.2422  (a recompute would give -0.2500)
; 16  mux0 OFF, write DAC 16 (hold, across the mux change)             0.2422
; 17  mux0 ON, DAC 63                                                  0.2422
; 18  mux2 ON, write DAC 16 (recompute: the cartridge bias)            0.0000  (a hold would keep 0.2422)
; 19  mux0 ON, DAC 63                                                  0.2422
; 20  mux1 ON (recompute: the cassette bias)                           0.0000  (a hold would keep 0.2422)
;
; PHASE counts the windows in order; the comparison finds each window by its phase.
SEG     EQU     4
PHASE   EQU     $0F00
        ORG     $A000
START   ORCC    #$50
        LDS     #$0E00
        CLR     PHASE
; PIA0 CA2/CB2 as outputs, set/reset mode, low (SEL1/SEL2 select mux 0, the DAC); PIA0 CRB keeps its data register
; selected; PIA0's CA2/CB2 are $34 (low) here, so SEL1 = SEL2 = 0 until a window drives them high.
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
; w1: mux0 ON, DAC 63
        INC     PHASE
        LDA     #$3C
        STA     $FF23
        LDA     #$FC
        STA     $FF20
        LBSR    WAIT
; w2: mux0 OFF, no write: does the level hold?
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
        LBSR    WAIT
; w9: ON, DAC 63 (control: the level is recomputed while enabled)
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
; w12: mux0 ON, DAC 63 (a nonzero level to carry into the mux tests)
        INC     PHASE
        LDA     #$3C
        STA     $FF23
        LDA     #$FC
        STA     $FF20
        LBSR    WAIT
; w13: mux3 ON (both SELs high), write DAC 16: the guard is SNDEN alone, so mux3 recomputes to 0 (a hold would keep 0.2422)
        INC     PHASE
        LDA     #$3C
        STA     $FF01
        STA     $FF03
        LDA     #$40
        STA     $FF20
        LBSR    WAIT
; w14: back to mux0 ON, DAC 63 (nonzero again)
        INC     PHASE
        LDA     #$34
        STA     $FF01
        STA     $FF03
        LDA     #$FC
        STA     $FF20
        LBSR    WAIT
; w15: SNDEN OFF first (hold 0.2422), then mux3: a hold after sound drops, kept across the mux change (a recompute
;      would give mux3's 0)
        INC     PHASE
        LDA     #$34
        STA     $FF23
        LDA     #$3C
        STA     $FF01
        STA     $FF03
        LBSR    WAIT
; w16: mux0 OFF, write DAC 16: still a hold (across the mux change and the write), keeps 0.2422
        INC     PHASE
        LDA     #$34
        STA     $FF01
        STA     $FF03
        LDA     #$40
        STA     $FF20
        LBSR    WAIT
; w17: mux0 ON, DAC 63 (nonzero)
        INC     PHASE
        LDA     #$3C
        STA     $FF23
        LDA     #$FC
        STA     $FF20
        LBSR    WAIT
; w18: mux2 ON (SEL2 high, SEL1 low), write DAC 16: recompute to the cartridge bias 0.0000 (a hold keeps 0.2422)
        INC     PHASE
        LDA     #$3C
        STA     $FF03
        LDA     #$40
        STA     $FF20
        LBSR    WAIT
; w19: mux0 ON, DAC 63 (nonzero)
        INC     PHASE
        LDA     #$34
        STA     $FF03
        LDA     #$FC
        STA     $FF20
        LBSR    WAIT
; w20: mux1 ON (SEL1 high, SEL2 low): recompute to the cassette bias 0.0000 (a hold keeps 0.2422)
        INC     PHASE
        LDA     #$3C
        STA     $FF01
        LBSR    WAIT
HALT    BRA     HALT
WAIT    LDY     #SEG*12000
W1      LEAY    -1,Y
        BNE     W1
        RTS
        ORG     $BFF2
        FDB     START,START,START,START,START,START,START
