; box.asm - the skill eval "one-pixel-wrong" (tests/skill-evals/one-pixel-wrong). Written for this project.
; Dragon 64, built-in firmware (no ROMs). A PMODE 4 screen (256x192, black and green, at $0600) with the outline of a
; box from x 64 to 127 and y 48 to 111. Its right edge is drawn with one pixel missing: x 127, y 90 (the loop that
; draws the edge skips the row where its counter reaches 90). The agent is not given this file.
        ORG     $3000
START   ORCC    #$50
        LDX     #$0600
        LDD     #0
CLR     STD     ,X++
        CMPX    #$0600+6144
        BNE     CLR
        STA     $FFDA           ; SAM M = 10, F = 3 ($0600), V = 110
        STA     $FFDD
        STA     $FFC7
        STA     $FFC9
        STA     $FFCA
        STA     $FFCC
        STA     $FFCE
        STA     $FFD0
        STA     $FFD2
        STA     $FFC0
        STA     $FFC3
        STA     $FFC5
        LDA     $FF22           ; VDG: RG6 (PMODE 4), CSS 0
        ANDA    #$07
        ORA     #$F0
        STA     $FF22
; the top and bottom edges: bytes 8-15 of rows 48 and 111
        LDX     #$0600+48*32+8
        LDY     #$0600+111*32+8
        LDB     #8
        LDA     #$FF
TOPBOT  STA     ,X+
        STA     ,Y+
        DECB
        BNE     TOPBOT
; the left and right edges: bit 7 of byte 8 and bit 0 of byte 15, rows 49 to 110
        LDX     #$0600+49*32+8
        LDB     #49
SIDES   LDA     ,X
        ORA     #$80
        STA     ,X
        CMPB    #90
        BEQ     SKIP
        LDA     7,X
        ORA     #$01
        STA     7,X
SKIP    LEAX    32,X
        INCB
        CMPB    #111
        BNE     SIDES
HANG    BRA     HANG
        END     START
