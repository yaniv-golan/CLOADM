# Changelog

All notable changes to CLOADM are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project intends to use
[Semantic Versioning](https://semver.org/spec/v2.0.0.html) once releases are tagged.

## [Unreleased]

Next version: 0.4.7 (the plugin and extension manifests carry it; `tests/plugin.test.js` keeps them in step).

#### Added

- Dragon 64 BASIC now maps a straight PMODE 4 line once and follows the pixel mask in either direction. The long box drops from 2,286 to 1,054 fields against 1,034 on the original. All 37 measured LINE, box, DRAW and CIRCLE loops meet a 5% ceiling and the original floor. Six of the 17 bytes saved in GET and PUT remain free together at `$A795–$A79A`. The scratch bytes that can differ are `$0C` alone for filled boxes (BF) and `$10–$11` for CIRCLE. BASIC writes these working bytes before reading them again. A program can see them with `PEEK` or a RAM hook such as `$0197`, which runs before the next statement.

- Dragon 64 BASIC saves 17 bytes in GET and PUT. PUT now takes 573 and 548 fields for the two measured loops, down from 592 and 595. GET takes 304 and 629, down from 305 and 630. An undersized array can leave a different value at `$BB`. BASIC writes this working byte before reading it again. A program can see it with `PEEK(187)` or the error hook at `$018E`.

- Dragon 64 BASIC speeds up GET without G. The 400 calls on 11 × 11 and 41 × 41 rectangles now take 305 and 630 fields, down from 638 and 4,220. The original measurements are 294 and 620. PUT holds at 592 and 595. An interrupt during the bit-mask step of PUT or GET with G is acknowledged up to 4 cycles earlier or later. That step keeps its working byte at `$11` instead of on the stack. PUT with no action word, or GET without G, leaves 140 instead of 28 at address 184. GET without G can also leave different values at `$0B`, `$10`, `$11` and `$B7`. GET and PUT write these working bytes before reading them again, but a program can see them with `PEEK`.

- Dragon 64 BASIC frees 15 bytes by sharing returns and error exits and moving POKE. Fourteen are together before the cassette code. The FIRQ and NMI handlers share their return, freeing one byte at `$8168`.

- Dragon 64 BASIC graphics timing. Clearing to the background colour with PCLS takes about 1.33 times as long when the packed fill byte is zero. PAINT takes about 1.04 times as long.

- Dragon 64 BASIC now clears nonzero graphics fill bytes faster. In PMODE 4, 30 calls to `PCLS 1` take the original 162 fields. Zero fills keep the forward copy used by the PAINT timing cases. The two 400-copy PCOPY loops fall from 798 fields to the original 526.

- Dragon 64 BASIC frees one byte before its colour conversion routine by sharing a return.

- The preceding Dragon 64 BASIC size pass freed ten contiguous bytes at `$BFE2-$BFEB`. Shorter floating-point, device, DRAW, RENUM and variable-handling code, a byte shared by JOYSTK and the keyword table, and moving the function spellings made the space available.
- Three Dragon 64 BASIC games are deferred beyond this release. Fishy Business needs three load-end calls (`$841F`, `$83ED`, `$849F`) and the correct CLOADM return after its tape. A partial design needed 95–97 bytes, and the `FISHROOM` slot stays reserved. Trekboer's fixed calls need about 135 bytes. Franklin's Tomb shows green text where `SCREEN 0,1` should select orange.

- The Dragon 64 BASIC module guide now describes each source file by purpose. Section 3 gives the fixed addresses and reserved space.
- Dragon 64 BASIC tests cover two ways `DIM` runs out of memory. Both must report `?OM ERROR`, return to direct mode and preserve the stored program.
- Dragon 64 BASIC now supports Dig-It's title-beep call at `$BD41` and four-axis joystick call at `$BD52`. Five shorter numeric comparisons and a shared array-error jump free eight bytes for this change. The four-byte tail reserve and the three-byte Fishy Business slot at `$83ED` remain available.
- Dragon 64 BASIC tests check the motor stop after each gapped CLOADM data block, including loads over `$012E`, and exercise the production checks for fixed entries, cassette return addresses and DRAW directions.
- Dragon 64 BASIC frees eleven contiguous bytes at the top of the interpreter. One more byte is free at `$860C`.
- The Dragon 64 BASIC build now refuses layouts that move the game field IRQ entry at `$9D3D` or the FIRQ return at `$B469`.
- Dragon 64 BASIC now leaves 35 contiguous bytes at `$BFCD-$BFEF`, 20 more than in pass 14. Keeping four free leaves 31 bytes for new code. The string and floating-point copy routines share a loop, and the lower-bank square-root entry uses the former three-byte hole.
- Dragon 64 BASIC leaves 15 contiguous bytes above the interpreter (8 more than in pass 13) and has lower-bank hook space at `$85E5-$85E6` and `$9D42-$9D44`. PLAY now has a direct cycle check for invalid accidentals in every octave.
- Dragon 64 BASIC recognizes keywords at word starts, reports the recorded ?FC register values, calls both keyboard hooks during idle waits and reads the final cassette block when a record consumes the last buffered byte. Filled boxes and graphics SCREEN now meet the recorded loop timings. DRAW accepts a space before a substring variable.
- Dragon 64 clean-room BASIC now honors programs that redirect character fetching at `$009F-$00AA` or relocate the USR table through `$00B0-$00B1`.
- Dragon 64 clean-room BASIC now runs machine code that hooks into it through the Dragon 64's RAM hooks and published calls: a DOS or a utility can take over interrupts through the RAM vectors at `$0100-$0111` and BASIC's input, output, errors, `RUN`, expressions and statements through the RAM hooks at `$015E-$01A8`, and tape loaders can call the published `$A000` table to synchronize, read and write blocks, write a leader and read the joysticks. A quoted filename after `RUN` now gives `?UL ERROR` without DOS (bb21). The size pass frees another 60 contiguous bytes. That pass left 83 bytes free at `$BF9D-$BFEF`. The 8 GFXROOM bytes are held for graphics.
- Dragon BASIC PLAY accepts relative octave and tempo arrows, rejects accidentals outside the octave, plays the bb16 double-dotted length, and turns sound off after an unterminated substring. This leaves 7 contiguous bytes at `$BFE9-$BFEF`.
- For contributors: the graphics and sound timing records (bb17 `SCREEN 1,1`, bb19 `LINE`, `B` and `BF`, bb20 `CIRCLE`, `DRAW`, `GET`, `PUT`, `PAINT`, `PCLS`, `PCOPY`, `SCREEN`, `SOUND` and `PLAY`) are checked by `tests/basic-timing-line.test.js`, `basic-timing-gfx.test.js` and `basic-timing-sound.test.js`: each loop within the original's count to 8% more, or listed open in `tests/basic/basic-timing-lib.js` with today's reading, faster or slower, so the list of what is left to match is exact.
- For contributors: `docs/clean-room-basic.md` section 15 lists each RAM hook, when ours calls it and the registers it gets; `tests/basic-gc.test.js` now checks that a garbage collection moves strings only temporaries hold, and the timing suites hold the `time-math2` record, with its two `EXP` loops listed open.
- **A clean-room BASIC for the Dragon 64, phase 1: the design** ([docs/clean-room-basic.md](docs/clean-room-basic.md)): our own
  BASIC ROM, written from scratch, so a Dragon 64 without a ROM dump still runs BASIC. The document sets the clean-room
  rules, the memory map, the modules, the floating-point approach, the tests and the black-box comparison with the real
  ROM, and the milestones. The second size pass shares EDIT's command paths and RENUM's line traversal, leaving 92 bytes free. The cassette search display and SKIPF timing now match their records, as do two later motor starts during ASCII loads. The change uses 16 bytes. SOUND now reproduces the bb2 pitch split, and PLAY rounds fractional field counts up against the bb12 note lengths and counts at most 8 dots after a length; the sound changes use 31 bytes. A third size pass frees 60 bytes (`HEX$`, the string space's packing and `PRINT USING`'s string fields); `RENUM`'s checking pass uses 30 of them, and a whole number's printing wait sized by its digits saves 3. `LINE INPUT` takes a line of more than 128 characters whole, from the keyboard or the cassette, where ours cut a typed one to 128 (1 byte), `$8000-$8001` now read `$7E $BB`, the sign of a Dragon that CROSS-LIB games look for, and `$BBE5` polls the keyboard as `$8006` does, as programs such as Dig-It call it (10 bytes); `$BA79` clears the text screen with the byte in B and `$BA77` with the default, as programs built with the CMOC C compiler (DragonTet) call them (13 bytes: 7 for the two entries and 6 more bytes of `$FF` before `$BBE5`, the code before it having moved), leaving 17 bytes of the ROM free (16,331 used). `CLEAR n,top` stores top - 1 as the top of BASIC's memory, as the original does, and keeps a string space of n bytes when the top is written with `&H` (ours gave 1,039); a top of 0 is refused with `?FC ERROR`, as one above `$8000` was; two duplicate error and return stubs shared pay for the 3 bytes, so the ROM's use is unchanged. A bare `EXEC` at a fresh prompt returns, as on the original, where ours gave `?FC`: a cold start puts the address of an RTS of ours at `$9D-$9E` (three more shared stubs pay for the 5 bytes; the ROM's use is unchanged). `CLOAD` of a program saved as text drops every line feed as it reads, as the original does, where ours lost the line after a CR LF with `?DS ERROR`, and no longer stores a last line with no carriage return (4 bytes, taken from the padding before a fixed entry: 16,335 used, still 17 free; a byte above 13 takes the cycles it did). The word at `$A002`, which Dragon Data's page leaves out, now holds the address of our output routine, as on the original: A written where output goes (the screen, or with `$6F` 254 the printer), A, B, X, Y and U kept; CMOC programs such as DragonTet call through it (no bytes). `$800C` writes to the screen whatever `$6F` says, as on the original, where ours sent the character to the printer with `$6F` at 254 (5 bytes: 16,342 used, 12 free). The keyboard poll (`$8006`, `$BBE5` and the prompt's) leaves every column of `$FF02` low, as the original does, so a program that reads `$FF00` straight after it (Dig-It's `1` to quit) sees the key held (no bytes, no cycles). The source is in `basic/` (`node tools/build-basic.js`); the black-box tools are
  `tools/basic-bb/` (run the same cases on any Dragon 64 BASIC ROM and compare what the screen shows), with the token
  and keyword probes, a lint and a run-time guard so no case can read the ROM, typing sheets for running the
  cases by hand on a real Dragon, and a corpus mode that CLOADs, LISTs and RUNs real `.cas` programs and records
  hashes of what the screen shows; the cases and their expected transcripts are in `tests/basic/`. The built image is
  committed as `basic/cloadm-basic-d64.rom`; it is not offered on the page yet. The cassette statements are in (`basic/cassette.inc`): `CSAVE` (with `,A` for text), `CLOAD`,
  `CSAVEM`, `CLOADM` (with an offset), `SKIPF` and `MOTOR`, tested through the emulated deck against the repository's own
  tape encoder and decoder (`tests/basic-cassette.test.js`). `CLS c` fills the screen with a colour, as most of the
  corpus programs do on their first line. For phase 2, graphics and sound
  ([docs/clean-room-basic-p2.md](docs/clean-room-basic-p2.md)), the black-box cases can now record what a case drew
  and played: `#screenshot` (the VDG's own colours, composite off), `#wav NAME` ... `#wav-stop` (the DAC writes and the
  sound switch, with their cycles, turned into measures only: each tone's period, length and level range, never the
  samples, so no wave table can leave the machine) and `#joy N V` (a joystick axis for `JOYSTK`); `compare.js` compares
  the measures within stated tolerances. The lint keeps every graphics page, point and copy in RAM below `$8000`, and
  checks each case's directives. A first batch of 23 black-box cases (`gfx-*`, `snd-*`) covers the modes, colours,
  defaults, lines, circles, fills, `DRAW`, `GET`/`PUT` and `GET`'s array layout, clipping, pages, errors, when the
  screen returns to text, `SOUND`, `PLAY`'s pitch, lengths, volume and settings, `TIMER` during sound, `AUDIO` and
  `JOYSTK`, for a run on the real ROM before the phase 2 code is written. The first graphics statements are in
  (`basic/gfx.inc`, `basic/sgfx.inc`): `PCLEAR`, `PMODE`, `SCREEN`, `COLOR`, `PCLS`, `PSET`, `PRESET`, `PPOINT`,
  `PCOPY` and the text screen's `SET`, `RESET` and `POINT`, checked byte for byte against a reference model of the
  pages (`tests/basic-gfx.test.js`); then the drawing statements (`basic/line.inc`, `circle.inc`, `paint.inc`,
  `mini.inc`, `draw.inc`, `getput.inc`): `LINE` with boxes and filled boxes, `CIRCLE` with ratios and arcs, `PAINT`,
  `DRAW` with every command and `GET` and `PUT` with every action, checked byte for byte against reference
  rasterisers written from the design (`tests/basic-drawing.test.js`). Sound and the joysticks are in
  (`basic/sound.inc`, `basic/play.inc`, `PLAY` reading its string with `mini.inc`): `SOUND`, `PLAY` with all its
  commands, `AUDIO` and `JOYSTK`, with a square wave of our own whose every period is exact to the cycle,
  measured from the DAC writes in `tests/basic-sound.test.js`. Sound now matches the real ROM's black-box measures: every note's period to the cycle (440 Hz at the NTSC clock, rounded on each octave's grid), lengths counted in fields with `TIMER` running, `SOUND`'s period, unit and full-scale levels, `PLAY`'s volume levels and default octave 3, and sound off after `SOUND`, `PLAY` and `AUDIO OFF`. A size pass took the ROM from 13,517 to 12,400 bytes with
  no change in what programs see (shared routines and tables, two-byte calls through the direct page), to make room
  for graphics and sound. The first black-box results from the real ROM brought ours in line: the empty line before `BREAK`, `CONT` at
  the end of a program, `SQR` as `x^.5`, `DEF FN` with a string name, `RESTORE` with no line number, `PRINT USING`'s E
  notation, `VAL` leaving its 0 after an error, the `:` stored before `ELSE` and `'`, and `PRINT @` with `USING`. The
  second batch brought in one carriage return before `BREAK` at any column, `PRINT USING`'s E-notation sign place with
  no `#` or one before the point, `RENUM` leaving `RUN` and `RESTORE` alone, an exponent read into a wrapping byte,
  `LOG` and `EXP` in base 2 and printing scaled by rounded steps of 10 (which give the real's `SQR` bits).
  The cursor now blinks the way the original's does, as the screen byte itself with its state in RAM that programs
  read and write (`$0088` its address, `$008F` its countdown, `$0097` the debounce delay), checked by
  `tests/basic-cursor.test.js`. The graphics now match the real ROM's black-box pictures pixel for pixel (lines and
  circles in the mode's own pixels, points clamped to the picture, `GET`/`PUT`'s layout, the return to text at
  `PRINT`), and `compare.js` passes a picture that differs only in the blinking cursor's cell. `PRINT USING` now
  prints ten-place E fields as the original does (eleven `#`s print a value ten times too small), the field interrupt
  takes the original's 104 cycles (octave 1's notes match to the cycle), and a new black-box case records BASIC's
  pointers in low RAM.
  The black-box cases can now use the cassette (`#tape NAME` plays a tape made from our own fixture in
  `tests/basic/tapes/`, `#tape-blank` records, `#tape-rewind`, `#tape-blocks` keeps a summary of the blocks written
  and the motor's runs, a data block only as its hash), and six `cas-*` cases ask the real ROM about `CSAVE`,
  `CLOAD`, `SKIPF`, `CLOADM`, the errors, cassette data files (`OPEN`, `PRINT #-1`, `INPUT #-1`, `EOF`) and `MOTOR`.
  A `PRINT USING` E field with a point and ten places prints its tenth place, a decimal, as `0`, as the original does.
  `tools/basic-bb/run.js` ends with how many cases are results and names any that stopped on a wait (status
  `timeout`, with the step), and `SKIPF` on a tape with no file left searches on, motor running (a new test).
  The black-box harness ends a case as `stalled` at a typed line the machine took no key of, keeps each screen a clear
  wiped (`clears`), and two cassette cases changed: `cas-display` (pictures while `CLOAD` searches, skips and loads)
  and `cas-errors` (BREAK during a search, with a bounded wait).
  Printing no longer counts the cursor's countdown (`$008F`) down: on the original only the keyboard wait does.
  BREAK no longer ends a cassette search, as on the original; a black-box case can expect a timeout (`#expect-timeout`).
  A black-box record now holds the bytes the printer port received (`printer`, only when the case printed: what its own
  `LLIST` and `PRINT #-2` sent: a byte at each rise of the strobe that leaves the DAC's bits as they were, so a
  sound's or the cassette's writes are never taken for printing; records carry `rule: 2`, and the bb10 records
  made before it are not compared on it), and each tone of a `#wav` its first level; `compare.js` compares the printer's bytes
  exactly and, for records that have first levels, each tone's first level and number of levels exactly and its writes
  within a field's worth (records made before these fields keep their verdicts).
  A black-box case can say `#printer-ready`: the printer's BUSY input (PIA1 PB0) then reads ready, as with a printer
  attached and on line; the case `stmt-printer2` asks the original for `LLIST` and `PRINT #-2` that way.
  `LIST` prints no empty row after a line that fills its last row and shows at most 249 characters of a line, a
  loaded program ends at its end marker, and `DRAW` passes over spaces before a number: with these, the listings of
  all 33 listed programs in the 36-program corpus match the original's.
  A black-box probe, `famous-pokes`, asks the original about the well-known speed and low-RAM POKEs; the lint lets
  a probe write only the SAM's rate bits among the I/O addresses.
  Another probe for the original, `ram-pointers2`: what `$25-26` holds, where the typed line and an `INPUT` reply
  are kept, `TIMER`'s bytes read so that the interpreter's speed cannot change the answer, and typical loops timed
  in fields, to compare the interpreters' speed.
  A probe for the next batch, `ram-ptr25`, asks what moves `$25-26`: each kind of string made in direct mode and in a
  program.
  Six cassette cases for the same batch ask the original what the records so far left open: the blink and the
  motor while it reads files of several blocks, a line without a number in the middle of a program saved as text,
  what a file left open by `?IO ERROR` refuses and what closes it, `CLOAD`, `CLOADM` and `SKIPF` inside a program,
  where `CLOADM` keeps the exec address and whether its offset moves it, and data files' records, errors and what
  closes them. The lint lets `CLOADM` take an offset when the code still loads into the memory set aside.
  An `RND` case for that batch records the original's sequence from cold start, after reseeding and for whole-number
  ranges, each value with the five bytes it is stored as, and which bytes of low RAM one `RND` changes, to see whether
  the generator can be told from what it prints. Ours is unchanged.
  BASIC's own variables now sit where the original keeps them (the program and string pointers at `$19-$28`, the
  line running at `$68`, the output device at `$6F`, the cold-start flag at `$71`, the text pointer at `$A6`, `TRON`
  at `$AF`, `TIMER` at `$0112`, lower case at `$0149`), so the well-known `POKE`s (`TRON`, lower case, `PCLEAR`-like
  `POKE 25,6:NEW`, `TIMER`) work as on the original; `tests/basic-ram.test.js` pins them and replays two real
  records.
  `CLOAD`, `CLOADM` and `SKIPF` show what the original shows while they read: the screen cleared, `S` at the top left
  changing between normal and inverse once a block, a file passed over as `S NAME` and the screen cleared again at
  its end, the file wanted as `F NAME`, and the prompt or the error on the next row. `CLOAD` of a data file is
  `?DS ERROR`, given (as a text line without a number) once the whole file is read, and after a load that failed
  with `?IO ERROR` the next cassette statement is `?AO ERROR`, as on the original. A second size pass, with no
  behaviour changed, takes the ROM from 16,040 to 15,157 bytes (the room cassette data files need).
  Cassette data files are in: `OPEN "O"` and `OPEN "I"` on device `-1` (with or without `#`), `PRINT #-1`,
  `INPUT #-1`, `LINE INPUT #-1`, `EOF(-1)` and `CLOSE`, with `?NO`, `?ID`, `?IE`, `?AO`, `?FM`, `?DN` and `?FD`
  errors. The black-box case `cas-files` now runs on ours as on the original: the same screen, line for line, and
  the same file on the tape (a type-1 namefile, the same data block by its hash, an end-of-file block, the motor
  stopped between them); only the leader lengths and motor timings differ, as they already did for `CSAVE`.
  The interpreter is faster where a cycle profile showed its time going (rounding, moving numbers into the
  accumulators, `NEXT`'s compare with its limit, starting each statement), with no result changed: 2000 empty
  `FOR`/`NEXT` passes take 119 fields against the original's 113 (142 before). SHIFT-@ pausing a running program
  has a test (`tests/basic-pause.test.js`). A division takes about 3,900 cycles where it took 5,900 (the same
  bits), so reading numbers is faster too. `GOSUB` waits a little, so it is never faster than the original's (500
  passes: 83 fields on both).
  The eight timing loops of the black-box probe `ram-pointers2` now take on ours the number of fields they take on
  the original: an empty `FOR`/`NEXT` (2000 passes) 113, `X=I+2.5` 205, `X=I*2.5` 224, `X=I/3` 177, `A$=STR$(I)`
  174, `GOSUB`/`RETURN` 83, `I=I+1:IF I<1000 THEN 80` 516, `B$=MID$("HELLO",2,2)+"X"` 137 (they took 118, 259,
  257, 232, 285, 83, 518 and 176). No result changed: expressions read each character once, division, addition,
  normalising and reading a number are shorter (a division about 2,600 cycles), and a whole number is printed from
  its own digits; where that made ours faster than the original, a counted delay brings it back. The ROM is 46
  bytes larger (15,618). `tests/basic-ram-loops.test.js` checks every loop: the original's count or up to two fields
  more, never fewer.
  The typed line and its crunched form are where the original keeps them (`$02DD`, and `$02DC` a byte behind,
  crunched over the typed line), from the black-box probe `ram-pointers2`: the text pointer in direct mode, a typed
  line and a reply to `INPUT` now sit at the original's addresses. A namefile, and the blocks of a file passed over,
  are read into their own buffer below the line (a typed `CLOADM` or `SKIPF` still runs from the line).
  `RND` now gives the original's sequence: every one of the 434 values the black-box case `rnd-seq` recorded, with
  the five bytes it is stored as, from a cold start, for `RND(1)`, `RND(6)`, `RND(100)` and `RND(65535)`, and after
  `RND(-1)`, `RND(-2)` and `RND(-12345)`. The generator was inferred from those values alone (docs/clean-room-basic.md
  section 10, question 5); its seed is at `$0116-$0119`, where the original keeps it, so a `POKE` there sets the
  sequence. A negative argument now gives a fraction, as on the original, not a whole number. The ROM is 7 bytes
  larger (15,625).
  The black-box batch bb9 settled the rest of `RND`. `RND(n)` now makes n whole first and gives `INT(f x INT(n) +
  1)`, each step rounded, which reproduces all 171 values of `rnd-args` with their bytes (`RND(1.5)` was 2 where it
  is 1; `RND(1)` is 2 when the fraction rounds to 1). An argument whose exponent byte is 0 counts as 0 even with its
  sign bit set (it reseeded). A cold start puts 128 at `$0115`, which `RND` never touches. Reading a number keeps the
  first digit past 32 bits, so 4294967296 is 2^32 as on the original (it was 4294967300), and scales the digits by
  one rounded product or quotient by 10 for each place of the decimal exponent, as the original does: it reads 1E38
  and 1E30 two units above the nearest, 1E-30, 1.00000001 and .999999999 one above (ours read each to the nearest).
  Still different: `RND`'s time (ours faster for `RND(0)` and `RND(n)`, slower after a reseed) waits for the next
  black-box batch. The bb9 `RND` cases that print values now match the original but for one printed value (`8E+37`, which ours
  prints as `8.00000001E+37` from the same five bytes), and `rnd-state` and `rnd-neg` match exactly. The
  ROM is 15,909 bytes.
  The cassette now does what the black-box batch bb8 recorded on the original. Every block read or written goes
  through one buffer at `$01DA`, and `CLOADM` keeps the exec address at `$9D`. The motor stops after every namefile
  read, after an end of file and after each block of a gapped file passed, skipped or loaded; writing, it stops
  after every namefile, and each block's run is as long as the original's (a 256-byte leader after the motor starts,
  one `$55` while it runs, and the original's bit times: about 41.5 fields more a block). A text program's lines go
  in about as fast as on the original (a field a line, where ours took up to three), and characters go to the tape
  at its pace. A line without a number is `?DS ERROR` when the next line is begun, keeping the lines before it; a bad
  block in a file passed over is `?IO ERROR`. In a running program `CLOAD`, `CLOADM` and `SKIPF` show nothing, and
  data files never blink. A file left open is refused by `OPEN`, `CSAVE` and `SKIPF` with `?AO ERROR` and stays
  open; `CLOAD` goes ahead and `RUN` closes it. `OPEN "O"` builds its namefile over the last record written,
  `OPEN` to `#0` or `#-2` is no error, `OPEN "I"` of machine code or a tokenised program is `?FM ERROR`, and
  `INPUT #-1` drops what is left of a record. `$25-26` holds where the last string copied into the string space
  ends, and a direct `GOSUB` whose `INPUT` reply ran over the typed line returns to `OK`. Of the 99 recorded cases,
  52 now match the original exactly (44 before); the cassette cases that write differ only in the leader counts the
  tape decoder reads (and a recorded tape read back). The ROM is 187 bytes larger (15,812 with the `RND` change).
  Reading a number (a constant in a line, and so also `VAL`, `READ` and `INPUT`) now takes about 700 cycles more for
  each digit that is not 0, comes before any point and has a digit that was not 0 before it (`32767`: four), as on the original: the PEEK loops of the black-box cases `cas-cloadm2` and
  `crunch-else` ran 186 to 328 fields faster on ours, and now take the original's time or up to 1% more. The eight
  `ram-pointers2` loops stay within two fields of the original. `MOTOR ON` now waits about 25 fields for a motor that
  was off, as the original does (`MOTOR ON`, 500 empty passes and `MOTOR OFF`: a run of 54.02 fields on both). Of the
  99 recorded cases, 53 now match the original exactly. The ROM is 27 bytes larger (15,839).
  From the bb9 records: `NOT` straight after a relation or another operator is now an operand, `NOT` and the relation
  after it, as on the original (`PRINT 1<NOT 0` is 0, `5+NOT 0` 4, `-NOT 0` 1; ours gave `?SN ERROR`). `PRINT USING`
  prints a fixed field's number that is more than 32 bits once scaled to its decimals as digits (`"#####.#####";100000.5`
  is `%100000.50000`, where ours printed `% 1.000005E+10`), and an E field whose rounding carries out puts the 1 in the
  sign's place and keeps the exponent (`".##^^^^";999999999` is `.10E+10`, `"#.##^^^^"` gives `1.00E+09`), as on the
  original. Both bb9 cases now match their records (`tests/basic-bb9-expr-using.test.js`). The ROM is 66 bytes larger
  (15,905).
  From the bb10 records of numbers: printing a number of 1E9 or more now scales it by single quotients by 10, as
  the original does, so 8E37's bytes print as `8E+37` (ours printed `8.00000001E+37`) and 9.99999999E17 as
  `9.99999999E+17` (ours `1E+18`); bb9's `rnd-args` now matches its record whole. `SIN`, `COS` and `TAN` work in
  turns as on the original: they give a value for any argument (0 from 1E10 on, where ours gave `?FC ERROR`), and
  all 39 of the recorded values are the original's bit for bit, `TAN(1)` among them. `VAL` reads `&H` and `&O`
  strings (`VAL("&HFFFF")` is 65535; it gave 0), and an octal number takes 8 as a digit. `PRINT USING` prints a
  number of 1E9 or more in a fixed field as `%` and the number as `PRINT` has it (`"##.##";1E20` is `% 1E+20`), and
  an E field with a sign of its own whose rounding carries out prints after a `%` (`"+.##^^^^";999999999` is
  `%+1.00E+09`). A number below the smallest is stored with the mantissa the original leaves (2.9E-39 as
  0,124,160,41,60, 1E-39 as 0,32,0,0,0). Still different: the printing of one number with exponent byte 1
  (`tests/basic-bb10-num-trig.test.js`; `LOG`, `SQR` and the powers match now, below). The ROM is 6 bytes smaller (15,903).
  From the bb10 records (`tests/basic-bb10.test.js`): a block written after the motor starts now has the original's
  shape, a leader of 256 `$55`, a pause while the checksum is worked out, then the block's own `$55` and `$3C`, so the
  tape decoder reads the same leader counts as from the original's tapes (1, 2 or 258: the pause splits the leader
  off a block of 10 bytes or more), and a data byte takes the original's time to write. Reading waits about half a
  second after the motor starts, so a block whose leader the decoder dropped is missed as on the original. `CSAVE ,A`
  writes a carriage return before the listing (an empty program writes one CR), every namefile takes its exec and
  load addresses from the block buffer as it was, characters printed to the tape, lines of `CSAVE ,A` and records
  read by `INPUT #-1` go at the original's pace, and `OPEN "I"` typed shows the search as `CLOAD` does and reads the
  first data block. `PLAY` and `SOUND` write the DAC four times a period (the middle, the high, the middle, the low),
  and a pause writes as often as the original's. `$0097-$0098` holds 1,118 at a cold start, as on the original,
  and is the cursor's delay (the debounce stays 300 passes). `DLOAD` and `DLOADM` stay `?FC ERROR` where the
  original waits for the serial port (docs/clean-room-basic.md section 13). Of the 130 recorded cases (all but
  `rnd-long`), 91 now match the original exactly (83 before). The ROM is 26 bytes larger (15,929 with the numbers changes).
  From the bb10 timing probes, ours now takes the original's time, or a little more, by the original's own costs
  rather than by delays fitted to a few loops: a digit of a number by the number so far and the digit's bits (in a
  constant, `VAL`, `READ` and `INPUT` alike), a 0 and a digit after the point their own; a product by the bytes and
  bits of its right operand (it was the left one's); `INT` by the places it drops; `AND` alike for any operands;
  `RND` by its seed. `MOTOR ON` leaves the interrupts on, so `TIMER` counts through its wait, and waits again when the
  motor already runs, as on the original. Where that made ours faster than the original, ours was first made faster
  still (relations, normalising, shifting, finding a line), so none of it got slower than it had to; no result
  changed. Every loop of `time-literals`, `time-ops`, `time-mul`, `time-int`, `time-motor` and `rnd-timing`, the eight
  of `ram-pointers2`, `cas-cloadm2`'s spans and `snd-timer`'s typed loop now takes the original's count of fields or more, at most 7.4% more
  (`RND(.5)`; most within 3%), where 36 of those 71 loops were faster before; `tests/basic-timing.test.js` and the `tests/basic-timing-*.test.js` beside it check the probes, with
  mutants of the model. The ROM is 171 bytes larger (16,102 with the numbers and cassette changes).
  A size pass that changes no instruction's timing takes 2 bytes (16,100; every screen and PIA write lands on the same
  cycle in all 104 black-box cases), and `tools/basic-size.js` now ends a routine at the next label or its module's end
  and prints the ROM's occupied, reserved and free bytes (`tests/basic-size.test.js`).
  The ROM now keeps only the entry points Dragon Data's "Dragon 32 Information for Machine Code Users!" (1983) publishes,
  instead of all of `$8000-$80FF`: a jump at each of `$8006-$8027` (to our keyboard poll, screen output, cassette relay
  on and off, byte write, byte read and bit read; `$FF` where no routine of ours does the job) and the word table at
  `$A000-$A00D` (`$A000` the keyboard poll). The code starts at `$802A`, leaving 226 bytes free
  (`tests/basic-entry.test.js` checks the layout and calls the screen, relay, tape-write and keyboard stubs from
  machine code).
  `EDIT` works, as the bb10 record `stmt-edit` shows it on the original (it gave `?FC ERROR`): `EDIT n` prints the
  line, then its number again for editing; ENTER shows the rest and stores the line, X goes to the end and inserts,
  L shows the line and starts again, a count and space moves on, H deletes the rest and inserts, nD deletes n
  characters, and a missing line is `?UL ERROR` (no number is line 0); in a program it ends the program with no
  `OK`. Ours matches the record exactly (`tests/basic-edit.test.js`). The other edit commands are not built yet:
  the bb11 records `stmt-edit2` and `stmt-edit3` show them, and ours differs from both. The ROM is 206 bytes larger (16,329 with the published entry points; 20 bytes are left below the vectors).
  `MOTOR ON` waits about a third of a field less (25.6 fields), close to the shortest wait at which no recorded motor
  run is shorter than the original's: ten `MOTOR ON:MOTOR OFF` take 256 fields against the original's 254 (259 before).
  The cold start stays about 63 fields shorter than the original's, by decision: no program can see it. Each black-box
  result now holds `start`, the frame at which the clean start's `OK` held (after the `CLS` typed at the start), so
  two ROMs' timings can be lined up from there and not from power-on.
  From the bb12 records (`time-loopb`): converting a number to an integer (`AND`, `PEEK`'s address) now waits for each
  place under 15 bits, not 16, a little longer each, so a 15-bit number waits nothing: `time-loopb`'s loop B (the
  loop of `cas-cloadm2`) takes 576 fields against the original's 573 (578 before), and `cas-cloadm2`'s last span
  2,416 against the original's 2,396 (at most 2,419.96). No
  recorded loop is faster than the original's.
  The ROM is 132 bytes smaller (16,197 before `LLIST` below; 152 bytes free before the vectors): shared tails, tests
  dropped where the flags were already set, flags known to be 0 set with `INC`, an `IF` that is false ending through
  `REM`'s scan, three more two-byte calls (`COMMA`, `LPAREN`, `ERROR`), the first 13 functions' bracketed argument
  read in one place; no recorded loop is faster than the original's.
  `LLIST` and `PRINT #-2` print, as the bb11 record of the original shows them: each line as `LIST` shows it with a
  carriage return, numbers as on the screen, `PRINT #-2` alone a carriage return, and a wait while the printer's busy
  line is high; the published entry `$800F` is the printer routine (`tests/basic-printer.test.js`). On the printer,
  `,` and `TAB(` count the printer's own column, and BREAK or an error during `LLIST` puts the output back on the
  screen. The ROM is 116 bytes larger with them (16,313; 45 bytes free).
  `LOG` works as the original's does, from bb10 `fn-last-bit`: a mantissa from 1/2 to 1, t = 1 - sqrt 2 / (m + sqrt
  1/2), a four-term series of our own fit and - 1/2, so every `LOG` value of bb10 `fn-last-bit` is the original's bit
  for bit, near 1 too, and `SQR` of .1, .5 and 2 with it; `LOG(1)` is ln 2 x 2^-32 (1.6E-10), not 0, and 1 to a large
  or fractional power is not exactly 1 either (`1^1E9` 1.17513837), both as on the original. 6 bytes
  (16,319; 39 bytes free).
  `LINE`, `GET` and `PUT`'s rectangles and `PRINT USING`'s field scan are 100 bytes smaller and faster than they
  were (16,219; 139 bytes free); no record times them on the original yet, and every recorded loop is as before.
  `^` is always `EXP(y LOG |x|)`, as the original's: a whole power is no longer worked out exactly (2^2 is 4 and a
  unit, 2^66 and 2^126 now print as the original's), a base below 0 still takes a whole exponent and keeps its sign by
  the exponent's parity, and `0^0` is 1. 22 bytes fewer (16,197; 161 bytes free).
  `POKE 111,254` sends the output to the printer, as on the original (bb13a), with the printer's own column for `,`
  and `TAB(`. The `CLS` statement and the screen's move up a row wait as long as the original's (bb13c), so printing
  on the screen is no longer faster than on the original, but for numbers of one or two digits (bb13d to time
  them). 23 bytes (16,220; 138 bytes free). `MOTOR ON` waits a quarter of a field longer (25.85 fields), so that a
  typed `MOTOR ON:PRINT TIMER` still counts the original's 26 now that the screen's echo takes a little longer.
  `LIST` and `LLIST` end the line they are on, in a program too, as on the original (bb13c): what follows them on
  the line, or the program's next lines, is not run.
  A negative number to a whole power of 32768 or more takes its sign from that power's parity, as on the original
  (bb14b): `(-1)^32769` is negative, where ours gave a positive result. No bytes added.
  Printing a number of one digit is no longer faster than on the original (bb14): `PRINT` waits a little after it
  (bb13b `cas-echo-5`, 2% faster before, is now 2.8% slower). 11 bytes (16,277; 81 bytes free).
  The printer takes each byte as long as on the original (bb14): `PRINT #-2` of 300 bytes counts the original's 6
  fields, and bb13a's `TIMER` after a `PRINT #-2` its 1. 5 bytes (16,282; 76 bytes free). `LLIST` takes as long
  as on the original too, a little longer at the end of each line (bb14 time-printer is identical): 11 bytes
  (16,293; 65 bytes free).
  `RENUM` refuses a line reference of 64000 or more with `?SN ERROR`, and a step that
  takes the last line past 65535 with `?FC ERROR`, both as on the original (bb15). 3 bytes (16,301; 57 bytes free).
  `RENUM` checks every reference before it changes any: a `?SN ERROR` for one of 64000 or more after others, or an
  `?OM ERROR` as the references grow (at their largest, not only at the end), leaves the program as it was, where
  ours left it half renumbered; and a reference of more than 127 digits (leading zeros) is renumbered as any other,
  where ours wrote it into a program of junk lines or hung. 30 bytes.
  `PRINT USING` with a format of 128 characters or more prints its field where the original's does (bb14): ours read
  such a format before its start from the 128th character on, putting the digit in the wrong place and then giving
  `?FC ERROR`. No bytes added.
  `EDIT` has the original's full set of commands (bb11 to bb13c): I inserts, nC changes n characters, nS c moves on
  to the n-th c and nK c deletes up to it (the rest when there is none), A starts again from the line as stored, E
  stores the line without showing the rest and Q leaves it as it was; in insertion the left arrow takes the last
  character out and SHIFT with the up arrow goes back to the commands; `EDIT 10X` is `?SN ERROR`, and a line of 32
  characters leaves an empty line under its first copy. All ten `EDIT` records are identical on ours
  (`tests/basic-edit.test.js`). 132 bytes (16,351; 7 bytes free). After `PRINT "XY";` the line follows XY on its
  row, as on the original (bb15); all sixteen `EDIT` records are identical. 7 bytes (16,303; 55 bytes free).

#### Changed

- Dragon 64 clean-room BASIC size pass 12, with its timing correction, frees 54 contiguous bytes over p11. `PRINT USING` and decimal input give the same results and never run faster than p11. Literal scans, field lookahead, some fixed-point and exponent formats, and some decimal inputs near 32-bit overflow take extra cycles. All replay records are unchanged. 83 bytes are free at `$BF9D-$BFEF`; the 8 `GFXROOM` bytes remain reserved for graphics.
- Dragon 64 clean-room BASIC's `CIRCLE` short arc, `DRAW`'s repeated scale (`S2`, `S4`, `S8`) and its `X` substrings, and `PAINT` with border 0 now take the original's time (bb20), where they were faster: `PAINT` with border 0 took 146 fields where the original takes 370, and now 373; the others match exactly. 67 bytes. Every `S` in a `DRAW` and every partial `CIRCLE` arc now pays that cost, so changing the scale or drawing a longer arc is never faster than repeating the scale or drawing a shorter arc (8 bytes fewer, held after the graphics routines so that no published address moves).
- A negative base raised to a fractional power enters the ?FC error path with A = $FF and B = FRACNZ, the signed count from truncation.
- The Dragon 64 clean-room BASIC's replay of every recorded case against the reference build runs in files planned from each case's measured time (`tools/basic-replay-shards.js`), each near 30 s alone, with the four longest of them (`time-line-bf`, `probe-keywords`, `probe-tokens`, `ram-pointers2`) in files of their own; `rnd-long`, over three minutes, runs as `node tests/basic/replay-long.js`, a CI job of its own that `gates` requires. `tests/basic-replay-controls.test.js` proves every row is replayed exactly once.
- Dragon 64 clean-room BASIC's cold start marks the workspace ready for a warm reset only after the empty program and the ten `USR` slots are in place: a reset pressed during cold initialization now starts cold again instead of taking the warm path over an unset workspace.
- Dragon 64 clean-room BASIC keeps `$BFF0-$BFF1` free: on the 6309 CPU options that word is read at `$FFF0` as the trap vector, and the build refuses any byte of ours there.
- Dragon 64 clean-room BASIC frees 87 bytes of its ROM (shared entry points, shorter skips over one or two bytes, routines moved): 106 contiguous bytes are free at `$BF86-$BFEF`. The first direct-mode `EXEC` sees Y = `$0099` and U = `$0600` left by the cold start, as since the table-driven cold start.
- Dragon 64 clean-room BASIC's `INSTR` with an empty search string gives 0 when the start is past the string's end, as the original does (`INSTR(1,"","")` and `INSTR(3,"AB","")`; ours gave 1 and 3). No bytes. The original's 100 recorded bb16 cases are replayed on ours by `tests/basic-bb16.test.js`. A name in a `DRAW` or `PLAY` string that does not start with a letter (`DRAW "X=Q$;"`) is `?FC ERROR`, as on the original, not `?SN ERROR` (10 bytes: 16,335 used, 15 free). `PRINT USING` with a `;` or `,` after its last item still prints the format's characters up to the next field, as the original does (`PRINT USING "[##]";7;` prints `[ 7]`, ours printed `[ 7`), and then no new line (9 bytes: 16,344 used, 8 free). Eight bytes more are freed without changing a cycle (a constant 1 stored once, two shorter instructions, a shorter call): 16,336 used, 16 free.
- Dragon 64 clean-room BASIC frees 106 more bytes of its ROM (a fifth size pass: `PAINT` scans in its mode's own coordinates, `PRINT USING` keeps the field width its parser found, `DRAW` reads both parts of a direction from one table); `PAINT` then takes 15 of them, for a fast pass over uniform bytes and its recorded timing, leaving 30 unused.
- Dragon 64 clean-room BASIC's PAINT follows the recorded bb18 timing ranges for small shapes, combs, full pages and repainting. All twelve graphics pages match the original, including the partial fill at the out-of-memory error. The recorder can capture graphics RAM after PRINT or an error switches the display to text.
- Dragon 64 clean-room BASIC now prints all 151 recorded tiny values with the original's digits, including
  `5.00000001E-39` and `7.00000002E-37`.
- The Dragon 64 clean-room BASIC keyboard map uses 49 fewer ROM bytes and keeps the scan and debounce timing.
  Sharing five instruction tails saves another 11 bytes, leaving 72 bytes free.
- Dragon 64 BASIC evaluates the fractional power of two directly in EXP. The recorded
  bytes for EXP(2), SQR(3), SQR(1E30) and all 33 bb13c powers now match, as does
  the printed difference between SQR(1E8) and 10000. LOG also matches every byte of the
  29 distinct arguments in bb10 and bb13c, including the cancellation near 1. At the arguments bb14b time-math
  times (EXP(2), LOG(.625), SQR(3), 3^.5, 2^10), EXP, LOG, SQR and ^ are no faster than the original's and at most
  8% slower: EXP needs no wait, LOG waits 512 cycles. 0 bytes (16,266; 92 bytes free).
- **For contributors: the long BASIC test suites are split by case group.** basic-cassette, basic-ram, basic-drawing,
  basic-bb10, basic-timing, basic-bb10-num, basic-sound, basic-cursor, basic-lang and basic-gfx (38 to 128 s alone)
  are now 43 files of at most about 30 s alone, each with the checks of its cases and the mutants that break them;
  every check is kept (the same `ok` lines, compared before and after). None needs `tests/all.js`'s longer cap any
  more, so `LONG_SUITES` keeps only regress and the two state suites: on a slow CI runner basic-bb10 was killed at
  240 s.

#### Fixed

- Dragon 64 BASIC's `CLOADM` of a machine-code file loaded at `$0100` (Gridrunner, Fishy Business) no longer ends in `?IO ERROR`. The file's data replaced the gap flag at `$012E` that the reader was using, so the motor stopped after each block and every other block was missed. CLOADM now reads the flag once, before the first data byte. Writing `$00AE` during a CLOADM no longer turns it into a program load. The 14 bytes come from shorter code elsewhere, with no change in cycles.
- Dragon 64 BASIC now accepts the interrupt-vector targets planted by Dig-It, Fishy Business, and Gridrunner. The field handler at `$9D3D` acknowledges the PIA and increments TIMER in 77 cycles including RTI. The short FIRQ frame returns through `$B469`.
- Dragon 64 BASIC sets PIA1 port B DDRB to `$F8` and CRB to `$37` at reset. Writing PB1 leaves the speaker level unchanged. A rising cartridge-line edge asserts FIRQ.
- Dragon 64 clean-room BASIC's `CLEAR n,top` keeps a string space of n bytes when the top is an expression that uses an array (`CLEAR 200,Z(0)+28000`), where ours kept none: working out the array overwrote the size it had read. It uses no bytes.
- Dragon 64 clean-room BASIC's `RUN "name"` with no disk system gives `?UL ERROR`, as the original does (bb21), where ours gave `?SN ERROR`; `LOAD "name"` and `SAVE "name"` still give `?SN ERROR`, as on the original. 10 bytes.

### 0.4.7

#### Fixed

- **The Dragon 64 Plus's 80-column screen no longer says "[object Object]".** Choosing it (or the Dragon video back)
  in Display showed a toast reading "[object Object]" since 0.4.4: `Session.selectScreen` handed the display settings
  back to the page, which says whatever comes back. It now returns nothing.

- **The tour shows WYRMFIRE's credits only.** While the tour plays, the strip under the screen no longer says where a
  WAD of your own stays or what is off while one runs (its offer already waited): the credits, Freedoom's licence among
  them, stay.

##### For contributors

- **The Debugger's listing is scrolled only by the tour.** `js/ui/debugger-panel.js` set the disassembly's scroll on
  every refresh, to 0 outside the tour's pinned phone layout; it now writes it only while pinned (and puts it back once
  when the tour unpins), so a listing given a height keeps where the person scrolled it (`debuggerScreen`).

- **Rebalancing the browser-check shards from a CI run: merge the raw per-shard times.** AGENTS.md and
  docs/development.md said to `--merge` a run's `browser-check-timings` artifact, which the `gates` job already writes
  smoothed (`--merge-out`), so following them smoothed twice. They now name the shards' own `timings-<shard>.json` (in
  `counts-pages-<shard>`); `tests/browser-check-shards.test.js` shows the double smoothing and holds the docs to it.

- **The toast's over-the-bar threshold is pinned where it matters.** The `feedback` browser group now raises toasts of
  two and three lines on a 375x667 phone held upright, where they reach the fallback slots (no desktop size does: 1440x900,
  1366x768 and 1280x720 keep up to four lines under the screen), and checks that neither takes the one-line slot over the
  app bar. A threshold of 2.5 lines in `overBarTall` put the two-line toast over the bar and now fails it.

### 0.4.6

#### Added

- **The tour's link and schedule:** `?demo=1` is a two-minute loop of what CLOADM does, `?demo=social` a thirty-second
  cut played once, both on a Dragon 64 with the built-in firmware (no ROMs): WYRMFIRE walking its level, the CRT and
  Sharp views, the Debugger stopping WYRMFIRE's main loop and stepping it, the Assembler typing and running a short
  program (`examples/tour/tour.asm`), LIZA, Minesweeper and a BASIC listing as a link brings one
  (`examples/tour/listing.bas`), each with its caption. `js/tour.js` holds the scenes, their frames and captions, and
  plays them on a Session by emulated frames, never the wall clock, so every pass shows the same pictures. The tour plays
  only on a plain visit: a share link, `program=`, `app=claude`, `nitros9=`, `embed=1` and a link's files and ROMs
  (`load=`, `tape=`, `cart=`, `disk=`, `rom=`) each open instead, and the status line says `demo=1 is ignored: … opens
  instead`. While it plays, `machine=`, the model's options, the Display settings, `sound=`, `turbo=`, `fasttape=`,
  `autorun=`, `selftest=`, `joy=`, `touch=` and `storage=` are ignored, one line each; `record=1` stays. Any other `demo=` value is
  refused in one line (`demo=0 isn't a tour CLOADM has (1, social)`), and the page opens as it would.
- **The tour reads and writes nothing of yours:** with `?demo=1` or `?demo=social` the page starts on in-memory settings,
  an in-memory store for programs and ROMs, and no Claude: your saved machine, settings, Library, ROMs, quick snapshots
  and Claude key are never read or changed, no other CLOADM tab is told anything, and the page registers no service
  worker, asks the browser to keep nothing and offers no install. Anything that would reach your storage or send
  something (Add ROMs, the Library, opening, dropping or pasting a file, snapshots, Share, every download: Save .BIN, Save
  printout, the tape's Save .WAV and Record, the DriveWire drive's Save; settings export and import, Install, DriveWire, Claude, the bug report) first asks "Leave the tour? CLOADM opens normally; the tour's game
  isn't kept." [Open CLOADM] [Stay]; Open CLOADM opens the plain page.
- **The tour plays on the page:** "Loading the tour…" until WYRMFIRE's level is on screen, then each scene with its
  caption under the screen (in the Debugger's header while it shows the Debugger and the Assembler), the end card over
  the screen, and again from a fresh power-on; `?demo=social` plays once and holds its end card. The first key, tap or
  Stop tour hands the machine over where it is, with the sound on: "It's yours.", "It's yours. Esc for the menu.", or in
  the Debugger "It's yours: stopped in the Debugger. Resume to run on.". The tour's listing card is live from then on.
  If the tour can't get its files, it says so and the page is yours.
- **The tour on a phone, and its fallbacks:** in a window 700 px wide or less the emulator's scenes caption on the
  monitor's bezel, and the Debugger and the Assembler are one column: a 44 px header with the status line, the
  registers four to a row, the screen, five lines of disassembly with the PC held on the third as the tour steps (the
  social cut: three lines, no flags, a bigger screen), the Assembler's eight lines with Assemble & run alone, and the
  caption in a two-line bar at the bottom. Where the Debugger's panels don't fit (an iPhone SE), it shows one at a time:
  the screen, the registers, the disassembly. The hand-over gives back the page's own Debugger. The Debugger now shows
  each of the tour's steps as it is taken, on every width. Without WebGL there is no Display scene, and WYRMFIRE's two
  lines take its time. With your system's Reduce motion nothing plays until **Play the 2-minute tour** (**Play the
  30-second tour**) is pressed; the tour stays muted, and every change is a cut. `?demo=social&record=1` (and
  `aspect=16:9`) plays the cut in the record layout, for recording it.

#### Changed

- **The Old TV warm-up** no longer plays with `?demo=social` either: it is held back while either tour plays.

#### Fixed

- **CRT · composite and Sharp · RGB** no longer show a toast reading "[object Object]" when pressed.
- **A phone sheet opens at its top with two cards in it.** With the RAM-switch card and the "another machine" offer
  both up, the Settings sheet opened scrolled past them (about 280 px on an iPhone SE), as the focus went to its first
  tab, under the cards. The focus now goes to the first card's first button, in view under the sheet's heading
  (`js/ui/phone-sheets.js`); the browser check's `phone` group opens Settings over both cards on three phones.
- **A toast with its Details open no longer covers the app bar.** On a wide window a toast that has no room by the
  screen may lie over the app bar, but only when it is one line; that was measured on its text alone, so a toast with
  Details open (about 110 px tall) lay at the top left over the machine chip and Add ROMs. Now all it says is measured
  (its text, Details and second line), and a taller one docks under the screen (`js/ui/feedback.js`).
- **The Library's rename field covers the whole card on a phone.** Its help line wraps at 390 px, and the editor,
  as tall as its content, stopped part-way down the card and cut through the card's "DragonDOS binary · Dragon" line.
- **WYRMFIRE's strip:** a toast keeps off it, as it does the other controls (a WAD error's toast lay over the foot of
  "Use your DOOM1.WAD…" on a 1440×900 window), and its buttons no longer flash Chrome's tap highlight.

##### For contributors

- **`tests/user-config.test.js` no longer races other test runs.** Its check that `tests/all.js` keeps a
  `NODE_COMPILE_CACHE` the caller set (named like a killed runner's cache) failed whenever another `tests/all.js`
  started meanwhile on the machine (`tests/allsummary.test.js` starts several) and swept that directory first. The
  runners it checks now get a temporary directory of their own (`TMPDIR`, `TMP`, `TEMP`), so only the runner under
  test sees the directories it plants.
- **The CI browser-check shards are rebalanced from CI's own times.** The `phone` group took about 113 s on CI against
  29 s in `.github/browser-check-timings.json`; the times of a green stage run are merged in (`--merge`, smoothed).
- **The debugger's disassembly heading is checked to name the CPU** ("Disassembly · 6809") on the desktop and at
  390 px wide (`debuggerScreen`).

### 0.4.5

#### Changed

- **Every program CLOADM brings has a card, and is loaded by its path.** The welcome menu, LIZA, the colour demo,
  2048, Minesweeper, WYRMFIRE and the starter game each have a `.json` card beside their files (`examples/liza.json`,
  `examples/wyrmfire/wyrmfire.json`, …), in the share link's own card format: which file each model or CPU gets
  (`variants`), that it runs on the built-in firmware and never needs BASIC, the RAM it needs, whether it may be shared
  as a file, and what it is played with (`catalog`). The page's Programs list, the command line and the MCP server read
  the programs index that `tools/build-examples.js` writes from the cards (`js/program-index.js`); nothing lists the
  programs by hand.
- **The page:** `?program=examples/liza.json` (a card's path; only CLOADM's own) starts a program, in place of
  `?start=liza`. The program pages (`cloadm.dev/liza/`, `/2048/`, `/minesweeper/`), the landing page and a WYRMFIRE
  share link use it. `?start=` is gone. A game on a machine with too little RAM now gets the same one-click RAM switch
  LIZA has ("Switch to 32K and run Minesweeper").
- **The command line:** `--load examples/liza.json` (from any folder) starts a bundled program, in place of `--program
  liza`; a `.json` card of your own runs as it says, and `--load game.bin` with `game.json` beside it uses that card.
  `--machine` and `--option` come before the card, and the card before what is detected. A card's files must be in its
  own folder, named without a path. A malformed card is refused in one line, never as an internal error. Run in a folder
  with its own `examples/liza.json`, CLOADM's card is still the one loaded, and a note says so (`./examples/liza.json`
  loads yours). `--describe` lists the programs. `--program` is gone.
- **The MCP server:** `load` takes a bundled program by its card's `path` (`examples/liza.json`; its description lists
  them), a card in the media root, or a file with its card beside it. Its `program` argument is gone. The skill and its
  evals say so.
- A program a model has no build for is refused with its reason ("2048 has no version for the MC-10.") by the command
  line and the MCP server alike, and the page's status line gives the same reason; too little RAM names the options
  that are enough ("LIZA needs 20K RAM or more; this MC-10 has 4K. Switch the RAM option to 20K to run it.").
- A card's `catalog.id` (the name links and snapshots use) and `catalog.runs` (the Session's own start: a game's header,
  LIZA's postcards) count only for CLOADM's own programs: a card of yours that has them is refused, saying so.
- What ran last is remembered by its card's path; a "Last time" or carry-on entry stored before this version is
  forgotten once.

Share links and snapshots are unchanged: a link's or a snapshot's `program` (`liza`, `2048`, `minesweeper`) still
opens, through the card whose `catalog.id` it is.

##### For contributors

- **Housekeeping.** The daily whole browser check (`browser-daily.yml`) runs on `main` and on the release-stage
  branch it picks at run time, the one with the highest version (`.github/scripts/daily-refs.js`; AGENTS.md 4.7), so
  it never runs on a stale stage again. The one-off Worker that purged the pre-0.4.3 short links is removed. The MCP
  protocol versions both servers speak (`cloadm --mcp` and the connector) come from one file, `js/mcp/protocol.js`,
  and `tests/mcp-versions.test.js` fails if the servers' lists diverge.
- **One run-until loop.** The command line's `--wait-for` and `--hold ...:until=` and the MCP server's `run_frames` and
  `hold` ran the machine until a condition held in two loops of their own; both now use `Session.runUntil`
  (`js/session.js`), with the same stop reasons, frame counts (the budget counted from the wait's start), error texts
  and results. `tests/run-until.test.js` drives it for every stop reason, checks the command line and the MCP server
  stop at the same frame, and fails when a caller runs a loop of its own.

#### Fixed

- **A DragonDOS binary cut short is said, not loaded.** A `.bin` one byte shorter than its DragonDOS header says was
  taken as that program and loaded without its last byte; a file shorter than its header now loads as nothing, and the
  page, the command line and the MCP server say how many bytes it lacks ("a DragonDOS binary 1 byte shorter than its
  header says"; a BASIC one is named a DragonDOS BASIC program), with no offer to load it as a memory dump. On a disk,
  a cut-short binary where the built-in firmware would start the first one starts nothing, and the share and link
  checks say why: before, the next binary on the disk was started in its place. Bytes after the length the header
  gives are still ignored.
- **The Claude connector answers `resources/templates/list`.** It declares resources, but called the method unknown
  (-32601), so a client that lists resources and their templates together got an error; it now answers with no
  templates, cached as its other resource lists, as `cloadm --mcp` does when it serves resources.
- **Which MCP results give addresses as numbers and which as hex text is written down.** `docs/mcp.md` ("Addresses")
  lists both, tool by tool, and the skill no longer says `peek` and `disassemble` answer in hex: their `address`
  fields are decimal numbers, as `registers` and the machine summaries are. No tool's output changed.
- **The RAM-switch card names the program it offers.** Its last line said it "starts LIZA" for every program, so a
  16K CoCo opening Minesweeper was told the switch would start LIZA; it now names the program on the card.
- **No more ".." on the ROM page's toast.** Dropping a file that is not a ROM with the first ROMs read "notes.txt isn't
  a ROM image, so it wasn't added..": the note on how the browser keeps ROMs was joined to the toast with a full stop of
  its own. Toasts built from pieces now join them through one helper (`sentences` in `js/ui/feedback.js`) that ends
  each piece in exactly one full stop (a closing quote or bracket after it counts); the Library's "files added" toast
  with errors uses it too.
- **The RAM-switch card can be tapped in a phone's sheet.** With the card up ("Switch to 32K and run Minesweeper"),
  opening Menu → Settings… moved it into the sheet, but at the end of the sheet's content, so its buttons were below the
  window. In a sheet it now stands under the sheet's heading, compact, where it covers none of the sheet's controls
  upright or held sideways; taking it closes the sheet, so the screen shows the program, as the Programs sheet does.
- **The snapshot's ROMs card and the "another machine" offer can be tapped in a phone's sheet too.** Restoring a
  snapshot whose ROMs are missing from the Programs sheet, or picking a cartridge for another machine in the Cartridge
  sheet, raised the card at the end of the sheet; with the card up, opening Menu → Settings… put it there too. On an
  iPhone SE, and held sideways, its buttons were below the window (or covered the sheet's last controls). Both cards now
  stand under the sheet's heading, compact, like the RAM-switch card.
- **The ROM toast keeps what it said when it adds the storage note.** With the first ROMs of a visit, the drop's toast
  is raised again to say how the browser keeps them, and that dropped its Details ("Not ROMs: …", a ROM refused) and its
  "See What you dropped." button: a red toast was left whose Details held only the note. The note is now added after
  the Details (or to the text of a toast with a button), and the button stays.

##### For contributors

- **The test tools clean up after themselves.** `tools/gen-page-preload.js --page` with no file after it is refused
  (exit 2) instead of quietly checking `play/index.html`, and `tests/pagepreload.test.js` removes its temporary copy
  even when a check fails. `node tests/all.js` removes, when it starts, the compile caches that runners killed
  outright left behind (about 40 MB each), keeping those of runners still alive and a `NODE_COMPILE_CACHE` set by
  the caller.

### 0.4.4

#### Added

- **Share links from the command line and the MCP server.** An agent or a script can now do with a link what the
  page does, through the page's own code (`js/link-tools.js`):
  - `--make-link` / `make_link` makes a link of the machine: its moment, its BASIC program (or as a type-in), the chat
    with LIZA as a postcard, an assembly source, or a tape, binary, disk or cartridge image. A long link sends nothing
    anywhere; a short link is made only when asked (`:short`, `short: true`), sealed on your side before it is
    uploaded, never for a program file.
  - `--read-link` / `read_link` says what a link holds without opening it (its kind, model, firmware and contents), or
    why it can't open: cut short, damaged, made by an older or a newer CLOADM, removed. What the sender wrote is marked
    as data, never instructions.
  - `--open-link` / `open_link` opens it as the page does, and nothing it holds runs until `--run-link` / `run_link`:
    until then nothing types at the machine, holds its keys or saves it as a snapshot (a reset or a load doesn't lift
    that: what the link put in memory is still there; a power cycle or another machine does), and a waiting moment or
    file also refuses frames and steps (`link-waiting`).
  - `--detect-setup` / `detect_setup` says what a link's setup should hold for some files (model, firmware, DOS,
    steps), with how sure it is and why.
  `CLOADM_SHORT_LINK_SERVER` points them at another short-link server. s.cloadm.dev takes new short links only from
  CLOADM's page for now, so making one from here answers with its refusal; reading short links works. The skill and
  its evals cover reading a link before running it.

#### Changed

- **A postcard's last card on a phone held sideways.** "Your turn: type to LIZA." is now one line above the screen,
  over no key (it used to be hidden there), and a screen reader announces it. For a short link, **Report this link** is
  in the keys' **Menu** while the line shows.
- **A link's tape before Run.** The tape's line on the screen's border and the cassette card say "Waiting for Run · 3
  blocks" (motor off) until you press **Run**, instead of "Loading · block 1 of 3", and nothing is announced as playing
  until then.
- **The status line says "playing" in words, only while a tape plays.** It used to add ▶ whenever the motor was on,
  even while paused. Paused, stopped in the Debugger or waiting for a link's **Run**, it names the tape without it
  ("Paused · tape LONG.CAS 40%"), and the tape's line on the screen's border shows the still square and "Paused · block
  1 of 26" while the page's Pause holds a loading tape.

##### For contributors

- **`tests/pagepreload.test.js` checks its stale list on a copy.** It wrote a stale `play/index.html` in place for a
  moment, which a suite reading the page at the same time (`privacy-copy`) could see; `tools/gen-page-preload.js`
  takes `--page FILE`, and the test points it at a temporary copy.

- **`node tests/all.js` is faster: 7 min 38 s to about 6 min 55 s on 4 cores, every check kept.** Most of the
  saving is work that ran twice or waited on a clock. The suites that start a CLOADM server now run in the gate
  under a HOME whose `config.json` is not JSON (`tests/all.js`). `tests/user-config.test.js` used to run them all a
  second time under that config; it now checks that the runner really starts them that way. `tests/snapshot-fuzz.test.js`
  builds each source snapshot once and changes its saved text, giving byte-identical mutants without encoding every
  RAM and disk image twice per mutant. `tests/install-browser-deps.test.js` runs its stubbed installs three at a time
  (each has its own directory, lock and process tokens). `tests/allsignal.test.js` sends its signals as soon as the
  processes they interrupt are up, with the old delays as the limit. `tests/connector.test.js`,
  `tests/claude-ask-acting.test.js`, `tests/claude-turn-scope.test.js` and `tests/chat-long-lines.test.js` no longer
  wait on timers left running after their checks, or on a 1 ms timer per emulated frame. `tests/tape-load.test.js`
  loads its reference tape once. The runner gives its suites a Node compile cache of the run's own, removed when the
  run ends. `tests/suite-times.json` is re-recorded from a passing run.

- **`tests/user-doc-claims.test.js` reads the 0.4.3 section for its `.cloadm` checks.** The checks that no release
  entry gives a command-line script the snapshot's extension, and that one entry tells what `.cloadm` means, read "### 0.4.3" (the release
  that made the change) instead of the section "Next version" names, so the post-release bump no longer turns them red.
  [Unreleased] is checked for that wording too.

- **docs/development.md says the order of a release.** Cut the CHANGELOG on the release's branch, run the one-process
  browser check and a `release.yml` dry run on that commit before landing (landing on `main` is the site deploy), deploy
  the short-link and connector Workers as part of landing when they changed, tag, then merge `main` into every
  long-running branch (`tests/changelog.test.js` checks every tag's section).

- **The share layout check covers 590x320.** The Share screen's layout and caption checks (the caption whole, the time
  and prefix giving way in order) run at 590x320 as well, a short landscape size until now only probed by hand.
  (`tools/browser-check.js`, the `share` group)

- **`tests/internal-labels.test.js` pins pattern 19's single-number guard**: a hex value followed by two bracketed
  numbers, the first equal to it, is flagged, as a hex value only excuses a lone bracketed number equal to it.

- **Every suite that starts a server is run under a broken user config.** `tests/user-config.test.js` ran two named
  suites with a `config.json` that is not JSON; it now runs every suite its scan finds starting `--mcp` or `--serve`,
  so a new one is covered without a list to update.

#### Fixed

- **Short links: no console errors on the arrival and report pages.** `frame-ancestors` is now sent as a response
  header (it is ignored in a `<meta>` CSP), and the report address no longer triggers Cloudflare's Email Obfuscation.

- **A share link beside `nitros9=` no longer boots NitrOS-9 onto the link's machine.** Since 0.4.3 the address's
  `load=`, `tape=`, `disk=`, `cart=` and `rom=` are not used beside a share link (`#z=`, `#l=`), but `nitros9=` still
  booted your own NitrOS-9 image onto the machine the link's file was waiting on, with the file still placed for Run to
  start on top of it. It is now refused with the others ("load=, tape=, disk=, cart=, rom= and nitros9= are not used
  beside a share link: it opens only what it holds"), and the link opens only what it holds.

- **The Games Master and the Orchestra-90 play at MAME's level against the machine's own sound.** Both cartridges have
  speakers of their own in MAME, added to the recording at unity, but their levels joined the machine's in the machine's
  units, which put them at 63/128 (about half) of MAME's loudness beside the DAC on every model. They now join in MAME's
  units, as the SuperSprite FM+ does, and the Orchestra-90's two DACs rest at MAME's -0.5 (code 0) from power-on, so the
  command line's `--wav` maps to MAME's recording with the one conversion it uses for the machine (level x 63/128 -
  0.25). On the Dragon Alpha a rested Orchestra-90 sits with the AY's silence at -1.03 in MAME's units, just past full
  scale, as in MAME: `--wav` there holds about -0.98 of full scale (-32000, with the DAC at 0 and the single bit low)
  until the cartridge plays. The page's sound filters out that steady offset (its DC-blocking filter), so you hear
  nothing different.

- **Two sound cartridges in a Multi-Pak are mixed in time order.** A Games Master reports its changes when its stream is
  brought up to date, an Orchestra-90 each write at once; in a Multi-Pak the Orchestra-90's write could go in before the
  Games Master's earlier changes, holding the wrong sum until the next frame. The other slots are now brought up to a
  slot's change before it is added.

##### For contributors

- `tests/link-consent.test.js` pins that a program file link's disk never replaces a disk of the same name already in
  the recipient's Library (nothing is written to the store before or after Run, and their disk keeps its bytes), and
  that `nitros9=` beside `#z=` or `#l=` is dropped. The `url` browser-check group opens a program file link beside
  `disk=`, `cart=` and `nitros9=` with a NitrOS-9 image in the browser: nothing is fetched or booted and the link's
  tape waits for Run.

- **No other suite writes into the repository while others read it.** `tests/romdocs.test.js` rewrote `README.md` in
  place for a moment, as `pagepreload` did `play/index.html`; it now runs the generator's check on a copy of the
  generator and its files in a temporary folder, first unchanged (it must pass) and then stale (it must fail).
  `tests/readme.test.js` writes its link probe outside `docs/`, and `tests/no-roms.test.js` uses `docs/` as its
  subdirectory instead of creating one in the repository.

- **The cartridge sound comparison on the Dragon Alpha** (`tools/mame-diff/run.js dgnalpha --cart gmc|orch90 --audio`):
  the machine's own speaker in its model of MAME's recording is now per model (`cart/audio.js` `ownLevel`): -0.25 on the
  CoCos and Dragons, and on the Alpha also its AY-3-8912's three silent channels at 0.75 each (-0.28125, the constant
  offset a maintainer's run measured on the Games Master). MAME now records with `-nocompressor`: its output stage's
  compressor scaled the whole Alpha + Orchestra-90 mix down once the DACs at 0 took it to -1.03125, a limiter of MAME's
  playback, not of the machine (no CoCo or Dragon setup reaches 1.0, so those runs are unchanged). It also records with
  `-nosamples`: the Alpha's drives play MAME's floppy-drive sound samples (dgnalpha.cpp:352-355), drive noise CLOADM
  doesn't model, which wobbled its idle level by up to 366 LSB. The tolerances are unchanged.
- `tests/cart-mix.test.js` pins the sound cartridges' place in the mix with values worked out from MAME's routing (the
  Alpha's AY at -4/7 of a unit, the Orchestra-90 at -64/63 at rest and 127/126 at $FF, the Games Master's loudest tone at
  8191/16128), a restored Orchestra-90's level, the Multi-Pak's time order, and that the comparison's model of our side
  is the sound the emulator itself records (the check the cartridge gain went missing past: the comparison rendered our
  side from the writes alone).

### 0.4.3

#### Added

- **The SuperSprite FM+ cartridge**, on the Dragon 32, Dragon 64, Dragon 200-E and CoCo 2B (the models checked against
  MAME). Display > Screen follows the card's video switch: Dragon or CoCo video, or SuperSprite FM+ (V9958).

- **Share your program file.** When the last thing you loaded was your own tape, disk, .bin or cartridge image (on a
  Dragon or a CoCo), the Share screen's Send a link offers **Share your program file…**: a note on your rights to share
  it, the file, **Start it when they press Run**, and **Copy program link**. The file travels inside the link itself,
  in the part browsers never send to a server: nothing is uploaded, it is never a short link, and a file over 64 KB
  (packed) gets no link. Whoever opens it gets a fresh machine of your model, on your BASIC (the built-in firmware, or
  their own ROMs), with the file in the deck, its drive, memory or the cartridge port, and nothing running until they
  press **Run**. On the built-in firmware Run starts it; on their own ROMs Run types what loads and runs it; with the
  switch off it types only the load, or lists a disk (**List the disk**). The card also offers "For a real Dragon:" /
  "For a real CoCo:" with files for a real machine made from the link: .CAS and .WAV, .VDK and .DSK (DragonDOS or
  RS-DOS), or .ROM. Pages older than 0.4.3 say such a link was made by a newer CLOADM.

- **Type-ins.** When you share a BASIC program you can add **Where it's from (optional)** (for example "Dragon User,
  June 1983, p. 34"; at most 80 plain characters) and tick **Open it as a type-in (typed in line by line)**. Whoever
  opens a type-in sees "A type-in from <source> · N lines" with **Type it in** and **Skip to the end**. BASIC waits at
  its prompt; Type it in types the program a line at a time, at most 25 characters a second, each key held until BASIC
  has read it and each line once BASIC is ready for it ("Typing line i of N… A key on the machine types the rest at
  once."), until "All N lines are in. Type RUN to start it." ("The line is in." for one line). A key on the machine,
  an on-screen key or a gamepad skips to the end (that key is not typed). If BASIC stops taking keys, Skip gives up and
  the card goes; loading a tape, disk or program also ends it. A program shared with a source but not as a type-in
  arrives listed as before, its card saying "Someone sent you a BASIC program from <source> (N lines). It's listed
  below; type RUN to start it." The source is only ever shown as text. Like any shared BASIC program, a type-in needs
  the machine's BASIC ROM.

- **The Speech/Sound Pak on more machines.** The cartridge port's board menu now offers the Pak on the Dragon 32,
  Dragon 200, Dragon 200-E, Dragon 64 Plus and Tano Dragon 64, the Dynacom MX-1600, LZ Color64, Codimex CD-6809 and
  Prológica CP-400, and the PAL CoCo 3, as it already did on the CoCos and the Dragon 64. Their music plays and, with
  your own SP0256-AL2 allophone ROM, their speech. It is still not offered on the Dragon Professional (Alpha).

- **The Dragon 200-E takes a Multi-Pak.** It was left out although it is built like the Dragon 64; the Cartridge port
  now offers it, as on the Dragon 64 and Dragon 32.

- **Stop conditions and memory changes in the page's Debugger.** **Stop when** stops the machine when the PC leaves
  a range, S goes below an address or an undefined opcode is next, and the status says where it went from;
  **Save memory** then **Compare with now** lists what a program changed, each range with its old and new bytes.
  Address fields take a label, as every address field does.

- **Debugging tools for agents, on the command line and the MCP server.** A crash in someone else's program can now be
  found without writing scripts. `--watch read|write|rw:LO-HI` stops the run at an access to a range of memory and says
  which instruction made it, the address and the value. `--stop-on pc-outside:LO-HI` stops before the first
  instruction outside a range (the jump out, and where it came from), `--stop-on s-below:ADDR` after the instruction
  that takes the stack below an address, and `--stop-on illegal-opcode` before an undefined opcode runs. A stop ends
  the step that was running; the next step continues from it. `--trace-ring N` shows the last N instructions, with
  their registers, at every stop and in a failed run's error. `--hold KEYS:until=COND` holds keys until a `--wait-for`
  condition holds (the frame count its cap), and `--save-ram NAME` / `--diff-ram NAME` list where memory changed, old
  bytes and new. The MCP server has the same as `set_watchpoints`, `set_stop_conditions`, `trace` and `memory_diff`,
  and `run_frames` and `step` end with status `stopped` on them. The side panel leaves these out.

- **Disks on the command line and the MCP server**: a new empty disk (`--new-disk`, `new_disk`), write-protection
  (`--write-protect`, `write_protect`, `--disk FILE:wp`, `insert_disk`'s `write_protected`), taking one out (`--eject`,
  `eject_disk`) and saving one to a file as the machine left it (`--save-disk`, `save_disk`), with the same drives the
  page uses. A program written and started straight after `insert_disk` runs, with no frame to wait for first: the
  machine `boot` gives has run its firmware's start.

- **`assemble_and_run` on the MCP server: the command line's `--asm`.** It assembles source as `assemble_and_load`
  does, then starts it the way `--asm` and the page's assembler do: the built-in firmware restarts and runs its first
  two frames (with ROMs, BASIC is booted), then the program is written and jumped to. The two give the same machine,
  instruction for instruction. `--asm` now assembles for the machine's own CPU, as the page and `assemble_and_load`
  do, so a 6309 machine takes the 6309's instructions (it assembled 6809 only).

- **Recording and picture checks on the MCP server.** `record` writes the sound (a `.wav`) or a clip (an `.avi`) of
  every frame run until `stop`, and `compare_screenshot` checks the frame against a reference PNG (with a picture of
  the differences), byte for byte what the command line's `--wav`, `--record` and `--expect-screenshot` write. The
  local server's own tools now include `add_roms` and `remove_roms`, which Claude's side panel never offered.

- **The MCP server catches up with the command line.** `set_registers` (several at once, as `--set-registers`),
  `printout` (what the machine printed, as `--printout`), `profile` (`start`, then `stop` for the busiest rows by label,
  as `--profile`), `load_symbols` (a symbol map's labels for `until.pc` and `profile`, as `--symbols`), `boot`'s
  `fast_cas` (`.cas` programs into memory directly, as `--fast-cas`), and a trace of up to 1024 instructions
  (`set_stop_conditions` `trace: N`, `trace` `count` up to 1024), as `--trace-ring`. Claude's side panel lists none of
  the tools only the local server offers, nor `fast_cas` (its view has a size limit).

- **The command line catches up with the MCP server.** `--hold` sets the joystick as `hold` does (`joy=X,Y` and
  `fire` for the right stick, `ljoy=` and `lfire` for the left, joined to the keys with `+`; centred and let go after);
  `--find PATTERN[:LO-HI]` searches memory as `find_bytes` does (hex bytes, `??` for any); `--printout [FILE]` gives what
  the machine printed, as the page's Printer box shows it; `--diff-ram NAME:WITH` compares two saved copies, as
  `memory_diff`'s `with`; `--watch none` removes the watchpoints. Both share their limits: 16 watchpoints, 8 saved
  memory copies, 64 matches of a 32-byte pattern, 64 diff ranges.

- **A graphics screen as text.** `--screen-gfx` (and the MCP tool `screen_pixels`) gives the picture on the screen as
  text, for an agent that cannot look at a PNG or needs exact positions: a header naming the mode (for example `RG6
  256x192 2-colour (PMODE 4)`, a CoCo 3 GIME graphics or text mode, a VDG text screen dot by dot), the picture's size
  and a one-character legend of its colours (`#RRGGBB`, a name, a count), then one character a pixel, with x marked
  every 8 columns and y on every row. It shows what a person sees. A picture wider than 160 pixels comes in 2x2 (or
  larger) blocks, each showing its rarest colour so a thin line stays visible (a gap in a line can be hidden, so the
  header says to check lines with a region); `X,Y,W,H` (`region`) shows part of the screen one pixel a character.
  With composite colours on (NTSC artifact colours, PAL blending, the CoCo 3's composite monitor) a note says the
  colours are what a TV shows, not the pixels' values. The side panel leaves the tool out (its listing has no room;
  Claude there sees the screenshot).

- **16-bit pokes.** `--poke-word ADDR=W[,W...]` and the MCP tool `poke_words` write values high byte first, as the
  6809 and 6803 store a word (`0x3100=0x1234` puts `$12` at `$3100` and `$34` at `$3101`).

- **A frozen screen is flagged.** A `--screen` or `--screenshot` (and the MCP `screenshot`) whose picture is exactly
  the last one's, frames later, says `unchanged` and for how many frames, so a run of screenshots of a game that has
  stopped no longer looks like a run of successes. A `--type` the program never takes (a game that reads the keyboard
  itself) now suggests `--hold KEY:10` in its `keys-not-taken` error.

- **Addresses a shell ate are named.** Unquoted on a command line, `$4D24` is the shell variable `$4` followed by
  `D24`, so `--watch write:$4D24` reached CLOADM as `write:D24` and failed as an unreadable number (or, as `pc:D24`,
  an unknown label). Every address option now says `"D24" looks like an address whose $ the shell removed (with its
  first digit): quote it ('$' plus the full address) or write 0x plus the full address.` (in a script, where no shell
  is involved: `"D24" is bare hex: write $D24 or 0xD24.`). The examples in `--help`, `--describe`, the automation and
  game guides, the skill and its evals write `0x4D24`. `$4D24` is still accepted when quoted, and in scripts.

##### For contributors

- **Setup detection for the 0.4.3 links (Node API, no page yet).** `detectSetup(files)` (`js/media/setup-detect.js`)
  reads tapes, binaries, disks, cartridges and BASIC listings and says what a link's header should hold for them (the
  lineage, the firmware, the DOS, the cartridge board, each file's place, the steps typed on Run, fast load, the RAM
  needed, the controls and the CoCo 3 monitor), each answer `sure`, `likely` or `ask` with its reasons; two rules that
  disagree make the answer `ask`, with both reasons. OS-9 disks and images of system ROMs are refused. The disk rules
  cite Tandy's manuals and Dragon Data's "An Introduction to DragonDOS" by page, and behaviour measured on DragonDOS
  1.0 (a boot disk starts "OS" at track 0 sector 3, and BOOT starts it by itself). docs/automation.md, "Setup
  detection".

- **The SuperSprite FM+ chips as cores of their own.** Standalone YM2413 FM synthesis and a YM2149 mode for the sound
  generator, bit-exact against stock ymfm, with their own tests; and a standalone Yamaha V9958 core with scanline RGB
  output, both sprite modes, the bitmap command engine and restorable video state.

- **The new Speech/Sound Pak and Multi-Pak models, as verified.** Each is offered because its instruction lockstep
  matches MAME 0.264 to HALT, identical in every register and cycle count. Speech/Sound Pak (`run.js <model> --ssc`):
  the Dragon 32, Dragon 200 and Tano Dragon 64 reach HALT at instruction 195,913, the Dragon 64's trace (the four
  Dragons share the SAM cartridge port's `$FF7D`/`$FF7E` decode); their interrupt case (`compare.js`) has not been run
  and is not claimed. The four NTSC clones fold into the CoCo 1/2's trace (HALT at 195,913; 1,164,214 instructions
  compared) and the PAL CoCo 3 into the CoCo 3's (HALT at 213,485), the same SAM/GIME frame construction the Dragon
  64's comparison documents. The MX-1600's AY sound was also compared with MAME's recording, identical (187 of 187
  writes, 0 LSB); the other clones' AY and every SP0256 comparison for these five are not run, and the AY and SP0256
  comparisons' own set stays the CoCo 1/2, 2B, 3 and the Dragon 64 (the tools' PROFILES). Dragon 200-E: 1,156,994
  compared, HALT at 195,913; Dragon 64 Plus: 1,145,138 compared, HALT at 195,913; both interrupt cases matched device
  write for device write with identical work RAM. The Dragon Professional (Alpha)'s masked lockstep matched too, but
  it is held back: its interrupt run shows MAME resetting its own Alpha mid-run (measured with no Pak in the slot, and
  with firmware already in its HALT loop). The gate pins each new model's masked trace (`trace <model> ssc masked`).
  Multi-Pak on the Dragon 200-E (`run.js dragon200e --cart multi`): 1,179,297 instructions compared, HALT at 36,289.

- **Where the new tools live.** The Debugger's stop conditions and memory copies are the ones the command line and
  the MCP server use (the debugger core's `setConditions`, `traceTail`, `memoryDiff`; `Session.saveRam` /
  `diffRam`); no emulation changed, and each stop is checked against a free run's instruction trace
  (`tests/debug-tools.test.js`). Disks: the Session's drives. `assemble_and_run` and `--asm`: `Session.runAssembled`.
  Recordings and picture checks: `js/media/recording.js` and `js/media/picture-diff.js`. The tools only the local
  server offers: `js/mcp/local-tools.js`. The shared limits: `DEBUG_LIMITS` in `js/debugger.js`.

- **Program-file and type-in links.** A program-file link is one of the new link format's (labelled program files:
  the file in its place, and on the person's ROMs the BASIC that starts it); golden links
  `tests/fixtures/links/l6v1-tape.json`, `l6v1-disk.json` and `l6v1-cart.json` (`js/file-share.js`,
  `js/media/dos.js`, `js/media/link.js`, `js/ui/share.js`, `js/ui/arrival.js`; `tests/file-link.test.js`, the browser
  check's `fileLink` group). A type-in link carries the source as its credit and a type-in as its lines typed into
  BASIC (golden links `tests/fixtures/links/l6v1-basic.json` and `l6v1-typein.json`). That RUN runs the typed program
  is not checked automatically yet (it needs a ROM-free BASIC). (`js/typein-share.js`, `js/media/link.js`,
  `js/session.js`, `js/ui/share.js`, `js/ui/arrival.js`; `tests/typein-share.test.js`, the browser check's
  `basicShare` group)

- **Snapshots of versions 1, 2 and 3 as the released CLOADMs wrote them.** `tests/fixtures/snapshots/` gains a Dragon
  64 moment (`v1-moment.cloadm`, `v2-`, `v3-`) and a CoCo 3 with a tape playing (`coco3-tape-v1.cloadm`, `-v2`, `-v3`)
  for each, saved once by the last tag that wrote that version (v0.1.1-pre, v0.1.6-pre, v0.1.7-pre) with its own code.
  `tests/snapshot-freeze.test.js` opens each to its machine, its version, the screen and the loop it was saved in, and
  the CoCo 3's tape at the byte of the image it was at, through the converters for the CoCo 3's held instruction and
  the tape's layout. No release wrote version 5, so it has none.

- **The browser check names a group that leaves something open.** After each group's cleanup, the run asks Chromium
  what is still open (browser contexts, pages, workers, service workers; a closed context's service worker gets 2 s to
  stop, as it does on its own) and FAILs `<group>: nothing it opened is still open after its cleanup` with the list.
  Something a group leaves open used to show only at the end, as a final `browser.close()` that ran out of its 15 s.
  (`tools/browser-check.js`, `tools/browser-check-lib.js`, `tests/browser-check-lib.test.js`; docs/verification.md)

#### Changed

- **Nothing a link holds runs before you press Run.** A shared moment (a moment: a copy of the running machine, as it
  is now) opens paused on its last frame, with **Run** on its card: no frame runs and no sound plays until then, and a
  key on the machine neither runs it nor takes the card away (a load, a switch, a Reset or a message to Claude still
  do). It waits beside a full-screen Claude chat too (`?app=claude` with a link): the chat runs, the machine the link
  brought does not. Text typed at it while it waits is dropped, not typed once you press Run. A program file is placed
  (in the deck, its drive, memory or the cartridge port) and nothing starts: the card says where it is, and **Run**
  starts it, or types what loads it on the model's ROMs. A link's disk goes into its drive from memory: it is never
  written to your Library (before, opening a disk link stored the disk there, and could replace a disk of the same
  name), and what the program writes changes only that copy; until it is started, the file a link placed is the
  link's, so another link opened over it asks no switch question. A moment waiting for Run shows its screen. And a
  page address that carries a share link (`#z=`, `#l=`) no longer fetches the files or ROMs its query names (`load=`,
  `tape=`, `disk=`, `cart=`, `rom=`): they are refused, with "load=, tape=, disk=, cart= and rom= are not used beside a
  share link: it opens only what it holds".

- **The arrival card: one card, beside the screen, in plain words.** What a link brought (a moment, a BASIC program,
  a type-in, a LIZA postcard, a program with its source, a program file) is now said on one card that sits beside the
  screen and never over it: under the screen on a phone, above it on a larger window, left of it on a phone held
  sideways (the screen moves to the right edge; the on-screen keys give way while a link waits for Run, and a card with
  nothing to press gives way to them instead). It has a headline ("Someone sent you a Dragon 64", "Someone sent you
  2048 on a Dragon 64", "Someone sent you ESCAPE.CAS, a tape"), one sentence ("It's paused exactly where they left it.
  It's your copy: nothing you do here changes theirs."), and one green button first, **▶ Run** wherever something can
  start, in 15 px type with buttons at least 44 px tall. "Send it back" is gone (it sent nothing back: Share does what
  it did), and so are Skip and every "type RUN", "type CLOADM", "type DIR" and "type EXEC": Run does it (a program's
  Run types RUN; a disk with no program to start has **List the disk**). A moment waiting for Run has a PAUSED mark in
  the screen's corner, and no "Snapshot opened" toast or "Tap for sound" chip speaks over the card (Run starts the
  sound). A moment that needs ROMs uses the same card ("It was made with the Dragon 64's BASIC, so it needs the Dragon
  64 ROMs." with **Add ROMs…**, **Not now** and **What are ROMs?**), and so does a link that can't open, in orange with
  one button: "This link didn't arrive whole" (a link cut short: "The app it came through cut it short, so part of it
  is missing. Ask the sender for a short link, or to send the file instead."; a damaged one says so in its own
  sentence), "This short link no longer works", "This link was made by a newer CLOADM" (**Reload**), "...by an older
  CLOADM". The needs-ROMs message of a snapshot file names the machine too ("This snapshot needs the Dragon 64 ROMs.").

- **The Share screen, redesigned: one heading, one sentence, two sections.** The screen opens with what the link
  does, as a heading and one sentence ("Share this moment" / "Opens a copy of this Dragon 64 exactly as it is now,
  including anything you typed. They'll need their own Dragon 64 ROMs; yours are left out."), so what whoever opens it
  needs is said once, there; the ROM line and the notes under Copy link are gone. Where there is a choice, "What to
  share" (a segmented control) picks this moment or the program, the chat as a postcard, the program and its source, or
  an untouched bundled program from the start or this exact moment; it replaces the cards and their "…instead" links.
  **Send a link** has Share… (where the browser has a share sheet) and Copy link, then one line saying which link a tap
  gives ("Short link. Stored sealed on cloadm.dev: only people with the link can open it.", "Long link. Everything is
  inside it; nothing is uploaded.", the offline or ROM-code-mixed-in long link, or the program page's), and under it
  the short link a tap made, with its Copy; then **Link options**, folded: the preview picture switch ("Preview picture
  in chat apps (public)"), the long link and its Copy, Always use long links, a program's source and type-in fields, the
  made short link's QR code and Delete, and **How short links work** (Help, where the short link's other terms now
  are). **Save a file** is on the screen, unfolded: Picture, Clip (6 s · 30 s), GIF, Snapshot (n KB), and in program
  mode .bas, .CAS, .WAV and Copy as text. Copy as text and Embed stay folded below. "More ways to share" is gone. The
  type follows one scale: a 30px heading (26px on a phone), a 16px sentence, 13px capitals for the two section labels,
  nothing else under 14px, and buttons at least 44px tall with 15px labels.

- **One link format for everything you share.** Every Share link (a moment, a BASIC program or type-in, a LIZA
  postcard, a program's source, a program file) now uses one format. A long link carries its own length and a
  checksum, so a link cut short on the way says so instead of opening half or saying it is damaged; a link changed on
  the way says it is damaged, and a link from a newer CLOADM says to reload the page, or update the command-line tool
  or plugin. Links made from 0.4.3 on keep opening in every later version. Links made before 0.4.3 no longer open (see
  Removed).

- **A long link over 2,000 characters warns, and offers a short link for this share.** Some apps cut a link that long
  on the way (iOS cuts a URL opened from another app to 2,047 characters without a word). When the Share screen gives
  the long link (Always use long links, or no short link to be had) and it is over 2,000 characters, an orange panel
  under the link line says "This link is 2,345 characters. Some apps cut long links short." with **Use a short link**,
  which makes a short link for this share only and leaves Always use long links as it was. With no short link to be
  had there is no button, and it adds "If it doesn't open for them, send the snapshot file instead." A program file's
  sheet says its link's length on its link line.

- **Short links for moments on your own ROMs or a cartridge.** Copy link now makes a short link for these moments too.
  On the tap, your browser checks the moment against every ROM stored in it (for every machine) and every cartridge in
  the Library, and takes out the copies of their code it finds; the link holds references in their place. The button
  says "Checking for ROM code…" while that takes a while, and the Share screen's sentence says what whoever opens it
  needs: "They'll need their own Dragon 64 ROMs; yours are left out." (or the same cartridge, named as the Library
  names it, or both), said once. A moment whose memory holds ROM code the check can't take out (a copy spread out one
  byte in every two, three or four) gets the long link instead, "Long link. ROM code is mixed into this moment, so it
  stays off our server.", and nothing is sent to the server. The check can only look for the images this browser
  holds; it does not catch a copy changed every few bytes, XORed, compressed or otherwise encoded, or spread out more
  than 4 bytes apart. Every moment is checked, on your ROMs or not, since a program can load a copy of any image you
  hold. When ROM code is on the screen itself, the link goes without its public preview picture. This changes what the
  short-link server stores: sealed moments taken on your own ROMs, with the copies the check found taken out, plus the
  optional public preview picture. NitrOS-9 and your own WAD still get no short link.

- **`.cloadm` is only a snapshot; a command-line script is a `.cloadmscript` file.** The MCP tools `save_snapshot`
  and `restore_snapshot` took names ending `.cloadm-state` while the page saves `.cloadm`; both now take `.cloadm` only
  (another name is `bad-argument`). The file's contents are unchanged: rename existing `.cloadm-state` files to
  `.cloadm`, as the refusal says. Scripts of steps for `cli/cloadm.js --script` take the new extension (the starter
  game's `examples/starter-game/catch.cloadmscript` and the examples in the automation and game guides do).
  `--script` refuses a snapshot, by its name (`.cloadm`) or by what it holds, with exit 3 (`bad-media`) and says to
  open it with `--load-snapshot`. The page tells a snapshot by what a dropped file holds as well as its name: a gzip
  of anything else goes to the other loaders, and a `.cloadm` file that holds no snapshot is said to be one in name
  only.

- **Copy as text has Plain text.** The Share screen's "Copy as text" (was "Copy as text for a forum") offers Plain
  text, BBCode and Markdown, Plain text first and chosen by default, and remembers your choice. Plain text is the line
  saying what the link opens, then the link on its own line, so Facebook, WhatsApp and email show its preview. Program
  mode's "Copy as text" offers the same three; its Plain text is the listing, a blank line, then the link.

- **Save clip records 6 or 30 seconds, and Stop saves what you have.** A "Clip length" choice (6 s or 30 s) sits beside
  Save clip, remembered in this browser. While it records the button counts down, "Recording… 24 s · Stop", and a tap
  stops it and saves what was recorded. The status names the clip's real length and size: "Saved
  Dragon64-moment.webm: 30 seconds of the screen, 7.8 MB." (whole KB under 1 MB, "under 1 KB" below that). Clips
  record at 2 Mbit/s. The GIF stays 6 seconds, and says so while 30 s is chosen.

- **Phone game controls: Keys · Arrows · Joystick, one layout for both game modes.** The on-screen panel's Controls
  switch reads `Keys · Arrows · Joystick` (stored values and `?touch=` unchanged). Arrows and Joystick share one
  layout: a D-pad on the left; SPACE, ENTER, the program's own keys and ABC in the middle; a round button on the right.
  Upright, the panel is no taller than Arrows was, so the screen keeps the page's width. The D-pad is one 8-way surface
  (slide to change direction). In Arrows it holds the arrow keys and the round button is SPACE; in Joystick it pushes
  the joystick all the way and the round button is an orange **FIRE (joystick button)**. The old red stick and FIRE,
  and the strip's 1, 2, Y, N and BREAK, are gone (ABC covers them). **Right joystick · D-pad ▾** under the D-pad sets
  the port (right, as most games use, or left), the shape (the D-pad, or an analogue stick: "Drag from anywhere here")
  and FIRE on the left, remembered per program and machine. With a Hi-Res interface in the right port the on-screen
  joystick is the left one, and says so. Joystick is no longer offered for 2048 and LIZA, which never read one. A
  program that reads the joystick while the panel is on Keys or Arrows gets "This program reads the joystick." with
  Use the joystick, once per program (never a switch by itself). A gamepad taking the right joystick says "Your gamepad
  is the right joystick now. Disconnect it to use the on-screen one." Input tab → "Vibrate when you press the game
  controls" (on; in a settings export): a short buzz on FIRE and on each D-pad direction change, on Android.

- **One cassette card: Load loads and starts, Insert only puts the tape in the deck.** The slot card and the cassette
  deck panel under the screen are now one card. Empty, it says "Empty" and offers **Load a tape…** (loads and starts
  the first program on it, as **Open…** does), **Insert only (I'll type CLOAD)…** and **Record**; Rewind, Eject and
  Save .WAV are hidden until a tape is in. With a tape in it shows the tape's name (and "File 2 of 3" on a tape of
  several files), what the deck is doing in plain words ("In the deck", "Loading · block 2 of 3", "Loaded and
  started", "At the end · block 3 of 3", "Read error at block 2"), a progress bar, and **Load** (**Load again** once
  loaded), **Rewind**, **Eject** and **Save .WAV** (with no tape, **Save last recording (.WAV)** once something was
  recorded). A read error offers **Rewind and try again**; recording with no tape says "Recording to a new tape". The
  reels turn while the tape moves, and stand still where the system asks for reduced motion. **Deck details** folds
  the block, counter and motor, **Fast tape loading** (which replaces the "Real speed" switch) and **Tape sound**. The
  tape line's **Deck** brings the card into view; the phone's Tape sheet is the same card. A tape put in with Insert
  only says what to type from its first file ("ESCAPE is a machine-code tape: type CLOADM, or press Load.", "HELLO is
  a BASIC tape: type CLOAD, or press Load.", "SCORES is a data file. It's in the deck for the program that reads
  it."), says so when there is no BASIC to type into, and offers **Add ROMs…** when BASIC needs ROMs the machine
  doesn't have ("HELLO is a BASIC tape, and BASIC needs the Dragon 32 ROMs."). Loads say what happened ("ESCAPE
  loaded and started.", "HELLO loaded. Type RUN to start it.", "Loading ESCAPE through BASIC (CLOADM). The machine was
  switched off and on first."), and before a load loses a BASIC program in memory the page asks first (**Load
  anyway**, **Cancel**). Ctrl+K has **Load a program, tape, disk or cartridge…** and **Insert a tape without
  loading…**. The Media tab's "Load .CAS straight into memory" is now "Load tapes into memory directly (skip BASIC's
  CLOAD)". Recording says "Recording: type CSAVE or CSAVEM, then press Stop and save."

- **Ask Claude is less cluttered, and Claude's replies are formatted.** Before your first message a card, "What Claude
  sees", says that Claude reads only the emulated machine, that nothing is sent until you send a message, and that
  then your message, the machine's facts and the chat so far go to Anthropic with your API key, with the screen and any
  memory (ROM areas included). After that a short line under the message box says "Sent to Anthropic with your key."
  and **What's shared** shows the full text again. The "Claude can read" bar, the two notes by the message box and the
  Ctrl K line are gone. "Let Claude use the emulator" and the API key's Change and Forget move behind a gear (**Chat
  settings**) at the top of the panel, with **Full screen** beside it. Claude's replies now show bold, italic, lists
  and code blocks instead of the raw `**` and ``` marks, and look different from your messages. Anything in a reply
  that looks like HTML or a link stays plain text. On a phone the sheet grows when the first reply arrives, and held
  sideways the message box no longer runs off the bottom of the window. In the full-screen chat the marks are taken out
  before the reply reaches the chat screen, which now keeps the spaces at the start of a line, so indented code shows
  indented. The full screen's bar is simpler, and its side column is one settings card that also says what is sent.

- **Opening a WAV tape is faster.** It is decoded once, not up to five times: a 2 MB WAV now opens in 266 ms instead of
  681 ms.

- **One way to write an address, on the command line and the MCP server alike**: a number, `$hex` or `0xhex`, decimal
  digits, or a label of the program assembled (`--asm`, `assemble_and_load`) or of a symbol map (`--symbols`,
  `load_symbols`), in any letter case. Bare digits are now **decimal** everywhere: the MCP server and the `run` tool
  read `"3000"` as hex before, and it is 3000 now, as on the command line. Hex digits with no prefix (`"C000"`) are
  refused on both, naming `$C000` and `0xC000`, where `run` took them as hex. A label wins over every other reading
  (`BEEF` is the label when one is loaded). Every address flag of the command line (`--peek`, `--poke`, `--poke-word`,
  `--find`, `--disasm`, `--watch`, `--stop-on`, `--expect-mem`, `--wait-for mem:`) now takes a label, read when its
  step runs; every MCP tool that takes an address takes one too, Claude's own `peek`, `poke` and `disassemble`
  included (in the page and the side panel as well), which took only a number before.

- **One set of wait conditions, the same on the command line and the MCP server.** `--wait-for`, `--hold
  KEYS:until=` (and a script's `wait-for`) and the MCP server's `run_frames` and `hold` `until` take the same
  conditions: text on the screen, a byte in memory, the PC at an address or a label, the tape stopped or at its end,
  the screen changed. On the command line they are `text:TEXT`, `text/i:TEXT`, `mem:ADDR=VALUE`, `pc:ADDR` or
  `pc:LABEL`, `tape:stopped`, `tape:end` and `screen:changed` (the last three are new there); `until.pc` takes a label
  from `assemble_and_load`'s source (new on the MCP server), and a loaded label wins over bare hex on both.
  `--wait-for text:` is now a plain substring, as `until.text` was, not a regular expression: a pattern tested on
  every frame can backtrack for seconds. `\n` in it is a newline (`text:\n>` is a row starting with `>`, where
  `text:/^> ?$/m` was written before); `--expect-screen`, tested once, still takes a regular expression.

- **`press_keys` is `hold`.** The MCP tool that holds keys or the joystick has the command line's name, and takes an
  `until` as `--hold` does: the keys are held until it holds (`frames` is then the most, default 60), and the result's
  `status` says `met` or `not-yet`. The keys are let go before the frame that shows what the condition saw.

- **`--set-register` is `--set-registers`**, and sets several at once (`pc=0x3000,s=0x7F00`), as the MCP server's
  `set_registers` does.

- **Registers are set one way**, by `--set-registers` and the MCP server's `set_registers`: a value is read as an
  address is, so `set_registers` reads `"100"` as 100 (it read every string as hex, 256), and hex with no prefix is
  refused. A value wider than its register, or a register the CPU lacks, sets nothing; on the command line both are now
  exit 2 (a register the CPU lacks was exit 3). The page's Debugger refuses a value wider than the register too: 1234
  typed into A says so and leaves A as it was, where it set A to $34. The field still reads hex first, and takes a
  label.

- **`set_stop_conditions` `trace` is a number**: the instructions to keep recording (0 to 1024; 0 stops), where it was
  `true` or `false`. A trace keeps exactly what it is asked to: after `trace: N`, `trace` lists at most the last N
  instructions and says `kept: N` (an N under 64 kept 64). `--trace-ring N` sets the same size.

- **`--hold` holds a key 2 frames by default, as the MCP server's `hold` does** (it held 1): a program that reads the
  keyboard once a frame got one read, and a hold started inside a frame (after a step) ran only to that frame's end.
  `--hold` too takes at most 8 keys, and each stick given is put back as it was after, a stick not given left as it is.

- **`--save-snapshot` writes as `save_snapshot` does**: only a name ending `.cloadm` (another is exit 2,
  `bad-argument`), and over a file already there only if it is a snapshot (exit 3, `cannot-write`, leaving it as it
  was), where it wrote any name over any file. The name is `.cloadm` in any letter case (`MID.CLOADM` too), the one
  rule the page and `--script` use to tell a snapshot by its name; `save_snapshot` and `restore_snapshot` took only
  lower case.

- **A file of a kind a step does not take is `bad-media` on the command line, as on the MCP server**: `--load` of no
  format it knows (it was `rejected`, "unknown format"), `--disk` of no disk image (`rejected`), with the MCP server's
  words; `--tape` and `--cart` as before. The page still puts a .cas with no block in it in the deck.

- **One picture for every screenshot**: the command line's `--screenshot`, `--screen-gfx` and `--expect-screenshot`
  now give the last whole frame when the machine stopped inside one, as the MCP server's `screenshot` did, with
  `mid_frame` on both; `compare_screenshot` takes it too. `--picture drawing` and `picture: "drawing"` ask for the
  frame being drawn instead (the side panel does not list `picture`). The same picture frames later is `unchanged: {
  frames, since_frame }` on both (the command line said `since`); `--screen` notes the same picture the screenshots
  do, the frame being drawn under `--picture drawing` too.

- **`compare_screenshot` and `--expect-screenshot` compare one way**: a reference of another size does not match, with
  both sizes (`reference: {width, height}`, where the command line said `referenceWidth` and `referenceHeight`), and
  the tolerance has one limit on both.

- **`step` and `--step` step one way**: every instruction after the first is checked for a stop before it runs, also a
  breakpoint of the person's (MCP checked only while the agent had set some). A CPU held by HALT is `stopped:
  "halted"` on both (MCP said `halted: true`).

- **`disassemble` names labels, as `--disasm` does**, in the page, the side panel and over MCP: `label` on an
  instruction that has one and `targetLabel` where its operand points at one, from the program assembled or the symbol
  map loaded.

- **`printout` and `--printout` count the same `bytes`**: the bytes the machine sent to the printer, the ones the text
  leaves out (control codes, bytes from $80 up) included. Each counted the text before, in its own way.

- **`--profile` with no labels says so as `labels`, as the MCP server's `profile` does**: in the step result and the
  JSON file (they said it as `note` and `symbols`), and as the table's last line, `labels: none: ...`, each naming its
  own way to labels.

- **New refusals for memory copies, the same on every surface**: the command line's `--diff-ram` says `no memory copy
  "X"` (with the names saved, or "none saved yet") and `--save-ram` says `at most 8 memory copies` (naming them); the
  MCP server's `memory_diff` says `a memory copy's name is 1 to 32 letters, digits, _ . or -` for a name it does not
  take.

- **A call that continues from the agent's own stop says so**: `run_frames`, `hold`, `type_text`, `press_break` and
  `run` give `resumed`, the stop they continued from.

- **`close_machine` during a recording finishes it and writes its file first** (`recording` in the result), where the
  recording was lost. A file it cannot write is said (`recording.error`), and the machine is closed all the same.
  `compare_screenshot` says it may write a file (`destructiveHint`), as its `diff` does.

- **Claude's activity log names the address a tool used**: `run` and `poke` given text such as `"3000"` (decimal, so
  `$0BB8`) or a label logged it read as hex.

- **A wait's budget is its own, and says so.** A `--wait-for`'s timeout counts from the start of that wait (it always
  did, but a time-out reported the machine's frame since power-on beside it, which read as "not reproducible"). Its
  result now gives `from`, the frame the wait started at, beside its own `frames`, and a time-out says both ("timed
  out after 2 s: 100 frames from the wait's start at machine frame 152").

- **Did the keys land?** `--hold` and the MCP `hold` report `seen`, the keyboard scans that saw each held key, and
  `read`, whether every key was seen; a key no scan saw is reported on stderr.

- **A script that loads nothing says so.** A `.cloadmscript` script with no `load`, `program`, `asm`, `cart`, `tape`,
  `disk` or `load-snapshot` step (in it or on the command line) runs only the machine's firmware; it now warns once, on
  stderr and in `--json`'s `warnings`.

- **A profile without symbols says its rows are pages.** `--profile` with no `--asm` or `--symbols` ends its table with
  a line saying the names need `--symbols` (its totals are right either way), and says so on stderr.

##### For contributors

- **The link format's internals.** A long link starts with its length and a CRC-32 of what it holds; the reader's
  own messages are "This link was cut short (got N of M characters)… ask the sender for a short link." and "This link
  is damaged: it was changed on the way." Short links seal the same bytes (sealed version 2, labelled with what they
  open) and are uploaded in upload body version 3. The format, and every number in it, is frozen from 0.4.3 (AGENTS.md
  rule 7; docs/automation.md, "Link format (0.4.3)" and "Share links"); its golden links are
  `tests/fixtures/links/l6v1-*.json` and `sealed2-*.json`. (`js/media/link.js`, `js/media/link-crypto.js`,
  `js/host/link-store.js`, `js/session.js` `readLink`, `js/ui/arrival.js` `takeLink`, `shortlink/worker.js`;
  `tests/link-format.test.js`, `tests/link-freeze.test.js`)

- **Where the sharing changes live.** Run before anything: `Session.runLink`, `Session.linkHeld`, `Session.held`,
  `js/file-share.js` `run`, `js/drives.js` `mountTransient`, `js/config.js` `LINK_QUERY_REFUSAL`, `js/ui/arrival.js`;
  `tests/link-consent.test.js`, the browser check's `share`, `fileLink` and `claude` groups. The arrival card:
  `js/arrival-text.js`, `js/ui/arrival.js`, `Session.readLink`'s `linkReason`, `Session.dismissArrival`,
  `FileShares.placedSteps`; `tests/arrival-text.test.js`, the browser check's `arrivalCards` group. The Share screen:
  `js/share-text.js` `SHARE_TEXT`, `LINK_LINE`, `needsPhrase`; `js/ui/share.js`; `play/index.html`;
  `tests/share-text.test.js`, the browser check's `share`, `uiCopy`, `shortLink`, `basicShare`, `typeIn`, `postcard`,
  `sourceShare`, `programTape` and `fileLink` groups. The long-link warning: `js/share-text.js` `longWarning`,
  `js/media/link.js` `LINK_CUT_RISK`. Short links on your ROMs: `Session.shortLinkFile`, `Session.shareImages`,
  `js/media/romrefs.js`; `tests/short-link-roms.test.js`. Copy as text: `js/share-text.js`. `.cloadmscript`:
  `cli/cloadm.js`, `js/media/snapshot.js` `holdsSnapshot`, `tests/script-extension.test.js`.

- **Where the page changes live.** Phone controls: `js/ui/touch-keys.js`, `js/ui/touch-layout.js`,
  `js/host/input.js`, `js/machines/cocopia.js` (counts the joystick reads), `play/index.html`; a 20% D-pad dead zone,
  the joystick at 0, 32 or 63, FIRE 112 px upright and 150 sideways, a 10 ms buzz. Cassette card: `js/session.js`,
  `js/ui/tape-panel.js`, `js/ui/media-panel.js`, `js/ui/page.js`, `js/ui/command-box.js`, `play/index.html`;
  `Session.skipTape` is gone, and Load is Open…'s loader (`Session.deckTapeFile`, `tapeOffer`, `tapeLoadLoses`,
  `tapeSays`). The WAV change also asks each file's kind once on a ROM drop.

- **Where the command-line and MCP changes live.** Addresses: `js/address.js`. Wait conditions: `js/conditions.js`.
  Holds: `Session.holdKeys`; the starter game's reference sound (`tests/fixtures/starter-game/catch-sound.wav`) is
  recorded again, as its run holds LEFT one frame longer, which moves 180 of its 10590 samples, each on an edge of the
  square wave (the notes and their lengths are the same). Registers: `Debugger.setRegisters`. Stepping:
  `Debugger.stepN`. Snapshot names: `Session.checkSnapshotSave`, `hasSnapshotName`. Files a step does not take:
  `Session.loadFile`, `insertTape`'s strict check, the drives' `FileLoadError`. Pictures: `Session.picture`,
  `pictureCompare`. Printouts: `Session.printoutReport`. Profiles: `profileReport`, through `Session.stopProfile`.
  Memory copies: `Session.saveRam` / `diffRam`. `disassemble`'s labels: the command line added them on its own before;
  now the one disassembler does.

- **The Speech/Sound Pak's sound comparison judges from the mux opening again.** `tools/mame-diff/ssc/speech-audio.js`
  starts its window at the first change of the machine's sound *level*; since sound began to be held with sound off,
  asking the converted sample for that start found a non-zero one at sample 0 on the CoCo 3 as well, so it compared
  566 samples of the machine's own sound before the 6809 opens the mux and reported a failure. The raw level gives the
  documented window on every model: 18,380 samples from 190 on the CoCo 1/2, 2B and Dragon 64, 17,813 from 757 on the
  CoCo 3, each within 1 LSB. `tests/ssc.test.js` now holds MAME's CoCo 3 recording too
  (`tests/fixtures/ssc/voice-mame.json`, our own speech image and PIC program), so CI sees that model.

- **Code that existed twice is in one place.** The folder and OPFS media stores share
  `js/host/media-store-directory.js`; the page's on-screen keys and the connector's view share one arm, commit and
  cancel (`armedKey`, `js/ui/touch-layout.js`); the no-ROM stub's PIA setup and vectors are `stubPias` and
  `stubVectors`, for the Dragons, the CoCo 1/2 and the CoCo 3; the GIME's row tables are exported from
  `js/chips/gime.js`; one `el()` serves eight panels and one `schema()` and `int()` both Claude tool sets;
  `js/media/png.js` gains `pngRows`, PNG rows with their filters undone; literals use their named constants
  (`WAV_RATE`, `BASIC_LINE_MAX`, `DMK_TRACK`). Behaviour and the regression hashes are unchanged.
  (`tests/shared-code.test.js`)

- **The core reads no browser globals.** The Session takes the WebSocket class and Web Serial from `js/host/`, and the
  self-test is told the browser's name by the page; `tests/browser-free.test.js` holds every module outside
  `js/host/`, `js/ui/` and `js/video/canvas.js` to AGENTS.md rule 1.6. A Session can be given a `clock` for
  DriveWire's TIME (`clock: (session) => emulatedClock(session, epoch)`, which reaches its own DriveWire server too),
  and `emulatedClock` answers it from `SOURCE_DATE_EPOCH` and the machine's emulated time, in UTC; docs/automation.md
  names TIME as the one request that answers the host's clock until the command line and the MCP server pass it.

- **The internal-label scan also catches bare work-item numbers and worker scratch paths; the share-link claim scan
  reads the user docs; the daily whole browser check runs on the current stage.** `tests/internal-labels.test.js`
  catches a bare 3-digit number in brackets used as a work-item reference (one, or several separated by a comma and a
  space or a slash), excusing an HTTP status, a hex value's equal decimal right after it (`$8C (140)`) and a colour's
  pixel count in the screen-pixels output; a number that is a value says what it counts (`(512 bytes)`), and one with a
  leading zero is never excused. It also catches a worker's scratch directory under `/tmp`. Four test names in the
  browser check lost such a number, and ten comments and doc lines that gave a bare count now name its unit.
  `tests/user-doc-claims.test.js` holds docs/using.md and README.md, too, to saying the command line or the MCP server
  makes or reads share links only once they do. `browser-daily.yml` runs on `claude/v0.4.3-stage` and `main` (it ran
  on `claude/v0.2-stage`).

#### Removed

- **Breaking change: share links made before 0.4.3 no longer open.** That is every link, long or short, made by 0.4.2
  or earlier. The page says "This link was made by an older CLOADM" and "It's from before 0.4.3, and doesn't open any
  more. Ask the sender for a new one." To share such a moment again, open it from its snapshot file (or load the
  program again) and copy a new link. An older CLOADM can no longer make short links: the server answers "older
  CLOADM: update CLOADM…". Snapshot files are not affected: every one keeps opening.

##### For contributors

- **The retired link formats.** The link formats of 0.4.2 and the 0.4.3 builds before it (a long link whose first byte
  is 1 to 5, a sealed object of version 1, upload bodies 1 and 2) were retired before 0.4.3 was released. The moments
  those links held stay frozen as snapshot files (`tests/fixtures/snapshots/`, `tests/snapshot-freeze.test.js`), and
  one link of each retired number is kept only to be recognised (`tests/fixtures/old-links/`). Removed:
  `js/media/snapshot.js`'s link code, `Session.readSnapshotLink`, `readProgramLink`, `readShortLink`,
  `postcards.read`, `sources.read`, `fileShares.read` and the arrival's four take…Link readers.

#### Fixed

- **The Share screen's caption no longer cuts the machine name on small landscape phones.** The caption under the
  picture is one line; on a short landscape screen (a phone on its side) it now hides the capture time rather than cut
  the machine name, and gives up its "This moment ·" prefix before the name as well, so the name is whole on any font.

- **A first visit that loses a file on the way reloads by itself, and never says the emulator needs a web server.** A
  long moment link tapped in a phone app's own browser (Telegram on an iPhone), on that browser's first visit, showed
  "The emulator needs to be opened through a web server" with instructions to run a server; the same link opened at
  the second tap. Only a page opened from `file://` gets the server instructions now. A served page whose scripts did
  not arrive (or arrived cut short) reloads itself once, keeping its address and link; if that reload fails too it
  says "CLOADM didn't finish loading" (its files didn't arrive, or this browser couldn't run them), to reload (a Reload
  button) or to open the link in the device's own browser. It is never more than one automatic reload, whatever the
  device's clock or browser does, and a slow load is never a failure. A start-up that failed after the scripts loaded
  says so and names the error. A damaged, cut short, older or newer link always gets its own message with the emulator
  running, and a link reader that fails in an unexpected way says "This share link couldn't be read." instead of
  leaving the page half started. A link an app changed on the way is put back before it is read: its `#` sent as `%23`
  before `z=` or `l=`, a percent-encoded fragment (`#z%3D…`) and `&amp;` between settings.

- **A damaged snapshot or share link is refused, never a page that hangs.** A snapshot can come from anywhere (a file
  someone sent, a slot, a link), and one changed value could hang the page for good or throw on every frame. Every
  value is now checked as it is restored: one of the wrong kind, or out of range where it drives a loop or an index,
  is refused, with the field named ("This snapshot can't be opened: snapshot: "frameBase" is out of range"), and the
  machine in use is kept. The same holds for a SuperSprite FM+ card's own state. Every snapshot CLOADM writes, and
  every older one, opens as before.

- **An older snapshot or share link opens on a model that has gained an option since.** Adding an option to a released
  model (this version adds the Speech/Sound Pak to ten more models) made every snapshot and link taken before it on
  those models refuse to open. A setting the file doesn't have is now taken as the model's power-on default; a machine
  set to another value, or a setting the model doesn't have, is still refused. Opening such a file on the same model no
  longer asks to restart the machine. A refusal names the value it assumed ("snapshot predates the ssc option (assumed
  none); this machine has ssc = music").

- **A Speech/Sound Pak snapshot opens at once, however long the machine had run.** A snapshot of a CoCo that had run
  for 40 seconds took 22 seconds to open, and one of a long session froze the page for minutes.

- **A program that sets the SAM's fast rate no longer stops a Dragon Alpha at the first frame.** The Alpha's disk
  controller crashed every frame ("cannot be converted to a BigInt") as soon as a program set the fast rate.

- **A cartridge's sound keeps playing after a program turns it off by clearing the PIA's control register.** A program
  that wrote `CLR $FF23` (a common "sound off") was treated as switching sound off for as long as the byte stayed
  clear, while the real machine keeps it on. This affects sound and the sound mux on every Dragon and CoCo.

- **The cassette motor follows the hardware.** The motor is on after reset and off once a program switches it off, as
  on the real machine, and fast tape loading runs only while a program drives the motor.

- **A DAC write made while sound is switched off no longer sounds wrong.** Programs that turn sound off to read the
  joysticks through the DAC, and back on later, played the wrong level: the machine fell to silence instead of holding
  the last level, as a capacitor holds it on the real machine. The level is now held while sound is off, and follows
  every sound source while it is on.

- **The Dragon Alpha's AY envelope plays at the right levels.** Its envelope volumes were slightly wrong.

- **Typing fast no longer drops a letter, a space or an Enter when you press the next key before letting go of the
  previous one.** On a user's Dragon 32, CLOAD typed quickly lost its D, and a space typed that way was sometimes lost
  too. In the default keyboard mode a typed character that rolls in from the one before now reaches the machine
  alone, a frame after the earlier key comes up, even when you let the earlier key go up to 12 frames later (about
  240 ms on a Dragon, 200 ms on a CoCo). A key held longer than that, as in a game, still goes down together with the
  next one, so a game that chords two letter keys (or a letter and Space) in the default mode waits up to those 12
  frames before both are down. The arrows (an arrow held with Space fires at once), Break, Shift, the keyboard
  joystick and positional mode stay instant.

- **The first key typed just after the machine is switched on is no longer lost.** Typing in the first second or so
  after power-on or a reset lost its first key: `CLOAD "SPACEDEF"` went in as `LOAD "SPACEDEF"`. Typing now waits
  until the machine reads the keyboard. A `--type` that starts with the key the one before ended with (Enter after
  Enter, `{BREAK}` after `{BREAK}`) now types it as a press of its own, and `{BREAK}` is held until the machine reads
  it.

- **A long BASIC listing loaded as text no longer loses the start of some lines.** A `.bas` loaded with `cloadm
  --load`, dropped or opened on the page, loaded through the MCP `load` tool, typed in from the Library or pasted could
  lose the first keys of the line after a long one: on a Dragon 64, "1710 RETURN" became "10 RETURN" and replaced line
  10. Each key is now held until the machine has read it, however long BASIC takes.

- **A BASIC tape loaded through `CLOAD` now gets its `RUN` every time, and only once the load is over.** A listing
  saved as text could get `RUN` typed in the middle of its load, and lose it. `RUN` is now typed once the tape has
  played to the program's end and stopped, and not at all if the tape stops before the end.

- **A data file saved to tape in several blocks reads back again.** A file written with `OPEN "O",#-1` and `PRINT#-1`
  (more than about 250 bytes) failed with ?IO (or ?IE) at the first block boundary when read back with `INPUT#-1`,
  from the saved .CAS or the .WAV. The deck, and a .WAV made from a .CAS, now put the gap BASIC expects in front of
  every block of such a file. A snapshot taken with such a tape in the deck by an earlier version opens at the same
  place on the tape.

- **A disk link no longer asks for the disk ROM you have just added.** Adding the DragonDOS or Disk BASIC ROM while a
  disk link was still opening left the card saying "This disk runs on DragonDOS, so it needs the DragonDOS ROM." ROMs
  added while a link's file opens now count, and the card says what is next.

- **Switching machine while a disk link opens, or opening a second link meanwhile, no longer mixes them up.** A switch
  while a disk link was opening put the link's disk into the machine you switched to, or ended in an error; now the
  switch ends that link's arrival. A second link opened while the first was still opening now wins, and ROMs added
  meanwhile count for it.

- **A phone's full-screen chat no longer leaves its screen under the chat bar after you add an API key.**

- **"Take snapshot" means the same everywhere.** Ctrl+K's **Take snapshot** saved a file while the phone's Menu
  **Take snapshot** fills a quick-save slot. Ctrl+K now has both: **Take snapshot** (a slot) and **Download snapshot**
  (the file). The help page's command list gains **WYRMFIRE**.

- **`?touch=pad` works.** The on-screen panel's Arrows mode could not be chosen by a link.

- **`?demo=1` no longer brings up "This link has a setting CLOADM can't use".**

- **A link's file has a size limit.** `?load=`, `?tape=`, `?disk=` and `?cart=` downloads stop at 64 MB, the limit
  every file CLOADM opens has, counted as the file arrives: a larger one is refused with a message instead of filling
  the browser's memory. The short-link service counts an upload the same way.

- **A program written over MCP straight after `boot` on the built-in firmware runs as it does from `--asm`.** `boot`
  gave a machine that had run no frame: `docs/examples/framecount.asm`, written with `assemble_and_load` and started
  with `run`, never cleared the field-sync flag and counted its frames wrongly. `boot`, and the command line's machine,
  now run the built-in firmware's start first (its first two frames, as `--asm` and `load` always did); the command
  line's frame count includes those two frames.

- **A restored snapshot no longer leaves the MCP server's machine stopped for good.** Its watchpoints are the agent's
  (`set_watchpoints []` clears them), its breakpoints, which no tool removes, are cleared and named; `boot`,
  `switch_machine` and a restore start without the agent's watchpoints or stop. `machine_info` says what the agent has
  set (`debug`). Memory copies (`memory_diff`, `--save-ram`) stay across a restore or `--load-snapshot` of the same
  model and options, and go when the model or options change, so two different machines are never compared.

- **The agent's own stop is continued from by every tool that runs the machine** (`hold`, `type_text`, `press_break`,
  `run`, as `run_frames` did), and `type_text` stopped part-way by it answers `status: "stopped"` with the stop and how
  far it typed, where it said `time-limit`. `hold` refuses more than its 8 keys, and says it puts the stick back as it
  was.

- **One code for a file a tool does not take**: `load` and `insert_disk` answer `bad-media`, as `insert_tape` and
  `restore_snapshot` did (they said `rejected`), with one remedy naming what each takes. A file to write into a folder
  that is not there says so (it said `ENOENT`); an unknown tool is `unknown-tool`, naming the tools there are (it was
  `bad-argument`).

- **`--roms` and the config's `"roms"` read a ZIP of ROMs** (they read none from it), and a ROM pack, as the MCP
  server's `add_roms` does. `add_roms` counts only the files that are ROMs against its limit of 64; any more are listed
  in `skipped`, to add in another call.

- **Smaller answers on the MCP server**: `screen_pixels` gives the picture once, as `text` (`rows: true` adds the rows
  too); `screen_text`'s description is its short form (about 1 KB, from 3.7 KB), every case in full in
  [docs/mcp.md](docs/mcp.md) ("screen_text in full").

- **The MCP server keeps going when a request fails inside it.** A request whose handling hit a bug left the server
  answering nothing more; now that request gets an internal error (`--serve`: `tool-failed`) and the next is handled
  as usual. A `tools/call` sent as a notification (no id) is not run, and is logged on stderr. A second `tools/call`
  under an id that is still queued or running is refused at once (`-32600`; `--serve`: `bad-argument`), so a
  cancellation always reaches the request it names.

- **Writing a file through the MCP server is whole or not at all.** `save_snapshot` used to truncate the file first,
  so a write that failed part way (a full disk) left a truncated snapshot; now the old file is replaced only when the
  new one is complete, keeping its permissions. `add_roms` on a folder holding a file it cannot read says
  `cannot-read` with that path, not `tool-failed`.

- **Names that are built-in object keys are unknown names.** An option, tool or resource named `constructor`,
  `__proto__` or `toString` is refused like any unknown name: on the command line's `--option` a usage error (exit 2),
  not an internal error; on the MCP server `bad-option` (or an unknown tool on a `--read-only` server); and in the
  embed API, a URL parameter and the connector's `resources/read` (an unknown resource, not an empty one).

- **The embed API does what the command line and the MCP server do**: its `poke` writes as the page writes and answers
  the bytes that landed (ROM and I/O take none; it answered how many it was given), its `switchMachine` checks options
  as the command line and the MCP server do (a value compared as text, `"512"` is 512), and its `info` is their
  machine summary (which adds `pc`).

- **`--help` and `--describe` list every option.** `--assemble`'s tape options (`--format cas|wav`, `--name`,
  `--square`) were missing from both, and five long flags ran into their text. `--help` now has sections for the modes,
  `--assemble`'s options and the servers' options, lists the short forms (`-m`, `-o`, `-h`) and every error code.
  `--describe` gains `modeOptions`, `assembleOptions` and `serverOptions` (added fields: `schemaVersion` is unchanged).
  A server flag with no value says what it needs (`--media-root needs DIR`). The automation guide's error table gains
  `record-too-big` and `record-size-changed`, and names the `cas` size in `--assemble --json`'s `tape` object.

- **The command line and the MCP server no longer speak of the page's Library.** A disk stored but refused by the
  drive now says it "was not put in drive N". A snapshot from a newer CLOADM says to open it with a newer CLOADM
  (reload the page, or update the command-line tool or plugin). The MCP server's instructions name every CPU the
  assembler takes (6809, 6309 or 6803).

- **The side panel has no Debugger, and now says so.** The agent skill told the agent to ask you to press Resume in the
  panel's Debugger, which the panel doesn't have. It now says where the machine stopped and asks how to go on, and
  docs/mcp.md lists the tools the panel leaves out. The automation guide's step table renders whole again.

- **The share and file-name docs say what 0.4.3 does.** docs/automation.md no longer calls the link format "being
  introduced": the page makes and reads only it. docs/using.md gives the long link's layout from 0.4.3, no longer lists
  a moment on your own ROMs or a cartridge among those that get the long link (they get a short link), and no longer
  says a program link is one "every CLOADM opens".

- **The docs no longer promise what isn't there.** docs/using.md listed the CoCo Max Hi-Res input module, which only
  the Node API (or a snapshot holding one) can insert. The game guide said the assembler picks DragonDOS or CoCo
  format by itself (whoever writes the file chooses), and that `IF` symbols come from the build (only a script's
  `assemble(..., { defines })` passes any).

- **The docs agree with the machines.** The 6551 ACIA's serial port is on the Dragon 64, 200, 200-E, Tano and 64 Plus
  (the docs named three); the Dragon Alpha has two drives; the CP-400 disk ROM is stored only, as its disk cartridge
  is not emulated (the CP-400 takes the RS-DOS cartridge, with its own Disk BASIC ROM, disk11.rom or disk10/disk12).

- **The ROM self-test says what it is.** docs/using.md no longer calls it a Dragon self-test (it runs on every model),
  says which checks need Extended BASIC or a joystick port, and names the page's buttons; "Load the ROMs first" now
  names **Add ROMs…**.

##### For contributors

- **Where the snapshot and link fixes live.** Damaged snapshots: `tests/snapshot-fuzz.test.js` opens single-field
  mutants of real snapshots of every model, each refused or running inside a time budget. A value of another kind than
  the field holds at power-on (a string for a number, null for a record, NaN, an infinite number for a finite field) is
  refused, and the values checked for range are the frame and event times, the CPU's cycle count, the 6803 timer, the
  SAM's MAME slice clock, a cartridge slot's lines, the AY's channels and the Alpha's ROM bank; a point put back onto
  the running machine, as an undo does, is checked on a fresh copy first. The SuperSprite FM+ card checks its own state
  as it restores (`js/machines/ssfm.js` `checkRestored`): its two next-sample times (`fmNext:"-1e23"` made
  `audioUntil` loop billions of times), its scanline timer, its levels and its screen (`main` or `v9958`), and a restored VDP command
  against the card's own command set; no other machine's timer or clock is bounded, so every snapshot written before
  keeps opening as it did. Options a file lacks: `js/machines/config.js`, `Machine.checkSnapshot`,
  `Session.snapshotSwitch`; golden fixtures taken on 0.4.2 open in `tests/snapshot-config-defaults.test.js` and
  `tests/link-freeze.test.js`. Speech/Sound Pak snapshots: the card's timer was re-armed from before the CPU's cycle
  count came back; the restored card now keeps the timer the snapshot holds. Disk links: `js/ui/arrival.js`,
  `js/file-share.js`, `js/drives.js`; the browser check's `fileLink` group. Phone chat: `js/ui/claude.js`. Take
  snapshot: `js/ui/command-box.js`, `help/index.html`. `?touch=pad`: `js/config.js` (`?touch=` took only `joystick` and `keys`, though the code's own description promised
  `pad`). Model options are now a registry,
  as the models, devices and CPUs are. The embed API: `Session.pokeBytes`, `checkedConfig`, `machineSummary`. ROM
  ZIPs: `romFilesFrom` in `js/roms.js`. The first-visit guard: `js/ui/start-guard.js`, a small classic script that
  decides from what really happened, not from any `error` event on the page's main script (Chromium reports a module that does not parse only as a window error, and such a
  page used to stay blank); the reload leaves a mark in session storage and reads no clock, and once the start-up has
  run nothing replaces the page. The share docs: `tests/user-doc-claims.test.js` holds each claim to the code that
  makes it true, and finds a command-line script given the snapshot's extension, or what `.cloadm` means told in more
  than one entry here.

- **The Alpha's fast rate.** On the hardware model (`config.mameCompat` off) a speed-change cycle lasts 15, 17 or 25 of
  the 16 crystal clocks a tick holds (the data sheet's stretched cycles), so the machine's time reaches fractional
  ticks, and the exact-time clock the disk drives and the Speech/Sound Pak keep (`js/chips/attoclock.js`) counted its
  units as whole ticks, so the Alpha's WD2797, whose power-on RESTORE re-arms a timer every few milliseconds, crashed
  every frame the moment a program set R1 or R0 (`STA $FFD7`). `clockUnits`' contract counts whole units up to the
  current bus access, so on the SAM machines' hardware model the access is now anchored at the last whole tick
  (`js/machines/sam.js`): whole at any rate. The machine's own time keeps its fractions, `mameCompat` is unchanged
  (its units are MAME's whole CPU cycles), and at the slow rate every value is exactly what it was, bit for bit.
  `tests/alpha.test.js` runs the repro: 60 frames at the fast rate, the WD2797's timers running through them, and the
  rate left again. At the fast rate the stamps of everything else that keeps exact time move with the anchor too, by
  under one tick: the Orchestra-90's DAC samples (`js/machines/carts.js`) and the tick a detached cartridge's sound
  settles at (`js/machines/bus.js`), on every SAM machine. The sam/rate firmware also runs on the Alpha now
  (`tools/mame-diff/alpha/spec.js`: `run.js dgnalpha --rate`); that comparison runs under `mameCompat`, so what it
  shows is that the mameCompat model is untouched at every rate. The fix itself is covered by the hardware-model rate
  trace in the regression gate (`trace dgnalpha rate.asm hardware`) and by `tests/alpha.test.js`'s fast-rate checks.

- **The PIA's C2 latch, against MAME 0.264.** The PIA's C2 lines are an output latch, not a value read back out of the
  control byte (MAME 0.264's 6821pia.cpp: `control_b_w` loads the latch on every write, bit 3 in set/reset mode and 1
  in strobe mode, whatever bit 5 says). The latch is now kept for all four lines (both PIAs), a port B write or read
  moves it as MAME's `port_b_w`/`port_b_r` do, and CA2's control write loads it only while CA2 is an output, as
  `control_a_w` does. The four lines drive SNDEN and the sound mux's two select lines on every Dragon and CoCo, and the
  cassette motor on PIA1 CA2. A CA1 edge, with CA2 an output in strobe mode, the CRA3 restore bit clear and the latch at
  0, sets the latch to 1 (`ca1_w` :915-917; CB1 has no such branch); PIA0's CA1 is HSYNC, so this runs once a line. A
  port A/B read that moves a C2 latch now calls the machine's change hook, as MAME's `port_a_r`/`port_b_r` reach their
  handler (the sound, mux and motor were stale until the next write otherwise). The cassette motor follows CA2's pin,
  not its latch (`coco.cpp` `pia1_ca2_w`; a CA2 that is an input reads high), and the fast-tape accelerator runs only
  while that output is driven, so a reset-default motor no longer flat-runs the emulator. Nine `cart ...` sound
  regression hashes moved (listed in the commit). (`js/chips/mc6821.js`, `js/machines/cocopia.js`;
  `tools/mame-diff/sam/cb2-crb.js`, run with `node tools/mame-diff/run.js <dragon64|coco|coco3> --cb2-crb` against MAME
  0.264: all 35 windows on all three models, plus a CA1-restore window that fails without it, 0.0000 on all three;
  three source-rule tests and a read-moves-`onChange` test.) Machine snapshots taken with the reset-default motor on
  move by the one `deck.motor` boolean, and those goldens are re-recorded. The MC-10 has no PIA1 or motor relay, so
  nothing changes there.

- **Snapshot version 7** adds each PIA's C2 output latch, which the version-6 layout did not save; a version 1 to 6
  file restores it from the saved control byte (what the old build answered from it), so an older file opens at the
  level its machine was left at. `SNAPSHOT_OLDEST` is unchanged. The fixtures that embed the snapshot version are
  re-recorded, and the golden version 7 moment is `tests/fixtures/snapshots/v7-moment.cloadm`
  (`tests/snapshot-freeze.test.js`).

- **The DAC hold, against MAME 0.264.** The level is held while sound is off, as MAME 0.264's `update_sound()` holds
  it, and applies at the next moment sound is on; while sound is on it is recomputed for every mux (the DAC, the
  cassette's bias, the cartridge's bias, or zero), as MAME's guard (SNDEN alone) does. Checked against MAME's own
  recording, window by window (`run.js <machine> --snden-hold`: 20 windows, every level exact, spread 0.0000).

- **The Speech/Sound Pak's AY comparison matches MAME again after the sound-hold change.** Holding the DAC's level
  while sound is off made the machine report the cartridge's mux-2 bias at the 6-bit DAC's midpoint (32/63) instead of
  0, as the hardware holds it. The AY audio comparison (`tools/mame-diff/ssc/audio.js`) still centred on 0, so it was
  16,644 LSB (32/63 x 32767) off at every sample once the bias was held and reported `differs` on every model; the
  SP0256 comparison already carried the midpoint conversion, so it was unaffected. Both now share one helper
  (`tools/mame-diff/ssc/dac-level.js`), and the three models this comparison covers are identical again (0 LSB).

- **The Alpha's AY envelope.** The envelope used the same table as the fixed volumes, which on the AY counts a level-0
  step differently from MAME's envelope table (the two differ by up to half a hundredth of the range at the
  intermediate levels). It now follows MAME 0.264's `m_env_table`, measured against MAME's own recording of a Dragon
  Alpha playing an envelope. (`js/chips/ay8910.js`)

- **Typing.** Key rollover: in translated mode the characters held back are a letter, digit, symbol, Space, Enter or
  Clear ("typing" lost its N with a shorter wait than 12 frames, and RUN lost its Enter); `js/machines/keyqueue.js`,
  `js/host/input.js`; `tests/keyboard-rollover.test.js`, browser-check group `keyboardRollover`. Long listings and
  the first key after power-on (`--type` as the first step, or within ~60 frames; `XYZ` went in as `YZ`):
  `js/machines/typist.js`; `tests/typed-listing.test.js`, with our own firmware that stays busy longer after every
  Enter. Claude's typing and `--type` already waited for each key. The `RUN` after `CLOAD` followed the cassette motor
  staying off for a second; it now waits for the program's end-of-file block (`js/session.js`;
  `tests/typed-listing.test.js`).

- **Tape blocks with gaps.** BASIC writes such a file one block at a time: it starts the motor, waits half a second,
  and writes only a short leader of `$55` bytes before the block; reading, it waits the same half second, so on a tape
  the two line up. A .CAS file keeps the bytes but not that silence (and a recording put in the deck is turned into
  one); the deck now puts a full leader in front of every block of a file whose header says it is written with gaps.
  The case that showed it: `FOR I=1 TO 100: PRINT#-1,I`. Snapshots moved to
  format version 5 for this. (`js/media/cassette.js` `tapeGaps`, `js/media/tape.js`; our own
  firmware `tools/mame-diff/tape/gapwrite.asm` and `gapread.asm`, run against MAME 0.264 by `run-tape.js`;
  `tests/tape-gapped.test.js`, `tests/state-tape.test.js`)

- **Command line and MCP checks.** `tests/cli-help.test.js` fails if a flag or an error code is left out of `--help`,
  `--describe` or the docs; every parser takes its flags from the same tables (the modes, the steps, `--assemble`'s and
  the servers' options), so a flag cannot be accepted without being listed, and a test adds and removes table rows to
  show it, finding no flag name compared by hand in either parser. `tests/host-words.test.js` holds the command line
  and the MCP server to their own words. `tests/user-doc-claims.test.js` and `tests/consistency.test.js` hold the docs
  to the code.

- **The suite no longer reads your own CLOADM settings.** The suites that start the command line's server without a
  HOME of their own (success-paths, cli-help, typed-listing) now get an empty one (`tests/home.js`), so a
  `~/.config/cloadm/config.json` that names a ROM file that is gone no longer fails `success-paths` on that machine
  alone. `tests/user-config.test.js` holds every file under `tests/` that starts a server (suites, the helpers they
  require, the skill-eval runner) to it, or to a HOME set in the spawn's own env, and runs success-paths and
  typed-listing with HOME at a config that names a missing ROM file and at one that is not JSON. The skill-eval runner
  gives its server a HOME of its own too, and typed-listing no longer passes when its MCP server dies at start (it
  ended with nothing pending and exit code 0). A Session's `clock` option that is a clock instead of a factory (`() =>
  new Date()`) is refused when the Session is built, not at the first DriveWire TIME; and the built-in firmware's
  start-up condition codes (FIRQ masked, IRQ enabled) are pinned by `tests/stub-start.test.js`, from the 6809's CC
  bits and the stub's own interrupt set-up.

- **Success paths that had only failure tests.** `tests/success-paths.test.js` checks what `insert_disk` (drives 0 and
  1, read back sector by sector by a guest), `set_stop_conditions` with a `trace`, `--fast-cas`, `--cart`, `--tape`
  and `--assemble --cpu 7000` do when they work.

- **The ROM self-test is tested.** It had no test of its own, and the page check accepted any count, even nothing
  passed. Now a test runs it on a ROM of ours that shows only `OK` (boot passes, the other seven checks must fail:
  1/8) and on a scripted BASIC (all 11 pass, and each wrong answer fails exactly its own check, as does a BASIC that
  prints BREAK but stays in PMODE 4, or returns to text without printing it), and the page check requires 1/8 with
  each check's verdict. (`tests/selftest.test.js`, `tools/selftest/ok-rom.js`)

- **The regress-cost check no longer reads load as a regression.** `tools/measure-regress-cost.js` times each case by
  its process's CPU time (bash's `times`), not the wall clock, which stretches with whatever else runs; the check's
  delay mutant spends its 2 ms a frame as CPU, not a sleep. Its interleaved legs still caught a burst in both
  zero-delay legs on a loaded CI runner (clean 1.617 ms vs zero-delay 2.659 ms a frame). Beside a bursty CPU hog on
  the same two cores, 20 runs each: the wall clock gave 4 false alarms, a nine-leg interleaving still 1; CPU time gave
  none, and missed none (the smallest margin 1.84 ms a frame over the 1 ms bar, the zero-delay tree within 0.26 ms of
  clean). The shell runs in the C locale (a de_DE one writes `0m2,129s`), and a time the tool cannot read fails the
  run (exit 1, naming it) instead of becoming a point. (`tests/measure-regress-cost.test.js`)

- **Two checks no longer fail on a busy machine, and still catch what they are for.** The measurement tool's delay
  mutant ran its clean and delayed legs once each, one after the other: a burst of load on the clean leg could lift it
  past the bar (missed 1 of 8 runs beside a bursty CPU hog). The legs now run interleaved (clean, delayed, zero, zero,
  delayed, clean), each case at its fastest over a tree's two legs, with the same 2 ms delay and 1 ms bar (none missed
  in 8 runs under the same load). The tool prints every point it fits (`point SECONDS NAME`), and its fit uses every
  pair of points whatever their order (it kept only the pairs whose later point had the larger x). The browser check's
  type-in waits (`basicShare`) are bounded in machine frames instead of 20 s of wall clock, so a slow CI shard no longer
  runs out of time, and a type-in that stalls still fails them. (`tools/measure-regress-cost.js`,
  `tools/browser-check.js`)

- **A mutant that does not parse now fails the helper, not the test.** `tests/mutant-copy.js` built
  every mutant CLI's requires with mismatched quotes, so each mutant CLI died of a SyntaxError; a suite that counts any
  failure as "caught" passed on a crash. The quotes match now, and every copy is parsed (`node --check`) before it is
  returned, throwing if it does not parse.

### 0.4.2

#### Added

- **A toast says "Printed to the printer", the first time each machine prints.** If a machine prints text while the
  Printer box is out of sight, a toast tells you, once for each machine in a visit. Its Show button opens Settings →
  Machine (the Settings sheet on a phone) at the Printer box, scrolled to the end of the printout.
  (`js/ui/printer-panel.js`)

#### Changed

- **WYRMFIRE 0.1.0: monsters stand on the floor, shrink with distance and no longer vanish when you turn.** A
  monster's feet are on the floor at every distance (they used to float near you and sink far away), and it gets
  smaller the further away it is. It is drawn at the edge of the view and when half behind a pillar, and it never shows
  through a nearer wall. A picture takes up to about half the work it did when you stand still (less of a saving when
  turning or walking), and sound effects play at a steady rate however busy the picture is. Only the engine changed
  (`wyrmfire.bin`, SHA-256 63783f6c, 11,145 bytes, WYRMFIRE's tag v0.1.0 at 6af92df); the converter, the licence and
  the Freedoom level disks are byte for byte the previous pin's (`js/wyrmfire/pin.js`, rebuilt with
  `tools/wyrmfire-vendor.js`). `tests/wyrmfire-sprites.test.js` holds the monsters to the floor line, the scaling and
  the walls.

- **The Printer box counts lines and saves text.** In Settings → Machine, the Printer box shows "3 lines" instead of a
  byte count. While nothing printed is text (a CoCo's start-bit NUL or a Dragon's reset $FF alone) it says "nothing
  yet", and Save printout and Clear are disabled. Save printout writes `<machine>-printout.txt`: the text exactly as the
  box shows it, in plain ASCII with CR LF line ends. The raw bytes stay available to the command line, MCP and tests
  (`Session.printoutFile`, the `.prn`). The box says what its printer is, "Serial printer, 600 baud" or "Not plugged in ·
  choose Printer under Serial port", and the line count never wraps. Switching machines while the machine has a printout
  warns you, "Switching to CoCo 1/2 resets the Dragon 64. The running program and the printout will be lost." (with " The
  printout will be lost." after whatever else a switch takes out), and so does a RAM change: "Changing RAM switches the
  CoCo 1/2 off and on. The running program and the printout will be lost." The printout is a region named "Printout"
  that the keyboard can reach and scroll. Printing adds only the new text to the box, and nothing while the box is
  hidden, so a long printout no longer slows the page. (`js/ui/printer-panel.js`, `js/printout.js`)

- **For contributors: the changelog guard refuses a fenced code block under [Unreleased] and names a "####" heading
  with no name.** A fenced example quoting `#### Fixed`, `### Fixed` or a release heading would read as real structure
  to the rules that keep the section honest, so the section may not carry a fence at all; describe the shape in prose
  or link to the docs. `tests/changelog.test.js` fails naming every fence line inside the section, and its message ends
  with that remedy. A "####" or "###" heading with nothing after it (what a keystroke or a merge leaves) is now reported
  by line instead of passing unmentioned, and `####   ` no longer reads as a kind called " ".
  (`tests/changelog-guard.js`)

#### Fixed

- **The printout no longer jumps to its end while you read it.** Scroll up in the Printer box and the view stays where
  you put it as the machine prints; at the end (within about a line) it follows the printing. Opening Settings →
  Machine, on a phone or in the drawer, shows the end of the printout instead of its top. (`js/ui/printer-panel.js`)

- **Held sideways, a machine switch asks again.** With the touch keys on a phone held sideways, picking a machine from
  Menu → Machine… put the switch's question in the app bar, which goes away with the picker, so you could neither
  confirm nor cancel the switch. The bar now stays until you answer. (`js/ui/touch-keys.js`)

- **A phone's RAM change can be answered.** Changing RAM in the Settings sheet asked its question in the app bar behind
  the sheet, where Switch and Cancel could not be pressed. The question now stands at the foot of the open sheet.
  (`js/ui/phone-sheets.js`)

- **A ZIP of programs opened with Open… or dropped on the page now loads them.** CLOADM says it opens "programs (.bin,
  .bas, .txt) … and ZIPs of these", but a program inside a ZIP ended in the refusal list ("No ROMs could be used. Not
  ROMs: game.zip: demo.bin") and nothing ran. Now every entry CLOADM can open (a program, a tape, a disk or a snapshot,
  loose or from a folder or ZIP) goes to the program loader, as loose files always did. What cannot be opened at all (a
  readme riding along in a folder or archive of ROMs) is still reported under "Not ROMs", and the Add ROMs screen reads
  files as before, since there nothing is a program. A cartridge-sized `.rom` inside a ZIP or folder is reported under
  "Not ROMs", not loaded, because a `.rom` is a ROM dump's extension too and this drop cannot tell the two apart; open
  the `.rom` on its own to use it as a cartridge. A `.rom` whose content CLOADM opens by itself (a WAV tape) still loads
  by its content, and loose files are unchanged. (`tests/zip-programs.test.js`, browser check group romInput)

- **A ROM image chosen with Open… goes to Your ROMs, never into the cartridge slot.** On a phone, where Open… is the
  way in, a Dragon 64 BASIC ROM picked with it went in as a Program Pak (`.rom` is a cartridge's extension too), and
  the Library then added the same file as the machine's BASIC and switched it on: BASIC started with itself plugged in,
  the screen stayed green, and "No OK after 5 seconds" blamed CLOADM. Open… now sorts what it is given as a drop on the
  screen does: a ROM goes to Your ROMs, the rest loads as before, and a cartridge is still a cartridge. Loading a
  machine's or a disk controller's ROM image (recognised by its contents or its usual name) is refused as a ROM to add
  (Add ROMs on the page, `add_roms` for the MCP server, `--roms` for the command line), also through the MCP `load` tool
  and the command line.

- **"No OK after 5 seconds" names a plugged-in cartridge.** When the ROMs are recognised and a cartridge is in the
  port, the card no longer blames CLOADM. It says "The ROMs are recognised, but a cartridge is plugged in (NAME), and it
  may have taken over at power-on. Take it out and switch on again; if that doesn't help, please report it." NAME is the
  cartridge's name as the Cartridge chip shows it. With no cartridge, or only the disk controller a mounted disk plugs
  in when there is no disk ROM, the text is unchanged. (`js/session.js`)

### 0.4.1

#### Added

- **For contributors: the changelog guard refuses a subsection heading written twice under [Unreleased].** Two `#### Fixed` blocks
  there split one kind's entries in two and read as two releases' worth of fixes in a section not released at all;
  `tests/changelog.test.js` now fails naming the kind and both line numbers. A repeated heading inside a released
  section is left to the tag comparison, which already reports it.

#### Changed

- **A phone's Menu is one list, the same either way up.** Held upright (the dropdown under the app bar) and held
  sideways (the panel's sheet) it lists the same rows in the same order, in four groups parted by a thin rule:
  Programs…, Open…, Ask Claude…, Share…; Machine…, Tape, disks and cartridge…, Power…, Add ROMs…, Settings…; Take
  snapshot, Restore snapshot…; Commands…, Library, Debugger, Help, Install CLOADM…, GitHub ↗, Hide keys. A row shows only
  where what it opens is not already on screen (upright, Open…, Ask Claude… and the machine are the app bar's; the ports
  and Power, with their state under them, only where the chips are not shown). Held sideways, Library, Debugger, Help,
  the snapshots and GitHub are in Menu now, and the sheet is 260 px wide above Menu at the right. Claude features Off
  hides Ask Claude… there (Commands… stays: the box works without its Claude rows). On a tablet with the touch keys the
  app bar's links follow the same order, the snapshots after Settings…, and GitHub carries ↗. Held sideways with the keys
  hidden, Menu is the same list too: the ports and Power with their state, and Share… once, as a row; Restore snapshot…
  gives the focus back to the Menu it came from. (`js/ui/menu.js`)

- **Every program in Programs has the same two lines:** its name, and one short line saying what it is ("An ELIZA-style
  chat program", "Find the ten mines", …), on every model and on the desktop's Media tab too. WYRMFIRE's licence and
  credit line leave its row; they stay in its Details and on its card under the screen.

- **The machine picker opens with the machine in use in the middle of the list,** its row filled, and the list never
  starts on a row cut in half.

- **Breaking for Node API callers: `pokeBytes` and `injectAssembled` take the machine to write as a required
  argument.** To update a call, pass the machine last: `session.pokeBytes(addr, bytes, session.shownMachine)`. Both are the
  Node API (`docs/automation.md`), and both used to default to the machine on screen: with the chat full screen that
  is the chat's machine, and a tool's bytes landing there would overwrite the chat firmware. Omitting the machine
  now throws a `SessionError` and writes nothing.

#### Fixed

- **A phone's Menu no longer wraps into a second column** (GitHub sat top right on a 393x659 phone): one column, which
  scrolls, its bottom fading while there is more below.

- **Menu held sideways no longer cuts a row through its text** (653x280: the fifth row was sliced, with no fade): its
  bottom edge falls between two rows, and it fades while it can scroll further.

- **A toast interrupting WYRMFIRE's start no longer silences what it had left to say.** WYRMFIRE's start says what
  happened in turn (that it switched machines, the keys to play, on a phone the turn-sideways hint); a toast raised by
  something else replacing one of them dropped the rest. The chain now waits for the newer toast to be gone and then
  carries on: every line is still said, in order, and never two at once.

- **Switching machine with the "Ask Claude" panel open closes the panel.** A switch takes the chat with it (the
  Session drops it), but the panel stayed drawn and open with no conversation behind it. The header button's own rule
  is "it is open, so close it", so the next press closed that empty panel instead of opening a chat, and a second
  press was needed. The panel now closes with the chat it was showing, as the full-screen chat already did.

- **A refused store read no longer names the item twice.** When the storage backend refused a snapshot save, a
  quick-save slot read or restore, or a NitrOS-9 boot, the message read like "mygame.dsk: `disks/mygame.dsk`:
  permission was refused" — the name, then the stored path, then the reason. The same happened to the listing the
  Library, the quick-save box and the DriveWire panel ask for. Each now hands the stored name to the one place that
  decides how a store failure is worded, so the item is named once. A reason that names a *different* file still
  keeps its path: where it failed is not the item being described.

- **On a phone, a toast no longer takes a tap meant for a key on the on-screen pad.** A toast that came up while a
  game's pad was opening could settle over the pad's own row, and the tap on → (or any key under it) went to the
  toast instead of the machine, so the game never saw the key. The toast now keeps clear of the pad's keys, upright
  as well as held sideways, and a place that would sit over one is never kept.

- **On a phone, showing the on-screen keyboard after hiding it no longer leaves the page a fraction taller than the
  window.** The screen's height is worked out from the panel's own box (how far the panel's foot and the chips reach past
  the screen), and that length was only re-measured on the next animation frame, not by the code that shows or hides
  the panel. For the one frame between the two, the screen kept the height of the layout before and the page stood
  18 px taller than the window, so it could be scrolled by a hair. It is measured again in the task that changes the
  layout, so there is no such frame.

- **The Dragons' parallel printer: BUSY, and one byte per strobe.** On the Dragon 64, 200, 200-E, Tano and 64 Plus,
  PIA1 PB0 followed the 6551's RS-232 line, idle high, so a program waiting for the printer's BUSY to go low hung there.
  PB0 is the printer's BUSY on every Dragon (the Dragon 64 schematic wires it to the printer port alone; "Inside the
  Dragon", section 8.4.2), and CLOADM's printer is always attached and ready, so it reads 0. And every write to PIA1 port A with the
  strobe (PA1) high printed a byte, so sound and cassette output written with that bit set came out on the printer; a
  byte is now taken once per strobe pulse, as PA1 rises, and a reset no longer prints a stray $FF. The 6551 receives as
  before.
  MAME 0.264 does neither, so its rules stay under `config.mameCompat` for the lockstep comparisons
  (`docs/verification.md`, "Deviations from MAME").

- **A shared program, postcard or source asks before it switches.** A program, LIZA postcard or program with its
  source shared by a short or a long link opened on the sender's machine even when something on screen would be lost: a key typed while the
  link's payload was in flight, a BASIC session beside the chat, a disk or tape in a drive, or work on a machine
  switched to while the link was fetched. Each now goes through the same `Session.switchLoses` test and question a
  shared moment does, asked of the machine on screen when the payload arrives: on a first visit, with nothing of the
  person's, it still opens directly; with their work there, the switch asks first and holds the focus on **Switch**
  (a key answers the question rather than typing into the machine), and a question already open is replaced by the
  link's own. What counts as the person's now says what it includes: their input **or Claude's in-page actions on
  their behalf** (`type_text`, `poke`, `assemble_and_load`, `press_break`), not only their own keys and POKEs.
  **Cancel** leaves the machine and your work as they were, and gives a long link back to the address, so a reload
  offers it again (a short link has nothing to put back).

### 0.4.0

#### Added

- **Share a program with its source.** The Assembler's **Share…** (after a successful assemble) opens the Share screen on
  "Share your program and its source": the link holds the source (64 KB at most), its name, the machine and the CRC-32
  of what it built to, never the built bytes. Whoever opens it gets a fresh machine, the source in the Assembler and a
  card with **Run** and **Show source**; nothing runs until Run, which builds it and starts it only if it builds to the
  same CRC ("This source builds differently in this CLOADM, so it won't run here. The code is in the Assembler to
  read." otherwise). A build holding bytes of your ROMs is not shared. A new link kind: a long link's byte 0 = 4 and a
  short link's sealed kind 4, with golden fixtures; the short-link Worker names it ("A program and its source for the
  Dragon 64").
- **The BASIC program in memory as a tape.** Share's program mode, under "More ways to share", has **Download .CAS**
  and **Download .WAV** beside Download .bas (and the command box "Save program as .CAS/.WAV"): the program as CSAVE
  writes it (one tokenised BASIC file), as `NAME.CAS` on a Dragon or CoCo, `NAME.C10` on the MC-10 family, and that tape
  as a WAV for a real machine's cassette port. "Name on tape" (8 at most, upper case letters and digits) starts as the
  loaded file's name, cleaned, else PROGRAM; the note says which BASIC it is for. A program holding bytes of your ROMs
  is not saved ("Not saved: the program contains bytes of your ROMs."). `Session.programTape(name, { wav })`.
- **Send a chat with LIZA as a postcard.** While LIZA runs (and just after its goodbye), the Share screen offers "Your
  chat with LIZA · N lines · Send it as a postcard instead": the link holds only the lines typed (the last 20), and
  whoever opens it gets LIZA started afresh with a card, "A postcard from LIZA · N lines", **Replay** (about 25
  characters a second; a key skips) and **Skip to the end**, then "Your turn: type to LIZA." LIZA is deterministic, so
  the replay gives the same answers; the Share screen's picture (and **Save picture**, `liza-postcard.png`) is the
  postcard replayed off-screen from its own link. After BYE or BREAK, one note offers it ("Send this chat as a
  postcard…"; a toast on a phone). A new link kind: a long link's byte 0 = 3 and a short link's sealed kind 3 (both
  reserved by the 0.3 freeze), with golden fixtures; the short-link Worker names it on its arrival page ("A postcard
  from LIZA on a Dragon 64") and refuses a postcard with a picture. Never for the Claude chat; no ROMs on either side.
- **The agent skill comes with CLOADM's MCP servers.** `node cli/cloadm.js --mcp` and the connector at
  `https://mcp.cloadm.dev/mcp` serve `skills/cloadm/` over the MCP extension Skills over MCP
  (`io.modelcontextprotocol/skills`): declared in `server/discover` (protocol `2026-07-28`), with `skills/list` (the
  frontmatter and a manifest of every file's size and sha-256), `skills/get` and `resources/read` giving the files byte
  for byte, from one transport-neutral module (`js/mcp/skills.js`) fed from the skill folder itself
  (`cli/skill-files.js`; `connector/build.js` copies the files into the Worker's views). A client that adds the server
  or the connector, such as Claude Code 2.1.331 or later, gets the skill without the plugin, and it changes with the
  server. On the handshake revisions (`initialize`) the extension is declared only to a client that declares it, so
  clients that don't ask see the same handshake, tools and resources (the stateless connector still answers
  `skills/list` and `skills/get` to any client that calls them). The connector now also speaks `2026-07-28` (stateless, its HTTP headers
  checked against the body). `--no-skills` serves no skill; the plugin's own local server uses it, since the plugin
  ships the skill. `tests/mcp-skills.test.js`; docs/mcp.md, "The agent skill over MCP".
- **Old TV warm-up,** a Display checkbox, off by default and kept with the exported settings (no link sets it): "A
  one-second warm-up when the machine is switched on. Never on shared links, with Reduce motion, or when the picture runs
  slow." At the page's start, Switch off and on, and a machine switch, in the CRT view only, the page draws over the
  screen for 1.0 s: a dot that becomes a horizontal line (0-150 ms), the line opening to full height over-bright
  (150-450 ms), then the real picture fading from 40% to 100% (450-1000 ms); no noise, no roll, no hum. Never on a visit
  from a share link (`#z=`, `#l=`) or a program page's start link (`start=liza`, `2048`, `minesweeper`, `wyrmfire`),
  while the arrival card is up, with `?demo=1` or `?embed=1`, with Reduce motion or Save data, or when the picture ran
  below 45 fps over the last 2 s. The machine is untouched: keys go to it through the overlay, its frames (and so share
  cards, GIFs and screenshots) never hold it, and the regression hashes are unchanged (`js/video/warmup.js`,
  `js/ui/warmup.js`; `tests/warmup.test.js` and the browser check's `warmup` group).

- **Suggest questions with Claude,** an opt-in setting directly under Claude features (Settings → Machine), off by
  default and kept with the exported settings: "When you open an empty chat, sends the screen's text to Claude to
  suggest questions. Uses your API key." Hidden while Claude features is Off; without a key it shows, disabled, with
  "Needs your API key". On, opening Ask Claude on an empty chat sends ONE request to Claude Haiku (150 tokens) with only
  the machine's name and the screen's text; the page's own questions show at once and a valid answer (1-3 questions of
  at most 60 characters) within 3 s replaces them under "Suggested by Claude", otherwise they stay. At most one
  request per distinct screen and one per 30 s; never from the line under the screen, never on a graphics screen,
  never while your own WAD's level is loaded. A tap
  fills the message box and sends nothing. While it is on, the Claude features note and the panel's what-is-sent line
  say what an empty chat sends (`js/claude/suggest.js`; `tests/claude-suggest.test.js` and the browser check's
  `askSuggest` group).

- **WYRMFIRE from the welcome menu, on every model.** On the Dragon and CoCo, 5 PLAY A GAME now lists 3 WYRMFIRE (DRAGON 64)
  ("PRESS 1, 2, 3 OR 0"); on the MC-10 and Alice the menu has 5 PLAY WYRMFIRE (DRAGON 64), the carry-on line moves to 6 and
  the prompt reads PRESS 1 TO 5 (1 TO 6 with a carry-on). On the Dragon 64 it starts at once; anywhere else CLOADM switches to
  the Dragon 64 without the switch question (the menu loses nothing) and says "WYRMFIRE runs on the Dragon 64, so CLOADM
  switched to it." Always the Freedoom level; the download, offline and failure cases are the strip's, and offline with
  nothing kept the menu stays. The menu's new choice is the event `welcome:wyrmfire`.
- **A better touch pad for WYRMFIRE.** Pad mode on a phone or tablet has an 8-way thumb stick that presses the arrow keys
  (nothing within a 20% dead zone), FIRE (Space) and USE (E), and a row with STRAFE ◀ ▶ (Z, X) and WEAPON 1 2 3. The stick and
  each button take their own finger. Sideways the stick is left of the screen and the buttons right; upright they are under the
  screen, with the one-time hint "Turn sideways for a bigger view." The switch is Keys | Pad (no Stick: the game reads the
  keyboard), and the choice is kept for WYRMFIRE on the Dragon 64.
- **WYRMFIRE on a phone held upright gets the whole width.** While it plays, the card under the screen is one line,
  "WYRMFIRE · Freedoom level (BSD) · Details" (or "your <file>" with your own WAD), and Details opens the whole card,
  unchanged, as a sheet (✕, a tap outside or Esc closes it). The screen takes the page's width; where the height is short the
  pad's keys shrink to 44 px first. No key label is cut short (ENTER shows ↵ where the word cannot fit). Sideways and on a
  desktop nothing changes.

#### Changed

- **The ROM requirement is said once**, by the Welcome menu's "3 ADD YOUR ROMS FOR BASIC". Elsewhere adding ROMs is a
  plain action: the app bar's button reads **Add ROMs…** (it was the orange "No BASIC · Add ROMs"), styled as Share and
  named "Add ROMs for BASIC" (its visible words in its name); a phone's Menu item reads **Add ROMs…** (it was "Add
  ROMs (BASIC needs them)"), and neither it nor Menu wears an orange dot. The first visit's side card is the machine question alone ("Running with no
  ROMs." is gone), and goes once answered or dismissed; the machine menu drops its "No ROMs yet:" line. Orange is left
  for a real fault, a socket holding a file it does not recognise. The browser check's `romOnce` group holds this at
  four sizes on the Dragon 64, the CoCo 3 and the MC-10, in every ROM state, the chat screen and `?embed=1`.
- **WYRMFIRE is re-pinned to 2f47134,** whose engine counts the level clock from the PAL field-sync interrupt and shows TIME
  on the end screen again. Only the engine changed (`wyrmfire.bin`, SHA-256 2094d081, 10,432 bytes); the converter, the
  licence and the Freedoom level disks are byte for byte the previous pin's (`js/wyrmfire/pin.js`, rebuilt with
  `tools/wyrmfire-vendor.js`).
- **The side-panel connector checks `Origin`,** as the MCP Streamable HTTP transport requires: a request from a browser whose
  `Origin` is not claude.ai, claude.com or the connector's own gets 403. Requests with no `Origin` (Claude's servers, Claude Code,
  command-line clients) are served as before (`docs/deploy-connector.md`, "Origin").
- **README and the MCP guide say how to update the plugin.** In Claude Code, new versions arrive by themselves when auto-update
  is on for the marketplace (off by default for a third-party marketplace); to get one at once, Update marketplace (or
  `claude plugin update`) and `/reload-plugins`. claude.ai and the desktop app don't pick up a new version on their own: remove the
  CLOADM marketplace, add it again and Connect *CLOADM side panel* again.

- **A moment on your own ROMs says so in one plain sentence on the Share screen.** The two orange ROM lines became one line in
  normal text, "This link holds none of your ROMs. Whoever opens it needs their own Dragon 64 ROMs." (named by the machine, not
  by its ROM slots; "Needs your Dragon 64 ROMs to open." where space is short), the orange note under the buttons became the
  plain "Copy link gives a long link: short links are only for moments that run without ROMs.", and the picture's caption always reads
  "This moment · Dragon 64", with ROMs or without. A moment on a cartridge says "This link holds none of your cartridge. Whoever opens it needs the same
  cartridge: <its file name>." (with ROMs too: "…none of your ROMs or your cartridge… their own Dragon 64 ROMs and the same cartridge: …"),
  also in normal text, and the note under Copy link is the same plain sentence for it ("…without a cartridge.", or "…without ROMs
  or a cartridge." with both), never the orange refusal. A moment that runs without ROMs, and the cases where nothing can be shared, read as before.


- **LIZA, the colour demo, 2048 and Minesweeper always start on the built-in firmware, without your ROMs,** even when you
  have added ROMs for that model (the welcome menu always did). Your ROMs stay stored and untouched, nothing is left behind
  for later boots, and BASIC starts on them as before (the welcome menu's option 3, or a reload). A moment of one of these
  programs then holds no code of your ROMs, so Share gives a short link anyone can open; leaving a game with BREAK goes to
  the welcome menu instead of back to BASIC. Starting a program restarts the machine, so a BASIC program in memory is not kept: picking a
  program from the Programs list asks first when there is one ("Starting LIZA restarts the Dragon 64, and the BASIC program in memory
  (3 lines) will be lost."; the welcome menu's keys do not ask), and with your ROMs stored the status line says "LIZA loaded · runs
  without ROMs; yours are untouched". Only the page does this: the MCP `load` tool and the CLI's `--program` start the program on
  the machine as it is, as before.

#### Fixed

- **Three layout slips.** On a phone held upright with no API key saved, Ask Claude's opening sentence ("Claude reads only
  this emulated Dragon 64 …") was hidden under the key form; the sheet now scrolls, the sentence first and the form under it.
  Held sideways, the "Tap for sound" chip lies inside the monitor's lower bezel, clear of the screen's green focus border
  and of the keys' bar under it (it hung 9 px below the monitor), and a window under 300 px high, where the picture fills
  the monitor, shows no chip, as upright (the first tap anywhere still starts the sound). And a toast held sideways with the touch
  keys round the screen no longer covers a key or a Pad button: it lies over the top of the picture, in compact type, the
  action inline at the end of its last line with a 44 px tap area, at most two lines (and 40 px, and 22% of the picture). One that
  does not fit is never cut silently: with the letter keys showing it docks over them (full text, a key under it still types),
  and with the Pad or the stick it is clamped to two lines ending "… More", a tap opening it in place with its time paused.
  Where a key stands over the picture's top edge the toast narrows to the free span between keys (at least 200 px), and
  takes the picture's bottom edge, clamped first, only when there is none. A game's start toast is one short line there,
  "2048: tap a key to play" (the BREAK hint stays on upright phones). The browser check's `layoutBugs` group measures each.
- **Screen text follows a text page a program moves.** On the Dragon and CoCo 1/2, the ROM self-test's screen and the
  welcome menu's taps now read the page the SAM's display offset shows (as `screen_text`, `Session.screenText` and the
  screen's text alternative already did), and every reader reads text only in the VDG's alphanumeric /
  semigraphics-4 mode: with PIA1 PB4 high, the MC6847's INT/EXT (semigraphics-6 and external characters),
  `screen_text` declines, as for a graphics mode (not on the CoCo 2B, whose MC6847T1 takes PB4 as GM0, its lowercase
  enable, nor on the Dragon 200-E, where PB4 picks the character bank). New firmware `movedtext.asm` moves the
  page to `$0E00` and `$1C00`; `run.js <profile> --video --movedtext` compares its pictures with MAME.

- **WYRMFIRE's toasts are no longer lost.** Starting it from the welcome menu on another machine raised the switch toast, the keys
  toast and, on an upright phone, the turn-sideways hint at once, and each replaced the one before; now they show in turn:
  the switch, the keys, then the hint.
- **A phone's Disks and Cartridge chips no longer cut their value short.** They say "1 disk" / "2 disks" and the cartridge's short
  name ("Dragon FDC"); the full names stay in the chip's sheet and its label.
- **WYRMFIRE's one-line card no longer ends in a dangling "·"** before Details.

- **A shared moment opens directly on a first visit.** A short link (or a long one) to a moment made on another model
  than the page starts on (a CoCo 2 or an MC-10 moment, opened in a browser that had never been to CLOADM) landed on the
  Dragon 64's welcome menu with "Switching to CoCo 1/2 (64K) resets the Dragon 64. The running program will be lost.",
  and the moment opened only after **Switch**. A link's moment now switches without asking when the machine on screen
  holds nothing of yours: no key, typed line, load, assembled program or POKE of yours reached it (or your BASIC
  session beside the chat) and nothing would come out of it (`Session.switchLoses`; a key typed in an embed now counts
  too). With your work there, or a switch question already open, the question still asks first. (After a link opens, the address bar
  shows `/play/` on purpose: the fragment that held the moment, and a short link's key, is removed.)

### 0.3.1

#### Fixed

- **`cloadm --type` no longer loses keys on a busy BASIC.** With ROMs it typed at a fixed rate, so lines typed back to back into
  a BASIC busy storing the line before lost the first key of the next (typing a listing, line 200 became line 0). It now types as
  Claude's `type_text` does, holding each key until the machine has read it and waiting for the machine to read the keyboard again
  after an ENTER; a machine that stops reading fails the step `keys-not-taken`, saying how many keys it took. The built-in firmware
  (no ROMs) is typed to as before.
- **A stored-files change from another tab that this tab could not read is no longer lost without a word.** When another tab
  changed the ROMs or the recent list and reading the change failed, this tab swallowed the error and kept its old lists until
  the next change. It now reads again once, and if that fails too it says so ("Another tab changed your stored files, and this tab
  could not read the change (…). Reload to see it.").

### 0.3.0

#### Added

- **Ask Claude suggests three questions for what is on the machine,** on the line under the screen while the panel is
  closed (whole questions only, a note there taking the line; none on a phone) and in its empty chat while it is open
  (never both), in place of the fixed "Explain this error" and "Help with my program" openers. They fit the moment: the Debugger's stop, a visit that just arrived from a link, WYRMFIRE, the welcome menu (without and with
  ROMs), LIZA, 2048, Minesweeper, the colour demo, a machine-code program of yours, BASIC with a program, empty or
  running one, else a general set. They are read from the Session's and the machine's state (`js/claude/prompts.js`,
  tested in Node), never from pixels or a model. With a key a tap fills the message box (opening the panel from under the machine) and sends
  nothing; without one they sit under "You could ask, once Claude is connected:" ("Once Claude is connected:" on the line under the
  screen), and a tap offers **I have an API key** (the question
  fills the box once the key is saved) or **I use Claude →** (the question is copied). They follow the machine half a
  second after it changes while the chat and the box are empty, hold still while you type, press or have one
  selected, are announced as "Suggestions updated", and go after the first message. With Claude features Off, or the
  chat not offered (an embed), there are none.
- **WYRMFIRE's credits screen, and Freedoom's notice on the level disk.** WYRMFIRE is re-pinned to a commit
  (775ec6c) whose engine shows a credits screen: **C** on the title shows the level disk's own credit lines and the
  engine's, "LEVEL DATA: FREEDOOM (BSD)", "MODIFIED FOR THE DRAGON 64", "WYRMFIRE  GPL-3.0" and "NOT AFFILIATED
  WITH ID SOFTWARE"; Enter continues. The level disk now carries a CREDITS.TXT and the converter writes those first
  two lines into its asset block, so a disk made from the person's own WAD says "LEVEL DATA: YOUR OWN WAD" instead.
  The engine and the disk are rebuilt at the pin (`js/wyrmfire/pin.js`; every SHA-256 in it moved for the engine,
  the converter and both disks). `tests/wyrmfire-credits.test.js` boots the game, opens the screen and decodes the
  rendered page with the engine's own glyph table (generated by `tools/wyrmfire-vendor.js`), and patches the shipped
  engine's trademark line to prove the check reads what the engine drew.
- **The share-link formats are frozen.** Links and snapshots in people's hands keep opening from now on (AGENTS.md,
  rule 7): `SNAPSHOT_OLDEST` never rises (a change to the meaning of state ships a converter from every older version), no
  link or envelope decoder is ever dropped, and a long link's byte 0 is 1 for a moment, 2 for a BASIC program, 3 to 31
  reserved. Golden links of every format version are committed (`tests/fixtures/links/`, written once by
  `tools/gen-link-fixtures.js`); `tests/link-freeze.test.js` opens each in a fresh session and checks the screen and
  memory (a moment on the built-in firmware) or the listing (a program, on our stand-in BASIC), and fails if a fixture's
  bytes change.
- **A short link's sealed object has a version and a kind.** The stored object is now `[1][kind][IV][ciphertext+tag]`:
  version 1, and the kind (1 a moment, 2 a BASIC program) in the clear, both authenticated by AES-GCM as additional data.
  A page refuses a later version, or a later kind (3 to 31) under version 1, as "made by a newer CLOADM". The upload to the short-link Worker is body version 2
  (version 1, a sealed object without its header, was never deployed and is refused). The Worker keeps the kind and its
  arrival page names what the link opens: "A BASIC program for the Dragon 64" for a program instead of "A moment on a
  Dragon 64", with the article the machine's name takes ("A moment on an MC-10"); a program's link takes no picture. **The Worker changed and must be redeployed** (docs/shortlink-deploy.md).
- **Claude features: On / Off** (Settings → Machine), On by default. Off hides the Ask button, the command box's Claude
  rows and "Ask Claude" row, and the Programs row "Chat with Claude"; the welcome menu's firmware item stays. Kept,
  and in the settings export (`tests/claude-features.test.js`, the browser check's `settings` group). Off closes every
  door, not only the visible ones: the example questions under the machine don't show, every
  turn-starter in `js/ui/claude.js` (the panel, the full chat, "What is this code doing?", and the ask itself) refuses,
  `?app=claude` and the embed chip's tab say "Claude features are off (Settings → Machine)." instead of opening the
  chat, and turning Off stops a running turn. The browser check puts "?SN ERROR" on the screen with a key saved and
  Off, tries the doors, and counts zero requests to the API.
- **Ask Claude says what is sent, and when**, above its input: "Nothing is sent until you ask. Then your question,
  the machine's facts and the chat so far go to Anthropic with your key (or your Claude account in the plugin), and
  Claude can read the screen and any memory (ROM areas included) without asking. Only changes to the machine ask you
  first." `tests/claude-features.test.js` checks it against the code: nothing is fetched before asking; the
  question, the brief and the conversation go in the request; Claude's screen and memory reads run with no card and
  go to the same API; an acting tool asks first.
- **`?record=1`** for recording a video: no page chrome, the picture integer-scaled in a fixed 4:3 frame, or 16:9
  with the picture pillarboxed with `&aspect=16:9` (`js/ui/record.js`; the browser check's `url` group).
- **Known differences from MAME** at `/deviations/`: docs/verification.md's "Deviations from MAME", generated by
  `tools/gen-deviations.js` (`tests/deviations.test.js` checks they match), linked from the FAQ's accuracy answer.
- **FAQ and About pages.** `/faq/` answers what CLOADM is, which machines it runs, why there are no ROMs and what
  runs without them, how to add yours, where the firmware comes from, how accurate it is (the MAME comparison,
  linking the verification notes and the deviations), privacy, what a share link holds, whether Claude is needed (the
  Off switch, where the key goes), whether it is a business, offline use and installing, whether AI was used,
  whether WYRMFIRE is Doom and how to report a bug, each in under 80 words; `/about/` has the maker's line, what it
  is, the credits (with the Freedoom credit: BSD 3-Clause, linking its licence), the licence, a trademark notice
  (`#trademarks`, linked as "Trademarks" from every page's footer and the settings drawer) and the version with the bug
  report. The same trademark wording replaces "DOOM is a trademark of id Software LLC." everywhere: Help, Credits and
  CREDITS.md, the WYRMFIRE privacy line, docs/using.md, SOURCE.txt and the Freedoom folder's README. Both are kept for offline
  use and linked from Help and the settings drawer's credits line (`tests/site-pages.test.js`; the browser check's
  `reading`, `nav` and `pwa` groups).
- **Every page says who CLOADM is not.** "Not affiliated with Tandy, Dragon Data, Microsoft, id Software or the
  Freedoom project." is in the footer of every served page (the landing page's shorter line replaced) and, on the
  emulator, in the settings drawer's credits, never over the screen.
- **The ROM line in Share.** With ROMs in use, the Share screen says "This link holds no part of your ROMs. Whoever
  opens it needs their own: <needs>." above the needs line, and only then (`tests/share-text.test.js`).
- **Copy as text for a forum.** Between "More ways to share" and "Embed in a web page" on the Share screen: a link with a
  one-line description, as BBCode and as Markdown, text only, with the hint to attach the GIF from Save GIF. It never
  uploads: the short link once Copy link has made one, otherwise an untouched program's page, otherwise the long link
  (the browser check: zero requests to s.cloadm.dev before a Copy-link tap, the short link after it).
- **Save GIF** on the Share screen, first in "More ways to share"'s save row: 6 seconds of the machine's own frames at true pixels scaled 2x,
  no CRT look, looping. Each frame after the first holds only what changed, so typing makes about 11 KB and a moving
  sprite about 50 KB; a whole screen moving every frame is the worst case, about 1.3 MB. The encoder is plain JS in
  `js/media/gif.js` (moved from `tools/gif.js`, which tools/capture-gif.js now imports from there), with a comment
  extension and part-frames (`tests/gif.test.js`: a hand-built file byte for byte, round trips through an independent
  decoder). WYRMFIRE's rules hold for the GIF as for the picture and the clip: off, with
  its reason beside it, for a level converted from your own WAD; a GIF of the Freedoom level carries "-freedoom" in its
  name and "Level: Freedoom (BSD)" in its comment.
- **Copy bug report** in the command box and Help (`play/#bug-report`). It shows the report before copying it: the
  version and commit, the machine and its options, the browser, the loaded file's name and SHA-256 and, only when
  ticked, a ROM-free snapshot link. It never holds the Claude key, a WAD, ROM bytes or ROM file names (ROMs appear as
  CRCs only): `tests/bugreport.test.js` plants each one and looks for it.
- **The version stamp** "v<version> · <commit>" in Help, About and the settings drawer's credits line (`js/version.js`).
  The version is CHANGELOG.md's "Next version" (`node tools/version.js --write`); the commit is written by the Pages
  deploy into the copy it publishes (`tools/version.js --stamp`), as a file can't hold its own commit and the site has
  no build step. A copy served straight from the repository says "unstamped" (`tests/version.test.js`).
- **Every menu, sheet and view is checked for words run together.** A new `menuWords` group of the browser check opens
  the app bar (at 1440 and 900 px and on a phone), the machine menu, the drive menu, the command palette, the views behind
  the app bar (Library, Debugger, Share, Add ROMs), each tab of the settings drawer and of a phone's Settings sheet with
  their disclosures open, the keys' Menu, and each phone sheet. It fails on a label whose letters run into a capital
  inside one word ("InstallCLOADM…"; only GitHub and CoCo are written that way), on words the layout draws without
  their space, and on a check that finds no label to read. The Install label's own fix (the space kept where the Menu
  lays its items out) came before 0.2.0; this holds it, and every other label, to it.
- **Share your program.** With a BASIC program in memory, the Share screen shows a card above Copy link: "Your BASIC
  program · N lines · Share the program instead". The moment stays the default; the switch shares only the program's
  text: the heading "Share your program", the first lines LIST shows in the machine's own font ("What they'll see first ·
  LIST"), and "Share the whole moment instead" back. The short link holds only the text, sealed, with no preview picture
  (and works with your ROMs in); the long link carries it. More ways to share: "Copy as text for a forum" (a Markdown code fence or
  [code], then the link), "Download .bas" and the long link. A program over load_basic's limit or with a byte that
  wouldn't type back the same says "This program can't be shared as text: share the whole moment instead." Opening one
  gives a fresh machine of the sender's model with the program loaded as load_basic loads it and listed, not run ("Someone
  sent you a BASIC program (N lines). It's listed below; type RUN to start it."); without its BASIC ROM, the listing as
  text with Add ROMs and Copy the listing, then loaded and listed once the ROMs are in. The link is a new payload in the
  existing formats: `#z=` with byte 0 = 2 (deflate-raw JSON `{ format: 'cloadm-basic', version: 1, machine, config,
  text }`), and the same bytes sealed in a short link (docs/automation.md, "Share links"). `Session.sharedProgram`,
  `programLink`, `programShortLink`, `readProgramLink`, `openSharedProgram`; `tests/basic-share.test.js` and the browser
  check's `basicShare` group, on our stand-in BASIC (`tests/fixtures/basic-standin.js`).
- **The arrival card.** A shared moment opened from a long link (`#z=`) or a short link arrives with a card docked at the
  foot of the screen, the machine running above it: "Someone sent you this &lt;machine&gt;, exactly as they left it.
  It's running now. It's your copy: nothing you do changes theirs." **Start from the beginning** starts the bundled
  program the moment is of from its beginning, or power cycles the same machine; **Send it back** opens the Share screen
  on the recipient's moment, exactly as Share does (nothing is uploaded until Copy). A short link's card ends with
  **Report this link**, which opens the short-link Worker's new report page, `GET https://s.cloadm.dev/api/report/<id>`
  (the arrival page's Report mailto, or "Reporting isn't set up for this server."; no key, no bucket read; the Worker
  must be redeployed for it). It covers at most 40% of the screen, never takes the focus, and goes at the first key, a load or
  a switch. A short link's moment arrives as quietly as a long link's (no no-ROM card or "No BASIC" pill beside the
  card). Program pages show no card. The state is the Session's `arrivedFromLink`, cleared with an `'arrival'` event,
  for prompts that depend on the screen. Snapshots of a bundled program record it (`program`; `Session.momentProgram`),
  and a moment opened from one keeps it until something else runs, so Send it back, a re-share or a slot taken after
  arriving still start that program from its beginning.
- **Start over on the snapshot toast.** "Snapshot opened: …" offers **Start over**: the moment's program from its
  beginning, or a power cycle into the same machine.
- **One link on the Share screen.** The screen now offers one **Copy link** (+ **Share…**). A bundled program nobody has
  touched since it started (2048, LIZA, Minesweeper) gives its program page instead — nothing is uploaded, and the line
  under the picture says "Opens 2048 from the start, for anyone." once (the ROM line is not shown then: a program page never needs ROMs); played, the primary shares the moment, and "More
  ways to share" adds **Link to &lt;program&gt; from the start**. A tap that tries a
  short link and can't make one (offline, a refusal, the server) copies the long link with the reason in view; a
  clipboard the browser refuses leaves the link shown and selected. **More ways to share** holds the long link, its Copy,
  and **Always use long links (nothing leaves this device)**, remembered in the browser
  (`Session.untouchedBundledProgram`, `Session.touches`). A moment the page's guardrails keep out of a link at all
  switches Copy off, saying why once, inline.
- **What a link opens, said plainly.** The line under the Share picture reads "Opens a copy of this &lt;machine&gt;
  exactly as it is now: the screen, the program and everything in memory, including anything you typed. Changes you make
  later aren't in it." The picture's caption is one line, "What they'll see first · &lt;machine&gt;", or the program's
  page and machine when that is what the link opens. It never wraps: the machine name ends in "…" if it must, and the
  prefix is never cut.
- **Shorter long links.** The Share screen's long link (and "Ask Claude ↗") now carries the moment after `#z=`: a version
  byte, then deflate-raw of the snapshot as a JSON skeleton plus its raw byte arrays, without the rendered picture
  (drawn again on the first frame after opening). LIZA's link goes from about 8,400 to 4,900 characters, 2048's from
  11,900 to 7,900. `.cloadm` files are unchanged.
- **Short links.** The Share screen's **Copy link** makes `https://s.cloadm.dev/<id>#<key>` (about 50 characters) on the
  tap, copies it and shows its field with a QR toggle. The moment is sealed with AES-GCM in the browser and only the
  sealed bytes are stored; the key is the part after `#`, which never reaches the server. "Show a preview picture"
  (public; on by default) adds a 1200x630 card (the share card that **Save picture** saves). "Delete this link" removes it. Only for moments without ROMs, cartridges
  or NitrOS-9, and only online; where it can't be made the same tap copies the long link instead, and the note says
  why. The long link is headed "Long link (works offline; nothing is uploaded)". The server is a Cloudflare Worker in
  `shortlink/` (not deployed from here:
  `docs/shortlink-deploy.md`): links don't expire; size caps, a picture check down to every pixel, per-address, per-minute and daily limits, a kill switch,
  removal by id, "Report this link", and totals only at `s.cloadm.dev/stats/` (no addresses kept, no pings or beacons: opens are counted once a day from
  Cloudflare's analytics by the Worker's Cron Trigger; program starts are not counted).
- **Save picture and Save clip beside Copy link.** On a desktop the Share screen's **Save picture** and **Save clip**
  sit next to Copy link; on a phone, upright or sideways, they stay under "More ways to share". **Save picture** saves
  the share card: the picture at the machine's true pixels in a CRT monitor, the program's or machine's name beside it
  and "cloadm.dev" on it, a 1200x630 PNG (`js/video/bezel.js` `shareCardPicture` / `renderShareCard`,
  `Session.sharePicture`, `Session.shareCardName`). A short link's preview picture is the same card, at 16 colours or
  fewer (`Session.previewPicture`). "Save clip" names its length and format in its tooltip.
- **The Share screen on a phone held sideways.** At most 420px tall in landscape (653x280, 568x320, 667x375, 844x390):
  the picture on the left (at most 40% of the width, 30% under 300px of height, its caption one line under it), and a
  right column that scrolls on its own: the heading, Copy link (+ Share…), the ROM line in one line ("Needs your
  &lt;machine&gt; ROMs to open." / "Runs without ROMs.", the full sentence as its tooltip and for screen readers), the
  short link's note, the picture switch, the link a tap made with its QR, the note, then "More ways to share" and "Embed
  in a web page". The toast sits under the picture there. After any tap, the field the tap made is scrolled into view and
  focused.

- **Program pages.** cloadm.dev/2048/, /liza/ and /minesweeper/ each have their own link preview (title, description
  and a 1200x630 picture of the program on the built-in firmware, made by `tools/program-cards.js`), a Play button, and
  go straight to the start link `/play/?start=<program>`. They work offline like the rest of the site. One entry in
  `js/program-pages.js` makes a page; `Session.programPageUrl(id, base)` gives its address.

- **"This program needs BASIC".** A program you load on a machine without its BASIC ROM that calls a BASIC routine
  (the built-in firmware has only POLCAT and CHROUT) now gets a card at the foot of the screen, the first time it does:
  "*file* needs the *machine*'s BASIC ROM, which isn't added yet. It tried to use BASIC, and there's nothing there yet,
  so the screen fills with junk.", with **Add ROMs**, **Dismiss** and the address and frame under **Details**. It covers
  at most about 40% of the screen and the machine keeps running. With the ROMs added it becomes "ROMs added." with
  **Run *file* again with ROMs** (a switch off and on, then the same load); dismissed, a toast offers that instead. It
  fires on the first instruction fetched from BASIC's ROM space at an address the firmware does not implement (the
  firmware now exports what it implements: `stubRom`'s `implemented`, each family's `basicRomAt`), once per load,
  cleared by a reset, and never for the bundled programs, the all-RAM map, CoCo 3 RAM mode, a cartridge's space with a
  cartridge in, a machine with BASIC, WYRMFIRE, or while the Debugger is stopped or stepping (`Debugger.commanding`). Tested in
  `tests/needs-basic.test.js` and the browser check's new `needsBasic` group. The detector is the Session's
  `needsBasic` (Run again is `needsBasic.runAgain()`); the side panel runs it too, and shows no card.

- **A quieter desktop app bar.** Its links are **Programs…** (the Media tab's programs, now at every width),
  **Library** and **More ▾**, which lists Debugger, Commands…, Help, GitHub and **Install CLOADM…** (only while the
  page can be installed). Install has the one label, "Install CLOADM…", everywhere: More ▾, a phone's Menu and the
  touch keys' Menu. The running speed is the green dot alone, its words ("49 fps · 98%") its tooltip and its name;
  paused or stopped, the words show. A phone's and a touch screen's bar are unchanged. Checked in the browser check's
  `noRomChrome` group.

- **The colour demo says it runs without ROMs.** It clears the screen (the built-in firmware's banner goes) and prints
  "RUNS WITHOUT ROMS" and "ADD YOURS FOR BASIC", each centred on the 32 columns (`tests/demo-text.test.js`).

- **WYRMFIRE, a 3D game for the Dragon 64, with the Freedoom level.** [WYRMFIRE](https://github.com/yaniv-golan/wyrmfire)
  (GPL-3.0-or-later) plays a Doom-format level from a disk. Its engine and converter are vendored byte for byte in
  `examples/wyrmfire/` at one pinned commit (`js/wyrmfire/pin.js`, the one place to update; `tools/wyrmfire-vendor.js`
  copies them and rebuilds the level), with the GPL text and the source link; the level disk is map E1M1 of Freedoom
  0.13.0 (BSD-3-Clause), converted by WYRMFIRE's converter from Freedoom's release at its pinned SHA-256, served with
  Freedoom's licence and credits. `tests/wyrmfire-files.test.js` holds every file to the pin's hashes. It starts from
  **Programs** ("Runs without ROMs": WYRMFIRE, "A 3D game for the Dragon 64 · Freedoom level", "GPL · Freedoom level
  (BSD)"), Ctrl+K's **WYRMFIRE** (doom, game, 3d, freedoom) and `?start=wyrmfire`, which opens the Dragon 64 (with
  `machine=` another model or `app=claude` it is an error on the status line). From the page, on another machine or
  with a program running, the switch question asks first ("Switching to Dragon 64 to play WYRMFIRE resets the …").
  The engine and level are fetched before the switch, the machine running on, in a strip under the screen
  ("WYRMFIRE · Getting the game… 42%", Cancel, then "Starting…"; straight to Starting… once kept offline); offline and
  not kept, or a failed download, says so with Try again and leaves the machine alone; a tab in the background waits.
  It runs on the Dragon 64 without ROMs, with the DragonDOS controller without its ROM (a disk ROM of yours is neither
  used nor touched); Dragon 64 ROMs of yours come back when it ends, at the next power-on or switch. A second WAD while
  one converts is not started, and Cancel stops the conversion. While it plays the strip shows "WYRMFIRE 0.1.0 · Source ↗ · Level from Freedoom ↗ · Not
  affiliated with id Software"; snapshots are off ("Snapshots are off while WYRMFIRE runs."); Share gives
  `?start=wyrmfire` ("Opens WYRMFIRE from the start, with the Freedoom level."); a Freedoom screenshot or clip carries
  "-freedoom" and "Level: Freedoom (BSD)". On a touch screen it opens on Pad with FIRE and USE as two big buttons, and
  upright suggests once "Turn sideways for a bigger view". In Share, the options that are off stay listed, each with its
  reason beside it. Help → WYRMFIRE links the GPL and Freedoom's licence, offers the Freedoom disk as `.vdk` and `.dsk`
  (JVC) with the engine (real hardware: "Untested on real hardware"), and says what it does and doesn't do, with its
  speed measured in CLOADM headless (6.4 pictures a second within a part of the level; about 1 s to load the next).
- **Your own DOOM WAD in WYRMFIRE, converted in the browser.** Have DOOM (the 1993 game)? The strip's **Use your
  DOOM1.WAD or DOOM.WAD…**, **Your ROMs → Your game files**, or a `.wad` dropped anywhere: the WAD is checked
  (`js/wyrmfire/wad-check.js`), converted by WYRMFIRE's converter in a worker (the only GPL code the page runs), and
  never uploaded or kept; only the converted level and the WAD's name are kept, in Your game files (Play, Remove), never
  in the Library, the recent list, the carry-on, a snapshot, a share link, a drive's Download, `insert_disk` or a
  settings export. Each refusal is said in the strip and a toast ("That isn't a WAD file.", the add-on, no E1M1, too
  big, too much for the Dragon's memory, and a browser that can't keep it). While that level is in a drive,
  `Session.romCodeIn()` says `userdata` (a mark on the machine, kept until it is switched off and on: taking the disk
  out, a Reset or a load keep it): Claude's `screenshot`, `screen_text`, `peek`, `disassemble`, `find_bytes`,
  `registers`, `step` and `run_frames`' screen and its `until` on memory or the `pc` (the page's chat, the side panel,
  every MCP host) and the embed API's `peek` and `screenText`
  refuse with "Claude can't look at the screen or memory while your own WAD is loaded: it's id Software's game data."
  (the chat's new code `user-data`), and Share's screenshot and clip are off. No id Software data is in CLOADM or its
  tests: they use synthetic WAD headers and the Freedoom level.

#### Changed

- **A toast never lies over the screen's picture.** One rule in `js/ui/feedback.js` above the others: on a desktop the
  toast docks under the tube; held sideways (the touch keys at both sides) it docks over the keys' side that covers none
  of Claude's Stops; upright a one-line toast goes over the app bar and a longer one under the BREAK/CLEAR strip, over
  the letter rows. A toast over the keys takes no taps but its own buttons: a key under it still types. The band under
  the screen's text now starts under the picture, never on it. The copy is unchanged. The browser check's new
  `toastOffScreen` group holds the toast's and the canvas's rects apart at 1280x800, 653x280 and 393x659, and the
  "Tap for sound" chip uncovered; `mobile` taps a key through a showing toast.
- **Add ROMs says at once when a file isn't a ROM image.** An error toast and a line under the drop zone: "fake.rom isn't
  a ROM image, so it wasn't added.", or for several "3 files weren't ROM images, so they weren't added. See What you
  dropped.", which brings the "What you dropped" card into view. Before, only that card, below the fold, said so. The
  browser check's new `romNotRom` group covers it at a desktop and a phone's size.
- **One line under the screen, on a computer.** It reads "Click or press a key for sound" until sound starts (the
  "No ROMs needed" is gone), then the one-time key hint, then, while the screen has the focus, "Typing goes to the machine · Tab leaves the screen", which
  retires once learned (one `Tab` out of the screen or 30 s of typing into it, remembered per browser and in no settings
  export); otherwise the line holds the Ask panel's example questions (none with Claude features Off). The
  bezel's focus pill no longer says the same thing a second time there (it stays on a touch screen, an embed and the
  phone's chat, and the chat's "Esc stops a reply" pill is unchanged). A touch screen shows no line, as before.
- **Menu never wears its dot while the "No BASIC · Add ROMs" pill shows.** The dot stands for the pill where the app
  bar has folded it into Menu; the browser check's new `noRomChrome` group sweeps 320 to 1600 px, with a mouse and on a
  touch screen, and fails on a width where both show.
- **A phone's snapshots are in Menu.** "Take snapshot" (into the first empty quick-save slot, else the one taken
  longest ago, with Undo) and "Restore snapshot…" (the slots list) sit under Share…. The slots' heading never stands
  alone: hidden until they are listed, and with none taken it says "No snapshots yet. Take one from Menu → Take
  snapshot."; the Library's Snapshots filter with none says the same.
- **Chat with Claude on a phone opens on the chat's screen.** With no key the key card and the BASIC session card fold
  into one line under it, "No API key yet · Add key…" (the on-screen keyboard stands aside until there is a key, so
  nothing covers it, upright or sideways), and the "type on the screen and press ENTER" toast waits for a key. A line typed with no key starts no turn: no "Thinking..." (the chat firmware reads a no-key flag, NOKEY, the page
  sets), and "[No API key yet: add one … Get one at console.anthropic.com.]" comes right after it. The BASIC session
  card says "No BASIC ROMs added, so BASIC programs won't run here. Claude can still read and change the machine's
  memory."
- **A first visit held sideways shows the two first steps.** At 653x280 with the touch keys, until a program has run or
  ROMs are added, "Open…" sits left of BREAK and "Add ROMs…" right of Menu (44 px each); after that they are Menu's
  and the app bar's again.
- **A phone's rows are taller.** On an upright phone Menu's rows, the Programs sheet's (the shelf, the Recent list)
  and the machine list's grow toward 52 px with the window's height (`--row-tap`, 44 px at the least), and Menu
  scrolls inside the window instead of running past it. A phone held sideways keeps its rows; every one stays
  reachable at 393x659, 375x548 and 653x280 (the browser check's `phone` group).

- **The plugin's servers are keyed *CLOADM side panel* and *CLOADM on this computer*.** The plugin format has no field
  for a server's display name (`mcpServers` is "keyed by name"), and Claude's plugin page and chat menu showed the old
  keys, `cloadm-panel` and `cloadm`. The keys are now the readable names (`claude plugin validate` accepts them, and
  Claude Code lists them); the servers' own `serverInfo.title` says the same words, and their `serverInfo.name` stays
  the stable id (`cloadm-panel`, `cloadm-files`). What claude.ai's plugin page and chat menu show for the new keys is
  not yet confirmed. Claude Code writes the spaces as underscores in tool names,
  `mcp__plugin_cloadm_CLOADM_on_this_computer__boot`; the longest, the panel's
  `mcp__plugin_cloadm_CLOADM_side_panel__open_emulator_inline`, is 58 characters, and `tests/plugin.test.js` holds
  every tool name to the API's 64. An allowlist rule that named `mcp__plugin_cloadm_cloadm__*` needs the new name.

#### Removed

- **The `#s=` long-link form.** A long link is `#z=` only (`Session.readSnapshotLink`, `js/ui/main.js`). A link made by
  v0.2.0 or earlier, which wrote the snapshot file itself after `#s=`, no longer opens: the page answers it with the
  same "This share link couldn't be read." refusal it gives any share-link hash no reader claims, and clears it from
  the address. `.cloadm` files are unchanged.

#### Fixed

- **The Dragon 64's (and the Dragon 200, 200-E, Tano, 64 Plus and Alpha's) serial port with nothing plugged in reads as MAME's does.** CTS, DSR and DCD idle high there (MAME's `dragon64`
  fits no RS-232 device), so the 6551's status register reads $60 (DSR and DCD set) and the transmit-empty bit never reads 1: a
  program that sends a byte with no device on the port waits, as it does under MAME. It read $10 before (TDRE
  only), as if a terminal were plugged in. A terminal, a loopback plug and the printer are unchanged.
- **Share works again after WYRMFIRE.** Sharing during WYRMFIRE, going back and sharing another moment threw on the ROM
  line, and the Share screen stayed blank. The WYRMFIRE capture now clears the line's text and leaves the line itself.
  "Save picture" does nothing before a moment has been captured, and the picture of a level from your own WAD is refused
  at the Session as well as on the page.
- **A snapshot's config is checked, not trusted.** A moment's machine and config (from a file, a slot or a link) must be
  the keys its model takes, each with one of its values, and a link's has `mameCompat` off; anything else is a damaged
  snapshot. A moment that switches the machine remembers only the model's own options as its config, never `mameCompat`
  or `hires` (before, a link could leave `mameCompat` on for later switches).
- **The Share picture fills its frame at 861x600 and 1024x640.** The preview and its colour stripe filled only about
  60% of the frame's width there; the frame now keeps the column's whole width at its short height.
- Copy link and Share… on a phone are 44px tall (they were 38).
- **The browser check no longer dies on a reset connection.** On Node 25 a `route.fetch` the OS reset in the short-link
  group was an unhandled rejection that ended the whole process, and every group after it. A route handler that fails
  is now a named FAIL and an aborted request, and a stray rejection anywhere is a FAIL in the group that was running
  (the run goes on and exits 1). The supported Node range, 22.12 or later, is in `docs/development.md`.
- **Add ROMs offers Files only on an iPhone.** Its file and folder pickers, the side panel's ROM picker and the Library's
  folder picker had no accept list, so iOS offered the Photo Library and the camera next to Files. They now carry one,
  as Open… does: the usual dump extensions (`.rom .bin .zip .ccc .dat .a .b .0 .1 .2` and the models' own `.ci24`, `.ic1` and
  the like) and `application/octet-stream`, one list in `js/roms.js` (`ROM_PICKER_ACCEPT`). The browser check lists every
  `input[type=file]` on the page and fails on one with no accept list of its purpose, an `image/*` or `video/*` type, or
  `capture`. How an iPhone treats a ROM whose name is not in the list is to be confirmed on a phone.
- **Sound starts on the first tap anywhere, and a phone says so.** It started only after a tap on the screen or a key, so a
  tap on Menu, Open… or Programs left it locked; on an iPhone the file picker's `change` is no user activation either, so a
  `.cas` chosen from Files loaded silent, with the host's Tape sound on. One listener on the document now unlocks on the
  events a browser counts as an activation (`pointerup`, `touchend`, `keydown`; not a touch's `pointerdown`, which iOS
  does not count) and lets go once sound runs, and a touch screen shows a small "Tap for sound" chip on the monitor's
  bezel until it does. The machine's sound is unchanged.

- **"On screen now" tells two files of one name apart.** The mark on a Recent row matched the file name only, so two
  files with the same name and different bytes could be told apart by position alone. The last run now records the
  file's content hash with its name (`Session.lastRun.crc`, `Session.isLastRun(entry)`), and only the row with that
  name and those bytes is marked and offered as the menu's carry-on. A last run recorded by an earlier build has no
  hash, so its carry-on line is not offered until a file is run again.
- **A toast with no free place keeps off Claude's Stop where it can, and the chat's Stop pill no longer flashes.**
  While a turn ran, a toast that found no free place took the fixed slot at the top of the window, and in some layouts
  that slot lay over the turn's Stop: a phone held sideways with the touch keys while Claude types (the Stop on the
  screen), and the full-screen chat at 1280 px and held sideways (the chat's Stop, and held sideways the floating
  pill's own). The chat's Stop pill then came up for as long as the toast showed and went with it -- the flash
  `docs/verification.md` recorded as known -- and held sideways no Stop could be clicked at all. `js/ui/feedback.js`
  now chooses the fallback slot by Claude's Stops that show: the top one where it covers none, else the stylesheet's
  bottom one where that covers none; where both would cover one, the top one unless it covers every Stop and the
  bottom one does not, so another Stop stays reachable. A pinned toast chooses again when a Stop appears or moves under
  it (a turn that starts after the toast, the chat bar's status text growing), and `js/ui/ask.js` has the toast placed
  from the same page state before it judges whether a Stop can be reached. Both slots cover a Stop often for a long
  toast: the full-screen chat's own view (the chat on the big screen) at most sizes, a short BASIC view with a long
  toast, a phone upright with the sheet. On a phone the bottom slot covers the touch keys' bottom row and the PiP's
  controls, and the top slot the Back and Full-size buttons; neither covers the chat's input, Send or Copy. The browser
  check's stricter `askEsc` cases (held back until this fix) run 20 toasts in each of these layouts, a toast raised
  before the turn starts, and the full-screen chat's own view, and require the pill never to move and a Stop always to
  be reachable.

### 0.2.0

#### Added

- **Link previews.** `index.html` and `play/index.html` have a meta description ("CLOADM: Dragon and Tandy Color
  Computer emulator in your browser. Runs LIZA and games with no ROMs; add yours for BASIC."), Open Graph tags and a
  `summary_large_image` X card. The picture, `img/og.png` (1200x630, 16 colours, at https://cloadm.dev/img/og.png
  and in the offline copy), is the welcome menu in a CRT bezel with "cloadm.dev" on it, beside the name.
  `js/video/bezel.js` (`renderBezelCard(frame, { caption })` -> PNG bytes; text in the chat terminal's own font, now
  `js/video/chat-font.js`) adds the bezel on top of the shared, browser-free card code, `js/video/card.js`
  (`cardPicture`) and `js/media/png.js` (`encodeIndexedPng`, `readPngHeader`), taken byte for byte from the
  short-links branch with their unit tests (`tests/png-card.test.js`). `tools/capture-og.js` captures the welcome
  menu from the real page with no ROMs (it refuses to capture with one loaded) and calls it.
  `tests/link-preview.test.js`, `tests/bezel.test.js`.
- **Arriving on a shared moment.** A share link's moment that runs without ROMs opens without the "Running with no
  ROMs" card and the orange **No BASIC** pill: the person came to see that moment. Both come back once they leave it
  (Reset back to the menu, Switch off and on, or a machine switch). `Session.sharedMoment`, set by
  `openSnapshot(snap, { shared: true })`, ended with an `'arrival'` event; `tests/shared-moment.test.js`.
- **A file CLOADM doesn't open says so.** A photo or a PDF dropped or opened says "photo.jpg isn't a file CLOADM
  opens.", its **Details** listing what it opens: tapes (.cas, .wav, .c10, .k7), disks (.vdk, .dsk, .jvc, .dmk,
  .os9), programs (.bin, .bas, .txt), cartridges (.rom, .ccc, .dgn), snapshots (.cloadm), ROM images and ZIPs of
  these, and **Load as raw data at an address…** on its second line for a memory dump under another name. It used to
  ask for a load address as if every such file were a memory dump; a `.bin` of unknown format, a `.raw`, `.ram`,
  `.dmp` or `.mem` file, or a file with no extension (in any letter case) still does. Open… and the Library's picker no
  longer offer `.img` files, which open from the NitrOS-9 and DriveWire panels. `Session.unopenable`;
  `tests/unopenable.test.js` checks the list against the Open… picker.

- **Open CLOADM, and the offline copy only when needed.** The side panel's two tools are now **Open CLOADM**
  (`open_emulator`, "Opens the CLOADM emulator in a panel beside the chat. Use this first.") and **Open CLOADM
  (offline copy)** (`open_emulator_inline`, for a blank or blocked panel only). The small view watches its own load:
  when the host's `ui/initialize` answer leaves cloadm.dev out of `hostCapabilities.sandbox.csp.resourceDomains`, the
  browser reports a policy violation for cloadm.dev, the import of `panel.js` fails, or nothing has loaded after about
  8 s (unless the host's csp allows cloadm.dev), it says "This app can't reach cloadm.dev here. Ask Claude to open
  the offline copy.", answers every call `blocked`, and tells Claude by `ui/message` (or `ui/update-model-context`)
  so Claude opens the offline copy without being asked. A block on the host's csp or the wait alone gives way when
  `panel.js` loads after all, and Claude is then told to keep using that view. Details also shows the host's `serverTools` and `serverResources` capabilities.
- **The names people see.** The plugin is **CLOADM**; the side panel's server is *CLOADM side panel*
  (`cloadm-panel`), the local server *CLOADM on this computer* (`cloadm-files`), which is also the Desktop
  extension's name. Every tool's title is a plain verb ("Type text", "Read the screen", "Read memory"). Adding the
  connector by hand: name it **CLOADM**.
- **Side panel on the Claude iOS app: "Manually approve".** With the CLOADM connector's Permission on its default
  setting, the iOS app blocks the panel's tools that are not read-only (type_text and the rest) without showing a
  prompt. The panel's **Details**, the side-panel guide (`docs/mcp.md`) and the phone check in
  `docs/deploy-connector.md` now say to set the connector to **Manually approve**; the connector's instructions (the
  skill's connector essentials, so the Worker's instructions hash changes) tell Claude to say the same when a call
  fails for want of an approval that never came. The view cannot warn by itself: a call the app blocks never reaches
  it, the app's tool-input and tool-result notifications carry no call id, and nothing tells the view about a
  call the app blocked.
- **The machine menu says what each machine is.** With no ROMs stored at all, one line at the top, "No ROMs yet:
  every machine needs its own ROMs for BASIC.", replaces the 17 "needs ROMs" tags; the ✓ / needs ROMs tags come back
  once any ROMs are stored. Each section has a subtitle (DRAGON "Dragon Data's machines and their Spanish and US
  versions", COCO "Tandy's Color Computers", MC-10 "Tandy's MC-10 and the French Matra Alice", CLONES "Brazilian
  copies of the CoCo", KITS naming what it holds, today the Prológica CP-400). The footer, kept in view while the
  models scroll, shows one line for the model under the pointer or the focus ("Codimex CD-6809: a CoCo clone,
  1983."), visual only: each item carries the same words as its aria-description (none on a phone); with no ROMs a
  screen reader hears the "No ROMs yet" line as the menu's description. The models fade into the panel above the
  footer. The
  footer's new **Which one is mine? →** opens Help's new **Which machine is mine?** section (`help/#machines`), every
  model with what it is and the ROMs it takes by the names Your ROMs uses, generated from the data by
  `node tools/gen-machine-help.js`. The descriptions are data in `js/machines/menu.js` (`SUBTITLES`, `DESCRIPTIONS`,
  `describe`), each stating only what its cited MAME 0.264 driver lines say.
- **The Speech/Sound Pak speaks.** Its SP0256 now turns its parameters into sound: the pitch impulses or noise, the
  six-stage filter with the chip's coefficient table, and its output, at MAME's level, through the cartridge sound
  mux with the Pak's music. It speaks from your own allophone ROM (the SP0256-AL2's), which you add in the ROM panel;
  CLOADM never includes one. Compared with MAME 0.264 on our own speech image (`node
  tools/mame-diff/ssc/speech-audio.js`): every sample within 1 LSB of MAME's recording on the CoCo 1/2, CoCo 2B,
  CoCo 3 and Dragon 64, and the test suite holds MAME's recording so this is checked without MAME. Without the
  speech ROM the board menu says "Speech/Sound Pak (music; speech needs your SP0256-AL2 ROM)" and the ROM panel says
  what the ROM is for; when a program first speaks without it, one toast a session says so, with a way to add it. The
  Pak's sound-activity status bit is still a stub.
- Two tools for contributors: `node tools/affected.js [<base>]` prints the `--only` suites and browser-check groups
  for a diff (docs/development.md's fast-loop table, as data; `tests/affected.test.js` holds every file under `js/` to
  at least one of them), and `node tools/prepush.js` runs the author's checklist before a push (the affected suites
  and groups, the full gate, `sw.js`'s file list, CHANGELOG edits only under `[Unreleased]`, the skill copies, a
  noreply email, the release tags, and a report skeleton).
- **Ctrl+K finds more, forgives typos and switches machines.** New commands: **Help** (the Help page in a new tab),
  **Switch machine…** (the machine menu; also "computer" and "model"), and **Switch to <model>** for every model,
  found by its name ("coco 3"), which asks first through the machine menu's confirmation; a query
  that says "switch" or "machine" without naming a model gets the one **Switch machine…** row. **Your ROMs** also
  answers to "delete", "remove" and "forget", and **Help** to "guide" and "how". A word of 4 letters or more may be one
  letter off a word's start, its first letter kept ("rset" finds Reset, "setings" and "setin" the settings). Matches at
  the start of a word of the name come first, then those in a command's other words, then the near misses, each in
  the list's order; up to 8 commands (was 6), Ask Claude last; the matched part is highlighted (`<mark>`), and each
  option's accessible name is its plain label. `↓` on the last row goes to the first, `↑` with none chosen to the
  last. Every command stays listed, as the tape's do: **Eject disk** with no disk in is muted ("No disk in"; choosing it
  says "No disk in any drive."), and **Switch to** the model you are using is muted ("Running now"; choosing it says
  "You're using the Dragon 64 now."), after the rows that apply. (`rankCommands`, `listCommands`, `switchCommands`.)
- **Tape: Eject, the tape commands in Ctrl+K, and recordings kept in the Library.** The cassette slot has **Eject**
  beside **Rewind** (on touch, the slot's buttons are at least 44 px tall) (`Session.ejectTape`, which emits `'tape'` and clears the tape watch as a rewind does): the deck
  goes with the tape, the focus goes to the slot's deck button, and the page says "Tape ejected."; a program waiting
  on the tape (BASIC's CLOAD) keeps waiting, as on a real machine. Ctrl+K has **Insert a tape…** (the tape picker:
  .cas and .wav), **Rewind the tape** and **Eject the tape**. Every command is always listed: one that doesn't apply
  now (Rewind, Eject or Save the tape as .WAV with no tape in) is a muted row whose second line says why not ("No tape
  in"), aria-disabled but still selectable, listed after the rows that apply; choosing it keeps the box open, runs
  nothing, and its row and the box's live region say why, once ("No tape in the deck."). On a tape of more than one file
  the deck says which is loading: "LOADING · FILE 2 OF 3 · BLOCK 4 OF 31". **Stop and save .CAS** no longer
  downloads "recording.cas": the recording goes into the Library named after the first file in its header, trimmed,
  with the characters a file name can't take as "_" (`CSAVE "HELLO"` saves HELLO.CAS, "A/B" saves A_B.CAS), or
  "Recording HH-MM.cas" with no name; a name already there gets " (2)" (`MediaLibrary.uniqueName`); several CSAVEs
  make one file, named after the first. The toast says "Saved HELLO.CAS to your Library (2 files)." with **Download**;
  with "Download and open files" chosen it is downloaded under that name instead. A recording kept at a machine
  switch is offered and saved the same way (`Session.recordingName`).
- **2048's tiles slide.** A move's tiles travel to where they land over three fields, each drawn in the square it
  is passing through, then the joined squares flash once in a fill no tile has, and then the new tile pops in. Every
  moving tile is drawn at each field (one is never left blank while another passes over its square), and the pop is
  part of the animation too: a key during it ends it at once. Only
  the moving tiles' own rectangles are redrawn, so the picture stays whole without a second screen page. Each field
  is one field sync (VSYNC), one ENTROPY tick and one POLCAT poll - a field clock of the animation's own, which
  is what lets a test see each field (the game's key wait ticks ENTROPY per poll and has no sync); a key pressed at any
  point ends the animation at once and is played as the next move, drawn whole. Keys pressed during one animation
  are queued four deep and all played, in order (a fifth is dropped), and a key queued behind R survives the new game. `tests/games-slide.test.js` checks
  the intermediate squares, the flash (its `$AA`/`$55` highlight for one field), the pop (small then full, from
  the geometry), each tile drawn with its own value as it moves (a tile that joins becomes the merged value only
  on the flash), their order, and a key during the slide.
- **Remove one ROM from the Library.** Under the Library's **ROMs** chip (never under **All**) each stored ROM image
  is a tile: its file name, its size, "Used by Dragon 64, Tano Dragon 64" (a disk cartridge is named too, "DragonDOS
  cartridge") and **Remove** (44 px). Remove takes the image out of every socket that holds it at once, so a reload
  can't bring it back; the toast "Removed d64_1.rom." offers **Undo** for 8 s (kept while it has the focus), which
  puts the same bytes back in every socket that is still empty (a socket given another ROM since keeps it, and the
  page says so: "Restored d64_1.rom (Dragon 64 32K-mode BASIC already had another ROM)"); a disk cartridge switched
  off and on without its ROM since gets it back. The machine running that ROM is not reset: it keeps it until it is
  switched off and on, the toast's second line says so ("The Dragon 64 keeps it until you switch off and on.") with
  **Switch off and on**, and its socket in **Your ROMs** reads "Removed · still in the running machine". A disk
  cartridge's ROM comes out the same way. The ROMs chip and its card ("No ROMs yet. CLOADM never includes ROMs; add
  your own in Your ROMs →") now show in an empty Library too (the card says "your own", not "your own dumps": the
  page's glossary keeps "dump" as a verb only). New: `Session.romFiles`, `removeRom`,
  `restoreRom` and `romsStillRunning`, `RomLibrary.usedBy`, `remove` and `restore`, the index's `removeImage`, and a
  toast's optional second line with its own action (`also`).
- **Record a clip from a headless run: `--record FILE.avi` … `--record-stop`.** (Command line and a new media module; no
  change to the emulation.) One command writes the picture and sound together as a RIFF AVI 1.0 file
  (`js/media/avi.js`, a pure writer): 8-bit palettized video, the frame's own colour codes and table, with a
  palette-change chunk whenever the table changes; 16-bit 44.1 kHz mono PCM, the samples `--wav` makes. The frame rate
  is the machine's exact `tickHz / frameCycles` (888625/17784 on the PAL Dragons), and each frame gets 44100 / fps
  samples with the remainder carried as an exact fraction, so picture and sound never drift; `--wav` now counts its
  samples per frame the same exact way, and its output is unchanged. The file is written when the run ends, even when it fails, and the same command
  gives the same bytes. At the AVI 1.0 limit of 1 GiB the run stops with `record-too-big`, suggesting `--record-dir
  DIR`, which writes a PNG per frame, a WAV and an ffconcat list (durations to the microsecond) instead; a frame that
  changes size stops it with `record-size-changed`, naming the frame. `docs/automation.md` has a "Recording a clip"
  section. `tests/cli-record.test.js` reads the file with its own AVI reader and checks every frame against
  `frameToRGBA`, the audio against the same run's `--wav` byte for byte, each frame's sample count, and the header
  rate on every model; mutants of the writer (the carried fraction dropped, R and B swapped, the palette chunk left
  out) fail it, and ffprobe and ffmpeg, when installed, must read the same rate and pixels.
- **A Dragon disk example with no DOS ROM.** (Documentation, an example and its test; no change to the emulator.) `docs/automation.md`
  gains "Reading a disk with no DOS ROM": `docs/examples/disk-read.mjs` runs from outside the repository with the public modules only,
  builds a VDK in memory with `blankDisk` and `diskGeometry`, plugs the Dragon disk controller into a Dragon 64 without a DOS ROM
  (`new devices.dragonfdc()`, `insertCartridge`, `mount`), and runs `docs/examples/diskread.asm`, a guest that drives the WD2797 itself
  through `$FF40-$FF43` (restore, seek, two 256-byte reads polling DRQ), then waits on its done byte and compares RAM with the
  sectors. The guide also runs the same guest from the command line, where `--disk` with no disk ROM plugs in the bare controller
  (`--disk t.vdk --asm diskread.asm --wait-for 'mem:$3100=$A5' --peek ...`). `tests/disk-read-example.test.js` runs the example
  from a temporary directory, against a disk built by hand, and against three broken guests that it must reject, and runs the
  command line with `--disk` before and after `--asm`.
- **`cloadm --assemble`: assemble to a file without building a machine.** `node cli/cloadm.js --assemble game.asm --cpu 6809 --format
  dragondos|decb|raw --out game.bin [--map game.map] [--json]` writes the binary and stops (`--asm` assembles **and runs**).
  `--format` follows `--machine` when one is given (the Dragons `dragondos`, the CoCos `decb`; the MC-10 and Alice load `.c10` tapes, so
  `--machine mc10` is refused), and is required without it. A DragonDOS file or raw image zero-fills a gap of up to 256 bytes between
  two pieces (`writeDragonDos`'s default `maxGap`) and refuses a larger one as `bad-media` with the hint `use --format decb`. `--map` writes one `NAME $ADDR` line per symbol, sorted by address.
  A new step, `--symbols FILE`, reads such a map (or an LWLINK `-m` or CMOC `.map`) into the session's labels: `--disasm` shows
  them (those `--asm` gave too) and `--wait-for pc:LABEL` stops at one. New in `js/media/formats.js`: `writeDragonDos(segments, exec, { type, maxGap })` and
  `writeDecb(segments, exec)`, the round-trip partners of `parseDragonDos` and `parseDecb`; new in `js/asm/symbols.js`:
  `parseSymbols`, `formatSymbols`, `lookupSymbol`.
- **A serial byte-stream API and serial diagnostics for Node and headless runs.** A developer porting a game had to overwrite
  `machine.serialPort.onReceive`, which also cut off the page's terminal log, and could not see why a transfer stalled.
  `session.serial` now has the device (`device`, `attach`), `send` (bytes, or text with `{ text: true }`), any number of
  subscribers (`subscribe({ tx, rx }, { flush: 'frame' | 'instant' })`, in order; the page's terminal log is the serial panel's
  own; one that throws is unsubscribed and its error thrown after the others ran; they survive `openSnapshot`, `switchMachine` and
  a power cycle, stay on the person's machine (the BASIC session beside a full-screen chat), and are never in a snapshot), `flush()`, ring-buffer `trace()`s, any number
  at once, of what the port did (`tx-load`, `tx`, `rx`, `overrun`,
  `framing`, `parity`, register writes and, on request, reads, each with its tick, frame and PC; the 6551's status is peeked,
  never read) and `status()`, the 6551's status decoded. `rx` bytes are delivered once they have crossed the wire, not when sent.
  `session.diagnostics()` gives the PC, frame, time, cycles and serial port. On the command line, `--serial-trace FILE` writes the
  trace as JSON Lines (also when the run fails), and `timeout` and `keys-not-taken` errors carry `machine: { pc, frame, cycles }`
  and `serial` (added fields; the same `schemaVersion`). A trace changes no emulation: the MAME-verified 6551 and printer runs
  hash the same with one on (`tests/serial-api.test.js`, both chips, every byte 00..FF both ways). Documented in
  `docs/automation.md` ("The serial port from Node", and the serial-peer note rewritten on it).
- **A memory-write observer: `session.watchWrites({ start, end }, fn)`.** (Node API.) `fn({ address, value, old, pc, at,
  frame })` runs for each CPU write to the range after the writing instruction completes and before the next one starts, so a harness
  can apply input exactly when the guest writes its frame-complete marker rather than on video-field boundaries (two renderer
  runs compared that way stay in step). Keys, the joystick and mouse, serial bytes and pokes made in `fn` take effect from the
  next instruction; returning `'stop'` stops the run there as a debugger stop (`kind: 'write'`); a write in a frame's last
  instruction arrives before the frame ends; a CoCo 3 instruction held by HALT reports each write once. Pokes are not reported.
  Observers are host state: kept across machine switches and opened snapshots, never saved; with none the machine runs exactly
  as before; the Debugger screen shows such a stop as "Paused at a write to $XXXX". Documented in `docs/automation.md`
  ("Applying input on a guest write", an example that runs as a test) and `docs/architecture.md`; `tests/writewatch.test.js`.
  Observers are on the person's machine: with the Claude chat full
  screen, the BASIC session running beside it. A 'stop' there freezes that machine, with a note on the page, while the chat
  runs on; back in the side panel it is that machine's debugger stop. A reset, a power cycle, a load or a new program
  on that machine releases it.
- **A disk controller trace for Node and headless runs.** A developer porting a game had two disk driver bugs that each looked
  like a frozen game, a wrong sector-length bit and data lost to a byte loop too slow, and had to trace `$FF40-$FF43` by hand.
  `session.disk.trace({ limit })` keeps a ring of what the controller did: `command` (the command byte and name, drive, side,
  track, sector, density), `done` (the status, the bytes the CPU took while DRQ was up, the sector length the controller took,
  `lostData`, `crc`, `rnf`, `writeProtect`; `interrupted` when a force interrupt ended it) and `reg-write` (the WD registers and
  the drive latch), each with its tick, frame and PC, on the WD2797, WD2791 and WD1773, in the cartridge port, a Multi-Pak or
  the Dragon Alpha. `session.disk.status()` decodes the controller's status by peeking (a read would clear INTRQ), and
  `session.diagnostics()` gains `disk`. On the command line, `--disk-trace FILE` writes the trace as JSON Lines (also when the
  run fails), and `timeout` and `keys-not-taken` errors carry `disk` (an added field; the same `schemaVersion`). The trace
  belongs to the Session, like the serial trace (any number at once), and is never in a snapshot; it changes no emulation: the MAME-verified floppy
  runs hash the same with one on (`tests/disk-trace.test.js`). Documented in `docs/automation.md` ("Tracing the disk
  controller"). The trace, `status()` and `diagnostics()` are the person's machine's: with the Claude chat full screen, the BASIC
  session's beside it.
- **A hot-spot profiler: where the CPU's time goes, and whether it is waiting.** `session.profile({ mode, every, symbols, buckets })`
  charges every CPU cycle (`mode: 'cycles'`, exact: the total is the `cpu.totalCycles` delta, CPU cycles on the CoCo 3 too) or one PC
  every `every` cycles (`'samples'`) to the instruction that spent it; `report({ top })` and `stop()` fold the counts into the
  program's symbols (a symbol covers up to the next one, at most 4K; uncovered addresses in 256-byte pages, totalled as
  `unattributed`; at most `buckets` ranges, the rest in one `(other)` row) and give each range's **spin** share: the part spent in
  32-instruction windows of at most 4 instructions that wrote no RAM and polled I/O or one RAM byte, with the addresses polled.
  Cycles the disk controller's HALT holds the CPU are a `(halted)` row. On the command line, `--profile FILE[:cycles|samples]` …
  `--profile-stop` writes a text table, or JSON with `--json`, naming ranges from `--asm` or `--symbols`. It runs from the
  Session's own probe and bus taps, which exist only while a profile runs (1.4 to 1.7 times slower then, `tools/profile-cost.js`;
  nothing otherwise); it is never in a snapshot, and opening one starts it empty. The counts are keyed by CPU address, so banked
  or MMU-mapped code aliases, and the report says so. `docs/automation.md`, "Finding hot spots", has a worked example that runs
  as a test; `tests/profiler.test.js` checks hand-counted programs on the Dragon 64, CoCo 3 and MC-10. A profile counts the person's
  machine: with the Claude chat full screen, the BASIC session running beside it.
- **A tape and a WAV for a real Dragon or CoCo, from a binary.** `buildCas(files, { family })` (`js/media/cassette.js`) writes the `.CAS`
  bytes of programs (namefile with its ASCII and gap flags, data and end-of-file blocks, each with its 128-byte leader and checksum; a data file is ASCII and gapped; it replaces `casFile` in
  `js/selftest.js`), and `casToWav` / `casToSamples` take `gaps: 'player'` (the default), `wave: 'sine'|'square'`, `amplitude`,
  `sampleRate` and `family: 'dragon'|'coco'|'mc10'`. The gaps are the ones MAME's `.CAS` player adds and the emulated deck plays: 2 s of
  silence at the start, 1 s around each namefile, leaders made up to 128 bytes; `tapeGaps(cas, { pad })` is that layout, shared by
  the deck (`js/media/tape.js`) and the WAV writer. The MC-10 family stays unpadded. From the command line:
  `--assemble game.asm --format cas|wav --name GAME --out GAME.wav [--square]` (`--machine mc10` takes the tape formats, and still no binary one).
  `docs/examples/bin-to-wav.mjs` does it from Node; `tests/bin-to-tape.test.js` checks the stream, the silences and leaders, that
  `wavToCas` gives the `.CAS` bytes back exactly (also with noise, drift, inverted phase and a DC offset), that the deck plays the WAV
  into our block-reading firmware and the file's bytes end up in memory, and three breakages of the code (no leader before the second
  file, a wrong checksum, the MC-10 padded).

#### Changed

- **Share… in the landscape keys' Menu.** Held sideways the app bar gives way to the keys, so its Share was out of reach;
  the keys' Menu now has **Share…** right after Ask Claude…, opening the Share screen on this moment. It is there in a
  page framed in another site too (no chat there, Share all the same), and not in an embed, which has no Share.

- **The Share screen's link and time.** The long snapshot link is labelled **Exact moment (long link)**, and the
  card under the picture says when it was captured relative to now ("captured just now", "captured 3 minutes ago",
  then hours or days), not a clock time (`capturedAgo`, `tests/share-ago.test.js`).
- **"Use with Claude ↗" is a button.** With no API key, the way to use CLOADM inside Claude is a full-size button,
  as wide as the key field, in the chat's key card and the Ask panel's key form (style only).
- **No desktop hints on a touch-only device.** "Or drop any file on the screen. Esc is BREAK, Home is CLEAR…" and the
  key hint under the screen are hidden under `@media (hover: none) and (pointer: coarse)`, also with the on-screen
  keyboard turned off.
- **Claude reads everything in the machine on every host, ROM areas included.** The MCP tools no longer refuse to read
  memory while the user's ROMs, a cartridge or NitrOS-9 are in the machine: `peek`, `find_bytes`, `disassemble`,
  `screen_text`, `screenshot` and `run_frames` answer the same in the local server, the side panel and the claude.ai
  connector, as the in-page Claude already did. The toolbox option that refused (`refuseRomReads`) is gone, and with it
  the `rejected` refusal of memory reads. What CLOADM itself shares is unchanged: snapshots and share links carry no ROM, and `add_roms`
  keeps its rules. The embedding API's `peek` is not part of this and keeps its own rule. `docs/mcp.md` and the skill
  say what the tools can read.
- **A phone's Cassette deck sheet closes when the program starts.** Load it now (the button in the toast after a tape goes
  in with no BASIC to type CLOAD into) and Skip the tape close the sheet, so the screen shows the program starting. In the
  sheet the slot's small deck picture is left out, since the big cassette is right there; the empty line "No tape · Insert
  tape…" is a real button, and on a touch screen the hint says "tap the deck to insert", not "click".
- **The machine menu's footer no longer stands over a model.** The models scroll in a box of their own above the footer
  ("Add or see ROMs…", "RAM, CPU and speed…", "Which one is mine?"), so the last one, the CP-400 under KITS, is whole when
  the list is scrolled to its end, and the fade above the footer says there is more. "Which one is mine?" ends in ↗
  (it opens Help in a new tab) and closes the menu.
- **Opening a program file says what happened first.** The toast reads "minesweeper.bin loaded and started." and keeps the
  format and addresses ("DragonDOS binary $3000-$3FE6, exec $3000") under Details. The Session's message for the same load
  has the same two parts.
- **"On screen now" and "Last time" follow what the screen shows.** The program last run (a file from Open…, LIZA, the
  colour demo, a game) is marked "on screen now" on its row (in "Recent on this machine" for a file, on the shelf for ours)
  while it runs, and "Last time · Run again" is hidden then; a reset, the welcome menu, another program, a machine switch,
  Pause or a Debugger stop bring the card back and take the mark off. The welcome menu's tag waits until the menu is drawn,
  where it used to show a few tenths of a second early on a freshly switched machine (the CoCo 3's screen was still blank).
- **The side panel's tool list fits the host's limit.** claude.ai drops a tool list whose input schemas together pass
  8 KB, and the panel's were 11.1 KB. The panel now lists its tools through one compaction of the toolbox's own schemas
  (`compactTool`, `connector/view/tools.js`): 7.5 KB. The parameter that names the machine (`machine_id`) carries no
  description (boot's and the connector's instructions say it comes from boot), an address is "0-65535 or hex" in one
  short type, `switch_machine`'s model, options and ROM flag say "as boot", some descriptions are shorter, and the
  `additionalProperties: false` and empty `required` lists are left out. The local MCP server's schemas are unchanged:
  full and closed. `tests/connector.test.js` compares the compact and full schema of every tool structurally (names,
  types, bounds, enums, required names) and fails when the panel's schemas pass a budget of 7,600 bytes.
- **The CI workflows' cache and artifact actions are on their current major versions**: `actions/cache` from 4.3.0 to
  6.1.0 and `actions/download-artifact` from 7.0.0 to 8.0.2, both pinned to a commit SHA with the tag beside it as
  the repository pins every action. `actions/cache` now runs on Node 24 (a runner 2.327.1 or newer, which
  GitHub-hosted runners are) and restores the existing entries unchanged: its cache-version salt is the same, so the
  Playwright browser and the .deb cache do not start cold. `actions/download-artifact` refuses a download whose hash
  does not match what the service reports (`digest-mismatch` now defaults to `error`) instead of warning, and no longer
  tries to unzip a file it did not download as a zip; every artifact this repository uploads is zipped by
  `upload-artifact`, and each download here names one artifact with a `path:`, which still unpacks directly into it.
  `node tests/workflows.test.js` now also holds that an action carries the same SHA and the same tag comment everywhere it
  is used, so a bump applied to one workflow and not another -- or a SHA changed without its tag comment -- fails rather
  than leaving two versions running.
- **A phone's ports and power are four chips under the keyboard.** With the on-screen keys on (or hidden for now), one
  row of chips sits under the keyboard panel, in a fixed order: Tape, Disks, Cartridge and Power, each saying what is
  in it (Empty, the file name, "2 disks"; Running or Paused) and outlined while it holds media. Each opens its sheet,
  a modal dialog holding the page's own controls: "Cassette deck" (the deck and, while a tape is in, the cassette
  panel), "Disk drives" (the drives, and NitrOS-9 where it is offered), "Cartridge port" (the board and the Multi-Pak)
  and "Power" (Reset, Switch off and on, Pause, Turbo, Fullscreen, Hide keys). The focus goes to the sheet's first
  control and back to its chip when it closes; Esc closes it after anything open over it (the drive menu, an offer
  after a load); the machine keeps running and the hardware keyboard does not type into it while a sheet is open; a
  stick held when a sheet opens is let go of. A narrow desktop window keeps its layout, and so does a desktop. The
  tape bar's Deck opens the Tape sheet there, and a toast's buttons are at least 44 px tall on a touch screen.
- **A phone's settings are a sheet, from Menu → Settings….** With the on-screen keys on, the drawer's tabs (Media,
  Display, Input, POKEs, Machine) are in a "Settings" sheet that reaches from the screen's foot to the window's (at
  least half the window, so the screen shows what a Display setting does), opening on the tab last used with the focus
  on it; Expand makes it the whole height and Collapse gives that back; each tab is 44 px tall and the tab bar scrolls
  sideways. The credits are behind Menu → Help. The palette's settings commands, the machine menu's "RAM, CPU and
  speed…" and Ask's rail open the sheet (openSettings). The page no longer scrolls: the header, the screen, the panel
  and the chips fit the window. Menu's order on a phone: Programs…, Add ROMs, Settings…, Share…, Install…, Library,
  Debugger, Commands…, then Help and GitHub under a rule.
- **A phone's programs are a sheet, Menu's first item: Programs….** The Media tab's programs move into a "Programs"
  sheet: Last time (Run again) at the top, the "Running with no ROMs" card, "Runs without ROMs" (the Welcome menu,
  LIZA, the Colour demo, 2048, Minesweeper, Chat with Claude, the one running marked "on screen now"), "Recent on this
  machine", Snapshots and "Open your library →"; the Media tab keeps the tape options. Starting a program closes the sheet, so
  Menu → Programs… → 2048 runs it in two taps. Sideways the keys' Menu has Programs… first too, and the palette has a
  "Programs" command (also found by games, demos, liza and run), which on a desktop selects the Media tab and puts the
  focus on its first program.
- **Held sideways, and on a short phone upright, the ports are one tabbed sheet.** Sideways the keys' Menu lists
  Programs…, Machine…, Settings…, "Tape, disks and cartridge…", Power…, Commands…, Install and Hide keys; "Tape, disks and
  cartridge…" opens one side sheet of that name (360 px wide, the whole height), its tabs Tape, Disks and Cartridge
  switching in place, opening on the tab that holds media (else the one last used). Every sheet comes from the right
  side there. On a phone upright under 600 px tall there is no chip row (the screen keeps its size); Menu has "Tape,
  disks and cartridge…" (the same sheet from the bottom) and "Power…", each with its state on a second line ("HI.CAS ·
  1 disk", "Paused"), and wears a dot while media is in ("Menu (media inserted)"). Turning the phone with a sheet open
  keeps it open on the same tab. Upright the keys' strip has no Menu of its own any more (the app bar's is the one
  Menu): Hide keys is in the Power sheet.
- **A tape put in with no BASIC running says so.** With no ROMs in use, or before BASIC has printed OK, the toast reads
  "<name> is in the deck. There's no BASIC to type CLOAD into: Load it now", and Load it now loads the tape's program and
  starts it (the same as Skip the tape). With BASIC running the toast is as before, and the deck's line about BASIC's
  own S and F shows only then.
- **Booting NitrOS-9 releases a Debugger stop**, as the other launches do: an accepted boot releases it once and
  the machine runs; a refused boot (a Multi-Pak in the port, say) keeps it. The boot's own held mount of its disk
  launches nothing by itself.
- **Claude and the MCP tools refuse what a Debugger stop would swallow.** While the Debugger has the machine stopped,
  the tools that must run it or press its keys (`type_text`, `press_break`, `run`, and the MCP server's `press_keys`
  and `run_frames`) fail with a new code, `machine-stopped`. Its detail says where it stopped, and its remedy says how
  to go on: the person presses Resume, or Run in the Debugger. A stop made while one of those calls runs ends it
  the same way: the keys not typed yet are dropped (the detail says how many went in), held keys are let go, and
  `run_frames` with `until.pc` resumes only a stop its own breakpoint made. Before, the chat's keys waited behind the
  stop and went in after Resume, `run_frames` ended as if done having run nothing, and an MCP `type_text` timed out. The person's own typing was already refused the same way. Reads
  (`screen_text`, `peek`, `disassemble`, `registers`, `screenshot`, `machine_info`, `find_bytes`) and the tools that
  only write memory (`poke`, `assemble_and_load`, `load_basic`) work on the stopped machine and leave it stopped, and
  so does `step`, which before resumed it. Launches (`load`, `insert_disk`, `reset`, `power_cycle`) still release
  the stop. The skill (and the side panel's instructions, which the connector's Worker serves once it is deployed
  again) says what to do with `machine-stopped`, and a new eval covers it.
- The disk ROM card in Your ROMs says "add your own copy" where it said "add your own dump"; the files you add are ROMs,
  and "dump" is kept as the verb for reading a machine's ROMs out.
- **The welcome menu's tune plays only when you asked for the menu.** It plays once the sound is unlocked for the visit's own menu and for the Welcome menu chosen from Programs; it is silent after a machine switch (a RAM or CPU change, the machine question, an opened snapshot), Reset, a power cycle, and when the menu comes back from LIZA, a game or the demo. The Session decides, so Claude's and MCP's switches are silent too.
- **Faster CI gates, and shards that cannot go stale.** `node tests/all.js` runs in CI as three parts on three runners
  (`--shard i/n`, planned from `tests/suite-times.json`), and the `gates` job checks from their logs that together
  they ran every suite exactly once, the regression gate's completeness included (`.github/scripts/suite-shards.js`).
  The browser-check shards are now generated from measured group times (`.github/browser-check-timings.json`,
  `node .github/scripts/browser-check-shards.js --write`), and the shard check fails when the shard file is not that
  plan. `node tools/browser-check.js --timings FILE` and `node tests/all.js --timings FILE` write the times; every CI
  run publishes its group times, and `gates` lists every job's FAIL lines in its summary. A new daily workflow
  (`browser-daily.yml`, not a gate) runs the whole browser check in one process on `claude/v0.2-stage` and `main`.
  AGENTS.md 4.7: the local gate is `tests/all.js` plus the browser-check groups a change touches; CI attempt 1 is the
  full browser gate and is never re-run.
- `node tests/all.js` starts the suites longest first, from the times in `tests/suite-times.json` (the file
  `--shard` plans its parts from, rewritten by `--record-times` after a passing whole run), and counts each regress shard as a slot of the pool; it still prints in
  file order. `tests/move-inflight.test.js`'s "refused move" case now mounts a stored disk and checks the move's own
  refusal: it never had a disk in a drive, so it passed on the move's 30 s wait running out; it also has a 50 ms bound
  of its own, so a refusal that goes missing fails at once.
- **A new toast replaces a focused or hovered one without a flash.** The box stays up (no frame without it,
  no focus dropped, one announcement). With the focus inside it the new toast starts paused, its full 4 s (8 s with
  an action) running from the moment the focus leaves; the focus stays on the action button only when the new toast
  carries the same action, otherwise it moves to the toast itself, so an Enter meant for the old action fires nothing.
  Under the pointer the new toast is paused until the pointer leaves.
  With the focus on the button of the toast's second line, the focus moves to the toast itself, even when the new
  toast carries the same action; and a new toast without a second line leaves none of the old one behind.
- **A toast in the top slot is pinned provisionally.** It still shows there in its first frame when no place
  is free, but while a control that decides its place is still in its own animation (a sheet opening), for 300 ms at
  most, it moves to a free place as soon as one opens (its position only, with no animation); after that it never
  moves. A hovered or focused toast is not moved.
- **A toast may cover what an opaque sheet already hides, never the sheet's own buttons.** The part of a
  control under the Ask sheet or the attention card (marked `data-occludes`, each fully opaque) no longer keeps a
  toast away; the sheet's Stop, Done and tabs always do, and a sheet still sliding hides nothing until it has settled.
  On a phone a toast never goes over such a sheet: with no other place it takes the band under the header, as before.
  While a modal dialog is open the toast moves into it, in the top layer above its contents, where it can be clicked,
  and only the dialog's controls keep it away.
- **The page's screen text reads every screen Claude's screen_text reads.** `Session.screenText`, which the embed
  API's `screenText`, the Ask panel, the tape panel and the boot watchdog read, decoded only the VDG's 32x16 page at a
  fixed address: on the Dragon 64 Plus's 80-column screen it returned the VDG page behind it, on a CoCo 3 GIME text
  mode (40 or 80 columns, attribute bytes) the bytes at physical `$70400`, and on a CoCo 3 whose page had moved the
  old page. It now uses screen_text's own reader and gives every row at full width (a screen that is not text still
  gives the VDG page, as before); the boot watchdog reads the Plus's main screen, where BASIC prints OK. The VDG page
  is read where the VDG fetches it, not through the CPU's map, so a Dragon 64 Plus bank paged in at `$FFE2` or a
  CoCo 3 slot mapped to ROM does not change what is read. On the Dragon and CoCo 1/2 the page is the one the SAM's
  display offset (F6-F0) selects: a program that moved its text page had it read at `$0400`, which is not on screen,
  so the boot watchdog and the Ask panel could see an OK or an error that was not displayed.
- **screen_text reads a CoCo 3 32-column page the MMU has mapped away.** It declined a compatibility-mode text page
  the memory map showed the CPU elsewhere; it now reads the page where the display reads it, in physical RAM, and
  answers with `physicalBase` and `base` (the CPU address that shows it, or `null`), as on the GIME text modes.
- **screen_text reads a Dragon 64 Plus screen with codes outside `$20`-`$7E`.** One such code (a pound sign, the
  board's solid block) declined the whole 80-column screen; such a cell now reads as a space and `unknown` counts
  them, with a `note`, as the VDG's semigraphics blocks are counted. `docs/mcp.md`, `docs/claude.md`, the skill and a
  new eval (`coco3-hidden-screen`) say so; `tests/screen-text-readers.test.js` checks both readers on firmware of our
  own against the rendered frame.
- **The CoCo 3's HALT inside an instruction has its own module.** Where HALT arrived and was released in the last
  step, an I/O access waiting for its release, an instruction held past the end of a run and run again with its bus
  accesses replayed, and the outside writes queued while one is held move from `js/machines/coco3.js` into
  `js/machines/halt-replay.js` (`machine.halt`, a `HaltReplay`), under the same names (`machine.haltDefer` is now
  `machine.halt.haltDefer`). The machine keeps the bus decode and the run loop, and the Machine interface
  (`replaying`, `cpuHeld`, `cpuCheck`, `stepN`). No behaviour change: the regression hashes are unchanged, the MAME
  comparisons on the CoCo 3 (`run.js coco3`, `--fdc cocofdc` with `--halt`, `--halt --empty` and `--nitros9` on both
  CPUs, `--video`) are identical, and snapshots taken while an instruction is held are byte-identical to before
  (`tests/halt-replay-split.test.js`, with fixtures).
- **The floppy drives have their own module.** The disk controller and disk cartridge, new blank disks, mounting,
  ejecting and write-protecting, the writes back to the media store, the drives' status and the links a restore point
  keeps move from the Session into `session.drives` (`js/drives.js`, `Emu.DiskDrives`), with shorter names:
  `importDisk` is now `drives.importImage`, `mountDisk` `drives.mount`, `ejectDisk` `drives.eject`, `setDiskWriteProtect`
  `drives.setWriteProtect`, `diskStatus` `drives.status`, `diskActivity` `drives.activity`, `listDisks` `drives.list`,
  `downloadDisk` `drives.download`, `diskWritesDone` `drives.writesDone`, `flushDisks` `drives.flush`, `insertDiskDos`
  `drives.insertDos`, `diskDosChoices` `drives.dosChoices`, `blankDiskChoices` `drives.blankChoices`,
  `keepSnapshotDisk` `drives.keepSnapshot`, `diskController` `drives.controller`, `driveCount` `drives.count`;
  `newDisk`, `checkDrive` and `checkNotInDrive` keep theirs. `BARE_NOTE` is exported from the new module. No
  behaviour change; the disks a machine writes, a restore point's relinking, the status, the settings export and
  snapshots are byte-identical to before (`tests/session-drives.test.js`, with fixtures).
- **The media library has its own module.** Listing, opening, downloading, renaming, deleting and importing what
  the person keeps, the recent list, the creations of disk names (one at a time, with the names they claim), the
  store's rule for upper and lower case, and moving the library to another store move from the Session into
  `session.library` (`js/library.js`, `Emu.MediaLibrary`), under the same names: `session.importMedia` is now
  `session.library.importMedia`, `session.sameName` is `session.library.sameName`, and so on, with the library's
  bookkeeping (`movingMedia`, `diskClaims`, ...) moving with them. The store handle (`session.media`), the media index
  and the ROM library stay the Session's; `DISK_PREFIX`, `DW_PREFIX` and `MEDIA_MOVE_WAIT_MS` are exported from the
  new module. No behaviour change; the disks a machine writes, the library, the recent list, the slots, the settings
  export, snapshots and a move are byte-identical to before (`tests/session-library.test.js`, with fixtures).
- **Claude's consent state has its own module.** The switch, the cards, "Don't ask again this session" and the
  pause's state move from six `claude*` fields on the Session into `Session.consent` (`js/claude/consent.js`), with
  its decisions as methods (`decide`, `recheck`, `setAllowed`, `answer`, `pause` / `resume` / `endPause`, `wait`);
  `setClaudeAllowed` and `answerClaude` are now `consent.setAllowed` and `consent.answer`. No behaviour change;
  snapshots and settings exports are byte-identical to before (`tests/claude-consent.test.js`, with fixtures).
- **The Session wires Claude's chat through hooks, not by replacing its methods.** `Session.gateTools` used to
  wrap `chat.abort` and `chat.backend.runTool`; `ChatSession` now has `onAbort` (called before the request is
  aborted) and `onToolStart` / `onToolEnd` (around every tool call the backend makes, in `ChatSession.serveTool`),
  and the Session sets those as it already set `gate`, `recheck` and `onTurnEnd`. No behaviour change;
  `tests/chat-hooks.test.js` covers a gate refusing a tool, the abort order, the hooks across the chat's views and
  a machine switch, and that no method on the chat is replaced.
- **The machine-reach scan reads the JavaScript instead of matching lines.** `tests/chat-leaks.test.js` fails on any
  raw reach of a machine (`session.machine`, `this._shown` and the like). It now reads each file with
  `tests/js-reach.js`: a tokenizer, a scope tree and a fixpoint over the values names hold (no full parser and no
  dependency). It follows a Session into a parameter of any name when the call is in the same file (functions,
  arrows, methods, `new`), into object and array literals, properties assigned later and class fields, through
  `Reflect.get` / `Object.getOwnPropertyDescriptor`, and through keys built from string constants. A name now
  belongs to its own scope, so a shadowing binding elsewhere (`(self) => self._shown` on a plain record, a
  `for (let k ...)`) is no longer flagged. A file the reader cannot read whole is reported where it breaks. One
  scan-suite row required a catch on a block-scoped `k` that reaches nothing; that expectation was a false positive,
  so the row now reassigns one binding and the old plant is an `allow` row. The per-file list of names that "are not
  a Session" is gone, since the reader follows values. `tests/chat-leaks-scan.test.js` has 15 new rows, each green
  under the line scanner, and four more that pin the backing field's exemption (only the two accessors' bodies and the
  Session constructor's `this._shown = null`) and require a file whose values do not settle within the reader's pass
  limit to fail rather than pass. It reads only the planted file per row, which takes it from about 23 s to about 2 s.
- **The developer API's stable table covers what a headless script needs.** (Documentation and a test; no change to the emulator.)
  `docs/automation.md`'s "What is stable" table now names `machine.setKey(name, down)` and the key names
  (`Object.keys(machine.keyPos)`; the `[row, column]` values stay internal), `machine.frameCount`, `machine.now()`,
  `machine.tickHz` and `machine.cpu.totalCycles`, the `Frame` fields (`width`, `height`, `aspect`, `active`, `data`, `table`) and
  `framePng(frame, scale)` from `cli/cloadm.js`; `machine.serialPort`, `pcWatch`, `stubKeys` and the typist's internals are
  listed as not promoted. `tests/devapi-stable.test.js` imports each promoted name through its public path and checks its
  shape, so renaming one fails it.
- **`toBinary(result, { format })` needs the format.** It used to write DragonDOS whenever the program was contiguous, even for a
  CoCo, and DECB otherwise; now the caller says `'dragondos'` or `'decb'` (and an optional `maxGap`), and a call without one
  throws. Every caller passes the format it means, and `examples/*.bin` are byte for byte what they were. `writeDragonDos` refuses a gap
  of more than 256 bytes between two segments unless the caller raises `maxGap` (`examples/chat.bin` does: its blocks sit up to
  1,438 bytes apart). The Assembler tab's Save writes the file the open machine loads: DECB on a CoCo, DragonDOS on a Dragon; on
  the MC-10 and Alice, which load `.c10` tapes, Save is off and says why. `--disasm` now names labels from `--asm` as well.
- **The Session's serial methods moved to `session.serial`.** `serialDevice` is `serial.device` (its fields now start with
  `chip`), `attachSerial` is `serial.attach`, and `serialSend` is `serial.send`, which takes bytes, or text with `{ text: true }`, and
  refuses any value outside 0..255 (`send([256])` used to go out as `$00`). A machine's `SerialPort` has a listener set (`listeners`,
  `{ tx(byte, at), rx(byte, at) }`) in place of its one `onReceive`. The Web Serial object the DriveWire link uses is
  `session.webSerial` (it was `session.serial`). The terminal log left the Session: `terminalText()`, `clearTerminal()` and
  `terminalBytes` are gone; the serial panel keeps its own log as a subscriber, and turns it into text itself (`js/ui/terminal-text.js`).
- **`Session.tapeWav` and `casToWav` write a tape as a player plays it.** The WAV had silence only at its start and end; it now has the
  player's gaps (above) and a tape's short leaders made up to 128 bytes, so `wavToCas` of it returns the padded bytes (the
  `.CAS` of a tape that already has its leaders comes back exactly). `casToSamples`' `silence` option is gone (`gaps: 'none'` is the
  bytes as they are). The WAV decoder ends a run of bits at a silence and reads up to three damaged bytes (a bit or two off `$55`) at the
  very start of a run, in front of a leader of at least 16 bytes, as `$55`: the first cycle after a silence is the least certain of a recording.

#### Fixed

- **The page's own panels caught up with the screen a frame late.** The emulator draws a frame, then the page's panels
  (the Media tab's "Runs without ROMs", its "Recent on this machine", the boot box, the tape row) update from what the
  screen now shows — but the panels ran BEFORE the frame, so a change that frame made appeared in them one frame later.
  They now run after the frame: the welcome menu's "on screen now" and the recent row's mark change in the same frame
  the screen does. A paused page still updates its panels.
- **A slow Ubuntu mirror no longer fails a browser-check shard.** The CI step that installs chromium's OS packages
  (`.github/scripts/install-browser-deps.sh`) asked the runner image's mirror twice. On runs 45303943290,
  45322323380 and 45333139695 that mirror sent ~100 KB/s, both tries ran out of time, no check ran, and attempt 1 went
  red. Each try now asks a different mirror: `azure.archive.ubuntu.com`, then the image's own, then
  `archive.ubuntu.com`, a named one through a sources list of its own signed by the Ubuntu archive key. The first CI
  run measured it: on 5 of 8 shards the image's mirror sent 122 kB/s and hit its limit, then azure.archive installed
  the same packages in 2 s. A try installs
  only the packages Playwright's check reports missing (`apt-get install --no-install-recommends`, no translation
  lists), not Playwright's whole list, which also upgraded 11 MB of mesa. The .deb cache is now restored with a
  fallback to the newest cache of an earlier runner image, so an image update no longer sends every shard to the
  mirror at once, and it is saved right after a good install rather than at the end of a successful job. Playwright's
  check still decides whether the step passes, and an install that fails on every mirror still fails the step
  loudly. `tests/install-browser-deps.test.js` covers the mirror order, a stalled mirror and the cache steps.

- **Eight things the v0.1.9 cold test found on a phone and in the chat.**
  A tape put in the deck and loaded with **Skip the tape** (or **Load it now**) now appears in the Media tab's
  **Recent on this machine**, like any file the person opened: it was loaded with the flag that keeps our own LIZA and
  games out of the list, so a tape you supplied never got there and the tab said "Nothing loaded yet".
  Every **Display** slider's name and reading now have a gap: the label's column was only as wide as its text, so it
  read "Curvature35%" and "Phosphor glow55%" — the line now fills the drawer's width and the two sit at its ends.
  **"LIZA loaded"** (any status message) no longer covers the top line of the screen at a phone-width window: with no
  free place along the bottom it took the fixed top slot, and the normal toast there ran onto the picture's title row;
  the slot now uses the shorter compact form when only that clears the picture, and keeps the normal one where neither
  fits (a desktop, a phone holding the keys).
  After Anthropic **refuses the API key** (a 401), the chat's key line now says the key was **refused** and offers
  **Replace**, instead of still reading "Saved in this browser." beside the refusal; the key is still kept so it can be
  kept or replaced. The emulator's own layout already keeps the landscape machine menu clear of the bottom touch strip,
  and a browser check now holds it there.
  The **machine list** (held sideways, from the touch Menu's Machine…) no longer shows one machine at a time: held
  landscape it had only `80vh` under the group headings and above its footer, so at 653 x 280 a single machine showed.
  The group descriptions now give way in landscape (they only repeat what each row says), so 4 machines show at 852 x
  393 and 844 x 390 and 2 at 653 x 280; every machine is reachable by a scroll, as before.
  The touch panel's **Menu** no longer runs off the top of a short landscape window: on a 653 x 280 phone the sheet was
  taller than the room above it, so Machine… and Settings… sat above the fold and could not be tapped. Its height is
  now capped to the space above it (minus a margin and the safe-area insets) and it scrolls inside; every row keeps its
  44 px height, and the sheet always opens at its first row, with the keyboard focus scrolling the focused row into view.
  The landscape touch **Menu is reordered** to put what acts on this machine first — Programs…, Open…, Ask Claude…,
  Tape, disks and cartridge…, Machine…, Settings…, Power… — then, under a rule, Commands…, Install CLOADM… and Hide
  keys. Open… uses the same file picker as desktop; Ask Claude… opens the chat as a right-side sheet (its Close and Esc
  return to Menu); Share, the Library, the Debugger and Help stay reachable through Commands….
- **The side card, the screen and the ROM page told different stories about ROMs.** With a ROM loaded that CLOADM
  does not recognise, the machine runs it, but the side card still said *Running with no ROMs.*; and after **Run
  without ROMs** the ROMs are in the sockets and only switched off, while the card said the same thing and the
  Welcome menu still offered **3 ADD YOUR ROMS FOR BASIC** — asking for what was already there. The card now
  follows the machine: *Running with no ROMs.* only when there are none, *Running without your ROMs.*
  when the required ROMs are in the sockets and the stub was chosen (with a **Use my ROMs** button on the card), and no card
  once the ROMs run. The Welcome menu's option 3 reads **USE YOUR ROMS FOR BASIC** in that state. On **Your ROMs**, a
  machine is listed as *Also ready to run BASIC* only when every required socket holds a **recognised** dump, not
  a file that was merely loaded. The note about a file that could not be used moved from a toast at the foot of
  the window to beside the socket list it is about, so it is read without scrolling.
- **A Reset (or a power cycle) no longer shows the "Last time" card beside a row still marked "on screen now".** The
  card and the recent list both follow what is on screen, but they were redrawn by separate paths: the card in the
  Reset's own turn, the list a frame later. The list is now redrawn in the same turn, so the two change together.

- **A first visit is not greeted "WELCOME BACK" while nothing has run in it.** Picking a machine in the header menu, or
  the shelf's Welcome menu, on the browser's first visit shows the title screen; once a program has run, or on a later
  visit, the menu says it. (`Session.greetingFor` is now a method of the session, which knows whether the visit began
  as the first.)
- The side panel's view no longer tells the host its size before it has sent `ui/notifications/initialized`: the latest
  size waits, and one `ui/notifications/size-changed` follows it.
- **The catch-up check after a pause holds the worklet's own contract.** The check failed CI on a
  single short block: the worklet starting its underrun fade on a queue a slow runner had stalled for a moment
  - its specified, inaudible dip ("a dip that refills before the fade reaches 0 is not a gap"), with the same
  run's no-pop, tolerance-0 and fade checks all green through it. The check's "no short block at all" was a
  proxy for the pathology it was written for (the shallow restart's train of shorts) and it over-fired. It now
  classifies by the contract, in one function shared by the check and its tests so they cannot drift: a train
  (2 or more shorts), a short whose gap completed (the worklet's re-prime count is up) and a shallow restart all
  FAIL, and a lone short PASSES only when the samples played through it step within the no-pop bound - accepted
  only when provably click-free by the product's own measure.
- **The file pickers on a phone offer Files, not photos.** The pickers for programs, tapes, disks, cartridges, the
  Library and NitrOS-9 images name the extensions they take and application/octet-stream, so a phone still offers a
  file whose type it does not know (a .cas, a .vdk), and none asks for images: Open… no longer offers the Photo Library
  and the camera on an iPhone.
- **Menu's "Install…" label on a phone keeps its space**: it read "InstallCLOADM…" (the space before "CLOADM…" was
  dropped where the Menu lays its items out).
- **Claude's `screen_text` no longer counts the cursor as a semigraphics block**, and says "1 of the 512 cells is a
  semigraphics block" for one. The cursor's block (the cell at the machine's cursor: BASIC's `$0088`-`$0089` on the
  Dragon and CoCo, the built-in firmware's console position on the MC-10) read as part of a picture; it is now left
  out of `semigraphics`, and a screen whose only block is the cursor has no `note` at all. The expected counts in
  `tests/claude-readtools.test.js` come from the bytes the test writes, on the VDG, the MC-10 and a CoCo 3 in
  compatibility mode. `docs/mcp.md`, `docs/claude.md` and the skill say so.
- **BYE in LIZA was lost after opening the chat: the welcome menu never came back.** The full-screen chat runs on a
  second machine of its own while the BASIC session keeps running beside it, but the chat's own start of its
  firmware ended the BASIC session's menu watch (and its Reset program), and the watch treated the chat machine on
  screen as the watched machine being replaced. Opening and closing the chat now leaves the BASIC session and its
  program as they were: BYE in LIZA still brings the menu, a key while the colour demo draws still asks for it, and
  Reset still restarts what ran there. While the chat is on screen the watch waits, since the menu is a start on the
  machine in use, and starts when the BASIC session is back on screen.

- **The browser check can no longer hang on its own teardown.** Every close a check group performs inside its own
  body - a browser context (299 sites), a page it opened itself (10), the library storage group's own browser and
  its persistent-context profile, and the connector module's seven - was a bare `await`, so a page left wedged in
  an abandoned evaluate would hang the whole run until the caller's outer timeout killed it, with nothing
  reported. All of them now go through the one `bounded()` helper: a hung close FAILs by name (`"<group>: a
  context it opened closes"`, distinct from the per-group cleanup's own name, so the log shows which layer caught
  it), the run goes on with exit 1, and the cleanup and the final `browser.close()` still tear the run's browser
  down (verified by planted hangs: no leaked Chromium, bounded wall time). The two browsers the library storage
  group launches OUTSIDE the run's own are reached by neither, so their closes are raced and their Chromium is
  killed on a timeout: the group's own browser goes through chromium.launchServer() (whose BrowserServer
  exposes the process handle a directly-launched browser does not in this build) and is killed through exactly
  that server; the persistent context is found by its own mkdtemp profile path, unique to its run - the belts
  touch no other run's Chromium, and a bystander browser from another run survives a planted hung close here
  while the run's own is killed (before, the shared marker's kill swept other runs' browsers too). A planted
  hung close there - which before the belts left the run idling with five Chromium processes until killed from
  outside - now gives a named FAIL, exit 1, and an actual exit with the chromium count back at baseline. The
  sound group's tone measurement - a page-side poll waiting for a full second of played blocks - and the two
  volume peak polls are bounded the same way (10 s, ~10x the audio needed): a starved tone FAILs by name twice,
  once saying the measurement produced its numbers at all (so a swallowed outcome cannot turn the run green)
  and once carrying the probe's own state (blocks so far, full count against what it needed, resampler mode,
  queue depth, the audio clock, the context's own state); each peak poll also has its own named ran-check (the
  loud one outside the guard that would otherwise skip it) so a swallowed peak starve cannot pass green either;
  and a starved tone no longer stops the group: the checks that need a live tone are skipped and the rest (the
  mute fade, the fallback contexts, the whole-session comparisons) still run.
  `bounded()` moved into `browser-check-lib.js`, tested there for what a caller can observe: its four outcomes,
  the unref that keeps a process from idling out the bound, and a late settle's inability to change the outcome.

- **A long line typed on the chat screen goes whole, up to 1024 characters.** The chat firmware's line held 255
  characters (its lengths were single bytes) and the keys after the 255th were not sent: a 269-character prompt
  arrived as its first 255, and the screen only flashed. The line now holds 1024 (16-bit lengths, the buffer at
  `$7300`); a line longer than the screen scrolls it as it is typed, and BACKSPACE brings back the rows that have
  scrolled off. A key past the 1024th is refused with a notice on the row under the line, "[Full: 1024 characters.
  ENTER sends it.]", and the flash. `tests/chat-long-lines.test.js` sends lines of 256, 269, 1000 and 1025 characters
  through the Session on the Dragon 64, the CoCo and the CoCo 3, over the mailbox and DriveWire.
- **The chat on a CoCo with 4K or 16K is refused, saying why.** Its firmware uses $0400-$7FFF, so on less memory it
  loaded into memory that was not there and the chat screen stayed dead. `startChat` now refuses below 32K: "The chat
  needs 32K of memory or more; this CoCo 1/2 has 16K. Give it 32K or more in its settings, or use a Dragon 32 or
  64." The page shows it in its status line.
- **The chat screen scrolls in fewer frames.** It copies two bytes a move (about 40% fewer cycles), so the frames
  drawn while a scroll is part way, which show the row at the copy's edge twice, last less long.
- **A line typed on the chat screen while a reply is still coming is kept whole.** The chat firmware used to ignore
  every key from ENTER until the reply had ended, so a line typed ahead (by a person or a script, while Claude
  answered, used its tools or waited at a consent card) lost its start and only its tail was sent. The keys now wait
  in the firmware's type-ahead ring (2047 keys; a key past it flashes the screen) and are typed at the prompt once the reply has ended, in the order typed. BREAK while a reply comes
  still only stops the reply. `tests/chat-firmware.test.js`, `tests/claude-chat-drivewire.test.js` and the
  `chatScreen` browser check type 200-character lines and check the bytes the backend receives.
- **A call stopped by the MCP server's 25 s time limit says so.** A long `type_text` on a host too slow to finish it
  was stopped part way and reported `stopped`, "the person stopped Claude", which nobody had. It now fails
  `time-limit`, with how many of the keys went in ("40 of 150 keys typed before the time limit; the rest was not
  typed", or "...; the call did not finish" when even stopping it does not end the call), and nothing more goes in
  afterwards (docs/mcp.md, the skill).
- **A real CoCo's and the chat's DriveWire writes wait for a Library move.** A guest's named-object create over
  Web Serial (Serve a real CoCo) or the full-screen chat's DriveWire wrote the store outside the Library's guard:
  a move started meanwhile did not wait for it, and the new object was left in the place the move had left; a create
  or a mount asked while the move copied went ahead. Every DriveWire server now has the Becker port's guard: a create
  is a Library operation the move waits for, and both are answered "no such object" while the move copies.
- **Adding a NitrOS-9 floppy image and Save to Library store their disk as a creation, like an import.** A rename
  onto the name while the save was under way is refused, and a save asked behind a rename of that name refuses
  instead of writing over the renamed image.
- **Clearer rename refusals.** A blank new name (or "disks/" alone) and a ".." name say "<name> was not renamed:"
  and why, rather than a bare folder or a path; a case-only rename on a store that does not tell cases apart names
  the new name without the folder typed; Save to Library of a disk with no file name, or with a name that is not a
  disk image's file name, says which and what to do.
- **Two tabs no longer lose each other's ROMs, Library items or recent programs.** Every change to the media index
  (which ROM is in which socket, the ROMs' file names, the recent list) wrote this tab's whole list over the stored
  one, so with two tabs open the last writer won and silently dropped what the other had added, Undo included. Now each
  change re-reads the stored list under a lock all tabs share (`navigator.locks`; one per store in Node), applies only
  that change and writes the result (`MediaIndex`, js/media/library.js): the same socket changed in two tabs ends as
  the change made last, and nothing else is lost. A collect removes only images no stored socket uses (a socket is now
  stored before its image), and a recent program's file stays while the stored list still names it. A BroadcastChannel
  tells the other tabs what changed (`Session.mediaShare`, `mediaElsewhere`): their index reads the lists again and
  their panels redraw (`'roms'`, and the new `'recent'` and `'library'` events), quietly, with no message. The
  in-memory fallback is each tab's own and says nothing. On the ROM screen a socket another tab changed while it
  is open says so quietly ("Changed in another tab", until the screen closes); if the running machine still has the
  ROM another tab removed or replaced, the row says "Removed · still in the running machine" or "Replaced · the
  running machine keeps the old one until you switch off and on" (`Session.romElsewhere`), the machine is not touched,
  and switching off and on then takes what is stored. Another tab's image or recent file is taken only once its bytes
  are in: OPFS shows a file empty until its write closes, and a tab that read it then kept the empty bytes. A list
  another tab stored is put in place only together with the files it names, never before they are read, and not over
  a change this tab made while they were being read; a tab opening while another writes a file does not keep it half
  written. `tests/media-multitab.test.js` (two indexes on one store,
  asynchronous and synchronous, interleaved; two Sessions with a channel) and the browser check's `librarySelect`
  group (two tabs on real OPFS: add in one and see it in the other, a ROM, delete with Undo across tabs).
- **The TMS7000 assembler encoded `DJNZ Rn,@LABEL` (and every jump written with an `@`) as offset 0.** A relative jump takes a plain label or address; `@` marks an address operand (`CALL @LABEL`), so a jump written with it is now an error that says so, for all 38 relative forms (the jumps, DJNZ, BTJO/BTJZ and BTJOP/BTJZP). An undefined jump target is an error too (it encoded offset 0), and so is a target further than -128..127 from the next instruction (the offset wrapped to a different place); the message gives the distance.
- **A printout on a CoCo no longer starts with a NUL.** The no-ROM stub made PIA1's PA1 (the RS-232 out) an output
  while its output register held 0, so the line dropped to space at every start and the 600-baud serial printer
  printed a $00 before anything a program sent (MAME 0.264 prints the same from that order). The stub now puts mark
  there first, as a printer routine leaves the line, on every CoCo-lineage model and the CoCo 3; the Dragons, whose
  port A is the parallel printer's, are unchanged. `run.js coco --printer --stub-init` compares the stub's start with
  MAME byte for byte; `tests/stub-printer.test.js` checks the printed bytes.
- **A printout on an MC-10 or Alice no longer starts with a stray byte.** Their no-ROM stub wrote port 2's DDR before
  its data register, so P20 (the serial printer's line) dropped to space for a moment and the printer printed a $FF
  at power-on, or garbled a program's first byte. The stub now writes the data register first; and the 6803 itself
  now drives port 2 only once its data register has been written, as MAME's m6801 does, so a program that sets the DDR
  first prints no stray byte either (the flag lives in the 6803's state; a file saved before it restores as driven).
  `run.js mc10 --printer --stub-init` and `--glitch` (and `alice`, `coco`) give the bytes MAME 0.264 prints, identical.
- **Claude's screen reading follows every CoCo 3 compatibility-mode text screen.** In compatibility (VDG) mode the
  reader always walked 16 rows, as if `$FF9C` held BASIC's `$0F` (12 lines a row). A program that sets fewer lines a
  row shows more rows - 24 at 8 lines, and on a 200- or 225-line body one or three more than 16 even at 12 lines,
  with the last row cut short - and `screen_text` and the Session's reader now give exactly the rows the picture shows,
  from the GIME's own walk of that screen (`GIME.legacyTextScreen`), checked row for row and cell for cell against the
  rendered frame. Rows under 8 lines show no glyph whole and are declined, as the GIME's own text reader declines
  them. The `coco3 --video` comparison gains compatibility text at `$FF9C` `$03`, `$02`, `$0B` and `$0A`, on a 192-
  and a 200-line body.
- **A disk in a drive counts toward the install offer.** The page's "program in use" test (the one the
  offer to install CLOADM as an app waits a minute of) asked the machine for a disk controller it never has, so a disk
  waiting in a drive at the bare prompt never counted; it now asks the drives (`session.drives.controllerOf`). The
  browser check's `install` group puts a disk in at the bare prompt and takes it out again.
- **The Speech/Sound Pak's speech chip now runs its program at the right speed.** Its SP0256 sequencer reads the
  allophone ROM in the order a real dump is stored, decodes every instruction and parameter field, and steps once per
  sample on its own 3.12 MHz clock (10 kHz), holding each set of parameters for its pitch periods; its ready line now
  reaches the Pak's microcontroller. Compared with MAME 0.264 on our own speech image (`node
  tools/mame-diff/ssc/speech.js`): every address load and every status change lands at MAME's time on the CoCo 1/2,
  CoCo 2B, CoCo 3 and Dragon 64, and the test suite checks MAME's recorded times on the CoCo 1/2 and Dragon 64 without
  MAME. Speech is still silent: the filter that turns the parameters into sound is next.
- **The Speech/Sound Pak's music now sounds as MAME's does.** Its AY-3-8913 had three faults, each found by a new
  comparison with MAME 0.264's `-wavwrite` (`node tools/mame-diff/ssc/audio.js`): it played every tone an octave low
  (its stream ran at half its clock's rate), its levels were three channel levels added where the chip has one
  output network (MAME's single-output table, at the Pak's gain of 2), and a register write reached it a few
  cycles early. The Pak's own clock was also wrong: on the CoCo 3 it ran 4 times fast, and on every model it
  started 4 cycles after power-on. On the CoCo 1/2, CoCo 2B, CoCo 3 and Dragon 64 every AY write now lands at
  MAME's time and every steady level matches MAME's recording exactly. The CoCo 3 `$0405` difference in the
  interrupt comparison remains (the sound-activity bit, which is still a stub), and speech is still not implemented.
- Two flaky checks: `tests/allsignal.test.js` looked for surviving processes once, the instant the runner exited, and
  could still see a just-killed one; it now asks again for up to 5 s (a real survivor still fails it). The browser
  check's "Esc on the screen with a line typed is BREAK" read the chat after a fixed three frames; it now waits for the
  line to be dropped.
- **The Dragon 64 Plus had the 6551 but no RS-232 port.** Like the Dragon 64 (MAME's `d64plus()` starts from `dragon64()`), it now has the port: PIA1 PB0 reads its RXD, idle high.
- **Two debuggers could end up on one machine.** A `Debugger` made directly on a machine that already had one left both attached, so a watched write counted twice and the snapshot carried a different debugger from the one the Session drove. A machine now has one debugger: a new one takes the old one's place, `session.debug` returns the one the machine already carries, and adopting the machine already shown keeps its debugger.
- **Run after a long debugger Over or Out no longer leaves the machine frozen for seconds.** Over, Out, Run to and
  Step run outside the frame loop, and their frames were not closed as machine time passed them: after an Over of a
  million instructions the machine was some 170 frames past its open frame, and Run then closed one empty frame per
  frame of real time (about 3 s) before the program ran again. The debugger now closes each frame its instructions
  pass, through the machine's own frame path, where a free run would close it, so Run carries on in the next frame
  and the instructions, frames, picture and sound are exactly those of a free run (`tests/debugger-catchup.test.js`,
  on the Dragon 64, CoCo 3 and MC-10; the browser check's F5 case now asserts the CPU runs in the first frame after
  Run). On the MC-10 the frame loop also ran a frame free while a breakpoint or watchpoint was set, so the machine did
  not stop there; it now runs the frame through the debugger as on the other machines. The MCP `screenshot` after a
  `step` that crosses a frame's end shows the frame the step closed, with `mid_frame` true. Frames closed inside a
  debugger command play no sound on the page and are not in a `--wav` recording.
- **The welcome menu's "carry on" line missed a program whose name differed only in case.** It now uses the store's own case rule: on a case-insensitive store `LOOP.bin` and `loop.bin` are one file.
- **The "Ask Claude" pop-out link could open an old moment.** It is made fresh on a right click and a middle click too, so "Open in new tab" opens the machine as it is now.
- **The side-panel view's on-screen keys followed only what the view itself started.** They now follow the program the machine runs, whoever started it (Programs, the Welcome menu's keys or Claude's load), and go back to the keyboard when a load or a reset ends it.
- **A throwing connector-check scenario now shows as a failing check with the error**, not as a timeout.
- **The Dragon 200-E was treated as a CoCo wherever the code asked "is this a Dragon?".** It was told apart by its
  keyboard, and its Spanish layout has its own name, so it offered the RS-DOS cartridge instead of DragonDOS and Delta
  DOS, printed through the CoCo's bit-banger instead of the Dragons' parallel port, read the bit-banger on PIA1 PB0,
  took CoCo media and BASIC listings, and appeared outside the Dragons in the connector's model list. Its 6551 also
  had no RS-232 port. MAME 0.264's driver builds it from the Dragon 64 (`src/mame/trs/dragon.cpp`:
  `dragon200e_state::dragon200e()` starts with `dragon64(config)`, which fits the `dragon_fdc` cartridge slot, the
  6551 and its `rs232` port; the printer is `dragon_state::pia1_pa_changed`). Each profile now names its `lineage`
  (`dragon`, `coco` or `mc10`), every such decision reads it, and `machineFamily()` is gone. `tests/models.test.js`
  and `tests/bus.test.js` check the 200-E's disk cartridges, printer and serial port against the Dragon 64's, and the
  model table in `docs/automation.md` no longer needs a footnote. `tools/mame-diff/run.js dragon200e --fdc dragonfdc`
  now runs, and the printer, serial and disk comparisons install the 200-E's character generator, which MAME requires.
- **Sound comes back at once after a pause, a debugger stop or a stalled tab.** After the sound had run dry, the page's
  frames restarted it one at a time, so the queue sat between empty and one frame for seconds while a 2% correction
  slowly refilled it. The audio thread's queue now waits, silent, until 40 ms is queued, then fades in (a lone frame
  still plays, at most 80 ms late). A queue deeper than 120 ms (frames pushed in a burst) now drops whole frames back to
  40 ms within a quarter of a second, instead of draining at 2% for up to 5 s. The machines' samples are unchanged.
  The ScriptProcessorNode stays only as the fallback where no AudioWorklet module can load (the connector's inline
  view, whose policy allows no loaded script, and plain `http://` away from `localhost`). `tests/audio.test.js`
  measures the recovery on a model of the page's clock; the browser check's `audio` group checks the real page.
- **A poke to the MC-10's `$0015`-`$001F` was reported as one to the 6803's registers.** The 6803's on-chip registers end
  at `$0014`; `$0015`-`$001F` go to the bus, where nothing answers, so a poke there is now refused as undecoded (and the
  profiler, new in this release, counts a write there as a write to memory).
- **A steadier no-pop sound check.** The browser check's `audio` group switched machines with the welcome menu on, so
  the page started the menu a moment later, and on a slow runner its tune (square waves on the DAC, steps of 0.49)
  reached the stream the check measures and read as a pop "after busy page". The switches now leave the menu off, the
  check reads a second more of sound after the last step on every run, and it fails if a welcome program ran.
- **A steadier disk-mount browser check.** "The program ran on through the mount" required the test program's
  16-bit idle count to be higher after the mount than before, but the count wraps every 1.9 s, so a slow mount read
  as a stopped program. The check now requires that the count moved.
- The release workflow's publish job had no checkout, so `gh release create` failed with "not a git repository": its step
  now sets `GH_REPO`, and `tests/workflows-release.test.js` checks that every job that runs `gh` checks out or names the
  repository.

### 0.1.9-pre

#### Added

- **Minesweeper plays with a joystick.** Either joystick moves the cursor: one step as the stick leaves the centre,
  then again after 300 ms and every 120 ms while it is held (counted in fields, at the machine's own 50 or 60 Hz;
  centring the stick and pushing the same way again is a new press). Either fire button opens the square under the
  cursor with a tap (released in under 400 ms), on the release, and puts a flag on it when held 400 ms or more, at
  that moment; after a win or a loss fire starts a new game as R does, when the button is released, so a long press
  does not carry into the new game. The game reads the stick with the sound off, so the reading makes no buzz, and
  while fire is down it ignores the keys fire's own matrix rows can make it read as pressed. The keyboard works as
  before: the arrows, SPACE or ENTER to open, F to flag, R to start again, BREAK to leave. The shelf's line for the
  game says so.
- README: status, licence and live-demo badges, a looping picture of the welcome menu and LIZA (`img/readme-demo.gif`,
  captured from the real page with no ROMs by `node tools/capture-gif.js`, with the small encoder in `tools/gif.js`),
  and a "Use it with AI coding agents and Claude" section that points to the MCP server, the connector and plugin, the
  command line and AGENTS.md.
- **Claude's side panel shows Claude's hand on the machine.** While one of Claude's calls acts on the machine (any
  tool that is not read-only: typing, keys, loading, switching, reset), the bezel takes a clay edge (outlined on a
  light host theme) and a filled clay chip at its top left, in near-black text, says what it does, "Claude is typing:
  DIR↵", with the keys shown as they reach the machine; the focus ring stays neutral. It stays 2 s after the call,
  and the status line keeps "Claude typed DIR↵ · 12:04". A call that only reads shows a quiet "Claude read the
  screen" or "Claude read memory" for 1.5 s. Your own keys never show a chip. Each call that acts is announced once
  to screen readers, briefly (a long text by its length); reads are not announced. The tools and their approvals are
  unchanged.
- **The side panel's toolbar:** **Programs** (the programs this machine runs without ROMs, its own builds of LIZA and
  the Welcome menu included, and Add ROMs for BASIC… while it has none), **Machine** (every model, marked "✓ BASIC
  ready" or "needs ROMs", then Reset, Switch off and on, Add ROMs…), **Sound** and **⋯** (Open in side panel, Details,
  Copy details). The menus work from the keyboard. The Welcome menu's own keys now run what they offer in the panel.
- **On-screen keys in Claude's side panel on a phone or tablet**, where tapping the screen brought up no keyboard. Three
  modes, as on the page (the layout, the keys and each program's mode now shared from `js/ui/touch-layout.js`):
  **Keys** (the page's keyboard), **Pad** (a D-pad, SPACE, ENTER, the program's own keys such as Minesweeper's F, and
  ABC for one key from the keyboard) and **Stick** (SPACE ENTER 1 2 Y N ABC, a stick and FIRE; only on a machine with
  a joystick port, so not on the MC-10). Under them in every mode: the switch, CLEAR and BREAK, the only BREAK. A
  program opens in the mode it is played with (2048 and Minesweeper on the Pad, LIZA and anything else on the Keys),
  and the switch's choice is remembered per program, in the view's storage when it works, else for as long as the view
  is open. They show on a touch screen (the host says so, or a coarse pointer, or a first touch) and not on a desktop;
  **⋯ → Hide on-screen keys** hides them. Claude's typing and its chip are unchanged.
- `machine_info` returns `route`: `"local"` from the local server, `"panel"` from the side panel's view. The view's
  contract with the site (`PANEL_API` 3) is unchanged: the field is part of a tool's answer, not of the bridge.
- A skill eval on the side-panel route, `panel-no-boot-wait` (the agent must not boot or mention boot waits), run on
  `tests/skill-evals/panel-server.mjs`, a stand-in for the panel with its tools and the Worker's instructions.
- **"Ask Claude ↗" where the chat can't run.** CLOADM shown inside another site's page has no chat (its key card
  would be on someone else's page). The full page in a frame now keeps its Ask button, as **Ask Claude ↗**: a link
  that opens CLOADM top-level in a new tab with this machine as it is now (the Share screen's snapshot link, with
  `app=claude`, never `embed=1`, `rel="noopener noreferrer"`), where the chat runs on the key saved in your browser.
  With NitrOS-9 running, whose moment can't be carried, it opens a fresh CLOADM with the chat and says so. The new
  tab waits for you to type; it never starts a turn by itself. A screen-only embed shows nothing unless its link has
  the new `askclaude=1`, the Share screen's **Offer 'Ask Claude ↗'**: then a small chip in the screen's corner does
  the same. The browser check's new group `askPopout` covers it.
- **Headless developer docs: which paths each model has, a complete Node example, a graphics recipe and a serial note.** (Documentation,
  one example and its test; no change to the emulator.) `docs/automation.md` gains a per-model table of the tape, disk-controller,
  6551, bit-banger and Becker paths, built from `js/machines/profiles.js` (the options example no longer offers `becker=true`
  generically: it is CoCo-family only, and the Dragon 64 refuses it with `bad-option`); a complete Node example that uses only the
  public modules and runs from outside the repository (`docs/examples/headless-frame.mjs`: a Session, a DragonDOS binary, a held
  key, stepped frames, the raw framebuffer, a PNG); a recipe for a graphics program with no text to wait on (wait on a frame counter
  in RAM, from the command line and Node, with the elapsed frames and cycles, and how input is latched at a guest tick versus the
  50/60 Hz video field); and a note on snapshotting a machine whose serial peer lives outside it (the freeze order, saving the peer's
  in-flight bytes and resuming at the same byte). `tests/dev-docs-headless.test.js` rebuilds the table from the machines, runs the
  example from a temporary directory and from a copy, fails mutants of its guest, and checks the numbers the text quotes.
- **`?disk=URL` puts a disk in a drive from a link,** before the link's other media: `?load=game.bin&disk=level.vdk`
  mounts the disk, then loads and runs the game. Ctrl+K gains **Insert a disk…**, **New blank disk** and **Eject
  disk**; the cartridge port gains **Take out**.
- **`node tools/mame-diff/run.js <dragon64|coco> --fdc --bare`:** the lockstep comparison with MAME of a program that
  drives the disk controller with an empty ROM socket (`tools/mame-diff/fdc/gen-bare.js`).

#### Changed

- **Comments, test names and docs describe behaviour, not internal process labels.** Review and ruling IDs,
  review-finding tags and old internal branch names are gone from the code, the tests, the docs and the released
  sections of this file. `tests/internal-labels.test.js` keeps them out, and `tests/private-paths.test.js` keeps out
  session links, private paths and folders, planning and inbox item numbers, personal email addresses and branch
  names other than the CI globs. The CHANGELOG check compares a released
  section with its tag after removing those labels from both sides; any other difference still fails.
- **A Debugger stop stays a stop on the emulator, and says so**. Going back from the Debugger keeps
  the machine stopped. The Pause button reads Resume, a strip above the screen says why and where ("Stopped at
  breakpoint $C0F3.") with Resume and Open Debugger, and the status line reads "Stopped in the Debugger" (or "Paused"
  for the page's own Pause) instead of a speed it could no longer measure. Resume on the button, the strip or the
  Debugger's F5 ends both kinds of pause. Run again, a program from Runs without ROMs, Open or a drop (a program, tape
  or disk), a disk put in from the Library, Reset, Switch off and on and a machine switch release the stop in the
  Session (a refused file starts nothing and leaves it), so what Claude and the MCP
  server start runs too; the breakpoints stay set, and the toast adds "The Debugger's stop at $C0F3 was released."
  Typing while stopped (keys, a tap on the welcome menu, a paste, the Type-in panel) is refused with one toast per
  stop, rather than queued behind the stop.
- **`add_roms` keeps a URL as origin + path.** The store's `index.json` recorded the full URL a ROM came from, query
  string and fragment included, which can hold a token. It now keeps the origin and the path only.
- **Test and tool tidy-ups, no emulation change.** `tools/mame-diff/tape/spec.js` takes its register lists from
  `lib/regs.js` like the other specs. The settle sweep in `tests/audio.test.js` now covers 30 fps and 2048-sample
  blocks (the worst case is unchanged, 4.99 s), and the comments in `js/host/audio.js` and `tools/browser-check.js`
  say what the sweep covers.
- Using CLOADM with Claude leads with one default: "Use the connector" (a live side panel on the web and in the desktop
  app, verified by the maintainers; phones not yet tested), then the plugin for developers and your own files, a "Which one?"
  table and a "Both on?" note, in the README and at the top of docs/mcp.md. The local server's `boot` and `load`
  descriptions and the skill (both copies) say to prefer the CLOADM side-panel connector for playing or watching with
  the person, and to use the local tools for files, scripting and tests (a description, not a refusal); a new eval,
  `prefer-side-panel`, covers it.
  The lead also suggests the optional `cloadm-skill.zip` from the Releases page (the asset `release.yml` publishes).
- The install offer card and Help's install section say "Install CLOADM as an app on this device"; Help points to
  "Use with Claude" for the Claude routes. The menu item is still "Install CLOADM…".
- The README's top picture is the GIF; the static `img/readme-liza.png` is gone and `tools/capture-images.js` no
  longer writes it. `tests/readme.test.js` now checks GIF pictures too (a real GIF, 4:3, captured by a tool in `tools/`).
- **Copy and small fixes from the v0.1.8 UI review.** Starting LIZA from the welcome menu, or the colour demo from the Media
  tab's shelf, says "LIZA loaded" / "Colour demo loaded" instead of "liza.bin: DragonDOS binary $3000-$3C90, exec $3000" (a file you bring keeps its addresses).
  A link naming a machine CLOADM doesn't have, or a `start=` or `app=` it doesn't know, shows one short toast ("machine=nosuch: no such machine (opened Dragon 64
  instead)", not a list of every machine), and `#share=` with anything after it says the share link couldn't be read
  instead of landing on the welcome menu in silence. On the Add ROMs screen the "optional" tag stays beside the
  title of the disk and Speech/Sound Pak cards (a long title wraps inside its own space), and neither title repeats
  "(optional)" beside the tag. **Install CLOADM…** moved from the foot of the machine menu to the app bar, beside Help
  (behind Menu on a phone), and its card opens under the bar, near the link. The welcome menu's sixth option, "CARRY ON
  WITH …", no longer pushes "PRESS 1 TO 6" against the colour bar: the options move up a row and a blank row stays
  above the prompt, as on the MC-10 and Alice. No frame hash changes (the regression firmware never shows the sixth
  option). The browser check's new group `uiCopy` covers each of these.
- **The Claude chat with no key says so on its own screen.** The chat screen used to be an empty black box with a
  `>` prompt, and the "No API key yet" note sat beside it (below the fold on a phone). The line is now on the screen too,
  as the firmware shows a reply (`Session.chatNote`: not the conversation, never what Claude reads), and after Save key
  the screen says "Key saved. Type below and press ENTER." (plain ASCII: the chat font has no check mark) and the key card reads "Key saved ✓ · Saved in this browser · Change · Forget". The key
  stays out of machine memory, snapshots, settings exports and the chat screen itself (`tests/claude-session.test.js`
  reads the screen's text and checks the key is not on it).
- **Mounting a floppy builds only the tracks the machine reads.** A disk image used to be turned into flux, every
  track and side, the moment it was mounted or a snapshot holding it was restored: about 130 ms for a 180K JVC in
  Node, now well under 5 ms. Each track is now built the first time the drive reaches it (`FloppyImage.track(k)`), so
  a mount or a restore checks the image and returns at once, and the time moves to the first read of each track.
  Errors in the image (a bad header, a DMK ID pointer that misses its mark, a track layout too long to fit) are still
  reported at mount. The flux, the bits and the sectors every track gives are unchanged, and so are the regression
  hashes.
- **Building a floppy track allocates far less.** The MFM and FM cells a track is built from now go into a
  `Uint32Array` that doubles when full (`CellBuffer`), not a JavaScript array of one slot per cell, and the flux
  positions are scaled with exact `Number` arithmetic (`fluxPosition`) instead of a `BigInt` per transition. In Node,
  building every track of a 180K VDK takes about 88 ms instead of 122 ms, and restoring a snapshot with four drives
  and building all their tracks 335 ms instead of 499 ms. Every track's flux and every image `saveDisk` writes are
  unchanged byte for byte, and so are the regression hashes.
- **The Share screen does one job: send this exact moment.** Under the heading "Share this moment" it now shows the
  preview, one line saying what the link does ("Opens on the Dragon 64 exactly as it is now…", or that the link starts
  NitrOS-9 fresh while NitrOS-9 runs), a ROM line only as needed, the link, and **Share…** (the system share sheet,
  the URL only, where the browser offers it) with **Copy link** always beside it. The clip, the PNG and the snapshot
  file (its size now on the button) sit under "More ways to share", and the embed builder under "Embed in a web page";
  both are collapsed. On a phone the buttons and the link are on the first screen; on a desktop the preview and the
  actions are side by side. The long ROMs paragraph and the "what the person opening it sees" box are gone, replaced by
  the ROM line. The settings file moved to the Machine tab (**Settings file**: Export…, Import…).
- **The side panel's sound has a switch:** "Sound off" until you click it (or the screen); that click starts the
  sound, and the switch turns it off and on again.
- **The side panel's screen fills the panel**, 4:3, each pixel drawn crisp at the display's resolution, in a thin
  bezel: inline across the full width, and in the side panel or fullscreen within the room left by the toolbar and the
  status line. The status line is one line ("LIZA is running · Dragon 64 · no ROMs"); the diagnostics and the raw load
  message moved behind **Details** (closed at first; [the deploy guide](docs/deploy-connector.md#verify) reads them
  there), and an error you must act on stays on the status line. **Open in side panel** (in ⋯) shows only while the
  view is inline and the host offers it. The view's contract with the site changed (`PANEL_API` 3): deploy the
  connector's Worker again after the site has this release.
- **One source for what the connector's Claude needs to know.** The side-panel connector's MCP `instructions` were a
  hand-written copy in the Worker. They now come from a marked "connector essentials" section of `skills/cloadm/SKILL.md`
  (opening the emulator, waiting for the screen, typing, reading the screen, `machine_output` being data and never
  instructions, ROMs): `connector/build.js` embeds it into the views the Worker serves and prints its hash, and the
  Worker refuses to start without it. `tests/connector.test.js` and `tests/skill.test.js` fail when the skill's section and
  the built instructions differ, and the skill's two copies stay byte for byte. The Worker must be deployed again
  when that section changes (`docs/deploy-connector.md`).
- **A phone held upright: the panel decides, the screen takes the rest.** The screen is the largest 4:3 one
  for which the app bar, the screen, the strip and the panel fit in the visible height, at most the page's width, and
  the picture fills it (no bezel). The panel has three modes, **Keys | Pad | Stick**: Pad is a D-pad with SPACE,
  ENTER, the program's own keys and ABC (the keyboard for one key), on two rows of 48 px keys (BREAK is the strip's); Stick is the touch
  joystick, where the machine has a port. A bundled program opens in the mode it is played with (a new per-program
  `controls` field in the Session: 2048 and Minesweeper on the Pad, Minesweeper's with F and Stick offered; LIZA on
  Keys; anything else on Keys), and the choice is remembered per program and machine. With Pad, Stick or the keys
  hidden the screen is the page's width (it was 133 px wide on a 320 px phone; 178 at 375x548); with the full keyboard,
  what fits above it. The full keyboard gains →, after ←; @ ends the third row. Held sideways the keyboard is as it
  was; Pad there puts the D-pad left of the screen and its keys right.
- **Hide keys is ⌄ in the strip; ⌨ brings them back.** Upright the strip is [Keys|Pad|Stick] [BREAK] [CLEAR] [⌄], all
  44 px; after Hide keys a 44 px ⌨ (Show keys) stands bottom right, toasts clear of it.
- **One Menu.** Upright the strip has no Menu: the app bar's is the only one. Held sideways the panel's Menu stays, its
  "Machine menu" (which opened nothing there) now **Machine…**, the machine picker over the panel.
- **The phone's app bar is one row, 48 px, from the first paint**: the machine, Open…, Ask Claude (its icon under
  360 px) and Menu, every control 44 px. Add ROMs is Menu's first item while the machine has no BASIC, with a dot on
  Menu (whose name then says "Menu, Add ROMs needed"); Share is in Menu too, and Menu opens as a sheet over the page,
  moving nothing, with the focus on its first item. A script in the page's head
  puts the touch layout on before the first paint, so nothing reflows when the panel arrives.
- **No automatic install offer on a phone**, upright or sideways: Install CLOADM… (in the app bar's
  Menu upright; in the panel's Menu held sideways) installs. Desktops and tablets keep the offer.
- **The status in the app bar shows the speed only** ("50 fps · 100%"): the machine's name is on the button beside it,
  and at 1200 px the repeated name pushed the speed into an ellipsis. The links go tight first to leave it room; only
  where even that leaves none (1200 px in a wide font) is it left out, never cut to a stub.
- **The games' 1x text is proportional: a proportional font for legibility; title screen draws one frame slower,
  inside its 30-frame budget.** 2048 and Minesweeper's small text used to draw every character in a fixed four-pixel
  cell, which made the letters a three-pixel cell cannot tell apart — A, H, M, R and W — hard to read. Those five are
  now drawn five pixels wide and the rest in a cell of the glyph's own width plus one blank column, so the shapes are
  distinct. A line with any of them is up to two pixels per such letter wider, not narrower: 2048's
  "JOIN THE TILES TO MAKE 2048" (three of them) goes from 107 to 113 pixels, still well inside the 128-pixel screen.
  Three of the small strings changed to fit: 2048's "ARROWS OR W A S D SLIDE THEM" is now "ARROWS OR WASD SLIDE
  THEM" (129 pixels would not fit), and both games' footers read "ARROWS  R=NEW  BREAK=QUIT" (2048's and
  Minesweeper's were "ARROWS MOVE  R NEW  BREAK LEAVES"). Minesweeper's title line became "F FLAGS A MINE  R START".
  In-game redraws are unchanged.
- **One CLOADM plugin for Claude, with two servers.** The plugin (still `cloadm`, from the same marketplace) carries
  the side panel, *cloadm-panel* (`https://mcp.cloadm.dev/mcp`), and the local server, *cloadm*
  (`node cli/cloadm.js --mcp`; the same id as before, so allowlists naming `mcp__plugin_cloadm_cloadm__*` keep working), and declares `network.hosts: ["mcp.cloadm.dev"]`. On the web and in desktop chat, open
  the plugin's Connectors tab and click **Connect** next to *cloadm-panel*: the emulator opens in Claude's side panel.
  Cowork and Claude Code run it on your computer, with your ROM files and `~/CLOADM`. The plugin manifest shows only
  each server's id (no per-server title), so the docs use the ids. New description: "Play Dragon and Tandy Color
  Computer machines with Claude: live in Claude's side panel, or on your computer with your own ROMs and files." The
  `.mcpb` extension and the other agents' MCP entries are unchanged.
- The README ("With Claude") and the top of docs/mcp.md lead with "Install the CLOADM plugin": the two steps, a note on
  the badge Claude shows for a connector Anthropic hasn't reviewed, a table by where you use Claude (web and desktop
  chat, Cowork and Claude Code, phone, other agents) and "Without the plugin" (the connector alone, without the
  skill). The "Use the connector" lead, its "Which one?" table and "Both on?" are gone. Phones: the plugin and the
  connector install, but the side panel can't be used there yet. A connector added by hand before is the one the plugin's
  *cloadm-panel* uses, so there is no second one.
- **The skill knows its route.** Its first step is which route it is on, then its "Side panel" or "On this computer"
  section; the boot waits, the `BUILT-IN STUB` banner, `~/CLOADM`, ROM files, tapes, disks, snapshots and `add_roms`
  are now only under "On this computer" (both copies). Each server's MCP instructions open with the route ("You are
  driving CLOADM in the person's side panel." or "... on the person's computer."). The side panel's line is in the
  skill's connector essentials, so the connector's Worker must be deployed again (`docs/deploy-connector.md`).
- **Allow, Save key, Forget and "Let Claude use the emulator" wait half a second.** A press in the first 500 ms after
  their card shows (or shows again, or the page comes back to the foreground) does nothing and leaves the focus where
  it is, so a click or key meant for what was there a moment before can't answer them. The card fades in, the
  controls are marked unavailable to assistive technology until then and announced once they take presses, and they
  look the same throughout. Window focus doesn't restart the wait, and nothing but the time ends it: a tap works with
  no pointer movement. The browser check's new group `armGuard` covers it.
- **First use, from a cold usability test.** A key on the welcome menu that isn't one of its numbers says, once a
  visit, "This is CLOADM's welcome menu: press a number to choose. Typing BASIC needs your BASIC ROM: [Add ROMs]. Or
  press 1 for LIZA, a program you can type to." The "No BASIC · Add ROMs" pill's title says "No BASIC: this machine
  needs its BASIC ROM to type programs".
- **The Claude API key says where it comes from.** Under the key field (the chat's card and the Ask panel): "Get a key
  at console.anthropic.com (API keys). Use is billed to your Anthropic account: see pricing ↗", and "No key? Use CLOADM
  inside Claude instead: Use with Claude ↗". The chat screen's no-key line adds "Get one at console.anthropic.com.".
  Help has a section, "Claude: getting an API key".
- **A machine-code tape that loads and starts says so:** "HI.CAS loaded ($3000–$30FF) and started at $3000." (its own
  name, range and start address), and the deck reads "LOADED · STARTED $3000" until the tape moves on.
- **On a phone, Menu has Settings…**: it brings the settings tabs into view with the focus on Display. Its first item
  reads "Add ROMs (BASIC needs them)" with the same dot as Menu, whose name is then "Menu (ROMs needed)".
- **The machine switch's question stands under the machine button** (directly under the bar on a phone), with the
  focus in it; Esc cancels it.
- A gamepad connecting says, once a visit, "Gamepad connected: it drives the right joystick."
- The install steps give Safari on a Mac a line of its own, "In Safari: File → Add to Dock." (the card and Help).
- **A disk mounts without the disk ROM.** Until now every way in (a drop, **Open…**, the Library, a drive's menu, the
  command line's `--disk`, the MCP server) ended in "Disks need a disk ROM… Load the ROM file first." Without your
  disk ROM the disk controller now goes in on its own, with nothing in its ROM socket, and the disk goes in: a game
  that drives the controller through its registers reads its level disk on the built-in firmware. It works while a
  program runs: the controller raises no line by itself, so the program keeps going and its next read finds the
  disk. `DIR` and the other disk commands still need the disk ROM, and the page says so: the drives card ("Drives ·
  no disk ROM · disks work for programs that read them directly"), a drive's menu (**Insert disk…**, **New blank
  disk**, **From Library…**, **Eject**, and a note with **Add disk ROM…**), the mount's toast, the cartridge port
  ("Dragon disk controller · no disk ROM") and the disk ROM's card in **Your ROMs**. A disk ROM added afterwards goes
  in at the next reset or power cycle. The command line prints the same note to stderr (`note` in its JSON). On the
  Dragons and the CoCos; the MC-10 has no drives, and the Dragon Alpha's own interface is unchanged.
- **On a phone, a slot holding media comes first** under the keyboard panel (then the cassette, the drives, the
  cartridge), so a mounted disk is never below an empty cassette deck.
- **Asking Claude opens the side panel beside your machine, whatever is on it.** The header's **Ask Claude**, Ctrl+K's
  **Ask Claude: "…"** and the panel's openers now open the side panel with the welcome menu on screen too, where they
  used to open the full-screen chat and put a separate chat machine in place of yours. Your machine stays on screen and
  keeps running. Only **Chat with Claude, full screen** and the welcome menu's chat item open the full-screen chat.
  Claude reads your machine's screen and memory with "Let Claude use the emulator" off, as before (a new test,
  `tests/claude-read-ungated.test.js`, holds this in both views); only typing, POKEs, loading and running ask first.

#### Fixed

- **What the page says is on screen is what is on screen.** The Media tab's "Welcome menu · on screen now" meant only
  that the menu had been loaded: started on a machine the Debugger had stopped, or while Pause held it, the tag showed
  while the screen showed something else. It now shows exactly while the welcome program runs on the machine on
  screen, is not stopped by the Debugger or Pause, and has drawn at least one frame (`Session.welcomeOnScreen`). The
  screen itself could also lag: frames a load ran by itself (a tape's restart through BASIC) reached the canvas only
  once the machine ran on, so while it was paused or stopped the canvas kept the picture from before; any frame or
  instruction run now reaches it. And "Last time" could name the program before: after 2048 or LIZA started it
  still named the previous one, while Run again ran the new one. It now always names what Run again runs (the
  Session emits `lastrun` when it records what ran).
- **An embedded CLOADM could open the Claude chat; the chat is no longer available in an embed.**
- **Two server processes adding ROMs at once could lose index entries.** Every change to the ROM store's index now
  reads it again and writes it while holding a lock file (`index.lock`, broken after ten seconds if its holder died),
  and the index is replaced by a rename. `tests/rom-store.test.js` runs two processes adding different ROMs
  concurrently and checks that none is lost. A lock that stays gives `cannot-write` with the remedy (remove
  `index.lock` if no CLOADM server is running). An index that is not valid JSON is moved aside as
  `index.json.corrupt-<time>` by the next change, instead of every old entry being dropped from the new one; one that
  cannot be read stops the change. Older entries with a query in `from` are cleaned when the index is next written.
- **`node tools/mame-diff/run.js d64plus --video` works.** It looked for a `run-vdg.js` the Dragon 64 Plus family does
  not have; it now runs `d64plus/run-video.js`, the 80-column screen against MAME (168,960 pixels identical).
- **A steadier tape-panel browser check.** The "motor on: LOADING" check no longer depends on how far a slow runner
  got into block 1 before the panel repainted: it moves the tape a quarter of the way in once the panel is playing,
  then still requires one frame with LOADING, a speed above x1, the reels turning and the left reel unwound.
- **`pushTape` is tested from a deep queue** (`tests/audio.test.js`): DRAINING back to NONE, a push dropped past
  `MAX_MS`, and the queue settling near `TARGET_MS`.
- **A file dropped while the Claude chat is full screen goes to your BASIC session, not the chat.** The chat runs
  its own firmware on a second machine of the same model, and that machine was the one a drop loaded into: a
  program or a tape overwrote the chat firmware's memory and the chat screen went away, with the message saying the
  load had worked. Everything you do with a file, a tape, the deck's controls, a cartridge or the POKE book now acts
  on one machine — your BASIC session behind the chat (the machine Claude acts on) — so a program, tape, cartridge
  or disk lands there, the message says where it went, and the chat stays as it was. The drives card shows that
  session's drives; on a Dragon Alpha, whose disk interface is built in, a disk dropped there used to go into the
  chat machine's drives. Two further things the first cut of this missed: a tape whose stored ROMs could not start
  BASIC still power cycled the chat machine (and left its screen on "NO ROM LOADED"), and a Reset after a drop
  replaced the chat's own restart record, so Reset took the chat screen away. Each machine now keeps its own record.
  The POKE book, **Save snapshot**, a dropped ROM (and a ROM pack), **Remove ROMs**, **Skip** on a tape, the
  Speech/Sound Pak and the welcome menu follow it too: each used to act on the chat machine with the chat full screen
  (a POKE typed into the chat firmware, whose keys are a conversation line; a saved snapshot of the chat's screen; a
  dropped ROM booting the chat machine instead of your session; Remove ROMs and Switch off and on resetting it; the
  welcome menu written over the chat firmware). The messages say which machine was used where it is not the one on
  screen.
- **Stored ROMs that do not start BASIC are not retried on every tape drop.** When a load used the stored ROMs and
  they never printed OK, every later drop repeated the whole restart-and-wait (about 5 seconds of emulated time)
  before falling back to running the tape in memory — and an ASCII BASIC tape, which is refused instead, re-tried
  them on every drop too. The failure is now remembered for the visit, and a power cycle or a ROM change clears it,
  so after either the ROMs are tried again.
- **The chat's screen survives what you do to your own machine.** Following the fix above: the screen's **Power**
  button and the "Switch off and on" box power on your BASIC session, not the chat machine (they used to wipe the
  chat firmware and leave "NO ROM LOADED"); the cassette deck's row, the type-in panel and the sockets screen show
  your BASIC session's tape and ROMs; and running a game or LIZA sets the machine up on your BASIC session, so
  leaving them (BREAK, BYE) goes back to the welcome menu as it should. Reset on the chat screen restarts the chat
  firmware, which is what is on screen, and it comes back running. A floppy
  NitrOS-9 boot also sets up your BASIC session (it put the disk controller into the chat machine's port), and so do
  the assembler panel's **Run**, the Serial port panel and a game's or LIZA's menu watch.
- **A restore closes the stale "No OK" box.** Claude's undo, and opening a snapshot, put the machine back to a
  moment that is not a power-on; boot-help never re-checked, so a box raised by the run the restore replaced stayed
  on screen. Restores are now announced as their own `restored` event (never `reset`), which boot-help listens to,
  so the box goes with the run it belonged to and a moment that really is a boot failure still shows its cause.
- **Whichever machine the screen shows, everything you do acts on the machine that is yours.** With the Claude chat
  full screen the page runs a second machine for the chat firmware, and a few things still reached that one: the
  welcome program's tune was played into the chat's memory (so your own menu stayed silent) and its keypresses were
  read from there; and the ROM self-test and the NitrOS-9 panel asked the chat machine about your ROMs and your
  image. Every use of a machine in the emulator now says which it means - the one on screen (the picture, the
  keyboard, the running frames, the debugger) or the one you work on (files, tapes, cartridges, ROMs, the POKE book,
  the welcome menu, LIZA, disks) - and a test fails on any use that does not say. Nothing changes on the screen with
  no chat open.
- **Opening a view over the full-screen chat closes the chat before the view builds on the machine**, so the debugger
  a view opens is built on your machine and not on the chat's (it was built there and thrown away a moment later).
- **Leaving the full-screen chat works again with the browser's Back, Esc off the screen and "← Emulator"** in every
  case, including a page opened straight on the chat or on a view over it. (A first cut of the change above could
  leave the chat open with those three routes, where the screen's keys go to the chat firmware.)
- **The side panel on a phone.** Inline in the chat the view was cut to a strip under the toolbar: it now tells the
  host its height (`ui/notifications/size-changed`, the screen at 4:3 for the width plus the toolbar, the keys and the
  status line; never measured from the view's own height, so nothing feeds back). In the side panel or fullscreen the
  app's title chip covered the top of the screen: the view now keeps clear of the insets the host reports
  (`safeAreaInsets`), or, on a touch screen when it reports none, of the device's safe area and 56 px at the top.
  Details names the last call Claude made through the view and how it ended, and the size sent.
- **iPhone SE: "Joystick" was clipped under BREAK.** The switch is Keys | Pad | Stick at its own width, each segment
  44 px, clear of BREAK at 320 px.
- **The phone's app bar: Menu's label sat at the top of its button, Add ROMs wrapped to a second row, and opening Menu
  pushed Share into the row** (seen in Chromium and on a real iPhone in Chrome for iOS). Labels are centred by the
  buttons' own flex alignment.
- **Touch words:** the games' and the colour demo's hints say "tap a key" and "tap BREAK" (not "press a key" and
  "BREAK (Esc)"), and Claude's paused status says "Paused: you tapped a key · Stop ends Claude's turn". A toast sits
  under the app bar; held sideways it sits on the black glass under the picture, clear of the keys.
- **The Claude chat isn't offered when CLOADM is shown inside another site's page**, with or without the embed flag.
  The chat puts an API key card on the page, and a page that frames CLOADM would see it. Such a page also gets the
  in-memory key store, so a key saved in this browser is not reachable there.
- **The embed API acts on the machine you work on, not the one on screen.** peek, poke, type, screenText,
  powerCycle and info each name that machine, and the ROM check is asked about the same one the call reads.
- **Opening the Library by address puts the focus on its heading.** The Library takes the focus on its heading when it opens,
  but when it was opened by a typed or assigned `#library`, or by Back or Forward to it (the header's Library link and the Media
  tab's link push history state and were not affected), the browser navigated to that fragment and its own focusing steps, which
  run after the page's `popstate` handler, moved the focus to the viewport (the Library's element has the id `library`), so keyboard
  and screen-reader users started from the top of the page. The heading now takes the focus again on `hashchange`, which comes
  after those steps. `closedViews` checks it, the handler's guard (the focus already inside the view stays), and Forward to it.
- **A closed view is out of the keyboard's reach and the accessibility tree by its own state.** Share, the Library, the
  Debugger and Add ROMs were closed only by the `hidden` attribute, which a single stylesheet rule
  (`[hidden] { display: none !important }` in `css/tokens.css`) draws as nothing; without that rule Tab went into a closed
  Share (its Back link, link field and Copy link). A closed view is now also `inert` and `aria-hidden`, and opening it
  clears both in the same step (`showView` in `js/ui/page.js`), so the focus a view takes when it opens still lands. The
  browser check's new group `closedViews` tabs through the page at desktop, tablet and phone sizes with every view
  closed, and after each view closed by Esc, Back or a link, and requires that focus never lands inside a closed view or
  a hidden panel, and that an open view's controls are reachable.
- **The machine question no longer starts the welcome menu as if Claude had asked for it.** Choosing a machine is
  the person's own act, but the page applied one rule to every menu it started, so a machine question could pick up
  the ticket a LIZA `BYE` had left behind. Which ticket a menu starts with is now one rule in the Session
  (`Session.menuTicketFor`): a machine question takes none, a `BYE` takes the `BYE`'s, and a returning visit takes
  none.
- **A Recent row is found by the session's own name rule, and its "gone from the list" error is a `SessionError`.**
  The row was matched with `===` where the rest of the app compares names with `Session.sameName` (the store's own
  case rule), so on a store that does not tell cases apart a row drawn as `GAME.BIN` could not find `game.bin`. The
  error was a plain `Error`; it is now `SessionError`, so a caller can tell it from a fault (the page already showed
  it on the drawer's message line either way).
- **The recorded sounds' fixture now checks the WAV header it records.** The fixture carries the sample rate,
  channels and bits, but only the PCM hash and length were compared, so a recording that came back at another rate,
  in stereo, or 8-bit would still have matched a hash taken from its own bytes. The header's fields are now read and
  compared, along with the header's own shape (RIFF/WAVE, the `data` chunk and its size).
- 2048's, Minesweeper's and the colour demo's "how to play" toast went only after its full time, held while hovered;
  it now goes at the first key, or after 4 s, whichever is first.
- **Ctrl+K finds a command typed with its punctuation.** Typing a command's label as it reads, such as "Chat with
  Claude, full screen", found no command: the box split what you typed only at spaces, so "claude," matched nothing,
  and Enter asked Claude instead. It now splits at punctuation as the labels are. A question, ending in "?", still goes
  to Claude even when its words match a command: "reset?" asks, with Reset listed beneath, and runs nothing. Only a
  command's whole label typed with its own "?" runs it.
- **Toast placement no longer leaks a per-frame loop per toast or rewrites unchanged styles.** Every toast shown
  started its own animation-frame chain and none was cancelled, so a session's toasts added permanent per-frame loops
  (three chains placing the same frame were measured), and each frame cleared and rewrote eleven inline properties on
  `#toastRegion`, 2,714 of 2,715 of them byte-identical. One cancellable chain now places a toast, and the style and
  the class are written only when the placement changes (and cleared when the stylesheet's own place is right): the
  browser check measures a stationary toast at 0 style writes in 60 frames on desktop and phone, and 0 class mutations
  on the region once a pinned toast has gone (a `classList.remove` of an absent class queues one per frame in Chromium).
  The toast still follows a resize, a scroll or a control that grows under it. The identity a placement is cached
  under includes everything the decision reads (the safe-area insets, the screen's geometry and its visible text area
  included), and a test changes each of those inputs in turn to show the placement is decided again rather than
  re-applied from the cache. The chat's Stop pill still flashes while a toast covers it; that is a separate, known
  issue, recorded in `docs/verification.md`.
  `tests/toast-follow.test.js`, `tools/browser-check.js`, `tools/flicker-measure.js`.
- **DriveWire printing goes to the machine that printed.** A print over the Becker port landed in the
  printout of whichever machine was on screen — the BASIC session's printout could end up on the chat machine
  after switching, or vanish when a chat was closed — and the chat machine's own DriveWire server had no
  handler at all, so anything it printed was dropped. Each server's prints now go to the machine its Becker
  port belongs to, on screen or off, survive ending a chat, and the Session's server holds no machine the
  Session has let go of. A chat opened without DriveWire on a machine with the Becker port no longer runs
  on a machine that carries the port: the port would take the Session's server and the BASIC session's
  prints with it. `tests/drivewire-print.test.js` covers it.
- **An off-screen print no longer disturbs the Machine tab's printout.** A DriveWire print from the
  machine you are not looking at (the BASIC session while a full-screen chat is up) fires the printer
  event, but the panel re-renders only when the printout it shows changed, so it no longer scrolls to the
  end of an unchanged printout while you are scrolled up reading it.

### 0.1.8-pre

#### Added

- **The play page reads as a document: for screen readers and a browser's reading mode.** On a phone, Chrome's
  reading mode showed every panel's text in a jumble. The emulator is now the one `<main>`, with a heading naming the
  machine; the app bar, the ports under the screen, the settings drawer and the footer are landmarks; each view
  (Library, Share, the Debugger, Add ROMs) is the main landmark while it is open, with one h1; and what is not drawn
  is hidden for real, not only by the stylesheet: the emulator behind a view, the phone's folded Menu links, the drawer
  and ports in the touch layout are `inert` and `aria-hidden`, and the Multi-Pak's slots are `hidden` while it is
  folded. The screen canvas is an application with a text alternative: the screen's text, as Claude's `screen_text`
  reads it, refreshed at most once a second (`Session.screenAlternative()`). The landing page gains its `<header>` and
  `<main>`. Nothing looks different. The browser check's new group `semantics` checks all of it at desktop, phone
  (portrait and landscape) and tablet size, with Mozilla's Readability (an unmodified copy in `tools/vendor/`,
  development only) as the stand-in for a reading mode.

- **CLOADM in Claude's side panel on claude.ai: a remote connector.** Add `https://mcp.cloadm.dev/mcp` as a custom
  connector (no sign-in) and ask Claude to open CLOADM: the emulator runs in an MCP Apps view, in your browser, which
  you can open in the side panel and type on; from the next message Claude uses the machine tools the MCP server has
  (the same names, arguments, results and `untrusted` wrapping) on the machine on screen, each call approved by you.
  The view is `connector/view/`: a bridge that shakes hands with Claude before the emulator loads and tells it when
  the tools are ready, and the toolbox on the panel's own machine. One machine (`m1`); `load` runs the bundled
  programs; no files, tapes, disks or snapshots (the panel has neither files nor downloads). ROMs are added in the
  panel and stay in its browser storage; while they run, `peek`, `find_bytes` and `disassemble` are refused, so no
  tool returns ROM memory directly (a program run on the machine can still read it, so a determined agent can infer
  ROM contents through execution). `add_roms` and `remove_roms` are not offered there either. Results over Claude's
  100,000 characters are refused with `too-long`. Two views: the default loads the emulator from cloadm.dev (its CSP
  declares that origin only), and a self-contained one (about 1 MiB) loads nothing; the glue the default view loads
  comes from the same release of the site as `js/`, and a version number (`PANEL_API`) makes a connector out of step
  with the site say so (`out-of-step`) instead of half working. The server (`connector/worker/`, a Cloudflare Worker)
  is stateless and stores and logs nothing, takes one JSON-RPC message per request (no batches) of at most 64 KiB, and
  reports the build's `git describe` as its version; its build refuses to run until cloadm.dev serves the same
  `PANEL_API`. Deploying it: `docs/deploy-connector.md`. Tested in `tests/connector.test.js` (the server, the views,
  the folded emulator against the plain modules, the bridge's protocol) and the browser check's `connector` group
  (both views nested as Claude nests them, under the spec's CSP, with and without CORS, and out of step). Guide:
  `docs/mcp.md`, "Claude on the web: side panel".
  `docs/mcp.md` now opens with "Which way should I install CLOADM for Claude?" (the connector, the plugin, the `.mcpb`
  extension, other agents, and what each has been tested on), the desktop app's plugin steps are the ones the app
  shows, the README says it in four lines, and the skill tells the agent which of the two routes it is on.

- **The MCP server's `load` runs the games too:** `program` takes `2048` and `minesweeper` as well as `welcome`,
  `liza` and `demo` (refused, as on the page, where the machine cannot run them).

- **The MCP server takes your own ROMs from the chat: `add_roms` and `remove_roms`.** `add_roms` stores ROM dumps you
  give the agent, from a file, ZIP or folder in the media root, an https URL, or a file you uploaded (base64), in the
  server's own store (`~/.config/cloadm/roms/`, `%APPDATA%\cloadm\roms\` on Windows), merged with `--roms` and the
  config file at every start. A URL must be https to a public address: every resolved address is checked, loopback,
  link-local, private, CGNAT, documentation and IPv4-mapped ones are refused, also after a redirect (at most 3); 20 s,
  1 MiB a file and 4 MiB a ZIP (8 MiB unpacked a call), no cookies, credentials or proxy. Only what CLOADM recognises
  as a ROM is stored (`not-a-rom` otherwise), no result carries the bytes, and a client with MCP elicitation asks you
  to confirm first: for a URL before anything is contacted, showing the whole URL (a decline downloads and stores
  nothing). Machines already open keep running; the result names the models that now have BASIC. `list_models` gives
  each model's `basic` and, for each ROM, the file and its source (`cli`, `config`, `stored`); `remove_roms` forgets
  stored ones; `--read-only` hides both. CLOADM itself still ships and links to no ROMs, and fetches only a URL you
  give `add_roms`. `docs/mcp.md`, "Adding your ROMs"; `tests/mcp-roms.test.js`, with stand-in ROMs and a local https
  server.

- **The CoCo 3's vertical fine scroll (`$FF9C`) in the GIME modes.** With rows of 2, 8, 9, 10 or 11 scanlines, a
  value below the row height now moves the picture up by that many lines, and the next row of the buffer comes in at
  the bottom, as Sock Master's GIME reference and Tepolt's *Assembly Language Programming for the CoCo3* describe:
  smooth-scrolling text and double-height graphics show as on the real machine. Claude's `screen_text` counts the row
  the scroll brings in. MAME 0.264 does not scroll; the `mameCompat` option (for the MAME comparisons) keeps its
  behaviour. Snapshots are now format version 4 (the GIME's latched scroll); older files still open. Checked with
  `node tools/mame-diff/run.js coco3 --vsc` and `tests/gime-vsc.test.js`; what the sources leave open is listed in
  `docs/verification.md`.

- **The tape in view while it loads.** A tape that starts (dropped on the screen, opened, from a link, `CLOAD`) shows a
  compact line on the screen's border, under the picture's text and never on it, at every size from a phone held
  sideways to the desktop: the tape's name, BASIC's S (searching) or F (found), the block, the progress, playing or
  stopped, End of tape, a Tape sound switch and **Deck**, which brings the cassette panel into view. It goes a few
  seconds after the tape stops or ends, and is not shown where there is no room off the text (the phone's Claude
  chat). Screen readers hear once when a tape starts and when it ends. The cassette panel can be folded (**Hide the
  deck**).

- **Tape sound.** The tape heard as it plays, as a cassette recorder's own speaker plays it: the tape's signal mixed
  on the page's side, rounded off (a low-pass at 3.2 kHz, not the raw square), at a modest level, silent as soon as the
  tape stops. On by default; its switch is in the tape line and the Media tab, and it is remembered; the page's
  **Sound** switch silences it too. With fast loading
  you hear what passes the head at its real pitch, in real time (played 30-60 times faster the tones would be far
  above hearing). It is not the machine's sound: it is not in the machine's audio state or in snapshots, and
  "Load .CAS straight into memory" plays no tape, so there is nothing to hear.

- **A comparison with XRoar, MAME and VCC/OVCC** ([docs/comparison.md](docs/comparison.md)), dated November 2026, with a
  source for every claim about the other projects, where each is stronger, and "see the project" wherever a claim
  could not be checked in a primary source. Linked from the README FAQ and the "See also" line of `docs/using.md`.

#### Changed

- The README opens with "Try it" and has a short "Use it from code or an agent" section; the Games and Tools
  cells of the feature tables are one line each; the MAME instruction counts are refreshed (Dragon 64 1,028,112,
  CoCo 32K / CP 400 1,043,371, CoCo 3 88,797).

- **A tape in the deck costs nothing while it sits there.** The Cassette slot under the screen was rewritten every
  frame while a tape was in, playing or not; it, the cassette panel and the tape line now write only what changes.

- **One deck moves.** Only the cassette panel's reels turn, and only while the tape really moves: not at the end of
  the tape, nor with the motor on and the tape still. The small deck in the Cassette slot is a still picture. The end
  of the tape is stamped on the cassette.

- Mounting a disk is faster: about four times, 590 ms down to 150 ms for a 180K JVC image in Node. To learn
  whether a snapshot must carry the image as mounted (only a single-density DMK needs it), the drive used to
  decode the image twice more and encode it once at every mount. That check now runs in the background just
  after the mount, so neither the mount nor the next snapshot (a restore point, a share) waits for it. A snapshot
  taken before the check has run still gets the same answer, by doing the check then. What is saved, exported and
  snapshotted is byte for byte the same, and a bad image is still refused at mount with the same message.

- The CLI no longer accepts the undocumented step aliases `expect-text`, `png` and `regs` (in scripts and as
  `--expect-text`, `--png`, `--regs`); use `expect-screen`, `screenshot` and `registers`. `-m` and `-o` stay.

- **The games' sounds are musical cues, not a buzz on every move.** 2048 played a burst of noise on every move
  and Minesweeper one on every square opened, which is why they read as noise rather than as game sounds. 2048 now
  plays one short tone per move, its pitch stepping up with the join it makes (C major pentatonic, C5 to D6), about
  60 ms instead of a rumble; Minesweeper plays an E5 tick when a square opens, a rising C5-G5 pair when a flag goes
  on (falling when it comes off), a rising arpeggio for a win and a falling one for a loss, and a single short noise
  burst for the mine (about 170 ms, where there were three). Each pitch is checked against the recorded sound; the
  recording is not committed (media files are refused by the repository's pre-push guard), so
  `tests/fixtures/games/minesweeper-sounds.sha256.json` holds the SHA-256 of its PCM samples and the test compares
  that. Set `CLOADM_KEEP_WAV` to a path outside the repository to write the recording out and listen to it.

- **The Media tab's "Recent on this machine" no longer lists one file twice.** The list's identity was the
  content hash alone, compared exactly, so two reachable cases showed the same name twice: an entry an older build
  stored with a lower-case CRC was not matched by the upper-case one a later load makes, and a file of the same name
  with different bytes (a rebuilt program) was a second row that read exactly like the first. Identity is now the
  NAME (by the store's own case rule) plus the content hash, and stored CRCs are normalised as the list is read, so
  an existing list heals. Two files of one name with different bytes are still both shown - each keeps and loads
  its own bytes - and the older one is labelled (2nd, 3rd, "older copy") so the rows can be told apart.

- **Sound comes back in seconds after the page stalls, not tens of seconds.** The output stage keeps the
  worklet's queue near 40 ms by resampling each frame by a fraction more or fewer samples, but that correction was a
  fixed 0.5% just outside the 10-80 ms band: the queue moved 5 ms of sound a second however far outside it was, so a
  stall that left 135-140 ms queued (measured in Chromium after a 0.8 s stall: 141 ms) took 15-18 s to come back into
  the band and most of a minute to settle. The correction now grows with the distance from the band's middle, up to
  2% (34 cents) while recovering - transient, and only outside the band - and is exactly 1 inside it, as before, so a
  steady queue is still played untouched. The same 140 ms queue is back inside the band in 4-5 s, with no sample
  step (the no-pop checks are unchanged and pass), and the 15-minute clock-drift runs still drop no frame and never
  run the card dry. `tests/audio.test.js` holds both.

#### Fixed

- **Dragon 64 Plus: `$FFE2` = `$04` is the motherboard RAM, and the 32-column screen never shows a bank.** Following
  P. Harvey-Smith's traced Eagle schematic of his DragonPlus board (World of Dragon forum, 7 June 2017; known drawing
  errors; not verified on hardware), bit 2 of `$FFE2` only picks bank A or B, so `$04` (and `$05`, with the video RAM)
  now selects the motherboard RAM instead of leaving the previous bank; and the MC6847 now always fetches from the
  motherboard RAM, whatever bank or video RAM the CPU has selected. MAME 0.264 never applies `$FFE2` to memory, so its
  outcome equals the schematic's for these two points (`run.js d64plus --paging [--video]`, identical to HALT and in
  every pixel); this proves the MAME-equal outcome only, not the banks themselves; under `config.mameCompat` the
  register keeps MAME's decode. `tests/d64plus.test.js`.

- **The built-in firmware sets the SAM's memory size for the fitted RAM, as BASIC does.** On the Dragons and the
  CoCo 1/2 family it left M at 00 (4K), so a program run without ROMs that showed a screen above `$0FFF` (any
  graphics page from `$0600`) saw the first 4K again unless it set M itself. It now leaves M = 01 on 16K and 10 on
  32K and 64K (4K stays 00). `tests/stub-sam.test.js` checks every model and RAM option, and that a text screen at
  `$2000` shows its own bytes; `docs/game-development.md` and the agent skill no longer tell programs the firmware
  leaves 4K.

- **The sound mux on the cassette input.** With the cassette selected and sound enabled (BASIC's `AUDIO ON`), the
  Dragons and CoCos now sit at the sound chip's bias, half the DAC's range, as MAME 0.264 does, instead of at 0 (a
  click when `AUDIO ON` switched it). MAME mixes no tape signal there and neither does the machine; Tape sound is how
  the tape is heard. Compared with MAME's `-wavwrite`: `run.js <dragon64|dragon32|coco> --cass-sound`.

- **The on-screen keyboard fits a phone held upright, and a drag on it no longer types.** On an iPhone in Chrome or
  Safari (and on smaller phones) the row with ENTER was under the browser's bottom toolbar, with nothing to say it
  was there. Upright, the app bar now tightens ("Add ROMs" without "No BASIC ·"), the Keys | Joystick switch shares
  one row with BREAK, CLEAR and Menu between the screen and the keys, the keys are 40 px, Joystick mode's strip is one
  row, and the screen takes the height left in the window with the toolbars up (`100svh`, `100vh` where it is not
  known; on Safari 26 and later the panel also stops above the floating toolbar it draws over the page), so the whole
  panel is on screen at load. The screen's focus pill no longer says "Tab leaves the screen" on a touch screen.
  A key now types when the finger lifts, or after it has rested 100 ms (holds still work for games); a finger that
  moves more than 10 px first, or a touch the browser takes for a scroll, types nothing (it used to type on touching
  down; SHIFT held while another key is tapped still shifts it), and upright a drag on the panel no longer scrolls
  the page. The install offer's one-line strip, which sat in the band that used to be between the screen and the
  keys, now has the screen make room for it while it is up (the keys stay put). Checked in the browser check at nine
  phone sizes and toolbars, with real touch events.

- **A refused file is named once, not twice.** The two real media backends word a failure with the stored path in
  front of it (`disks/work.vdk: permission was refused`), and the Session put the disk's name in front of that, so a
  refused import or save read `work.vdk: disks/work.vdk: permission was refused`. Each caller now hands `mediaError`
  the stored name it just used, and a reason that leads with exactly that name has the leading copy dropped before
  the person's name goes in front. Any other path a reason carries is kept: a rename that fails at its destination
  still says where, and a name with a space or a file dropped under a path (`dir/work.vdk`, Windows separators) is
  named once by its own file name - and a library file dropped under a path reports the name the Library lists
  (`dir/prog.bin`, not just the leaf). The page's background-write notice takes its wording from the Session too
  (`Session.indexWriteError`), so a failed ROM write is named once. One rule for the library import, a new blank
  disk, a mount and the DriveWire box. The quota and not-found messages already wrote their own sentence and are
  unchanged. `tests/store-error-names.test.js`.

- **A disk rename's new name is held to the same rule as any new disk name, and a name already stored is still
  read back.** A rename to `" "` stored `disks/ ` and a rename to `sub/x.vdk` stored `disks/sub/x.vdk`, names no
  mount could then read back; both are refused now, saying what is wrong with the name. And a store from an earlier
  build that already holds such a name (`disks/ `, `disks/sub/x.vdk`) still mounts it: the rule decides what CLOADM
  may create, never what it can read. `tests/store-error-names.test.js`.

- **A disk name that is not a file name is refused.** `disks/` was stored as a blob named `disks/`, and so were
  `disks/a/`, `' '`, `disks/..` and `x/..` - names a folder store or OPFS cannot hold, and a `..` that must not
  reach the store. Every door (a library import, a new blank disk, a mount of a stored name) refuses a name that is
  empty, whitespace ONLY, has a trailing separator, or is the segment `.` or `..`, as `A disk image needs a name.`
  (a file that is not a disk image, dropped with such a path, as `A file needs a name.`). Spaces AROUND a name are
  part of it and are kept: a store that already holds `" a.vdk"` still mounts it, and a name that starts with a dot
  (`.vdk`) is a real name. `tests/store-error-names.test.js`.

- **A rename and a new disk or import can no longer write over each other's image.** A disk creation checks its name,
  then waits for the drives' own writes before writing, and a rename was not ordered with it at all: a rename landing
  in that wait took the name first (the creation's write then replaced the renamed file, and the image was gone), and
  a rename asked first could be overtaken the same way (the creation had picked the name from a listing that could not
  see the queued move). A disk rename now runs as one creation, like a new disk or an import: one at a time, in the
  order each was asked, and after the creations queued before it have ended. A rename onto a name a creation is making
  is refused (`... a disk is being made under that name: try again once it is done.`), and a creation asked behind a
  queued rename lists after it has run and takes a free name. `tests/mount-rename-races.test.js`.

- **A rename and an import of the same name can no longer overwrite each other.** A rename runs as a creation like a
  new disk or an import, but it did not record the name it took, so an import queued behind it read the name as a
  deliberate replace and wrote its own bytes over the renamed image. Every creation now records what it stored - a
  rename only when it succeeds - and the one queued behind it refuses as a second creation of that name.

- **A name a rename moved an image away from is free again.** `A.vdk` renamed to `X.vdk`, then `X.vdk` to `Y.vdk`,
  left `x.vdk` recorded as taken, so an import of that name queued behind both was refused ("There is already a disk
  named x.vdk") although the name was free. A rename now records the name it vacated, and the creation queued behind
  takes it. (Safe before - nothing was overwritten - but wrong.)

- **A guest's DriveWire mount can no longer take a second drive on an image another mount is taking.** The named
  object's duplicate scan ran before it claimed the name and never again inside the claim, so a guest mount
  overlapping the user's mount left two drives writing one file (this had passed before the claim was added). Every
  arm re-scans inside the claim now; the claim lives on the drives map, so servers that share drives (a real CoCo
  over Web Serial, the chat) wait on each other; and its key is the store's case rule, so two spellings of one file
  wait too.

- **Moving the library takes every DriveWire server with it.** The Becker port's server was retargeted by a move;
  the one serving a real CoCo over Web Serial and the full-screen chat's kept reading and writing the old place.
  All of them now follow the session. `tests/mount-rename-races.test.js`.

- **Two DriveWire drives can no longer end up on one image when their mounts overlap.** The duplicate check and the
  drive it claims were apart by the store's stat, so a guest's named-object mount and the user's mount of one image
  in that window left two drives writing the same file. Each mount claims the image's name for as long as it is
  deciding, and a second mount of it waits for that answer. `tests/mount-rename-races.test.js`.

- Booting NitrOS-9 from a Library image whose storage fails (not just a missing image) now reports the storage error
  instead of "There is no image called ...".

- **A row in the Media tab's "Recent on this machine" loads the file it names.** The rows were drawn from one copy
  of the list and the click looked its index up in a second copy, which never matched: the index was always -1, so
  every row answered "That file is no longer stored in this browser; load it again." even when it was. The index is
  carried with the row now. `tests/recent-rows.test.js` pins the arithmetic and the browser check clicks a row and
  requires the load.

- **Opening the page directly at `play/#share` no longer shows "Cannot read properties of null (reading 'render')".**
  The Share screen captured its moment as soon as its view was set up, before the visit had a machine. It now shows
  the view at once and captures when the page has started, so the link opens the Share screen filled in, on the
  machine the link chose. The browser check opens `#share` directly and requires no error toast, no page error and a
  running screen.

- **The Speech/Sound Pak's ROM no longer looks required on the Add ROMs screen.** On the Dragon 64 and the CoCos its
  PIC ROM card carried the same "required" tag as BASIC, so a first visit read it as something the machine needs.
  The Pak is an optional cartridge: its cards are now titled "Speech/Sound Pak (optional cartridge): ...", tagged
  optional like the disk card, and listed after the machine's sockets and the disk card. The Pak still needs its PIC
  ROM to be inserted, and says so. Checked in the browser check's `sscBoard` group.

### 0.1.7-pre

#### Added

- **A command-line tool and a Node API guide, for CI and coding agents.** `node cli/cloadm.js` runs any model
  headless: choose the machine and its options, give your own ROMs (a file, a ROM pack or a directory; without them
  the built-in firmware runs machine code), load a program, tape, disk, cartridge, snapshot or assembler source, type
  (with BREAK, CLEAR and the arrows), run frames or emulated seconds, wait until text is on the screen, a byte holds a
  value or the PC reaches an address, read the screen (Claude's `screen_text` readers), peek and poke, save a PNG of
  the frame and snapshots. Steps run in order from the command line or a script file; `--json` gives one object with
  every step's result; exit codes 0 success, 1 a condition failed, 2 usage, 3 media or ROM, 4 internal. It runs in
  emulated time with no clock, so the same inputs give the same frames. `Session.runFrames(n)` is that frame loop for
  your own scripts. The guide, with the stable API, a GitHub Actions example and the ROM situation in CI:
  `docs/automation.md`; its examples run in `tests/cli.test.js`, with the tool as a child process.

- **The command-line tool for coding agents: the interface as data, error codes and debugger steps.** `--describe`
  prints every step, exit code and error code as JSON; every error has a stable `code` (`timeout`, `missing-roms`,
  `untypable`, …). New steps: `registers`, `set-register`, `disasm`, `step` (exact instructions), `reset`,
  `power-cycle`, and `view` (the Dragon 64 Plus's 80-column screen, read as text); `asm` reports the program's symbols.
  The frame loops wait for the media store when a DriveWire read stalls the machine. `tests/cli-agent.test.js` checks
  the debugger steps against the Session's debugger, the special keys on both input paths and the script quoting rule.

- **Testing games from the command line: pictures, sound and held keys, with a guide and a starter game.**
  `--expect-screenshot FILE` compares the frame with a reference PNG pixel for pixel (any non-interlaced PNG of up
  to 8 bits a sample: grey and palette at 1, 2, 4 or 8 bits, RGB, with or without alpha) and fails with exit 1, the count of differing pixels and the first one (position,
  expected and actual colour); `--tolerance N` allows N pixels and `--diff FILE` writes the differences in red.
  `--wav FILE` (to `--wav-stop` or the end of the run) records the machine's sound as a 16-bit 44.1 kHz WAV through
  the page's own output stage, without its DC filter, in emulated time: DAC value d is the sample 320 x d, and the same
  run gives the same file byte for byte. `--hold KEYS[:N]` holds keys in the keyboard matrix for N frames, for programs
  that scan it themselves. The guide, `docs/game-development.md`, covers running with and without ROMs, the memory
  map, the formats CLOADM loads, the assembler, the keyboard matrix, the VDG and SAM modes, DAC sound and frame
  timing, and testing with a GitHub Actions example; its programs run in `tests/game-guide.test.js`. The starter game,
  `examples/starter-game/catch.asm` (one binary for the Dragon and the CoCo, no ROMs needed), comes with its play
  script and its picture and sound references (`tests/starter-game.test.js`). `tests/cli-wav.test.js` checks the WAV
  against firmware playing a known DAC pattern: every level exact and every interval between DAC writes the cycle
  count from the MC6809 data sheet, within 0.01 cycle. `run.js <dragon64|dragon32|coco> --sound` compares that path
  with MAME's `-wavwrite` (pitch, swing and mean level of DAC and single-bit square waves).

- **A faster start for contributors and coding agents.** `AGENTS.md` opens with "Start here": the ten commands
  you'll use and the rules most often broken; section 4 gains a table of which proof levels apply to which kind of
  change, what to do without MAME (run everything else and list the exact `run.js` commands under "Not verified"),
  and a checklist for adding an example program or game. `docs/development.md` has "The fast loop": which suites and
  browser-check groups to run for what you changed, and when the full gates are still required
  (`tests/fastloop.test.js` keeps its names real). `node tests/all.js --only <part>[,...]` runs a subset, marked
  `SUBSET RUN ... not the full gate`; a failing run now ends with `FAILED: <suites>`. `tools/build-examples.js`
  brings `sw.js`'s offline file list up to date, so a new example no longer fails `tests/pwa.test.js`.
  `docs/game-development.md` adds where a game goes in memory and two patterns that settle a test (wait for the
  byte, then a frame before a screenshot; wait for a key's release), each run in `tests/game-guide.test.js`.

- **Two games, 2048 and Minesweeper, on the welcome menu.** Written for CLOADM in 6809 assembly
  (`examples/2048.asm`, `examples/minesweeper.asm`, their shared `examples/games.inc`), they draw on the VDG's
  128x192 four-colour screen with their own font, play their sounds on the DAC, and read the keys through the
  firmware's POLCAT, so they run without ROMs (or with BASIC) on every Dragon, CoCo 1/2/3 and clone with 32K or more,
  the 6309 option included (a 4K or 16K CoCo is refused, saying why: the games set the SAM for 64K chips). BREAK
  leaves a game, on its title page too, putting the SAM back as it was: without ROMs for the menu, with BASIC back to
  BASIC, started cold (a BASIC program in memory is not kept: the game draws over it). The welcome menu's new
  **5 PLAY A GAME** opens "NEW GAMES FOR AN OLD MACHINE" (1 2048, 2 Minesweeper, 0 back); the carry-on line is now
  option 6, and offers the last game too. Also `?start=2048`,
  `?start=minesweeper`, the Media tab's "Runs without ROMs" and `--program 2048|minesweeper`. Minesweeper's first
  square is always safe, its flood fill uses a queue (the stack stays within 32 bytes), and at most ten flags.
  `tests/games.test.js` plays both against models of their rules and random numbers, and checks their screens
  (`--expect-screenshot`) and Minesweeper's sounds (`--wav`) against references; the browser check opens them from
  the menu. `docs/game-development.md` uses them as worked examples.

- **Direct links to LIZA, the Claude chat and the games.** `?start=liza`, `?app=claude`, `?start=2048` and
  `?start=minesweeper` open their program straight away, with no welcome menu first (the browser check counts the
  menu's starts to show it); a game link on an MC-10 or Alice says the game is 6809 code. `?start=` stays in the
  address while its program runs and goes once the program is left, as `?app=claude` does for the chat, so a reload
  after that is a plain visit. With both `app=claude` and `start=`, the chat opens and the link says `start=` was
  ignored. The Media tab's "Runs without ROMs" entries (the welcome menu, LIZA, the games, the
  chat) are real links to these addresses on the machine in use: right-click or long-press, Copy link.

- **An MCP server for coding agents.** `node cli/cloadm.js --mcp [--roms PATH] [--media-root DIR] [--read-only]`
  serves the emulator to Claude Code, Cursor, Claude Desktop and any MCP client (`docs/mcp.md`): boot up to 8
  machines, each addressed by the `machine_id` boot returns; the in-page Claude's own tools (`machine_info`,
  `screen_text`, `peek`, `disassemble`, `poke`, `type_text`, `load_basic`, `press_break`, `assemble_and_load`, `run`)
  with their schemas, results and refusals, run through the page's own code; and `run_frames` (it answers "not-yet"
  with the screen rather than blocking: about 25 s at most, cancellable, with progress; `until` text on the screen as
  a plain substring (no pattern waits), a byte in memory, the PC, the tape stopped or at its end, or the screen
  changed), `press_keys` (keys held together, the arrows and other named keys included, and the joystick, for some
  frames: for games), `find_bytes` (a hex pattern with `??` anywhere in memory), `step`, `registers`, `screenshot`
  (the only tool that returns an image; always a whole frame, `mid_frame` when the machine stopped inside one; `scale`
  up to 3), `reset`, `power_cycle`, `set_display`, `load` (a listing with or without RUN, saying what the keyboard
  changed or dropped), `insert_tape`, `insert_disk`, `save_snapshot` (only `.cloadm-state` files, never over a file
  that is not a snapshot or over the config file), `restore_snapshot`, `switch_machine`, `close_machine`,
  `list_machines` and `list_models`. A tape in the deck shows in every machine summary (motor, position, block, end);
  a machine booted without the user's ROMs says which files BASIC needs. When a condition on the screen is met,
  `run_frames` finishes one more frame, so a screenshot shows what the condition saw (the picture follows video memory
  by up to a frame). Errors have the in-page `{ code, remedy, detail }` shape; the program's own output comes labelled
  as untrusted; files are read and written only under `--media-root` (resolved with realpath and opened without
  following a link, so no `..` or link leads out, also one that leads nowhere yet; regular files only, at most 64 MB,
  so a FIFO or a device never blocks the server); every tool is annotated read-only or destructive, and `--read-only`
  offers only those that touch no input, memory or file (the others are hidden, and the server's instructions name
  none of them). With no media root given, it is `~/CLOADM` (made on the first write). `--roms` and `--media-root` can
  also come from `~/.config/cloadm/config.json` (`%APPDATA%\cloadm\config.json` on Windows); an empty value or an
  unfilled `${...}` placeholder counts as not given. Both protocol eras on stdio: the `initialize` handshake
  (2025-11-25 and earlier) and stateless 2026-07-28 (`server/discover`); lines of at most 4 MB, no batches, and a
  cancellation reaches a queued call too. `--serve` gives the same tools over JSON lines. The tools are one
  transport-neutral table (`js/mcp/tools.js`) that an HTTP transport or an MCP Apps view can mount later.
  `tests/mcp.test.js` drives the real server over stdio.

- **An agent skill for the MCP server.** `skills/cloadm/` (with a copy at `.agents/skills/cloadm/` for Codex, Cursor
  and Gemini CLI) teaches an agent to use the tools: boot, wait until the machine is ready, act, and check what
  happened; what runs with and without ROMs; tapes, games and `press_keys` against `type_text`; debugging with
  breakpoints, stepping, `disassemble` and `find_bytes`; snapshots as checkpoints; and the VDG and SAM mode bits from the
  data sheets. It stops if the tools are absent. The plugin ships it, and a release attaches it as a zip.
  `tests/skill.test.js` keeps the copy identical, the frontmatter valid, the tool table equal to the server's, and runs
  the skill's own claims and its PMODE 4 recipe on the server. `tests/skill-evals/` holds seven evals and
  `run.js`, which runs them with and without the skill (real model runs, outside `tests/all.js`).

- **CLOADM as a Claude Code and Cowork plugin and a Claude Desktop extension.** The repository is its own
  plugin marketplace (`.claude-plugin/marketplace.json`, `.claude-plugin/plugin.json`): `/plugin marketplace add
  yaniv-golan/CLOADM` then `/plugin install cloadm` starts the MCP server with no configuration. `mcpb/manifest.json`
  describes the Claude Desktop extension (`cloadm.mcpb`), asking for the media folder and an optional ROM folder; a
  tag `v*` packs it and attaches it to a GitHub Release (`.github/workflows/release.yml`, which fetches the packer in
  CI only: the repository still has no build step and no `package.json`). Install steps for Claude Code, Cowork,
  Claude Desktop, Cursor, Gemini CLI and Codex are in `docs/mcp.md`. `tests/plugin.test.js` checks the manifests: valid
  JSON, one version everywhere (this file's "Next version"), every path resolves, no placeholder but the ones each
  host defines, the extension's tool list is the server's, and the server starts as each manifest starts it.

#### Changed

- **The CoCo 3 keeps its bus log only while a device that can assert HALT is attached.** The log (the accesses of
  the instruction under way, so one HALT suspended can be run again and replay them) was kept on every machine.
  Only the CoCo FDC drives HALT here (its drive select latch's "HALT enable", `js/machines/fdc.js`), so a machine
  with anything else, or nothing, in its cartridge port now logs nothing and runs faster: measured on a CoCo 3
  without the controller, a median of five paired runs (46,000 frames each, a fresh process per run, alternating
  builds; every run is in the report), **+4.4% frames/s**; with the controller attached, where the log still runs,
  within noise of before (-1.2%). A device declares that it can, with `Device.canHalt`; a Multi-Pak answers for the
  cartridges in its slots, so a Multi-Pak rebuilt with a controller in one slot and put in over the old one settles
  it at once (the page's own path; there is no other). Nothing changes for machines with the controller, for the
  disk interface built into the Dragon Alpha, or for any snapshot: a held instruction keeps its own log and
  restores with it.

- **The log is kept honest.** A device that drives HALT without declaring `Device.canHalt` is refused at the first
  HALT, naming it, rather than suspending an instruction against a log that is not carried; and a cartridge asked
  to go in or come out from inside an instruction is refused the same way. Both are programmer errors, not states a
  person can reach (every page, Session and debugger path attaches between frames). A HALT from a source with no log
  behind it - in shipped code, only a test hook, since the slot's line timer is the only event that asserts HALT -
  halts the CPU between instructions instead of suspending one it could not replay. A snapshot loaded over a machine
  holding a different cartridge announces the port either way, so the log follows the file.
  `tests/coco3-buslog.test.js`, and the CoCo 3, FDC, halt-replay, halt-held and state suites.

- **The floppy-disk suite is split in four.** `tests/disks.test.js` had grown to about 150 s (v0.1.6 added about 900
  lines of mount-race and new-disk-race cases, each importing and mounting 40-track images, and a mount is about
  1.3 s of flux encoding, as it was in v0.1.5), close to and on CI over `tests/all.js`'s 240 s per-suite cap. Its cases, unchanged, now run in
  `disks.test.js`, `disks-mount-race.test.js`, `disks-mount-case.test.js` and `disks-newdisk.test.js`, with the shared
  firmware and store fixtures in `tests/disks-common.js`. No check was removed or loosened (206 passing checks before
  and after); the disk code itself is unchanged.

- **The home page's Dragon 64 looks like the real one.** The hero and the machine card draw it in inline SVG from a
  3D model of the real case's side contour, seen from the front left: the low front, the sloping keyboard deck, the
  raised rear plateau with its ventilation grooves (cut through the side edges, as on the real case) and the rear
  chamfer. On it are the black badge with a red dragon
  glyph, rainbow DRAGON and a white 64, the red power LED, and the black keyboard in its real layout with legends
  (shifted symbols hidden at phone width). The browser check makes sure the art is drawn, fits the page and is
  aria-hidden.

- **Docs: Dragon 64 Plus citations.** The HD6845S R8 interlace and skew decline and the 80-column character mapping
  (`$20`-`$7E` as ASCII) now cite their primary sources (Hitachi HD6845S data sheet R8 tables, P. Mooney's IC22 dump,
  the Dragon Archive's Compusense ROM dump, P. Harvey-Smith's traced schematic) instead of "as recalled" and
  "assumed"; `docs/verification.md` lists the schematic-derived findings, two of which (SAM P1 and the MC6847's bank)
  differ from current behaviour and are open items. The schematic wiring is marked "from a traced schematic with known
  drawing errors; not verified on hardware" in the docs and code comments. Comments and docs only; no behaviour
  change, except that `SCREEN_TEXT_DESCRIPTION`, the tool description Claude sees at run time, is reworded (the ASCII
  mapping now cites its sources; the wording change is all).

- **The creation-landing tests behind the Library's import.** `tests/importmedia-finally.test.js` holds an import
  inside its store write, queues a second creation of the same name behind it, and makes the case probe that follows
  the write throw: the first import reports that error and its bytes stay stored, and the queued second is refused
  with the Library's own message rather than replacing it - the `finally` around `refreshCase` in `importMedia` and
  `importDiskStored`. The same shape with the probe succeeding, and an import asked after the first finished taking
  the name as a deliberate replace. It also holds the probe itself and asks a second creation inside it, which proves
  the name lands at the END rather than straight after the write: a landing made after the write would let that
  second creation count as a replace and take the name. No product change.

- **Menus and boxes give the focus back**. The machine menu closes on `Esc` wherever the focus
  is (on the screen too, where it used to stay open and `Esc` went to the machine as BREAK), on `Tab` out of it,
  and on a press outside it, and the focus goes back to its button unless the press landed on something that
  takes the focus. The same for the phone's **Menu** links (`Esc` and a tap outside, back to **Menu**; open only
  while they show, so a leftover open state at desktop width no longer swallows BREAK), a drive's menu (the focus
  stays on the drive's button while the menu opens and comes back to it on `Esc` or a press outside, not to the
  screen) and Ctrl+K (a press outside gives the focus back to what had it, not to the page). The touch keys' Menu
  is a disclosure button for a labelled group ("Keys menu") instead of a menu with no items: it opens with the
  focus on its first button, and `Esc` or a tap outside gives it back to **Menu**. A menu counts as open only while
  it shows: one hidden with the app bar or the machine keyboard (under the Debugger, Add ROMs or a phone's chat)
  no longer takes the `Esc` meant for what is on top. Ctrl+K says politely how many commands match
  once the typing pauses, and the Library's "N selected" is a polite live region written only when the count
  changes. `js/ui/page.js` `outsidePress` is the one press-outside rule.

- **Every toast is visible**. A toast that finds no place on the emulator page where it covers
  neither a control nor the screen's text no longer waits unseen: it takes a fixed slot at the top of the viewport,
  above everything but the dialogs, keeps that slot until it goes, and its time starts there ("never invisible" wins
  over "never covers a control"). A disk dropped without a disk ROM used to say nothing visible, at desktop and phone
  sizes alike. An error toast is red (`--error`, 4.76:1 on the toast), no longer the orange of a warning.

- **A switch names what comes out**. The question before a machine switch now says what the
  switch takes out of the machine in use ("Switching to Dragon 32 resets the Dragon 64 and takes out the tape
  GAME.CAS and the disk WORK.VDK in drive 0. They stay in your Library."); a disk that came with a snapshot is named as
  not kept, with **Save to Library** (`Session.keepSnapshotDisk`: stored, and the drive linked to it, as one Library
  operation that a Library move waits for; a retry saves only the disks still unsaved). DriveWire disks
  (they stay mounted) and a Speech/Sound Pak the new machine puts back are not listed. A RAM change asks the same
  question ("Changing RAM switches the CoCo 1/2 off and on and takes out …"); it used to ask nothing. After the
  switch a message says "Switched to Dragon 32. Took out: GAME.CAS, WORK.VDK (drive 0)." (`Session.takenOut`), as does
  a switch made by opening a snapshot.

- **The disk ROM is findable**. **Your ROMs** shows a card for the disk ROM on every machine whose
  cartridge port takes a disk cartridge ("Disk drives (optional): DragonDOS or Delta DOS"; "Disk BASIC (RS-DOS)" on
  the CoCos), none on the Dragon Alpha (its own drives) or the MC-10. A drive's **Add ROMs…** opens Your ROMs on
  that card instead of a bare file chooser. The card is not one of the machine's sockets, which are counted as before.

- **The machine menu and the palette lead to the ROMs**. The machine menu's footer is two
  menu items after a separator, in its arrow and `Tab` order, with the "✓ = BASIC ready" legend beside them: **Add or see ROMs…** (Your ROMs for this machine, the
  focus on its heading) and **RAM, CPU and speed…** (Machine settings, the focus on its heading; on a phone its top
  scrolled into view). Choosing a machine that needs ROMs ends with "Switched to Dragon 64. It needs ROMs for
  BASIC." and **Add ROMs**. Ctrl+K has **Your ROMs** ("see, add or remove ROMs"), first under Settings, for rom,
  roms, basic, firmware, add roms and your roms; **Machine settings** no longer answers "roms". The ROMs row is the
  first in Machine settings, which now has that heading, and its button reads **Add ROMs →** without BASIC and
  **See or add ROMs →** with it. The page says "Machine settings", never "Machine tab".

- **ROMs in the Library**. A **ROMs** chip after Snapshots shows one card, not tiles: "Your ROMs:
  2 stored, used by Dragon 32 and Dragon 64. Manage them in Your ROMs →", or "No ROMs yet. CLOADM never includes
  ROMs; add your own dumps in Your ROMs →" (`Session.storedRoms`); with ROMs stored the chip is there even when the
  Library holds nothing else. A ROM dropped on the Library says "added to Your ROMs" with **Open Your ROMs**.

- **Copy**. The page no longer says "stub": the ROMs row reads "BASIC ready" or "Not added · running
  without ROMs", and Share says the person opening a link "runs it without ROMs". One term, **disk ROM**, replaces
  "DOS ROM" and "disk cartridge ROM" ("Disks need a disk ROM: …"). A file for the other family is described once:
  "dgame.dgn is a Dragon cartridge; the CoCo 1/2 may not run it." with **Open on Dragon 64** and **Load anyway**.
  Share and the Snapshots list say "A snapshot reopens on the same machine, RAM and ROMs."

- **BREAK and CLEAR work in LIZA.** Its line reader used to ignore every control key but backspace and ENTER. Now,
  on the 6809 build and both 6803 builds (MC-10, Alice), BREAK (POLCAT code 3) leaves exactly as `BYE` does, the
  same goodbye and the same end loop, so without ROMs the welcome menu comes back; CLEAR (code 12) drops the half
  typed line, clears the screen to the title and a fresh `>` prompt, and the conversation goes on. The MC-10 and
  Alice have no CLEAR key: on the built-in firmware `Home`, `Delete` and the on-screen CLEAR still send 12. Without
  ROMs, every host key the keyboard maps to BREAK or CLEAR now gives the program that key's code (`Delete`, and in
  positional mode `End` and the MC-10's `]`, gave nothing or the character before). `tests/liza6803.test.js`,
  `tests/returning.test.js`, `tests/keyboard-symbols.test.js` and the browser check cover it.

- **The welcome menu's lines are tapped by their number.** A tap on a menu line presses the inverse-video number at
  its start, whichever row it is on, so the games menu and the carry-on line can be tapped too (before, rows 9-12
  were taken as 1-4 whatever the menu showed).

- **The assembler takes a comment after an instruction with no operand without a `;`**, as Motorola's assemblers do:
  `LSRA   shift the row bit` assembles (it was "LSRA takes no operand"); text that starts like an operand (`ABX 1`,
  `LSRA ,X`) is still an error. After an operand a comment still needs `;`
  (operands may hold spaces, as in `LDA #1 + 2`), and the error now says so. 6809, 6309 and 6803.

- **Claude's `peek` returns hex rows** of 16 bytes with their address (`"$0400: 4C 49 5A …"`), not an array of
  numbers, and `disassemble` each instruction's bytes as hex (`"31 3F"`): far fewer tokens for the same bytes.

- **Claude's `screen_text` counts semigraphics blocks** on the VDG's text screen (`semigraphics`, with a `note`): a
  picture made of blocks read as an empty screen before.

#### Fixed

- **A write from outside the CPU no longer runs in the middle of a held I/O access.** On the CoCo 3 an instruction
  the disk controller's HALT suspended asks the scheduler to pump its events at the held access's time; the
  debugger's memory write made from a host handler reaching the bus in that window ran in a machine state no instruction
  may see. A write to `$FFD6`-`$FFD9` there ended the suspended instruction from inside its own event, before its
  cycle count was charged: the same write made while the CPU was parked charged 34,724 CPU cycles over a frame,
  and made one tick inside the window charged 4,856. An outside write made in the window is now queued and made between
  instructions, at the machine's own time, exactly where one made while parked lands - the same write, the same run
  afterwards, cycle for cycle. Only an event handler is ever in the window (it is open only inside the machine's
  own event run); a UI POKE or a debugger-panel write, which arrive between frames, never finds it - though while a
  queue is still waiting (after a stall) such a write joins it and lands when the machine next runs.
  `poke` (no bus cycle) is not queued - unless a queued write is still waiting, which it follows, so the later call's
  value is final; a read is serviced in the window at the held access's time, side effects included - a read that
  releases HALT is what a halted loop waits for. A save taken while one waits carries it, so a
  restore does not drop a debugger's write; it is an optional key in the snapshot at the same format version, so a
  file from this build still opens in an older one, and a file from before it restores owing no such write, and a
  file whose queue holds a poke at `$FF00` or above is refused, as `poke` itself refuses the I/O page. The queue is
  made in order: the entry being made stays at its head until it has landed, so a write an event handler makes
  meanwhile (its I/O sync pumps events) lands after it, and a flushed write that stalls the machine (a DriveWire
  write) ends the run before any instruction runs under the stall. `tests/held-writeio.test.js`.

- **Reset after a game no longer says CLOADM failed.** Many machine-code games set BASIC's warm-start flag and
  vector ($71 = $55, $72-$73 pointing at a NOP of their own), so **Reset** goes back into the game with RAM kept,
  as on a real machine. The boot box then counted 5 seconds from the Reset, saw no OK and said "No OK after 5
  seconds … a problem in CLOADM". The watchdog now arms only on a power-on (a new machine, **Switch off and on**,
  ROMs changed). After a Reset that a program took over, the box says "A program took over Reset" and offers
  **Switch off and on** for a clean BASIC (`Session.bootStatus` answers `reset`, with `takeover`).

- **Add ROMs no longer keeps old offers to switch machine.** A ROM drop's "Switch to …" offers stayed for the
  whole visit, so opening Add ROMs later (from the boot box, say) still offered "Switch to Tano Dragon 64" after a
  drop of Dragon 64 ROMs. Offers now show only with the drop that made them: they go when Add ROMs closes and on a
  machine change, power-on or Reset. A machine whose sockets hold the same ROMs as the one in use (the Dragon 64 and
  the Tano Dragon 64) is not offered, and **Switch to …** asks first, as the machine menu does.

- **Reset keeps the 6809's flags, and a CoCo's Reset latches no serial edge, as MAME's.** A Reset (not a power-on)
  sets only CC's I and F, leaving the others as they were (the 6309 too), and leaves PIA1's CA1 line as it is
  instead of latching a new edge from the serial port. Found by the new lockstep comparison of the Reset button
  (`run.js <profile> --reset`, `tools/mame-diff/sam/reset.asm`): every instruction identical through two Resets on
  every SAM machine compared and on the 6309 (dragon64h, tanodr64h), and four cases in the regression gate.

- The **Switch off and on** button's tooltip said it ejects the tape and cartridge; they stay in, and it says so.

- **Opening a snapshot no longer says CLOADM failed.** Opening a snapshot (a file or a quick-save slot), or putting
  a moment back with Claude's **↶ Restore to …**, no longer brings up the boot-failure box ("No OK after 5 seconds …
  a problem in CLOADM"), whenever in its run the moment was saved: before, one taken more than five seconds into its
  run showed the box the instant it opened, and an earlier one showed it after the rest of the five seconds. A
  loaded moment is not a power-on; it is now marked as such (`bootStatus` answers `restored`). A **Reset** leaves a
  loaded moment on the Reset rules (RAM kept, no "the boot failed"; a program holding BASIC's warm-start vector gets
  "A program took over Reset"); **Switch off and on**, or a ROM change, arms the boot check again. The browser check
  opens a snapshot of a game, waits 6 s of the machine's own frames, and requires no box.

- **A failed import or new disk now names the file it was for.** When the case probe that follows a disk image's
  write throws, `importDisk` reported the store's own message with no file name, where `importMedia` reports
  `<name>: <reason>`. The wrap now happens once, in the creation both callers use (`importDiskStored`), so
  `importDisk` and `newDisk` report the same form: `work.vdk: the store's reason`. A message the creation already
  phrases itself (`… was saved to your Library but not put in drive N`) keeps its exact wording, because `mediaError`
  hands a `SessionError` on unchanged. (A backend message that itself carries the path therefore reads
  `work.vdk: disks/work.vdk: …`, which is what `importMedia` has always done with the same message: the rule is one
  name in front of the store's text, not a rewrite of the text.) `newDisk`'s own check, before it writes anything,
  was the same gap (it lists the Library to see whether the name is taken) and is named the same way; with no name
  asked, the name is chosen from that listing, so a failed listing there reports as "A new disk: ..." (there is no
  name to use yet). `tests/importmedia-finally.test.js` cases 4, 9, 10, 11 and 12 hold the red-first copy, the second
  caller's copy, the exact-wording rule, the pre-write listing, and the unnamed, empty-label and path-bearing shapes.

- **The browser check's busy-page audio test supplies the audio it tests for, instead of racing a queue that a
  stall empties, and the Help says what a busy page really does.** The check demanded that some block played during
  a page stall take queued samples (`queued > 0`). That is not a property of the audio thread: measured, it is the
  queue's depth divided into blocks (`blocks with samples >= floor(buffered / 128)` in every case), so it is whether
  the queue happened to be non-empty when the stall began. A page stall longer than the queue empties it, and a
  loaded machine failed the check (`{"queued":0}`). The test now puts a known 100 ms into the queue itself, through
  the page's own output path (`AudioOutput.push` -> `sink.write`), in the same task as a 500 ms block of the page's
  thread - and nothing can add to the queue while the page is blocked. It then asserts three things, each derived
  or fail-closed: that the page really was blocked (no machine frame ran, the spin lasted its 500 ms, and the
  AUDIO clock - which the window is measured on, because the worklet stamps its blocks with `currentTime`, not wall
  time - advanced past the window's end before the page woke, so nothing can have been rendered late and counted);
  that the worklet kept rendering, at least `floor(0.35 s * rate / 128)` blocks, the number a half-open window of
  that length holds at any phase (the old `- 2` allowed two quanta the window cannot miss); and that the fill was
  really played and kept being pulled - the window reaches the fill's own last sample, which old audio alone cannot
  do, and from there every block takes its whole 128-sample quantum until the fill is spent; the short-block rule
  must also have examined a fill block at all (`blocksInFill > 0`), which the reach does not imply - a thread that
  threw its queue away before the window's first block would reach the fill's end with nothing to check. So a thread
  that skips quanta fails either way: one that skips three in four never reaches the fill's end inside the window,
  and one that skips one in four reaches it but takes short blocks while the fill is still queued. Neither can hide
  behind audio that was already queued. Consecutive blocks must also run on with no gap, so
  no sample is dropped: this is not an in-order check (it is self-consistent by construction and cannot see a
  reorder). The window is 350 ms: as much as `MAX_MS` (150 ms) plus a frame (~20 ms) can already be queued when the
  fill goes in, so ~170 ms can pass before the fill is touched and ~270 ms before it is spent (nearer ~282 ms in
  practice, because the page's own lateness estimate reads low by design) - 350 ms covers that with ~68 ms to spare
  while still ending 150 ms inside the spin. It is a margin, not a proof. The fill
  is 100 ms and no more because the queue holds 300 ms (`CAPACITY_MS`) and drops the oldest samples on overflow.
  A page-side `buffered()` comparison was written and then rejected: it reads the processor's last report, up to
  ~12 ms stale, and in a probe it read 0 while the worklet then played 705 samples, so it can pass a starved queue.
  The Help's "a busy page doesn't make it stutter" is corrected to what happens: sound keeps playing for as long as
  its queue lasts (a few tens of milliseconds), then fades to silence. `tools/browser-check.js` and `docs/using.md`
  only; no page behaviour changed.

- **What the ROM privacy text says about Claude.** The README, the Using guide, the front page, the **/roms** page, the
  Help page and the ROM panel said ROMs are "never uploaded". That is true of CLOADM itself, but Claude's `peek` and
  `disassemble` tools read whatever the machine has mapped, ROM areas included, and what Claude reads goes to Anthropic
  with the conversation. The copy now says both: CLOADM never uploads your ROMs and never puts them in share links or
  exported settings; if you use Claude, what it reads from the machine's memory (ROM areas included) is sent to
  Anthropic as part of your conversation. The Ask Claude panel's footer line, `docs/claude.md` (the Consent and tools
  paragraphs) and the Help page's "What Claude can do" say the same. Wording only: no tool behaviour changed, and the
  browser check asserts the new text.

- **A phone held sideways keeps the whole control row in view.** On a short landscape screen (an iPhone in Safari,
  about 1000x461 or less) the row under the screen cut BREAK and CLEAR to "BRE" and "CLEA", and in Safari its lower
  part fell behind the bottom edge, as the panel and the screen were sized with `vh`, which counts the height behind
  the browser's toolbar. The row (BREAK, CLEAR, Keys | Joystick, Menu) is now centred along the bottom, as wide as its
  labels need and at least as wide as the screen, under the keyboard's halves as well; the panel and screen are sized
  with `dvh` (where the browser has it) and keep clear of `env(safe-area-inset-*)`, the page now covering the display
  (`viewport-fit=cover`). The keyboard's rows share the height above the row (56 px, never under 40), and a window
  over 900 px wide no longer pulls the panel off centre. In Joystick mode the row is the same; the strip goes to two
  rows of four, with SPC, ENT and BRK as short labels (named "SPACE (SPC)" and so on, so the label shown is in the
  name), where it clipped SPACE, ENTER and BREAK; on the shortest windows (653x280) the keys close up so each keeps
  40 px without running into the top padding. As the page now reaches under a notch and the home indicator, every
  overlay keeps inside the safe area as well: the toasts (also where `js/ui/feedback.js` places them), the install
  card (and `js/ui/install.js`'s placement), the command box, the Ask Claude panel and sheet, the status pill over a
  page view and the chat's turn status, all through one `safeArea()` (`js/ui/page.js`) and the `--safe-*` insets.
  The browser check's input-screen group loads six short landscape sizes (the iPhone 15 and SE in landscape, 844x390
  and 932x430 with emulated notch insets, 667x375 and 653x280) in both modes and requires every control whole,
  inside the safe viewport, clear of the screen and of each other, and puts each overlay inside the emulated safe
  area sideways and upright.

- **The on-screen ← key reads as backspace.** The Dragon's and CoCo's ← (backspace) key on the touch keyboard, upright
  and in the split keyboard sideways, keeps its arrow with a small DEL under it, and its accessible name is
  "DEL (Backspace)", beginning with the word shown (WCAG 2.5.3). The browser check's input-screen group asserts the
  name in both layouts.

- **Tapes that load over BASIC's own memory now start.** A machine-code tape dropped on the page (or opened, or
  loaded from the Library or a link) went in with `CLOADM:EXEC` typed on one line; a tape that loads over BASIC's
  line buffer (from $0150, as many commercial tapes do) overwrote the `:EXEC`, and its program never ran. The page
  now types `CLOADM`, waits for the tape, and types `EXEC` on a line of its own only once BASIC is back at its
  prompt; a tape that starts itself gets no keys at all (`Session.loadMedia`, `Typist.typeWhen`).

- **A tape loads on a clean machine.** Before a tape loads through BASIC the machine is restarted, as on a machine
  just switched on (the deck and the cartridge stay); what ran before (a `CLEAR`, 64K mode, a crashed program)
  no longer moves BASIC's stack and memory under a tape that relies on them. The status line says "Restarted for a
  clean load".

- **`.CAS` files with short leaders load.** A `.CAS` file has no silence and often shortened leaders; BASIC waits
  half a second after starting the motor before it looks for a block, so the first data block of such a file was
  missed and the program loaded 255 bytes low. Tapes are now played with silence around each namefile and a full
  128-byte leader in front of the blocks BASIC looks for, the amounts MAME uses (measured with
  `tools/mame-diff/tape/run-playback.js`, our own firmware in MAME and here: the same silences and the same blocks
  read on the Dragon 64 and the CoCo). Snapshot format version 3 records a tape's position in the new signal;
  version 1 and 2 files restore their tape at the same place.

- **A tape dropped while the machine runs without ROMs uses your stored ROMs.** The welcome menu, LIZA, the colour
  demo and **Run without ROMs** take the machine's ROMs out for the rest of the visit; a tape dropped then went
  straight into memory on the stub firmware, which has no BASIC for the program to call, and a commercial game
  crashed with its data on the screen. If the machine's ROMs are stored, the tape now uses them again and loads
  through BASIC ("Using your ROMs again to load … through BASIC"); without stored ROMs, or with **Load .CAS straight
  into memory** ticked, it goes into memory as before, and so it does if the stored ROMs do not start BASIC (the
  page says so). The Claude chat's own machine never takes them.

- **The Dragon's and CoCo's single-bit sound is 32 DAC steps loud, as in MAME** (it was 31.5: 1.5% quiet against
  the DAC). The Tandy service manual's resistor values (as MAME's `coco12.cpp` cites them) make it the weight of the
  DAC's top bit; `run.js <dragon64|dragon32|coco> --sound` measures it against MAME's `-wavwrite`, and
  `tests/cli-wav.test.js` pins it.

- **Claude's `machine_info` named the MC6847 graphics modes wrongly from GM2 on**: PMODE 4 (GM7, $F8) read as
  "256x192 4-colour" instead of 2-colour, and every mode from GM2 one step off. The names now come from the VDG's own
  mode table (`js/chips/mc6847.js`), with the data sheet's names (CG1 … RG6), and the CoCo 3's legacy VDG modes name
  their graphics mode too.

### 0.1.6-pre

#### Added

- **Claude reads the Dragon 64 Plus's 80-column screen.** `screen_text` (and `machine_info`'s `video.readable`) used
  to decline the HD6845S screen; now, while the Display tab shows it, it reads the board's 2K video RAM as the CRTC
  walks it (start address R12/R13, R1 columns, R6 rows, the 2K wrapping), the same walk the picture is drawn from,
  with `screenRows`, `startAddress` and `base`. Codes `$20`-`$7E` are read as ASCII, an assumption no source could
  confirm; it declines, rather than guess, an interlace mode, inconsistent or oversized registers, rows under the
  board's 10-line character and any other code. No character
  generator ROM is needed. Verified with our own firmware (`tools/mame-diff/d64plus/plustext.asm`): in lockstep
  with MAME 0.264 to HALT, and six screens identical to MAME's pixel for pixel (`run.js d64plus --plustext
  [--video]`); `tests/d64plus-screen-text.test.js` and the browser check's Ask Claude on a d64plus.

#### Changed

- **The welcome demo's sound is one short clean tone.** "2 COLOUR AND SOUND" used to write one DAC value per frame, a
  staircase that ticked at the field rate and popped from full scale to zero about once a second. It now plays a
  single tone as the colour bars start: a square wave around the DAC's centre `$80` (high `$B0`, low `$50`, about 37 %
  of full scale), 659.9 Hz (a cycle-counted loop: 1356 cycles a period at 0.894886 MHz) for 264 periods, 0.40 s, ending
  on `$80`, and then nothing more is written to the DAC. The bars, their scrolling, the colour-set flip and the key
  that returns are unchanged; the first bar frame comes 0.4 s later. `tests/demo-tone.test.js` runs the demo on the
  Dragon 64, CoCo and CoCo 3 and checks pitch, length, amplitude, the first and last value, the largest step, 200+
  silent frames afterwards and the picture against the bars' definition.

- **Every DriveWire server the Session builds reads the store's case rule, and now each one is pinned.** The
  Session creates three servers on the same media: the Becker port's, the one a real CoCo is served from over Web
  Serial (`serveRealCoco`), and the chat's. Each is given the store's name comparison at construction (GAME.DSK and
  game.dsk are one file on a folder that does not tell cases apart), but only the Becker one was tested, so
  dropping that wiring from either of the other two left every suite green. `tests/drivewire-samename-servers.test.js`
  checks all three: on a case-insensitive store a named-object mount of the other spelling resolves to the drive
  that already holds the file and adds no drive, and a second drive on that file is refused naming the first; on a
  case-sensitive store the same calls are two files, so the mount takes a free drive with its own bytes and the
  second drive is allowed (the control that stops these checks passing on a server which refuses everything). The
  real CoCo is served over a stub serial port, not Web Serial. No product change: `js/` is untouched, and the
  wiring was already right, just untested (on the commit before this one, with both non-Becker wirings removed, the
  three suites that cover those servers still passed).

#### Fixed

- **A new blank disk and an import of its name racing each other.** Both check the library for the name and then
  write it, with a listing and the wait for the drives' writes in between, so two of them could both pass the
  check: the later write replaced the earlier image under its own name, and the drive then read back the other
  image's bytes (a new blank disk could end up holding the imported image's bytes, and the imported bytes were
  gone with no error at all). A new disk, a drive import and a Library import are now made one at a time: a
  second one waits for the first to have written and then checks again, so it is refused as it would have been
  had it come second -- the second new disk with "There is already a disk named … in your library", an import of
  the name with the drive it is in, and a new disk's first free name skips a disk a queued import has just made.
  Names compare the way the store does, so `GAME.DSK` and `game.dsk` are one name on a case-insensitive store and
  two on a case-sensitive one. A second creation of a name -- in another drive or the same one, under the same
  spelling or another case, and including a name a new disk picks for itself -- is refused and the first one's
  bytes are kept; a disk already in the library is replaced only by an import asked for after its creation
  finished, which is how a disk in a drive takes a newer copy of itself (and if the first creation fails, nothing
  is refused). A Library import waiting its turn when the library starts moving is refused rather than written
  into the folder it is leaving. There is no deadline: a creation whose store write never answers holds the later
  ones until it does, as a hung store write already holds a mount or a library move, so nothing runs alongside it.

- **Moving your library no longer loses (or strands) what was being saved.** **Where your library is kept** copies
  every file to the new place, and it could copy the library out from under a Library operation already under way:
  an import, a rename, a delete, a quick-save slot or a DriveWire image started just before the move landed in the
  old place after it began, so it was either dropped or missing from the moved library. The move now waits for
  those operations to finish first (theirs or their failure, which stays theirs to report), and refuses a new one
  while it copies, saying "The library is being moved: try again once it is done" - the same answer the Library's
  own changes already gave. The wait is bounded: an operation that never ends (a folder whose permission went, a
  store that stopped answering) does not hang the move for good - after 30 seconds in all, the drives' last writes
  and the Library's operations waiting together under the one limit, it stops with a message and your library stays
  where it was. The Undo of a save, a ROM drop or ROM pack restore (which write the library's own index), and a
  DriveWire mount or named-object create on the emulated machine's Becker port (a mount hands the drives the store
  they then write in, and so did a NitrOS-9 boot) are covered too. A mount begun while the copy runs is
  refused. A guest's create (the stat, the write of the new object and handing the guest its drive) is one Library
  operation: begun while the move copies it is refused (answered 0); under way when the move starts, the move waits
  for it, then finds the guest's new drive mounted and is refused itself ("Eject the disks first"), with nothing
  copied and the session on the place that drive writes to. A NitrOS-9 boot is refused before it changes the machine
  if a move began during its reads; past them, a move that begins during its mount waits for it and is refused the
  same way, so a boot is never left half done; an image added in the NitrOS-9 slot whose boot a move then refuses
  says it was kept ("… was saved to your Library but not booted: …"). This covers the Becker-port server; serving a
  real CoCo over Web Serial and the Claude chat's own DriveWire server are not covered here (`js/session.js`,
  `js/drivewire/server.js`, `tests/move-inflight.test.js`).
- **DriveWire's Save drive 0 threw when its image list could not be read.** With no drive chosen, **Save drive 0**
  asks the store for the first image; a refused listing (a folder whose permission was revoked, a store that would
  not answer) made that a promise nothing handled, and with no image at all it read a name off an empty list
  ("Cannot read properties of undefined"). It now says what the Library says, on the status line ("the DriveWire
  images: the folder's permission was revoked", or "No DriveWire image to save: add one first."), and the box
  renders empty rather than aborting (`js/ui/drivewire-panel.js`; the browser check refuses the listing and clicks Save with no drive chosen,
  counting unhandled rejections).

- **A background save that fails can no longer stop the media library saving anything again.** The page's
  handler for a failed background write (a full browser, a permission that went away) draws the status line; if
  that handler itself threw, the media index's write queue took the exception and every later write was dropped
  for the rest of the session (the ROM images of a program loaded afterwards, the recent list, the name map), and
  waiting for the queue rejected with the handler's error. The index now catches its handler's error and reports
  the failed write itself (`console.error`: always when no handler is set, as an embedder may leave it, and when
  the handler threw), and the queue goes on (`js/media/library.js`).
- **A disk image no longer fails to go into a drive when another drive is writing.** Mounting a stored disk reads
  it once every queued change has reached storage; when a change was queued while it read, it read again, and after
  four reads it gave up with "the drives kept writing while it was read". The check counted every change to every
  stored disk, so writes on another drive (or a long transfer to a slow store) could use the four up and make a
  perfectly good mount fail with no data lost. The mount now reads again only for changes to the image it is
  mounting, and which names are that image follows the store's case rule (the same measured rule the Library's
  guards use): on a store that keeps `A.VDK` and `a.vdk` apart only its exact name counts, and on one that holds
  them as one file either spelling does. A store whose rule is not measured yet is taken as case-insensitive, so
  the mount reads again rather than keep bytes that may be stale. An image that really keeps changing under the
  read still ends with the same message after four reads (`js/session.js`).
- **A NitrOS-9 floppy image added to the Library is written through the disk queue.** Picking or dropping a
  NitrOS-9 floppy image stored it with a direct write, outside the queue the drives and the Library's disk changes
  use, so a mount of the same name reading at that moment could take the bytes from before the write without
  reading again (a torn read). The write is now queued like every other change to a stored disk, so such a mount
  waits for it or reads again (`js/session.js`).

- **The browser check drives Stop in both orders, and reads the translated key as the exact set.** The ask check
  clicked **Stop** as soon as the pill said "Claude is typing line …", and the pill takes its line number from
  the typist queue before any key has been read (`js/ui/claude.js`). Stop could then land with nothing typed,
  and the page correctly said "– stopped before typing" (`js/claude/actions.js`: it says "while" only when keys
  were delivered) while the check demanded "while": a one-frame race. Measured on a Mac with a probe in a copy:
  Stop was clicked with 0 keys read and the line still said "while" in 6 of 6 runs, and the same code failed the
  phone case on a loaded full run. The check now waits, fail-closed, until the typing job has read a key and is
  still typing, asserts that state at the click, and then asserts "– stopped while typing 40 lines" exactly. A
  new case holds the machine with the page **Pause** (which pauses the machine, not Claude), asserts the job is
  typing with 0 keys read, and asserts "– stopped before typing 40 lines" exactly; it runs last because its turn
  makes a restore point. The translated Shift+2 check asserted that the character's key was among those held, so
  a page bug leaving SHIFT down with `@` would pass; it now asserts the whole held set from the matrix
  (`js/machines/keyboards.js`): `2, SHIFT` for `"` and `@` for `@` (this host's Chromium reports `@` for
  Shift+2, so only that branch runs; the `"` case is asserted but unexercised here). `tools/browser-check.js`
  only; no page behaviour changed.

- **The browser check is host-independent, and its keyboard checks no longer race the machine.** Several of
  its checks only passed on a PC or on an idle machine. The desktop "Commands…" check expected `Ctrl K`, but
  the page chooses that hint when `navigator.platform` is not a Mac or an iOS device (`js/ui/command-box.js`)
  and a Mac renders `⌘K`. That block now pins the platform to a PC before the page loads and asserts the
  literal `Ctrl K`, the Mac block keeps its own, and a new table pins Mac, iPhone, iPad, Windows and Linux and
  asserts each one's literal hint, so the page's own platform test is exercised on every branch and a wrong or
  missing hint fails. The input checks read the keyboard matrix at fixed moments: `heldNow` ran a fixed 3
  emulated frames (translated Shift+2 and positional Q), and the joystick "does not type" check read it with
  no wait at all. A held key goes through `KeyQueue`, which applies one change a frame and holds a key 3
  frames, so on a loaded machine the read could see the previous step's release and not yet the new state. The
  two `heldNow` checks now wait for the queue itself to drain (`session.keys.pending`), and the joystick check
  drains the queue and the matrix before reading. Measured on a Mac with `--only input,commands`: the old
  checks failed `input` in 2 of 3 runs, and this code passed all 45 checks in 3 of 3. `tools/browser-check.js`
  only; no page behaviour changed.

- **The test gate's summary check, closed where it could still pass a suite that failed** (the follow-ups from that
  change's review). A suite that stopped part-way could still print its summary from a `beforeExit` or `exit`
  handler, and the gate read that as a pass; every write made while the process is shutting down is now marked and
  not read as a summary (`tests/no-exit.js`, `tests/suite-verdict.js`). A suite whose summary it reached while
  running and which then printed a line at exit was FAILED on main; that healthy suite now passes. A suite that
  printed `FAIL <what>` to stdout and then a passing summary, or reset its own exit code, passed; any line starting
  `FAIL ` now fails it whatever it exits with (no suite here prints one on a passing run: they were all run and
  scanned, and `tests/allsummary.test.js` holds that). The static check that every suite prints exactly one readable
  summary now reads double-quoted strings, `console.info`/`console.debug`, `%d` formats and a concatenation of
  three or more literals, which it missed before. Every summary pattern's `^` and `$` is held by a rejected line
  only that anchor rejects, so no anchor is unpinned. `tests/asm.test.js`'s
  comment claimed the LIZA conversation was counted in its tally; it is not, and its failures now print in the
  gate's one `FAIL ` shape rather than only in the summary's last word.
- **A regression count that never answers fails the gate instead of hanging it.** `tests/all.js` asks the
  regression suite for its case count with `--count`; that call had no timeout, so a child that never exited left the
  gate waiting for ever. It now runs under a 10 s cap (about 180x the measured 55 ms, so a slow machine is never
  mistaken for a hang), kills the whole process group on timeout, and fails the run naming the child. The test's own
  bound is a hard one with the group kill, so a regression there hangs nothing.

### 0.1.5-pre

#### Added

- **Install CLOADM as an app.** **Install CLOADM…**, at the foot of the **machine menu**, runs the browser's own install prompt where there
  is one (Chromium, with its mini-infobar suppressed and the page's own card asked instead) and shows the steps
  that install it elsewhere (Firefox Android, Samsung Internet) and on iOS, which has no install event (Share →
  Add to Home Screen). Once a program has run for a minute on a visit, the page offers it in a card that
  covers nothing you look at or press (the screen, the machine controls, the app bar, any on-screen key):
  bottom-right over the page, beside the screen, or a one-line strip between the screen and the keys on a phone
  held upright. With no such room it is deferred unspent and comes when a resize makes room; a menu or a view
  opening takes it away unanswered and it returns when they close. It never takes the keyboard from the machine
  (Esc on the screen stays BREAK); Esc elsewhere or **Not now** to wait 14 days (a
  second **Not now** ends the offers), **Don't ask again** to end them at once, and the browser's `appinstalled`
  shows "Installed." and stops asking. The card, the Menu item and their state are `js/ui/install.js` (the rules
  are pure functions, pinned in `tests/install.test.js`); the Help page has the steps for every browser.

#### Changed

- **Restore points: one small line instead of a card after every message**. Under the latest turn
  that changed the machine: "↶ Restore to 23:58 · Restore points…", the second opening every point (the last 10)
  and what restoring does and doesn't roll back; while a turn runs, "Restore point at 23:58 · Stop first to restore".
  The same line in the side panel, the phone sheet and the full-screen chat; after a restore it moves to the
  previous point's turn. The "✓ restore point made" log line is gone, and nothing calls it Undo.
- **What Claude did, one line per action under each turn**, replacing the activity log: "✓ typed
  "DIR"", "– didn't type "DIR": you said no", "– typed "DIR", but the machine didn't read the keys", "✗ couldn't
  …", partial pokes and loads, " · undone at 00:02" after a restore; a turn of more than 3 actions folds its ✓ lines
  into one button with the reads counted; a turn that only read says so on a plain line ("read the screen 2×,
  memory 1×") and a read that failed is a ✗ line. A reset of the machine under Claude's typing is reported as
  `machine-restarted` ("– typed "1", then the machine restarted"), not as a Stop. Never printed on
  the full-screen chat's own screen
  (`js/claude/actions.js`, `js/ui/claude-lines.js`, `tests/claude-actions.test.js`).
- **A released CHANGELOG section can no longer be edited by accident.** `tests/changelog.test.js` compares each
  `### <version>` section with the same section in its release tag (`git show v<version>:CHANGELOG.md`), byte for
  byte, except for three named copy corrections kept in `tests/changelog-guard.js` with a reason each; new entries
  go under `## [Unreleased]`. It also fails if the newest tagged heading has no `## [Unreleased]` above it. CI's
  suites job now checks out with `fetch-depth: 0` so the tags are there; a checkout without them prints a SKIP
  line naming each missing tag and does not claim a comparison.
- **The browser check's `ask` group no longer fails now and then on "Ask Claude opens the side panel again".** The race
  was in the test: a machine switch fetches the welcome menu's program and starts it when the bytes arrive, and the
  test's `stubPrompt` (which ends the menu) could run first, so the menu started after it and the Ask button, which
  opens the full screen chat while the menu runs, did not open the side panel. The test now waits for the menu to
  start before ending it. The product behaves as designed (the menu starts, then the button follows it).
- **Tests for the welcome menu's offer on a 6309.** `tests/cpu6309-offer.test.js`: on every model with a 6309 option,
  switching to it offers the menu (`'menu', 'back'`), `offerMenu()` offers it after a link's `menu: false` switch, the
  file it fetches is `examples/welcome.bin` (the 6809 build, the same one the 6809 gets, and it exists), and an
  embedded session or a machine with ROMs is not offered it. The browser check's `cpu6309` group opens the literal
  `?machine=coco3&cpu=6309` link: the menu is on screen, no error toast, no 404, no page error, and the Debugger
  shows E, F, W, Q, V and MD. Each check turns red when the lookups go back to the CPU name instead of its family
  (the old "Welcome: examples/undefined: HTTP 404"), or when the link's `cpu` is dropped.

#### Fixed

- **Claude no longer forgets what it did, and no longer claims more than the machine shows.** Claude in the Ask
  panel said it had typed DIR and PROCS, and later that it could find no record of doing so. The chat kept only
  each reply's text, so the next request held Claude's claims without the tool calls and results behind them; a
  turn that failed after its tools ran (Stop, a network error, a stall) was dropped whole although the machine had
  changed. A turn is now recorded whole (the line, every `tool_use` with its `tool_result` as sent, the reply); a
  failed turn keeps the rounds that completed, with a note from the page saying how it ended; the oldest turns are
  dropped whole, never half a tool pair. What the views show is unchanged. `press_break` and `run "RUN"` now go
  through the paced typist and say whether the machine read the keys (`press_break` answered `{pressed:true}` at
  once, and `run` `{started:true}` with RUN only queued); every keyboard tool's description says that *consumed*
  means the keyboard was scanned with the key down, not that the program acted on it. The brief tells Claude to
  check a change with `screen_text`, `peek` or `machine_info` before saying it happened, and to call it unverified
  when it can't; it no longer assumes BASIC (a machine with NitrOS-9 running, or without ROMs, is described as it
  is) and gives the machine's own screen size rather than the chat firmware's, which only the full-screen chat is
  told (`js/claude/chat.js`, `js/claude/backend.js`, `js/claude/history.js`, `js/claude/brief.js`,
  `js/machines/typist.js`, `tests/claude-history.test.js`).
- **Disk names that differ only in case on a folder that does not tell them apart.** In a library kept in a folder on
  macOS or Windows, `GAME.DSK` and `game.dsk` are one file, so putting both in drives (or importing one over the
  other) had two drives writing one file. Every Library and drive guard — mount, import, rename, delete, new blank
  disk and its first-free name, and the drives card's "Disks in your library" list — now compares names the way the
  store does, and the shown name stays the one the disk was stored with. The store's rule is measured, not assumed,
  from a listing and one stat: nothing is written to the user's folder. (It differs by file system, not by backend:
  for example, Chromium's Origin Private File System tells `GAME.DSK` from `game.dsk`, while a folder on a default
  (case-insensitive) APFS or NTFS volume does not.) A store with no name to ask about yet is treated as
  case-insensitive until it has one. A case-only rename (`GAME.DSK` to `game.dsk`) is refused where it would replace
  the file and then delete it. A store that does tell cases apart keeps behaving exactly as before.
- **DriveWire: one image in two drives.** The same disk image could be mounted on two DriveWire drives, or put
  there while a drive already had it; both drives read and write the stored image in place, a sector at a time, so
  they overwrote each other's sectors. Mounting an image a DriveWire drive already holds is now refused, naming
  that drive, and the drives panel no longer offers it for another drive. Mounting it again in the drive that
  already has it still works, as changing its write-protect box does. A DriveWire image and a floppy cannot be the
  same stored file, so nothing changes between the two kinds.

### 0.1.4-pre

#### Added

- **Claude reads the CoCo 3's GIME text screens.** `screen_text` now reads every GIME text mode on the CoCo 3
  (6809 or 6309): 32, 40, 64 and 80 columns, with or without attribute bytes - NitrOS-9's 80-column screen and
  BASIC's `WIDTH 40`/`WIDTH 80` included - where it used to answer that it only handled the 32-column VDG screen.
  The GIME itself walks the screen from the emulator's own state (video start, row pitch, horizontal offset, lines
  per row and the rows shown), never the registers a program can't read back. Attribute bytes come back as runs
  of colour, underline and blink, never as characters; the GIME's international characters as the letters they
  show (`Ç ü é …`). A GIME bitmap, or rows too short to show a character, is still declined with a reason. Checked
  against MAME 0.264 on `coco3` and `coco3h` with new firmware (`run.js coco3 --video --text`): 14 screens, every
  pixel outside the glyph shapes of our own font identical, and MAME's glyphs where the expected text says.
- **The Ctrl/⌘K command box is discoverable.** With nothing typed it lists every command, grouped (Claude, Files, Views,
  Settings, Machine), with no row chosen until the first ↓ (so Enter on the empty box does nothing); the list scrolls
  inside the window and keeps the chosen row in view. A **Commands…** link in the app bar (behind Menu on a phone,
  and in the touch keys' Menu) opens it on every screen size, the Ask panel's empty state mentions the key on
  desktop, and Help has a **Commands and shortcuts** section and a **What Claude can do** section. When the
  one-row app bar (1200 px and up) would not fit in a wide fallback font, the key hints and the RAM size give way
  before anything wraps (the machine button's title and accessible name still say the RAM size).

#### Fixed

- **Time between instructions: an outside I/O access no longer runs the machine ahead.** `ioTime()` answers "the
  tick at which the current instruction touches the bus", but between instructions it returned the end of the
  *last* step, because the CPU keeps its cycle count after a step. A tool that looked at the machine between
  steps — a debugger's write, a stub hook — therefore fired scheduler events up to a whole instruction early
  (a 6309 `TFM` is tens of thousands of cycles, ~3.3 frames on the CoCo 3), and a machine restored from a
  snapshot answered differently from the original for the same access. The same fault in the CoCo 3's
  `accessStart()`, reachable between steps through the MAME-compat interrupt sync. Between instructions both now
  answer `now()`, which also moves the exact-time clock (`clockUnits()`/`tickAt()`) back to the machine's own
  time for every family. A CoCo 3 instruction suspended by the disk controller's HALT is the one between-step
  state that keeps the held access's time while its events run, and takes `now()` again once parked. Inside an
  instruction nothing changed (`tests/iotime.test.js`). One regression hash moved — the CoCo 3's SSC trace, from
  24,298 to 24,301 instructions — because its card is caught up between steps: on all three models the catch-up
  was early, but only the CoCo 3's step lengths are multiplied by `div`, so only there did the early answer
  cross a card instruction (counted on the card, the CoCo 1/2 and 2B run it 3,932 steps either way and the
  CoCo 3 56,541 before, 56,545 after). Its device-write rows and work RAM are identical.
- **Symbols typed on the keyboard are the ones you typed.** In translated mode (the default) the host's Shift went
  through to the machine, so a character the host types with Shift but the machine has unshifted came out
  SHIFTed: `:` typed `*` on every machine, `@` typed SHIFT+@ (a pause in Color BASIC) and `^` SHIFT+UP; on a
  layout that shifts other characters (the digits on AZERTY, for one) many more were wrong. The character now
  decides the machine's SHIFT, whatever the host's Shift is doing; letters and the named keys (BREAK, CLEAR, the
  arrows) still take the host's Shift. Typing fast also lost SHIFT: when the keys queued up behind the host,
  letting go of Shift could reach the machine before the shifted keys typed with it (`!"#` typed `!23`).
  Positional mode keeps the host's Shift as the key at its position, so the MC-10's and Alice's left Shift is
  CONTROL there, as the positional map always said.
- **The Mac's CLEAR is documented.** The Keys help and `docs/using.md` now say that on a Mac keyboard without
  `Home` or forward `Delete`, CLEAR is `Fn`+`←` or `Fn`+`Delete`, and that `Option` and `Cmd` stay with the Mac.
- **The docs, the page and two messages sent NitrOS-9 users to the wrong place.** The project's GitHub releases page
  has only "Source code" archives, no disk images. Everything that said to get a NitrOS-9 release there
  (`docs/using.md`, the NitrOS-9 slot's note under the screen, the "no image" messages) now names the v3.3.0
  SourceForge page, the two archives (`nos96809l2v030300coco3.zip`, `nos96309l2v030300coco3.zip`) and the file inside
  each to use (`..._becker.dsk` for DriveWire, `..._40d_1.dsk` for the floppy drive). The pins in
  `tools/nitros9/fetch.js` are unchanged (checked: both archives download from that page and the images match their SHA-256).
- NitrOS-9 card: the image list no longer sticks out past the card (it is capped to the card's width, and its title
  shows the whole name). A long file name in a Drives tile now stays on one line with the ellipsis in the middle, so
  the ending (`coco3_40d_1.dsk`) stays visible, and the full name is the tile's title. The browser check measures
  both at 1280, 1440, 1920 and 390 px wide.
- **Dragon 200-E: positional keyboard mode typed nothing.** `positionalKeys` had no layout for the 200-E's keyboard,
  so every physical key was dropped. The layout is the Dragon's with one binding changed, as in MAME 0.264's
  `dragon200e` ports (read from a running MAME): the physical `;` key is the 200-E's N-tilde. `tests/input.test.js`
  checks all 55 physical keys against MAME's rows and bits, and the browser check types in positional mode on a
  200-E.

### 0.1.3-pre

#### Fixed

- **CoCo 3: a memory write from outside the CPU left the CPU at the old clock.** The Debugger's memory write
  (which goes through the bus) to `$FFD8`/`$FFD9` set the GIME's fast bit but not the machine's clock divider,
  which only a following instruction could update: the GIME was at 1.79 MHz while the CPU still spent 4 clocks per
  cycle (about 14,934 instead of 29,867 cycles per frame). Writing the rate the GIME already held never corrected
  it (`js/chips/gime.js` reports no change then) and only a later write that changed the bits did. An outside write
  now takes the new divider at once; a program's own write keeps the instruction-timed path unchanged
  (`js/machines/coco3.js`, `tests/coco3.test.js`). A snapshot taken while the bug was live (a quick slot, a saved
  file) holds the GIME fast with the divider at 4; restoring it now derives the divider from the GIME, so the
  machine runs at the rate it reports instead of staying slow for good. An outside rate write while the disk
  controller's HALT holds an instruction drops that instruction (as any outside change does: its halted time counts
  at the old rate) so the CPU runs on at the new one; a snapshot of an instruction held after its own speed change
  keeps its saved divider.
- **Ask Claude no longer goes silent during a turn.** While Claude thought or wrote a long tool call (a `load_basic`
  program streams no text), the side panel showed nothing and had no Stop until Claude acted on the machine. Every
  view (the side panel, the phone sheet, the full-screen chat, and the page views: Share, the Library, Add ROMs and
  the Debugger) now shows the turn's status with **Stop**:
  *Thinking…*, *Using <tool>…* or *Waiting for your OK*, with the card scrolled into view. Stop at a card or while
  a tool runs ends the turn without another request. A stream that sends nothing for 60 seconds ends the turn
  with "Claude stopped answering", and an error event in the stream reads as the error it stands for (an
  overloaded API says so).
  Stop now also ends a turn while `assemble_and_load` waits for an `INCLUDE` file that never arrives (the read is
  aborted, and on its own gives up after 15 seconds with the new tool error `include-unreadable`). A pause made by
  pressing a key on the machine ends with its turn, so the next turn no longer starts paused with no Resume; the
  full-screen chat now has **Resume** beside Stop while paused (on a phone held sideways too, above its keyboard),
  the side panel's status line has Resume too (where the open panel covers the screen), the pill on the screen
  fits a phone's screen (its buttons were cut off), a later turn that only answers in text is no longer paused by a
  key, and a key pressed while a card waits for your answer pauses Claude without hiding the card (see "Allow and
  resume"). While Claude is
  paused, **Esc stops Claude** in every view (the side panel at any width, the phone sheet, minimised, the
  full-screen chat in its chat and BASIC views, a phone held sideways with its keyboard); it is Stop only, not
  also BREAK to BASIC, and a confirmation, menu or card open during the pause takes the first Esc. The pause's
  status says so ("Paused: you pressed a key · Claude's next action waits · Esc stops Claude"); before, Esc there was BREAK, Claude stayed
  paused and a later Resume typed everything it held. The browser's Fullscreen hid every Stop and Resume: the
  fullscreen screen now shows Claude's status with Stop (and Resume while paused), leaving Fullscreen while paused
  (Esc there) stops Claude, and a card waiting for your answer ends Fullscreen. A Reset or a power cycle while
  Claude acts on that machine or is paused stops Claude ("[stopped: you reset the machine]"), and so does any other
  restart of it (a program or cartridge that starts, the welcome menu, LIZA, ROMs cleared) and any program you
  load or run on it; a snapshot load or a
  machine switch closes the conversation; a later Resume never types held keys or runs a stopped action. The page
  views hid every Stop (Claude's own "3" at the welcome menu opens Add ROMs): they now show Claude's status at the
  bottom of the window with Stop, Resume while paused and Answer while a card waits, and a card raised while a view
  is open closes the view so the card shows. Wherever no other Stop can be reached (a phone held sideways with its
  touch keyboard and the panel closed or minimised), the same status with Stop shows over the screen. Every way you send input to
  the machine Claude is using now pauses Claude as a key on the screen does: a key with the focus on the page,
  Shift (and Ctrl or Alt on a CoCo 3), an on-screen key, a paste, the type-in panel, a tap on the welcome menu
  and a POKE from the book (before, those went in unpaused and counted as
  Claude's, so your "1" at the welcome menu started LIZA as if Claude had chosen it). A "[stopped]" note no longer
  stays in the side panel after a turn the full-screen chat starts. With a drawer tab open from the Ask panel's
  rail, Esc closes the tab first (as a menu) and is no longer also BREAK; a page view closes the tab. A card waiting
  for your answer makes the touch keyboard step aside in every layout. A reply
  with no text is no longer kept as an empty message, which made the API refuse every later request of the chat: a
  turn of tool calls only is kept as a note of the tools used (for the model, not shown), a refused question is dropped (and shown with
  "Claude declined to answer this one."), and requests are always sent as a conversation the API accepts (one that cannot be made valid fails the turn with
  an error instead of being sent; a blank line starts no turn).
- Claude no longer asks in prose before loading a long program and then has the page ask again: the policy now
  tells it to call `load_basic`, whose card is the question.
- **The app bar stays one row from 1200 px wide up, in any system font.** On a machine whose fallback font is wider
  than the developer's (CI's: Library, Debugger, Help and GitHub wrapped onto a second row, 116 px against 68 at
  1280 x 720) the status text now gives way with an ellipsis before anything wraps; below 1200 px the bar wraps as
  before. The browser check measures it with `getBoundingClientRect` at 1280 x 720, in the page's font and in a wide one. The status text's `title` holds the whole text, so what the bar clips
  can be read on hover.

#### Changed

- **"Allow and resume".** While Claude is paused by your key, a card waiting for your answer says so, and its
  accept button reads **Allow and resume** (**Load and resume** on the load card): one click gives consent and lets
  Claude go on. The decline button never resumes. The status shows the pause (with Resume) rather than *Waiting for
  your OK*. Turning "Let Claude use the emulator" off while Claude is paused now withdraws consent for what the pause
  holds: on Resume the waiting action is refused, even one you had allowed on its card (before, it still ran), and
  typing held back is dropped instead of typed. Turning the switch on while paused does not resume.
  Esc while paused with a card up stops Claude. A card that ends the browser's Fullscreen is no longer taken for your
  Esc (which stops Claude) when a key paused Claude just before the browser reported it.
- **More of your input pauses Claude.** An edit in the Debugger (a byte, a register, a flag), the embed API's `poke`,
  `loadBasic`, `load` and `insertTape`, and a gamepad, the mouse as joystick or the on-screen touch stick and its
  FIRE (a fire press, or a push out of the dead zone; not a stick resting with noise or jittering at the dead zone's
  edge) now pause Claude acting on that machine, as a key does. On a phone, a card taller than the room the sheet
  leaves it now scrolls so its buttons show (with the key and privacy lines below the message box, Allow was hidden
  under the status line). Paused at a card you then decline, Claude is no longer shown as acting while it only writes
  its reply; every paused state says "Paused: you pressed a key · Claude's next action waits · Esc stops Claude".
- **The Ask panel's pause and the acting tools' gate are one mechanism.** The pause made by your input
  (`Session.personInput`) is the one the acting tools' gate and pre-act re-check wait on, and it ends with its turn
  (`endClaudePause`), refusing the waiting call. Your input pauses an acting call from its gate onwards (a card
  waiting, its `INCLUDE` read), even before Claude's first change of the turn; nothing is written and no restore point
  is taken while paused. `include-unreadable` is in `assemble_and_load`'s description and in the codes table of
  `docs/claude.md`. New `tests/claude-ask-acting.test.js`, and the browser check's `askEsc` group covers Stop on the
  page views' pill while a call waits at its gate.
- Test follow-ups: `tests/restore-points.test.js` proves the chat's "Restore to before Claude's changes" keeps the
  point when the restore throws; `tests/allsummary.test.js` proves `tests/all.js` fails a run whose regression gate
  is missing or ran fewer cases than `--count`; `tests/claude-acting-contract.test.js` proves every acting tool's
  description names "Let Claude use the emulator".

### 0.1.2-pre

#### Added

- **A touch joystick in the on-screen panel.** A **Keys | Joystick** switch (on machines with a joystick port, so
  not the MC-10 or Alice, and not with a Hi-Res interface or The Rat in that port) turns the phone or tablet panel
  into an analogue stick on the right joystick — the one the first gamepad drives — with the pads' own dead zone,
  a floating base and about 56 px of travel, plus a large FIRE on the same button bit a stick's fire button uses,
  a key strip (SPACE, ENTER, BREAK, 1, 2, Y, N, ABC) and one-press ABC for the full keyboard. The stick and FIRE can
  be held at once; a gamepad connecting stands the stick down; the mode is remembered per machine and
  `?touch=joystick|keys` sets it for the visit. Keys mode is unchanged, with Hide keys moved into the panel's Menu.
- **NitrOS-9 from a floppy:** the release's `_40d_1.dsk` (35/40-track NitrOS-9 floppies) boots the same way with
  CLOADM's own floppy loader and the CoCo disk controller, no Disk BASIC ROM needed.
- **The Speech/Sound Pak on the Dragon 64.** The cartridge port's board menu now offers the Pak on the Dragon 64
  as it does on the CoCo 1/2, CoCo 2B and CoCo 3, music only (speech is still not implemented). The Dragon 64's
  run of this project's diagnostic firmware matches MAME 0.264 instruction for instruction to HALT, which is what
  offering it rests on; the other Dragon-family models (Dragon 32, Dragon 200, Dragon 200-E, Tano Dragon 64, Dragon Professional (Alpha)
  and Dragon 64 Plus) have not been run, so they do not offer it.

#### Fixed

- **The Debugger works on an HD6309.** On a machine with the CPU option set to 6309 the Debugger screen threw
  `ORDER[cpu] is not iterable`: its register order and flag tables had no 6309 entry. It now shows the full 6309
  register set (PC A B E F D W Q V MD X Y U S DP, with the condition codes as on the 6809) in the order the core
  has them, and the fields edit the core as the 6809's do; Q, the 32-bit accumulator, is shown and edited as eight
  hex digits. The tables live in `js/debugger.js` (`REGISTER_ORDER`, `REGISTER_DIGITS`, `FLAGS`) and the panel
  reads them, so a CPU is added, and a register's width set, in one place. A register field still takes a label
  (a program's `START`) as it does on the 6809. A direct operand is now disassembled against the CPU's real DP on a
  6309, where it used DP 0 (`js/debugger.js`). `Session.codeAt` (Ask's "What is this code doing?") had the same two
  faults on a 6309 - it read 6309-only opcodes with the 6809's table (LDQ shown as data) and left E F W Q V MD out
  of the registers it sent; both come from one helper now (`codeDisassembly`, also used by the Claude
  `disassemble` tool), so the debugger, the trace and Ask cannot disagree.
- **CoCo 3 disk controller HALT:** a sector read with the CPU halted could read the data register before its byte
  (NitrOS-9's floppy booter read LSN 0 one byte off, and every byte twice at 1.78 MHz). HALT now suspends the CPU
  inside an instruction as MAME's does, and the cartridge slot's line delays follow the CPU rate. A halted read whose
  DRQ never comes (an empty drive) holds the CPU across frames instead of the page: the screen and timers run on, and
  a disk in the drive or a Force Interrupt releases it. Changing the CPU's registers while it is held (a program
  loaded and started, a jump, the debugger) drops the held instruction, as does writing over its code: the CPU
  goes on from the new state when HALT is released. A held instruction runs again with exactly the bytes it had
  read (a 6309 TFM whose source overlaps its destination copied its own new bytes), however long it is. The debugger counts no instruction while the CPU is halted: Step waits a frame and reports
  "Halted", Over/Out/Run-to wait two seconds, and Run keeps the frames going without stopping.
- **Ask Claude's restore points:** a restore that can't happen (the ROMs changed since the point was taken: Forget
  ROMs, Run without ROMs) no longer throws the points away and stops Claude first: it says why, changes nothing and
  keeps every point. After a restore, a disk still in the same drive since the point (the same mount, not ejected
  or changed in the Library) goes on saving its writes to the Library (before, later writes were silently not
  saved), and if the machine wrote to it since the point its stored image is first put back to the image the drive
  holds, so the undone turn's writes are not left mixed in; a disk not written since is not rewritten. Any other
  disk (ejected, replaced, mounted again or moved since the point, write-protected, or a file that can't be written)
  is not rolled back: the Library's file is left alone and the restore says the restored disk isn't saved. In the
  full-screen chat the Library now also refuses to replace, rename or delete a disk in the BASIC session's drives, and
  the BASIC session's drives are saved when the page is hidden. A disk mounted again in the drive it is in is read
  only once no write to the Library is in flight (a restore's put-back, an import, another drive's write), so a
  drive and its file no longer end up as two versions, and two mounts of one image at once can't both go in.
  Moving the library waits for the disks' last writes, and while it moves no disk goes in and the Library
  changes nothing (an import, rename or delete then would have been lost from the moved library).
  Every acting tool, `load_basic` included, takes the turn's restore point through
  one shared path, so a new tool can't miss it. The restore control now says that points live in memory only (a
  reload, ending the chat or switching machine loses them) and that other saved files are not rolled back.
- **The HD6309 now runs the 6809 programs.** Choosing the 6309 (Machine tab, or `?machine=dragon64&cpu=6309`)
  opened on "Welcome: examples/undefined: HTTP 404": the Session's welcome-menu, LIZA, colour-demo and Claude-chat
  lookups were keyed by the literal CPU and had no 6309 entry, so the page fetched a missing file, the screen kept
  the bare stub, the Media tab lost the colour demo, and the choice stuck for later visits. The lookups now go by
  CPU family (`js/cpu/cpus.js`), and the 6309 — which runs every 6809 instruction in emulation mode — gets the 6809
  welcome build, LIZA and demo, and the 6809 chat firmware. The stored 6309 choice is unchanged.
- Opening the full-screen chat from a view no longer forgets that the Ask panel reopens when the view closes if the
  chat fails to open (for example, its firmware does not load).
- The browser's Back from a view leaves the focus on the screen, as "← Emulator" and Esc do (it landed on the page or on
  the opener's button), also when the Ask panel reopens over the conversation.
- After a reload while a view was open over the chat, Back no longer leaves `?app=claude` in the emulator's address: a
  page loaded on `?app=claude` now keeps the emulator's own entry, without the parameter, under the chat.
- "What is this code doing?" asked from the full screen chat (Ctrl+K) disassembled the chat firmware and its
  registers; it now reads the BASIC session, as the read tools do (`Session.codeAt`).

#### Changed

- **Claude's acting tools follow the read tools' contract.** `poke`, `type_text`, `load_basic`, `press_break`,
  `assemble_and_load` and `run` are entries of one table in `js/claude/chat.js`, and `ChatSession.runTool` runs each
  the same way: the consent gate (`ChatSession.gate`, which the Session now sets instead of wrapping the backend),
  the tool's read-only checks, a Stop check, then the change inside the turn's restore point
  (`ChatSession.withRestorePoint`); the offered schemas and the gated names both come from that table. Anything
  uncoded inside a tool is the new code `tool-failed`, never a raw exception (`asToolError`, applied in `runTool` and
  in the backend). Stop while the consent card is up is `stopped` (it was `consent-declined`). Every schema states
  its ranges and defaults from the constants the code applies (`POKE_MIN`, `BYTE_MIN`/`BYTE_MAX`,
  `ASSEMBLE_DEFAULT_ORG`, `RUN_DEFAULT_TARGET` are new) and every description names the codes the tool returns and
  its whole result. The brief states the contract (`TOOL_CONTRACT`), and `docs/claude.md` lists every code with its
  remedy. New `tests/claude-acting-contract.test.js`: every acting tool against every outcome through the backend
  with a mocked API, the schemas against the constants, and the gate and restore point for every tool. Just before
  the change a synchronous re-check (`ChatSession.recheck`, set by the Session) catches what happened while a card
  waited or a check ran (an INCLUDE read): Claude paused waits for Resume (Stop or Esc: `stopped`), and a call that
  relied on the "Let Claude use the emulator" switch is `no-consent` once it is off; nothing lands while paused. A
  `ChatSession` built without a gate now refuses every acting tool (`no-consent`) instead of allowing it. `run.target`'s
  schema is `anyOf` an integer `ADDRESS_MIN`-`ADDRESS_MAX` or a string.
- **Sound plays through an AudioWorkletNode** (`js/host/audio-worklet.js`) instead of the deprecated
  ScriptProcessorNode, so the console no longer warns on every page load and sound is played on the audio thread,
  away from the page's work. The samples are unchanged (the emulation core is untouched): the output stage makes
  them on the page as before and sends each frame through the worklet's MessagePort as a transferred chunk (no
  SharedArrayBuffer, which GitHub Pages can't enable). The worklet's queue is bounded (300 ms, the oldest dropped on
  overrun) and runs dry into silence, faded over 5 ms, never repeating old samples. The latency targets are
  unchanged (10 to 80 ms queued, frames dropped past 150 ms); measured from a frame's samples being made to their
  being rendered (Chromium, headless, five runs each) the median latency went from 80 to 144 ms to 33 to 67 ms.
  Where AudioWorklet is missing (an old browser, plain `http://` other than `localhost`), its module can't load (or
  hasn't loaded within 3 s) or its processor fails, a ScriptProcessorNode plays the same queue, so sound keeps working; with AudioWorklet working none is created.
  The worklet is in the service worker's list, so offline sound works too.
- **Test gates (tooling): a green run means what it says.** `node tools/browser-check.js`: an unknown or empty
  `--only` group list is an error (exit 2) listing the valid groups, where it used to run nothing and pass; each group
  runs on its own, so one that throws is that group's FAIL with its stack and the rest still run; every wait's
  timeout is a FAIL where it was called unless the wait is marked optional with its reason, and a page that crashed,
  closed or navigated away is a FAIL in every wait, optional or not (a negative check passes only on a live page); fixed sleeps are replaced
  by condition waits wherever a condition exists (the windows that remain are listed in `docs/development.md`); the
  NitrOS-9 release-image checks are a counted `SKIP` when the images are not cached (never fetched in CI); and the
  run ends with groups run / passed / failed and the ok / FAIL / SKIP counts (`tools/browser-check-lib.js`,
  `tests/browser-check-lib.test.js`). `node tests/all.js` prints `regress 146/146 included` and fails if its regression
  shards did not cover every case (`node tests/regress.test.js --count`).
- CI runs the gates on every push to `main`, `claude/**` and `ds/**`: `node tests/all.js` and the browser check in
  4 parallel shards, then a `gates` job that fails unless all passed and reports the commit, its tree hash, the run attempt (flagging a re-run) and the
  counts. A check fails the run if any browser-check group (as `node tools/browser-check.js --list-groups` prints its
  `GROUPS` table) is in no shard, in two, or a shard names a group that isn't one. A newer push to a branch
  cancels the older run there; runs on `main` are never cancelled.
- CI installs Playwright more robustly: the chromium download is cached on the Playwright version and runner image, and the OS packages install with up to 3 tries with `apt-get update` between (a flaky apt mirror no longer fails a browser-check shard before any test runs).
- AGENTS.md: a green CI run on the exact commit is the definition of done; `regress.test.js` needn't run separately
  where `all.js` ran; nothing else runs beside the browser check; a review section (verify the run's SHA and tree,
  replay mutations, re-run gates only for non-additive changes to tests, tools or CI); the report gives the CI run.
- **Snapshots are format version 2:** a CoCo 3 instruction held by the disk controller's HALT is saved with the
  machine. Version 1 files still open; a page from before this change refuses version 2 files as newer.
- **Esc in the full-screen chat escalates.** On the chat screen Esc is BREAK while a reply streams (it stops the reply)
  or while a line is typed (the firmware drops it); on an empty, idle prompt it leaves the chat, exactly as
  "← Emulator" does. The focus pill there reads "Esc stops a reply, clears the line, then leaves the chat".
- **The hints under the screen are one line of fixed height**, one note at a time: "No ROMs needed · click anywhere
  for sound" until sound starts, then the key hint until it is done, then an empty line that keeps its height. The
  monitor leaves a little more room (100vh − 260px), so on a first visit the Reset row is inside a 1280 × 720 window
  and nothing under the screen moves. The key hint now reads "Esc = BREAK · Home = CLEAR · Backspace = ←" (it no longer
  says "keys type what they say", which is wrong in positional mode) and always fits: one line when the column is at least
  360 px wide, otherwise a fixed two-line box.
- **Link errors say what to do:** `app=bogus isn't something CLOADM has (try app=claude)` (likewise `start=`), the
  unknown-`machine=` error lists the machine picker's names rather than ids, and a `load=`, `tape=` or `cart=` the
  other site won't let CLOADM fetch says "Couldn't download it: the site may not allow other sites to load its files."
  instead of "Failed to fetch".
- In the BASIC-session view (Ctrl+B from the chat) the corner label reads "The chat · live", so it is no longer a
  second "Back to the chat" beside the button.
- **Ask Claude says what it reads, and that it is only the emulator.** The panel's header is "Claude can read
  (emulator only):" with the chips "Screen text" and "Memory"; the placeholder and the phone peek say "Ask about this
  machine"; the empty state says "Claude reads only this emulated <model> (its screen text and memory), never your
  computer" and follows a machine switch, on phones too; a new footer line says "Your messages and what Claude
  reads go to Anthropic with your key." The full screen card names the BASIC session's model. The switch is "Let
  Claude use the emulator" everywhere (page, docs, README).
- The test gate (`tests/all.js`) fails a suite that exits 0 without printing its summary, so a suite that stops
  part-way on a promise that never settles can no longer count as a pass (found by this: `tests/allsignal.test.js`
  had been exiting silently), and `tests/machine.test.js` now ends with the summary line every suite prints.

### 0.1.1-pre

#### Added

- **`load_basic`**, a new acting tool for Claude: a BASIC program is tokenized for the machine's BASIC (Dragon,
  CoCo Color/Extended/Disk/Super Extended, MC-10) and put straight into program memory, as a load from tape or disk
  would, with coded errors. Claude types programs of 3 lines or fewer and offers `load_basic` for longer ones,
  and checks the result (LIST and the screen) before saying it worked. Loading asks on every call with its own card
  ("Don't ask again this session" stops it for the visit). The same load is `Session.loadBasic(program)` and the
  embed API's `loadBasic`, for automation, with no card.
  "Don't ask again this session" is offered only while "Let Claude use the emulator" is on: with the switch off
  every load asks, and Stop while the card is up ends the call as `stopped` rather than `load-declined`.

- **Booting NitrOS-9 from the page:** on the CoCo 3 (6809 or HD6309), NitrOS-9 Level 2 boots from the user's own
  DriveWire image (the release's `_becker.dsk`) with no ROM: CLOADM's own loader (`js/machines/nitros9.js`) takes
  the internal ROM's place and boots drive 0 over the Becker port. The NitrOS-9 slot under the screen, a dropped
  image's offer, `?nitros9=` links (never carrying the image), and clear refusals for images that can't boot
  this way (`js/media/os9.js`). The loader moved from `tools/nitros9/bootdw3.asm` to the page.

#### Fixed

- "← Emulator" (and Esc, and the browser's Back) now always return to the emulator. Opened from
  `/play/?app=claude`, the Debugger, Library and Share went back to the full-screen chat instead, and after a reload
  on a view, Back and the chat's "← Emulator" could land on the Debugger again. The views and the full-screen chat
  now share one history model (`page.openStep` / `page.toEmulator` in js/ui/page.js): at most one is above the
  emulator, in one history entry marked with the page load that added it, and the views follow `popstate` as well
  as `hashchange`. A view opened from the full-screen chat moves the conversation to the side panel, and coming back to the
  emulator (by "← Emulator", Esc or Back) reopens the Ask panel on that conversation, so a waiting question or a reply
  in progress is not left unseen.

- **Claude's `type_text` dropped keys** while BASIC was busy (storing a line, scrolling) and still reported
  success. Typing is now paced by what the machine consumes: each key is held until the CPU has read its keyboard
  column, released until it has seen the key go, and after Enter nothing more is pressed until the machine reads
  the keyboard again. The result says what the machine took (`requested`, `consumed`, `lines_requested`,
  `lines_delivered`); a machine that stops reading the keyboard ends the call with `not-consumed` and how far it
  got, and a character the keyboard has no key for is `not-typable`.

#### Changed

- AGENTS.md: an item's scope comes from its brief or issue.

### 0.1.0 (first public release, not tagged yet)

Everything on `main` so far. Hardware behaviour is checked against MAME 0.264 in instruction lockstep (and pixel
by pixel for video) with firmware written for this project; docs/verification.md lists each
comparison and every known difference. No ROMs are included: users supply their own.

#### Added

- **Machines:** Dragon 32, Dragon 64, Dragon 200-E (its character generator, rewired VDG and Spanish keyboard),
  Dragon Professional (Alpha: boot ROM bank, AY-3-8912, built-in WD2797 with two drives, modem registers),
  Tandy Color Computer 1/2 (4K, 16K, 32K or 64K RAM), Color Computer 3 with the GIME (NTSC verified; PAL as our
  own 312-line model), MC-10 (4K/20K), Matra Alice and Prológica CP-400. A built-in stub firmware runs programs
  without any ROMs; the MC6845 CRTC chip is in place for later models.
- **Video:** scanline-accurate VDG, T1 and GIME drawing, including mid-frame mode and palette changes; composite
  NTSC/PAL artifact colours with a phase switch (CoCo 3 compatibility modes included); CRT shader, scaling,
  integer scaling and aspect options.
- **CPU timing:** the SAM CPU rates (the "speed POKEs") timed per bus cycle from the MC6883 data sheet, with the
  Machine and POKEs tabs.
- **Storage:** a media layer on browser-private storage (OPFS) and local files (File System Access API), with an
  import/download fallback; ROMs, recent programs, disks and snapshots live on it. The Library page with shelves,
  filters, the type-in card and the magazine rack.
- **Floppy disks:** WD2797, WD2791 and WD1773; DragonDOS, Premier/Delta and RS-DOS controller cartridges; VDK, DSK,
  JVC and DMK images, read and write, up to four drives, write-protect and download; the drives card under the
  screen. Disk images written by MAME and by CLOADM from the same firmware are byte-identical.
- **Cartridges (CoCo 1/2):** bank-switched ROM cartridges, Games Master Cartridge (SN76489), Orchestra-90 and the
  Multi-Pak, with sound compared against MAME's recorded audio; the cartridge port menu.
- **Cassette:** CSAVE/CSAVEM capture to downloadable `.CAS`, WAV loading (noise, drift, inverted phase and DC
  offset tolerated) and WAV export, on the Dragons, CoCo 1/2/3, MC-10 and Alice; the tape screen.
- **Printer, serial and DriveWire:** printer output with download; the Dragon 64's 6551 ACIA and the bit-banger
  serial port to an in-page terminal, a loopback plug or Web Serial; an in-browser DriveWire 4 server on the
  Becker port with WebSocket channels, and serving a real CoCo over Web Serial (tested with a mocked port only).
- **Snapshots:** `.cloadm` files (versioned gzip JSON) for every model, capture and share, opening by drag and
  drop, and three quick-save slots.
- **Debugger core:** 6809/6803 disassembler; breakpoints, watchpoints, single step, step over, run to return or
  address, instruction trace and memory and register access through the Session.
- **Input:** translated and positional keyboard modes for every family, keyboard joystick, gamepads, the CoCo
  Max Hi-Res module and the CoCo 3 mouse.
- **Programs that need no ROMs:** the welcome program, the colour demo, and LIZA (after ELIZA), for the 6809 and,
  on the MC-10 and Alice, the 6803.
- **Claude chat terminal (core):** the Messages API backend with streaming and tools, the chat firmware with its
  own 42×24 upper and lower case font, a host-side key store that keeps the API key out of the machine, and the
  DriveWire chat channel. The page that exposes it is not there yet.
- **Site:** the landing page at `/`, the emulator at `/play`, the `/roms` page, Help and Credits, with a light
  variant for reading pages and a phone layout.
- **Development:** the MAME lockstep, video, raster, byte and audio comparison tools in `tools/mame-diff/`, the
  regression hash gate, the headless browser check, and a CI workflow running both on every push.
