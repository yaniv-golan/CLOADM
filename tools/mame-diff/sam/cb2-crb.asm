; cb2-crb.asm: the PIA's four control lines, each in a state whose SNDEN/mux effect is observable. Our own firmware,
; no ROM code, in place of the BASIC ROM.
;
; THE METHOD. A level only shows which state a line is in if the DAC value CHANGES while the line sits in it: with
; SNDEN (PIA1 CB2) high the level follows the DAC; with it low the level is HELD (coco.cpp update_sound's guard is
; `(status & SOUNDMUX_ENABLE) != 0` and SOUNDMUX_ENABLE is SNDEN alone). So every test is TWO windows:
;   prime : CRB $3C (MAME: output, set/reset, bit 3 -> high -> ON), DAC 63 -> the level settles at 0.2422
;   test  : the CRB value under test, then DAC 0 -> ON gives -0.2500, OFF keeps 0.2422
; One window alone cannot tell the two apart when the DAC has not moved, which is why the earlier draft of this file
; (a single window per CRB value) was vacuous. Both windows' levels are checked.
;
; MAME 0.264 6821pia.cpp (identical in MAME master), read line by line:
;   control_b_w :778-807  bit4 set (set/reset) -> latch = bit3; else (strobe) -> latch = 1; set_out_cb2(latch)
;                         on EVERY write, whatever bit 5 says
;   control_a_w :730-777  CA2 is an output only with CRA5; set/reset -> bit3; strobe -> 1 if it was 0 or was not an
;                         output; CRA5 written 0 while it WAS an output -> the handler is told 1 (line 766)
;   port_b_w    :690-705  in strobe mode (!CRB4) -> latch 0, then 1 if bit3
;   port_b_r    :425-460  a port B read that clears an active CB1 flag with strobe + CB1 restore -> latch 1
;   cb2_output() :1084-1089 returns the latch; coco.h:200 snden() reads it
;   device_reset :135-172  m_out_cb2 = 0 and the CA2 handler told 1; the CB2 handler is NOT called
;
; The mux: SEL1 = PIA0 CA2 ($FF01), SEL2 = PIA0 CB2 ($FF03), each $3C high / $34 low; mux = SEL2*2 + SEL1.
; SNDEN stays ON through the PIA0 windows so each of them RECOMPUTES: mux 1 and 2 the cassette/cartridge bias, 3 zero.
;
; PHASE counts the windows.
SEG     EQU     4
PHASE   EQU     $0F00
        ORG     $A000
START   ORCC    #$50
        LDS     #$0E00
        CLR     PHASE
; PIA0 CA2/CB2 outputs, set/reset, low (mux 0); PIA1 PA2-PA7 the DAC, PB1 an output, CRA/CRB data registers
; selected, CB2 output set/reset bit3 clear (sound off until a prime)
        LDA     #$34
        STA     $FF01
        STA     $FF03
        LDA     #$FC
        STA     $FF20
        LDA     #$02
        STA     $FF22
        LDA     #$34
        STA     $FF21
        STA     $FF23
        CLR     $FF20
        BRA     RUN             ; PRIME and WAIT below are subroutines: never fall into them
; ---------------- the prime: mux 0, SNDEN ON, DAC 63 (a known state for every test window) ----------------
PRIME   INC     PHASE
        LDA     #$34
        STA     $FF01           ; SEL1 low
        STA     $FF03           ; SEL2 low -> mux 0
        LDA     #$3C
        STA     $FF23           ; SNDEN high
        LDA     #$FC
        STA     $FF20           ; DAC 63
        LBSR    WAIT
        RTS
; w1..w2: the value 571 is about, CRB $00 (bits 5, 4, 3 all clear)
RUN     LBSR    PRIME
        INC     PHASE
        CLR     $FF23           ; CRB $00: MAME strobe -> latch 1 -> ON
        CLR     $FF20           ; DAC 0: ON takes it, OFF holds
        LBSR    WAIT
; w3..w4: CRB $04 (data register selected, still strobe mode)
        LBSR    PRIME
        INC     PHASE
        LDA     #$04
        STA     $FF23
        CLR     $FF20
        LBSR    WAIT
; w5..w6: CRB $10 (set/reset, bit3 clear): both models say OFF
        LBSR    PRIME
        INC     PHASE
        LDA     #$10
        STA     $FF23
        CLR     $FF20
        LBSR    WAIT
; w7..w8: CRB $18 (set/reset, bit3 set, bit5 clear): MAME ON
        LBSR    PRIME
        INC     PHASE
        LDA     #$18
        STA     $FF23
        CLR     $FF20
        LBSR    WAIT
; w9..w10: CRB $20 (bit5, strobe): MAME strobe -> ON
        LBSR    PRIME
        INC     PHASE
        LDA     #$20
        STA     $FF23
        CLR     $FF20
        LBSR    WAIT
; w11..w12: CRB $24 (bit5, bit2: the data register selected, still strobe) then a PORT B DATA write:
; MAME's port_b_w strobe branch -> latch 0 -> OFF
        LBSR    PRIME
        INC     PHASE
        LDA     #$24
        STA     $FF23           ; CRB $24: bit5, bit2 (the DATA register selected), still strobe mode
        CLR     $FF22           ; a port B DATA write (PB1 stays LOW: $7F would raise the 1-bit sound) ->
                                ; MAME's port_b_w strobe branch -> latch 0 -> OFF
        CLR     $FF20
        LBSR    WAIT
; w13..w14: CRB $38 (bit5, set/reset, bit3): both say ON
        LBSR    PRIME
        INC     PHASE
        LDA     #$38
        STA     $FF23
        CLR     $FF20
        LBSR    WAIT
; w15..w16: a PORT B READ under CRB $38: it must not move the latch
        LBSR    PRIME
        INC     PHASE
        LDA     $FF22
        CLR     $FF20
        LBSR    WAIT
; w17..w18: CRB $30 (bit5, set/reset, bit3 clear): both say OFF
        LBSR    PRIME
        INC     PHASE
        LDA     #$30
        STA     $FF23
        CLR     $FF20
        LBSR    WAIT
; ---------------- PIA0's two lines, SNDEN ON so each window recomputes ----------------
; every one starts from mux 0, ON, DAC 63, then moves a SEL and writes a DAC value that mux 0 would show
; w19..w20: P0 CRA $3C -> SEL1 high -> mux 1 (the cassette bias)
        LBSR    PRIME
        INC     PHASE
        LDA     #$3C
        STA     $FF01
        LDA     #$34
        STA     $FF03
        LDA     #$FC
        STA     $FF20
        LBSR    WAIT
; w21..w22: P0 CRB $3C -> SEL2 high -> mux 2 (the cartridge bias)
        LBSR    PRIME
        INC     PHASE
        LDA     #$34
        STA     $FF01
        LDA     #$3C
        STA     $FF03
        LDA     #$FC
        STA     $FF20
        LBSR    WAIT
; w23..w24: both SELs -> mux 3 (zero)
        LBSR    PRIME
        INC     PHASE
        LDA     #$3C
        STA     $FF01
        STA     $FF03
        LDA     #$FC
        STA     $FF20
        LBSR    WAIT
; w25..w26: P0 CRA $00 (CA2 an INPUT): MAME pulls it up and tells the handler 1 -> SEL1 high -> mux 1
        LBSR    PRIME
        INC     PHASE
        CLR     $FF01
        LDA     #$34
        STA     $FF03
        LDA     #$FC
        STA     $FF20
        LBSR    WAIT
; w27..w28: P0 CRB $00 (CB2 an INPUT): MAME's control_b_w strobe branch -> latch 1 -> SEL2 high -> mux 2
; (mux 0 is set first, so the SEL2 high is the only thing that can move the level)
        INC     PHASE
        LDA     #$34
        STA     $FF01
        STA     $FF03           ; mux 0
        LDA     #$3C
        STA     $FF23           ; SNDEN on, so this window recomputes
        LDA     #$FC
        STA     $FF20           ; DAC 63
        LBSR    WAIT
        INC     PHASE
        CLR     $FF03           ; CRB $00: the latch 1 -> SEL2 high -> mux 2 (the bias)
        LDA     #$FC
        STA     $FF20
        LBSR    WAIT
; w29..w30: back to mux 0, DAC 63
        LBSR    PRIME
        INC     PHASE
        LDA     #$34
        STA     $FF01
        STA     $FF03
        LDA     #$FC
        STA     $FF20
        LBSR    WAIT
; ---------------- the latch must HOLD when a line becomes an input (MAME's model) ----------------
; ---------------- the latch must HOLD when a line becomes an input (MAME keeps the latch) ----------------
; w31..w33: SEL1 driven high (P0 CRA $3C) and DAC 0 -> mux 1, the bias. Then P0 CRA $00 makes CA2 an INPUT while
; it was an output: MAME's control_a_w (the `else if (ca2_was_output)` branch) tells the handler 1 but does NOT
; clear m_out_ca2, and sel1() reads that latch. So SEL1 stays high -> still mux 1 -> the bias, 0.0000. A model that
; recomputed CA2 from the control byte would fall back to mux 0 and show DAC 63's 0.2422.
; No prime between: the DAC value is the observable, and it only moves the level in mux 0.
        INC     PHASE
        LDA     #$34
        STA     $FF03           ; SEL2 low
        LDA     #$3C
        STA     $FF23           ; SNDEN high
        LDA     #$3C
        STA     $FF01           ; SEL1 high -> mux 1
        CLR     $FF20           ; DAC 0
        LBSR    WAIT
        INC     PHASE
        CLR     $FF01           ; CRA $00: CA2 an input; the latch must keep 1 -> still mux 1
        LDA     #$FC
        STA     $FF20           ; DAC 63: mux 1 ignores it, mux 0 would show 0.2422
        LBSR    WAIT
; w34..w35: the same for SEL2 (P0 CRB $3C then $00), starting from mux 0 so SEL2 is the only thing that moves
        LBSR    PRIME           ; mux 0, SNDEN on, DAC 63
        INC     PHASE
        LDA     #$34
        STA     $FF01           ; SEL1 low
        LDA     #$3C
        STA     $FF03           ; SEL2 high -> mux 2
        CLR     $FF20           ; DAC 0 -> the cartridge bias
        LBSR    WAIT
        INC     PHASE
        CLR     $FF03           ; CRB $00: the strobe branch loads 1 -> SEL2 stays high -> mux 2
        LDA     #$FC
        STA     $FF20           ; DAC 63: mux 2 ignores it (mine would show 0.2422)
        LBSR    WAIT
; w36..w37: MAME's ca1_w :915-917 -- a CA1 edge with CA2 an output in strobe mode, the CRA3 restore bit clear
; and the latch at 0 sets the latch to 1. The latch must be at 0 FIRST: a CRA write with bit 5 set loads it to 1 in
; strobe mode (control_a_w :758-759), so a control write alone cannot make the 0 this needs. A PORT A READ in strobe
; mode drives CA2 to 0 (port_a_r :403-407) -- that is the only way to 0 here. PIA0 CA1 is HSYNC, so an edge arrives
; every line on its own. Sequence: prime (mux 0, DAC 63 -> 0.2422); write P0 CRA $24 (CA2 out, strobe, CRA3 clear,
; the write loads 1); LDA $FF00 reads port A, driving CA2 to 0 (SEL1 low -> mux 0 -> 0.2422); the next HSYNC edge
; restores SEL1 to 1 (mux 1 -> the bias 0.0000). WITHOUT the restore SEL1 stays 0 -> the window shows 0.2422.
        LBSR    PRIME           ; mux 0, SNDEN on, DAC 63
        INC     PHASE
        LDA     #$24
        STA     $FF01           ; CA2 output, strobe, CRA3 clear (the write loads the latch 1)
        LDA     #$34
        STA     $FF03           ; SEL2 low -> mux 0
        LDA     #$FC
        STA     $FF20           ; DAC 63
        LDA     $FF00           ; a port A READ in strobe mode drives CA2 to 0 -> SEL1 low -> mux 0
        LBSR    WAIT
        INC     PHASE
        LDA     #$FC
        STA     $FF20           ; DAC 63 again; a HSYNC edge has restored SEL1 -> mux 1 -> the bias, whatever the DAC
        LBSR    WAIT
HALT    BRA     HALT
WAIT    LDY     #SEG*12000
W1      LEAY    -1,Y
        BNE     W1
        RTS
        ORG     $BFF2
        FDB     START,START,START,START,START,START,START
