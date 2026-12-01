* CLOADM BASIC for the Dragon 64 in 32K mode (the socket "basic", d64_1.rom).
* A clean-room BASIC written from scratch for CLOADM: docs/clean-room-basic.md gives the rules, the design
* and the source of every behaviour fact. Built by tools/build-basic.js into a 16K image for $8000-$BFFF.
*
* Conventions: DP is 0 throughout and direct-page variables are addressed with "<". The text pointer TXTPTR
* points at the last character taken; CHRGET advances past spaces and returns the next one.

        SETDP   0

* ---------------- hardware [HW] ----------------
PIA0A   EQU     $FF00           ; keyboard rows (in), bit 7 the joystick comparator
PIA0CA  EQU     $FF01
PIA0B   EQU     $FF02           ; keyboard columns (out)
PIA0CB  EQU     $FF03           ; CB1: the VDG's field sync
PIA1A   EQU     $FF20           ; DAC (bits 2-7), cassette in (bit 0)
PIA1CA  EQU     $FF21           ; CA2: cassette motor
PIA1B   EQU     $FF22           ; VDG mode (bits 3-7), ROM select (bit 2), sound (bit 1)
PIA1CB  EQU     $FF23           ; CB2: sound enable
SAMF1S  EQU     $FFC9           ; SAM display offset bit F1 set: the text screen at $0400
SAMM1S  EQU     $FFDD           ; SAM memory size bit M1 set: 64K dynamic RAM

* ---------------- RAM layout (our own; docs/clean-room-basic.md section 3) ----------------
SCREEN  EQU     $0400           ; the 32 x 16 text screen
SCREND  EQU     $0600
PROGST  EQU     $1E01           ; the program starts here (the byte before it is 0)
RAMTOP  EQU     $8000           ; one past the top of the RAM BASIC uses in 32K mode (CLEAR's highest top [OWN])
STRTOP  EQU     $7FFE           ; the string space's top at a cold start [BB bb3 ram-pointers: $27 is 32766]
STRDEF  EQU     200             ; the default string space

LINBUF  EQU     $02DD           ; the typed line (250 characters and a 0) [BB ram-pointers2, 2026-11-26: an INPUT reply at 733]
LINMAX  EQU     250
CRNBUF  EQU     LINBUF-1        ; the crunched line, written over the typed one a byte behind it (CRUNCH reads ahead
                                ; of where it writes) [BB ram-pointers2, 2026-11-26: the typed line at 733, crunched at 732]
BLKBUF  EQU     $01DA           ; the cassette's block buffer, 255 bytes below the line (which a direct CLOADM or
                                ; SKIPF is still running from): every block read (a namefile, the blocks of a file
                                ; passed over, loaded as text or read as data) and the records gathered for writing
                                ; [BB bb8 cas-cloadm2: CLOADM leaves a namefile's exec address at 485;
                                ; cas-data-errors: OPEN "O" builds its namefile over the last record written]

* ---------------- system RAM, $0100-$01FF: laid out one after another, so nothing overlaps ----------------
* (TIMER falls at $0112 after the vectors; the regions SYSR0 and USREND end at or below the fixed addresses after
* them, RNDX and CASEFL.)
RNDX    EQU     $0115           ; 128 from a cold start on: RND neither reads nor writes it, and NEW, CLEAR and RUN
*                                 leave it [BB bb9 rnd-state]
SEED    EQU     $0116           ; RND's seed, high byte first, as on the original [BB bb8 rnd-seq]
CASEFL  EQU     $0149           ; lower case (SHIFT-0): 255 upper case, 0 lower case [BB bb6 famous-pokes]
        ORG     $0100
* RAM jump vectors: each a JMP to the handler, so a program can take over an interrupt
VSWI3   RMB     3
VSWI2   RMB     3
VSWI    RMB     3
VNMI    RMB     3
VIRQ    RMB     3
VFIRQ   RMB     3
TIMER   RMB     2               ; counts fields (50 Hz): $0112, as on the original [BB bb3 ram-pointers, bb6]
        RMB     1               ; reserved
SYSR0   RMB     0               ; (at or below RNDX)
        ORG     SEED+4
FORSTP  RMB     5               ; FOR: the step and the limit, packed, before they go on the stack
FORLIM  RMB     5               ; (FOR pushes them as one: FORSTP must come just before FORLIM)
* the cassette (cassette.inc): a namefile block's contents, in its order [FMT]
CNAME   RMB     8               ; the file name, padded with spaces
CFTYP   RMB     1               ; the file type: 0 BASIC, 2 machine code
CFASC   RMB     1               ; $FF: saved as text
CFGAP   RMB     1               ; $FF: the motor stops between blocks (the addresses: BLKBUF+11, CWHEAD)
NAMEND  RMB     0               ; below the cold USR table
        ORG     $0134           ; published cold table address [OWNER-SPEC]
USRTAB  RMB     20              ; DEF USR0-9 addresses
USREND  RMB     0               ; end of the ten cold slots (at or below CASEFL)
        ORG     NAMEND
INPPTR  RMB     2               ; INPUT reply and variable list for ?REDO
INPST   RMB     2
        ORG     CASEFL+1
ROLLTB  RMB     8               ; eight keyboard columns
PLDOT   RMB     1               ; the length's dots
        ORG     $015A
JOYV    RMB     4               ; published axis values
HOOKS   RMB     75              ; $015E-$01A8 inclusive
        ORG     $01B0
TMPDSC  RMB     8*5             ; the temporary string descriptors (strings.inc)
TMPEND  RMB     0
SYSEND  RMB     0
        ORG     LINBUF+LINMAX+3
SYSR3   RMB     0
FPT1    RMB     5               ; packed temporaries of the numeric functions (mathfn.inc; FPRUN finds FPTn as
FPT2    RMB     5               ; FPT1 + 5 (n - 1): they stay together)
FPT3    RMB     5
FPT4    RMB     5
FPT5    RMB     5
FPT6    RMB     5
POLYV   RMB     5               ; POLY's variable
SYSR3E  RMB     0
* FP functions finish before number-to-text conversion. FOUT calls only
* primitive arithmetic, which does not use the function temporaries.
FBUFFR  EQU     FPT1            ; up to 20 characters before formatting
FPDIG   EQU     FBUFFR+20       ; nine digits

* ---------------- direct page ----------------
* Fixed addresses that programs read and write, at the original's places [BB: bb3 ram-pointers, bb6 famous-pokes;
* OWNER-SPEC for the cursor's; docs/clean-room-basic.md, "The direct page"]. The other variables fill the regions
* between them in order; tools/build-basic.js fails if a region (its end marker DPRn) runs into the fixed address
* after it, so a variable added to a full region has to go to another one.
TXTTAB  EQU     $0019           ; the start of the program
VARTAB  EQU     $001B           ; the start of the simple variables (the end of the program + 1)
ARYTAB  EQU     $001D           ; the start of the arrays
ARYEND  EQU     $001F           ; the end of the arrays: free memory from here
STRBOT  EQU     $0021           ; the bottom of the string space (also the stack's top)
FRETOP  EQU     $0023           ; the lowest string in use (strings are allocated downward)
STRDST  EQU     $0025           ; one past the end of the last string copied into the string space, or past the start
*                                 of the last one made there and not yet copied to (CHR$) [BB bb8 ram-ptr25; ours sits a
*                                 byte lower than the original's strings, so this is our pointer + 1]
MEMTOP  EQU     $0027           ; one past the top of the string space
CURLIN  EQU     $0068           ; the line running; $FFFF in direct mode
DEVNUM  EQU     $006F           ; where output goes: 0 the screen, $FF the tape (CSAVE ,A); $FE during LLIST and
*                                 PRINT #-2 (printer.inc); a $FE POKEd, or any other value, the screen [OWN]
WARMFL  EQU     $0071           ; $55 after a cold start: the reset button keeps the program
CURPOS  EQU     $0088           ; the cursor's screen address (16 bits)
BLINK   EQU     $008F           ; the cursor's blink countdown
KEYDLY  EQU     $0097           ; the cursor's delay, in passes (16 bits): 1,118 at a cold start
ZCHRGET EQU     $009F           ; RAM entry: advance, then fetch [OWNER-SPEC]
ZCHRGOT EQU     ZCHRGET+6       ; RAM entry: fetch again
TXTPTR  EQU     ZCHRGOT+1       ; address operand of the extended load
CGHOOK  EQU     TXTPTR+2        ; a program may replace this JMP
CGEND   EQU     CGHOOK+3
TRCFLG  EQU     $00AF           ; TRON: 79 on, 0 off
        ORG     $0000
OLDLIN  RMB     2               ; CONT: the line and text pointer to go on from; OLDTXT 0 = cannot continue
OLDTXT  RMB     2
DATLIN  RMB     2               ; READ: the line of the DATA being read, and the pointer into it
DATPTR  RMB     2
KEYTMP  RMB     2               ; keyboard scan workspace
BINVAL  RMB     2               ; a line number or 16-bit value being read
TMPPTR  RMB     2               ; scratch pointers
TMPPT2  RMB     2
TMPCNT  RMB     2
INQUOT  RMB     1               ; crunch: inside quotes / DATA
JMPFLG  RMB     1               ; a statement jumped: TXTPTR is the byte before a line's text
CONTMD  RMB     1               ; how CONT goes on (interp.inc)
KWLEN   RMB     1               ; crunch: the matched keyword's length, token, table
KWFN    RMB     1
KWTOK   RMB     1
JYSEEN  RMB     1               ; first machine-code joystick scan waits for settling
DPR1    RMB     0               ; (at or below TXTTAB)
        ORG     MEMTOP+2
* the floating-point accumulators (fp.inc): exponent, mantissa (4), guard byte, sign; ARG laid out as FAC
FACEXP  RMB     1
FACM    RMB     4
FACEXT  RMB     1
FACSGN  RMB     1
ARGEXP  RMB     1
ARGM    RMB     4
ARGEXT  RMB     1
ARGSGN  RMB     1
FPEXP   RMB     2               ; a result's exponent, in 16 bits
FPI     RMB     1               ; loop counters
FPJ     RMB     1
PROD    RMB     8               ; the product; the quotient
DVR     RMB     5               ; the remainder
FPE10   RMB     2               ; decimal exponent (FOUT, FIN)
* graphics (gfx.inc, sgfx.inc): the colours and the last point, read and written all over the drawing statements
FGCOL   RMB     1               ; the foreground and background colours, 0-8 (FGCOL must come just before BGCOL)
BGCOL   RMB     1
GCSS    RMB     1               ; the colour set SCREEN last chose, x 4
LASTX   RMB     2               ; the last point drawn (16-bit x, then y)
LASTY   RMB     2
FPND    RMB     1               ; FOUT's significant digits (U32DEC counts its digits here)
FPN     RMB     2               ; &H and &O's integer
FONINE  RMB     1               ; not 0: FOUT scales a whole number too (PRINT USING's exponent form)
GCOLB   RMB     1               ; the colour byte the plot routine writes (gfx.inc)
FPEX    RMB     2               ; FIN's exponent, and its sign
FPEXS   RMB     1
FPSGNI  RMB     1               ; FIN's sign
FPDP    RMB     1               ; FIN: a point seen
FPDROP  RMB     1               ; FIN: the places the integer was shifted right (not 0: later digits dropped)
VALTYP  RMB     1               ; the value just evaluated: 0 a number, $FF a string
STRPTR  RMB     2               ; a string value: its descriptor
ARGSTR  RMB     2               ; the left operand when it is a string
LEFTTY  RMB     1               ; the left operand's type
TEMPPT  RMB     2               ; the next free temporary descriptor
FORVAR  RMB     2               ; FOR, NEXT: the variable's address
DRANG   RMB     1               ; DRAW's angle (0-3 quarter turns) and scale (1-62, in quarters), kept from one DRAW
DRSCL   RMB     1               ; to the next (draw.inc)
DPR2    RMB     0               ; (at or below CURLIN)
        ORG     CURLIN+2
DSCTMP  RMB     5               ; a descriptor being built
DPR3    RMB     0               ; (at or below DEVNUM)
        ORG     DEVNUM+1
VARCRE  RMB     1               ; PTRGET: make a simple variable that does not exist
DPR4    RMB     0               ; (at or below WARMFL)
        ORG     WARMFL+1
VARNAM  RMB     2               ; PTRGET: the name
DIMFLG  RMB     1               ; PTRGET: DIM
NDIMS   RMB     1               ; the subscripts of an array reference
INTVAL  RMB     2               ; an integer operand
NXRET   RMB     2               ; NEXT: its return address
PLOCT   RMB     1               ; persistent PLAY octave and length
PLLEN   RMB     1
* The collector runs inside GETSPA, outside the numerical product/divide routines.
GCLIM   EQU     PROD
GCBEST  EQU     PROD+2
GCADR   EQU     PROD+4
GCDONE  EQU     PROD+6
CBTYP   RMB     1               ; $7C block type
CBLEN   RMB     1               ; $7D payload length
CBPTR   RMB     2               ; $7E machine-code caller's data pointer
CSUM    RMB     1               ; $80 calculated checksum
CRSUM   RMB     1               ; $81 checksum from tape
CBCNT   RMB     1
CBYTE   RMB     1
CCNT    RMB     1
CLEAD   RMB     1
TRSGN   RMB     1
FPK2    RMB     1
LOGE    EQU     FPK2            ; LOG's power of 2 (LOG, SIN and ATN each finish before another starts:
*                                 one byte serves them all)
QUAD    EQU     FPK2            ; SIN's sign
ATSGN   EQU     FPK2            ; ATN
DPR5    RMB     0               ; (at or below CURPOS)
        ORG     CURPOS+2
ATINV   RMB     1
ATADD   RMB     1
PWSGN   RMB     1               ; ^: the result's sign, a base below 0 to an odd power
LSTCNT  RMB     1               ; LIST: the characters of the line's text shown so far
FRACNZ  RMB     1               ; FTRUNC dropped a fraction
DPR6    RMB     0               ; (at or below BLINK)
        ORG     BLINK+1
INPKND  RMB     1               ; INPUT 1, LINE INPUT 0
CNLEN   RMB     1               ; the cassette (cassette.inc): the name's length, 0 for any file
INPVAR  RMB     2               ; INPUT: the text pointer in the variable list
BASESP  RMB     2               ; the stack the OK prompt and CONT use: frames above it survive a STOP
ITMCOL  RMB     1               ; GETITM: ':' ends an item (DATA)
DPR7    RMB     0               ; (at or below KEYDLY)
        ORG     KEYDLY+2
LASTDEV RMB     1               ; last device seen through the machine-code output call
PLTMP   RMB     1               ; persistent PLAY tempo and volume
PLVOL   RMB     1
PCOL    RMB     1               ; $9C, printer column
EXECAD  RMB     2               ; EXEC's address: $9D, where the original keeps CLOADM's [BB bb8 cas-cloadm2]
DPR8    RMB     0               ; (at or below ZCHRGET)
        ORG     CGEND
CBIDX   RMB     1               ; the bytes in the text block
CEND    RMB     2               ; the end of the data to write; CLOADM's offset
CLDBAS  RMB     1               ; a program is being loaded (2: a text line had no number); $FF: a file left open
DPR9    RMB     0               ; (at or below TRCFLG)
        ORG     TRCFLG+1
USRPTR  RMB     2               ; USR table pointer at $B0 [OWNER-SPEC]
USDSC   RMB     2               ; PRINT USING: the format's descriptor, the place in it
USPOS   RMB     1
USANY   RMB     1               ; a field was met
USKIND  RMB     1               ; the field: 0 a number, 1 !, 2 %..%
USNB    RMB     1               ; digits before and after the point
USNA    RMB     1
USFLG   RMB     1
USNEG   RMB     1
USK     RMB     1
USW     RMB     1
USEXP   RMB     2
* ON's and RENUM's work shares PRINT USING's bytes: each is used inside its one statement only, after its
* expressions are evaluated (ON) or with none (RENUM), and no expression runs a statement
ONCNT   EQU     USDSC           ; ON
ONKIND  EQU     USDSC+1
ONFND   EQU     USPOS
ONLINE  EQU     USANY           ; (2 bytes)
RNNEW   EQU     USDSC           ; RENUM: the first new number, the first old one, the step
RNOLD   EQU     USPOS
RNINC   EQU     USKIND
RNLEN   EQU     USNA            ; RENUM: a reference's digits
RNTOP   EQU     USEXP           ; RENUM's checking pass: where the program would end (2 bytes)
* and so does the work of DRAW and its command string (mini.inc, draw.inc), of GET and PUT (getput.inc) and of PAINT
* (paint.inc: PSCAN = USDSC, PCOUNT = USPOS, PSTOP = USKIND, PSMASK = USNA, PENDPG = USFLG, POTHER = USK, PSEG =
* USEXP, with the point read, GXY-GXY+3, as PWIDE, PFIRST, PBIT and PWIDTH once the start is found): each inside its
* one statement; the expressions they evaluate (=var; in a command string, the corners; PAINT's point and colours,
* all read before its scratch is used) run no PRINT
MSPTR   EQU     USDSC           ; the command string: the next character, the characters left, the X substrings
MSCNT   EQU     USPOS           ; open (their places are on the stack)
MSDEP   EQU     USANY
DRFLG   EQU     USKIND          ; DRAW: the prefixes for the next move (1: B, 2: N), a move's length
DRLEN   EQU     USEXP
GPDIR   EQU     USNB            ; GET ($FF) or PUT (0); the action (a truth table); the rows; the array's next bit
GPLUT   EQU     USNA
GPROWS  EQU     USNEG
GPRB    EQU     USK
FRMSP   RMB     2               ; the stack and the text at the start of the statement running
STMTXT  RMB     2
GMENT   RMB     2               ; graphics (gfx.inc): the current mode's GMTAB entry and its start page's
GBEG    RMB     2               ; address (GCOLB, the colour byte the plot routine writes, is with FONINE)
SBSTRT  RMB     1               ; LEFT$, RIGHT$, MID$: the start and count
SBCNT   RMB     1
GXY     RMB     4               ; graphics coordinates
DPEND   RMB     0

* Two-byte calls: a JMP to each of the ROM's busiest routines at the top of the direct page, just below the RAM
* vectors and written with them at a cold start (boot.inc, ZINIT: the same order), so "JSR <ZCHROUT" does for
* "JSR CHROUT" and "JMP <ZSNERR" for "JMP SNERR"
* (tools/build-basic.js checks the direct-page variables end below them)
        ORG     $0100-3*17
ZTRAMP  RMB     0
ZCOMMA   RMB     3
ZLPAREN  RMB     3
ZERROR   RMB     3
ZCHROUT  RMB     3
ZFNARGN  RMB     3
ZFPRUN   RMB     3
ZCRLF    RMB     3
ZLINGET  RMB     3
ZCHKCOM  RMB     3
ZCASOFF  RMB     3
ZEVNUM   RMB     3
ZGETBYT  RMB     3
ZSNERR   RMB     3
ZRPAREN  RMB     3
ZFCERR   RMB     3
ZCHKNUM  RMB     3
ZMOVMF   RMB     3

* $8000: a jump to the keyboard poll at $BBE5 (kbpoll.inc, KBPOLL), so that its first two bytes read $7E $BB: CROSS-LIB's
* games tell a Dragon from a CoCo by them and otherwise scan a CoCo's keyboard [third-party interface: CROSS-LIB's
* Dragon detection]. Nothing is published for $8000-$8005 [DOC]; $8003-$8005 stay $FF.
        ORG     $8000
        JMP     KBPOLL

* ---------------- the published entry points, $8006-$8029 ----------------
* Dragon Data Ltd, "Dragon 32 Information for Machine Code Users!" (March 1983), printed pages 4-5 [DOC]: a jump at
* each of these addresses. One goes to our routine where it does what the page says; the rest stay $FF (nothing of
* ours does that job as a routine of its own). Nothing is published for $8000-$8005 or after $8027, and the code
* starts at $802A (docs/clean-room-basic.md, section 3).
        ORG     $8006
        JMP     KEYIN           ; $8006 the keyboard polled: A = a new key's code, or 0 [DOC p.5]
        RMB     3               ; $8009 the cursor blinked when its count reaches 0 [DOC p.5]: inside KEYWT here
        JMP     CHRSCN          ; $800C A written to the screen, scrolling as needed [DOC p.5], whatever DEVNUM says [BB 561]
        JMP     PRTOUT          ; $800F A to the printer [DOC p.5]
        RMB     3               ; $8012 the joysticks read into $15A-$15D [DOC p.5]: JOYSTK keeps them in JOYV
        JMP     RLYON           ; $8015 the cassette relay on [DOC p.4]
        JMP     RLYOFF          ; $8018 the relay off [DOC p.4]
        RMB     3               ; $801B made ready for writing [DOC p.4]: inside CWBLK here
        JMP     CWBYTE          ; $801E the byte in A written [DOC p.4]
        RMB     3               ; $8021 made ready for reading, in bit sync [DOC p.4]: inside CRBLK here
        JMP     CRBYTE          ; $8024 the next byte read into A [DOC p.4]
        JMP     CRBIT           ; $8027 the next bit read into C [DOC p.4]

* ---------------- the ROM ----------------
        INCLUDE "boot.inc"
        INCLUDE "screen.inc"
        INCLUDE "keyboard.inc"
        INCLUDE "lineinput.inc"
        INCLUDE "errors.inc"
        INCLUDE "interp.inc"
        INCLUDE "program.inc"
        INCLUDE "crunch.inc"
        INCLUDE "vars.inc"
        INCLUDE "expr.inc"
        INCLUDE "strings.inc"
        INCLUDE "print.inc"
        INCLUDE "flow.inc"
        INCLUDE "strfunc.inc"
        INCLUDE "mathfn.inc"
        INCLUDE "misc.inc"
* PLAY dispatch (play.inc). Its 21 bytes fill the space below the published call table.
* the commands: a character and its routine; the last, for any other character, a note
PYTAB   FCB     'O'
        FDB     PYO
        FCB     'L'
        FDB     PYL
        FCB     'T'
        FDB     PYT
        FCB     'V'
        FDB     PYV
        FCB     'P'
        FDB     PYP
        FCB     'N'
        FDB     PYN
        FCB     0
        FDB     PYLN

* FLOG's final addition (LOGONE below handles exponent 1). Then PAINT's PNENDS, moved here to balance the bytes below $A000.
LOGADD  JSR     <ZFPRUN
        FCB     F_SUBX+K_HALF,F_SUBX+3,F_MUL+K_LN2,0
PNRTS   RTS
* A bounded run on a two-colour page has a width-dependent finishing cost.
* The loop uses the width minus one saved while painting.
PNENDS  LDA     <PFIRST
        ASLA
        BMI     PNRTS           ; in two-colour modes the shift leaves A zero (LOGADD's RTS: the same cycles)
        LDB     <PLEN
        ADDD    #61
        TFR     D,X
        JMP     DELAYX
        INCLUDE "funcds.inc"

        INCLUDE "gfx.inc"
        INCLUDE "sgfx.inc"
        INCLUDE "line.inc"
        INCLUDE "circle.inc"
        INCLUDE "paint.inc"
* NEGD: signed negation in D.
NEGD    COMA
        COMB
        ADDD    #1
        RTS

GFXROOM RMB     0
        INCLUDE "mini.inc"
        INCLUDE "draw.inc"
        INCLUDE "getput.inc"
        INCLUDE "io.inc"
* EDPUT and PRTOUT must occupy different ROM pages: COLMN distinguishes their high bytes.
        INCLUDE "edit.inc"
        INCLUDE "using.inc"
* These routines precede cassette.inc to hold its published jump operands fixed.
* Z marks an edge on return. Only crossing a byte needs an address check.
PNMONO  FCB     $C6             ; LDB immediate consumes the first LSRA in two-colour modes
PRIGHT  LSRA
        LSRA
        BNE     PNRET
        LEAX    1,X
        TFR     X,D
        LDA     <PFIRST
        BITB    <PWIDE
PNRET   RTS

* PEEK(address)
PEEK    JSR     GETADR
        TFR     D,X
        LDB     ,X
        JMP     GIVB

* POKE address, value
POKE    JSR     EVADR
        PSHS    D
        JSR     COMBYT
        PULS    X
        STB     ,X
        RTS

* Keyboard bit masks.
BITTAB  FCB     $01,$02,$04,$08,$10,$20,$40,$80

* Align the visible prompt cursor with the reference field after normal line output.
CLRTOP  LDX     #691
        JSR     DELAYX          ; X returns zero for the clear
        EXG     X,X             ; eight cycles before D is cleared
        CLRA
        CLRB
        RTS

        INCLUDE "cassette.inc"
* USEOL: PRINT USING's new line at its end, unless the item list ended with ; or , (USANY cleared there: using.inc's
* US6). Placed just beyond the cassette routines.
USEOL   TST     <USANY
        LBNE    CRLF
        RTS

        INCLUDE "fp.inc"
        INCLUDE "fpconv.inc"
        INCLUDE "sound.inc"
        INCLUDE "play.inc"
        INCLUDE "printer.inc"
        INCLUDE "public.inc"
        INCLUDE "tokens.inc"
* E10INC, E10DEC: FPE10 + 1, - 1. E10ADJ: FPE10 + B (signed). The new value is in D too.
E10INC  LDB     #1
        FCB     $8C             ; (CMPX #: skips the LDB)
E10DEC  LDB     #-1
E10ADJ  SEX
        ADDD    <FPE10
        STD     <FPE10
        RTS

FORDEC  JSR     MOVAF           ; x + x/4, then multiply by eight; all bits of the sum fit in the guard byte
        DEC     <ARGEXP
        DEC     <ARGEXP
        JSR     FADD
        DEC     <FPE10+1        ; here FPE10 runs from -9 to at worst -47
        LDA     <FACEXP
        ADDA    #3
        STA     <FACEXP
        CMPA    #155            ; [2^26, 2^27) straddles the lower limit 1E8
        BLO     FORDEC
        JMP     FO3

FPOPS   FDB     MOVMF,MOVFM,FMULX,FADDX,FDIVR,FDIVX,FSUBX

* MSNAME: MSVAR's PTRGET, for a name in a DRAW or PLAY string that starts with a letter; anything else there (X=Q$;)
* is ?FC ERROR, as every other fault in the string, not PTRGET's ?SN [BB bb16 draw-equals-substrings]. (Here, after the
* pinned entries, so that nothing before them moves.)
MSNAME  JSR     <ZCHRGOT        ; skip spaces at the borrowed text pointer (DRAW X N$;)
        CMPA    #'A'
        LBHS    PTRGET
        JMP     <ZFCERR

ASCFC   LDX     <STRPTR         ; temporary literal vs stored variable, bb-fc ASC("")
        CLRA
        CMPX    #TMPEND
        BHS     ASCBAD
        LDA     2,X             ; high byte of its string address
ASCBAD  JMP     <ZFCERR

* Preserve the parsed line number through each RUN hook. The numbered
* form of RUN looks up the updated D after closing the cassette.
RUNHKS  LDD     <BINVAL
        JSR     $0173
        JSR     $0176
        JSR     $0194
        STD     <BINVAL
        JMP     CLO1

* FLOG's final addition at exponent 1 (LOGADD's companion, moved here from beside it). At exponent 1, [BB bb10,
* bb13c] captures cancellation at one's place in 1 - (1/2 - p). Otherwise 1/2 - e is exact, avoiding a second
* rounding.
LOGONE  JSR     <ZFPRUN
        FCB     F_SUBX+K_HALF,F_SUBX+K_ONE,F_MUL+K_LN2,0
        RTS

* Absolute value of FAC.
ABS     CLR     <FACSGN
        RTS

ROMEND  RMB     0

* the hardware vectors ($FFF2-$FFFF reads $BFF2-$BFFF) [HW]
        ORG     $BFF2
        FDB     VSWI3,VSWI2,VFIRQ,VIRQ,VSWI,VNMI,RESET
