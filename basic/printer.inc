* ---------------- the printer: LLIST, PRINT #-2 ----------------
* LLIST and PRINT #-2 set DEVNUM to $FE. Ordinary output goes through the
* same device router as POKE 111,254. READY and ERROR reset DEVNUM. EDIT
* still uses ZCHROUT to divert a listed line into its editing buffer.

* PRTDEV: from PRINT #: the device, an expression as for any device (DEVAR0). -1 as before (A = $FF, the file
* checked, FILCHK); -2 [UM]: A = $FE with the output on the printer until PRINT clears DEVNUM; PRINT #-2 alone prints a carriage return [BB bb11 stmt-printer2]; any other device ?DN ERROR.
PRTDEV  JSR     DEVAR0          ; D = the device + 1
        BEQ     PRDTAPE
        ADDD    #1
        LBNE    DNERR           ; invalid device
PRD2    JSR     <ZCHRGOT
        BEQ     PRD3
        LDA     #$FE            ; PRINT selects this device and clears it at statement end
        RTS
PRD3    LEAS    2,S             ; PRINT #-2 alone: a carriage return, and PRINT's statement is done
        LDA     #13
        BRA     PRTOUT
PRDTAPE LDA     #$FE            ; (open for output)
        JSR     FILCHK          ; (A stays)
        INCA
        RTS
* LLIST [range]: the normal output router reads DEVNUM for every character.
LLIST   LDA     #$FE
        STA     <DEVNUM
        JMP     LIST            ; (it ends through READY, which ends the printer's output: PRTEND)
* PRTEND: the output back on the screen and DEVNUM 0 (LLIST's end; NEWLIN, so READY and ERROR too)
PRTEND  CLR     <DEVNUM
* PRTOFF: output back to the screen (ZCHROUT to CHROUT), after LLIST or PRINT #-2 sent it to the printer, and before
* any message (NEWLIN, at READY and ERROR). Uses X only.
PRTOFF  LDX     #CHROUT
        STX     <ZCHROUT+1
        RTS
* PRTOUT: A to the printer, once it is not busy (PIA 1 PB0, the printer's BUSY input, high) [DOC: Dragon Data Ltd,
* "Dragon 32 Information for Machine Code Users!", the $FF22 entry]: the byte on PIA 0 port B, then the strobe, PIA 1
* PA1, high then low [OWNER-SPEC step 3b], the DAC's bits as they are [HW]. Keeps every register. Entry
* $800F. (bb10 stmt-printer and bb6 famous-pokes, where the original waited with no printer, were recorded on an
* emulator that read PB0 as busy; the wait is not taken from them: see docs/clean-room-basic.md, row 71.)
PRTOUT  PSHS    D,X
        LDX     #PIA1A
        JSR     $016A
PRO1    LDB     2,X             ; (PIA1B)
        LSRB
        BCS     PRO1
        STA     PIA0B
        LDB     ,X
        ORB     #2
        STB     ,X
        ANDB    #$FD
        STB     ,X
        INC     <PCOL            ; the printer's column: one more, or 0 after a carriage return
        CMPA    #13
        BNE     PRO2
        CLR     <PCOL
PRO2    LDB     #14             ; a wait of 122 cycles a byte, so that the printer's bytes are no faster than the
PRO3    DECB                    ; original's [BB bb14 time-printer: 300 bytes through PRINT #-2 take 6 fields
        BNE     PRO3            ; there, 4 here without it]
        PULS    D,X,PC

* MSNAME: MSVAR's PTRGET, for a name in a DRAW or PLAY string that starts with a letter; anything else there (X=Q$;)
* is ?FC ERROR, as every other fault in the string, not PTRGET's ?SN [BB bb16 draw-equals-substrings]. (Here, after the
* pinned entries, so that nothing before them moves.)
MSNAME  LDA     ,X
        CMPA    #'A'
        LBHS    PTRGET
        JMP     <ZFCERR

* USEOL: PRINT USING's new line at its end, unless the item list ended with ; or , (USANY cleared there: using.inc's
* US6). Here, after the pinned entries, so that nothing before them moves.
USEOL   TST     <USANY
        LBNE    CRLF
        RTS
