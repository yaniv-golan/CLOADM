* linesync.asm: our own firmware, in place of coco3.rom (run.js coco3 --fieldsync linesync.asm). The other events
* the GIME times for the CPU, each polled until the CPU first sees it, so the trace shows the cycle of every sighting:
*  1. HS on PIA0 CA1: CRA $34 (data register, CA1 falling edge, IRQ off, CA2 low), 1000 waits, each a read of
*     $FF00 to clear the flag and a poll of $FF01 bit 7.
*  2. The GIME timer on the 3.58 MHz clock ($FF91 bit 5), 1000 counts (the 1986 GIME reloads with the value plus
*     two: 1002 clocks, 250.5 cycles, so the expiry walks across the CPU's cycle grid): 600 expiries, each seen
*     by a poll of $FF92 bit 5 (the read that sees it also clears it; $FF92 enables the timer, the CPU's IRQ is
*     masked).
*  3. The GIME timer on HS ($FF91 bit 5 clear), 3 lines (5 lines an expiry: the value plus two): 300 expiries, polled as in 2.
*  0. First, from reset, one wait for an HS rise (CRA $36): HS starts low and PIA0 CA1 high, so neither the power-on
*     line's fall nor the next rise is an edge on CA1, and the first flag is the rise after that (a CA1 that started
*     low would see the first rise). Part 1 then begins with the line's fall (js/machines/coco3.js hsFallEvent).
* It halts after about 0.3 million cycles, short of the whole-hertz drift (fieldsync.asm). Ends in its HALT loop.
        ORG     $8000
RESET   ORCC    #$50
        LDS     #$1F00
* 1. HS, PIA0 CA1
        CLR     $FF01 ; data direction register A
        CLR     $FF00 ; DDRA: all inputs
        LDA     #$36
        STA     $FF01 ; CA1 rising edge
        LDA     $FF00
HSRISE  LDA     $FF01
        BPL     HSRISE
        LDA     #$34
        STA     $FF01 ; CA1 falling edge
        LDX     #1000
HSWAIT  LDA     $FF00 ; clear the HS flag
HSPOLL  LDA     $FF01
        BPL     HSPOLL
        LEAX    -1,X
        BNE     HSWAIT
* 2. the GIME timer, 3.58 MHz clock
        LDA     #$20
        STA     $FF92 ; IRQ status: the timer
        STA     $FF91 ; the timer counts 3.58 MHz clocks
        LDA     $FF92 ; nothing pending
        LDD     #1000
        STB     $FF95
        STA     $FF94 ; starts the timer
        LDX     #600
TFPOLL  LDA     $FF92 ; sees and clears the expiry
        ANDA    #$20
        BEQ     TFPOLL
        LEAX    -1,X
        BNE     TFPOLL
* 3. the GIME timer, counting lines
        CLR     $FF91 ; the timer counts HS
        LDD     #3
        STB     $FF95
        STA     $FF94 ; starts the timer
        LDA     $FF92
        LDX     #300
TLPOLL  LDA     $FF92
        ANDA    #$20
        BEQ     TLPOLL
        LEAX    -1,X
        BNE     TLPOLL
        CLR     $FF92
        CLR     $FF94 ; timer off
HALT    BRA     HALT
        ORG     $FFF2
        FDB     RESET,RESET,RESET,RESET,RESET,RESET,RESET
