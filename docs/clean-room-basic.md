# Clean-room BASIC for the Dragon 64 (P1: the language)

[CLOADM](../README.md) › Clean-room BASIC

A BASIC ROM for the Dragon 64's 32K mode (the socket `basic`, file name `d64_1.rom`), written from scratch in 6809
assembly for CLOADM, so that people without a ROM dump still get BASIC. It must run Dragon 64 BASIC programs the
way the original does. The work has three phases:

| Phase | Scope |
|---|---|
| **P1** (this document) | the language: cold start, the editor, program storage, the interpreter, floating point, the numeric and string functions, PRINT / INPUT / DATA, errors, PEEK / POKE / EXEC / USR, the text screen and the keyboard. Cassette if it fits, otherwise P1b |
| P2 | graphics (PMODE, PCLS, LINE, CIRCLE, DRAW, PAINT, GET / PUT, ...) and sound (SOUND, PLAY, AUDIO) |
| P3 | compatibility for machine-code programs that call fixed ROM addresses or read BASIC's RAM variables, ranked by a separate census |

## 1. Clean-room rules

These are hard rules for everyone who works on this ROM.

* **Never seen:** any BASIC or DOS ROM image, its bytes, a disassembly or listing of one ("Color BASIC Unravelled",
  "Dragon Unravelled", "Inside the Dragon"'s ROM chapters, annotated sources, MAME or XRoar ROM tables), and the
  tables in `js/media/basic.js` and `tests/fixtures/basic-standin.js`, which cite those books. Nobody on this work
  opens them for this work.
* **Allowed sources** (every fact used is logged in [section 11](#11-provenance-log) with its source):
  * **[UM]** published user documentation of the language: the Dragon 32 and Dragon 64 user manuals, BASIC
    reference manuals and tutorials written for users;
  * **[6809]** general knowledge of the 6809 (Motorola's data sheet and programming manual);
  * **[MBF]** published descriptions of the Microsoft Binary Format (5-byte floating point);
  * **[BB]** black-box observations: programs run on a real ROM by a separate party (a maintainer, on their own
    machine), of which we only see the recorded screen text ([section 7](#7-black-box-comparison));
  * **[FMT]** published descriptions of the cassette file format (the bit encoding, the block layout, the
    namefile's fields), never a ROM's code; the repository's own tape code (`js/media/cassette.js`) may be run as an
    oracle;
  * **[HW]** the hardware as this repository already models it from data sheets: SAM, VDG, PIAs, the keyboard
    matrix (`js/machines/keyboards.js`);
  * **[OWNER-SPEC]** a functional specification supplied by the maintainer (2026-11-25): a description of
    behaviour written by a separate party (the firewall of a two-team clean room), used where black-box
    observations say nothing. The facts this ROM takes from it are in [section 14](#14-the-cursor);
  * **[DOC]** published documentation of the machine-code interface: Dragon Data Ltd, "Dragon 32 Information for
    Machine Code Users!" (March 1983; the scan at colorcomputerarchive.com, SHA-256 `19de5481...d44ac`, read from its
    page images), and published memory maps. Only what the pages say (an address and what calling it does), never a
    routine's code;
  * **[OWN]** our own decisions, where nothing visible to a BASIC program depends on them.
* **No ROM of any kind** in the repository, CI or tests other than our own: the image this source builds is
  committed as `basic/cloadm-basic-d64.rom` ([open question 1](#10-open-questions)). The public suite passes with no other ROM.
* **Only functional results are recorded.** Expected results in the repository are what our test programs print,
  their error messages, and bytes our programs write to RAM; never a value read from the original ROM's addresses
  (`$8000-$FEFF`). A black-box case must not read the ROM in any way: `tools/basic-bb/lint.js` refuses one that could,
  and the harness stops one that runs code it wrote (section 7), so the outputs we receive never carry ROM contents.
* **Interface data, and code that converges.** Tables a compatible BASIC must reproduce byte for byte are interface
  data and are allowed: the keyword tables in token order (`KWSTMT`, `KWFUNC`), the two-letter error codes
  (`ERRTAB`) and the fixed messages (such as `?EXTRA IGNORED`, labelled `EXIGN`). Code is never copied. A private
  check compares the image with the original's and reports only where they share a run of 16 bytes or more, never
  the bytes; code that matches by accident (the behaviour and the direct-page addresses being fixed) is rewritten so
  that its bytes differ, with the same behaviour and timing: `KEYWT`'s blink (`KW1`) now works in B, each
  instruction taking the cycles the A form took and each write at the same cycle.

## 2. Source and build

* **Source:** `basic/` at the repository root (not served, so not in `sw.js`): `basic/d64basic.asm` is the main file,
  which `INCLUDE`s one file per module (section 4). Plain 6809 assembly for the repository's own assembler
  (`js/asm/`), no macros, no conditional assembly beyond the assembler's `IF` on defines.
* **Build:** `tools/build-basic.js` assembles it with `Emu.assemble(src, '6809', { include })`, lays the segments into
  a 16 K image for `$8000-$BFFF` (unused bytes `$FF`), and fails if any segment falls outside that range or two
  segments overlap. It exports `buildBasic() -> { rom, symbols, listing }` for the tests, and run on its own writes
  the image to `basic/cloadm-basic-d64.rom` (committed; `--out FILE` writes elsewhere). The committed file has a name
  of its own, never the original ROM's (`d64_1.rom`): it must not be taken for a dump of the original, and a folder of
  ROMs given to `--roms` must not have it claim the socket by name beside the person's own dump. To run it there, write
  a copy under the socket's name (`--out d64_1.rom`), where it shows as "loaded, unrecognised". The
  keyword table (`basic/tokens.json`) and the mathematical constants (`tools/basic-consts.js`) become generated
  includes. There is no browser build step: nothing under `js/` changes for P1.
* **Size budget:** P1 is planned at about 11-12 K of the 16 K, leaving room for P2's graphics and sound (the original
  fits all of it in 16 K, so ours must be compact) and for P3's fixed addresses. With the cassette in, and after a
  size pass that changed no behaviour, it is 12,400 bytes: the code ends at `$B162`, 3,728 bytes below the vectors
  (`node tools/basic-size.js`). What the size pass relies on [OWN]:
  * **Two-byte calls.** Seventeen busy routines each have a `JMP` at the top of the direct page (`ZTRAMP`, `$CD-$FF`),
    so a call is `JSR <ZCHROUT`: two bytes for three, and three cycles more. The first size pass made ten (`CHRGET`,
    `CHRGOT`, `CHROUT`, `FNARGN`, `FPRUN`, `PRTSTR`, `LINGET`, `CHKCOM`, `USCHR`, `EVNUM`), the second
    six more below them (`GETBYT`, `SNERR`, `RPAREN`, `FCERR`, `CHKNUM`, `MOVMF`); none is called from
    timed code. A third pass (2026-11-28) made three more (`COMMA`, `LPAREN`, `ERROR`, first in `ZINIT`'s list), which timed code
    does call (`LPAREN` in every numeric function): 3 cycles more each, and no recorded loop below the original's. The `JMP`s are written at a cold start from a list of addresses in the ROM (`ZINIT`, `boot.inc`), the
    RAM vectors' with them. The two character-fetch entries now live in their own writable code at `$9F` and `$A5`. `tools/build-basic.js` fails if the direct-page variables reach them.
  * **Scratch bytes shared.** `ON`'s, `RENUM`'s, `DRAW`'s, `PAINT`'s and `GET`/`PUT`'s work uses `PRINT USING`'s
    bytes; `LOG`, `EXP`, `SIN` and `ATN` share one byte; `RND`'s product is in `PROD`. Each is used inside one
    statement or function that finishes before another of them starts (`d64basic.asm` says so at each).
  * **`FPRUN`** (`mathfn.inc`) runs a list of one-byte steps (store, load, multiply, add, divide, subtract, each
    with a temporary or a constant), in place of a load and a call for each step. The numeric functions do the same
    operations in the same order as before, so their results are the same bits.
  * **Two tables for five series.** A series with alternating signs is evaluated in -x^2 with unsigned coefficients;
    every step of Horner's rule then differs from the signed one only in its sign, and the result is the same bits.
  * A line number is printed by `PRINT USING`'s decimal converter (`U32DEC`), which uses `FACM`: line numbers are
    only printed between statements. `FOUT` makes its nine digits with it too (the integer is always 100000000 to
    999999999), so there is no table of powers of ten for digits.
  * **A second size pass** (no behaviour changed; the black-box records compare as before) took the image, with all
    of P2 and the low-RAM layout in, from 16,040 to 15,157 bytes: the code ends at `$BC27`, 971 bytes below the
    vectors. Besides the six two-byte calls and `FOUT`'s digits: one scanner (`NXTOK`) for `IF`'s `ELSE`, `RENUM`
    and `READ`; a quoted `DATA` or `INPUT` item read by `STRLIT`; the graphics colours and last point in the direct
    page (`FOUT`'s digits, reached by index only, in the system block instead); `RND`'s multiplication by `FMUL`'s
    64-bit product (`MULMAN`); one sign reader and a multiply-by-ten-and-add for `FIN`; one adjuster for the decimal
    exponent; `MUL16` with two `MUL`s. `PLAY`'s settings stay in the system block: moving them would shorten the gap
    between notes. Its second part (15,531 to 15,157) is many small pieces of the same kind: tails and loops shared (`ON`'s
    `GOSUB` frame, one mover for the program's lines, one array search, one reader for an optional colour and for a
    point), the error entries and `(`, `)`, `,` checks chained with `$8C`, messages printed from the text after
    their call (`PRMSG`), more of the numeric functions' steps as `FPRUN` steps, the PIAs set from a table at
    reset, and long jumps a short branch reaches. The timed code is as it was: the field interrupt, the tone loop,
    the keyboard scan and its delays, the cassette's bit loops.
  * **A speed pass** (no result changed: the same floating-point bits, screens and records; only timing moves) made
    the interpreter's hot path cheaper after a cycle profile of `FOR`/`NEXT`, by the black-box measure of
    `famous-pokes` ([BB] bb6): 2000 empty passes took the original 113 fields and ours 142. `ROUND` returns at once
    when the guard byte is 0; `MOVFM` and `MOVAM` store to the direct page; `NEXT` compares the variable with the
    limit packed (`NXCMP`: two non-zero numbers of one sign; the others through `FCMPM`); the statement loop clears
    the string temporaries itself and `EXECST` dispatches with `LDX A,X` (so a statement token ends at `$BF`, which
    `tools/build-basic.js` checks). `famous-pokes` now gives 119 fields (bb2's `snd-timer` 500-pass loop: 30 against
    the original's 29); 15,568 bytes, the code ending at `$BDC2`, 560 bytes below the vectors. `FDIV` keeps its
    restoring division and its 41 quotient bits but compares before it subtracts, on a 32-bit remainder whose bit 32
    is one byte, and rotates the bits into the quotient a byte at a time: about 3,900 cycles a division where it took
    5,900 (the mean over random operands), landed once `ram-pointers2` gave the original's figure ([BB] 2026-11-26:
    500 passes of `X=I/3`, 177 fields; ours 294, now 232; reading a constant divides by ten, so `X=I+2.5` and
    `X=I*2.5` gain too). Ours is never to be faster than the original, since loops time games:
    after this pass 500 `GOSUB`/`RETURN` passes took 79 fields against the original's 83 ([BB] `ram-pointers2`), so
    `GOSUB` waits 142 cycles more (`GSDLY`, a counted delay in `GOSUB1`, `ON ... GOSUB` too) and takes 83.
    That made 15,572 bytes, the code ending at `$BDC6`.
  * **The original's speed on eight loops** ([BB] `ram-pointers2`, 2026-11-26: its timing program, each loop started
    just after a field begins, counted in fields of 17,784 cycles). No result changed here either. Ours takes the
    original's count on each, and `tests/basic-ram-loops.test.js` checks every one: the original's count or up to two
    fields more, never fewer.

    | Loop | Passes | The original | Ours before | Ours now |
    |---|---|---|---|---|
    | `FOR I=1 TO n:NEXT` | 2000 | 113 | 118 | 113 |
    | `X=I+2.5` | 500 | 205 | 259 | 205 |
    | `X=I*2.5` | 500 | 224 | 257 | 224 |
    | `X=I/3` | 500 | 177 | 232 | 177 |
    | `A$=STR$(I)` | 300 | 174 | 285 | 174 |
    | `GOSUB 200` (`200 RETURN`) | 500 | 83 | 83 | 83 |
    | `I=I+1:IF I<1000 THEN 80` | 999 | 516 | 518 | 516 |
    | `B$=MID$("HELLO",2,2)+"X"` | 300 | 137 | 176 | 137 |

    What was made faster: the expression levels keep the character after an operand in A instead of each reading
    it again (`EVAL` reads it once, each level again only after its own operation); `FDIV` holds the remainder's top
    half in D and its bit 32 in the carry, and marks each quotient byte's end with a bit instead of a counter (about
    2,600 cycles a division, the mean over random operands, where it took 3,900); `FADD` shifts whichever number has
    the smaller exponent where it is instead of exchanging the two first; `NORM` moves bytes two at a time and
    shifts a number with nothing below its top byte (a small whole number) in the registers; `FIN` gathers its
    digits in `FACM` itself; `MOVFM`, `MOVAM` and `MOVMF` no longer save D; `QINT` shifts a number below 256 in A;
    `GETSPA` and `FRETMP` push less. `FOUT` gives a whole
    number below 1E9 its digits as they are (`QINT`, then the decimal converter), without scaling it to nine
    digits by steps of ten: the same digits, since each of those steps is exact for a whole number
    (`FONINE` keeps the scaling for `PRINT USING`'s exponent form, which reads all nine digits). Where that left
    ours faster than the original, a counted delay brings it back, as `GSDLY` did: `IFDLY` in `IF`, `ADDDLY` before
    an addition or subtraction in an expression, `MULDLY` before a product, `FOIDLY` in `FOUT`'s whole-number path,
    11 cycles before a quotient, and `GSDLY` is now 39 steps (all since refitted or replaced by the cost model below). The own case `expr-levels` holds the expression
    levels to it (a signed operand after a relation, an operator after a `NOT`'s operand, `NOT` after `AND` and
    `OR`; a `NOT` straight after a relation or another operator, `1<NOT 0`, was `?SN ERROR` on ours, before and
    after this change: the original takes it, [BB bb9 expr-not], and ours now does, section 11 row 52; with row 53's `PRINT USING`
    fixes, 66 bytes more: 15,905, the code ending at `$BF13`). With all of it,
    15,618 bytes (46 more), the code ending at `$BDF4`, 510 bytes below the vectors. The delays match these eight
    loops only: another program may run a little faster or slower than on the original, and a sound whose length
    hangs on where in a field it starts can come out differently (`snd-play-length`'s `T64` note now ends before a
    whole period, where the original's lasts three; a phase, not a different behaviour). Left: a cheaper `BREAK` test between statements (not used for
    these loops: about 55 cycles a statement for 18 bytes, and every loop would then need a delay, or a longer
    one, to stay at the original's count).
  * **Digits in a constant** ([BB] bb8 `cas-cloadm2`, bb3 `crunch-else`). Three PEEK loops ran far faster on ours
    than on the original, none of their statements among the eight loops: `cas-cloadm2`'s `FOR I=0 TO
    1022:P=PEEK(I AND 32767):IF P=112 OR P=114 THEN ...` (A: 1023 passes, run three times), its direct `S=0:FOR I=0
    TO 599:S=S+PEEK(28928+I AND 32767):NEXT` (B: 600 passes) and `crunch-else`'s `FOR I=7000 TO 9000:IF PEEK(I AND
    32767)=131 AND PEEK(I+1 AND 32767)=88 THEN ...` (C: 743 passes). The records' frames time them, the typist being
    paced alike on both: for A, from the `S` a `CLOADM`'s search shows to the screen the next `CLOADM` clears (or from
    the start, less the 63 or so fields every bb5-bb8 case starts later on the original); for B, from `BIGMC`'s last
    top-row flag to the case's end; for C, the whole case less the 62 fields of every bb3 case. Ours was short by
    324-326, 186 and 328 fields: about 700 cycles a digit. That first wait (`FIDLY`, one cost for a digit that is not
    0, before the point, after a digit that was not 0) was a guess the bb10 probes below replace.
  * **The original's cost model** ([BB] bb10 `time-literals`, `time-ops`, `time-mul`, `time-int`, `time-motor`; bb9
    `rnd-timing`). Each probe is loops of 500 or 1000 passes that differ in one item, each started just after a field
    begins, counted in fields of 17,784 cycles (one field is 18 cycles a pass in 1000 passes, so a difference of two
    counts is good to about 25 cycles). Fitted to them, in cycles, with the residuals:

    | Item | The original's cost | Residual | Evidence |
    |---|---|---|---|
    | A digit that is not 0, the number so far not 0 | 906 + 102 for each byte of the number so far + 66 for each place the digit is below 8 (1: three, 2-3: two, 4-7: one, 8-9: none) | 33 at most over six differences (11, 111, 11111, 655361 against 1; `VAL` and `READ` of 32767 against 1) | `time-literals`, `time-ops` |
    | A 0 after a digit | 925 (`X=10`), 971 (`X=105`), 1001 (`X=1005`, each of two) | | `time-literals` |
    | The same in `VAL` and `READ` | `VAL("32767")` and `READ` of `DATA 32767` both 257 fields over the same with 1: 4,570 cycles for the four digits, as constants' digits | | `time-ops` |
    | The point and a place | 3,202 (`X=1.1` against 11), 3,290 (`X=11.1` against 111); about 700 less where the quotient has few 1s (`X=I+2.5` of `ram-pointers2`: 2.5's quotient by 10 has 2, 1.1's 20) | | `time-literals`, `ram-pointers2` |
    | `Y*Z` | 1,440 + 328 for each byte of Z (the right operand) that is not 0 + 43 for each bit of it set; Y does not count | 21 at most over five operands; each pair both ways round within 2 fields when Z is the same | `time-mul` |
    | `INT` | 835 + 23 for each place it drops (3.5, 1000.5, 1E6+.5, 1E9+.5: 30, 22, 12 and 2 places); 1,191 below 1; 195 more for a negative number with a fraction | 43 | `time-int` |
    | `AND` | 2,720 (`X=I AND 1` against `X=I`), about the same with 32767: its operands' size does not count | | `time-ops` |
    | `PEEK(...)` against `(...)` | 836 | | `time-ops` |
    | `MOTOR ON` | about 25.4 fields, interrupts on (`TIMER` reads 25 after it), and as long again for a second `MOTOR ON` (51); `MOTOR OFF` of a motor that is off takes nothing (0); ten `MOTOR ON:MOTOR OFF` 254; the motor runs 25.44, 50.72 and 25.31 fields | | `time-motor` |

    Two of the probes' items do not fit ours' own structure, and the waits were fitted to all the loops at once
    (each wait's effect on a loop is its steps times the passes, so the fit is linear): the zero digit's cost in `X=10` and
    `X=105` against `ram-pointers2`'s `IF I<1000`, and `READ 32767` and `X=655361` against `cas-cloadm2`'s loop B,
    which hold each other within a field of their bounds. What ours does now, by the same items: `FPNX10` waits
    nothing beyond `FIFST` steps (of 5 cycles) for the first digit and stores it as it is; for another it waits
    `FIDLY` less `FIBYT` for each byte at the top of the number so far that is 0, plus `FINRM` for each place the
    digit is below 8, `FIDP` less after the point, and `FIZERO` for a 0. A quotient while a number's places are read
    waits 14 cycles more for each 1 bit (`FDIV`, the point's flag `FPDP` set). `MULMAN` makes a row of the product for
    each byte of FAC, the right operand, that is not 0 (it was ARG's), each waiting `MBDLY` steps and `MBIT` more for
    each bit set, and a product waits `MULDLY` (`RND`'s seed is FAC there: its time hangs on the seed's bytes and bits,
    as the original's, `rnd-timing`); `RND(n)`'s product has f as its right operand. `FTRUNC` waits 19 cycles for each
    place it drops, `INTB1` x 19 for a number below 1; `QINT`, the conversion to an integer (`AND`, `OR`, `NOT`, an
    address, `GETBYT`, `STR$`), 19 cycles for each place under 15 bits (0 at once; under 16 bits at 17 cycles each
    before bb12, whose `time-loopb` showed a 15-bit number costing the original no more than a small one: loop B,
    `S=S+PEEK(28928+I AND 32767)`, took ours 578 fields against 573, and 576 now); `AND` waits `ANDDLY` (`OR` does
    not). `MOTOR ON` turns the motor on with the interrupts left on and always waits (`MOTDLY`, 25.85 fields). Waits
    the model made unnecessary are gone: `ADDDLY`, `IFDLY`, the 11 cycles before a quotient, `FIN`'s 29-cycle pad. Where
    that left ours faster than the original, ours was made faster still first, so no loop got slower than it had to
    (no result changed: the same bits, screens and records): a relation's -1 or 0 is loaded from a constant, `NORM`
    shifts a number below 65536 in D, `FIN` puts a number below 256 at the top before normalising and stores a first
    digit without multiplying, `SHFTR` makes 6 or 7 places a byte and 2 or 1 back, `FNDLIN` compares in D, `EVAL`'s
    stack check is inline. Then a counted wait for a loop of its own where one was still short: `DIVDLY` (a quotient,
    `X=I/3`), `MIDDLY` (`MID$`), `GSDLY` (52), `FOIDLY` (625 cycles), `RNDDLY` (`RND`), and `NXDLY` in `NEXT` for a variable
    below 256 (bb2 `snd-timer`'s 500 empty passes take 29 fields on the original against `ram-pointers2`'s 2000 in 113:
    its early passes cost more; with `SHFTR`'s shorter way ours had them cheaper, 28).

    Every timed loop, before (this pass) and now, against the original, in fields (`tests/basic-timing.test.js` and the
    `tests/basic-timing-*.test.js` beside it, a file a probe or two, check the probes: the original's count or up to 8%
    more, never fewer; `tests/basic-ram-loops.test.js` the eight loops, up to two more, and
    `tests/basic-ram-cloadm.test.js` `cas-cloadm2`'s spans, up to 1% more; those spans also move by a field or two with
    the layout alone: the case's first program does an extra `PEEK` at every byte 112 or 114 in `$0000-$03FE`, and the
    ROM addresses held there, the two-byte calls' `JMP`s and the RAM vectors among them, have such low bytes or not as
    routines move [OWN; the two-byte calls to `$xx72` that the function pass below made took B from 2,417 to 2,418]):

    | Loop | The original | Ours before | Ours now |
    |---|---|---|---|
    | empty (1000); bb2 `snd-timer`'s typed 500 | 56; 29 | 57; 29 | 56; 29 |
    | `X=1`, `X=11`, `X=10`, `X=111`, `X=11111` | 150, 216, 202, 285, 427 | 163, 216, 177, 270, 381 | 150, 220, 206, 289, 440 |
    | `X=105`, `X=1005`, `X=655361`, `X=1.1`, `X=11.1` | 265, 323, 486, 396, 470 | 231, 257, 400, 357, 414 | 265, 332, 486, 412, 486 |
    | `X=I`, `X=PEEK(I AND 32767)`, `X=(I AND 32767)`, `X=I AND 1`, `X=I+1` | 128, 593, 546, 281, 213 | 136, 553, 511, 251, 245 | 134, 604, 559, 281, 216 |
    | `A$=STR$(I)`, `L=LEN(STR$(I))` (500) | 285, 314 | 293, 318 | 292, 317 |
    | `VAL("32767")`, `VAL("1")`, `READ` 32767, `READ` 1 | 476, 219, 429, 172 | 456, 240, 400, 184 | 481, 226, 429, 173 |
    | `X=Y`; `Y*Z` with Z = 2, 255, all 32 bits, alternate bits, the first and last (Y = Z) | 133; 236, 251, 365, 325, 255 | 142; 269, 266, 313, 311, 280 | 140; 244, 258, 377, 335, 259 |
    | `Y*Z` the other pairs (2·F, F·2, 255·F, F·255, 2·.3, .3·2, 255·.3, .3·255, 2·M, M·2, F·M, M·F) | 367, 236, 363, 251, 325, 236, 322, 251, 256, 236, 253, 365 | 268, 305, 267, 303, 268, 304, 267, 303, 268, 280, 305, 279 | 369, 243, 368, 259, 329, 243, 327, 259, 259, 243, 258, 370 |
    | `X=Y`; `INT` of .5, 3.5, 1000.5, 1E6+.5, 1E9+.5, -1000.5 | 132; 199, 217, 208, 197, 180, 219 | 140; 183, 193, 192, 189, 187, 216 | 138; 200, 223, 213, 199, 186, 231 |
    | `MOTOR`: typed ON then `TIMER`, ON:ON, ON:T=TIMER:OFF; in a program A, B, C, D, E | 26, 50, 25; 25, 51, 0, 254, 1 | 1, 1, 1; 1, 1, 0, 10, 1 | 26, 51, 26; 26, 52, 0, 259, 1 |
    | `RND` (500) of 0, 6, 1E9, .5, -1, -3, -1.99999999 | 162, 299, 276, 217, 115, 116, 178 | 133, 208, 209, 168, 131, 132, 138 | 163, 308, 280, 233, 118, 120, 185 |
    | `ram-pointers2`: FOR, ADD, MUL, DIV, STR, GOSUB, IF, MID | 113, 205, 224, 177, 174, 83, 516, 137 | 113, 206, 225, 177, 175, 83, 518, 139 | 114, 207, 225, 177, 175, 83, 517, 138 |
    | `cas-cloadm2` spans A1, A2, B | 1887, 1874, 2396 | 1889, 1877, 2399 | 1893, 1879, 2418 |

    "Ours now" is the timing change built alone (16,080 bytes); merged with the numbers and cassette changes (16,102
    bytes, the code ending at `$BFD8`; `MOVMF` keeps its old time with a `BRN` where the numbers change took out its
    zero test) seven loops take a field or two more: `X=PEEK(I AND 32767)` 605, `X=I AND 1` 282, `VAL("32767")`
    482, `INT(.5)` 202, `RND(.5)` 234, `RND(-3)` 121, `RND(-1.99999999)` 186. `SIN` and `COS` are about a third
    slower than before (1000 of `X=SIN(1)`: 1497 fields, now 1670): the turns' `INT` and the series' products wait
    as `INT` and a product do; no record times them (open, for bb11).
    Nothing is faster than the original. The slowest against it: `RND(.5)` 7.4% (7.8% merged; its `INT(.5)` and `INT` of 1 wait
    for the places as `INT` does), `INT(-1000.5)` 5.5% (ours adds the -1 slower), `X=Y` and `X=I` 5.3% and 4.7% (ours
    reads a variable and assigns slower: no wait in it to take back), `X=1.1` 4.0%. 171 bytes (16,080, the code
    ending at `$BFC2`); by module: `fp.inc` +57, `fpconv.inc` +67, `mathfn.inc`
    +24, `expr.inc` +13, `flow.inc` +6, `strfunc.inc` +5, `cassette.inc` +3, `program.inc` -4, `interp.inc` 0. Open, for bb11: whether a 0 at a number's end costs less than one inside it (`X=10`,
    `X=100`, `X=1000`, `X=1001`, `X=10001`), which would let `IF I<1000` and `X=105` both sit closer; a digit's cost by
    its own value alone (`X=12`, `X=13`, `X=14`, `X=18`, `X=19`); a place's quotient by its bits (`X=2.5`, `X=1.5`,
    `X=1.1`, `X=1.3`, `X=3.7`); `X=I+Y` with Y's exponent 1 to 30 below I's (the addition's alignment, which ours does
    not model); `OR` alone (`X=I OR 1`, `X=I OR 32767`); a variable read and an assignment (`X=Y` with 1, 5 and 20
    variables before X and Y, `PRINT` against `X=`); `MOTOR ON` timed from a field's start to the motor's run; and
    `SKIPF`'s end, from the motor stopping to the screen settling on `OK` (in bb8 `cas-cloadm2` ours takes about 25
    fields more there than the original, most of loop B's 23, so that span sits at its 1% bound: estimated from the
    top-row flags, not measured).
    Open, for bb12: bb8 `rnd-seq` recorded again (its case changed after the record); `cas-ascii-save`'s echo (the
    original shows `A$="Z":GOTO 10` twice before a clear, ours once: when does it echo a line?); where `PLAY` stops
    (the original leaves the DAC at the level of the write it stopped after, any of the four of a period, and the next
    sound starts from it: bb10 `snd-play-dac` shows 46, 62, 31 and 0 after four notes; ours writes the volume's high
    level at the end [OWN, from bb2], so a note's length to the cycle and the level left after it are wanted:
    `T255L255A` to `L1A` and `PRINT PEEK(65312)` straight after, with the sound off); and the smallest numbers
    printed: the original prints the bytes 1,89,199,220,238 as `5.00000001E-39` where the steps used at the time gave `5E-39`, and
    no scaling of steps of 10^s from below 10^-t then by 10 gives that with `.333333333` and `rnd-seq`'s
    `.903043481` too, so a product at the smallest exponent may round as ours does not: `R=X*1E9` and `X*10`
    stored and their five bytes read, for X of exponent byte 1, 2 and 3. bb12 (2026-11-27) recorded these
    (`rnd-seq`, `cas-echo-1` to `-4`, `snd-play-stop`, `num-small-mul`) with `time-loopb` and `cas-cload-clear`.
    Open, for bb13 (on a checkout that holds CLOADM 0.4.1, `e96a115`): bb10 `stmt-printer` and bb6 `famous-pokes`
    recorded again on an emulator whose PIA 1 PB0 is the printer's BUSY (ready, as 0.4.1 has it; it read as the
    6551's idle receive data, busy, so their waits for a printer came from that: every round so far ran before the
    fix, bb10 at `faa2087`, bb11 at `5a71788`). If the original then prints to the printer after `POKE 111,254`,
    ours printing on the screen becomes a difference on a well-known POKE, to be decided with its byte cost. And
    the echo: none of bb12's `cas-echo-1` to `-4` shows `A$="Z":GOTO 10` twice, so it hangs on something they lack
    (in bb10 the line sat at rows 8-9 of a fuller screen). Closed by bb13b `cas-echo-5`: not a behaviour of the ROM.
    The harness keeps the screen as it was at the last field before a clear, and a field that ends while the screen
    is moved up a row holds a row twice; the original's pictures show that in 13 of 48 passes and ours in 11, at
    varying rows. The same record times the passes: ours about 0.8 field (4.6%) faster, which bb13c `time-screen`
    takes apart.
    At that revision bb8 `cas-cloadm2` matched. At `68adda4f` runs 3 and 4 were late again (1,981.96 and
    2,069.81 fields). Section 12 gives the current replay. In bb2 `snd-sound`,
    `SOUND 200,4` then differed: it starts about 400 cycles later in its field (the two numbers' conversion waits), so
    its length, counted in fields, comes out a field longer and without the original's short first period (a phase,
    as `snd-play-length`'s above).
* **The budget, and a size pass that keeps every cycle** [OWN]. `node tools/basic-size.js` gives three figures:
  occupied (the bytes the build lays down, the 14 of the vectors included), reserved (the published entry points,
  `$8006-$8029` and `$A000-$A00D`, 50: never counted free; section 3) and free (only the gap between `ROMEND` and
  `$BFF0`). Before this pass 16,102 occupied, the code ending at `$BFD8`, 24 free; after it 16,100, `$BFD6`, 26 free
  (with `$8000-$80FF` then all reserved). With only the published entry points kept: 16,123 occupied (the seven
  jumps' 21 bytes and `$A000`'s 2 included), the code ending at `$BF0E`, 226 free; with `EDIT`, 16,329, `$BFDC`,
  20 free. Its routines run from a
  label to the next or to their module's end, a label that emits no bytes counting (`tests/basic-size.test.js`; it
  once gave `play.inc`'s last label, `PLD5`, `tokens.inc`'s 611 bytes). The pass changed no cycle on any path, errors
  included, nor the cycle of any write to the screen or the PIAs (every black-box case's writes, stamped with their
  cycle, are the same before and after): `CRBLK` calls `CMSTD` with `BSR` and its three callers call it with `LBSR`
  (9 + 7 cycles, as 8 + 8: the cycle is given back before the call, so nothing inside it moves); `FOUT` sets U first
  and stores the sign through it (`STA -1,U`, the 5 cycles of the extended store, a byte less). A short call's cycle
  given back after it is not enough: `CLDONE`'s `CASOFF` by `BSR` and `RNEND` by `LBRA` kept the path's 12 cycles
  but stopped the motor a cycle sooner, so it was not kept. What was measured and not taken, on this basis: moving a
  two-byte call's slot to another routine (`COMMA` for `PRTSTR`, `LPAREN` for `MOVMF`) can never keep the cycles,
  since a call through a slot takes 11 (`JSR <`, 7, then the slot's `JMP`, 4) against `JSR`'s 8: the routine that
  gains the slot is 3 slower at every call and none of its entries can be made 3 cycles shorter. The other calls a
  short branch reaches (`CHKSP`, `CPYSS`, `ROUND` in `FADD`, `CQUIET` in `CFNAME`, both `CASOFF`s, `FCMPP` in
  `FOUT`, `PRINT USING`'s `LBLE`) have no same-size cycle to give back before the call on every path into it. `CPYXU`
  moved beside its four `fpconv.inc` callers saves 4 bytes gross and needs a byte of padding at each; a `JSR` and
  `RTS` made a `JMP` is 9 cycles faster and leaves the callee a different stack.
* **`EDIT`** ([BB] bb10 `stmt-edit`, section 11 row 70; `edit.inc`, a module of its own after `$A000`, so the
  routine at `$A000` that the table of published calls goes before stays there) took 206 bytes: 16,329, the code
  ending at `$BFDC`, 20 bytes below the vectors. The line is spelt out by `LSTLIN` itself, its output sent into the line buffer
  by pointing the two-byte call `ZCHROUT` at a store for that one call, so no `LIST` code was added or slowed; the
  count lives in B, which `KEYWT` keeps; ENTER hands the line to the main loop where a typed line goes (`MAINLN`, which
  now sets `CURLIN` to `$FFFF` after the line is typed instead of before: nothing reads it during the wait).
* **A size pass** (2026-11-28, from a review of the source for bytes) took 69 bytes: 16,260, the code ending at
  `$BF96`, 89 bytes below the vectors. Tails shared (`GIVB` for a function's byte result, `PULMK` and `FREMK` for a
  string made, `FOCP` in `FOUT`, `DEFSTO` for `DEFUSR` and `TIMER =`, `PRSEMI` inside `PRINT`'s comma path behind a
  `CMPX #`); a test dropped where the flags were already set (`CLSST` on the statement's entry, `KW0`'s carry from a
  compare, `GETITM`'s from `NEGA`, `USCHR`'s `CLRA`); a flag that is 0 there set with `INC` (`JMPFLG`, `VARCRE`,
  `DIMFLG`); `CRUNCH`'s `?` and quoted strings through `CRCOPY`; the error's two letters through `PRTN`; `RUN` into
  `CLEAR`'s end (`CL3`). `RESTOR` (beside `CLRVAR`) and `DRSCAL` (in `gfx.inc`), 18 bytes, moved below `$A000` so
  that a routine still starts there. No recorded loop got faster than the original's: `GSDLY` 53 keeps 500 `GOSUB`s at
  83 fields; `cas-cloadm2`'s B 2,416 against at most 2,419.96. Then 8 bytes more: an `IF` that is false with no
  `ELSE` ends through `REM`'s scan (`JMP REM1`, 4 cycles more on that path; X is already on the line's 0), and
  `MSSTR` (into `strfunc.inc`) and `ABS` (into `fp.inc`) change sides of `$A000` so a routine still starts there:
  16,252, the code ending at `$BF8E`, 97 free; `cas-cloadm2`'s B 2,417. Then 5 more: `BRKTST`'s two ways out share
  the columns' restore (`BRKX`; the same cycles with BREAK up, the `$FF` to the columns 3 cycles later), and
  `FZERO` (into `mathfn.inc`) and `UNIMPL` (into `fp.inc`) change sides of `$A000`: 16,247, `$BF89`, 102 free.
  Then 29 more: the three two-byte calls above (35 calls); the 9 direct-page bytes they take come from moving `GCOLB`
  (to `FONINE`'s unused neighbour), `FORVAR`, `DRANG` and `DRSCL` (after `TEMPPT`) and `GXY` (the 4 free bytes after
  `KEYDLY`). `RESTOR` and `UNIMPL` go back to their modules and `MOVFM` (into `mathfn.inc`) comes below `$A000`:
  16,218, `$BF6C`, 131 free; `cas-cloadm2`'s B 2,417.
* **The functions' argument, after `LLIST`** [OWN]: `EVFUNC` sends `SGN` to `PEEK` (the first 13 function tokens)
  through `FNARGN`, the handler's address pushed for its return, so the 13 handlers lose their `JSR <ZFNARGN` (`INT`
  and `SIN` are `FINT` and `FSIN` themselves); a `BRN` keeps every function's call at the cycles it took (`LDX A,X`
  is 3 fewer than `TFR`, `ABX` and `LDX ,X`), `INT` and `SIN` 3 fewer for the `BRA` they lose. `RESTOR` and
  `E10INC`-`E10ADJ` (into `mathfn.inc`) and `PLAY`'s note table with `PLINIT` (beside `CLRVAR`) come below `$A000`,
  `PEEK` (into `printer.inc`) goes above it: 21 bytes, 16,313, the code ending at `$BFC3`, 45 free; every recorded
  loop as before but `INT(1E9+.5)` a field faster (+2 on the original) and `cas-cloadm2`'s B 2,418 (above).
* **`LLIST` and `PRINT #-2`** (`printer.inc`, after `$A000`; `PRTOFF` in the 6 bytes at `$8000`) took 116 bytes:
  16,334, the code ending at `$BFD8`, 24 bytes below the vectors. `PRTDEV` reads the device as an expression
  (`DEVAR0`), as for -1, so `PRINT #D` with `D=-2` prints too; any device but -1 and -2 is `?DN ERROR`. The
  printer keeps its own column, `PCOL` (`$0114`, counted by `PRTOUT`, one byte: after 256 characters with no carriage
  return it counts from 0 again): PRINT's comma and `TAB(` and LIST's line end read it through `COLMN` while
  `DEVNUM` is 254, the screen's column anywhere else (the screen's made a comma after `PRINT "XYZ";` loop for ever)
  [OWN]. `DEVNUM` 254 sends `CHROUT`'s output to `PRTOUT`, so a `POKE 111,254` prints on the printer as the
  original's does [BB bb13a famous-pokes] (8 bytes, with the screen's waits below). `NEWLIN` (READY and ERROR) ends the printer's output through `PRTEND`: the
  output back on the screen and `DEVNUM` 0, after a BREAK in `LLIST` too. `DRSCAL` goes back to `draw.inc`, so that
  `SCRNST` starts at `$A000` again.
* **A size pass from outside, after `LOG`** (three patches, 2026-11-28) [OWN]: `LINE`'s clipped lines rasterised
  with byte deltas and steps (32 bytes); `GET` and `PUT` rectangles sized in bits minus one, the editor moved beside
  the I/O module so `EDPUT` and `PRTOUT` stay on different pages (27); `PRINT USING`'s field scan kept in registers
  (41): 100 bytes, 16,219, the code ending at `$BF65`, 139 free. No recorded loop changes but `cas-cloadm2`'s B, a
  field to 2,419 against at most 2,419.96 (its RAM scan, above); every recorded loop is still at or above the
  original's. **Speed differences no record covers yet:** these three are faster than before, and nothing recorded
  times them on the original: a `LINE`'s rasterising (PMODE 4, (0,0)-(255,0) 21,433 to 18,828 cycles, the diagonal to
  (255,191) 28,309 to 23,603, the `PLOT` of each pixel as it was), `GET` and `PUT`'s rectangle set-up (243 to 185
  cycles for a full-width `PUT`, 289 to 233 for a coarse `GET` with reversed rows; the copying itself as it was) and
  `PRINT USING`'s scan of a numeric field (`#` 429 to 141 cycles, `###.##` 827 to 354; the number's conversion as
  it was). Each is to be timed on the original before the freeze holds it.
* **The screen's waits** [BB bb13c time-screen; OWN for where]: the original's `CLS` statement takes about 2,390
  cycles more than ours did (300 of them 118 fields against 70) and its move of the screen up a row about 50 more
  (115 against 114); `CLSST` waits 2,760 cycles first (the statement only: `CLOAD`'s clear and the CLEAR key are timed
  apart and were not faster), and `SCROLL` 57 more. With `CHROUT`'s test for the printer (5 cycles a character) every
  loop of `time-screen` is the original's or slower: 18, 136, 374, 301, 155, 133 fields against 18, 136, 287, 294,
  155, 133. Open: 32 letters printed take about 30% longer than the original's (a character's own cost), and bb13b
  `cas-echo-5`'s passes were still about 2% faster than the original's (599 fields against 613: printing a number
  of one digit, which bb14 `time-print-num` timed; see "Printing a number" below). 23 bytes with `POKE 111,254`'s path: 16,220, 138 free
  (`RSTTMP` and `FSQR` go above `$A000`, so that `SCRNST` starts there again).
* **`LIST` and `LLIST` end the line** [BB bb13c stmt-list-end]: on the original `LIST:PRINT 1` prints no 1 and a
  program's `10 LIST:PRINT 2` runs neither 2 nor line 20 after it; `LLIST` the same (its printer bytes the listing
  alone). Ours' `LIST` now ends through `READY`, as its BREAK did (`LLIST` with it, `READY` ending the printer's
  output): 1 byte fewer. bb13a `stmt-printer`'s `TIMER=0:PRINT #-2,"0123456789":PRINT TIMER`, 1 field on the
  original and 0 on ours, is the original's now ("The printer's speed" below).
* **`EDIT`'s full set** [BB bb11 `stmt-edit2`, `stmt-edit3`; bb12 `stmt-edit4` to `stmt-edit4e`; bb13c `stmt-edit5`]:
  I, nC, nS c, nK c, A, E and Q, LEFT and SHIFT with the up arrow in insertion, `?SN ERROR` for anything after the
  number, and the empty line under the first copy of a line of 32 characters (the first copy is now printed from the
  line buffer, always with its carriage return; `LIST`'s line end is as it was). The commands are found in a table
  and called, each returning for the next. 132 bytes: 16,351, 7 free. Every `EDIT` record (bb6, bb10 to bb13c, ten
  cases) is identical on ours; every recorded loop is as before (`cas-cloadm2`'s B 2,418). bb15 `stmt-edit6`: after
  `PRINT "XY";` the original prints the first copy after XY on that row (ours went to the next line first); ours now
  does too, and drops the carriage return `LSTLIN` ends the spelt-out line with off column 0, so the line edited
  holds none (5 bytes: all sixteen `EDIT` records, bb15's six with them, are identical). With `NEWLIN` gone, `EDIT`
  sets `DEVNUM` to 0 itself, so that after a `POKE 111,254` its copies are on the screen as before [OWN; no record]
  (2 bytes: 16,303, 55 free).
* **Formats of 128 characters and more** [BB bb14 `using-long-format`]: on the original a format of 126 to 131
  characters prints its letters, the field and the value and returns to OK; ours read the format with a signed
  byte index (`LDA B,X` in `USCHR`, `LDA B,U` in the field scan), so from the 128th character it read before the
  format: the digit in the wrong place, then `?FC ERROR`. Both now index with D, A cleared (`LDA D,X`, `LDA D,U`),
  and `UNCHAR` returns through one `RTS` with A cleared first (its callers test A, not the flags): 0 bytes, about 5
  cycles more a format character. `using-long-format` and `using-star-dollar` are identical on ours.
* **Printing a number** [BB bb14 time-print-num]: 300 passes of CLS and `PRINT N;` (and `PRINT N`), the original's
  against ours, for N = 5: 300 (312 with the new line) against 281 (294 with it); 55: 292 (304 with it) against 292 (304 with it); 555: 296
  (307 with it) against 310 (322 with it); 5555: 288 (299 with it) against 323 (335 with it); -5 as 5; `PRINT` alone 155 against 155. The original's cost hardly
  changes with the digits, ours grows by about 1,000 cycles a digit. `PRINT` now waits 1,170 cycles after a number
  of one digit and its sign (`LDX #145` into `DELAYX`, the printed text 2 characters), so that it is no faster: 301
  (314 with the new line). Three and four digits stay slower than the original's (5% and 12%; open, a faster digit loop would cost
  bytes). `FOUT` itself is not changed, so `STR$` keeps the wait its records sized (`FOIDLY`). bb13b `cas-echo-5`
  (`PRINT I` with a carriage return, the screen moving up) goes from 601 fields to 630 from its first `END` to its
  last clear, against the original's 613: slower now by 2.8%, the wait sized for `PRINT 5;` being longer than such
  a print needs (its transcript is identical, its clears' times not). 11 bytes, and `E10INC`, `E10DEC` and `E10ADJ` go back to `fpconv.inc` above `$A000`, so that
  the code below the published call table still ends there: 16,277, 81 free.
* **A whole number's wait by its size** [BB bb14 time-print-num, bb13c time-ops and time-screen, ram-pointers2, bb10
  scr-prompt-idle]: `FOUT`'s fixed wait for a whole number (`FOIDLY`, 625 steps of 8 cycles) and `PRINT`'s for one
  digit give way to one wait that shrinks as the number grows: 7 x (`FOPAD` - `FOSLP` x the exponent byte) cycles,
  5861 and 38, counted up to 0 (none from 2^26 up), as the original's time hardly changes with the digits and ours
  grows by about 1,000 cycles a digit. Ours against the original's, in fields: `PRINT N;` for 5, 55, 555, 5555 and
  -5, 302, 299, 298, 299, 301 against 300, 292, 296, 288, 300 (`PRINT N` 314, 311, 311, 311, 314 against 312, 304,
  307, 299, 312), so 555 and 5555 are within 4% where they were 5 and 12% slower; `STR$(I)` 289 and `LEN(STR$(I))`
  314 against 285 and 314, `PRINT I;` 301 against 294, ram-pointers2's `STR$(I)` 176 against 174 (its bound +2).
  The base and the slope have almost no room: `LEN(STR$(I))` is the original's own count, ram-pointers2's `STR$`
  its ceiling, and bb10 `scr-prompt-idle`'s cursor blink (whose phase the numbers it prints set) identical only in
  bands of four or five steps of the base; at slope 40, which the bb14 counts alone allowed, no base held all three.
  A later change to printing a number, or to `STR$`, must look at these three first. bb13b `cas-echo-5`'s clears
  (`PRINT I` for 1 to 15) span 660 fields against the original's 624 (5.8% slower; 641 before; measured by no test).
  3 bytes fewer: 12 fewer below `$A000` in `PRINT`, so `RESTOR` goes back beside `CLRVAR` and `EXEC` and `UNIMPL` go
  to `io.inc` above it, so that a routine still starts there: 16,317, 41 free. Every record keeps its verdict;
  cas-cloadm2's loop B is 2416 fields (2419 before).
* **`LINE INPUT`'s long lines** [OWN]: it measured the line it takes with a signed byte index (`TST B,X` in
  `LNI2`), so a reply typed at the keyboard of 129 characters and more came back 128 long, and a longer record from
  the cassette came back wrong (200 characters as 198) or, with a nonzero byte 128 below the line, not at all. It
  now indexes with D, A cleared (`TST D,X`): keyboard replies of 127 to 249 characters and cassette records of 200
  and 240 come back whole (`tests/basic-line-input.test.js`). 1 byte, above `$A000`: 16,318, 40 free.
* **The printer's speed** [BB bb14 time-printer]: 300 bytes through `PRINT #-2` (ten lines of 29 letters and a
  carriage return) take 6 fields on the original, 4 on ours, the empty loop 1 on both: a byte about 120 cycles
  slower there. `PRTOUT` now waits 122 cycles after each byte (`LDB #24`, `DECB`, `BNE`): 6 fields, and bb13a
  `stmt-printer` is identical. 5 bytes (above `$A000`): 16,282, 76 free. `LLIST 1-9` (nine lines of 28 bytes and
  a carriage return, 261 bytes) and the `PRINT TIMER` typed after it count 82 fields there, 80 here with that wait
  alone: `LSTLIN` waits 6,640 cycles more at the end of each line on the printer (830 passes, the middle of the 720 to
  950 that give 82 since the tokenizer's change made the typed `PRINT TIMER` quicker; 4,750 before it) (`DEVNUM` negative there; the tape
  ends at `LSDLY` before it, the screen not at all; any other negative `DEVNUM`, which only a `POKE` makes, waits
  too [OWN]), 82 fields. 11 bytes below `$A000`, and `LINE` (its statement
  entry, through the token table only) goes back to `io.inc` above it: 16,293, 65 free. `time-printer` is
  identical on ours.
* **`RENUM`'s errors** [BB bb15 `renum-errors`, `renum-wrap`]: a reference of 64000 or more is `?SN ERROR` on the
  original, the program unchanged (ours wrapped it: `GOTO 65541` became `GOTO 10`); ours now applies `LINGET`'s
  test to each reference's digits. A last new number past 65535 is `?FC ERROR` there (ours gave `MUL16`'s `?OM
  ERROR`); ours now works it out by additions, each checked for a carry, in place of the product. 3 bytes, and `ABS`
  goes above `$A000` (to `fp.inc`) so that the code below the published call table still ends there: 16,301, 57
  free. `renum`, `renum-errors` and `renum-wrap` are identical on ours.
* **`RENUM` checks before it changes** [OWN] (section 10 item 15): the reference scanner runs twice. The first pass
  changes nothing: it reads every reference (`?SN ERROR` for 64000 and more), makes each matched one's new digits as
  the rewrite will, and carries the end the program would have (`RNTOP`, two of `PRINT USING`'s bytes), checked by
  `ROOMCK` at each growth at the rewrite's own stack depth, so an `?OM ERROR` comes where the rewrite would have
  raised it, at the largest the program gets and not only at its end; the second pass rewrites, with no check of
  its own. `RNTOP`'s high byte, nonzero while it holds an address, tells the passes apart. A reference's old digits
  are counted unsigned and the change in length is 16-bit (-254 to 4): with more than 127 digits (leading zeros)
  ours moved the text by a wrong signed amount (130 zeros made a program of junk lines, 196 hung it). 30 bytes
  below `$A000`, and `RESTOR` goes to `io.inc` beside `READ`, above it, so that the code below the published call
  table still ends there: 16,320, 38 free (after a third size pass of 60 bytes). `renum`, `renum-errors` and
  `renum-wrap` stay identical; `RENUM` takes about twice as long, which no record times.
* **Running it:** `m.setRoms({ basic: rom, basic64: null })` on a `dragon64` machine (Node), or
  `node tools/build-basic.js --out /tmp/d64_1.rom` then `node cli/cloadm.js --roms /tmp/d64_1.rom --type 'PRINT 2+2\n' --screen`.

* **Keyboard matrix size pass** [OWN]. For the selected contact (row times eight plus column), a range gives
  two XOR masks. The SHIFT input indexes them directly because the two planes are $40 bytes apart. The range
  search replaces pairs of 5- and 3-cycle instructions in the debounce countdown, preserving interrupt sampling
  boundaries and the cycle of each PIA access (`tests/basic-key-strobe.test.js` holds KEYIN's cycles and each PIA access to
  them). After this pass alone the ROM occupied 16,293 bytes, with 61 free at $BFB3-$BFEF (72 after the next).
  U32DEC (62 bytes) and POKE (13) exchanged sides of the published table to leave its boundary exact.
* **Shared instruction tails** [OWN]. REM and DATA share a text-pointer store and return. NEXT shares its indirect
  return, the expression parser shares its syntax-error jump, and LIST and RENUM each share an RTS. The same
  short branch reaches the same instructions on each path. This recovers another 11 bytes below $A000.
  PRTOFF (6 bytes) and CHRSCN (5) move below the table, leaving 72 bytes free at $BFA8-$BFEF.
* **Size pass 5, part B** [OWN]. `PAINT` scans in its mode's own coordinates (36 bytes), `PRINT USING` keeps the
  field width its parser found and puts the sign and the currency into the buffer it already has (51), and `DRAW`
  reads both components of a direction from one table (19). Helpers that nothing runs on into move into the space
  freed before the fixed entries, so a routine still starts at `$A000` and `$BA77` and `$BBE5` keep their places.
  The rest is held as `GFXROOM` (`d64basic.asm`, after `paint.inc`): bytes left `$FF` so that a routine there can
  grow without moving the operands of the published cassette jumps: 20 bytes after `DRAW`'s change, 15 at `$A455`
  once `PAINT`'s bulk pass over uniform bytes took 5 (the end of this pass), and 5 once `PAINT`'s timing against bb18
  (and bb18b's isolated statements) took 10 more. Now 16,325 bytes occupied: 25 free at `$BFD7-$BFEF` and 5 held in `GFXROOM` at `$A45F-$A463`, 30 in all
  (`node tools/basic-size.js` counts the tail only). `FORDEC`'s speed, the decimal scaling's single-place steps, is
  our own [OWN]: no record holds it (section 5).
* **Eight bytes that keep every cycle** [OWN]. `EXP2TAB` (generated by `tools/basic-consts.js`) now comes after
  `FPCON`'s block, `FPM1` and `FPHALF`, and leaves out its last coefficient, 1: `POLY` reads it as `POWTAB`'s first
  entry (`FPONE`), which follows (5 bytes; `K_M1`, `K_HALF` and `K_ONE` are now 20, 21 and 29, inside `FPRUN`'s
  five-bit index). `KEYIN`'s `CMPA #0` and `LDB #0` become `TSTA` and `CLRB` (the same cycles; the flags that differ
  are not read). `SKCOPY` calls `CPYSS` with `BSR` and gives the cycle back with a five-bit offset (`LDB <<0,X`).
  `PNENDS` moves below `$A000` beside `LOGADD` (its `BMI` to `LOGADD`'s `RTS`), and `LOGONE` to the end, so the eight
  bytes reach the tail: 16,336 occupied, 16 free; every recorded case's result byte for byte as before.
* **Size pass 6, with the machine-code interface** [OWN]. The RAM hooks, the six RAM interrupt vectors and the
  filled `$A000` table (section 15) took their bytes; these reductions gave them back (every recorded case as
  before but one `PAINT` timing, bb18b `paint-iso-comb`, 101 to 102 fields, within its bound):
  * `PRINT USING`'s decimal scales made on demand instead of a table: `POWTAB` keeps 1, 10, 1E8 and 1E9 (41 bytes);
  * the signed `PRINT USING` field counted once, complete (21);
  * the scientific field's precision kept across `FOUT` (13);
  * one scanner for the temporary and the array string descriptors in the garbage collection (5);
  * a numeric 0 and the 8.8 one shared with data already in the ROM (6);
  * `RENUM`'s separator advances shared (5), and one advance per space (1);
  * `DEF FN`'s parameter saved and restored with register lists (16);
  * `PRINT USING`'s field operations trimmed (12);
  * helpers placed around the published entries so the code ends at `$BFD0` (0).
  16,329 bytes occupied, 32 free at `$BFD0-$BFEF`, three `$FF` before each pinned entry. The empty loop of
  `time-math2` subsequently came within its timing bound (section 15).
* **Size pass 7** [OWN]. 87 bytes: entry points shared by callers that each fetched the next character or cleared
  a flag first (`EVNOT0`, `EVNEG0`, `EVPWR0`, `EVADR0`, `PTRGT0`, `FNNAM0`, `FRECUR`, `PRTNF`, `NEWLN0`, `FGOPT`,
  `FOUT9`, `CWLEAD1`), a `BRN` or `CMPX #` opcode in place of a short branch over one or two bytes, and routines
  moved so that `$A000` and the pinned entries keep their places. 106 bytes were free at `$BF86-$BFEF` after it, and
  `$BFF0-$BFF1` stays free for the 6309's trap vector (section 3). Every recorded case gives the same record; the
  four that read the ROM's addresses out of RAM (`cas-cloadm2`, `ram-pointers2`, `time-loopb`, `time-ops`) are
  compared with the addresses translated (`tests/basic/replay-relocation.js`). Some paths changed their cycle
  counts, and only the recorded timing cases stand for them: a skip opcode in place of a `BRA` costs one cycle more
  in `CHRS1` (each lower-case character on the screen), `STOPIN`, `RNW1` (each line below `RENUM`'s cut) and
  `POINT`'s zero result; `SGXY` is 7 cycles faster (`SET`, `RESET`, `POINT`), `SET` 2 more, `CHR$` 8, `BLKIN` (the
  published `$A006`) 3 and `CSAVEM` 1. `KW2`'s four-cycle filler is `LEAS ,S` instead of `CMPX #0`, the same cycles,
  so `KEYWT` returns with the carry the `$0167` hook left instead of a clear one; no caller reads it, and `KEYWT` is no
  published entry. During `PRINT USING` literal output the `$0179` character hook sees the scanner’s X
  (the format data or its descriptor at end-of-format lookahead). The caller’s X is not preserved across the scan.
* **Graphics timing and `CLEAR`** [BB bb20]. Six graphics loops that ran faster than the original's take its time:
  `CIRCLE`'s short arc, `DRAW`'s repeated scale and `X` substrings, and `PAINT` with border 0 (67 bytes). `CLEAR n,top`
  keeps n bytes of string space when the top expression uses an array (no bytes). 39 bytes were free at `$BFC9-$BFEF`.
  Then a review pass (p10b) took out two shortcuts that let more work run faster: `DRAW`'s `S` paid its cost only
  when the scale repeated, so `DRAW "S2U8S4U8"` took 34 fields to `"S4U8S4U8"`'s 35 (now 36 and 35), and `CIRCLE`'s
  arc setup cost applied only to arcs of 16 chords or fewer, so at r 255 an arc to .28 took 641 fields to .25's 653
  (now 708 and 653; r 150: 643 and 603). Every `S` now pays it, and so does every partial arc (1-63 chords).
  `CIRCLE r 80 to .5` goes from 679 to 693 fields, the original's 676 + 2.5%; the bb20 draw-scale counts stay 25, 24
  and 24. `tests/basic-timing-gfx.test.js` checks both orders, and mutants restoring either shortcut fail it. The
  two guards were 8 bytes, now held in `GFXROOM` (`$A440-$A447`), so that every routine from `DRAW`'s `S` on keeps
  its address and the published tables at `$8006` and `$A000` are unchanged: 16,315 occupied, still 39 free at
  `$BFC9-$BFEF`, 47 in all.
  Five replay rows are the pinned reference's records with reviewed edits to their counts and frames, applied by
  `node tools/basic-replay-shards.js --refresh-records`: the four bb20 rows (`time-gfx-c-arc`, `time-gfx-draw-scale`,
  `time-gfx-draw-x`, `time-gfx-paint`), and `gfx-draw`, whose pictures are unchanged and whose run ends one frame
  later (8,559 to 8,560) now that every `S` pays its cost. Each entry asserts its old counts and frames before it
  replaces them. The manifest's `fidelity` key says so, and `tests/basic-replay-controls.test.js` runs the refresh
  against the pinned reference build and requires the manifest's five digests and its note to be what it gives.
  The `PAINT` border-0 rule (`basic/paint.inc`'s step to `PNOLD` in `d64basic.asm`, its `LDB #34` pass) is calibrated
  on one record in one mode, bb20 `time-gfx-paint`'s `PAINT(128,96),1,0` in `PMODE 4`, and extrapolated to the other
  modes: like the loops listed open in `tests/basic/basic-timing-lib.js` (`OPEN`), it is still to be timed on the
  original there.

* **Quoted RUN without DOS** [BB bb21, `dos-nodisk-load`]. `RUN "NOPE"` reports `?UL ERROR`.
  The same record gives `?SN ERROR` for both `LOAD "NOPE"` and `SAVE "NOPE"`. The replay refresh for
  package 11 item 1 changes only the error after RUN. Moving NEW leaves the normal RUN paths at their
  existing addresses. The image occupies 16,325 bytes, with 29 free at `$BFD3-$BFEF`. The 8 bytes at
  `$A440-$A447` are held for graphics.

* **Size pass 12 (timing correction).** Sharing the `PRINT USING` scanner and taking decimal overflow from the full product in `FIN` frees 54 contiguous bytes over pass 11. The PLAY dispatch table fits beside the CIRCLE and DRAW tables before the fixed cassette entries. The fixed-field scaling routine moves into the tail. The image occupies 16,273 bytes and leaves 83 bytes at `$BF9D-$BFEF`. The direct-mode cycle regression compares each command with the p11 image. The 290 replay records stay identical.
* **Fidelity pass 13, PLAY.** The bb16 recordings distinguish octave steps (`O+`, `O-`) from doubling and halving the octave number (`O>`, `O<`). The same arrows after `T` scale tempo. A bare arrow or an accidental outside the octave gives `?FC ERROR`. A missing substring terminator releases the sound gate. At T4 L4 the recorded double-dotted D and A take 32 fields apiece. The first DAC level can still differ. The image leaves 7 bytes at `$BFE9-$BFEF` plus the separate graphics reserve.


* **Size pass 14.** EXEC and PLAY share the jump to the function-call error. PLAY stores the pitch grid and the grid minus the period offset together. The octave shift loop also accounts for the seven setup cycles per octave. An invalid accidental takes 29, 429, 829, 1,229 and 29 uninterrupted E cycles from `PYBAD` to `PFC` in octaves 1 through 5. The image occupies 16,337 bytes. In test builds, if padding a fixed entry would newly write the HD6309 trap word, the builder keeps that routine at its existing tail fallback and still checks the trap word on the assembled image.

* **Size pass 15.** String moves and floating-point register moves now use the same eight-byte forward copy loop. The cold-start delay fits into the old string copy site. Moving complete routines around the fixed tables and sharing cassette and numeric exits leaves 35 contiguous bytes at `$BFCD-$BFEF`. Four are held in reserve. The image occupies 16,322 bytes. The PLAY dispatcher retains its seven three-byte rows. A two-byte representation preserved command and device timing but moved foreground stack writes when interrupted.

* **Size pass 17.** The game IRQ and FIRQ entries have production build guards. Sharing two table bytes with the packed numeric zero, two more with instruction opcodes, and several existing returns and error jumps frees space for whole routines to move. The shorter keyboard comparison and floating-point increment keep their instruction times. Twelve fewer bytes are occupied, eleven of them at the tail.

* **The CLOADM gap setting.** A machine-code file loaded over `$012E` used to replace the gap flag the reader was using, so a continuous tape loaded at `$0100` stopped the motor after its first block and ended in `?IO ERROR`. CLOADM now reads the flag once, before the first data byte, and calls the block reader from one of two return sites (`CMTAG0R` for a continuous file, `CMTAG1R` for a gapped one). The reader takes the setting from bit 7 of its saved return address's low byte, and `CLDATA` tells a program load (`CLBASR`) from CLOADM by bit 0 of the return page, so writing `CLDBAS` during a CLOADM no longer turns it into a program load. The production build checks the three return-address tags. The 14 bytes come from shorter local code in DRAW, GET/PUT, PRINT USING, `BRKTST`, `CHRTAP` and the floating-point sign compare, with no change in cycles. DRAW's ten direction bytes are now bytes of the cassette code before `CFILL` (`DRVEC`), which the build checks by sign. The image occupies 16,349 bytes. `tests/basic-cassette-low-page.test.js` loads three-block CSAVEM tapes at `$0100` with `$00`, `$B4` and `$FF` at `$012E`.

* **Fidelity pass 18.** The gapped CLOADM regression loads two data blocks over `$012E` with values `$00`, `$B4` and `$FF`. It checks the loaded bytes and observes the motor relay after each block. The production-check test applies edits to the same layout and checks as a release assembly, including the four fixed entries, the cassette return-address tags and the ten DRAW direction signs.

* **Size pass 18.** Sharing a return and three table bytes, using the note-table pointer for a two-byte call to MSGET, and initializing the fraction mask with DECA recover six occupied bytes. Five extend the tail. Together with the two bytes previously free after the character-fetch return, the sixth makes a three-byte slot at `$83ED` for Fishy Business. DRAW and PUT each read their first table byte from a branch displacement. The production builder checks those two bytes. The relation table ends on the first keyboard range byte.

* **Size and game entries, package 19.** EXP and FOUT each load X with a scale before comparing it. Keeping the scales within a signed five-bit offset of the comparison routine makes five calls one byte shorter at the same eight E cycles. The array-size and stack-room checks share their out-of-memory jump. Its former slot now holds ABS. Together these changes free eight bytes. Reordering whole routines lets Dig-It call JOYIN directly at `$BD52` and places its 15-byte title-beep routine at `$BD41`. The final image occupies 16,350 bytes.

* **Size pass 20.** The zero and overflow exits in floating-point arithmetic now share their respective jumps. The device-number and DRAW range checks branch to existing returns. ATN calls its polynomial evaluator through the coefficient pointer and signed stride already in its registers. LLIST moves from the tail into the floating-point module. The low byte of the final JOYSTK jump is also the first letter of FOR. The production checks verify both uses of that byte and the displacement of the ATN call. Keeping MOVAM at `$B38C` preserves the value seen by a machine-code caller of FPRUN selector 31. The image occupies 16,340 bytes, with eight spendable tail bytes.

* **Size pass 20, second step.** RENUM already loads U with the address of its match callback. A signed five-bit displacement from U reaches its line walker in two bytes and eight E. The simple-variable check reuses the return at the end of the name reader. Moving the 135-byte function spelling table to the lower bank moves those two savings into the tail. The image occupies 16,338 bytes and ten tail bytes are spendable.

* **Shared colour-check return, package 21.** A colour from 0 through 8 branches to the existing byte-copy return. Larger values reach the same function-call error. This frees one byte before COLVAL and leaves every following address in place.

* **PCLS and PCOPY timing, package 21.** For 30 clears in PMODE 4, `PCLS 1` now takes the recorded 162 fields. Default PCLS still takes 211 fields. Packed-zero fills keep the byte-copy path so PAINT retains its measured timings and partial picture when interrupted by BREAK. Nonzero fills store one byte every 15 E cycles. PCOPY transfers a fixed page in 768 words and uses the low byte of the final counter for a short delay. Both 400-copy loops now match the recorded 526 fields. The colour-return byte and the ten tail bytes pay for the two changes. POS and the LINE dispatcher now follow TROFF in the upper bank, and the printer reset routines precede the published table at `$A000`.

* **Shared exits, package 22.** Dragon 64 BASIC frees 15 bytes by sharing returns and error exits and moving POKE. Fourteen are together before the cassette code. The FIRQ and NMI handlers share their return, freeing one byte at `$8168`. Each short conditional branch costs three cycles in either direction. Reversing its condition lets one path fall through and the other reach an existing instruction. RUN and array parsing share syntax errors, and the integer converter shares its positive range check with GETIDX. The expression loops return through the last byte of POKE. Moving POKE puts the savings next to the graphics routines. The size step occupies 16,333 bytes.

* **GET, package 22.** Dragon 64 BASIC speeds up GET without G. The 400 calls on 11 × 11 and 41 × 41 rectangles now take 305 and 630 fields, down from 638 and 4,220. The original measurements are 294 and 620. PUT holds at 592 and 595. The left edge rounds down to a byte boundary. Counting the remaining bits through the right edge and rounding up gives the whole byte count. Exact GET and all PUT actions still use BITCPY. The byte loop and dispatch use the 14 contiguous bytes from the preceding step. Occupancy is 16,347 bytes and the byte at `$8168` remains available.

* **Graphics bit copy, package 25.** BITCPY selects a pair of truth-table bits with the source bit, then selects one
  of the pair with the old destination bit. It advances both masks independently. For the array capacity check,
  the low byte of the bit count minus one gives 0–255, including a 256-bit row. The array pointer stays stacked
  through the error branch. On success the pull discards the product in U before the row loop loads the buffer.
  The faster paths save 17 bytes. GET measures 304 and 629 fields against 294 and 620. PUT measures 573 and 548
  against 559 and 543. The latter now has ceilings of 586 and 570. On a capacity error, scratch byte `$BB` no
  longer holds the rounded byte count. No new RAM is reserved.

* **Shared raster setup, package 25.** LINE and BF now clip and normalize both axes together. Each four-byte
  stack record holds the current coordinate, unsigned distance in native pixels, signed step and smaller endpoint.
  PMODE 4 horizontal and vertical segments call GPIXAD once. The mask wraps across bytes in either direction,
  or X advances one 32-byte row. Other lines use the same tie rule and plot in the caller's direction. BF uses the
  native minima, inclusive counts and PAINT's existing step. The last plot and major-axis sum matter to the next
  statement hook. CIRCLE reads its angle from TMPCNT, retains the sign of the half-turn across the two multiplies,
  and shares the colour store with LINE and DRAW. BF now keeps its left edge on the stack. The old byte store
  used only the first byte of TMPPTR (`$0C`). There is no change to the program or array boundaries.

  All 37 bb19 and bb20 line-family readings have a 5% ceiling and the original floor. The largest relative difference
  is 716 versus 684 fields on the shallow slope. Filled boxes now take 5,305 and 41,737 fields, up from 5,300 and
  41,729. The three-expansion DRAW loop takes 51 instead of 50. PAINT itself is unchanged. In its isolated comb
  case the 30 TIMER differences total 105 instead of 101 because LINE preparation shifts the starting phase.
  The exact replay checks include the displayed timing digits. A separate test reverses only those digits on a copy
  of the machine and recovers all nine preceding pixel hashes.

## 3. Memory map

At the first direct-mode `EXEC`, the table-driven cold start leaves Y = `$0099` (COLDMID) and U = `$0600` (the initial graphics page). Before that table was introduced the values were `$0000` and `$00AB`. Machine code can observe both, including saved copies on the stack.

### ROM (`$8000-$BFFF`)

| Range | Use |
|---|---|
| `$8000-$8005` | a `JMP` to the keyboard poll at `$BBE5`, so that `$8000-$8001` read `$7E $BB`, CROSS-LIB's sign of a Dragon [third-party interface: CROSS-LIB's Dragon detection; otherwise its games scan a CoCo keyboard]; `$8003-$8005` `$FF`. Nothing is published there [DOC] (`PRTOFF`, there before, is in `screen.inc`) |
| `$8006-$8029` | the published entry points, a 3-byte jump each [DOC pp. 4-5]: a `JMP` to our routine where it does what the page says, `$FF` where none of ours does (the table below; `tests/basic-entry.test.js`) |
| `$802A-...` | the modules, in the order of section 4, packed, around the table at `$A000` |
| `$8168` | In the current build, one byte is available between IRQ1 and FIRQSV. |
| `$8169-$8170` | In the current build, FIRQSV acknowledges the cartridge line and returns through NMISRV. |
| `$83ED-$83EF` | In the current build, three unoccupied bytes (`FISHROOM`) can hold a fixed-address jump for Fishy Business. |
| `$84EB` | In the current build, the default EXEC target and empty statements share the return at the end of USEOL. |
| `$85ED-$85EE` | In the current build, `EXSN` jumps through the syntax-error RAM hook here. |
| `$860A` | In the current build, one free byte (`LINROOM`) precedes the line-number reader. |
| `$8750-$87D6` | In the current build, the function keyword spelling table (`KWFUNC`). |
| `$8FAE-$8FBA` | In the current build, POKE shares its last byte with the arithmetic loops. |
| `$9D3C` | In the current build, one free byte lies between the interrupt return and the fixed game IRQ entry. |
| `$9D3D` | The production build checks that the game field IRQ entry, `GAMEIRQ`, stays here. The interrupt targets below give its observable behavior. |
| `$9FF8-$9FFF` | In the current build, PRTEND and PRTOFF reset output to the screen. |
| `$A000-$A00D` | the published indirect calls, a word each [DOC pp. 4-5]: every word filled with one of our routines (the table below; `basic/vectbl.inc`). `tools/build-basic.js` puts it in between two routines, before one that nothing runs on into (the instruction before it an `RTS`, `RTI`, `BRA`, `LBRA`, `JMP` or `PULS` of PC) that starts at `$A000` (`SGN` in the current build), so it costs no byte; the build fails if no routine starts there (code that grows below `$A000` then goes in a module after it, as `EDIT` does). A mutant's build (tests only) puts it before the last such routine below `$A000` that its short branches still reach over and the code still fits after, the bytes between left `$FF`, or goes without it |
| `$A09D-$A224` | LINE, including the straight-line loop at `$A1E7-$A224`. |
| `$A225-$A327` | CIRCLE. PAINT begins at its previous address `$A328`. |
| `GFXROOM` | Bytes left `$FF` immediately after the graphics routines, so that they can change size without moving the published jumps' operands. In the current build, the reservation is 8 bytes at `$A440-$A447`. |
| `$A67D-$A689` | GPRANGE now serves GET and PUT with short calls. |
| `$A750-$A761` | GET without G copies whole bytes. |
| `$A762-$A794` | BITCPY applies the GET or PUT truth table. |
| `$A795-$A79A` | 6 free bytes before GETITM. |
| `$B3B4` | In the current build, one free byte after LLIST keeps the following floating-point routines aligned. |
| `$B468` | In the current build, one free byte lies immediately before the game FIRQ return. |
| `$B469` | The production build checks that the game FIRQ return, `GAMEFIR`, stays here. |
| `$BA77`, `$BA79` | pinned (`basic/clsfill.inc`, placed as `$BBE5` is, below): `CLSDEF`, `LDB #$60`, falling into `CLSB`, `TFR B,A` and `JMP CLSC`: the text screen cleared with B (`$BA79`) or the default (`$BA77`), the cursor home [third-party interface: the CMOC C compiler's Dragon library, `src/stdlib/cls.c:66`, `jsr $BA79 ; takes byte to clear with in B`, and CLS with no argument at `$BA77`; on the original, 512 writes of B to `$0400-$05FF` and `$88-$89` at `$0400` [BB]]. The PLAY pause handler now ends at this entry. |
| `$BBE5` | `KBPOLL` is the pinned `JMP KEYIN` called by Dig-It, StoneRaiderII.asm and the 1983 Blitz type-in. `tests/basic-fixed-entries.test.js` checks the public call. |
| `$BD41-$BD4F` | Dig-It title-beep control entry, `DIGBEEP`. |
| `$BD50-$BD51` | SOUND and JOYSTK share the jump through the function-call error hook. |
| `$BD52` | Dig-It joystick entry, `DIGJOY`, at the start of `JOYIN`. |
| `$BDC5-$BF5C` | In the current build, the statement spellings and statement dispatch table. |
| `$BF5D-$BFD6` | In the current build, BASIC routines and data following the keyword tables. |
| `$BFD7-$BFEB` | In the current build, POS, the LINE dispatcher and ABS end immediately before `ROMEND` at `$BFEC`. |
| `$BFEC-$BFEF` | Four tail bytes are kept free. |
| `$BFF2-$BFFF` | the seven MC6809 hardware vectors (the SAM maps `$FFF2-$FFFF` here [HW]). The preceding word at `$BFF0-$BFF1` is reserved for the HD6309 trap at `$FFF0` on the 6309 CPU options. |

Dig-It calls the two game entries below and installs the two interrupt handlers in its RAM vectors. Fishy Business and Gridrunner load the same interrupt jumps from cassette.

| Fixed address | How the game enters | Measured behavior |
|---|---|---|
| `$9D3D` | IRQ at `$010C` | On a field interrupt, reads `$FF03` then `$FF02`, increments the 16-bit TIMER at `$0112-$0113`, and executes RTI in 77 cycles. With the field flag clear, it reads `$FF03` and returns in 23 cycles. |
| `$B469` | FIRQ at `$010F` | Executes RTI in six cycles on a hardware short frame. The observed game runs never took FIRQ. |
| `$BD41` | JSR, title beep | Reads `$FF01` and writes its value AND `$B7`, then reads `$FF03` and writes its value AND `$F7`. A holds the second result. B, X, Y and DP survive. U ends at `$FF05`. Uses only its stack frame. 56 E cycles, 64 with the caller's JSR. |
| `$BD52` | JSR, joystick sample | JOYIN writes the four axis bytes in order to `$015A-$015D`. The first scan takes 9,280 E and a steady scan takes 1,220 E. One field interrupt through the game vector gives 1,320 E. The original observations were 9,176, 1,216 and 1,316 E respectively. This entry shares BASIC's existing scan and settling delay. |

Cold start still installs the ordinary field and cartridge handlers. The ordinary field handler takes 81 cycles after the RAM vector's jump. The tests run Dig-It's stores at the recorded addresses and CLOADM synthetic vector blocks for the two tape titles.

Cold and warm reset use the same PIA1 port B settings.

| Guest register | Reset value | Observable behavior |
|---|---|---|
| `$FF22` with CRB bit 2 clear (DDRB) | `$F8` | PB3–PB7 are outputs. PB1 is an input, so writing its output latch leaves the speaker level unchanged. |
| `$FF23` (CRB, low six bits) | `$37` | A rising CART edge latches IRQB1 and asserts FIRQ. Reading the port B data register acknowledges it. Holding CART high or lowering it after acknowledgement leaves the flag clear. |

The published entry points ([DOC] Dragon Data Ltd, "Dragon 32 Information for Machine Code Users!" (March 1983), printed pages 4-5; [provenance 69](#11-provenance-log)):

| Address | What the page says | Ours |
|---|---|---|
| `$8006` (and `JSR [$A000]`) | polls the keyboard: A = the key's code, or 0 if no new key | `KEYIN` |
| `$8009` | blinks the cursor when its count reaches 0 | `$FF`: inside `KEYWT` here |
| `$800C` | writes A to the text screen, scrolling if needed; the cursor moves on | `CHRSCN`, `CHROUT`'s screen path: the screen whatever `DEVNUM` says (with 254, nothing to the printer), as on the original [BB 561], every register kept; like anything printed, it shows the text screen again, a picture shown before giving way to it |
| `$800F` | writes A to the printer | `PRTOUT` (it waits while the printer is busy, PIA 1 PB0, as LLIST does) |
| `$8012` | updates the joystick readings in `$015A-$015D` | `$FF`; the same job is `JSR [$A00A]` (`JOYIN`), and `JOYSTK` keeps its readings there too (`JOYV`, `$015A-$015D`) |
| `$8015`, `$8018` | the cassette relay on, off | `RLYON`, `RLYOFF` (the motor alone, the interrupt mask left as it was; `CASON` and `CASOFF` also mask and unmask interrupts). Each writes the whole of PIA 1's control register A (`$3C` or `$34`: CA1's interrupt off, the data register selected) and uses A |
| `$801B` (and `JSR [$A00C]`) | prepares for writing | `$801B`'s jump stays `$FF`; `JSR [$A00C]` is `WRTLDR`: the motor started and the leader written |
| `$801E` | writes the byte in A | `CWBYTE` |
| `$8021` (and `JSR [$A004]`) | prepares for input, bit sync | `$8021`'s jump stays `$FF`; `JSR [$A004]` is `CSRDON`: the motor on, then synchronized on the leader's alternating bits (the rest of the leader left to `BLKIN`) |
| `$8024` | reads the next byte into A | `CRBYTE` |
| `$8027` | reads the next bit into the carry | `CRBIT` |
| `JSR [$A006]` | reads a block: waits for `$3C`, reads into memory at the address at `$7E`, checks the checksum, Z set if it is right | `BLKIN`: the block's type at `$7C`, its length at `$7D` and its data to the address at `$7E`; Z set when the checksum is right, A the type; the motor left as the caller had it |
| `JSR [$A008]` | writes a block | `BLKOUT`: the block described at `$7C-$7F` (type, length, data address), with its checksum and trailing `$55`; the motor left alone |
| `JSR [$A00A]` | not on the page | `JOYIN`: all four joystick axes read into `$015A-$015D`, as `$8012` does on the page |
| `JSR [$A002]` | not on the page | `PUBOUT`, which calls `CHROUT`: A written where output goes (`DEVNUM`, `$6F`: the screen, or with 254 the printer), A, B, X, Y and U kept, as on the original [BB 561]; filled because the CMOC C compiler's Dragon library copies this word and calls through it as its console output (DragonTet) |

Also published, on page 7: `JSR $8B2D` gives the floating-point accumulator as an integer in D and `JMP $8C37`
returns D as `USR`'s value (no address of ours is fixed for them yet), and RAM hooks at `$015E-$01AF`, of which the
recorded traffic (bb24/bb26) identifies `$0167` (output a character) and `$016A` (fetch an input character). Other slots include `$0182` (read a line), `$018B` (evaluate),
`$018E` (the error trap), `$0194` (`RUN`) and `$019A` (the next statement). Ours calls the hooks: section 15, "RAM
hooks and vectors".

P3 has to place code at fixed addresses that ours may already occupy. The plan for that is to keep every module
relocatable (no absolute address inside a module except through a label) so P3 can reorder modules and leave holes
where its entry points go; `tools/build-basic.js` checks for overlap, so a collision fails the build instead of
corrupting the image.

### RAM (our own layout; P3 may move variables to match what programs read)

| Range | Use |
|---|---|
| `$0000-$00FF` | DP is zero. Section 15 lists the externally visible addresses, including the fetch code at `$9F-$AA`, trace flag at `$AF` and USR pointer at `$B0-$B1`. `$B2-$BE` is shared statement workspace. The cassette type, length, counters, checksum and byte occupy `$C7-$CC`, with its leader count at `$8E`. The 17 jump vectors occupy `$CD-$FF`. |
| `$0100-$01D4` | the system RAM block, laid out by `RMB` in `d64basic.asm` (so nothing overlaps; the build fails if it reaches `BLKBUF`): the RAM jump vectors (IRQ, FIRQ, NMI, SWI, SWI2, SWI3), so a program can hook an interrupt [OWN; addresses to align in P3]; `TIMER` at `$0112`; `RND`'s seed at `$0116-$0119`, as on the original ([BB] bb8 `rnd-seq`; `$0114-$0115` unused); the packed FOR step and limit at `$011A-$0123`, the cassette name and flags at `$0124-$012E`, the cold USR table at `$0134-$0147`, the lower-case flag at `$0149`, the temporary string descriptors; the numeric functions' temporaries; the number conversion and `PRINT USING` buffer; it ends at `SYSEND` (`$01D5`), which the build keeps at or below `BLKBUF` |
| `$01DA-$02D8` | `BLKBUF`, the cassette's one block buffer, as on the original ([BB] bb8 `cas-cloadm2`: `CLOADM` leaves the namefile's exec address at 485; `cas-data-errors`: `OPEN "O"` builds its namefile over the last record written): every block read (a namefile, the blocks of a file passed over, a text file's blocks while their lines go in, a data file's records) and the records a data file or `CSAVE ,A` gathers to write; below the line buffer, which a typed `CLOADM` or `SKIPF` is still running from |
| `$02DC-$03D9` | the line input buffer, as on the original ([BB] `ram-pointers2` (2026-11-26)): the typed line from `$02DD` (250 characters + terminator), and the crunched line written over it from `$02DC`, a byte behind (`CRUNCH` reads ahead of where it writes; `'`, two bytes for one, can only close that gap) |
| `$03DA-$03F3` | above the longest line (`LINBUF` + 250, its 0 and `CRUNCH`'s two more) and below the screen: `FOUT`'s nine digits, the keyboard's rollover table, the four `JOYSTK` values and `PLAY`'s octave, length, tempo, volume and dots (extended addresses, as before: no timing changed) |
| `$03F5-$03F8` | INPUT’s reply pointer (`INPPTR`) and the start of its variable list (`INPST`). Each is a word. |
| `$0400-$05FF` | the text screen, 32 x 16 [HW: the SAM's reset display offset] |
| `$0600-$1DFF` | the graphics pages: `PCLEAR n` reserves n 1.5 K pages from `$0600` (1-8; 4 at cold start) and the program follows them |
| `$1E00` | 0 (the byte before the program; after `PCLEAR n`, `$0600 + n x $600`) |
| `$1E01-...` | the program (`TXTTAB`; `$0601 + n x $600` after `PCLEAR n`), then simple variables, then arrays, then free memory |
| `...` | the stack (S), growing down from below the string space |
| string space | `CLEAR` sets its size (default 200 bytes), at the top of RAM up to `$7FFF`; `CLEAR n,top` puts the top of BASIC's memory (`$27-$28`, one past the string space) at top - 1 [BB 532: `CLEAR 200,&H6FFF` leaves `$6FFE`]; a top of 0 or above `$8000` is `?FC ERROR` [OWN] |

That the program starts at `$1E01` and the default string space is 200 bytes is to be confirmed by black-box
results (`MEM` at cold start, open question 3); both are single constants.

### Program, variable and string layouts

* **A program line:** link to the next line (2 bytes, big-endian), line number (2), the crunched text, a 0 byte. Two
  0 bytes (a 0 link) end the program [MBF descriptions of Microsoft BASIC's program format; confirmed by the token
  probe, which reads program memory, section 7].
* **Keyword boundaries** ([BB] bb23). An alphabetic keyword can begin the line or follow any emitted byte
  outside ASCII A–Z. Thus `CINT` stays literal, `INTX` begins with the INT token, and `PRINTINT` gives two
  tokens. Operators and the apostrophe still tokenize after a literal letter. Quotes, remarks and DATA retain
  their own copying rules.
* **A simple variable:** 7 bytes: the name (2 bytes; bit 7 of the second set for a string) and the value: a packed
  5-byte number, or a string descriptor (length, 0, address hi, address lo, 0).
* **An array:** the name (2), its total size (2), the number of dimensions (1), each dimension's size (2 each), then
  the elements (5 bytes each, numbers or descriptors). If the end address overflows, `DIM` reports `?OM ERROR`.
  The proposed end plus 64 must also be strictly below the live stack pointer used by `ROOMCK`.
* **Strings:** in string space, allocated downward; garbage collection compacts live strings when space runs out.

`VARPTR` returns the address of the value, so the descriptor layout is visible to programs; it is checked by a
black-box case (`VARPTR` then `PEEK` of five bytes) and changed to match if it differs.

## 4. Modules

The memory map in section 3 gives addresses for public entries and reserved space.

| File | Purpose |
|---|---|
| `d64basic.asm` | Hardware and RAM definitions, module assembly order and hardware vectors, plus routines placed here for space. |
| `boot.inc` | Cold and warm startup, hardware initialization, RAM vector setup and the field interrupt that advances TIMER. |
| `screen.inc` | Text display, scrolling, screen clearing and character output, plus routines placed here for space. |
| `keyboard.inc` | Keyboard matrix scanning through PIA 0, debounce, SHIFT handling, cursor blink and BREAK polling, plus routines placed here for space [UM, HW]. |
| `lineinput.inc` | Interactive line editing with erase, BREAK and CLEAR, plus routines placed here for space [UM]. |
| `errors.inc` | Error codes, messages, line-number reporting and recovery, plus routines placed here for space [UM]. |
| `interp.inc` | Direct mode, statement execution, program control and return to the prompt, plus routines placed here for space. |
| `program.inc` | Storing, finding, deleting, listing and renumbering program lines, plus routines placed here for space. |
| `crunch.inc` | crunching a typed line to tokens |
| `vars.inc` | Variable lookup, array allocation and subscripting, DIM and assignment, plus routines placed here for space. |
| `expr.inc` | the expression evaluator: precedence, relations, `NOT` / `AND` / `OR`, `&H` / `&O`, function dispatch, type checks, integer conversions and `POKE` |
| `strings.inc` | temporary descriptors, string space allocation and garbage collection, literals, joining, comparison |
| `print.inc` | `PRINT` (`;`, `,`, `TAB(`, `@`), `?`, `PRINT #-1` |
| `flow.inc` | `IF` / `THEN` / `ELSE`, `FOR` / `NEXT`, `ON ... GOTO/GOSUB` |
| `strfunc.inc` | `LEN`, `ASC`, `CHR$`, `LEFT$`, `RIGHT$`, `MID$`, `STR$`, `VAL`, `INSTR`, `STRING$`, `HEX$`, `INKEY$`, `CLEAR` |
| `mathfn.inc` | Numeric functions, polynomial approximations and pseudorandom numbers, plus routines placed here for space. |
| `misc.inc` | `EXEC`, `USR` / `DEF USR`, `DEF FN` / `FN`, `VARPTR`, `MEM`, `POS`, `TIMER` |
| `io.inc` | `READ` / `DATA` / `RESTORE`, `INPUT`, `LINE INPUT` (and from the tape, `#-1`) |
| `using.inc` | `PRINT USING` |
| `fp.inc` | Floating-point arithmetic, comparison, packing, normalization and rounding, plus routines placed here for space. |
| `fpconv.inc` | integers to and from FAC, number to text (`FOUT`) and text to number (`FIN`), the powers of ten, plus routines placed here for space. |
| `statement-tokens.inc`, `kwfunc.inc`, `funcds.inc` | Generated from `tokens.json` for the token equates, spellings and dispatch tables. A keyword table is the words in token order from `$80`, each ending in a letter with bit 7 set: a word's token is its place in the table (a token with no word between two others is one `$FF` byte) |
| `cassette.inc` | `CSAVE` (`,A` for text), `CLOAD`, `CSAVEM`, `CLOADM`, `SKIPF`, `MOTOR`, data files (`OPEN`, `CLOSE`, `EOF`, the tape side of `PRINT #-1` and `INPUT #-1`): reading and writing bits, blocks and files on the tape (section 12), plus routines placed here for space. |
| `gfx.inc` | Graphics pages, modes, colors and pixel access, plus routines placed here for space. [P2, section 3](clean-room-basic-p2.md) |
| `sgfx.inc` | `SET`, `RESET`, `POINT`: semigraphics points on the text screen |
| `line.inc` | `LINE` (`B`, `BF`, `-(x,y)`), the line routine `LINETO` that `DRAW` and `CIRCLE` draw with, the span filler of `BF` and `PAINT` ([clean-room-basic-p2.md](clean-room-basic-p2.md), section 5) |
| `circle.inc` | Drawing CIRCLE as a 64-chord polygon using a quarter-wave sine table. |
| `paint.inc` | `PAINT`: the scan-line seed fill, its seeds on the 6809 stack |
| `mini.inc` | the command-string reader `DRAW` and `PLAY` share: characters, numbers, `=var;`, `X var$;` (P2, section 6) |
| `draw.inc` | DRAW string commands, movement, scaling and plotting, plus routines placed here for space. |
| `getput.inc` | `GET`, `PUT` and their actions |
| `sound.inc` | Sound generation, PIA audio control and joystick sampling, plus routines placed here for space (P2, section 7). |
| `play.inc` | Parsing PLAY strings, maintaining musical settings and scheduling notes and rests, plus routines placed here for space. |
| `edit.inc` | Interactive editing of stored BASIC lines [BB bb10 stmt-edit, bb11–bb13c]. |
| `printer.inc` | Printer routing, handshaking and character output, plus routines placed here for space [BB bb11 stmt-printer2]. |
| `clsfill.inc` | Public screen-clear entries for the default fill and caller-supplied fill byte. |
| `kbpoll.inc` | Public keyboard polling entry. |
| `public.inc` | Public character output and transition to printer output. |
| `vectbl.inc` | Published indirect call table for machine-code clients. |
| `funcds.inc` | Generated function dispatch table. |
| `mathpacked.inc`, `mathscales.inc`, `expmin.inc`, `expmax.inc`, `sinser.inc` | Generated packed constants, polynomial coefficients and range limits for the numeric routines. |

Statements and functions that belong to P2 (graphics, sound, joysticks) exist in the keyword table from the start, so
programs crunch and list correctly, and give `?FC ERROR` (to be decided, open question 6) until P2 implements them.

## 5. Floating point

* **Format** [MBF]: 5 bytes: an exponent byte (excess 128; 0 means the number is 0) and a 32-bit mantissa, most
  significant byte first, normalised so its top bit is 1; that bit is not stored and the sign is kept there instead.
* **Working form:** two unpacked accumulators in the direct page, each an exponent byte, a 4-byte mantissa with the top
  bit explicit, a sign byte, and an extra low byte of guard bits for rounding. Results are rounded to 32 bits when
  packed.
* **Operations:** add and subtract (align by shifting right, guard bits kept), multiply (32 x 32 with the 6809's
  `MUL`, 8 x 8 partial products), divide (restoring shift-and-subtract), compare, normalise, round, int-to-float and
  float-to-int (`INT` floors, `FIX` truncates). Overflow gives `?OV ERROR`, division by zero `?/0 ERROR`,
  underflow gives 0.
* **Reference model:** `tests/basic/fpmodel.js`, a bit-exact JavaScript model of *our* arithmetic written from the
  format description (BigInt mantissas, explicit guard bits and rounding), not from any ROM. The ROM's routines are
  tested against it on thousands of random and edge operands through a test harness that calls the routines
  directly (section 6), so the 6809 code is proved to compute what the model says.
* **Matching the original:** the original's exact rounding cannot be read off anything we are allowed to see, so it
  is matched through black-box results: printed values of chosen expressions (`1/3`, `2/3`, `10/3*3`, `.1+.2`,
  `1E38*10`, `SQR(2)`, the boundaries of nine-digit printing and of E notation, rounding ties, `-0`, very small numbers).
  Where the model and the original differ in an arithmetic result, the model is changed first, then the ROM.
* **Scaling by powers of ten:** to print a nonzero magnitude below 1, multiply by `1E9` once. Then multiply by 10
  until the magnitude reaches `1E8`, or divide by 10 while it is at least `1E9`. Round each operation to the
  nearest 32-bit MBF significand, a half up. Add 0.5 at that precision and truncate to get the digits. A carry
  into the tenth digit advances the decimal exponent. [BB bb15 `num-tiny-print`, bb12 `num-small-mul`, bb8
  `rnd-seq`, bb10 `num-print-big`.] All 151 bb15 values fit. Repeating the large step misses 47, and taking only
  single steps misses the recorded `7.00000002E-37`. The exact-rational simulator is `tests/basic/fout-decimal.js`.
  How fast `FORDEC` takes the single-place steps is our own [OWN]: no record holds it.
  Reading a number scales its digits by one rounded product or quotient by 10 for
  each place of its decimal exponent, as the original does [BB bb9 `rnd-args`, `rnd-neg`: its readings of 1E38, 1E30,
  1E-30, 1.00000001 and .999999999]; `finTen` in `tests/basic/fpmodel.js` states that rule with exact fractions.
  Every other literal of bb10 `num-literal-bytes` (30 from `DATA`, 10 typed) is stored as that rule gives.
* **A 0 keeps a mantissa** [BB bb10 `num-literal-bytes`]: below the smallest number the original stores 2.9E-39 as
  0,124,160,41,60 (the exponent byte 0, the last quotient's mantissa cut to 32 bits) and 1E-39 and 1E-40 as
  0,32,0,0,0 (10's mantissa: the divisor's, left in FAC by a quotient known to be too small before it is worked out,
  and by a 0 divided). Ours does the same: `MOVMF` stores the mantissa whatever the exponent byte, and `FDIV` gives 0
  at once, FAC's mantissa left, when the exponent difference is below 0 (where it is -1 no record decides: below
  0 is our choice, the first value a quotient cannot reach the smallest number from). A product or quotient with a 0
  operand keeps FAC's mantissa too (our inference for the product; the quotient's is the 1E-40 record). `-0`, `0`
  and a sum to 0 are 0,0,0,0,0, as recorded. The value printed is 0 either way.
* **Printing** [UM, BB]: up to nine significant digits, a leading space for a positive number and `-` for a negative
  one, a trailing space after a number in `PRINT`, E notation outside a range (to be pinned by black-box cases:
  `PRINT 1E8, 1E9, .01, .001, 123456789, 1234567890`), the exponent as `E+nn` / `E-nn`.
* **Transcendental functions:** our own polynomial or rational approximations (coefficients we derive and document,
  with their error bounds). The original's coefficients are not visible to us, so `SIN`, `LOG` and the others may
  differ from it in the last printed digit for some arguments. Black-box cases measure how often; the target is the
  same printed value for the cases in the manuals and close agreement elsewhere (open question 4).
  **`SIN`, `COS` and `TAN` work in turns** [BB bb10 `fn-trig-big`, `fn-last-bit`]. The original gives values, not
  `?FC ERROR`, for any argument: 0 from 1E10 on (x / 2 pi past 2^32: no fraction left), a sixteenth of a turn's
  sine at 1E9 (`SIN(1E9)` .707106781), and its low bits show where it rounds: `SIN(.001)` is 82 units below the
  nearest, as v rounded at 1/4's place in turns gives, `SIN(100)` 56 off and `COS(100)` 84 (x / 2 pi rounded at 16's
  place). The steps, which give all 39 of `fn-last-bit`'s `SIN`, `COS` and `TAN` values bit for bit and every
  `fn-trig-big` value: y = x / 2 pi (a quotient, not a product by 1/2 pi: the product misses 9 of the 39), f = y -
  `INT(y)`; f from 1/2 on becomes f - 1/2 with the result's sign changed; then 1/4 - |1/4 - f|, each step rounded;
  then the series. `COS(x)` is `SIN(x + pi/2)`, the sum rounded (so `COS(1E9)` is .923879533 and `COS(-1E9)`
  .707106781). `TAN(x)` is the sine of f over the sine of 1/4 - f (plus 1 when below 0) turns, from the same f, not
  `SIN(x) / COS(x)`: `TAN(1E9)` is 1 and `TAN(100)` 35 units from `SIN(100) / COS(100)`. The series is our own: a
  six-term least-squares fit of sin(2 pi u) / u in u^2, its v^5 and v^3 coefficients then moved 9 and 1 units so
  that every recorded value matches and `COS(0)` is 1 (no record has it; the fit as it is misses `COS(6)` and
  `TAN(6)` by a unit and gives `COS(0)` a unit below 1). Ours works in half turns (2f, 1/2 and 1), which gives the same
  bits. `tests/basic/fpmodel.js` models the steps (`sin`, `cos`, `tan`); `tests/basic-math.test.js` holds the ROM to
  it bit for bit, to the 39 values, to the `fn-trig-big` values and to the error the steps allow (the old bounds of
  2 units were ours, and the original is outside them). With its 40 bytes of constants (30 of the old ones gone) it is 2 bytes larger than the Cody and Waite reduction
  it replaces.
  **`LOG`: the original's reduction** (question 12) [BB bb10 fn-last-bit; OWN for the coefficients]. x = m 2^e with
  m from 1/2 to 1; t = 1 - sqrt 2 / (m + sqrt 1/2); log2 m = t P(t^2) - 1/2 with P four terms (`LOGSER`, our own
  four-term fit of log2((1+t)/(1-t)) / t, adjusted in all four coefficients, `tools/basic-consts.js`);
  then (log2 m + e) ln 2, each step rounded. The - 1/2 cancels near 1 as the original's does: every one of
  `fn-last-bit`'s 13 `LOG` values is the original's bit for bit (its `LOG(1.1)` 27 units from the nearest, `LOG(.9)`,
  and `LOG(.5)` and `LOG(2)` one unit either side of ln 2), and with them `SQR` (x^.5, through `LOG`) of .1, .5 and 2
  and `fn-sqr-bits`' `SQR(.5)*2-1`. The same reduction leaves `LOG(1)` at ln 2 x 2^-32, not 0, and so 1 to a power
  that `^` takes through `EXP(y LOG x)` is not 1 either (`1^1E9` 1.17513837, `1^100000.5` 1.00001614; `SQR(1)` is
  1): the original's, byte for byte [BB bb13c fn-log-pow]. `tests/basic/fpmodel.js` models the steps (`log`);
  `tests/basic-math.test.js` holds the ROM to it bit for bit and to the error the steps allow. 6 bytes more than the
  series it replaces (16,319, 39 free at that revision). The adjusted fit matches all 29 distinct recorded arguments
  across bb10 and bb13c. For each, solve for the interval of packed P values that, after
  the rounded product by t, offset, exponent addition and scaling, yields the recorded
  bytes. Use these intervals to constrain all four coefficients in powers of t²/.03.
  For exponent 1 (inputs in [1,2)), retain 1 − (1/2 − p), with p rounded. This
  reproduces the recorded cancellation at 1.0001 and 1.01. For other exponents form
  (e − 1/2) + p. Its offset is exactly representable, avoiding a second rounding at
  2.7029464365914464 in the existing accuracy sweep.
  On a grid of 80,001 points across the reduced interval, the maximum error in tP in units
  of 2^-31 is 0.675 or less (formerly 1.115 or less), before evaluating in packed arithmetic.
  **`EXP`** splits the rounded product by 1/ln 2 into its floor and fraction f. It evaluates a
  degree-seven polynomial in f and adds the floor to the result exponent. Start with a Chebyshev-node
  least-squares fit of (2^f - 1)/f, retaining the constant 1 in 2^f. Work backward from each
  recorded packed result through the rounded final additions and products to get intervals for the
  remaining polynomial. A constrained fit of its coefficients matches bb10's EXP and SQR bytes,
  bb2/bb3's SQR(1E8) residual, and the bb13c powers. The coefficients are our own. The fit uses
  the larger corrections allowed for high powers of f while keeping the whole-interval error small.
  The model compares packed output, including the mantissa left by each underflow path.
  **`^`** is always `EXP(y LOG |x|)`, a whole exponent too, as the original's [BB bb13c fn-log-pow, bb10
  num-print-big]: its 2^2 is 4 and a unit, 2^10 1024 and 6, 2^-1 just under .5, 2^66 195,0,0,0,44, while 2^30 and 2^60
  come out exact; a base below 0 takes a whole exponent (else `?FC ERROR`) and gives the sign by its parity ((-2)^3 is
  -8 and a unit), the whole exponent's [BB bb14b fn-pow-odd: (-1)^32769 is -1.00000529, (-1)^65537 -1.00001058]:
  `QINT` makes the exponent a 32-bit integer and its lowest bit is the sign, a power of 2^32 and more even (the
  mantissa has no lower bit), where ours took 32768 and more as even before (0 bytes); `0^0` is 1, `0^y` 0, `?/0
  ERROR` below 0. All 33 packed powers in bb13c now match.
* **`RND`:** the sequence after cold start is visible to programs, so ours is the original's, inferred from the values
  the black-box case `rnd-seq` (bb8) recorded (open question 5): a 32-bit seed at `$0116-$0119`, high byte first;
  each step makes it seed x `$40E64DAB` + `$05B0658B` (mod 2^32), with `MULMAN`'s 64-bit product. `RND(0)` is the new
  seed / 2^32 with the product's bits 40-47 as the 8 bits below it, normalised and then rounded as any result is;
  `RND(n)` for n above 0 takes one step and gives `INT(f x INT(n) + 1)`: n made whole first, f rounded to 32 bits,
  the product rounded before the 1 is added, the sum rounded before `INT` (bb9 `rnd-args`); `RND(-n)` makes the seed
  the argument's four mantissa bytes as unpacked (so -1 and -2 give the same sequence) and then gives what `RND(0)`
  gives; an exponent byte of 0 is 0 whatever its sign bit (bb9 `rnd-neg`). A cold start sets the seed to `$4FC75259`
  and `$0115`, which `RND` neither reads nor writes, to 128 (bb9 `rnd-state`). All 434 values of bb8 and the 171 of
  bb9 `rnd-args` are reproduced with their five bytes and the seed after (`tests/basic-rnd.test.js`), the arguments
  as the original reads them (below).

  **What the records settle.** Every conclusion comes from a black-box record ([BB]: the case and batch named); the
  original's code is never looked at. The cases `rnd-args`, `rnd-neg`, `rnd-state`, `rnd-long` and `rnd-timing`
  (bb9) print the result's five bytes as stored and the bytes at `$0115-$0119` after each call, not only the printed
  value. The seeds the cases set are chosen by undoing a step of the inferred generator, so the next state is a
  chosen value.

  | # | Question | How it is asked | The record | Ours | Test on ours |
  |---|---|---|---|---|---|
  | 1, 2 | Whole against fractional arguments; arguments between 0 and 1 | `rnd-args`: 19 arguments (0, 1, 2, 3, 6, .1, .5, .999, 1.1, 1.5, 2.5, 3.9, 2.999999, 65535, 1E9, 2^32-1, 2^32, 1E10, 1E38) from 9 chosen seeds | n is made whole first: at f = .8, `RND(1.5)` is 1, `RND(2.5)` and `RND(2.999999)` 2, `RND(3.9)` 3; `RND(.1)`, `RND(.5)` and `RND(.999)` are 1 from every seed (bb9 `rnd-args`) | the same (before: n as given, so `RND(1.5)` was 2 at f = .8) | `tests/basic-rnd.test.js` (CPU: all 171 values) |
  | 3, 4 | The order of x, `INT` and + 1 | `rnd-args`: seeds whose fraction is just at 1/3, 2/3, .8, .4 and 1 - 2^-32, and n near 2^32 and beyond float precision | `INT(f x INT(n) + 1)`, each step rounded to 32 bits: at f = 1 - 2^-32 `RND(1)` is 2, `RND(2)` 3, `RND(3)` 3 and `RND(1E10)` 1E10 - 4; at f = 2/3 `RND(1E10)` is 6666666668 (bb9 `rnd-args`). Every one of the 171 values fits that and no other order tried | the same (before: `INT(f x n) + 1`, 19 values off) | as above |
  | 5 | Does every argument take exactly one step | the seed bytes after each call in `rnd-args`, `rnd-neg` | one step for every argument, whole, fractional, below 1 or negative (bb9) | one step | as above |
  | 6-8 | What of a negative argument sets the sequence; powers of two; repeats | `rnd-neg`: -1, -2, -4, -.5, -3, -1.5, -6, -12345 twice, -24690, -1E-30, -1E30, -1.00000001, -65535, -(2^32-1), -.999999999, each with the seed after and the next two values | the mantissa's four bytes, top bit set: -1, -2, -4 and -.5 give one sequence, -3, -1.5 and -6 another, -12345 and -24690 a third; a repeat repeats (bb9 `rnd-neg`). The seeds -1E-30, -1E30, -1.00000001 and -.999999999 leave show the original reads them one or two units above the nearest (below) | the same mantissas; those four read as the original reads them (one rounded step of ten a place, open question 11), so `rnd-neg` matches | `tests/basic-rnd.test.js` (CPU: the 16, with the original's readings of the four) |
  | 9 | Zero in its forms | `rnd-neg`: `RND(0)`, `RND(-0)`, `RND(1-1)`, a variable with its exponent byte POKEd to 0 (mantissa left), and the same with its sign bit set | all five are `RND(0)`: no reseed, even with the sign bit set (bb9 `rnd-neg`) | the same (before: the sign bit set reseeded) | as above |
  | 10-13 | `$0115-$0119` at a cold start; which bytes take part; which `RND` writes; each changed alone | `rnd-state` | 128 79 199 82 89 at a cold start; `$0115` POKEd to 85 changes neither the result nor itself; each of `$0116-$0119` changed alone changes the result; `RND` writes 278-281 only (bb9 `rnd-state`) | the same (before: `$0115` was 0) | `tests/basic-rnd.test.js` (the case replayed), `tests/basic-ram.test.js` (`RNDX` at `$0115`) |
  | 14 | NEW, CLEAR, RUN, warm reset | `rnd-state`: the seed set by POKE, then read after NEW, CLEAR and as RUN starts | none of them touches `$0115-$0119` (bb9). A warm reset is not asked: the harness has no reset directive | the same | as above |
  | 15, 16, 18 | The five bytes, the guard byte, rounding and normalisation across arguments | every case above prints the five bytes | the 434 values of bb8 `rnd-seq` and the 171 of bb9 `rnd-args` | the same | `tests/basic-rnd.test.js` |
  | 17 | A next state with leading zero bytes, or 0 | `rnd-args`: next states `$00123456`, `$00001234`, `$00000012` and 0 | normalised with the guard byte shifted in: 2.77777753E-04, 1.08521454E-06, 4.33556125E-09 and 3.3651304E-11 (94,20,0,0,0) | the same | `tests/basic-rnd.test.js` |
  | 19 | Time against seed and argument | `rnd-timing`: 500 passes each of `RND(0)`, `RND(6)`, `RND(1E9)`, `RND(.5)`, and `RND(-1)`, `RND(-3)`, `RND(-1.99999999)` (fixed seeds), in fields | 162, 299, 276, 217, 115, 116, 178 (bb9) | 163, 308, 280, 233, 118, 120, 185: the original's or up to 7.4% more (before: 133, 208, 209, 168, 131, 132, 138), from the general cost model bb10 pinned (section 2): the product's time by its right operand's bytes and bits (the seed in the step, f in `RND(n)`'s product), `INT`'s by its places, and one wait of `RND`'s own | `tests/basic-timing-fn.test.js` |
  | 20 | Other RAM or workspace changes | bb8 `rnd-seq` (addresses only); `rnd-state`: address 4 set to 77, then whether `RND(0)` changes it | address 4 is 0 at a cold start and `RND(0)` leaves the 77 (bb9); bb8's change of it came from something else in that case | the same | `rnd-state` replayed |

  **Reading a number, as `RND` showed it** (bb9 `rnd-args`, `rnd-neg`). `RND(-x)` seeds from x's mantissa, so it shows
  how the original read x, and `RND(n)` for large n shows it too. The original reads 4294967296 as 2^32 exactly: ours
  dropped its tenth digit, rounding the nine before it up (4294967300), and now keeps the first digit past 32 bits
  as well, the whole rounded when next used (`FIN`; later digits still only count as places, not evidenced). The
  original reads 1E38 as `$96769953` (two units above the nearest), 1E30 as `$C9F2C9CF` (two above), 1E-30 as
  `$A2425FF8`, 1.00000001 as `$80000016` and .999999999 as `$FFFFFFFD` (one above each): exactly what one rounded
  product or quotient by 10 a place gives, for all five. Ours now reads that way too (`FIN`; it read to the nearest,
  by steps of 1E9 and one exact power of ten), and of the 13 lines of `rnd-args` and `rnd-neg` that differed, 12
  match (open question 11). The 13th was printing, not reading: seed 3's `RND(1E38)` is the original's five bytes
  (254,112,189,194,29), which it prints as `8E+37` and ours printed as `8.00000001E+37`; with `FOUT`'s single steps
  of 10 from 1E9 up [BB bb10 `num-print-big`] it prints `8E+37`, and `rnd-args` matches its record whole. `tests/basic-fp.test.js` holds `FIN` to the rule exactly: the five readings as fixed [BB bb9]
  entries, and every random text and every printed number read back to the five bytes `finTen` gives.

  **Its time** (bb9 `rnd-timing`, 500 passes, in fields, each loop started just after a field begins). What the seven
  said: the original's step costs more the more of the seed's bytes and bits are not 0 (`RND(-1)`, `RND(-3)` and
  `RND(-1.99999999)` seed `$80000000`, `$C0000000` and `$FFFFFFEA`: 115, 116 and 178 fields), and `RND(n)` adds a
  product whose time hangs on f's bytes and bits and two `INT`s whose time hangs on the places they drop (`RND(.5)`,
  n made 0, has no product). bb10 measured those costs outside `RND` (section 2, the original's cost model: `X=Y*Z` by
  Z's bytes and bits, Y not counting; `INT` by places), and ours now has them everywhere rather than in `RND` alone:
  `MULMAN`'s rows are the right operand's bytes, each waiting for its bits (the seed is that operand in the step, and
  f in `RND(n)`'s product, now `n x f` with f on the right: the same bits), and `FTRUNC` waits for each place. `RND`
  itself waits `RNDDLY`, for what is left of `RND(0)`.

  | Loop (500 passes) | The original | Ours before bb9 | Before | Now |
  |---|---|---|---|---|
  | `R=RND(0)` | 162 | 133 | 133 | 163 |
  | `R=RND(6)` | 299 | 171 | 208 | 308 |
  | `R=RND(1E9)` | 276 | 189 | 209 | 280 |
  | `R=RND(.5)` | 217 | 165 | 168 | 233 |
  | `R=RND(-1)` | 115 | 131 | 131 | 118 |
  | `R=RND(-3)` | 116 | 132 | 132 | 120 |
  | `R=RND(-1.99999999)` | 178 | 135 | 138 | 185 |

  `RND(.5)` is the furthest over (7.4%): its `INT` of .5 and of 1 wait as `time-int`'s `INT`s do, which suggests the
  original's `RND` takes a shorter way for them. The bb11 probes that would say: `R=RND(4)`, `RND(5)`, `RND(7)`,
  `RND(255)`, `RND(256)` and `RND(65535)` (the same places, different bits), `R=RND(.25)`, `RND(.75)` (n made 0
  again), and `R=RND(A)` with A of -1, -1.5, -1.75 and -1.875 (one more seed bit each).

  Long runs: `rnd-long` folds the five bytes of 10,000 consecutive `RND(0)` from a cold start, and 2,000 each from
  the seeds 0 and `$FFFFFFFF`, into checksums. The original reached the case's `#timeout` after its first block
  (bb9): its five checksums (20039, 64791, 3300, 2091, 34106) and seed bytes are ours, and the case's `#timeout` is
  now 6,000 seconds. `tests/basic-rnd.test.js` checks those 10,000 calls on the CPU against the model, byte for
  byte, and folds them into the original's checksums. Only the Dragon 64's 32K-mode BASIC is in scope (open
  question 7: the 64K mode is out of scope); the harness runs the Dragon 64 only, so a Dragon 32 comparison would
  need `run.js` to load a Dragon 32 and a Dragon 32 dump on the maintainer's machine (not done).

## 6. Tests

All of them run with no ROM, on our ROM assembled at test time.

* **`tests/basic-fp.test.js`:** the floating-point routines against `fpmodel.js`. A small driver (`tests/basic/`
  helpers) loads operands into RAM, sets the PC to a routine through its symbol (from `buildBasic().symbols`), runs
  to an `RTS` trap address, and reads the result; thousands of operations per run, plus a hand-checked edge table
  (zero, signs, largest and smallest numbers, overflow, exact halves). Each expected value in the edge table is
  worked out by hand from the format description, not computed by the model.
* **`tests/basic-lang.test.js`** (with `tests/basic-lang-num.test.js`, which takes the cases whose names start
  `fn-`, `num-`, `print-`, `str-` and `using-`): the language cases. Each case is a file in `tests/basic/cases/`: a BASIC program or a
  sequence of direct commands, and its expected transcript in `tests/basic/expected/`. The runner types the case into
  a Dragon 64 running our ROM through the keyboard (the typist, so the keyboard scan is exercised too), runs to the
  `OK` prompt, and compares the transcript. Every expected file carries its source on its first line (`# [UM p.45]`,
  `# [BB 2026-12-01]`); a case whose output comes from our own reading of the manual is marked so and is replaced by
  the black-box result when one arrives. The `dim-size-overflow` and `dim-stack-room` cases in `tests/basic/regressions/` check that `DIM`
  reports `?OM ERROR` for a wrapped end address and at the exact stack guard boundary. Both then type `PRINT 7`
  and run a previously stored line. The stack case also allocates one fewer element under the same limit.
* **`tests/basic-cassette.test.js`** and the `tests/basic-cassette-*.test.js` beside it (tapes, motor, and the data
  files in five parts): the cassette statements typed in through the keyboard with the emulated deck as
  the tape (section 12). What our ROM writes is decoded from the deck's recording by the repository's own tape code
  (`samplesToCas`, `formats.parseCas`), and the expected header and data bytes are written out by hand from the
  program typed; tapes built by `buildCas` from known bytes are loaded with `CLOAD` and `CLOADM`; the error paths
  (`?IO ERROR` on a bad checksum, `?FM ERROR`, `?DS ERROR`; BREAK not ending a search) and name search and `SKIPF`.
  `basic-cassette-phase` holds the search blink, the ASCII loads' motor restarts and `SKIPF`'s `TIMER` line to their
  records; `basic-cassette-sync` that a sync byte with no leader before it is passed over (a tape built here). Not
  held by any test: the count of four matching windows between continuous blocks, and the blink at a sync after a
  leader too short to blink: the emulated deck plays every leader at full length, as a tape player does, so neither
  shows, and no record tells them apart (each moves the blink by under a field).
* **`tests/basic-pause.test.js`:** the keyboard checks between statements: SHIFT-@ pauses a running program until
  another key, @ alone does not, BREAK stops it (`BREAK IN n`); with mutants of the ROM that must fail it.
* **`tests/basic-cursor.test.js`** (its mutants in `tests/basic-cursor-mutants.test.js`): the cursor ([section 14](#14-the-cursor)): the countdown, the transformation of
  every byte, the RAM it reads (address, countdown, the byte under it, the cursor's delay at `$0097-$0098`), the keyboard, the delay
  in cycles, on the Dragon 64 and the Dragon 32, with mutants of the ROM that must fail it.
* **`tests/basic-entry.test.js`:** the published entry points ([section 3](#3-memory-map)): the jumps at
  `$8006-$8029` and the words at `$A000-$A00D` against the manual's table written out by hand, and the stubs called
  from machine code (`EXEC`): screen output, the relay on with interrupts on and off with them masked (each left as
  it was), a byte written to the tape (16 DAC writes), the keyboard poll through `$8006` and `[$A000]` with no key
  and with a key pressed (the read stubs, `$8024` and `$8027`, are checked as jumps only); and six mutants in the
  test (`$8015` to `CASON`, `$8018` to `CASOFF`, `$800C` to `SCROLL`, `$801E` to `CWDLY`, `$8006` and `$A000` to
  `CHROUT`), each failing a call. Also where the build puts the table when a mutant's code before it grows or
  shrinks.
* **`tests/basic-using-regress.test.js`:** `PRINT USING`'s field scanner on its edges, the original's answers from
  bb14 `using-star-dollar`: `**` with `$` (42 and -42), `**` alone, `$$`, `**$##.##`, a trailing `+` with -5, a
  partial `^^^` printed as literals, and a field that ends at its format's end with a `#` after it in memory; a mutant
  of each rule (the `$` after `**`, the trailing sign, the four carets, the end-of-format test) changes an answer.
  Then bb14 `using-long-format` (formats of 124 to 129 letters and a field) replayed, ours identical, with a mutant
  of each read (`USCHR`'s and the field scan's) that indexes with a signed byte again.
* **`tests/basic-pow-parity.test.js`:** a negative base to a whole power: bb14b `fn-pow-odd` replayed, ours identical,
  with mutants of the parity rule (32768 and up even again, the bit never set, the wrong bit); and our own edges, a
  power of 2^31+1 odd, 2^33 and 2^33+4 even.
* **`tests/basic-printer.test.js`:** LLIST and `PRINT #-2`: bb11 `stmt-printer2` replayed, the screen and the 49 printer
  bytes identical; nothing sent while the printer's busy line (PIA 1 PB0) is held high, then the bytes in order;
  `$800F` and `PRTOFF`'s bytes wherever it is;
  the output back on the screen before the next statement [OWN]; the printer's column for the comma and `TAB(`,
  `POKE 111,254` on the printer as bb13a `famous-pokes` records it; BREAK and an error in LLIST; the device as an expression (`PRINT #D`), `#-1` as
  before, `#-23` `?DN ERROR`; and a mutant of each rule (the byte after the strobe, no busy wait, `PRINT #-2` alone
  printing nothing, LLIST's missing CR at column 0, the output left on the printer, the screen's or `DEVNUM`'s
  column, `DEVNUM` left after BREAK, `#-1`'s mode, `#-2` and other devices not told apart), each failing it.
* **The keyboard and the screen, through the matrix:** the line editor's keys (left arrow erases a character,
  SHIFT-left arrow the line, BREAK drops it, SHIFT-0 lower case and back) in the case `editor-keys`
  (`tests/basic-lang.test.js`); SHIFT-@ pausing a running program and BREAK stopping it in `tests/basic-pause.test.js`;
  `CLS` in `tests/basic-screen.test.js`; lines scrolling off the top in the transcript checks of
  `tests/basic-bb.test.js`; the cursor in `tests/basic-cursor.test.js` (its mutants in
  `tests/basic-cursor-mutants.test.js`). BREAK during `LIST` has no test yet.
* **`tests/basic-edit.test.js`:** `EDIT`: its sixteen records (bb6 `edit-digit-split`, bb10 `stmt-edit`, bb11
  `stmt-edit2` and `stmt-edit3`, bb12 `stmt-edit4` to `stmt-edit4e`, bb13c `stmt-edit5`, bb15 `stmt-edit6` to
  `stmt-edit6f`) replayed, ours identical to each, with a mutant of each rule (row 70) that must not be; the line
  edited after output mid-row holds no carriage return; and our own rules, each with its mutant (where S leaves the
  cursor, `:` no digit of a count, LEFT at the text's start, C at the line's end, an insertion into a full line takes
  nothing).
* **Mutants:** each suite is run against deliberately broken builds (a wrong rounding mode, a precedence swap, an
  off-by-one in `MID$`, a missing scroll) that must fail it; the list is kept in the report of each milestone.
* **The regression hashes** (`tests/regress.test.js`) stay unchanged: nothing in the emulator changes.

## 7. Black-box comparison

`tools/basic-bb/run.js` runs a list of cases on any Dragon 64 BASIC ROM, headless, and records only what the
screen shows. The maintainer runs it on the real ROM on their own machine and gives us the results file; we run it
on ours, and `tools/basic-bb/compare.js` reports the differences.

```
node tools/basic-bb/run.js --rom FILE [--cases tests/basic/cases] [--only a,b] --out results.jsonl
node tools/basic-bb/compare.js real.jsonl ours.jsonl [--shots DIR]
```

* **Input:** the case files (plain text, one line per typed line). Lines starting with `#` are directives or
  comments: `#type TEXT` (keys while a program runs, for `INPUT` and `INKEY$`; `\n` is ENTER), `#keys A+B` (matrix
  keys held together: `SHIFT+LEFT`, `SHIFT+0`, `CLEAR`), `#break`, `#frames N`, `#wait-text REGEX`, `#timeout S`, `#expect-timeout` (from there on a wait that times out ends the case as its result: status `ok`, with `ended` giving the step), `#printer-ready` (from there on PIA1 PB0, the Dragon printer's BUSY input, reads 0, ready: Dragon Data, "Dragon 32 Information for Machine Code Users", March 1983, the `$FF22` entry; in the harness only. Since CLOADM 0.4.1 the emulated printer is always ready, so it changes nothing; before, the Dragon 64 read that line as the ACIA's idle receive data, busy. bb11 `stmt-printer2`, recorded before 0.4.1, uses it),
  `#nowait` (the next line is not waited for with OK), `#screenshot NAME` (the picture as it is now: a PNG and the SHA-256 of its pixels, which `compare.js` compares, writing both PNGs of a differing one with `--shots DIR`; for graphics, P2; composite colour is off, so the pixels are the VDG's own colours); `# bb-only` marks a probe that only the black-box run uses. A case marked `# local-only` (one whose output on the original holds ROM text, such as the message `CLS` past 8 prints) is never written to a results file: `run.js` runs it only with `--local` and prints its shape (the lines typed, `OK`, blank lines and error codes as they are; any other line as `<text N>`), which the maintainer reports by hand. Nothing of the boot screen is ever recorded (a ROM's banner is ROM text): before a case or a corpus program starts, the harness blanks the text screen's memory from outside, types `CLS`, and requires the screen to hold only the `OK` prompt; otherwise the run stops as `no-clean-start` with nothing recorded (`Basic.cleanStart`). A typed line is judged by what follows it (OK back, the screen settled), never by whether the typist saw every key taken: a BASIC that stops reading the keyboard once it runs the line (PLAY sounding, CLOAD) leaves the typist at `not-consumed`, which is only noted in the result (`typist`). A line of which the machine took no key at all ends the case as `stalled` at that line: the machine had stopped reading the keyboard before it, and a still screen would otherwise pass every wait after it. A screen cleared while recording (a frame that leaves at most one row with text after one with two or more: `CLS`, or a cassette operation clearing the screen for its own display) is kept: the screen as it was just before goes into the result's `clears`, which `compare.js` compares when both records have the field. `run.js` ends with how many cases are results, naming any that stopped (`timeout` or `stalled`, with the step).
  For sound and joysticks (P2): `#wav NAME` ... `#wav-stop` records the sound between them as **measures only**
  (below), and `#joy N V` sets joystick axis N (`JOYSTK`'s numbering: 0 right x, 1 right y, 2 left x, 3 left y) to V
  (0-63) before the next line. For the cassette: `#tape NAME`, `#tape-blank`, `#tape-rewind` and `#tape-blocks NAME` (below).
  A typed program line is waited for until the screen settles, any other line until `OK` is back. While a graphics
  mode is shown (PIA1 PB7, A/G, high), the text is read from the text screen at `$0400` behind the picture, so a prompt
  or an error is seen whether or not the ROM went back to text.
* **Sound measures** (`#wav`; `soundMeasures` in `tests/basic/harness.js`; P2 section 14, decision 5): a write tap on
  the PIAs records each write to the DAC (PIA1 port A's output register, `$FF20` or a mirror: bits 2-7, 0-63) and each
  change to whether the DAC is heard (sound enabled, PIA1 CB2 high, and the multiplexer on the DAC, PIA0 CA2 and CB2
  low), with its CPU cycle. Only measures leave the machine, never the levels or their order (a wave played from a
  table would carry the table). Segmentation: the heard writes make runs, a run ending at a gap of more than 20,000
  cycles or where sound is not heard; in a run a full cycle starts at each rising crossing of the middle of its
  lowest and highest level; a run splits into tones where two periods in a row differ by more than 3% from the current
  tone's median (one odd period, an interrupt in the tone loop, does not split it; the period that spans the change
  counts in neither tone). For each tone: its start and length in cycles, its period (the median of its periods),
  how many periods and writes, how many distinct levels, the lowest and highest level, and its first level (where its
  wave starts: one level a tone, like the lowest and highest, never the levels in order). For the window: its length,
  the DAC writes and those heard, a SHA-256 of every event (to tell runs apart) and the sound switch at `#wav-stop`.
  `compare.js` compares the periods within 0.5%, the lengths and the silences between tones within one field (17,784
  cycles), the lowest and highest levels and the end state exactly. When the first record's tones have a first level
  (records made since that field was added), also each tone's first level and number of distinct levels exactly (the
  wave's own, wherever in a field the note starts) and its writes within a field's worth of them plus one
  (ceil(writes / length x 17,784) + 1, from the first record's tone: a tone's length may differ by a field, where the
  field interrupt ends the note's count, and the writes come at the tone's rate); in an older record, made when the
  wave's shape was ours alone (P2 decision 3), none of the three is compared, so its verdict stays as it was. The hash
  is not compared.
* **The printer:** a record holds `printer`, `{ length, hex }`, the bytes the machine's printer port received since
  the clean start (the Dragon's parallel port: PIA0 port B at each rise of PIA1 PA1, the strobe, in a write that leaves the DAC's bits PA2-PA7 as they were; a sound's or the cassette's writes change those bits, so whatever they do to PA1 adds no byte: under the rule before this one the bb10 run of `snd-play-dac` on the original recorded 4,389 bytes of $7F and 0 that were its notes; a record made under this rule says so, `rule: 2`, and only such a record's bytes are compared), only when the case printed:
  what its own `LLIST` and `PRINT #-2` sent. `compare.js` compares them exactly when the first record has the field;
  a first record without it (nothing printed, or made before the field) is not compared. Our ROM sends nothing to the
  printer yet (section 13).
* **The cassette** (`tapeDeck` in `tests/basic/harness.js`): `#tape NAME` puts in, at its start, the tape the
  fixture `tests/basic/tapes/NAME.json` makes (`tools/basic-bb/tapes.js`: the files for `buildCas`, each `lines` of
  text ended by carriage returns or `data` as a string or bytes, and an optional `corrupt` list that flips a data byte
  of a block and leaves its checksum, for a read error). **Fixtures are our own content only**: our own BASIC programs
  as ASCII text (a fixture may not hold a tokenised program), our own data files, a few bytes of our own machine code;
  never anything from a ROM, and each says so in its `provenance`. `#tape-blank` puts in a blank tape and records what
  the machine writes; `#tape-rewind` then makes that recording (decoded to `.cas` by the repository's decoder,
  `recordingToSamples` and `samplesToCas`) the tape, at its start, so a case can `CSAVE` and `CLOAD` back (after
  `#tape NAME` it plays the fixture again from its start). `#tape-blocks NAME` adds a **tape summary** to the result's
  `tapes`, never the tape's bytes: while recording, each block written since `#tape-blank` or the last summary, as its
  type, length, checksum verdict (`ok`), leader (the `$55` bytes between it and the block before), then for a namefile
  its name, file type, ASCII and gap flags, exec and load addresses, and for a data block only the SHA-256 of its data
  (data could in principle carry bytes from the ROM; the hash is enough to tell ours from the original's); `bad`, the
  blocks with a wrong checksum; and the motor's runs since the tape went in or the last summary, `{ start, length }` in
  fields (17,784 cycles, to 0.01; `start` from the first run's, `length` null while it still runs, `carried` for a run
  already going when the window began). A case keeps each summary's window to one typed line, so how fast lines are
  typed never counts. `compare.js` compares the summaries' blocks exactly and the motor runs' number, and their starts
  and lengths within one field (a carried run's length, which ends when the next line is typed, is not compared). For a
  real Dragon, `node tools/basic-bb/tapes.js NAME --wav FILE` (or `--cas FILE`) writes the fixture's tape, and the
  typing sheet says when to put a tape in, record and rewind; the summaries come only from `run.js`.
* **How it runs:** a fresh machine per case (cold start, then `CLS` typed, so the banner is not compared), the lines
  typed through the keyboard matrix at the typist's pace, so the ROM's own editor and crunching take them, exactly as a person typing.
  Nothing depends on the ROM's internals: no PC hooks, no RAM addresses, no tokenized loading.
* **What it records:** the transcript, every line that reached the screen in order: each line as it scrolls off
  the top (a scroll is recognised by what the CPU does, whatever the ROM: a write to the top row of a byte it has
  just read from the same column of the row below), then the final screen. A write over text in the top row that
  is not a scroll is flagged, so a lost line is never silent. Inverse letters are written in lower case (that is
  how the Dragon shows lower case), other inverse characters with a combining low line.
* **Output** (one JSON object per line):
  `{"case":"fp-print-01","machine":"dragon64","rom":"<crc32 of the ROM file>","start":34,"frames":412,"status":"ok",
  "transcript":["PRINT 1/3"," .333333333","OK"],"screen":["...16 lines..."],"flags":[]}`.
  It holds nothing but screen text, the pictures (`shots`) and sound measures (`sounds`) a case asked for, the tape
  summaries (`tapes`), the printer's bytes when the case printed (`printer`: its own program and output, as BASIC sent
  them), and the ROM's CRC (to tell runs apart); no ROM bytes. `frames` and the flags' and clears' frames count from
  power-on; `start` is the frame at which the clean start's `OK` held (after the `CLS` it types), from which two ROMs'
  timings are lined up by hand (decision 13; no tool reads it).
* **The token probe** (`tests/basic/cases/probe-tokens.bas`): one program line per keyword (after `END:`, so never
  run), then a program that searches RAM below `$8000` for a marker it placed in a `REM` and prints each following
  line's number, bytes in hex and whether its link points at the next line. This gives
  every keyword's token value and confirms the program line layout, without looking at the ROM. Similar probes
  give the program's start address (`MEM`, and a marker search), the variable and descriptor layouts (`VARPTR`), and
  the RND sequence.
* **The lint** (`tools/basic-bb/lint.js`, also run by `run.js` and the tests): refuses `EXEC`, `USR`, `DEFUSR`,
  `CLOADM` (except as the tape rule below allows), `CSAVEM` and `VARPTR`, and a `PEEK` or `POKE` whose address is not a literal below 32768 or an
  expression ending in `AND 32767` with no `OR` (computed addresses included), so a case can neither read the ROM nor
  find a string descriptor to point into it. A `# bb-only` probe may also `POKE` the literal addresses 65494-65497
  (`$FFD6-$FFD9`), the SAM's CPU-rate bits, which change the speed but not the memory map (MC6883 data sheet; the
  map-type bits `$FFDE-$FFDF` stay refused): the `famous-pokes` probe times a loop at each rate. A line starting with `END:` is not checked (it is never run past the
  `END`); the token probe lists its keywords that way. For graphics (P2 section 12) it also refuses a `PCLEAR` that
  is not a literal 0-9, a `PMODE` start page that is not a literal 1-8 or whose mode's pages do not fit in the pages
  the case reserves (its smallest `PCLEAR`, else 4), a `PCOPY` page outside them, a `POKE` into the cold-start pages
  (`$0600-$1DFF`, otherwise allowed) in a case that uses `PCLEAR`, and a point of `PSET`, `PRESET`, `SET`, `RESET`,
  `LINE`, `CIRCLE`, `PAINT`, `GET`, `PUT`, `PPOINT` or `POINT`, or a `CIRCLE` radius, that is not a literal (x up to
  511, y and the radius up to 255) or an expression ending in `AND n` with n up to 255: whatever the ROM does with a
  point off the picture, page 8's start plus 255 rows and 511 points stays below `$8000`, so no picture, `PPOINT`,
  `POINT` or `GET` can show the ROM. `DRAW`'s moves are in strings and are reviewed by hand to stay near the picture
  (the clipping case puts its picture in pages 3-6 of 8, so an unclipped point lands in a reserved page). Every
  directive must be one the harness knows, and `#joy`, `#frames`, `#timeout` and `#wait-text` well formed. For the
  tape: a `#tape NAME` fixture must exist under `tests/basic/tapes/` and be well formed (a provenance, BASIC as ASCII
  text), `#tape-rewind` and `#tape-blocks` need a tape in, and `CSAVEM` is refused in either spelling (`CSAVE M`).
  `CLOADM` (or `CLOAD M`) is allowed only when every tape the case can read is a fixture (no `#tape-blank`), every
  file on those fixtures is machine code loading within memory a first line `CLEAR n,top` set aside, with its offset
  if one is given (a literal 0 or more): it then loads our own bytes, which `PEEK` may read back, and with `EXEC`
  refused and the run-time guard nothing runs them (`cas-cloadm`, `cas-cloadm2`).
* **The run-time guard** (`tests/basic/harness.js`, always on for the black-box cases): the CPU running any
  instruction from RAM written since the case began (machine code reached through a POKEd vector, say) stops the
  case with status `refused`, and nothing of its screen is recorded. Our own EXEC and USR cases live apart, in
  `tests/basic/own/`, and are never run on the real ROM.
* **By hand on a real Dragon:** `node tools/basic-bb/sheet.js CASE.bas` prints a case as a typing sheet (what to type
  and press, step by step); the screen's lines are written down in order under `=== case`, and
  `node tools/basic-bb/import.js written.txt --out real-hardware.jsonl` turns them into the same JSONL, for
  `compare.js`. So reference results can come from real hardware as well as from the maintainer's runs. The sheet
  spells out the P2 directives too ("photograph the screen", "start recording the speaker", "set the joystick"):
  those results are compared by eye and ear, not imported.
* **Corpus mode** (`tools/basic-bb/corpus.js`): real tokenized programs on `.cas` tapes, which stay on the
  maintainer's machine. Each is CLOADed on a fresh machine (the tape's first BASIC program: by its name when machine
  code comes first; a tape with none is `no-basic`), LISTed (every line that scrolls by), then RUN for a fixed
  number of frames with no input (or the keys of a `NAME.keys` sidecar), the screen sampled every N frames: its text
  and the SHA-256 of its pixels. The text is written as hashes, except for the programs named in `--full` (those whose
  owners allow it); nothing of a program or the ROM is written but these, the tape's SHA-256 and the ROM's CRC. The
  maintainer runs it with the real ROM and with ours, and `compare.js` reports per program whether the listing is
  identical, the first RUN sample where the two part, and the error lines.
  ```
  node tools/basic-bb/corpus.js --rom d64_1.rom --corpus DIR --out real.jsonl [--frames 1500] [--every 50] [--full NAMES]
  node tools/basic-bb/corpus.js --ours --corpus DIR --out ours.jsonl
  node tools/basic-bb/corpus.js ... --only 'A Game, The'    # one tape (repeat --only; or --only-file NAMES, one a line)
  node tools/basic-bb/compare.js real.jsonl ours.jsonl
  node tools/basic-bb/corpus-stats.js real.jsonl    # counts over all programs: statuses, lint kinds, keyword use
  ```
  Each record also counts how often the program uses each keyword (counts only, from the listing, found as BASIC
  crunches a line; `CIRCLE` arcs and `PUT` actions apart), so `corpus-stats.js` shows which statements real programs
  depend on, and how many use graphics, sound or machine code.
  Each step is judged by its result (the OK prompt back, the listing there), never by whether the typist saw every
  key taken: a BASIC busy with the tape can leave that unseen though the line ran; the record notes it as `typist`.
  Two rules keep the ROM out of the results. The listing is linted first (`EXEC`, `USR`, `DEFUSR`, `CLOADM`,
  `CSAVEM`, `VARPTR`, and a `PEEK` of anything but a literal in RAM or the I/O page `$FF00-$FFDF` or `... AND 32767`):
  such a program is not RUN (status `rom-read-possible`, the kinds and line numbers only). And a guard, after the
  census tool's structural rule, watches the RUN: program code (machine code the program put in RAM, not code BASIC
  itself ran in RAM while it booted, loaded and listed) reading `$8000-$FFFF` outside the I/O page, or ROM code it
  called reading ROM data and returning to it, stops the recording there (status `rom-read`). Two consecutive bytes
  whose value is where control goes next (an interrupt vector, a jump through a table) only pick a target and are
  allowed. What the lint cannot see: a program that `POKE`s BASIC's own pointers to show the ROM; corpus programs
  `POKE` freely, so this is a stated residual risk, not a check, accepted on the condition that only
  the programs with redistribution permission go in `--full` (all others are recorded as hashes).
* **The keyword probe** (`probe-keywords.bas`): writes every byte value `$80-$FE` (and `$FF` with each) into `REM`
  lines and `LIST`s them, so `LIST` spells out every token, including keywords we do not know about.

## 8. P1 test list

Grouped by milestone; each item is at least one case file. [UM] items are written from the manual first and
replaced by black-box output when it arrives.

1. **Boot and screen:** cold start screen and `OK`; typing and erasing; SHIFT-left arrow; CLEAR; scrolling past line
   16; lower case (SHIFT-0) shown inverse; BREAK at the prompt.
2. **Editor and program:** entering, replacing, deleting (a bare line number) and inserting lines out of order; `LIST`,
   `LIST n`, `LIST n-`, `LIST -n`, `LIST n-m`; `NEW`; a line too long; line number 63999 and above (`?SN ERROR`?);
   crunching and listing every keyword (spacing preserved, `?` listed as `PRINT`); strings and `REM`/`DATA` not
   crunched.
3. **Control flow:** `RUN`, `RUN n`, `END`, `STOP` / `CONT`, `BREAK IN n` / `CONT`, `GOTO`, `GOSUB` / `RETURN`
   (nesting, `?RG ERROR`), `ON ... GOTO/GOSUB` (out of range falls through), `IF ... THEN n`, `IF ... THEN stmt`,
   `ELSE`, nested `IF`s, `FOR` / `NEXT` (`STEP`, negative and fractional steps, `NEXT` with several variables, a loop
   that runs once when the start is past the end, `?NF ERROR`), `?UL ERROR`, `TRON` / `TROFF`.
4. **Numbers:** printing (positive, negative, 0, integers, fractions, nine-digit rounding, E notation both ways,
   `-0`), input of numbers in every form (`1E3`, `.5`, `1.`, `&H` hex if the dialect has it), arithmetic and
   precedence (`2+3*4`, `2^3^2`, `-2^2`, unary minus, relational results -1 / 0, `AND` / `OR` / `NOT` on integers),
   `?OV`, `?/0`, `?FC`.
5. **Variables:** two significant letters (`AB` and `ABC` the same variable), reserved words inside names, string and
   numeric with the same name, `DIM`, default dimension 10, `?BS ERROR`, `?DD ERROR`, multi-dimensional arrays,
   `CLEAR n`, `?OM ERROR`.
6. **Strings:** concatenation, comparison, every string function and its edge cases (`MID$` past the end, `LEFT$`
   of 0, `CHR$(256)` `?FC`, `STRING$`, `INSTR` with a start), `?ST`, `?LS` (over 255), garbage collection under
   pressure (a loop that builds strings past the space).
7. **Functions:** every numeric function at chosen arguments, `RND` sequences, `DEF FN`, `PEEK` / `POKE` of RAM,
   `EXEC` and `USR` of a machine-code routine POKEd into RAM, `VARPTR`, `MEM`, `POS`, `TIMER`.
8. **I/O:** `PRINT` with `;`, `,` (the tab stops), `TAB(`, a number's surrounding spaces, `PRINT USING` (every format
   character in the manual), `INPUT` (prompt, several values, `?REDO`, `??`, `?EXTRA IGNORED`), `INKEY$`, `DATA` /
   `READ` / `RESTORE`, `?OD ERROR`, quoted and unquoted `DATA` strings.
9. **Errors:** every P1 error code's message, in direct mode and in a program (`IN n`), and the state after it (`CONT`
   refused, variables kept).
10. **Cassette (P1b, `tests/basic-cassette.test.js`):** `CSAVE` then `CLOAD` round trip through the emulated deck,
    `CSAVE ,A`, `CSAVEM` / `CLOADM` (with an offset), `SKIPF`, `MOTOR`, a file our ROM saves read back by the
    repository's `.CAS` decoder, and `.CAS` files built by the repository's encoder loaded by our ROM.

## 9. Milestones

Estimates are in working sessions of this agent (one long session each), from the start of each milestone.

| # | Milestone | Done when | Estimate |
|---|---|---|---|
| M0 | Design doc, `basic/` skeleton, `tools/build-basic.js`, the black-box harness and the token probe | the doc is pushed; the harness runs on our ROM in CI and on any ROM locally | 1 |
| M1 | Cold start, screen output, keyboard, the line editor, `OK`, error printing (`?SN ERROR` for everything typed) | boot and screen cases pass, keyboard through the matrix | 1 |
| M2 | Crunch / list, program storage, `LIST` `NEW` `RUN` `END` `STOP` `CONT` `REM` `GOTO` `GOSUB` `ON` | editor and control-flow cases that need no expressions pass | 1-2 |
| M3 | The floating-point core and number conversion (`fp.inc`, `fpconv.inc`) with `fpmodel.js` | `basic-fp.test.js` passes; printing cases pass | 2 |
| M4 | Expressions, variables, arrays, `LET`, `PRINT`, `IF`, `FOR` / `NEXT` | number, variable and control-flow cases pass | 2 |
| M5 | Strings and garbage collection; string functions | string cases pass | 1-2 |
| M6 | Numeric functions, `RND`, `DEF FN`, `PEEK` `POKE` `EXEC` `USR` `VARPTR` `MEM` `TIMER` | function cases pass | 2 |
| M7 | `INPUT`, `DATA` / `READ` / `RESTORE`, `PRINT USING`, `EDIT`, `CLEAR`, `TRON` | I/O cases pass; P1 list complete apart from cassette | 2 |
| M8 | Black-box round: align with the real ROM's results, fix differences, document the ones we keep | the comparison report is clean or every difference is explained | 1-2, depends on the results |
| M9 (P1b) | Cassette | cassette cases pass | 1-2 |

Each milestone is pushed when it is green, and reported with its head SHA, tree hash and CI attempt 1.

## 10. Open questions

All answered by the project owner and kept here with the decision, except where marked open.

1. **Shipping the ROM. Decided:** the built image is committed as `basic/cloadm-basic-d64.rom` (a name of its own, never the original's), written by
   `node tools/build-basic.js` as `examples/*.bin` are, and `tests/basic-rom-file.test.js` fails if it is not what the
   source builds (`basic/` is not served, so `sw.js` is unaffected until it is). On the page, later and not in P1:
   the machine starts on the built-in firmware as now and switches to our BASIC only when something needs BASIC (a
   BASIC program or shared BASIC link, typing BASIC), plus a "Use CLOADM BASIC" choice in the ROM panel; the person's
   own ROM always wins. How the page offers it is decided before any wiring.
2. **The banner. Decided:** our own plain placeholder; the final wording comes later through UX. The boot lines are
   excluded from the comparison (each case starts with `CLS`).
3. **RAM layout facts. Decided:** deferred to P3 and the probes.
4. **Transcendental functions. Decided:** last-digit differences are acceptable for now; the target is bit-exact after
   the black-box alignment, and every remaining difference is listed with the case that shows it.
5. **`RND`. Answered** (bb8, `rnd-seq`): the original's sequence is recovered from its recorded values (section 5,
   provenance item 15) and ours reproduces every one, with its bytes. How: each `RND(0)` value with exponent 128 is
   its seed exactly (or one above, rounded), so pairs of consecutive ones fit a 32-bit linear congruential step;
   solving the pairs modulo 2^32 gave one multiplier, `$40E64DAB`, for all of them and an increment of `$05B0658B`
   (the off-by-one pairs are rounding). The seed bytes the case saw `RND(0)` change at 278-281 (5, 173, 54, 120)
   are that step from the value printed before, exactly. The bits a small value gains when it is normalised were
   matched against every byte of the computation: bits 40-47 of the product fit all of them. The cold-start seed is
   the first value's step undone; `RND(1)` and the next `RND(0)` values show that `RND(n)` takes one step; `RND(-1)`
   and `RND(-2)` give the same values, the step from `$80000000`, and `RND(-12345)` the step from `$C0E40000`, the
   argument's mantissa. bb9 settled the rest (section 5): how `RND(n)` scales, the zero forms, `$0115` (128 from a
   cold start, never used by `RND`) and recorded its time (not yet matched); address 4, which bb8 saw change during one `RND`, is left alone by
   `RND(0)` in bb9 `rnd-state`.
6. **P2 keywords in P1. Decided:** they crunch, `LIST` and save correctly; at run time they give whatever error the
   black-box shows, `?FC ERROR` until then.
7. **The 64K-mode BASIC. Decided:** out of scope (32K mode only).
8. **The serial port. Decided:** later.
9. **The black-box round trip. Decided:** runs are done on the maintainer's machine, hours per round trip, so cases
   go in batches: a pushed commit whose cases pass the lint, and the command to run. Reference results may also come
   from a real Dragon, by hand (section 7).
10. **The cassette's visible details. Settled by bb8** (`cas-multi`, `cas-left-open`, `cas-in-program`, `cas-cloadm2`,
   `cas-data2`, `cas-data-errors`; the fixtures `multi-text`, `bad-then-good`, `mc-big`), as section 12 now describes:
   the motor stops after every namefile read (all files, also while searching or skipping) and after each block of a
   gapped file passed, skipped or loaded, and after every namefile written (`CSAVE` too); a written block's run fits
   a 256-byte leader, the half second's wait and the original's bit times (ours were shorter); the leader counts the
   tape decoder reads (1, 2 or 258) were settled by bb10: a pause before a block of 10 or more bytes splits its
   leader off (section 12, "Writing"). A file of several data blocks leaves the letter by their number
   (`F LONG`). A
   text file's line without a number is `?DS ERROR` when the next line is begun (at once when more follows in its
   block), the lines before it kept. A bad block in a file passed over is `?IO ERROR` (`SKIPF`, a named `CLOAD`). A
   file left open by `?IO ERROR` or an `OPEN` is refused by `OPEN`, `CSAVE` and `SKIPF` with `?AO ERROR` and stays
   open; `CLOAD` and `CLOADM` go ahead; `RUN` closes it (an output file written out), `NEW` and an error do not. In
   a running program `CLOAD`, `CLOADM` and `SKIPF` show nothing (a `CLOAD` of a text program shows the blocks after
   its first, the program then gone) and go on as in direct mode (`CLOAD` to `OK`, the others with the statement);
   `CLOADM`'s offset moves the exec address too, kept at `$9D`. Data files show nothing in a program, write and read their
   records in the one block buffer (`$01DA`), `OPEN "O"` keeping the buffer's bytes 11-14 as the namefile's exec and
   load; `INPUT #-1` drops what is left of a record; `OPEN "I"` of machine code or a tokenised program is `?FM
   ERROR`; `OPEN` to `#0` or `#-2` is no error and opens nothing; `EOF` of an output file is `?FM ERROR`.
   The recorded search-blink intervals and pictures are covered in section 12. Still open: the pause after a namefile when its name is shown (ours about 0.2 field, the original's
   0.13-0.15 in direct mode as in a program) and the search's clear between files (ours about 0.17 field quicker);
   what `CLEAR` and `MOTOR` do to an open file (no record); `CLOAD` with an output file open (ours: forgotten).
11. **Reading numbers by steps of ten. Decided:** read as the original does. bb9 shows it reads 1E38, 1E30, 1E-30,
   1.00000001 and .999999999 one or two units above the nearest, as one rounded product or quotient by 10 a place
   gives (section 5; provenance item 56; [BB] bb9 `rnd-args`, `rnd-neg`). Ours read them to the nearest (steps of
   1E9, then one exact power of ten); it now takes one rounded step of 10 a place. A printed number read back can then
   move by two in the ninth digit where its reading takes 15 steps or more: the old check that it moves by at most
   one was our own assumption, never a record. It is replaced by an exact one: `tests/basic-fp.test.js` checks the
   bytes read, and the text printed again, against `finTen` (`tests/basic/fpmodel.js`), a model written from the rule
   with exact fractions, and keeps the five readings as fixed entries with their bytes.
12. **bb10's numbers. Open** (section 5): what is left of `num-print-big`, `num-literal-bytes` and `fn-last-bit`.
   (a) Decimal conversion now agrees with the recorded tiny values. The first bb15 exponent sweep doubles the
   value with mantissa bytes 89,199,220,238. The third sweeps exact powers of two from 2^-128. Taking at most one
   large step gives the printed texts in both sweeps, including `5.00000001E-39` for 1,89,199,220,238 and
   `7.00000002E-37` for 8,110,50,153,165 in the multiplication series. See section 5 for the rule.
   (b) `LOG`'s
   reduction: found (section 5, 2026-11-28) and recorded by bb13c `fn-log-pow`: `LOG(1)` and 1 to a power are the
   original's. All 29 distinct LOG arguments and all 33 powers now match the BB bytes. (c) `COS(0)`, `SIN(pi/2)`,
   `SIN` at 1/8, 1/4 and 3/8 of a turn, and `TAN` where its cosine is 0 (ours
   `?/0 ERROR`), as bytes. (d) Octal: `&O9`, `&O18` and `VAL("&O19")` (ours takes 9 as a digit and adds: 17, 16, 17;
   the record has only `&O8`, 8).
13. **The cold start's length. Decided** (2026-11-27): exempt from "never faster". Ours reaches its first
   `OK` about 63 fields before the original (bb3 onwards: every record starts 61 to 63 fields later on the original);
   no program can see the time it took to start, and a counted delay to match it would cost about 8 bytes, so the
   boot is not padded. Records' frames are counted from power-on, so timings of two ROMs are lined up from the first
   prompt: `run.js` writes each case's `start` (the frame at which the clean start's `OK` held, after its `CLS`), and a record made
   before it had the field is lined up from its first flag. `compare.js` compares no frame counts (only spans within
   a case: tape motor runs, sound lengths), and the timing tests (`tests/basic-ram-cloadm.test.js`) measure spans between a
   case's own flags and clears, so the boot's length shows in neither.
14. **`EXP`, `LOG`, `SQR` and `^`'s speed. Decided** [BB bb14b time-math]: fields counted by `TIMER` for 120
   passes, the original's against ours: the empty loop 17 against 18, `EXP(2)` 177 against 187, `LOG(.625)` 172
   against 173, `SQR(3)` 360 against 364, `3^.5` 361 against 365, `2^10` 364 against 382, every loop the original's
   or up to 8% more (`tests/basic-timing-math.test.js`). Before the `EXP` and `LOG` from outside (base-2 `EXP` in
   fractional powers of two, `LOG` refitted), ours' `EXP` took about 1.6 times the original's (282 fields). Those
   came with waits sized without these numbers (49,152 cycles in `EXP`, 24,576 in `LOG`, 20 bytes of helpers): `EXP`
   now has none (its own work is already 187 fields), and `LOG` waits 512 cycles (`LDX #64` into `CW0`, at the call
   of its series; 170 fields without it). The 20 bytes go back below `$A000` as `FZERO` and `POS`, moved there so
   that the code below the published call table still ends at `$A000`: the two patches and this sizing together
   cost 0 bytes over the second size pass (16,266, 92 free). Open: only one argument a function is timed. Ours
   per call, by our own count: `LOG(.625)` 22,089 cycles, `LOG(2)` 21,475, `LOG(1.0001)` (through `LOGONE`) 21,940,
   `EXP(0)` 5,231, `EXP(2)` 24,191; `LOG(.625)` is the original's to the field over the empty loop (155 against 155),
   so if the original's `LOG` costs the same at every argument, ours' `LOG(2)` is about 4 fields faster in 120
   passes. A probe of `LOG(2)`, `LOG(1.5)`, `EXP(0)` and `EXP(-50)` as time-math does would settle it.
15. **RENUM's two faults. Closed** (section 2, "`RENUM` checks before it changes": every reference is read and the
   room for each growth checked before any is rewritten, and a reference's length is counted unsigned). As it was
   (ours, on 1bb1676 and since; the original's behaviour from bb15 `renum-errors` and
   `renum-wrap` where it shows it): (a) an `?OM ERROR` while the references grow leaves the program half
   renumbered: the references already rewritten point at the new numbers, the lines keep their old ones (a line of
   30 references to line 2 after `CLEAR 24850`, `RENUM 10000,0,1`: `tests/basic-renum.test.js` checks only that the
   error comes); the room for the growth is to be checked before any reference is rewritten. (b) `RNLEN`, the old
   reference's length, is used as a signed byte, so a reference of more than 127 digits made junk lines of the
   program (130 digits) or hung `RENUM` (196 digits). (c) A
   reference of 64000 or more is `?SN ERROR` as it is reached (bb15 `renum-wrap`, the program unchanged there, its
   one reference the first); one found after others were rewritten leaves those rewritten, as (a). A check of every
   reference before any change, as the room check in (a) wants, would close both: about 25 bytes (30, with (b)).

## 11. Provenance log

Every behaviour fact the ROM relies on, with its source. A fact without a source is not used.

| # | Fact | Source |
|---|---|---|
| 1 | The BASIC ROM occupies `$8000-$BFFF` in 32K mode; the CPU's vectors at `$FFF0-$FFFF` read `$BFF0-$BFFF` | [HW] `js/machines/sam.js`, the SAM data sheet's map type 0 |
| 2 | The text screen is 32 x 16 at `$0400` after reset; VDG character codes: `$40-$7F` normal, `$00-$3F` inverse | [HW] the SAM's reset display offset, the MC6847 data sheet |
| 3 | The keyboard matrix: PIA 0 port B drives the columns, port A reads the rows; the layout | [HW] `js/machines/keyboards.js`, `js/machines/sam.js` |
| 4 | The 50 Hz field sync interrupt reaches the CPU as IRQ through PIA 0 CB1 | [HW] `js/machines/cocopia.js` |
| 5 | 5-byte floating point: excess-128 exponent, 0 = zero, sign in the mantissa's top bit | [MBF] |
| 6 | Program line layout: next-line link, line number, text, 0; end marked by a 0 link | [MBF] descriptions of Microsoft BASIC; to be confirmed by the token probe [BB] |
| 7 | The prompt is `OK`; errors print as `?XX ERROR`, in a program `?XX ERROR IN n`; BREAK prints `BREAK IN n` | [UM] |
| 8 | The error codes and their meanings (NF, SN, RG, OD, FC, OV, OM, UL, BS, DD, /0, ID, TM, OS, LS, ST, CN, UF, FD, AO, DN, IO, FM, NO, IE, DS, NE) | [UM] error message appendix |
| 9 | Variable names: two significant characters; `$` for strings; arrays default to 10 | [UM] |
| 10 | Keyword list (statements and functions) | [UM]; token values from the probe [BB] |
| 11 | SHIFT-0 toggles lower case, shown as inverse; SHIFT-@ pauses; BREAK stops; CLEAR clears the screen; left arrow erases | [UM] |
| 12 | Number printing: leading space or `-`, trailing space, nine digits, E notation | [UM]; the exact boundaries from [BB] |
| 14 | The numeric functions: series after a reduction (turns for `SIN`, `COS` and `TAN`, row 59; base 2 for `LOG` and `EXP`: `LOG` is (ln m / ln 2 + e) ln 2, `EXP` 2^n 2^(t - n) for t = x / ln 2 rounded, n = `INT(t)`, 2^f by a polynomial of our own fit (`EXP2TAB`, fitted so that `EXP(2)`, `SQR(3)`, `SQR(1E30)`, `SQR(1E8)` and the 33 bb13c powers come out as the original's), which gives the real's `SQR(1E10)`, `SQR(144)`, `SQR(65536)` and `EXP(11.5129255)` bit for bit; `LOG`'s series likewise fitted to bb10 `fn-last-bit` and bb13c `fn-log-pow`); the constants (pi, ln 2, sqrt 3 to 36 digits) | [OWN], `tools/basic-consts.js`; the base 2 from [BB] bb2, `fn-sqr-bits`; the coefficients' fit from [BB] bb10 `fn-last-bit`, bb13c `fn-log-pow`; measured against the exact values (`tests/basic-math.test.js`: within 2 units in the last place, `EXP` within 3 + abs(x) (the rounding of t, as the real's), `^` within 64) |
| 15 | `RND`: the seed (`$0116-$0119`, high byte first; `$4FC75259` at a cold start) becomes seed x `$40E64DAB` + `$05B0658B` mod 2^32; `RND(0)` is it / 2^32 with the product's bits 40-47 below it, normalised and rounded; `RND(n)`, n above 0, one step then `INT(x INT(n) + 1)`, each step rounded; `RND(-n)` seeds from the argument's mantissa bytes, then as `RND(0)`; an exponent byte of 0 is 0 whatever its sign | [BB] bb8 `rnd-seq`: inferred by fitting its 434 values and bytes and the seed bytes it saw change (open question 5); bb9 `rnd-args`, `rnd-neg` (2026-11-27): the argument made whole, the order and the roundings fitted to its 171 values and bytes, the zero forms; `tests/basic-rnd.test.js` |
| 13 | The floating-point algorithms (rounding, guard bits, division, scaling by powers of ten). Printing scales a number into [1E8, 1E9) by steps of 1E9 below 1, then by single steps of 10, each rounded, and from 1E9 up by single quotients by 10 only (row 57): the real prints its `SQR(1E10)`, 1E5 - 6 x 2^-15, as `99999.9999`, which four rounded steps give (one product by 1E4 gives `99999.9998`); a number printed and read back (one rounded step of ten a place, row 56) can then print up to two units away in the ninth digit | [OWN], [MBF]; the steps from [BB] bb1, `fn-math` and bb2, `fn-sqr-bits`; tested bit for bit against `tests/basic/fpmodel.js` (`tests/basic-fp.test.js`) |
| 16 | The cassette statements and their syntax: `CSAVE "name"[,A]`, `CLOAD ["name"]`, `CSAVEM "name",start,end,exec`, `CLOADM ["name"[,offset]]`, `SKIPF ["name"]`, `MOTOR ON` / `OFF`; `?IO ERROR` for a tape that will not read | [UM] |
| 17 | The tape's bits: one full cycle per bit, 1200 Hz for 0 and 2400 Hz for 1, least significant bit first | [FMT] published descriptions of the Dragon / CoCo cassette format; the same in the repository's tape code (`js/media/cassette.js`, run as the test oracle) |
| 18 | A block: a leader of `$55` bytes, the sync byte `$3C`, the block type (`$00` namefile, `$01` data, `$FF` end of file), the length, up to 255 data bytes, the checksum (the sum of type, length and data, modulo 256) | [FMT] |
| 19 | The namefile block's 15 bytes: the name padded with spaces to 8, the file type (0 BASIC, 1 data, 2 machine code), the ASCII flag, the gap flag (`$FF` each for a text file), the exec address and the load address (big-endian) | [FMT] |
| 20 | A text (ASCII) program is its `LIST` text, lines ended by a carriage return, in gapped blocks (the motor stops between them). Loading one, every line feed (`$0A`) is dropped as it is read, wherever it is (after or before a carriage return, alone between two lines, inside a keyword, first in the file); only a carriage return ends a line, and a last line with none is not stored | [FMT]; [BB 532], [BB 558] (`tests/basic-cload-line-ends.test.js`) |
| 21 | Our writer: 256 leader bytes before every block and one `$55` after it; a square wave on the DAC, 812 cycles for a 0 and 434 for a 1 (about 1094 and 2048 Hz) plus the byte's own work; about half a second of motor run before a block written after the motor was stopped, and the motor stopped after every namefile | [FMT] for the block layout, which the repository's encoder (`buildCas`) also writes; the wave is [OWN]; the leader, the bit times and the wait (`CH0`, `CH1`, `CDELAY`) fit the original's motor runs of blocks of known bytes to within 0.01 field: [BB] bb4 `cas-save-load`, `cas-files`, bb8 `cas-data2`, `cas-data-errors` (2026-11-26) |
| 22 | The cassette hardware: the DAC (PIA 1 port A bits 2-7) drives the output, PA0 reads the input, CA2 runs the motor; the CPU clock is 888625 Hz | [HW] `js/machines/cocopia.js`, the machine's `tickHz` |
| 23 | `CLS c` fills the screen with colour c, 0-8; a colour's block is the semigraphics-4 character with all four elements lit and the colour in bits 4-6 (0: black, no element lit). A colour is truncated (8.5 is 8, 9.5 is 9). A colour 9-255 is no error: the screen is not cleared, one line of text is printed, the same for every colour, then an empty line; past 255, below 0 and `1E3`, `?FC ERROR` | [UM] for `CLS c`; [HW] the MC6847 data sheet for the character; [BB] bb2, `screen-cls` for 0-8 and the local-only `screen-cls-range` and its boundary run (8/9, 255/256, -1, 8.5, 9.5, 255.9, 1E3) for the shape past 8 (on the original that line is ROM text, 21 characters); ours prints our own line there, `MADE WITHOUT PEEKING` (`OK BOOMER` for 67, [OWN]), never the original's text: a deliberate difference (section 13) |
| 24 | `BREAK` and `BREAK IN n` follow one carriage return whatever the column, after `STOP` and after BREAK (in a program and in `INPUT`): an empty line when the cursor was at the start of a line, else just the end of that line (`PRINT "X";:STOP` shows `X`, then `BREAK IN 10`); an error message does not | [BB] bb1, `flow-cont` (and `io-data`, `review-fixes` for errors); bb2, `flow-stop-col` |
| 25 | `CONT` after a program ran off its end is no error: it ends again (`OK`) | [BB] bb1, `flow-cont` |
| 26 | `SQR(x)` is not a square root rounded once: `SQR(1E10)` prints `99999.9999` and is 1E5 - 6 x 2^-15; `SQR(144)` is 12 - 3 x 2^-28, `SQR(65536)` 256. Ours is `x^.5`, `EXP(.5 LOG x)` with `LOG` and `EXP` in base 2 (row 14), which gives those bits; `SQR(1E8)` (the real's is 1E4 + 2 units, ours 1 unit) and `SQR(.5)` still differ in the last place (`TAN(1)` now matches: row 59) | [BB] bb1, `fn-math`; bb2, `fn-sqr-bits` |
| 27 | `DEF FN` with a string name (`DEF FN A$(X)=...`) is `?TM ERROR` when the `DEF` runs | [BB] bb1, `fn-misc` |
| 28 | `RESTORE` takes no line number: `RESTORE 20` is `?SN ERROR`; a bad number in `DATA` is `?SN ERROR` in the `DATA`'s line | [BB] bb1, `io-data` |
| 29 | `PRINT USING` E notation: with no `+` or `-` in the field, its first place is the sign's (a space or `-`): `"##.##^^^^";12345` is ` 1.23E+04`. When that place is the last before the point it shows `0` for a positive number (`"#.##^^^^"`: `0.12E+04`, `-.12E+04`); with no `#` before the point it is the first place after it, always `0`, and a `-` does not fit (`".##^^^^"`: `.01E+05`, `%-.01E+05`). Ten places print right (` 100000000E-08`); eleven print a value ten times too small (`  100000000E-09`), and ours reproduces it: the digits stay FOUT's nine, the exponent is counted for ten digits and the tenth place shows nothing, so the body is one shorter and lies a place further right. The same rule holds for other values and a sign of the field's own; in a field with a point the tenth place, a decimal, shows `0` instead (`"#######.####^^^^";12345` is ` 123450.0000E-01`). A field with ten places before the point and none after it is [OWN] (as with no point). Twelve print garbage (`%1000000000E-10`, then `?SN ERROR IN 0`: the field has run over the original's own memory); ours keeps `?FC ERROR` there (section 13). On a fresh machine of its own [BB bb10 `using-wide12`] the same field gives `%1000000000E-10` for 1 and `%1234500000E-06%-1000000000E-10` for 12345 and -1, then `PRINT 1+1;"STILL"` works: ten digits after a `%`, an exponent that fits neither ten nor twelve places (1 is shown E-10, 12345 E-06); still `?FC ERROR` on ours by the standing decision | [BB] bb1, `print-using`, `review-fixes`; bb2 and bb3, `print-using-exp`; bb10, `using-wide12` |
| 30 | `VAL` puts a 0 after its string while it reads the number and an error leaves it there: after `40 X=VAL("1E99")` overflows, `LIST 40` shows `40 X=VAL("1E99` | [BB] bb1, `review-fixes` |
| 31 | `PRINT @n, USING ...` | [UM] (both forms documented); found by the corpus programs |
| 32 | `ELSE` and `'` are stored with a `:` before them (`END:ELSE` is `8A 3A 3A 84`, `PRINT'A` is `87 3A 83 41`, `THEN 10 ELSE 20` ends `30 20 3A 84 20 32 30`); ours does not show that `:` in `LIST` [OWN, case `crunch-else`] | [BB] bb1, `probe-tokens` |
| 33 | `RENUM` follows the line numbers after `GO TO`, `GO SUB`, `THEN`, `ELSE` and in `ON`'s lists; a number after `RUN` or `RESTORE` is left as it is. A reference of 64000 or more (`GOTO 65541`, 65536, 65535, 99999) is `?SN ERROR`, the program unchanged when it is the first reference (ours: wherever it is, and after an `?OM ERROR` too [OWN], section 10 item 15; the bound 64000 itself is `LINGET`'s, not recorded); a last new number past 65535 (`RENUM 10,0,33000` on three lines) or past 63999 (`RENUM 63999,0,1`), or a step of 0, is `?FC ERROR`; `RENUM 0,0,10` is accepted | [BB] bb2, `renum`; bb15, `renum-wrap`, `renum-errors` |
| 34 | A number's exponent is read into one byte that wraps: `VAL("1E997")` is no error (997 is 229 in a byte, -27 as a signed one: ours reads 1E-27), where `VAL("1E99")` is `?OV ERROR` | [BB] bb2, `str-val-cut` (no error; the value is our inference, not yet observed) |
| 35 | The cursor's state is in RAM: `$0088-$0089` the address of the cell it is at (big-endian; poking it moves the blinking cell), `$008F` the blink countdown; `$0097-$0098` a delay (big-endian), 1,118 (`$04 $5E`) at the first prompt: the cursor's delay, ours (the specification calls it the keyboard's debounce delay; row 67) | [BB] black-box observation (2026-11-25) for `$0088-$0089` and `$008F`; [OWNER-SPEC] for `$0097-$0098`; its value [BB] bb10 `scr-prompt-idle` (2026-11-27) |
| 36 | While BASIC waits for a key the countdown is decremented (unsigned: 0 goes to 255 with no blink); the decrement that reaches 0 transforms the cell and the countdown is reloaded with 50, so a countdown of 2 blinks on its second decrement and a transition takes 51 writes of `$008F` (the reload and 50 decrements). About 9,177 cycles per decrement and 456,471 per transition (513 ms) in 32K mode | [BB] black-box observation (2026-11-25) |
| 37 | In 32K mode (the Dragon 32 and the Dragon 64's 32K mode alike) a transition toggles bit 6 of the byte and keeps the others: $20 and $60, $41 and $01, $FF and $BF | [BB] black-box observation (2026-11-25); that the Dragon 32 is the same, [OWNER-SPEC] |
| 38 | A key accepted: the first write to the cursor's cell is `$60`, and `$008F` is not touched | [BB] black-box observation (2026-11-25) |
| 39 | No statement of a running program sees `$008F` change, printing included: `GOTO` loops, `PEEK`, `INKEY$`, empty `FOR` loops, `PRINT` with and without a scroll, `PRINT @`, `CLS`, a semigraphics block; it counts only in the keyboard wait (at the prompt and in `INPUT`) | [BB] black-box observation (2026-11-25): `cursor-print` (bb3) and its re-check (reconcile, 2026-11-25), which replaced an earlier reading made between frames from outside the machine |
| 40 | The cursor is updated by the keyboard wait, not by a timer, with a fixed delay after each update; the address is read from RAM at each transition; no copy of the byte under the cursor is kept; moving the cursor does not restart the blink | [OWNER-SPEC] |
| 41 | Native 64K mode (not built): a transition writes `$8F` over `$AF` and `$AF` over anything else; about 9,885 cycles per decrement, 475,692 per transition | [BB] black-box observation (2026-11-25) |
| 42 | The field interrupt, from its entry to its `RTI`, takes 104 cycles: it lengthens the period it falls in by that much (octave 1's C to G medians are 104 cycles over their periods); ours pads `IRQSRV` to the same (it took 66) | [BB] bb2, `snd-play-pitch` (docs/clean-room-basic-p2.md section 6) |
| 43 | A cassette read (`CLOAD`, `CLOADM`, `SKIPF`) clears the screen and shows `S` in the top-left cell; that letter changes between normal and inverse once a block, at the block's leader; a namefile met puts its name on the top row from the third cell; a file passed over is cleared away at its end-of-file block and `S` put back; the file wanted shows `F` (written after the name); the prompt or the error goes on the second row | [BB] bb4 `cas-cloadm`, `cas-save-load`, `cas-skipf` (top-row flags); bb5 `cas-display`, `cas-errors` (flags, `clears`, pictures); the 192/4 alternating-window model and the end state after several data blocks are [OWN] |
| 44 | `CLOAD` of a data file is `?DS ERROR` after its end-of-file block is read (its one record the block's last); of machine code, `?FM ERROR` right after the namefile | [BB] bb5 `cas-errors` (2026-11-25) |
| 45 | `?IO ERROR` during a load leaves the file open: the next `SKIPF` is `?AO ERROR` and does not run the motor; `CLOAD` after it works | [BB] bb5 `cas-errors` (2026-11-25); bb8 `cas-left-open` (row 50) |
| 46 | `LIST`: a line that ends at the right edge of the screen (its last row full) is followed by no empty row; at most 249 characters of a line's text are shown (longer lines come only from tapes); written to the tape (`CSAVE ,A`) every line still ends with its carriage return [OWN] | [BB] the real records of the 36 programs in the corpus (2026-11-25): every listing identical to ours with this rule |
| 47 | `CLOAD`: a program ends at its end marker (the first link of 0); what the tape holds after it is not part of the program and is never listed | [BB] corpus records (two programs with bytes after the marker) |
| 48 | `DRAW` (and `PLAY`, which reads its string the same way [OWN]): spaces before a number are passed over, so `DRAW "C"+STR$(5)` works | [BB] corpus records (a program whose run goes on, on the original, past such a `DRAW`) |
| 49 | Cassette data files: `OPEN "O"` writes a type-1 namefile (ASCII and gaps `$FF`, exec and load 0 on a fresh machine), the records go in a data block written at `CLOSE` with an end-of-file block, the motor run for each of the three; a number printed to the tape has no space after it and `;` and `,` end the record (`HELLO`, CR, ` 42`, CR); `OPEN "I"` in a program shows nothing on the screen (typed: row 65); `INPUT #-1,A$` takes a whole record with its commas, leading spaces dropped, `LINE INPUT #-1` keeps them; `EOF(-1)` ends the loop after the last record; then `?IE ERROR`; `PRINT #-1` with no file `?NO ERROR`, `INPUT #-1` in direct mode `?ID ERROR`; `CLOSE` closes it (`CLOSE #-1`, `CLOSE -1`); the forms without `#` | [UM] for the statements; [BB] bb4 `cas-files` (2026-11-25: its transcript, block summaries, data hash and motor runs); the rest in row 51 |
| 50 | The motor and the display while reading: the motor stops after every namefile read and starts again 0.13-0.15 field later, and after each block of a gapped file (the last namefile's gap flag) passed, skipped or loaded, not of machine code or a tokenised program; a text program's lines take about a field each between its blocks; a bad block in a file passed over is `?IO ERROR`; a line without a number is `?DS ERROR` when the next line is begun (at once with more in its block), the lines before it kept; in a running program `CLOAD`, `CLOADM` and `SKIPF` show nothing (no clear, no letter, no name, no blink: a text `CLOAD` blinks again for the blocks after its first, the program gone) and `CLOAD` ends at `OK`, the others going on with the statement; `CLOADM`'s exec address at `$9D-$9E`, its offset added, the namefile buffer at `$01DA`; `OPEN`, `CSAVE` and `SKIPF` refuse a file left open with `?AO ERROR`, which leaves it open, while `CLOAD` goes ahead; `EOF(-1)` of the file `?IO ERROR` left open is -1 | [BB] bb8 `cas-multi`, `cas-left-open`, `cas-in-program`, `cas-cloadm2` (2026-11-26: transcripts, `clears`, top-row flags, motor runs) |
| 51 | Data files: no blink and nothing on the screen, reading or writing, in a program (typed `OPEN "I"`: row 65); `OPEN "O"` builds its namefile in the block buffer over the last record written (exec and load its bytes 11-14); `RUN` closes an open file as `CLOSE` does, `NEW`, an error and `?AO ERROR` do not; `OPEN` to `#0` or `#-2` is no error and writes nothing; `INPUT #-1` with items left in a record drops them, no `?EXTRA IGNORED`; a bad number `?FD ERROR`; `OPEN "I"` of machine code or of a tokenised program `?FM ERROR`, of a program as text read as records; `EOF` and `INPUT #-1` of a file open for output `?FM ERROR`; a second `OPEN` `?AO ERROR` | [BB] bb8 `cas-data2`, `cas-data-errors` (2026-11-26: transcripts, block summaries with the namefiles' fields, data hashes, motor runs) |
| 52 | `NOT` straight after a relation or another operator is an operand: `NOT` and the relation after it, as at an expression's start, so `1<NOT 0` is 1<(NOT 0), 0; `1=NOT 0` 0; `5+NOT 0` 4; `2*NOT 0` -2; `-NOT 0` 1 (no `?SN ERROR`). `NOT` first still applies to the relation after it (`NOT 0<1` is 0), and `1 AND NOT 0` is 1. Where its operand ends after an operator (`1<NOT 0+1`, ours 1<(NOT 1)) is our inference: no record has an operator after that operand | [BB] bb9 `expr-not` (2026-11-27) |
| 53 | `PRINT USING`: a fixed field's number of more than 32 bits once scaled to its decimals prints its digits as any other, nine significant then zeros (`"#####.#####";100000.5` is `%100000.50000`, too wide by one; `"######.#####"` gives `100000.50000`, `"#####.#####";99999.5` `99999.50000`); ours takes `FOUT`'s nine digits and zeros up to 20 digits, and from 2^66 on prints `%` and the number scaled to its decimals as `PRINT` has it, without its sign [OWN]. An E field with a sign's place (no `+` or `-`) whose rounding carries out puts the 1 in the sign's place and keeps the exponent: `".##^^^^";999999999` is `.10E+10`, `99999999` `.10E+09`, `"#.##^^^^";999999999` `1.00E+09` (ours renormalised: `.01E+11`, `.01E+10`, `0.10E+10`). A negative number then has no place for its `-` and prints after a `%` (`"#.##^^^^";-999999999`, `%-1.00E+09`; recorded in bb10 `using-exp-edge`). A field with a `+` or `-` of its own does not renormalise either: the 1 takes a place the field has not got, so it prints after a `%` (`"+.##^^^^";999999999` is `%+1.00E+09`, `-999999999` `%-1.00E+09`, `99999999` `%+1.00E+08`; ours renormalised, `+.10E+10`) | [BB] bb9 `print-using-odd` (2026-11-27); bb10 `using-exp-edge` (2026-11-27) |
| 54 | `$0115` is 128 at a cold start; `RND` neither reads nor writes it, and NEW, CLEAR and RUN leave `$0115-$0119` as they are | [BB] bb9 `rnd-state` (2026-11-27) |
| 55 | `RND`'s time grows with the seed's bytes and bits that are not 0: 500 passes of `R=RND(A)`, A = 0, 6, 1E9, .5, -1, -3, -1.99999999, take 162, 299, 276, 217, 115, 116, 178 fields (ours now 162 to 7.4% more: section 5) | [BB] bb9 `rnd-timing` (2026-11-27) |
| 56 | Reading a number: 4294967296 is 2^32 exactly; 1E38, 1E30, 1E-30, 1.00000001 and .999999999 are one or two units above the nearest, as one rounded product or quotient by 10 a place gives (ours reads all six so now: open question 11; the old "at most one unit" round-trip bound was our assumption, not a record) | [BB] bb9 `rnd-args` (`RND(4294967296)`, `RND(1E38)` from 9 seeds), `rnd-neg` (the seed each negative argument leaves) (2026-11-27) |
| 57 | Printing from 1E9 up scales by single quotients by 10, each rounded: 8E37's bytes print as `8E+37`, 9.99999999E17's as `9.99999999E+17`, 2^60 as `1.15292151E+18`; seed 3's `RND(1E38)` (254,112,189,194,29) as `8E+37` | [BB] bb10 `num-print-big` (its 27 values), bb9 `rnd-args` (2026-11-27) |
| 58 | A 0 below the smallest number is stored with a mantissa: 2.9E-39 as 0,124,160,41,60, 1E-39 and 1E-40 as 0,32,0,0,0; 1.70141183E38 is 255,127,255,255,248 and 1.7014119E38 and 1E39 `?OV ERROR` | [BB] bb10 `num-literal-bytes` (2026-11-27) |
| 59 | `SIN`, `COS` and `TAN` in turns (section 5): x / 2 pi less its `INT`, folded by rounded steps at 1/2 and 1/4; `COS(x)` = `SIN(x + pi/2)`; `TAN` from the one f; values for every argument (0 from 1E10 on) | [BB] bb10 `fn-trig-big`, `fn-last-bit` (2026-11-27) |
| 60 | `VAL` reads `&H` and `&O` as an expression does, after spaces (`VAL(" &H10")` 16, `VAL("&HFFFF")` 65535, `VAL("&H10000")` and `VAL("&O200000")` `?OV ERROR`, `VAL("&H")` and `VAL("&HG")` 0, `VAL("&H1G")` 1, `VAL("&17")` 15), not after a sign (`VAL("-&H10")` 0); an octal number takes 8 as a digit (`&O8` and `VAL("&O8")` 8; 9 and adding, not ORing, are our inference) | [BB] bb10 `num-val-hex` (2026-11-27) |
| 61 | `PRINT USING` of a number of 1E9 or more in a field without `^^^^` is `%` and the number as `PRINT` has it, its sign dropped, whatever the field (`"##";1E9` `% 1E+09`, `"##.##";1E20` `% 1E+20`, `"#####.##";-7.4E19` `% 7.4E+19`, `"**$##.##";1E22` `% 1E+22`); ours scaled the number by its decimals first (`% 1E+22` for `"##.##";1E20`) and printed 1E9 as `%1000000000` | [BB] bb10 `using-exp-edge`, `num-print-big` (2026-11-27) |
| 62 | A block written after the motor started: a leader of 256 `$55`, then a pause that grows with the block's length (the checksum worked out), then the block's own `$55` and `$3C`: the tape decoder reads 258 `$55` before a block of 8 data bytes or fewer, and 1 (2 after an earlier block) before one of 10 or more, the pause splitting the leader off; a data byte takes 36 cycles more than a leader byte to write | [BB] bb10 `cas-timing`, `cas-close-pending`, `cas-ascii-save` (2026-11-27: the block summaries' leaders, the motor's runs); 19 cycles a byte for the pause, and where it is, ours [OWN] |
| 63 | `CSAVE ,A` writes a carriage return before the listing, each line ended by its own; an empty program writes a data block of one CR; every namefile (`CSAVE`, `CSAVE ,A`, `OPEN "O"`) takes its exec and load addresses from bytes 11-14 of the block buffer as it was; a tokenised program's data does not go through the buffer | [BB] bb10 `cas-ascii-save`, `cas-timing` (2026-11-27: the data blocks' hashes, the namefiles' fields) |
| 64 | Reading: after the motor starts the original waits before it listens (on the deck before 0.4.3 a block left with 2 `$55` before it by the decoder was missed, `?IE ERROR IN 10`; with the 0.4.3 deck, which plays each block's gap and leader, every block is read, on the original as on ours: [BB] bb25 `cas-big-read`); a record read by `INPUT #-1` takes about 0.11 field more than ours did, a character printed to the tape about 200 cycles less, a line of `CSAVE ,A` about 6,600 cycles more | [BB] bb10 `cas-timing` `data-read`, `data-write`, `csave-ascii`; `cas-close-pending` `open-l-m`; `cas-ascii-save` (2026-11-27: the motor's runs) |
| 65 | `OPEN "I"` typed shows the search as `CLOAD` does (the screen cleared, `S`, the name, `F`) and reads the file's first data block (the `F` changes); after `?IO ERROR` left a file open, `CLOSE`, `CLOSE #-1`, `RUN` and a `CLOAD` of another file close it, `NEW`, `CLEAR`, an error (`?/0`), `MOTOR` and `SKIPF` (`?AO ERROR`) do not | [BB] bb10 `cas-left-open2` (2026-11-27: the clears and the top-row flags) |
| 66 | `PLAY` writes the DAC four times a period: the middle level (31), the high, the middle, the low; a note can stop after any of the four, and the next sound starts from the level it stopped at (the first level of a tone is that one, typed or in a program); `O1C-` and `O5B+` are `?FC ERROR`. `SOUND` too writes four times a period with three levels; a pause writes about every 865 cycles | [BB] bb10 `snd-play-dac` (2026-11-27: the tones' writes, levels and first levels); bb2 `snd-sound` (writes and levels, recorded before they were compared), `snd-play-length` `pause4`, `pause8`, `pause16` (the writes); the middle level's length and a pause's level, ours [OWN] |
| 67 | `$0097-$0098` is 1,118 at the first prompt, and still after a few lines; a key is not taken 1,118 passes later (a debounce of that length makes our typed lines about 7,000 cycles later than the original's: the sound records' starts), so ours keeps its debounce at 300 passes and reads `$0097-$0098` as the cursor's delay, the specification's 1,118 passes (less 55, our scan being slower); the cursor's blink half-cycle is 13 pictures of 2 fields, as ours | [BB] bb10 `scr-prompt-idle` (2026-11-27: the transcript and 100 pictures); bb2, bb10 the sound records' starts; [OWNER-SPEC] the delay's 1,118 passes |
| 68 | The interpreter's costs (section 2, the original's cost model): a digit of a number by the number so far and the digit's bits, the same in a constant, `VAL` and `READ`; a 0 about 925-1000 cycles; a product by its right operand's bytes and bits, not its left one's; `INT` 23 cycles a place it drops; `AND` alike for small and large operands; `MOTOR ON` waits about 25.4 fields with `TIMER` counting, and again when the motor already runs; `MOTOR OFF` of a motor that is off takes nothing | [BB] bb10 `time-literals`, `time-ops`, `time-mul`, `time-int`, `time-motor` |
| 69 | The published entry points: a jump at `$8006`, `$8009`, `$800C`, `$800F`, `$8012` (keyboard, cursor blink, screen, printer, joysticks), `$8015`-`$8027` (the cassette: relay on, off, prepare to write, write a byte, prepare to read, read a byte, read a bit), a word at `$A000`, `$A004`, `$A006`, `$A008`, `$A00C` (the page leaves out `$A002`, which ours fills for CMOC programs: [BB 561], section 3); nothing published at `$8000-$8005` or after `$8027`; `$8B2D`, `$8C37` and the RAM hooks at `$015E-$01AF` (section 3) | [DOC] Dragon Data Ltd, "Dragon 32 Information for Machine Code Users!" (March 1983), printed pp. 4-5 and PDF p. 7, read from the page images (the text layer has OCR errors) and checked cell by cell by the maintainer's side (2026-11-27) |
| 70 | `EDIT n` prints the line as `LIST` does (a line of 32 characters with an empty line under it), then the line's number and a space again, and takes keys, each command after an optional count n (1 when none is typed): ENTER shows the rest of the line and stores it as a typed line is stored (no `OK` after it, in direct mode or in a program, which ends there); E stores it without showing the rest; Q leaves it as it was (`OK`); A starts again from the line as stored (an insertion dropped); X shows the rest and inserts what is typed; I inserts at the cursor; L shows the rest and starts the line again (a third copy); space moves n characters on, showing them; H deletes the rest and inserts; nD deletes n characters, showing nothing for them (`2D` on `PRINT 7` leaves `INT 7`); nC changes n characters, each key typed shown in place of one (`2CZY` on `PRINT` leaves `ZYINT`); nS c moves on to the n-th c after the cursor; nK c deletes up to it (`2K"` on `PRINT "ABC"` leaves `"`), and with no such c deletes the rest; in insertion LEFT takes the last character out and SHIFT with the up arrow goes back to the commands; BREAK does nothing. `EDIT 99` with no line 99, and `EDIT` with no number, are `?UL ERROR`; `EDIT 10X` is `?SN ERROR` (`EDIT 10:PRINT 5` edits line 10). Ours [OWN]: where S leaves the cursor (the records show only that S then ENTER leaves the line as it was), C at the line's end and LEFT at the text's start do nothing, control keys in C and insertion do nothing, a count is taken modulo 256, after a `POKE 111,254` both copies go to the screen (`DEVNUM` 0), A, L and E end the copy on the screen with a carriage return even at column 0, and a line of 250 characters with its number takes no more (a stored line that lists longer is cut there) | [BB] bb10 `stmt-edit`; bb11 `stmt-edit2`, `stmt-edit3`; bb12 `stmt-edit4` to `stmt-edit4e`; bb6 `edit-digit-split`; bb13c `stmt-edit5`; bb15 `stmt-edit6` to `stmt-edit6f` (after `PRINT "XY";` the first copy follows XY on its row) |
| 71 | LLIST sends each line as LIST shows it and a carriage return (no line feed), `LLIST 20` the one line; `PRINT #-2` formats as on the screen (its comma and `TAB(` by the printer's own column [OWN]) (a space after a number, `;` at the end no carriage return) and `PRINT #-2` alone is a carriage return; ours waits while the printer is busy (PIA 1 PB0 high); the bytes go out on PIA 0 port B, each taken at a rise of PIA 1 PA1 that leaves the DAC's bits as they are. bb10 `stmt-printer` and bb6 `famous-pokes`, where the original waited with no printer, were recorded on an emulator that read PB0 as the 6551's receive data, idle high (busy); on a Dragon, PB0 is the printer's BUSY on every model, so those two are to be recorded again on an emulator with that fixed (CLOADM 0.4.1) and the wait is not taken from them | [BB] bb11 `stmt-printer2` (2026-11-27, with the printer ready: 49 bytes); [DOC] Dragon Data Ltd, "Dragon 32 Information for Machine Code Users!", the `$FF22` entry (PB0 the printer's busy input) |
| 72 | A bare `EXEC` at a fresh prompt calls the address a cold start leaves at `$9D-$9E` and returns, with no error; ours seeds there an RTS of its own (`EXRTS`), not the original's address. A 0 POKEd there is refused (`?FC`) rather than run | [BB 532] (`tests/basic-exec-default.test.js`); [OWN] the address and the refusal |
| 73 | The RAM character-fetch entries, embedded text pointer and replaceable jump, and the lifetime, lookup and result rules of USR (section 15) | [OWNER-SPEC] Step 3, 2026-11-29, including the maintainer’s black-box measurements. The named increment and extended load are permitted interface data. The flag code and FC target are ours. |
| 74 | For decimal output below 1, one rounded product by 1E9 followed by single-place products reproduces the 31 literal or computed values and three 40-value packed sweeps. The 7 × VAL("1E-37") input prints as `7.00000002E-37`. | [BB] bb15 `num-tiny-print`, bb12 `num-small-mul`, bb8 `rnd-seq` |

The log grows with every milestone; black-box facts are added with the date of the run they came from.

## 12. The cassette (P1b)

`basic/cassette.inc`. A tape is read and written by the CPU alone [HW]: the 50 Hz interrupt is off while it times
the tape (so `TIMER` does not count then [OWN]). Every block read or written goes through one 255-byte buffer,
`BLKBUF` at `$01DA`, as on the original ([BB] bb8 `cas-cloadm2`, `cas-data-errors`).

* **Reading a bit:** the time from one rising edge of PA0 to the next, counted in loop passes; fewer than `CTHR` is a
  short cycle, a 1. BREAK is not looked at while the cassette reads: a search on a tape with no such file goes on, motor
  running, until a reset, as on the original ([BB] bb5, `cas-errors`: BREAK held, then no `OK` in 10 s); if the input stays quiet after a bit's high half, that half alone decides the bit (`CTHRH`), so a tape that ends right
  after its last block's checksum, with no `$55` after it (as many archived `.cas` files do), still loads.
* **Finding a block:** bits are shifted in until the last eight are `$3C` after a leader (`$55`, or `$AA` a bit
  out) has been heard; then the type, the length, the data and the checksum.
* **Finding a file:** namefile blocks are read until one has the name asked for (any, without a name). Blocks with
  a bad checksum are passed over while searching for a namefile; a file passed over (its namefile met) is read to
  its end-of-file block, and a bad block in it is `?IO ERROR` there, as in the file found ([BB] bb8 `cas-left-open`:
  `SKIPF` over `BAD`, `f BAD`, `?IO ERROR`; `CLOAD "GOOD"` passing it, `S BAD`, `?IO ERROR`).
* **The motor while reading** (`CRDBLK`; [BB] bb8 `cas-multi`, `cas-cloadm2`, `cas-left-open`: the motor's runs): a
  motor that was off is given `CDELAY`, about half a second, before the leader is listened for ([BB] bb10 `cas-timing`
  `data-read`, on the deck before 0.4.3: a block left with 2 `$55` before it after a stop was missed, `?IE ERROR IN
  10`; a block with a leader of 128 is read, its run ending where the original's does). With the 0.4.3 deck no recorded
  case shows that wait ([BB] bb25 `cas-timing`, `cas-big-read`). It
  stops after every namefile read, whatever the file and whether it is wanted, and starts again for the next block
  0.13-0.15 field later (ours: a short wait, `NFDLY`, when nothing is shown, the name's display otherwise, about 0.2
  field); after each block of a gapped file (the gap flag of the last namefile read, kept in `CFGAP`: a search that
  starts in the middle of a file uses that file's; a CLOADM reads it once, before its first data block, so a file loaded over `CFGAP` keeps its own setting) it stops too, passed, skipped or loaded, and starts again at once
  (or once the lines are in: a text program). Machine code and a tokenised program run from their first data block
  to the end of file in one go (`cas-cloadm2`: `BIGMC`, 137.43 then 118.02 fields), and the motor stops after their
  end of file too ([BB] bb6 `cas-errors`: `CODE` passed over in a search, a stop after its end of file).
* **The display** (`CFIND`, and `CRBLK` for the blink), from the top-row flags and `clears` of [BB] bb4 `cas-cloadm`,
  `cas-save-load`, `cas-skipf` and bb5 `cas-display`, `cas-errors`, and the pictures of bb5 (read cell by cell
  against the MC6847's characters), when the cassette is not quiet (`CQUIET`: a data file, or a program running,
  shows nothing, below):
  * `CLOAD`, `CLOADM` and `SKIPF` clear the screen first (the line typed is wiped, not scrolled), then put `S`
    (normal) in the top-left cell; the cursor goes to the start of the second row.
  * The top-left letter changes once per block. On a motor restart, the reader waits for 192 overlapping
    alternating eight-bit windows. At 1,200/2,400 Hz this puts the change about six PAL fields into a long
    leader. On a continuous read it takes four windows. Sync after a shorter leader completes the pending
    change. Sync without a leader is ignored. A lone trailer produces no extra flash (bb6 `cas-errors`).
    The counts are our model. bb5 `cas-display` records the first three changes at 106, 194 and 258 fields
    from the initial clear. Ours gives 106, 194 and 259. All five saved
    pictures match pixel for pixel, including the normal `S` while skipping.
  * A namefile met puts the file's name in the top row from the third cell (`S` is then inverse, changed by that
    namefile's leader, so the row reads `s NAME` until the next block). A file passed over is read to its
    end-of-file block, then the screen is cleared again and `S` put back. A search that starts in the middle of a
    file (the tape left after a namefile by `?FM ERROR`) does not clear at that file's end: only a file whose
    namefile it met is cleared away (bb5 `cas-errors`: the third `CLOAD`, `S` changing at `CODE`'s data and end of
    file, no clear, then `F PROG`). The file wanted gets
    `F` (normal) in the top-left cell, written after its name (the flags show the row with the name when the `F`
    lands); its blocks then change the `F` as they come. `SKIPF` shows the file it passes as found, `F NAME`.
  * The prompt or the error prints on the second row, under the top row as it was left: after a load of one data
    block `F NAME` (the data block's leader made it `f`, the end of file's `F` again), after `?IO ERROR` on a bad
    block `f NAME` (the bad block's leader made it inverse) [BB bb5 `cas-errors` clears: `f BAD`, `?IO ERROR`].
    A file of several data blocks ends with `F` or `f` by their number ([BB] bb8 `cas-multi`: `F LONG` after three).
  * In a running program (`CURLIN` not `$FFFF`) `CLOAD`, `CLOADM` and `SKIPF` show nothing: no clear, no letter, no
    name, no blink; `CLOADM` and `SKIPF` then go on with the statement, `CLOAD` ends at `OK` ([BB] bb8
    `cas-in-program`, `cas-cloadm2`: the screen goes on unbroken, no top-row change for `CLOADM` and `SKIPF`). A
    `CLOAD` of a text program sets `CURLIN` to `$FFFF` once its first data block is read (the program is gone), so
    the blocks after it blink as in direct mode: the top-left cell of whatever is on the screen (`cas-in-program`:
    one change for each program of one data block, at its end of file, `oK`).
* **Later motor starts and field phase.** The last two starts in the bb8 `cas-cloadm2` window include a
  typed `RUN`, a PEEK loop and the next typed load. They now measure 1,982.07 and 2,069.92 fields (recorded
  1,980.35 and 2,068.13). Both exceed the one-field tolerance. The input recheck stays at 300 passes (2,400
  cycles): 333 moved these two starts by less than a field and changed two sound records (`snd-play-persist`'s
  variables from 2 tones to 3, `snd-play-stop`'s write counts) for no verdict gained. bb11 `cas-skipf-end` prints
  `3 0 2 0 0`. These are readings of the field counter during this run. The recordings do not identify a
  separate SKIPF delay. Two other late restarts occur inside a single ASCII load, while its text lines are
  tokenized. bb4 `cas-save-load` run 5 now starts at 414.83 (recorded 413.83), and bb12 `cas-cload-clear`
  run 6 at 442.22 (recorded 442.01). Both ASCII-load starts are within the comparator's one-field limit.
* **bb27 cassette probe, motor starts (open).** On both of its tapes, the damaged one and the control, the
  first run lasts 137.46 fields (recorded 137.45) and the second starts at 137.52 (recorded 137.49), within the
  one-field limit; the third starts at 342.41 (recorded 337.02), about 5.4 fields late, and the control tape's fourth
  at 380.65 (recorded 375.02) follows it. Screens, transcripts and run lengths match. `tests/basic-bb27.test.js` pins
  our readings so that any change shows; the gap to the recording stays open.
* **`CLOAD`:** a tokenised program goes to the start of the program area, its links are rebuilt (it may have been
  saved at another address), the variables are cleared, then `OK`. There must be room for a whole block below the
  stack before each one is read, or `?OM ERROR` [OWN]. A text program, and a data file (type 1) [BB bb5
  `cas-errors`], is read a block at a time, the motor stopped after each (it is gapped), and each line goes in as if
  typed, about a field a line on the original ([BB] bb8 `cas-multi`: 4.81, 5.83 and 3.67 fields for `LONG`'s 5, 6 and
  4 lines). The token tables contain no word that prefixes another. On tape input the tokenizer returns on the
  first complete match. It keeps the per-line `CLNDLY` wait and charges 52 five-cycle passes for each raw
  remark byte copied, including its terminator. The three cumulative starts after processing those blocks
  are 294.84, 403.09 and 482.54 fields (original 294.51, 402.58 and 482.31). A line without a number is `?DS ERROR` when
  the next line is begun, or the file ends: the lines before it stay ([BB] bb8 `cas-multi`: `f NONUM`, `?DS ERROR`,
  `10 PRINT "BEFORE"` listed; the motor ran for `NONUM`'s first block only, and the next search went on from its
  second), so the error comes at once when more follows in the line's block, and after the next block is read when
  the line is its block's last (bb5 `cas-errors`: the data file `NOTES`, whose one record is its block's last:
  its end-of-file block read first, `F NOTES`, `?DS ERROR`). On another error the half-loaded program is cleared.
  Machine code (type 2) or a type past it: `?FM ERROR` [BB bb5 `cas-errors`: `F CODE`, `?FM ERROR`].
* **A file left open:** `?IO ERROR` during a load leaves the cassette file open, at its end (`EOF(-1)` -1, `PRINT
  #-1` `?FM ERROR`: [BB] bb8 `cas-left-open`). While a file is open (this one, or one `OPEN` made) `OPEN`, `SKIPF`,
  `CSAVE` and `CSAVEM` are `?AO ERROR` without touching the tape (no clear, no motor), and the file stays open
  ([BB] bb5 `cas-errors`: `SKIPF`, the motor not run; bb8 `cas-left-open`: `OPEN "I"` and `CSAVE`, no motor run;
  `cas-data-errors`: after `?AO ERROR` from a second `OPEN`, `CLOSE` still writes the first file's end of file).
  `CLOAD` and `CLOADM` go ahead (bb8 `cas-left-open`: after `SKIPF`'s `?IO ERROR`, `CLOAD "GOOD"` loads); the file
  open is then forgotten [OWN for an output file: no record]. `RUN` closes it, an output file written out as
  `CLOSE` does (`cas-data-errors`); `NEW`, an error (`?/0`) and `?AO ERROR` do not; `CLEAR` and `MOTOR` leave it
  [OWN: no record shows them]. `?FM ERROR` and `?DS ERROR` leave nothing open (bb5 `cas-errors`: the `CLOAD`s
  after them read the tape).
* **`CLOADM`:** to the load address plus the offset; `EXEC` without an address then runs it from the exec address
  plus the offset, kept at `$9D-$9E` ([BB] bb8 `cas-cloadm2`: the bytes `$70 $05` found at 157 and 485, the
  namefile's place in `BLKBUF`; `$72 $05` at 157 after `CLOADM "MCX",512`).
* **Writing:** each bit one cycle of a square wave on the DAC, high then low (`CH0`, `CH1`: delay passes from the
  888625 Hz clock: 812 cycles for a 0 and 434 for a 1 with the bit's own work, 44 more a byte). A block written with
  the motor stopped waits about half a second after starting it (`CDELAY`) and writes a leader of 256 `$55`; a block
  written with the motor running (`CSAVE`'s and `CSAVEM`'s after their first) has none. Then the checksum is worked
  out (19 cycles a data byte, a pause in the signal), and the block follows: its own `$55`, `$3C`, type, length, data
  (each data byte 36 cycles slower than the type's and the length's), checksum and one `$55` ([BB] bb10
  `cas-timing`, `cas-close-pending`, `cas-ascii-save`: the tape decoder reads 258 `$55` before a block written after
  the motor started when it has 8 data bytes or fewer (the one after the block before, the 256 and the block's own),
  and 1, or 2 after an earlier block, when it has 10 or more: the pause splits the signal there and the decoder drops
  the leader, on the original as on ours; the motor's runs: a data byte 36 cycles more than a leader byte, to within
  0.02 field). So the decoded image of a recorded tape (`#tape-rewind`) has no leader before those blocks, and the
  tape player gives a namefile and the block after it 128; a later block of a gapped file, its leader gone, was missed
  while the motor got up to speed on the deck before 0.4.3 (above; bb10 `cas-timing` `data-read`: `?IE ERROR IN 10`);
  the 0.4.3 deck plays each block's gap and leader, and every block is read, on the original as on ours ([BB] bb25
  `cas-big-read`). Reading that file, the original's motor makes a fifth run (at 448.78 fields, 65.33 long) that ours
  does not; ours' four are its first four (bb25 `cas-timing`, open). The motor is stopped after every namefile, `CSAVE`'s and `CSAVEM`'s too. Each character sent to the tape
  (`CSAVE ,A`, `PRINT #-1`) takes about 100 cycles more (`CTDLY`), and each line of `CSAVE ,A` about 6,600 more
  (`LSDLY`, in `LSTLIN`), the original's pace ([BB] bb10 `cas-timing` `data-write`, `cas-close-pending` `open-l-m`:
  the motor's stop while a program prints 255 characters, ours within 0.3 field; `cas-ascii-save`, `cas-timing`
  `csave-ascii`: the stop between the namefile and the text, within 0.05 field, never earlier). `CSAVE` writes the
  program from its start to the end link (from memory, not through the buffer), `CSAVEM` memory from start to end
  inclusive, `CSAVE ,A` a carriage return, then the `LIST` text, each line ended by its carriage return (an empty
  program is one CR in a data block of its own) [BB bb10 `cas-ascii-save`: the data blocks' SHA-256]; the character
  output is sent to the block buffer, written out when full, the motor stopped after each block. Every namefile
  (`CSAVE`, `CSAVE ,A`, `OPEN "O"`) is built in the block buffer over what it last held: its exec and load addresses
  are bytes 11-14 of the last block written or read through the buffer ([BB] bb10 `cas-ascii-save`: `CSAVE "Y",A`
  after `CSAVE "X",A`, `$4849` and `$220D`, `HI"` and CR of X's text; `cas-timing`: `CSAVE "C"` after a text file,
  `$5422` and `$0D00`), `CSAVEM`'s its own.
* **`MOTOR ON`** waits, as writing does: [BB] bb4 `cas-motor-audio`'s `MOTOR
  ON:FOR I=1 TO 500:NEXT:MOTOR OFF` is a run of 54.02 fields, where the loop alone takes about 28.3, so the original
  waits about 25 fields. Ours waits `MOTDLY` passes of 8 cycles (24.85 fields, in `CMSTX`, which `CWBLK` shares with its
  `CDELAY` of 25.95 fields: that one was fitted, with the leader after it, to the write runs, so the two need not be
  one), interrupts off as for the tape: 54.02 fields. Then bb10 `time-motor` [BB]: `TIMER` counts through the wait (25 after it), a second `MOTOR ON` waits again (51), `MOTOR OFF` of a motor that is off takes nothing, and the motor runs 25.44 fields from `MOTOR ON` to `MOTOR OFF`. So `MOTOR ON` now turns the motor on itself, interrupts left on, and always waits `MOTDLY` (56,340 passes of 8 cycles, with the field interrupts 25.6 fields: `TIMER` 26 and 51, ten `MOTOR ON:MOTOR OFF` 256 fields against 254; the runs 25.60, 25.59, 51.11 and 25.52 fields against 25.45, 25.44, 50.72 and 25.31). Then 56,900 passes (25.85 fields): with `CHROUT`'s test for the printer the screen's echo moves where in a field a typed `TIMER=0:MOTOR ON:PRINT TIMER` starts, and below 56,700 it counts 25 to the original's 26; every `time-motor` loop is the original's or up to 8% more (26, 52, 26, 26, 51, 0, 259 and 1 against 26, 50, 25, 25, 51, 0, 254 and 1). That is close to the shortest wait at which neither record is faster on ours: at 57,000 every run was half a field longer than the original's (each of the program's runs started about 0.5 field later than the one before it, 6.4 fields over 12), and below 56,320 bb4's line takes less than its 54.02 (ours 54.03). Before, a motor already running was not waited for [OWN]. bb8 `cas-left-open`'s `MOTOR ON:MOTOR OFF` (a file left
  open by `?IO ERROR`) took about 2 fields longer on ours than on the original (it took 23 fewer). 11 bytes (15,839, the
  code ending at `$BED1`), and 3 more for bb10's.
* **Data files** [UM for the statements; the forms without `#` from a magazine listing; [BB] bb4 `cas-files` for what
  they do; bb8 `cas-data2`, `cas-data-errors`]: `OPEN "O",#-1,"NAME"` writes a namefile (type 1, ASCII and gaps
  `$FF`) and stops the motor. It is built in the block buffer, only its name, type and flags set: its exec and load
  addresses are what bytes 11-14 of the buffer held, 0 and 0 on a fresh machine, else the last block written or
  read through it (it is the only cassette buffer; `cas-data-errors`: after a block `OPEN ACROSS NEW`, exec `$204E` and load `$4557`, " NEW"). `PRINT #-1,...`
  gathers what it prints in the block buffer, written when full;
  `CLOSE #-1` writes the rest and an end-of-file block, the motor started and stopped for each (the record's three
  motor runs). On the tape a number has no space after it and `;` and `,` each end a record with a carriage return:
  `PRINT #-1,"HELLO";42` writes `HELLO`, CR, ` 42`, CR (the record's data block has the SHA-256 of exactly those
  bytes; what `;` or `,` at the end of the statement and `TAB(` write there is [OWN]). `OPEN "I",#-1,"NAME"` (or
  `""`, or `-1` without `#`) finds the file as `CLOAD` does, and reads its first data block; in a program it shows
  nothing: no clear, no `S` or `F`, no name, no blink (the records' screens are untouched and their top rows never
  change: bb4 `cas-files`, bb8 `cas-data2`); typed, it shows the search as `CLOAD` does, the first data block changing
  the `F` ([BB] bb10 `cas-left-open2`: `OPEN "I",#-1,"GOOD"` typed, the screen cleared, `s`, `F GOOD`, `f GOOD`).
  `EOF(-1)` typed blinks for a block it reads [OWN]. A data file or a program saved as text is read; machine code or a tokenised program is
  `?FM ERROR`, the file not left open (`cas-data2`). Each `INPUT #-1` or
  `LINE INPUT #-1` takes records (lines ended by a carriage return) where a line would be typed, without a prompt, each
  record about 0.11 field slower than the line's own work (`CRDDLY`, [BB] bb10 `cas-timing` `data-read`: the motor's
  stops between the blocks):
  `INPUT #-1,A$` gets the whole record, commas and all, leading spaces dropped (`HELLO,42` from the fixture
  `data-file`), `LINE INPUT #-1` keeps them (` 42`). Numbers split at commas as typed ones do and a variable past
  the record's end takes the next record [OWN]; items left in a record when the variables run out are dropped, no
  `?EXTRA IGNORED` (`cas-data2`: `INPUT #-1,A,B` from `1,2,3`, then `INPUT #-1,C$` gets the next record); a bad
  number is `?FD ERROR` (`cas-data2`).
  `EOF(-1)` is -1 once no data is left (reading the next block if it must). Past the end, `?IE ERROR`. Errors:
  `PRINT #-1` with no file open `?NO ERROR`, `INPUT #-1` in direct mode `?ID ERROR` (before the file is looked at)
  [BB]; with no file in a program `?NO`, the file open the other way `?FM` (also `EOF` of an output file), a mode
  other than `I`/`O` `?FM`, a second `OPEN` while one is open `?AO` (all [BB] bb8 `cas-data-errors`); `OPEN` to the
  screen (`#0`) or the printer (`#-2`) no error, nothing opened or written (`cas-data-errors`); another device `?DN`,
  `CLOSE` with nothing open no error [OWN]. One file at a time: `CLDBAS` is `$FF` while one is open for
  input (as after `?IO ERROR`, which leaves a read open) and `$FE` for output. An error during `PRINT #-1` puts the
  output back on the screen.
* **Syntax:** `CSAVEM` and `CLOADM` are not keywords of their own: they crunch as `CSAVE` / `CLOAD` followed by the
  letter `M` (they `LIST` as typed), so a file name given as an expression cannot start with a variable whose name
  starts with `M` [OWN]. A name longer than 8 characters is cut to 8 [OWN].


## 13. Deliberate differences from the original

Behaviour where ours matches the original's shape on purpose but not its content, because the content is the
original's own text or data, and known differences where the original's behaviour is a fault ours does not
reproduce. Each is recorded with its black-box case.

| Where | The original | Ours | Case |
|---|---|---|---|
| `CLS` with a colour 9-255 | prints a line of its own text (21 characters), then an empty line | prints our own line, `MADE WITHOUT PEEKING` (20 characters, chosen for this BASIC; `OK BOOMER` for `CLS 67`, also ours [OWN]), then an empty line; no error in either | `screen-cls-range` (local-only: its results are never written, only their shape); ours: the own case `cls-range` |
| `DLOAD`, `DLOADM` (no serial link) | waits for the serial port: nothing on the screen after 250 fields, and `BREAK` does not bring `OK` back | `?FC ERROR` at once: no serial loading is built [OWN, open] | `stmt-dload` [BB bb10] |
| `PRINT USING` E field of twelve or more places (`"############^^^^";1`) | prints garbage (`%1000000000E-10`) and runs over its own memory (`?SN ERROR IN 0` after it); on a fresh machine (bb10 `using-wide12`) `%1000000000E-10`, `%1234500000E-06%-1000000000E-10` for 12345;-1, BASIC still answering | `?FC ERROR`: a buffer overrun is never reproduced | `review-fixes`, `print-using-exp`, `using-wide12` |
| Low RAM that one `RND` changes | 19-24, 44, 48 and more (its own scratch bytes) | 11, 49, 56, 59-63: ours' scratch bytes are where our direct page has them; no program sees a difference but by reading them [OWN: accepted, 2026-11-28] | `rnd-seq` (bb12, line 501) |


### Graphics speed

All 37 bb19 and bb20 readings for LINE, boxes, DRAW and CIRCLE are now between the original and 5% above it. Clearing to the background colour with PCLS takes about 1.33 times as long when the packed fill byte is zero. PAINT takes about 1.04 times as long.

### Filled boxes and CIRCLE

For filled boxes (BF), only the working byte at `$0C` can differ. It used to hold the left edge. CIRCLE now keeps the
angle at `$10` and the remaining chord count at `$11`, reversing their previous order. BASIC writes these working
bytes before reading them again. A program can see them with `PEEK` or a RAM hook. The statement hook at
`$0197` can read them before the next statement runs.

### GET and PUT internals

Making GET without G faster changed the following internal details of GET and PUT (accepted 2026-12-13).
That change left PUT timing and its screen unchanged. Package 25 subsequently shortened both copy paths.

* An interrupt that arrives during the bit-mask step of PUT, or of GET with G, is acknowledged up to 4 cycles earlier
  or later than before. The statement's total time and its screen and array writes do not change.
* That step keeps its working byte at `$11` instead of pushing it on the stack.
* PUT with no action word, and GET without G, leave 140 at address 184 (`$B8`) where they left 28. BASIC does not
  read this byte before writing it again, but a program can see it with `PEEK(184)`.
* GET without G can also leave different values at `$0B`, `$10`, `$11` and `$B7`. GET and PUT write these working
  bytes before reading them again, but a program can see them with `PEEK`.
* Since package 25, an undersized array can leave a different value at `$BB`. GET and PUT now write this
  working byte only after the capacity check succeeds, before reading it as the array bit mask. A program can
  see the value on error with `PEEK(187)` or the RAM hook at `$018E`.

### Known game compatibility gaps

Three games are deferred beyond this release.

| Game | What is missing |
|---|---|
| Fishy Business | The game calls `$841F`, `$83ED` and `$849F` as loading finishes. It also needs CLOADM to return correctly after its tape. A partial design measured in package 19 needed 95–97 bytes. The three-byte `FISHROOM` slot at `$83ED` stays reserved. |
| Trekboer | The game needs calls at fixed addresses. Providing them would take about 135 bytes, more than the space available. |
| Franklin's Tomb | In text mode, `SCREEN 0,1` leaves the text green. The game expects orange. |

## 14. The cursor

The cursor of the 32K configuration. Sources: black-box observations of the real Dragon 64 ROMs, RAM values and
cycle counts only ([BB] black-box observation (2026-11-25)), and, where those say nothing, the [OWNER-SPEC]
functional specification supplied by the maintainer (2026-11-25). Code: `KEYWT` and `DELAYX` in `basic/keyboard.inc`,
`CHROUT` in `basic/screen.inc`, the cold start's two settings in `basic/boot.inc`, the fixed addresses in
`basic/d64basic.asm`. Tests: `tests/basic-cursor.test.js`; the open questions: the black-box case
`tests/basic/cases/cursor-print.bas` (bb-only).

**How ours works.** While `LINEIN` waits for a key (`KEYWT`), each pass is one cursor update and then one keyboard
scan (`KEYIN`). An update decrements `BLINK` (`$008F`); when the result is 0 it stores 50 there, reads the address in
`CURPOS` (`$0088-$0089`) and toggles bit 6 of the byte at that address; then it runs `DELAYX` with X = `KEYDLY` (`$0097-$0098`, 1,118 at a cold start [BB bb10 `scr-prompt-idle`]) less 55, 1,063 (`LEAX
-1,X` / `BNE`, 8 cycles a pass). With our scan and the field interrupt (104 cycles, as the original's: section 7 of
`docs/clean-room-basic-p2.md`) a pass averages about 9,178 cycles and a transition about 458,900, each within 1% of
the real ROM's (the pass count is the one whose pass is nearest the measured 9,177) (the specification gives the delay as 1,118 passes; ours
is shorter because our scan is slower than the original's, and it is the whole pass that is measured). When a key
is accepted, `KEYWT` writes `$60` at the address in `CURPOS` and returns; `BLINK` is not touched. `CHROUT` moves the
cursor by writing `CURPOS` only, and each character it puts on the screen decrements `BLINK` (at 0 it is reloaded
with 50, the cell not transformed). `INKEY$`, `BREAK` and `SHIFT-@` between statements scan without updates. The
debounce in `KEYIN` waits 300 passes of `DELAYX` before it looks at a new key again.

**Native 64K mode** (not built: the 64K-mode BASIC is out of scope, open question 7): a transition writes `$8F` if
the byte is `$AF` and `$AF` otherwise, chosen by the BASIC configuration running, not by the machine or its RAM;
about 9,885 cycles per decrement and 475,692 per transition [BB].

| Verified requirements (tested by `tests/basic-cursor.test.js` on our ROM) | Source |
|---|---|
| The countdown: 2: the first decrement changes nothing, the second toggles; a transition reloads 50; 51 writes of `$008F` per transition (the reload, then 50 decrements, the last to 0); 0: the next value is 255, no transition | [BB] |
| The transformation: `$60`/`$20`, `$41`/`$01`, `$FF`/`$BF`, both ways | [BB] |
| Every byte 0-255: one transition toggles bit 6 only, two give the byte back | [OWNER-SPEC] |
| A new address in `$0088-$0089` moves the blinking cell | [BB] |
| The countdown's value sets when the next transition comes; a byte written under the cursor is the one transformed; screen memory and the display show the cursor byte; `PEEK(&H88)`, `PEEK(&H89)` and `POKE 143,0` from BASIC | [OWNER-SPEC] |
| An accepted key: the first write to the cell is `$60`; `$008F` untouched | [BB] |
| Moving the cursor does not reset the countdown | [OWNER-SPEC] |
| A running program leaves `$008F` alone, printing included (`GOTO`, `PEEK`, `INKEY$`, an empty `FOR`, `PRINT` with and without a scroll, `PRINT @`, a semigraphics block) | [BB] |
| Cycles per decrement and per transition within 1% of 9,177 and 456,471 | [BB] |
| The same on the Dragon 32 and the Dragon 64 in 32K mode. Not applicable: the native 64K items (our ROM has no 64K mode) | [OWNER-SPEC] |

| Chosen by us [OWN] | |
|---|---|
| The order in a pass | the update first, then the scan; the delay follows every update, a transition's or not |
| The delay | `KEYDLY` less 55 passes of `LEAX -1,X` / `BNE` (8 cycles), in a subroutine (`DELAYX`) shared with the debounce: 1,063 at a cold start, the specification's 1,118 less what our slower scan takes, so the whole pass matches the measured cycles (9,168, 0.1% short); the tolerance, 1%, covers where the field interrupt falls. `KEYDLY` below 56 wraps (a very long delay) |
| `$0097-$0098` | 1,118 at a cold start [BB bb10 `scr-prompt-idle`: `PEEK(151);PEEK(152)` gives 4 94, at the first prompt and after a few lines]; the specification calls it the keyboard's debounce delay, but a debounce of 1,118 passes makes our typed lines about 7,000 cycles later than the original's (the sound records' starts, bb2 and bb10), and 1,118 is the specification's count for the cursor's delay, so ours reads it as that |
| The debounce delay | ours is the wait in `KEYIN` before a newly pressed key is read again (a bounce forgets the key): 300 passes of `DELAYX` (2,400 cycles, as before); we have no auto-repeat |
| Cold start | the direct page is cleared, then `BLINK` is set to 1 (the first update at the prompt takes it to 0, shows the cursor and reloads it); a warm start keeps both values |
| RAM layout | the direct-page variables are nine regions around the fixed addresses (`DPR1`-`DPR9`), and the system block one more (`SYSR1`); `tools/build-basic.js` fails if a region reaches the fixed address after it |

| Assumptions to validate (black-box cases wanted) | |
|---|---|
| The editor's echo | whether the characters the line editor echoes count too (ours: no, as no output does) |
| Update or scan first | whether a key already down when the wait starts is accepted before the first update |
| Cold-start values | `PEEK(143)` right after power-on, and `PEEK(151)*256+PEEK(152)` after the reset button (1,118 at the first prompt after power-on: bb10) |
| The debounce | what the original's delay at `$0097-$0098` times (ours: the cursor's delay); a `POKE` of it and the blink's period, or the keys' pace, after it |
| Where else updates run | whether any other wait (a cassette prompt, the `SHIFT-@` pause) updates the cursor; ours: only the line editor's wait and `EDIT`'s, which is the same `KEYWT` |

**Entry points (input for P3).** Where ROM-call compatibility is in scope, the specification names these addresses
as interfaces, not as places in the original's code. `$8006` and `$8009` are among the published entry points now
built (section 3: `$8006` jumps to `KEYIN`; `$8009` stays `$FF`); what ours does at them is what the manual's page
says, checked by `tests/basic-entry.test.js`, while the original's register, condition-code and stack effects there,
and the native-64K addresses, still need black-box verification before more machine-code compatibility is claimed:

| Address | Interface |
|---|---|
| `$8006` | keyboard polling |
| `$8009` | cursor update |
| `$B538` | blocking keyboard input (32K) |
| `$BBB5` | cursor update (32K) |
| `$BBC5` | the fixed delay (32K) |
| `$BBC8` | the delay's countdown loop (32K) |
| `$BBE5` | keyboard polling (32K) |
**The direct page, toward P3's RAM layout.** This step fixed three addresses and moved: `CURPOS` from `$1A` to
`$88`; every variable from `TIMER` (`$1C`) to `GCDONE` (`$89`) two bytes down (`TIMER` is now `$1A`); `SBSTRT`-`FPK2`
unchanged (`$8A-$8E`); `ATINV`-`PWN` one up (`$90-$94`); `EXECAD` from `$98` to `$95` (moved before `SEED`, so the
region below `$97` is full); `SEED` from `$94` to `$99`; everything after `EXECAD`'s old place three up (`DPEND`
`$C9` to `$CC`). No byte is left unused between the regions. What may have to move later, once
P3's census says which addresses programs use: the program and memory pointers (`TXTTAB`, `VARTAB`, `ARYTAB`,
`ARYEND`, `FRETOP`, `STRBOT`, `MEMTOP`), `TXTPTR` and `CURLIN`, `TIMER`, `CASEFL`, the floating-point accumulators
(`FACEXP`-`ARGSGN`), `EXECAD`, `SEED`, the two-byte calls at `$C7-$FF` (whatever the original keeps there), and in the
system block at `$0100` the RAM vectors, the `DEF USR` table and the cassette's name block. Each new fixed address adds
a region split in `d64basic.asm` and a check in `tools/build-basic.js`, as these three did.

The next step did that for the addresses the black-box records confirmed (section 15): the program and memory
pointers, `CURLIN`, the output device, the cold-start flag, `TXTPTR`, `TRON`, `TIMER` and the lower-case flag are
now at the original's places, in nine direct-page regions and one in the system block; the IRQ handler reads
`TIMER` at `$0112` with an extended `LDX`/`STX` (2 cycles) and drops a `NOP`, so it still takes 104, and the tone
loop's overhead (`TOVH`) is 56 for the same reason (68 since the wave writes its middle level too: P2 section 6).

## 15. Interface contract: BASIC's pointers in low RAM

Programs (in BASIC with `PEEK` and `POKE`, and in machine code) read and set some of the interpreter's own variables
at fixed addresses. Ours keeps them where the original does: each row below was a [DOC] lead (published memory
maps) until the black-box records confirmed it ([BB] bb3 `ram-pointers`, bb6 `famous-pokes`); `d64basic.asm` pins
each one, `tools/build-basic.js` fails if a variable runs into one, and `tests/basic-ram.test.js` checks every
address and replays both records on ours (identical, apart from the lines below that hang on speed or the input
buffer's place).

**Applicability:** the Dragon 32 and the Dragon 64 in 32K mode. **Values:** 16-bit, big-endian
(`PEEK(a)*256+PEEK(a+1)`). **Lifetime:** set at a cold start; the pointers change as the program, variables and
strings change, and `NEW`, `CLEAR`, `PCLEAR`, `RUN` and a load reset some of them.

| Address | What it is | On the original [BB] | Ours (variable) |
|---|---|---|---|
| `$19-1A` | the program's start | `$1E01` at a cold start (`PCLEAR 4`); `POKE 25,6:NEW` puts it at `$0601`, freeing the graphics pages (`MEM` 24841 to 31015) | the same (`TXTTAB`) |
| `$1B-1C` | the simple variables' start (the program's end) | the program's start + 2 after `NEW` | the same (`VARTAB`) |
| `$1D-1E` | the arrays' start | moves up as simple variables are made | the same (`ARYTAB`) |
| `$1F-20` | the arrays' end: free memory from here | moves up with `DIM` | the same (`ARYEND`) |
| `$21-22` | the string space's bottom (the stack's top) | 32566 at a cold start (the top less 200); follows `CLEAR n` | the same (`STRBOT`) |
| `$23-24` | the lowest string in use | the top when no string is in use; `A$="HELLO":B$=A$+"!"` typed in direct mode takes 12 bytes (the literals are copied out of the typed line) | the same (`FRETOP`) |
| `$25-26` | a string-space pointer: one past the end of the last string copied into the string space, or the start of the last one made there when nothing was copied into it (`CHR$`) | [BB `ram-pointers2`, 2026-11-26; bb8 `ram-ptr25`, every value it printed]: in direct mode a literal is copied, so after a `PRINT "S"` it is `$23` + 1; in a program a join, `STR$`, `LEFT$` and an `INPUT` reply move it (a join's temporary in `PRINT` too), a literal, a variable copied, a number, `FOR`, `RUN` and `CLEAR` do not | the same (`STRDST`); our strings sit a byte below the original's (ours from `FRETOP`, the original's from `FRETOP` + 1), so it is our pointer + 1 |
| `$27-28` | the string space's top | 32766 | the same (`MEMTOP`; `CLEAR n,top` takes a top up to 32768 [OWN]) |
| `$68-69` | the line running | `$FFFF` in direct mode | the same (`CURLIN`) |
| `$6F` | where output goes | 0 the screen; 254 the printer (the records' wait for it, bb6 `famous-pokes` and bb10 `stmt-printer`, came from an emulator that read PB0 as busy); 255 the tape | 0 and 255 the same (`DEVNUM`); 254 during LLIST and `PRINT #-2`, as there, and a 254 POKEd prints on the printer, as there [BB bb13a famous-pokes] |
| `$71` | the cold-start flag | 85 (`$55`) once BASIC has started | the same (`WARMFL`) |
| `$9D-9E` | `EXEC`'s address: `CLOADM` puts the file's exec address there, its offset added | [BB] bb8 `cas-cloadm2` (RAM below the screen searched for the bytes) | the same (`EXECAD`) |
| `$9F-$AA` | writable character fetch | The entry at `$9F` advances the pointer, `$A5` reads through the operand at `$A6`, and `$A8` holds a replaceable jump [OWNER-SPEC 73] | Cold start copies a 12-byte template. Both entries skip spaces and return the delimiter and digit flags: `CHRGOT` (`$A5`) skips spaces too, so it can advance `TXTPTR` past them, where the ROM fetch's `CHRGOT` never moved it. `IF`'s true path (`IFYES`) calls `CGREST` directly, not through `$A8`, so a hook installed there is not called on that one fetch (accepted: it keeps `IF`'s timing). A warm reset keeps the fetch code as it is, an installed hook with it (`tests/basic-low-ram.test.js`). |
| `$A6-A7` | the text pointer | points into the line being run | the same (`TXTPTR`); in direct mode it points into the crunched line at `$02DC`, as the original's does ([BB] `ram-pointers2` (2026-11-26): 757, 761, 765) |
| `$AF` | `TRON` | 79 on, 0 off; `POKE 175,79` turns tracing on | the same (`TRCFLG`) |
| `$B0-$B1` | USR table pointer | Cold value `$0134`, preserved by NEW, CLEAR, RUN, CLOAD and warm reset [OWNER-SPEC 73] | `DEF USRn` writes and `USRn(x)` calls through slot `2*n` in the selected table. All ten cold slots point to our FC error routine. A string argument gives TM before the call. USR returns the numeric FAC. A slot holding 0 is called like any other address (`JSR $0000`, into the direct page), no longer refused with FC: only the cold slots' own address gives FC. |
| `$0112-0113` | `TIMER` | counts fields; `POKE` to both bytes sets it | the same (`TIMER`) |
| `$0116-0119` | `RND`'s seed, high byte first | the only bytes besides address 4 that one `RND(0)` changes and `SIN(1)` does not ([BB] bb8 `rnd-seq`); they hold the generator's 32-bit state (section 5) | the same (`SEED`); `POKE` to them sets the sequence |
| `$0149` | lower case (`SHIFT-0`) | 255 upper case, 0 lower case; `POKE 329,0` makes typed letters lower case | the same (`CASEFL`; any value but 0 is upper case [OWN]) |

One consequence of the original's places: a reply to `INPUT` is written over the typed line, so a direct `GOSUB` to
a subroutine that asks for a reply longer than what is left of that line comes back to a line that is gone. The
original then ends the line with no error and `OK` ([BB] bb8 `ram-ptr25`: `GOSUB 100:PRINT "AFTER";A$`, the reply
`HELLOWORLDLONGREPLY`): `RETURN` goes on after the line number and passes over the rest of the `GOSUB` statement as
`DATA` does, up to a `:` or the end of the line, and the reply has neither until its end. Ours does the same; the
look costs `RETURN` 24 cycles, taken back from `GOSUB`'s delay (`GSDLY`), so a `GOSUB` and its `RETURN` take as long
as before (ram-pointers2's 500 in 83 fields).

### RAM hooks and vectors

Machine code (a DOS, a utility, a game's loader) takes over parts of BASIC by writing a `JMP` into RAM that BASIC
calls. Ours provides the places the Dragon 64's own programs use [DOC: "Dragon 32 Information for Machine Code
Users!", page 7, and OWNER-SPEC]; the tests are `tests/basic-hook-*.test.js` and `tests/basic-entry.test.js`.

* **The six interrupt vectors, `$0100-$0111`.** The hardware vectors at `$BFF2-$BFFD` point into RAM: SWI3 `$0100`,
  SWI2 `$0103`, SWI `$0106`, NMI `$0109`, IRQ `$010C` and FIRQ `$010F`, three bytes each, a `JMP` that a cold start
  writes (to our field-sync handler for IRQ, an acknowledge for FIRQ, an `RTI` for the others). A program replaces
  the jump to take an interrupt over; a warm reset leaves it.
* **The hook slots, `$015E-$01A8`.** A cold start fills all 75 bytes with `RTS` (`$39`), so an unused slot returns at
  once; a program writes a `JMP` (or its own code) into a slot. A warm reset keeps them. Ours calls these, with the
  registers given (a hook may change only what the column says it may):

| Slot | Called | Registers |
|---|---|---|
| `$0164`, `$0167` | at every keyboard wait of line input (the prompt, `INPUT`, `LINE INPUT`) and of `EDIT`, after each poll, including when both slots contain their cold-start `RTS`; `$0167` also from `JSR [$A002]` before the character is written | A the key (0: none), B and X the caller's; a hook may replace A. From `$A002`: A the character, and the A the hook returns is the one written |
| `$016A` | a character about to be written: to the screen, to the tape (`PRINT #-1`, `CSAVE ,A`) and to the printer | A the character; X the cursor's screen address (screen), the place in the block (tape), or the printer port (printer); a hook may replace A and X on every path. On the tape B is the place's index in the block and must be kept |
| `$0173`, `$0176`, `$0194` | `RUN`, with or without a line number, in this order, before the variables are cleared | For `RUN n`, D holds the parsed line number. BASIC looks up the line the hooks leave in D. For plain `RUN`, D comes from `BINVAL` (`$0A-$0B`), so B can still hold the value left by GET. BASIC stores the returned D but does not use it |
| `$0179` | at the start of every character written through `CHROUT` (not `$800C`, which writes to the screen directly and calls only `$016A`) | A the character; the A it returns is the one written |
| `$0182` | a typed line ended with ENTER or BREAK (at the prompt, `INPUT` and `LINE INPUT`), and at a warm reset | B the line's length (0 at a warm reset); a hook may shorten the line by returning a smaller B |
| `$018B` | each expression about to be evaluated, and at a warm reset | the text pointer (`$A6`) at the expression; at a warm reset nothing is passed |
| `$018E`, `$0191` | an error, in this order, before its message | X points to the two message letters. At `$018E`, B is 8 for ?FC (A carries the value observed for the failing operation) and 3 for the other classes. The default ?FC path then uses B = 3 at `$0191` |
| `$0197` | each statement about to run (after `$019A`), and when BASIC returns to the prompt after a text load, a warm reset or `EDIT`'s Q | before a statement, A its first byte (token or letter), flags as `CHRGET` left them; on the way to the prompt nothing is passed |
| `$019A` | each statement about to run, before `$0197`, and at a warm reset | before a statement, as `$0197`; at a warm reset nothing is passed |
| `$01A3` | between statements (a `:` or a new line) and at the prompt (`OK`), a tape load's included | none passed; between statements the `BREAK` test follows it |

* **The published calls at `$A000-$A00D`** (section 3): every word now names a routine of ours, `$A000` the
  keyboard poll, `$A002` the character output, `$A004` tape synchronization, `$A006` and `$A008` reading and writing a
  block described at `$7C-$7F`, `$A00A` the joysticks into `$015A-$015D` and `$A00C` the leader. `tests/basic-entry.test.js`
  and the cassette suites call them from machine code.

Open: the original calls its hooks in other places and numbers than ours, and with other registers in some ([BB]
the hook-call records); the empty loop of `time-math2` now meets its bound. Since size pass 7, `CONT` with
something after it reaches `?SN ERROR` through the RAM jump at `ZSNERR`, so a program that has replaced that jump
sees `CONT`'s error too, and `CSAVEM`'s end before its start reaches `?FC ERROR` with D the exec address and X the
start (D was the start). The two
`EXP` loops of that record remain open in `tests/basic/basic-timing-lib.js`. The two-byte calls at `$CD-$FF` stay our own (section 3).
