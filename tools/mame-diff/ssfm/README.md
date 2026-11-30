# SuperSprite FM+ comparison

Run from the repository root. Set `MAME` to the **0.264** executable. On a Mac without a display, set `SDL_VIDEODRIVER=dummy` and `SDL_AUDIODRIVER=dummy`. Each harness run installs original 6809 firmware as BASIC in a fresh temporary directory. It also installs the 144 approved plgDavid instrument bytes. MAME 0.264 reports a checksum warning for that substitution.

```sh
export MAME=/absolute/path/to/mame
"$MAME" -version
for model in dragon64 coco2b; do
  node tools/mame-diff/run.js "$model" --ssfm
  node tools/mame-diff/run.js "$model" --ssfm --multi
  node tools/mame-diff/run.js "$model" --ssfm --video
  node tools/mame-diff/run.js "$model" --ssfm --multi --video
  node tools/mame-diff/run.js "$model" --ssfm --audio
  node tools/mame-diff/run.js "$model" --ssfm --multi --audio
done
```

**CPU.** Every instruction, register and elapsed cycle must match through the first execution of the HALT loop. The stack is initialized before NMI. The handler acknowledges S#0 and S#1 separately. The trace includes the CPU cycle of every NMI entry and the raw S#2 reads, including the emulated random horizontal-retrace bit. MPI uses `-ext multi -ext:multi:slot4 ssfm` and sets the slot device’s J3 CONFIG field in the per-run MAME config.

**Parts.** The firmware is five parts (`gen-diag.js PARTS`, each running from reset and ending in HALT well inside 2,603,183 cycles): A the 128 KiB fill, the palette and the sound chips; B display modes 1-6; C modes 7-12; D the sprites, the command engine, the logical functions and the interrupt pair; E the motherboard's picture and the two screen switches. One run of the whole thing cannot be identical to MAME's all the way: MAME 0.264's 6809 runs on a whole-hertz clock (894886 Hz, XTAL / 32 rounded down), 0.38 ppm slower than its GIME's video timing, so an HS edge reaches its CPU one cycle earlier every 2,603,183 cycles, which our `mameCompat` CoCo 3 does not model (the `--vsc` comparison is split the same way, `coco3/gen-vsc.js`). `run.js <model> --ssfm` runs every part and prints one line each; `--video` captures the display-mode and screen-switch phases from the parts that write them.

**Video.** Expect twelve settled PAL V9958 pictures at 544 × 568, a switch to the motherboard, and a return to the V9958. The comparison checks MAME’s selected render-target view index and every RGB pixel on each VDP picture. The SAM motherboard check compares its 256 × 192 active area in exact RGB, including PAL blending. The final mode write during motherboard field sync publishes that field in headless MAME. The harness retains raw MAME captures on a difference. The firmware also exercises 192/212 active lines, scroll, interlace, palette and indirect register paths, VRAM read-ahead and bank interleave, both sprite limits and collision, all twelve commands, and the normal and transparent logical functions.

**Audio.** The firmware uses an AM/PM user patch, all fifteen ROM instruments, percussion, the SSG tone and noise generators and every envelope shape. The comparator checks eight seconds at 48 kHz. For 0.264 it uses the existing cartridge comparison’s MAME resampler and compares each stereo sample against the summed front-centre speakers. Two signed 16-bit units allow for floating-point summation and conversion. Every sample is counted, including startup. A difference is a failing result. The printed directory contains MAME’s raw `mame.wav` and the CLOADM output path’s `cloadm.wav`. MAME 0.289 records discrete speakers and uses a different audio pipeline. Its results do not qualify 0.264 audio.

For a direct recording with MAME itself, prepare a fresh directory per model and per jumper setting. These commands run the two Dragon 64 maps. Substitute `coco2b` in both commands of a pair for the CoCo 2B.

```sh
native=$(mktemp -d)
node tools/mame-diff/ssfm/spec.js dragon64 "$native"
"$MAME" dragon64 -ext ssfm -rompath "$native/roms" -cfg_directory "$native/cfg" -video none -sound none -nothrottle -seconds_to_run 8 -nocompressor -samplerate 48000 -wavwrite "$native/native.wav"

mpi=$(mktemp -d)
node tools/mame-diff/ssfm/spec.js dragon64 "$mpi" --multi
"$MAME" dragon64 -ext multi -ext:multi:slot4 ssfm -rompath "$mpi/roms" -cfg_directory "$mpi/cfg" -video none -sound none -nothrottle -seconds_to_run 8 -nocompressor -samplerate 48000 -wavwrite "$mpi/mpi.wav"
```

**Node.** The generator emits standalone source for the project assembler. The general CLI assembles the listing. The spec installs its segments in the BASIC sockets and boots them with a card. `outcome.js` reports the observed RAM and NMI entry cycles. The regression command checks the data, sprite status and logical operations on all four setups.

```sh
node tools/mame-diff/ssfm/gen-diag.js > /tmp/ssfm-native.asm
node cli/cloadm.js --machine dragon64 --asm /tmp/ssfm-native.asm --frames 1 --json
node tools/mame-diff/ssfm/gen-diag.js --multi > /tmp/ssfm-mpi.asm
node cli/cloadm.js --machine coco2b --asm /tmp/ssfm-mpi.asm --frames 1 --json
node tools/mame-diff/ssfm/outcome.js dragon64 --multi
node tests/regress.test.js --only ssfm
node tests/ssfm.test.js
node tests/state-carts.test.js
node tools/mutate-ssfm.js
node tools/mame-diff/ssfm/bench.js
```

**Page.** The `ssfm` group inserts the ROM-free board through the page, executes a 6809 G4 and FM program, samples the visible canvas, and selects the motherboard from Display. On a Chromium-capable host, run the browser mutant and replace the provisional scheduling cost with the measured group time.

```sh
node tools/browser-check.js --only ssfm --screenshots /tmp/ssfm-shots --timings /tmp/ssfm-timing.json
node .github/scripts/browser-check-shards.js --merge /tmp/ssfm-timing.json
node tools/mutate-ssfm.js --browser
```
