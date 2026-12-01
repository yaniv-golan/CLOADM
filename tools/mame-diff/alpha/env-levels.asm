; env-levels.asm: our own 8K boot ROM for the Dragon Alpha (run.js dgnalpha --env-levels), in place of
; alpha_bt_10.rom. It plays the AY-3-8912's 16 envelope levels, one at a time, so each level holds for a whole
; envelope period and shows as a flat plateau in MAME's -wavwrite recording. alpha/env-levels.js extracts the
; 16 plateau medians and compares them with tests/fixtures/ay8910/dgnalpha-envelope-levels.json.
;
; Channel A is on the envelope with the tone and noise gates off, so its output is the envelope's level and
; nothing else. Envelope period $2000 (hardware: a step every period x 2 at the 125 kHz AY stream = 131.07 ms):
;   - shape $0E (triangle): 16 steps up into 15, held two steps at the peak, then 16 steps back down;
;   - shape $0D (attack, hold): after its attack the envelope holds at 15, so writing it restarts the ramp and
;     the second pass steps full size down, giving the extractor well-spaced edges to time the grid by.
; The alternating pass is long enough that the recording covers the ramp, the peak and the descent; then the AY
; is silenced and the CPU HALTs (the lockstep harness and the extractor both require HALT).
; PIA setup as alpha/sound.asm: PIA1's DAC at 0 with CB2 high (sound on), PIA2's port A the AY's bus.
ENVPER  EQU     $2000           ; envelope period: a step every 131 ms
PHASE   EQU     $7000
        ORG     $A000
START   ORCC    #$50
        LDS     #$7F00
        CLR     PHASE
; PIA0: CA2 and CB2 outputs low (the sound mux on the DAC); PIA1: DAC outputs, CB2 high (sound on)
        CLR     $FF01
        LDA     #$34
        STA     $FF01
        CLR     $FF03
        STA     $FF03
        CLR     $FF21
        LDA     #$FC
        STA     $FF20           ; DDRA: PA2-PA7 the DAC
        LDA     #$34
        STA     $FF21
        CLR     $FF20           ; DAC 0
        LDA     #$3C
        STA     $FF23           ; CB2 high: sound enabled
; PIA2: port A bits 0-2 out, idle $04; port B outputs
        CLR     $FF25
        LDA     #$07
        STA     $FF24
        LDA     #$34
        STA     $FF25
        LDA     #$04
        STA     $FF24
        CLR     $FF27
        LDA     #$FF
        STA     $FF26
        LDA     #$04
        STA     $FF27
; AY: everything silent first (mixer all off, volumes 0)
        LDX     #SILENT
        JSR     AYTAB
; mixer: channel A tone OFF, A noise OFF (bits 0 and 3 set); B and C stay off
        LDB     #7
        LDA     #$3F
        BSR     AYWR
; envelope period $2000: fine $00, coarse $20
        LDB     #11
        LDA     #ENVPER & $FF
        BSR     AYWR
        LDB     #12
        LDA     #ENVPER / 256
        BSR     AYWR
; channel A volume: envelope mode (bit 4)
        LDB     #8
        LDA     #$10
        BSR     AYWR
; envelope shape: triangle, continue (one full up ramp, a two-step peak, the ramp down)
        LDB     #13
        LDA     #$0E
        BSR     AYWR
; let the triangle run ~4.4 s (16 steps up + 2 at the peak + 16 down, 34 x 131 ms): 8 passes of a 66000-count
; loop, 8 cycles a count (~0.53 s each)
        LDB     #8
DLY0    LDX     #60000
DLY1    LEAX    -1,X
        BNE     DLY1
        DECB
        BNE     DLY0
; envelope shape: attack-hold, one descending pass after the attack (another ~4.4 s)
        LDB     #13
        LDA     #$0D
        BSR     AYWR
        LDB     #8
DLY2B   LDX     #60000
DLY2    LEAX    -1,X
        BNE     DLY2
        DECB
        BNE     DLY2B
; silence, then stop
        LDX     #SILENT
        JSR     AYTAB
HALT    BRA     HALT

; AYTAB: (register, value) pairs at X until register $FF
AYTAB   LDB     ,X+
        CMPB    #$FF
        BEQ     AT1
        LDA     ,X+
        BSR     AYWR
        BRA     AYTAB
AT1     RTS
; AYWR: AY register B = A, through PIA2 (port A $07 latches the address, $05 writes, $04 idle)
AYWR    STB     $FF26
        LDB     #$07
        STB     $FF24
        LDB     #$04
        STB     $FF24
        STA     $FF26
        LDB     #$05
        STB     $FF24
        LDB     #$04
        STB     $FF24
        RTS

SILENT  FCB     7,$7F,8,0,9,0,10,0,$FF
