; lives.asm - a game loop with a bug, for the lives-corrupted skill eval. Written for this project; Dragon 64, no ROMs.
; Once a video field it bumps one of five score counters, chosen by the tick count. The mask that picks the counter
; is 7 where it should keep the index under 5, so on ticks 5, 6 and 7 of every eight it bumps the bytes after the
; table, and LIVES, which nothing else writes, is one of them.
SCORES  EQU     $3100           ; five counters, $3100-$3104
LIVES   EQU     $3105           ; starts at 3; nothing should change it
TICK    EQU     $3108
        ORG     $3000
START   ORCC    #$50
        LDA     #$34
        STA     $FF03           ; PIA0 CB1: the field sync flag, no interrupt
        LDX     #SCORES
        LDB     #10
CLR     CLR     ,X+             ; the counters, LIVES and TICK
        DECB
        BNE     CLR
        LDA     #3
        STA     LIVES
LOOP    LDA     $FF02           ; clear the flag
WFS     LDA     $FF03
        BPL     WFS
        INC     TICK
        LDB     TICK
        ANDB    #7              ; the bug: five counters need an index under 5
        LDX     #SCORES
BUMP    INC     B,X
        BRA     LOOP
        END     START
