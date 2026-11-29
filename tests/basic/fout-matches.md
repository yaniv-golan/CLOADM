# Formatter input and output witnesses

The committed archives supply 2524 checked observations, from 39 of the 173 recorded cases. The 798 distinct five-byte inputs include repeated call arguments and repeated recordings. An observation is one numeric field with a separately obtained input and an original printer or screen result. The table preserves the leading sign or space when comparing. A zero in a batch means this checker extracted no qualifying input/output pairs there. Full case replay and formatter-call traces provide separate coverage.

Reproduce from the repository root with `node tests/basic/fout-records.js --expressions --jsonl > fout-witnesses.jsonl`. Omit `--jsonl` for totals. Omit `--expressions` to run without an emulator. The JSONL names the batch, case, one-based physical row (printer line for printer records), source, five-byte input, expected text, and actual text. Two fields from the same wrapped output statement can share a starting row.

| Batch | Archived cases | Cases with witnesses | Observations | Exact matches |
|---|---:|---:|---:|---:|
| bb1 | 20 | 7 | 112 | 112 |
| bb2 | 51 | 8 | 125 | 125 |
| bb3 | 9 | 1 | 13 | 13 |
| bb4 | 5 | 0 | 0 | 0 |
| bb5 | 2 | 0 | 0 | 0 |
| bb6 | 4 | 2 | 4 | 4 |
| bb8 | 8 | 1 | 434 | 434 |
| bb9 | 8 | 4 | 605 | 605 |
| bb10 | 25 | 9 | 389 | 389 |
| bb11 | 4 | 1 | 3 | 3 |
| bb12 | 14 | 2 | 474 | 474 |
| bb13a | 2 | 1 | 1 | 1 |
| bb13b | 1 | 0 | 0 | 0 |
| bb13c | 4 | 1 | 83 | 83 |
| bb14 | 4 | 0 | 0 | 0 |
| bb14b | 2 | 1 | 10 | 10 |
| bb15 | 10 | 1 | 271 | 271 |
| **Total** | **173** | **39** | **2524** | **2524** |

## Input provenance

| Input source | Observations | Distinct inputs within source | Exact matches |
|---|---:|---:|---:|
| Five input bytes printed by the original program alongside the result | 1242 | 541 | 1242 |
| Five bytes set by the original BASIC probe in its exponent sweep | 120 | 120 | 120 |
| Typed decimal PRINT literals reconstructed with the FIN model | 18 | 10 | 18 |
| Arguments read from DATA source | 462 | 74 | 462 |
| Source-derived loop values | 365 | 44 | 365 |
| Values derived from the test’s keyboard INPUT | 12 | 6 | 12 |
| Numeric printer fields from typed PRINT #-2 commands | 4 | 4 | 4 |
| Magnitude from typed PRINT USING; the field overflow prefix is removed | 14 | 9 | 14 |
| Array operands reconstructed by the MBF arithmetic reference model | 44 | 25 | 44 |
| Pure typed expressions evaluated on the clean-room CPU, sampled before FOUT | 243 | 77 | 243 |

## Scaling alternatives

The variants change only the cap on leading billion-fold upward steps. All subsequent multiply-by-ten or divide-by-ten steps, half-add rounding, and rendering are shared.

| Maximum early steps | Exact matches | Misses |
|---|---:|---:|
| 0 | 2391 | 133 |
| 1 | 2524 | 0 |
| 2 | 2502 | 22 |
| 3 | 2466 | 58 |
| Repeat while below one | 2467 | 57 |

## Cases with checked fields

| Record | Observations | Exact matches |
|---|---:|---:|
| bb1 / expr-arith | 28 | 28 |
| bb1 / expr-logic | 25 | 25 |
| bb1 / flow-for | 22 | 22 |
| bb1 / fn-math | 24 | 24 |
| bb1 / io-data | 5 | 5 |
| bb1 / io-input | 6 | 6 |
| bb1 / review-fixes | 2 | 2 |
| bb2 / expr-arith | 28 | 28 |
| bb2 / expr-logic | 25 | 25 |
| bb2 / flow-for | 22 | 22 |
| bb2 / fn-math | 24 | 24 |
| bb2 / fn-sqr-bits | 13 | 13 |
| bb2 / io-data | 5 | 5 |
| bb2 / io-input | 6 | 6 |
| bb2 / review-fixes | 2 | 2 |
| bb3 / fn-sqr-bits | 13 | 13 |
| bb6 / edit-digit-split | 1 | 1 |
| bb6 / fn-sqr-exact | 3 | 3 |
| bb8 / rnd-seq | 434 | 434 |
| bb9 / expr-not | 7 | 7 |
| bb9 / rnd-args | 513 | 513 |
| bb9 / rnd-neg | 79 | 79 |
| bb9 / rnd-state | 6 | 6 |
| bb10 / fn-last-bit | 182 | 182 |
| bb10 / fn-trig-big | 27 | 27 |
| bb10 / gfx-put-inexact | 44 | 44 |
| bb10 / num-literal-bytes | 64 | 64 |
| bb10 / num-not-prec | 8 | 8 |
| bb10 / num-print-big | 40 | 40 |
| bb10 / num-val-hex | 19 | 19 |
| bb10 / scr-prompt-idle | 2 | 2 |
| bb10 / using-exp-edge | 3 | 3 |
| bb11 / stmt-printer2 | 3 | 3 |
| bb12 / num-small-mul | 40 | 40 |
| bb12 / rnd-seq | 434 | 434 |
| bb13a / stmt-printer | 1 | 1 |
| bb13c / fn-log-pow | 83 | 83 |
| bb14b / fn-pow-odd | 10 | 10 |
| bb15 / num-tiny-print | 271 | 271 |

## Scope of the archive

An ordinary transcript stores displayed text. It generally omits the original FAC, and one printed nine-digit value can correspond to several MBF inputs. Numeric keyboard echoes, program listings, memory dumps other than identified scalar pairs, timer readings, and numeric-looking strings do not provide a separate formatter input. Some captures discard screen history on clears or time out. The JSONL retains repeated records as separate observations. The large block of RND results occurs in bb8 and bb12. In fn-last-bit and fn-log-pow the five output bytes belong to a function result, while the displayed argument comes from DATA. Their fields are checked against the DATA literals.
