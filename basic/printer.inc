* ---------------- the printer: LLIST, PRINT #-2 ----------------
* LLIST and PRINT #-2 set DEVNUM to $FE. Ordinary output goes through the
* same device router as POKE 111,254. READY and ERROR reset DEVNUM. EDIT
* still uses ZCHROUT to divert a listed line into its editing buffer.

PRDTAPE LDA     #$FE            ; (open for output)
        JSR     FILCHK          ; (A stays)
        INCA
        RTS

PRD3    LEAS    2,S             ; PRINT #-2 alone: a carriage return, and PRINT's statement is done
        LDA     #13
        BRA     PRTOUT
DRLET   EQU     *-1             ; PRD3 branches with the first direction, U ($55)
        FCC     "ERFDGLH"      ; the directions, an eighth of a turn apart clockwise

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

* The PLAY duration and volume routines sit between the printer entries so DRLET and
* GPACT can use the branch operands below and above them. The builder checks both bytes.
* PLDUR borrows USKIND and USEXP during the call. MSDEP and MSPTR stay live.
PLDUR   STA     <PLCOUNT
        LDA     <PLTMP
        MUL
        STD     <PLDIVIS
        LDD     #PLAYW-1
        LDX     #0
PLDIV   LEAX    1,X
        SUBD    <PLDIVIS
        BCC     PLDIV
        TFR     X,D
        LDA     <PLCOUNT
        CMPA    #2
        BEQ     PLDTWO
        TFR     B,A
PLD3    DEC     >PLCOUNT        ; seven cycles as for the former stack counter
        BMI     PLD4
        LSRA
        STA     <PLDIVIS
        ADDB    <PLDIVIS
        BCC     PLD3
PLDCAP  LDB     #255
PLD4    CLRA
PLD5    TFR     D,X
        RTS

* PLEVS: the volume's levels, A high (126 + v) and B low (126 - v), bits 0-1 clear [OWN; BB the levels]
PLEVS   LDD     #(VMID+2)*256+VMID+2 ; the default is between two V settings
        ADDA    <PLVOL
        SUBB    <PLVOL
        ANDA    #$FC
        ANDB    #$FC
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
