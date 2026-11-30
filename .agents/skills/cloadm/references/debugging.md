# Debugging programs on the emulated machine

The machine stops between tool calls, so everything here is safe to repeat: nothing runs unless you run it.
On this computer, save a snapshot before you poke or step through something you may want to undo.

## Stop at an address (a breakpoint)

`run_frames` with `until: {pc: "0x3012"}` runs until the program counter reaches that address and stops at that
instruction (`status: "met"`). Then read the registers, peek memory, or step. `"not-yet"` means the code did not get
there in those frames: the branch you expected was not taken, or the program is waiting for input. Give it the input
or look at where it is (the result carries the PC).

A watchpoint on data: `until: {address: "0x0400", value: 72}` stops as soon as that byte holds that value.

## Step

`step` runs exactly `count` instructions and returns the registers and the cycles they took. Step a few at a time
and disassemble at the PC to see what is next. After stepping, the video frame is unfinished: a screenshot then is
the last whole frame (`mid_frame: true`); run 2 frames to see a whole frame drawn after it.

The side panel has no Debugger. If a tool fails with `machine-stopped` the machine is stopped anyway (the detail says
where): `step` still steps and leaves it stopped where it ended, but `run_frames`, `type_text`, `hold`,
`press_break` and `run` fail until something releases the stop (`load`, `reset`, `power_cycle`, `boot`). Read the
registers and memory meanwhile, and ask the person before releasing it.

## Finding where it goes wrong (on this computer)

The local server has four tools for a program that crashes, runs away or corrupts memory. Use them instead of
stepping thousands of instructions or polling memory frame by frame.

- `set_watchpoints` with `[{start: "0x4D00", end: "0x4D0F", access: "write"}]` (`read`, `write` or `rw`): who writes
  this? `set_stop_conditions` with `pc_outside: {start: "0x3000", end: "0x3FFF"}` (the program's own code: it stops
  before the first instruction outside, `stop.from` is the jump that left), `s_below: "0x3E00"` (the stack running
  into what is under it) or `illegal_opcode: true`.
- Then `run_frames` as usual. When one fires it returns `status: "stopped"` with `stop` (`kind`, and `instruction`, an address as hex text like the rest of `stop`:
  the address of the instruction that did it, or `from` for pc_outside) and `trace`: the 8 instructions before,
  oldest first, each with the registers before it ran. That trace usually shows the bug: a register out of range
  just before the jump, the loop that wrote one byte too far.
- Read around the stop with `registers`, `peek` and `disassemble`; the machine stays stopped. The next `run_frames`
  continues from the stop, so call it again to see the next hit. `set_watchpoints` with `[]` and `set_stop_conditions`
  with `null`/`false` turn them off.
- `trace` gives the last instructions (64 by default) at any time while one of these is set; `set_stop_conditions`
  `trace: N` keeps up to 1024 recording (then `trace` `count: N` reads them), with nothing else set too.
- `memory_diff`: `save: "before"`, act (press a key, run frames), then `against: "before"` lists the ranges that
  changed with their old and new bytes. Use it to find where a game keeps its score, lives or position, then watch
  that address.

`pc_outside` also fires on a call to a ROM routine or an interrupt taken outside the range: widen the range, or read
`stop.from` to see which it was.

**A crash after a while, a stack leak?** A program that runs fine for seconds and then crashes may be losing stack: a
push with no matching pull on one path. Where it crashes is only the symptom. Check the stack first: read S with
`registers` at two moments some frames apart, at the same point in the program (stop at the same `pc` each time). If S
is lower the second time, it leaks. Then find the instruction: `set_stop_conditions` with `s_below` set *below the
deepest level S normally reaches* (S during the program's deepest call, a few bytes under the first reading, or it
fires on every frame's ordinary pushes), and `run_frames`. The stop's `instruction` and the `trace` show the push.
Then `disassemble` on from the push to find the branch that skips its pull: it comes after the stop, so it is not in
the trace.

## See a graphics screen

`screen_text` reads only text; a PMODE, CG or GIME graphics screen has none. On this computer `screen_pixels` gives
the picture as text, from the same frame `screenshot` sends: a header naming the mode (`RG6 256x192 2-colour (PMODE
4)`) and a legend (`. #0A0A0A black (49084), G #30D200 green (68)`: the most common colour is `.`), then a ruler of x
every 8 columns and each row with its y. Use it instead of decoding video memory yourself. The whole screen comes in
2x2 (or larger) blocks when it is wider than 160 pixels; each block shows its rarest colour, so a one-pixel line
survives, but exact positions need a `region` (`{x, y, width, height}` in the mode's pixels), which is shown a pixel
a character. Look at the whole screen first, then a region around what matters: a hole in a line (one pixel of the
common colour missing) does not show in blocks, so check lines with a region. `.` is the most common colour of each
view, so it can be a different colour in a region than in the whole screen: read the legend each time. Positions are
the mode's pixels, not bytes: in PMODE 4 a byte is 8 pixels across, in PMODE 3 4. A `note` saying composite colours
(NTSC artifact colours on a CoCo, PAL blending on a Dragon, the CoCo 3's composite monitor) means the colours are what
a TV shows, not the pixels' values: a set pixel can colour its neighbours; `peek` video memory for the bits. The
command line has the same as `--screen-gfx [X,Y,W,H]`.

## Read code

`disassemble` from an address (up to 64 instructions) in the machine's own instruction set (6809, 6309 or 6803).
Start at a known entry point: the exec address a load reported, the address you passed to `run`, the PC from
`registers`, or a vector (`peek` two bytes at `$FFFE` for reset, `$010C` for the IRQ jump on a 6809 Dragon/CoCo).
Disassembling from the middle of an instruction gives nonsense that looks plausible: if a listing looks odd, start a
byte or two earlier.

## Search memory

`find_bytes` takes a hex pattern with `??` for any byte (`"B6 FF 00"`, `"86 ?? 39"`) and an optional `from`/`to`
range, and returns where it starts, as `$hex`, at most 64 (narrow the range when it says `truncated`). Useful
patterns on the 6809 Dragon and CoCo:

| Looking for | Pattern |
|---|---|
| code that writes a keyboard column (`STA $FF02`, `STB $FF02`) | `B7 FF 02`, `F7 FF 02` |
| code that reads the keyboard rows (`LDA $FF00`, `LDB $FF00`) | `B6 FF 00`, `F6 FF 00` |
| calls to POLCAT / CHROUT (`JSR [$A000]` / `JSR [$A002]`) | `AD 9F A0 00`, `AD 9F A0 02` |
| writes to the VDG mode (`STA $FF22`) | `B7 FF 22` |
| a text string on screen codes or ASCII | the bytes of the string |

Then disassemble around each hit to see what it does.

## Which keys does a program read?

A program that scans the matrix writes a column mask to `$FF02` and tests row bits read from `$FF00`. Find those
(`find_bytes` above, or stop at them with `until: {pc}`), and disassemble around them: the value stored to `$FF02`
selects the column (the zero bit), and the `ANDA`/`BITA` mask after the read selects the rows. Look the pair up in the
keyboard matrix in `references/hardware.md` (the Dragon and the CoCo wire rows differently). A program that uses
POLCAT gets ASCII codes instead: look for `CMPA #<code>` after the `JSR [$A000]`.

Confirm by experiment: save a snapshot (on this computer), `hold` the key you think it reads for a few frames, check the effect
(screen, memory, PC), restore, and try the next.

## Registers

`registers` gives them as decimal numbers (pc, a, b, d, x, y, u, s, dp, cc on the 6809; e, f, w, v, md too on the
6309; a, b, d, x, s, cc on the 6803). CC bits, high to low: E F H I N Z V C.
