# Clean-room BASIC: address-compatible entry points (design and estimate)

[CLOADM](../README.md) › [Clean-room BASIC](clean-room-basic.md) › Fixed entry points

Programs that call into the ROM at fixed addresses, or patch live code in low RAM, rather than through the published
call table: what they need, what ours has there, what it would cost to match, and in what order. Section 10, item 16
of [clean-room-basic.md](clean-room-basic.md) tracks it.

## 1. The character fetch in low RAM: what to match, and the evidence for each

| Address | What | Evidence |
|---|---|---|
| $009F | the "next character" entry: advance the text pointer, then fall into the current-character entry | [BB D64 ROMs, PCs and frames]: the interpreter's PCs execute $9F and $A1 |
| $00A5 | the "current character" entry: load the character at the text pointer | [BB]: PCs execute $A5 |
| $00A6-$00A7 | the text pointer, as the operand of the load at $A5 | [BB]: the pointer sits inside the routine at $A6. Ours already keeps TXTPTR at $00A6 (d64basic.asm) |
| $00A8-$00AA | a 3-byte instruction executed after the load, on both entries | [BB]: PCs execute $A8; the span ends at $AA |
| $009D-$009E | EXEC's address | already matched [BB bb8 cas-cloadm2] |
| $01DA | the cassette buffer (Dunjunz's 142-byte namefile lands there) | already matched |

What the evidence implies: instruction boundaries at $9F, $A1, ($A3), $A5 and $A8, a load whose operand is the pointer,
and one instruction at $A8 that both entries run and that a program may overwrite (Dunjunz loads a file at $00A6:
the pointer and the instruction at $A8, which then sends the next fetch to its code in the buffer).

Nothing else in $00-$FF is named by the evidence for this; no [UM] or [MBF] description is used for byte layout.

## 2. Our routine

- $9F-$A4: advance the 16-bit pointer at $A6 without touching any register but the condition codes (CHRGET's callers
  keep X, Y, U, B): `INC <$A7 / BNE $A5 / INC <$A6`. With the entries fixed at $9F and $A5, a pointer at $A6 and no
  register to spare, this is the only 6-byte sequence that does it: the bytes are dictated by the interface, as an
  interrupt vector's are. It is written from that requirement, not copied. Ruled interface data (2026-11-29;
  clean-room-basic.md section 1, "Instructions a fixed address forces"): this increment and the load below; everything
  else here is our own code, and the clean-room check runs on the result before it ships.
- $A5: `LDA >$xxxx`, the operand being the pointer itself (dictated: a load at $A5 whose operand is at $A6).
- $A8: `JMP CGREST`, our own ROM routine: skip a space (back to $9F) and set the flags as CGFLAG does now
  (ELSE and ':' end a statement, C for a digit). Its address is ours, so the 12 bytes differ from the original's in
  the JMP's operand at least.
- The cold start copies a 12-byte template to $9F (the pointer bytes overwritten at once by NEWPRG). ZCHRGET and
  ZCHRGOT become EQUs for $9F and $A5: `JSR <ZCHRGET` is unchanged at every call site, and their two trampolines go.

Behaviour change: CHRGOT then skips spaces too (both entries share the JMP), as the original's PC trace implies.
The full replay has to confirm no record moves.

## 3. Cost (estimated; to be measured on a prototype)

- RAM: ten direct-page bytes leave $9F-$AA (INPPTR, CBTYP, CBLEN, CBCNT, CSUM, CBYTE; CCNT, CLEAD, CLDBAS).
  The two trampolines free six ($C7-$CC); four move to extended RAM (cheapest: INPPTR, LSTCNT, CBCNT).
- ROM: +12 template, about +10 copy, -14 fetch front, -4 ZINIT entries, about +10 for the extended accesses:
  about +14 bytes net (40 free now).
- Cycles: CHRGET about 7 fewer per fetch, CHRGOT about 1 more. Every statement fetches characters, so every timing
  loop moves: the cost-model pads (IFDLY, ADDDLY, MULDLY, NXDLY, the FOUT wait) were fitted to today's fetch, and
  several loops sit on a bound (LEN(STR$(I)) at the original's own count, ram-pointers2's STR$ at its ceiling,
  cas-cloadm2's loop B at 2416 of 2419). A pad in CGREST cannot restore both entries (one shared tail):
  3 cycles leaves CHRGET 4 faster and CHRGOT 4 slower.
- Span B: at risk in both directions; measured on the prototype.
- The 173 replay verdicts: the transcript ones should hold; the timed ones need the pads refitted.

## 4. Risk and test plan

- Dunjunz (redistribution encouraged by its author, with its documentation) as a committed end-to-end fixture with its
  docs: CLOADM it, and its autostart through $A8 must run.
- A ROM-free unit test: a machine with our ROM, a program that POKEs a JMP into $A8 (and a pointer into $A6) the way
  Dunjunz's file does, then a statement: control must reach the POKEd address.
- Lockstep is not available for the clean-room ROM; the oracle is the black-box records plus the fixture.

## 5. Measured on a prototype (5acffa0a + the change, not committed)

- Works: a program, a CLOADM and a statement run; a JMP POKEd into $A8 and a pointer into $A6, as Dunjunz's file does,
  sends the next fetch to the POKEd address (on 5acffa0a the same POKEs do nothing: the line after them runs).
- ROM: 16,335 used, +17 (18 free left of 40), before the $A000 layout work (the change moves the code below the table).
  The four variables moved to extended RAM cost more than estimated: each access gains a byte.
- Timing, with a 3-cycle pad in CGREST (unpadded: 7 loops faster than the original; 7 cycles: 4 loops past 8%):
  no loop faster than the original; 61 of 95 loops move, by a field or two (80 fields slower in all); RND(.5) goes
  to 235 against 217 (8.3%, the bound 8%), one cycle of RND's own wait to give back.
- cas-cloadm2: A 1895 and 1881 (1887, 1874), B 2419: exactly its ceiling (2416 now).
- Replay: 134 of 173 identical against 135: bb10 scr-prompt-idle's blink phase and bb2 snd-sound's t200 opening
  move (both phase-sensitive, as the FOUT retune found), bb2 snd-play-length becomes identical.
- The harness refuses a case whose CPU runs code written during it (the clean-room guard), so Dunjunz's own load,
  which autostarts through $A8, needs its fixture run outside the bb harness (an end-to-end test of its own).

## 7. Recommendation

Go, in this order, each a branch of its own with the full replay, span B and the timing suites:

1. $8000 = $7E $BB and $BBE5 = JMP KEYIN, with the pinning test: about 6 bytes, no timing change (no code that
   runs today moves its cycles), the widest benefit (every CROSS-LIB title, Dig-It, Blitz).
2. $BA77/$BA79 (CMOC cls, DragonTet): 7 bytes.
3. The low-RAM fetch (Dunjunz): about 17 bytes plus the $A000 layout, then a retune pass: RND's wait, the
   scr-prompt-idle blink phase and snd-sound's t200 (as for FOUT), with span B held at or under 2419. The largest
   risk of the three: it changes every statement's timing. A size pass first would give it room.
4. The rest of the CMOC list after another size pass ($B3B4, $A0EA, $B5C6, then $BAA0 and $BD52).

The bytes do not all fit at once (about 17 + 40 against 40 free), so 1 and 2 first, and 3 with or after a size pass.

## 6. Fixed ROM entry points other programs call [third-party interface]

Source: the CMOC C compiler's Dragon library (e.g. src/stdlib/cls.c:66,
https://github.com/stahta01/cmoc/blob/03f04a78f6426e84e2af72e26c8841adf18c4a8e/src/stdlib/cls.c#L66) and CROSS-LIB's
Dragon detection: interface facts from their source code, never from a ROM. Behaviour is defined by those
sources' stated semantics, checked by black-box tests on the original.

| Address | Caller's stated semantics | Ours there now | What it takes |
|---|---|---|---|
| $8000-$8001 | CROSS-LIB: reads $7E $BB to recognise a Dragon (else scans a CoCo keyboard) | $8E $81 (PRTOFF's `LDX #CHROUT`; $8000-$8005 unpublished [DOC]) | a `JMP $BBxx` at $8000 to a harmless routine of ours in $BB00-$BBFF; PRTOFF moves. About 3 bytes, no pin beyond $8000 itself |
| $BBE5 | the keyboard poll, used interchangeably with $8006 (POLCAT): Dig-It's published source StoneRaiderII.asm (`KEY2 JSR $BBE5`, three call sites) and the 1983 Blitz type-in's source | inside PLAY (play.inc: PYT's `BSR` starts at $BBE4); on ca1e0a0 it happened to be an RTS (returned at once), so no build has been right | `JMP KEYIN` (our $8006 target): 3 bytes. Pinned |
| $BA77 | CMOC cls(>8): CLS with no argument | inside SOUND (sound.inc) | 2 bytes before $BA79: a 2-byte `LDB #` (the default) falling into $BA79. Pinned |
| $BA79 | CMOC cls(0..8): clear the text screen with B (cls.c:66); on the original, 512 writes of B to $0400-$05FF and the cursor ($88/$89) at $0400 [BB] | inside SOUND | `TFR B,A` and `JMP CLSC` (ours fills with D and homes the cursor): 5 bytes, $BA77's `LDB #$60` falling into it. Pinned |
| $BAA0 | CMOC sound(): tone at $008C, duration in B, as SOUND | inside SOUND | `JMP` to an adapter reading $008C (ours: PWSGN, a math temporary, free to read at a call) into SOUND's tone. Pinned |
| $BD52 | CMOC readJoystickPositions(): fills POTVAL at $015A | mid-instruction (printer.inc) | `JMP` to our JOYSTK scan, with JOYV moved to $015A (FPT4, a temporary, moves). Pinned |
| $B5C6 | CMOC readline(): a line with a cursor into LINBUF+1 | FMOV (fp.inc) | `JMP LINEIN`; ours fills $02DD, which is the original's LINBUF+1 ($02DC+1) already. Pinned |
| $A0EA | CMOC waitkey(TRUE): blinks the cursor while waiting | mid-instruction (line.inc) | `JMP` to our key wait with the blink. Pinned |
| $B3B4 | CMOC coldStart() (after CLR $71) | mid-instruction (cassette.inc) | `JMP` to our cold start. Pinned |

RAM the library relies on: $0088 (cursor), $006F, $0112 (TIMER), $0149 (case flag) and $02DC/LINBUF already match
ours; $008C is readable; $015A needs JOYV moved there.

Cost. Eight entries: $BBE5 3, $BA77+$BA79 7, five more 3-byte stubs 15: about 25 bytes; adapters for cls(B), sound and the joystick
copy: about 10-15; $8000: about 3. About 40 bytes in all, all of today's 40 free, before the layout: each pinned
address is a constraint like the $A000 table's, and seven of them across $A0EA-$BD52 need the code reflowed between
them (moves of self-contained blocks, as the $A000 rule's fixes were found; $BFxx padding where no exact fit exists).
Span B: layout alone has moved it by a field before; it is at 2416 of 2419. Float set ($8B1C-$9956): out.

Recommendation, in order: (1) $8000 = $7E $BB, about 3 bytes, no other pin: every CROSS-LIB title then scans the
Dragon keyboard; (2) $BBE5, 3 bytes (the most-called interior address: a keyboard loop that today never returns);
(3) $BA77/$BA79, 7 bytes (DragonTet; CMOC's cls() is in most of its programs); (4) $B3B4, $A0EA and $B5C6, plain
stubs; (5) $BAA0 and $BD52, which need adapters and a RAM move. Steps 2-4 want another size pass first. Each
step: black-box tests of the entry on the original (its effect, not its bytes), the CMOC program that uses it as an
end-to-end case where it can be committed, and the full replay with span B.

A pinning test (tests/basic-fixed-entries.test.js), in the same commit as the first stub: for each pinned address,
the build's listing has the stub's first instruction there (so a layout change that moves it fails the gate, the
failure the $BBE5 drift shows), and its behaviour through machine code in RAM (EXEC, in our own tests only): JSR
$BBE5 with a key held returns its code in A and 0 with none; JSR $BA79 with B fills $0400-$05FF with B and leaves
$88/$89 at $0400; JSR $BA77 does CLS; $8000-$8001 read $7E $BB. Each with a mutant (the stub one byte off, the fill
byte from A).
