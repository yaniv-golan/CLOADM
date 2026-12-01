; score.asm - a game loop with a bug, for the score-goes-wrong skill eval. Written for this project; Dragon 64, no ROMs.
; It shows SCORE nnn on the text screen and adds a point every 16 video fields. It also runs eight "spark" timers,
; one per 8 fields, in a table of seven bytes: the eighth timer's slot is the byte after the table, the score, so for
; 8 fields out of every 64 the score shows the tick count instead.
SPARKS  EQU     $3A40           ; seven spark timers, $3A40-$3A46
SCORE   EQU     $3A47           ; the score (0-255), shown in decimal
TICK    EQU     $3A50
SCREEN  EQU     $0400
        ORG     $3000
START   ORCC    #$50
        LDS     #$3F00
        LDA     #$34
        STA     $FF03           ; PIA0 CB1: the field sync flag, no interrupt
        LDX     #SCREEN
        LDA     #$60            ; a space
CLS     STA     ,X+
        CMPX    #SCREEN+512
        BNE     CLS
        LDX     #SPARKS         ; the timers, the score and the tick
        LDB     #17
CLR     CLR     ,X+
        DECB
        BNE     CLR
        LDX     #TITLE
        LDY     #SCREEN
TL      LDA     ,X+
        BEQ     LOOP
        STA     ,Y+
        BRA     TL
LOOP    LDA     $FF02           ; clear the flag
WFS     LDA     $FF03
        BPL     WFS
        INC     TICK
        LDA     TICK
        BITA    #15
        BNE     SPARK
        INC     SCORE           ; a point every 16 fields
SPARK   LDB     TICK
        LSRB
        LSRB
        LSRB
        ANDB    #7              ; the bug: seven timers need an index under 7
        LDX     #SPARKS
        STA     B,X             ; the timer gets the tick
SHOW    LDA     SCORE
        LDX     #SCREEN+6
        LDB     #$70            ; '0' on the VDG
H       CMPA    #100
        BLO     HD
        SUBA    #100
        INCB
        BRA     H
HD      STB     ,X+
        LDB     #$70
T       CMPA    #10
        BLO     TD
        SUBA    #10
        INCB
        BRA     T
TD      STB     ,X+
        ADDA    #$70
        STA     ,X
        BRA     LOOP
TITLE   FCB     $53,$43,$4F,$52,$45,0   ; SCORE
        END     START
