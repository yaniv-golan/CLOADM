; crash.asm - a small program with a bug, for "Finding where a program goes wrong" in docs/automation.md.
; Dragon 32/64/200 and CoCo 1/2, on the built-in firmware (no ROMs). Written for this project.
;
; Each pass it calls one of four handlers through TABLE, indexed by PASS, and counts PASS up. Nothing stops PASS at 3,
; so the fifth pass calls through the two bytes after the table - PASS itself and the byte after it - and the program
; leaves its own code for whatever is at that address.
;
; Run:    node cli/cloadm.js --asm docs/examples/crash.asm --trace-ring 6 --stop-on 'pc-outside:0x3000-0x30FF' --frames 50
        ORG     $3000
START   ORCC    #$50            ; no interrupts: only the program runs
        LDS     #$3F00
        CLR     PASS
LOOP    LDB     PASS
        ASLB                    ; two bytes an entry
        LDX     #TABLE
        JSR     [B,X]           ; the bug: PASS is never checked against the table's length
        INC     PASS
        BRA     LOOP
H0      RTS
H1      RTS
H2      RTS
H3      RTS
TABLE   FDB     H0,H1,H2,H3
PASS    FCB     0
        FCB     $80
        END     START
