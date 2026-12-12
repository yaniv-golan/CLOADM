* ---------------- cold and warm start ----------------
* RESET: set up the PIAs and the SAM [HW]; a warm start (the reset button, with WARMFL intact) keeps the
* program, a cold start clears everything.

RESET   ORCC    #$50            ; no interrupts while setting up
        CLRA
        TFR     A,DP
        LDS     #LINBUF         ; a temporary stack until the memory pointers are set
* The PIAs, from PIATAB: each register (its address's low byte) and the value written to it, in order
        LDX     #PIATAB
        LDU     #PIA0A
PIAI    LDD     ,X++
        STB     A,U
        CMPX    #PIATBE
        BLO     PIAI
* SAM: the text screen at $0400, 64K RAM
        STA     SAMF1S
        STA     SAMM1S
        LDA     <WARMFL
        CMPA    #$55
        BNE     COLD

* the reset button with BASIC already running: keep the program and the variables
WARM    LDS     <STRBOT
        CLRB                    ; no characters have been read after reset
        JSR     $0182
        JSR     $019A           ; the next statement after reset
        JSR     $018B           ; reset enters the expression service before returning to direct mode
        CLR     <TRCFLG
        JSR     CLS
RDYJ    JMP     TXREADY

COLD    LBSR    CLRTOP          ; 9 cycles: preserve cold field phase while seeding USR
COLD1   STD     ,X++
        CMPX    #SCREEN
        BNE     COLD1
        LDX     #ZINIT          ; the two-byte calls and the RAM vectors
        LDU     #ZTRAMP
COLD2   LDA     #$7E            ; a JMP to each address of the list
        STA     ,U+
        LDD     ,X++
        STD     ,U++
        CMPX    #ZINITE
        BNE     COLD2
        LDU     #HOOKS
        LDD     #$394B          ; RTS, 75 slots/bytes to fill
HKFILL  STA     ,U+
        DECB
        BNE     HKFILL
        LDU     #ZCHRGET
CGCOPY  LDD     ,X++
        STD     ,U++
        CMPX    #CGIMEND
        BNE     CGCOPY
* X is just past the copied character fetcher. Each record is an offset and a word.
* Signed B indexing from $99 reaches every destination from TXTTAB ($19) to SEED+2 ($118).
        LDY     #COLDMID
COLDSET LDB     ,X+
        BEQ     COLDUSR
        LDU     ,X++
        STU     B,Y
        BRA     COLDSET
COLDUSR LDX     <USRPTR         ; the pointer and cold slots survive a warm reset
        LDD     <ZFCERR+1       ; cold init has just installed the error target
USRSEED STD     ,X++
        CMPX    #USREND
        BNE     USRSEED
        INC     <BLINK          ; first prompt update shows the cursor
        LDX     <TXTTAB
        CLR     -1,X
        LBSR    NEWPRG          ; an empty program, cleared variables, the stack reset
        LDB     #$55            ; only a fully seeded workspace can take a warm reset
        STB     <WARMFL
        CLRB                    ; preserve the cold caller register saved by screen output
        COM     CASEFL          ; upper case: 255 [BB bb6 famous-pokes]
        JSR     CLS
        LDX     #BANNER
        JSR     PRTSTR
        JMP     READY

* the two-byte calls' targets (d64basic.asm, ZTRAMP, in its order), then the RAM vectors' handlers: an address
* each, and COLD2 writes the JMP in front of it
ZINIT   FDB     COMMA,LPAREN,ERROR
        FDB     CHROUT,FNARGN,FPRUN,CRLF,LINGET,CHKCOM,CASOFF,EVNUM
        FDB     GETBYT,SNERR,RPAREN,FCERR,CHKNUM,MOVMF
        FDB     NMISRV,NMISRV,NMISRV,NMISRV,IRQSRV,FIRQSV       ; SWI3, SWI2, SWI, NMI, IRQ, FIRQ
ZINITE  RMB     0

* Cold-start image for the RAM character-fetch interface [OWNER-SPEC]. The
* relative branch keeps its displacement when copied; the JMP target relocates
* with our interpreter. TXTPTR is replaced as soon as a line is read.
CGIMAGE INC     <TXTPTR+1
        BNE     CGLOAD
        INC     <TXTPTR
CGLOAD  LDA     >0
        JMP     CGREST
CGIMEND RMB     0
* COLD1 already cleared BGCOL, DRSCL+1, GBEG+1 and WARMFL+1. The first
* three also receive zero from these word stores. Keep the clear first.
* The byte store to WARMFL after NEWPRG leaves WARMFL+1 alone.
COLDMID EQU     $99
        FCB     (USRPTR-COLDMID)&$FF
        FDB     USRTAB
        FCB     (EXECAD-COLDMID)&$FF
        FDB     EXRTS
        FCB     (MEMTOP-COLDMID)&$FF
        FDB     STRTOP
        FCB     (STRBOT-COLDMID)&$FF
        FDB     STRTOP-STRDEF
        FCB     (KEYDLY-COLDMID)&$FF
        FDB     1118
        FCB     (TXTTAB-COLDMID)&$FF
        FDB     PROGST
        FCB     (RNDX-COLDMID)&$FF
        FDB     $804F
        FCB     (SEED+1-COLDMID)&$FF
        FDB     $C752
        FCB     (SEED+2-COLDMID)&$FF
        FDB     $5259
        FCB     (FGCOL-COLDMID)&$FF
        FDB     $0100
        FCB     (LASTX-COLDMID)&$FF
        FDB     128
        FCB     (LASTY-COLDMID)&$FF
        FDB     96
        FCB     (DRSCL-COLDMID)&$FF
        FDB     $0400
        FCB     (GMENT-COLDMID)&$FF
        FDB     GMTAB
        FCB     (GBEG-COLDMID)&$FF
        FDB     $0600
        FCB     0

* Preserve the parsed line number through each RUN hook. The numbered
* form of RUN looks up the updated D after closing the cassette.
RUNHKS  LDD     <BINVAL
        JSR     $0173
        JSR     $0176
        JSR     $0194
        STD     <BINVAL
        JMP     CLO1

BANNER  FCC     "CLOADM BASIC"  ; (a placeholder: the wording comes later)
        FCB     13
        FCN     ""

* ---------------- interrupts ----------------
* IRQ: the field sync (50 Hz): count TIMER and acknowledge PIA 0 CB1 by reading port B; 104 cycles in all
IRQSRV  LDA     PIA0CB
        BPL     IRQ1            ; not the field sync
        LDA     PIA0B           ; acknowledge
        LDX     TIMER
        LEAX    1,X
        STX     TIMER
        MUL                     ; 36 cycles more (11 + 11 + 11 + 3): the whole interrupt, entry to RTI, takes the
IRQDLY  MUL                     ; original's 104, which lengthens the period it falls in by as much (octave 1's C to
        MUL                     ; G, whose median periods hold it) [BB bb2 snd-play-pitch]
        ABX
IRQ1    RTI
        RMB     1               ; available between the two interrupt handlers
* FIRQ: the cartridge line; acknowledge PIA 1 CB1
FIRQSV  PSHS    A
        LDA     PIA1B
        PULS    A
NMISRV  RTI                     ; FIRQ returns here too, with the short frame
