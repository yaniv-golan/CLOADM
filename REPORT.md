# Dragon 64 BASIC black-box cases

**100 new cases ran on CLOADM’s clean-room Dragon 64 BASIC.** The runner recorded 99 ordinary completions and one declared timeout during a cassette-name search. It captured 33 screenshots and 33 sound-measure windows. The original-ROM comparison remains with the maintainer.

| Area | Cases | Principal observations |
| --- | ---: | --- |
| PLAY | 11 | Note periods, duration, relative settings and X expansion |
| PRINT USING | 16 | Exact screen fields, signs, cursor position and errors |
| Graphics | 29 | All ten PMODE and colour-set combinations, drawing, fills, GET/PUT and page operations |
| Errors and recovery | 33 | 25 distinct error codes, numbered errors, STOP, CONT and four timed BREAK contexts |
| Strings | 11 | Heap pressure, live values, MID$ assignment, INSTR and allocation limits |

## Where CLOADM differs from the printed manual

| Case | Manual | CLOADM observation |
| --- | --- | --- |
| `play-octave-operators` and `play-tempo-halves` | Pages 113 and 115 describe doubling and halving a parameter using > and < after its letter. | O>, O<, T> and T< each returned `?FC ERROR` with operands in range. Absolute controls played. O+ and O− changed the pitch successfully. |
| `play-invalid-domain` | Page 110 excludes B# and C− from PLAY’s accepted notes. | Each spelling produced a pitched tone and returned to OK. The O6 and L0 controls produced `?FC ERROR`. |
| `err-cn-no-program` | Page 46 says that END requires a fresh RUN. Appendix C on p. 143 associates continuing after the end with CN. | After `100 END`, CONT executed line 110 and printed `AFTER END`. The empty-program control produced `?CN ERROR`. |
| `err-cont-stop-state` | Page 46 renders the STOP message as `BREAK AT N`. | The machine printed `BREAK IN 300`. The saved subroutine and variable state resumed as described. |

These are discrepancies with the specified edition. Which wording or behaviour the original implements remains an independent question.

## Other observations for the private comparison

- **MID$ assignment.** Even the in-range assignment in `str-mid-first-last` returned `?SN ERROR`. All four MID$ assignment cases retain this result. The shipped manual describes MID$ as a function on p. 70. It gives no assignment syntax there.
- **Formatted output.** An ampersand field printed literally and then gave `?FC`. A final semicolon suppressed the line break but also dropped a closing literal bracket. The following X appeared as `[ 7X`, while the control printed `[ 7]` and moved Y to the next line. Pages 21 and 129 explain cursor placement and literal text independently. They leave this combination open.
- **BREAK.** INPUT stopped with the pre-existing value intact. The key sent during PLAY allowed the four-note phrase to finish. During PAINT, the picture went from 256 filled pixels to 49,152 and the completion message printed. The blank-tape search still showed its search indicator after the declared BREAK wait.
- **Graphics controls.** The sealed and leaky boxes produced PPOINT triples of `2 1 1` and `2 2 1` for the seed, the space between boxes and the exterior. Each of the six PUT runs produced the expected result at all 256 destination pixels, including the copy without G. The =numeric-variable forms of DRAW produced motifs identical to the literal controls. The X= and bare = string forms produced different errors.

## Coverage limits

- **VARPTR.** The stock black-box lint rejected a minimal `PRINT VARPTR(A$)` before execution. The string-pressure probes retain scalar and array references across repeated allocations and check their contents afterward. They cannot establish what happens to a saved machine address. No case bypasses the guard.
- **?NE.** Appendix C, pp. 143–144, gives no NE entry or tape-only trigger. All 25 other requested codes appeared on CLOADM, including ST, FD, IE, DS and DN. The missing-name tape search produced the bounded wait described above. NE applicability remains open.
- **Undocumented details.** Exact rasterisation, sound timing, BREAK polling and edge conditions marked † in the inventory carry the qualification *“manual silent; the original will tell us.”* The local observations are supplied for triage.
- **Ground truth.** Expected language behaviour comes from Richard Wadman’s *An Introduction to BASIC Programming Using the Dragon Micro Computer* (Dragon Data Ltd), using the printed page numbers. Programs and drawing motifs in these patches are original. All execution used CLOADM’s own firmware. [Dragon Data BASIC manual](https://www.dragondata.co.uk/Publications/BASIC-MAN/DRAGON_32_BASIC_MANUAL_rel-v2.pdf) · [Second copy of the same manual](https://colorcomputerarchive.com/repo/Documents/Books/Dragon/An%20Introduction%20to%20BASIC%20programming%20using%20the%20Dragon%20micro%20computer%20%28Dragon%20Data%20Ltd%29.pdf)

## Case inventory

All names below are file stems in `tests/basic/cases/`. Each uses the runner’s `.bas` extension and starts with `# bb-only`. In the formatted-output rows, brackets belong to the test format and expose spaces. A centred dot separates successive screen lines.

### PLAY

| Case | What it exercises | UM pages | CLOADM observed |
| --- | --- | --- | --- |
| `play-letter-number-pairs` | Compare a seven-note phrase with its numeric spelling. | 110, 113 | Seven periods matched pairwise. |
| `play-enharmonic-pairs` | Compare the same pitches written with sharps, plus signs and flats. | 110, 113 | All three spellings yielded periods of 3,223, 2,423 and 1,923 CPU cycles. |
| `play-octave-operators` | Compare absolute octaves, O suffixes and unqualified arrows on the same note. | 110, 113–115 † | O+ and O− played. O>, O< and both bare arrows returned `?FC`. |
| `play-dotted-default` | Compare plain, single-dotted and double-dotted L settings. | 112–113 | First tone lasted 273,081 / 421,535 / 485,934 cycles for zero / one / two dots. |
| `play-note-suffixes` | Distinguish a dot and a digit after a note from an explicit L change. | 110, 112–113 † | `D.A` stopped with `?FC` after D. `D8A` made three tones. Explicit lengths made two. |
| `play-tempo-halves` | Compare explicit tempo changes and their relative counterparts. | 112–115 | Explicit T4/T8/T4 played. T> and T< each returned `?FC` in a separate window. |
| `play-soft-loud-soft` | Return to a quiet note after a loud one and include volume zero between audible notes. | 113–114 | Four measured segments. The final quiet tone had DAC range 26–36. The loud tone spanned 3–59. |
| `play-rest-between-tones` | Measure the gaps made by two different pause lengths between the same pitches. | 113–114 | Each window recorded two pitched segments. The total span grew from no rest to P16 to P4. |
| `play-nested-substrings` | Compare nested X calls with the fully expanded phrase and its final note. | 113–114 | The literal phrase and the nested calls produced the same five median periods. |
| `play-invalid-domain` | Try illegal notes, octave and length separately, then play a valid note. | 110, 112–113, 143 | B# and C− each sounded. O6 and L0 returned `?FC`. The recovery F sounded. |
| `play-substring-terminator` | Compare a terminated X call with one lacking its required semicolon. | 113–114 † | Three tones with the terminator. `?FC` without it. |

### PRINT USING

| Case | What it exercises | UM pages | CLOADM observed |
| --- | --- | --- | --- |
| `using-decimal-carry` | Round below, at and above an exactly representable half, including a carry into the integer field. | 127–128, 131 † | `[ 1.2][ 1.3][ 1.3]` · `[ 9.9][10.0][-1.3]` |
| `using-thousands-boundary` | Cross the thousands boundary in both directions with and without a sign. | 127–128, 131 | `[   999][ 1,000][-1,000]` · `[ 1,000.00][ 1,000.25]` |
| `using-fixed-floating-dollar` | Compare fixed and floating dollar signs on positive and negative amounts. | 129, 131 | `[$  3.50][$ -3.50]` · `[   $3.50][  -$3.50]` |
| `using-asterisk-currency` | Check asterisk padding alone and in combination with a floating currency sign. | 128–129, 131 | `[****0.00][***23.50]` · `[***$23.50][**-$23.50]` |
| `using-sign-locations` | Force a sign at each end, then check a trailing minus on positive and negative values. | 128, 131 | `[  +7][  -7]` · `[  7+][  7-]` · `[  7 ][  7-]` |
| `using-exponent-scales` | Exercise four-caret notation on a fraction, a large negative power and zero. | 128, 131 | `[ 3.13E-02][-1.25E+12]` · `[ 0.00E+00][ 6.25E-04]` |
| `using-overflow-prefix` | Check integer alignment, then overflow by a digit, a negative sign and a rounding carry. | 127–128 | `[  0][  7][ -7]` · `[99][%100][-9][%-10]` · `[99.9][%100.0]` |
| `using-signed-zero` | Compare literal zero, unary negative zero and signed values that round to zero. | 127–128 † | `[ +0.0][ +0.0]` · `[ 0.0-][ 0.0 ]` |
| `using-one-character-field` | Print empty, one-letter and longer items with a first-character field. | 128–129, 131 † | `[K][K]` · `[ ]` |
| `using-delimited-width` | Expose truncation and padding at the left and right delimiters of fixed string fields. | 129, 131 | `[K   ][LIME][PEAC]` · `[  ][AB]` |
| `using-ampersand-field` | Probe variable-width string formatting with empty and unequal-length items. | 128–131 † | `[&]` · `?FC ERROR` · `[&]` · `?FC ERROR` |
| `using-recycle-mixed` | Restart a mixed text and numeric format and retain the literal separators. | 129–131 | `R/3:S/7:` · `T/1:` |
| `using-short-item-list` | Stop the item list before the second field and compare the full-field control. | 129–131 † | `L2M` · `L2M4R` |
| `using-semicolon-cursor` | Mark the cursor position after a terminal semicolon and after a normal formatted line. | 21, 127–131 † | `[ 7X` · `[ 7]` · `Y` |
| `using-bad-format` | Try an empty format, a literal-only format and a numeric format expression independently. | 127, 131, 143–144 † | `?FC ERROR` · `LIT` · `?FC ERROR` · `?TM ERROR` |
| `using-item-type` | Give a string to a numeric field and a number to a string field on distinct lines. | 128–131, 144 † | `?TM ERROR IN 120` · `?TM ERROR IN 340` |

### Graphics

| Case | What it exercises | UM pages | CLOADM observed |
| --- | --- | --- | --- |
| `pmode0-screen0-marks` | Draw corner pixels, a broken filled box and joined lines in PMODE 0, colour set 0. | 68, 92–99 | PPOINT returned `1 0 1`. |
| `pmode0-screen1-marks` | Draw corner pixels, a broken filled box and joined lines in PMODE 0, colour set 1. | 68, 92–99 | PPOINT returned `5 0 5`. |
| `pmode1-screen0-marks` | Draw corner pixels, a broken filled box and joined lines in PMODE 1, colour set 0. | 68, 92–99 | PPOINT returned `4 1 2`. |
| `pmode1-screen1-marks` | Draw corner pixels, a broken filled box and joined lines in PMODE 1, colour set 1. | 68, 92–99 | PPOINT returned `8 5 6`. |
| `pmode2-screen0-marks` | Draw corner pixels, a broken filled box and joined lines in PMODE 2, colour set 0. | 68, 92–99 | PPOINT returned `1 0 1`. |
| `pmode2-screen1-marks` | Draw corner pixels, a broken filled box and joined lines in PMODE 2, colour set 1. | 68, 92–99 | PPOINT returned `5 0 5`. |
| `pmode3-screen0-marks` | Draw corner pixels, a broken filled box and joined lines in PMODE 3, colour set 0. | 68, 92–99 | PPOINT returned `4 1 2`. |
| `pmode3-screen1-marks` | Draw corner pixels, a broken filled box and joined lines in PMODE 3, colour set 1. | 68, 92–99 | PPOINT returned `8 5 6`. |
| `pmode4-screen0-marks` | Draw corner pixels, a broken filled box and joined lines in PMODE 4, colour set 0. | 68, 92–99 | PPOINT returned `1 0 1`. |
| `pmode4-screen1-marks` | Draw corner pixels, a broken filled box and joined lines in PMODE 4, colour set 1. | 68, 92–99 | PPOINT returned `5 0 5`. |
| `line-clipped-continuation` | Follow a line crossing the right edge with a line from the remembered endpoint. | 96–99 † | Both lines completed and the picture was captured. |
| `circle-arcs-ratios` | Compare wide and narrow arcs, a whole outline and a wrap across the angle origin. | 101–104 † | Three ink colours visible on a green background. |
| `paint-sealed-wall` | Fill nested boxes with the inner border intact. | 100–102 | PPOINT returned `2 1 1`. |
| `paint-leak-wall` | Fill nested boxes through a gap in the inner border. | 100–102 | PPOINT returned `2 2 1`. |
| `draw-compass-moves` | Trace each cardinal and diagonal direction with unequal lengths from an absolute move. | 117–119, 124 | Completed the eight-direction trace. |
| `draw-position-flags` | Distinguish a blank move, a restored position and signed relative M. | 117–120, 124 | Drew the relative moves, including the N return and blank move. |
| `draw-state-substring` | Reuse one asymmetrical motif at four angles, two scales and three colours. | 118–119, 124 | All four calls completed. The frame retains the multicolour drawing. |
| `draw-variable-distances` | Compare literal distances with =numeric-variable; in two directional commands. | 117–119, 124 † | Both 15 × 10 crops matched pixel for pixel, including 24 marked pixels. |
| `draw-variable-move` | Supply x and y independently by =variable; in an absolute M command. | 117–120, 124 † | Both 9 × 6 crops matched pixel for pixel, including 14 marked pixels. |
| `draw-equals-substrings` | Compare X, X= and bare = on one string motif and photograph each surviving framebuffer. | 119, 124 † | XQ$; drew the motif. X=Q$; returned `?SN ERROR IN 200`. Bare =Q$; returned `?FC ERROR IN 300`. Both error frames were blank. |
| `put-pattern-pset` | Copy a detailed two-colour source over crossing destination stripes using PSET. | 120–125 | PPOINT returned `5 5 0 0`. All 256 destination pixels agreed with the action. |
| `put-pattern-preset` | Copy a detailed two-colour source over crossing destination stripes using PRESET. | 120–125 | PPOINT returned `0 0 5 5`. All 256 destination pixels agreed with the action. |
| `put-pattern-and` | Copy a detailed two-colour source over crossing destination stripes using AND. | 120–125 | PPOINT returned `0 5 0 0`. All 256 destination pixels agreed with the action. |
| `put-pattern-or` | Copy a detailed two-colour source over crossing destination stripes using OR. | 120–125 | PPOINT returned `5 5 5 0`. All 256 destination pixels agreed with the action. |
| `put-pattern-not` | Copy a detailed two-colour source over crossing destination stripes using NOT. | 120–125 | PPOINT returned `5 0 0 5`. All 256 destination pixels agreed with the action. |
| `put-pattern-no-g` | Copy the same rectangle without G or an action to an aligned destination. | 120–125 | PPOINT returned `5 5 0 0`. All 256 destination pixels agreed with the action. |
| `pcopy-independent-pages` | Copy page 1 to page 2, erase the source and display the surviving copy. | 92–95, 105–107 | The interior point read 0 on the erased source and 1 on the destination. |
| `pclear-last-page` | Reserve all eight pages, select the last page in PMODE 0 and mark its far corner. | 92–97 | The mark on page 8 read 1. |
| `pclear-outside-range` | Reserve the minimum one page, try counts 0 and 9, then run a newly entered program. | 92, 143 † | One page left MEM at 29,479. Both out-of-range counts gave `?FC`. The program printed `ALIVE`. |

### Errors and recovery

| Case | What it exercises | UM pages | CLOADM observed |
| --- | --- | --- | --- |
| `err-sn-line` | Report an incomplete expression at line 370. | 2, 144 | `?SN ERROR IN 370`. |
| `err-fc-line` | Report the square root of a negative number at line 370. | 67, 143 | `?FC ERROR IN 370`. |
| `err-ov-line` | Overflow through multiplication at line 370. | 67, 144 | `?OV ERROR IN 370`. |
| `err-om-line` | Request a numeric array too large for the available BASIC workspace. | 64–65, 143 | `?OM ERROR IN 370`. |
| `err-ul-line` | Branch to an absent line and record the referring line. | 47–48, 144 | `?UL ERROR IN 370`. |
| `err-bs-line` | Read one past a declared array and record the faulting line. | 64–65, 143 | `?BS ERROR IN 370`. |
| `err-dd-line` | Redimension an existing array at line 370. | 64–65, 143 | `?DD ERROR IN 370`. |
| `err-divzero-line` | Divide by a variable set to zero in a numbered program. | 2, 143 | `?/0 ERROR IN 370`. |
| `err-id-direct` | Execute DEF FN directly, then define and call it in a stored program. | 143 | Direct DEF FN gave `?ID` with no line number. The program printed 5. |
| `err-tm-line` | Assign text to a numeric variable at line 370. | 13, 144 | `?TM ERROR IN 370`. |
| `err-os-line` | Exhaust a small string reservation while another generated string is live. | 70, 78, 143 | `?OS ERROR IN 370`. |
| `err-ls-line` | Append one character to a 255-character string with ample heap space. | 70, 78, 143 | `?LS ERROR IN 370`. |
| `err-st-temporaries` | Retain 4, 12 and 22 temporary strings in separate right-nested concatenations. | 13, 70, 144 † | Depth 4 printed length 8. Depths 12 and 22 gave `?ST ERROR IN 200` and `IN 300`. |
| `err-cn-no-program` | Try CONT with no stored program and after an explicit END with a following line. | 44, 46, 143 | `?CN` after NEW. After END, CONT printed `AFTER END`. |
| `err-nf-line` | Reach a NEXT with no active FOR. | 53–57, 143 | `?NF ERROR IN 370`. |
| `err-rg-line` | Enter a subroutine by GOTO, then RETURN with no GOSUB. | 59–62, 144 | `?RG ERROR IN 370`. |
| `err-od-line` | Read one item beyond the program DATA. | 73–77, 143 | `?OD ERROR IN 370`. |
| `err-fd-data` | Request a number from the first alphabetic cassette data field. | 130–133, 143 † | `?FD ERROR IN 370`. |
| `err-ao-data` | Open a second cassette output while the first is open. | 130–133, 143 | `?AO ERROR IN 370`. |
| `err-dn-device` | Print to an unassigned device number from a numbered line. | 130–133, 143–144 † | `?DN ERROR IN 370`. |
| `err-io-checksum` | Load an authored ASCII tape with a deliberately bad checksum. | 35–37, 143 † | `?IO ERROR IN 370`. |
| `err-fm-data` | Read from a cassette opened for output. | 130–133, 143 | `?FM ERROR IN 370`. |
| `err-no-data` | Write to a cassette data channel before OPEN. | 130–133, 143 | `?NO ERROR IN 370`. |
| `err-ie-data` | Read one extra field after consuming every field in the tape fixture. | 130–133, 143 | Four records read. EOF returned −1, then `?IE ERROR IN 370`. |
| `err-ds-load` | Load an ASCII program with an unnumbered line, then try loading a named data file. | 35–37, 143 † | Both loads gave `?DS`. LIST after the first retained line 10. The second load preserved that transcript in the runner’s `clears` field. |
| `err-cont-stop-state` | Stop inside a subroutine and continue through the saved RETURN with variables intact. | 44, 59–62 | `BREAK IN 300`, A = 7 at the prompt, then `BACK 9`. |
| `err-cont-break-state` | Interrupt a running loop, set its exit flag at the prompt and resume to a unique marker. | 16, 44, 47 | `BREAK IN 120`, then `RESUMED` after setting the exit flag. |
| `err-cont-after-fault` | Attempt CONT after a division error and record whether the later line can run. | 44, 143 † | `?/0 ERROR IN 100`, then `?CN ERROR`. |
| `err-cont-after-edit` | Replace the next numbered line while stopped, then try CONT before a fresh RUN. | 38–44, 143 † | `BREAK IN 100`, then `?CN ERROR`. RUN 110 printed the replacement text. |
| `err-break-input` | Interrupt INPUT at its prompt, inspect the sentinel value and check subsequent input. | 16, 23, 44 † | `BREAK IN 200`. A still held 91. A fresh INPUT read 42. |
| `err-break-play` | Press BREAK during a sustained PLAY and record sound, the reported line and the following marker. | 16, 44, 112–114 † | All four notes sounded and `FINISHED` printed after the timed BREAK. |
| `err-break-paint` | Press BREAK during a full-screen PAINT, saving the visible fill before and after the key. | 16, 44, 100–102 † | The fill grew from 256 foreground pixels at the first exposure to all 49,152. The program printed `FILLED`. |
| `err-break-tape-search` | Press BREAK while CLOAD searches a blank cassette and bound the wait for OK. | 16, 35–37, 44 † | Search indicator `S` remained. The final three-second BREAK wait expired as declared. |

### Strings

| Case | What it exercises | UM pages | CLOADM observed |
| --- | --- | --- | --- |
| `str-gc-live-roots` | Keep two computed strings in scalar and array variables while short-lived allocations exceed the reserved heap. | 64–65, 70, 78 † | The 16-character A…Z string and both B…C references survived. The last temporary had length 18 and began with A. |
| `str-gc-mid-alias` | Change the middle of a shared value under allocation pressure and inspect both strings. | 64–65, 70, 78 † | `?SN ERROR IN 130`. Both saved values still consisted of twelve H characters. |
| `str-mid-first-last` | Replace at the first, last and just-past-last positions, showing the length after each write. | 70 † | Each assignment gave `?SN`. The value remained CLOVE, length 5. |
| `str-mid-replacement-width` | Compare short and long replacements, omitted length, and a zero-length replacement field. | 70 † | Each assignment gave `?SN`. The value remained 1234567. |
| `str-mid-invalid-start` | Try a zero start and a negative length, inspecting the destination after each error. | 70, 143 † | Both assignments gave `?SN`. CLAY survived both. |
| `str-instr-overlap` | Find an overlapping target from successive starting positions and just beyond the source. | 71 | Starts 1, 3, 4, 5 and 7 gave 2, 4, 4, 0 and 0. |
| `str-instr-empty-edges` | Search empty and nonempty sources for an empty target at and beyond the last character. | 71 † | Empty source and target gave 1. A nonempty target in an empty source gave 0. Empty-target starts 1 to 4 in AB gave 1, 2, 3 and 0. |
| `str-instr-start-limits` | Try start positions zero and 256, then locate the final character at position 255. | 70–71, 78, 143 † | Starts 0 and 256 gave `?FC`. The final Z was found at 255. |
| `str-repeat-char-code` | Compare numeric and quoted characters, a zero count, a multi-character argument and invalid counts. | 70, 143 † | A and code 65 agreed. Count 0 gave length 0, JET repeated J, and counts −1 and 256 gave `?FC`. |
| `str-length-255` | Build a 255-byte value, check both ends and its centre, and copy its complete contents. | 70–71, 78, 143 | Length 255, end codes 76 and 82, middle MMM. The complete copy compared equal. |
| `str-clear-heap-boundary` | Try the same 32-character allocation under three CLEAR reservations around its size. | 70, 78, 143 † | 31 bytes gave `?OS`. Both 32 and 33 bytes admitted the 32-character value. |

## Applying and reproducing

The five mail patches apply in order to the supplied snapshot of `a661f35cee9e02254b1815a6c878678f1cec81d1`. The fifth also installs this report. From that checkout, with the unpacked delivery beside it:

```sh
before=$(git rev-parse HEAD)
git am ../bb-cases-results/*.patch
cases=$(git diff --diff-filter=A --name-only "$before" HEAD -- tests/basic/cases |
  sed -e 's|.*/||' -e 's/\.bas$//' | sort | paste -sd, -)
node tools/basic-bb/run.js --rom basic/cloadm-basic-d64.rom --only "$cases" --out ours.jsonl
```

For the maintainer’s private run, use the same case list and output the original’s records to `private.jsonl`. Compare with `node tools/basic-bb/compare.js private.jsonl ours.jsonl --shots differing-shots`. Using the original as the first argument preserves the comparator’s reference ordering.

## Verification

- Node v25.2.1, machine `dragon64`, project firmware CRC-32 `B608A5C3`. Every named case went through the stock `--rom` runner with lint and the runtime guard enabled. Each case has its own result. Zero refused, stalled or unexpectedly timed out.
- The blank-tape case enables `#expect-timeout` immediately before its final `#break`. This was the only record with an `ended` field. Two cassette cases recorded a typist note while BASIC was busy. Six cases recorded top-row overwrites during screen clears. The cases all reached their declared endpoint.
- The two standard language-suite entry points also accepted all 100 new cases, with 146/146 and 54/54 checks respectively. Independent checks decoded every PNG, confirmed visible corner marks and erased points in all ten mode/palette frames, and compared all 1,536 destination pixels across the PUT cases.
- The stock JSONL records in case-name order have SHA-256 `f2bbd4f79f4505dc7119fba4961859d93fe4cb79787cdfa052b1e1e86e57b97c`. This identifies the recorded CLOADM run.
- Five controlled changes to scratch copies registered differences in the standard comparator. Changing the nested melody shifted the second measured period from 2,563 to 2,283 cycles. Replacing a filled box with an outline changed the PNG hash. The textual controls changed a trailing plus to a space, a division error to 6.5, and an INSTR result from 4 to 2.
- A second pass selected all 100 names in one invocation of the stock runner. Its complete JSONL matched the individual runs byte for byte. The project regression suite also matched all 182 stored diagnostic hashes. The full application suite and hosted CI were outside this local case run.
