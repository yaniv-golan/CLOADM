; stack.asm - a program with a stack leak, for the stack-leak skill eval. Written for this project; Dragon 64, no ROMs.
; Every video field it saves X around showing the time, and puts it back, except on one field in sixteen, when a branch
; skips the PULS. The stack, which starts just above the code, creeps down two bytes at a time, until about 20 seconds
; in it reaches the code and overwrites it, and the program crashes.
TICK    EQU     $3800           ; fields, 16 bits
SCREEN  EQU     $0400
        ORG     $3E00
START   ORCC    #$50
        LDS     #$3F00
        LDA     #$34
        STA     $FF03           ; PIA0 CB1: the field sync flag, no interrupt
        LDX     #SCREEN
        LDA     #$60
CLS     STA     ,X+
        CMPX    #SCREEN+512
        BNE     CLS
        CLR     TICK
        CLR     TICK+1
        LDX     #$5449          ; TI
        STX     SCREEN
        LDX     #$4D45          ; ME
        STX     SCREEN+2
LOOP    LDA     $FF02           ; clear the flag
WFS     LDA     $FF03
        BPL     WFS
        LDX     TICK
        LEAX    1,X
        STX     TICK
        PSHS    X               ; keep the count while the time is shown
        JSR     SHOWT
        LDA     TICK+1
        BITA    #15
        BEQ     LOOP            ; the bug: this path leaves X on the stack
        PULS    X
        BRA     LOOP
; the high byte of the count (about 5 s a step) in decimal at SCREEN+5
SHOWT   LDA     TICK
        LDX     #SCREEN+5
        LDB     #$70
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
        RTS
        END     START
