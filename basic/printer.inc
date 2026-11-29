* ---------------- the printer: LLIST, PRINT #-2 ----------------
* Output goes to the printer through the two-byte call: ZCHROUT points at PRTOUT while LLIST or PRINT #-2 runs, and
* back at CHROUT after (PRTOFF), so output to the screen and the tape takes the cycles it did. $6F (DEVNUM)
* is 254 meanwhile, as on the original [BB bb6 famous-pokes]. NEWLIN puts the output back, and DEVNUM to 0, before
* READY's and ERROR's text (PRTEND), so an error or BREAK leaves nothing more on the printer and the screen as it was
* [OWN]. PRINT's comma and TAB( and LIST's line end take the printer's own column there (PCOL, COLMN) [OWN]. This
* module is after $A000 so that the routine starting at $A000 stays there (section 3).

* PRTOFF: output back to the screen (ZCHROUT to CHROUT), after LLIST or PRINT #-2 sent it to the printer, and before
* any message (NEWLIN, at READY and ERROR). Uses X only.
PRTOFF  LDX     #CHROUT
        STX     <ZCHROUT+1
        RTS

* CHRSCN: $800C's routine: A written to the text screen whatever $6F (DEVNUM) says, as on the original [BB 561];
* CHROUT's screen path, keeping every register as it does.
CHRSCN  PSHS    D,X
        JMP     CHRS1

* PRTDEV: from PRINT #: the device, an expression as for any device (DEVAR0). -1 as before (A = $FF, the file
* checked, FILCHK); -2 [UM]: A = $FE with the output on the printer until PRINT's own end, which then returns through
* PRTOFF; PRINT #-2 alone prints a carriage return [BB bb11 stmt-printer2]; any other device ?DN ERROR.
PRTDEV  JSR     DEVAR0          ; D = the device + 1
        ADDD    #1
        BEQ     PRD2            ; (-2)
        CMPD    #1
        LBNE    DNERR           ; (not -1)
        LDA     #$FE            ; (open for output)
        JSR     FILCHK          ; (A stays)
        INCA
        RTS
PRD2    JSR     <ZCHRGOT
        BEQ     PRD3
        PULS    X               ; PRINT's own return goes through PRTOFF
        LDD     #PRTOFF
        PSHS    D
        PSHS    X
        BRA     PRTON           ; (A = $FE, which PRINT stores in DEVNUM again)
PRD3    LEAS    2,S             ; PRINT #-2 alone: a carriage return, and PRINT's statement is done
        LDA     #13
        BRA     PRTOUT
* PRTON: the output to the printer, and DEVNUM (A) $FE
PRTON   LDD     #PRTOUT
        STD     <ZCHROUT+1
        LDA     #$FE
        STA     <DEVNUM
        RTS
* LLIST [range]: LIST to the printer, each line as LIST shows it and a carriage return [UM; BB bb11 stmt-printer2]
* (LIST leaves out a line's carriage return only at the printer's column 0, COLMN).
LLIST   BSR     PRTON
        JMP     LIST            ; (it ends through READY, which ends the printer's output: PRTEND)
* PRTEND: the output back on the screen and DEVNUM 0 (LLIST's end; NEWLIN, so READY and ERROR too)
PRTEND  CLR     <DEVNUM
        JMP     PRTOFF
* PRTOUT: A to the printer, once it is not busy (PIA 1 PB0, the printer's BUSY input, high) [DOC: Dragon Data Ltd,
* "Dragon 32 Information for Machine Code Users!", the $FF22 entry]: the byte on PIA 0 port B, then the strobe, PIA 1
* PA1, low and high (a byte is taken at each rise), the DAC's bits as they are [HW]. Keeps every register. Entry
* $800F. (bb10 stmt-printer and bb6 famous-pokes, where the original waited with no printer, were recorded on an
* emulator that read PB0 as busy; the wait is not taken from them: see docs/clean-room-basic.md, row 71.)
PRTOUT  PSHS    B,X
        LDX     #PIA1A
PRO1    LDB     2,X             ; (PIA1B)
        LSRB
        BCS     PRO1
        STA     PIA0B
        LDB     ,X
        ANDB    #$FD
        STB     ,X
        ORB     #2
        STB     ,X
        INC     PCOL            ; the printer's column: one more, or 0 after a carriage return
        CMPA    #13
        BNE     PRO2
        CLR     PCOL
PRO2    LDB     #24             ; a wait of 122 cycles a byte, so that the printer's bytes are no faster than the
PRO3    DECB                    ; original's [BB bb14 time-printer: 300 bytes through PRINT #-2 take 6 fields
        BNE     PRO3            ; there, 4 here without it]
        PULS    B,X,PC

* PEEK(address) (misc.inc's; here so that a routine starts at $A000: docs/clean-room-basic.md section 3)
PEEK    JSR     GETADR
        TFR     D,X
        LDB     ,X
        JMP     GIVB

* U32DEC (using.inc's; here, after SOUND, so that CLSDEF can start at $BA77: section 3): FACM (32 bits) in decimal: X = the digits (no leading zeros, at least one; the last at FBUFFR+18),
* B = how many. Each digit is the remainder of FACM / 10, a byte of FACM at a time. Uses U and FPND (the count).
* U32DU: the same with the digits ending just below U (FOUT's nine, into FPDIG).
U32DEC  LDU     #FBUFFR+19      ; the digits, from the last backwards
U32DU   CLR     <FPND
UD1     LDX     #FACM-1
UD0     LEAX    1,X             ; the leading bytes that are 0 are skipped (the last is always divided)
        CMPX    #FACM+3
        BEQ     UD1A
        TST     ,X
        BEQ     UD0
UD1A    CLRA                    ; the remainder
UD2     LDB     #8
UD3     ASL     ,X
        ROLA
        CMPA    #10
        BLO     UD4
        SUBA    #10
        INC     ,X
UD4     DECB
        BNE     UD3
        LEAX    1,X
        CMPX    #FACM+4
        BNE     UD2
        ADDA    #'0'
        STA     ,-U
        INC     <FPND
        LDD     <FACM
        BNE     UD1
        LDD     <FACM+2
        BNE     UD1
        LDB     <FPND
        TFR     U,X
        RTS
