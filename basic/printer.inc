* ---------------- the printer: LLIST, PRINT #-2 ----------------
* LLIST and PRINT #-2 set DEVNUM to $FE. Ordinary output goes through the
* same device router as POKE 111,254. READY and ERROR reset DEVNUM. EDIT
* still uses ZCHROUT to divert a listed line into its editing buffer.

PRD3    LEAS    2,S             ; PRINT #-2 alone: a carriage return, and PRINT's statement is done
        LDA     #13
        BRA     PRTOUT
DRLET   EQU     *-1             ; PRD3 branches with the first direction, U ($55)
        FCC     "ERFDGLH"      ; the directions, an eighth of a turn apart clockwise

* NEGD: signed negation in D.
NEGD    COMA
        COMB
        ADDD    #1
        RTS

* PLEVS: the volume's levels, A high (126 + v) and B low (126 - v), bits 0-1 clear [OWN; BB the levels]
PLEVS   LDD     #(VMID+2)*256+VMID+2 ; the default is between two V settings
        ADDA    <PLVOL
        SUBB    <PLVOL
        ANDA    #$FC
        ANDB    #$FC
        RTS

* Two dots add two halves of the undotted length [BB bb16]. Longer spellings
* use successive halves.
PLDTWO  PSHS    B
        ANDB    #$FE
        ADDB    ,S+
        BCC     PLDHOLD
        LDB     #255
PLDHOLD CLRA                    ; retain the two setup iterations in the timing
        BRA     PLD3
* PUT's actions: each a truth table, bit (2 x the array's bit + the screen's bit) the new bit
GPACT   EQU     *-1             ; PLDHOLD branches with the PSET token, $AC
        FCB     %1100,T_PRESET,%0011,T_AND,%1000,T_OR,%1110,T_NOT,%0101,0

* E10INC, E10DEC: FPE10 + 1, - 1. E10ADJ: FPE10 + B (signed). The new value is in D too.
E10INC  LDB     #1
        FCB     $8C             ; (CMPX #: skips the LDB)
E10DEC  LDB     #-1
E10ADJ  SEX
        ADDD    <FPE10
        STD     <FPE10
        RTS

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

PRDTAPE LDA     #$FE            ; (open for output)
        JSR     FILCHK          ; (A stays)
        INCA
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
PRO2    LDB     #11             ; include the output hook in the inter-byte wait
PRO3    DECB                    ; original's [BB bb14 time-printer: 300 bytes through PRINT #-2 take 6 fields
        BNE     PRO3            ; there, 4 here without it]
        PULS    D,X,PC
