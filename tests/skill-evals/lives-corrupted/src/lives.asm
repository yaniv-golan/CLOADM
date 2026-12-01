; lives.asm - a game loop with a bug, for the lives-corrupted skill eval. Written for this project; Dragon 64, no ROMs.
; It shows a title for 25 video fields, then starts the game: it clears its variables, sets the lives to 3 and copies
; the default settings over them (the lives again). Every 16 fields it saves the level, writing the lives back as they
; are. Each field it bumps one of five score counters, picked by the tick count divided by 4; the mask that picks the
; counter is 7 where it should keep the index under 5, so from tick 20 the index reaches 5 to 7 and bumps the bytes
; after the counters, the lives among them. So the first writes to the lives are all start-up and level saves that
; leave them right; the wrong one comes after them.
SCORES  EQU     $3100           ; five counters, $3100-$3104
LIVES   EQU     $3105           ; 3 from the start; nothing but the start-up and the level save should write it
TICK    EQU     $3108
SAVED   EQU     $3110           ; the level save
        ORG     $3000
START   ORCC    #$50
        LDS     #$3F00
        LDA     #$34
        STA     $FF03           ; PIA0 CB1: the field sync flag, no interrupt
        LDB     #25             ; the title
TITLE   LDA     $FF02
TW      LDA     $FF03
        BPL     TW
        DECB
        BNE     TITLE
        LDX     #SCORES         ; start the game: clear the counters, the lives and the tick
        LDB     #10
CLR     CLR     ,X+
        DECB
        BNE     CLR
        LDA     #3
        STA     LIVES
        LDX     #DEFAULT        ; and the default settings over them
        LDY     #SCORES
COPY    LDA     ,X+
        STA     ,Y+
        CMPX    #DEFAULT+6
        BNE     COPY
LOOP    LDA     $FF02           ; clear the flag
WFS     LDA     $FF03
        BPL     WFS
        INC     TICK
        LDA     TICK
        BITA    #15
        BNE     SCORE
        LDA     LIVES           ; every 16 fields, save the level
        STA     SAVED
        STA     LIVES
SCORE   LDB     TICK
        LSRB
        LSRB
        ANDB    #7              ; the bug: five counters need an index under 5
        LDX     #SCORES
BUMP    INC     B,X
        BRA     LOOP
DEFAULT FCB     0,0,0,0,0,3
        END     START
