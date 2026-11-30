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
        LDX     #USRTAB         ; the pointer and cold slots survive a warm reset
        STX     <USRPTR
        LDD     #FCERR
USRSEED STD     ,X++
        CMPX    #USREND
        BNE     USRSEED
        LDD     #EXRTS          ; EXEC's default: an RTS of ours, so a bare EXEC returns [OWN; the original's is its own, BB 532]
        STD     <EXECAD
        LDD     #STRTOP
        STD     <MEMTOP
        LDD     #STRTOP-STRDEF
        STD     <STRBOT
        LDD     #1118           ; the cursor's delay, $045E [BB bb10 scr-prompt-idle: PEEK(151);PEEK(152) 4 94]
        STD     <KEYDLY
        INC     <BLINK          ; the countdown at 1: the first update at the prompt shows the cursor [OWN]
        LDD     #$804F          ; RNDX: 128 [BB bb9 rnd-state]; then RND's seed at a cold start, $4FC75259
        STD     RNDX            ; [BB bb8 rnd-seq]
        LDA     #$C7
        STA     SEED+1
        LDD     #$5259
        STD     SEED+2
        LDX     #PROGST
        STX     <TXTTAB
        CLR     -1,X
        JSR     NEWPRG          ; an empty program, cleared variables, the stack reset
        JSR     GINIT           ; the graphics mode, colours and last point
        LDA     #$55
        STA     <WARMFL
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

* PIA 0: port A in (keyboard rows), port B out (keyboard columns); CB1 (field sync) interrupts
PIATAB  FCB     $01,$00         ; control register A: the DDR
        FCB     $00,$00         ; port A all inputs
        FCB     $01,$34         ; CA2 output low, data register, CA1 interrupt off
        FCB     $03,$00
        FCB     $02,$FF         ; port B all outputs
        FCB     $03,$35         ; CB2 output low, data register, CB1 interrupt on (falling edge)
        FCB     $02,$FF         ; no column driven
* PIA 1: port A bits 1-7 out (DAC), port B bits 1-7 out; PB2 high keeps the 32K-mode ROM selected, so it is
* written to the data register before port B becomes an output
        FCB     $21,$00
        FCB     $20,$FE
        FCB     $21,$34         ; CA2 (motor) low, data register
        FCB     $23,$04         ; data register
        FCB     $22,$04         ; PB2 = 1, VDG text mode
        FCB     $23,$00         ; the DDR
        FCB     $22,$FE
        FCB     $23,$34         ; CB2 (sound) low, data register, CB1 interrupt off
PIATBE  RMB     0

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
        MUL                     ; original's 104, which lengthens the period it falls in by as much (octave 1's C to
        MUL                     ; G, whose median periods hold it) [BB bb2 snd-play-pitch]
        ABX
IRQ1    RTI
* FIRQ: the cartridge line; acknowledge PIA 1 CB1
FIRQSV  PSHS    A
        LDA     PIA1B
        PULS    A
        RTI
NMISRV  RTI
