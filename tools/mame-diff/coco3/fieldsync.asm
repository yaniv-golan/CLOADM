* fieldsync.asm: our own firmware, in place of coco3.rom (run.js coco3 --fieldsync). PIA0 port B set as the
* CoCo 3 BASIC's ENDVDG leaves it (DDRB $FF, CRB $34: CB1 = the GIME's FS, falling edge, its IRQ off), then
* 160 waits for the FS flag (CRB bit 7): each clears the flag with a read of $FF02, then polls $FF03 until bit 7 is
* set. Every wait ends at the CPU's first sight of the flag, so the trace shows the cycle FS is seen in each of 160
* fields, the 8-cycle poll landing on every phase of the edge. It halts after about 2.4 million cycles, short of
* the first whole-hertz drift crossing by design: MAME 0.264's 6809 runs at 894886 Hz, slower than its GIME, so FS
* reaches its CPU one cycle earlier every 2,603,183 cycles, which our mameCompat CoCo 3 does not model (with 520
* waits MAME sees the flag one poll earlier from field 181 on; docs/verification.md). Ends in its HALT loop.
        ORG     $8000
RESET   ORCC    #$50
        LDS     #$1F00
        CLR     $FF03 ; data direction register B
        LDA     #$FF
        STA     $FF02 ; DDRB: all outputs
        LDA     #$34
        STA     $FF03 ; CRB $34: data register, CB1 falling edge, IRQ off, CB2 low
        LDX     #160
WAIT    LDA     $FF02 ; clear the FS flag
POLL    LDA     $FF03
        BPL     POLL
        LEAX    -1,X
        BNE     WAIT
HALT    BRA     HALT
        ORG     $FFF2
        FDB     RESET,RESET,RESET,RESET,RESET,RESET,RESET
