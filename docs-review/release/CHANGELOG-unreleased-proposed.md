# Proposed [Unreleased] for 0.4.3 (to apply just before release)

This file proposes a restructured `## [Unreleased]` section of CHANGELOG.md. It is not applied now: other branches
are still adding entries. It is written from the stage at commit cfdefb4. Just before release:

1. Merge in any entries added since cfdefb4, each into its place below: user words in the main list, file and test
   names, MAME details and tooling under "For contributors".
2. Pick variant A or B of "Share your program file" (see the note there), and drop the other.
3. Replace everything from `## [Unreleased]` down to (not including) `### 0.4.2` with the text between the two
   `=====` lines.
4. Run `node tests/all.js --only changelog,internal-labels,share-text,version,plugin` before pushing.

## The heading for contributor entries

`### For contributors` is **not allowed** inside [Unreleased]: `tests/changelog-guard.js` `unreleasedLevel3`
reports any level-3 heading there (`### ` belongs to release headings), and `.github/scripts/release-notes.js` would
not demote it. `#### For contributors` is **not allowed** either: `unreleasedKinds` accepts only Keep a Changelog
names at level 4, and once released `oddSubsections` would reject the section. A second `#### Changed` is refused
by `duplicateUnreleasedKinds`.

The nearest allowed form is a **level-5 heading, `##### For contributors`, at the end of each kind** (Added,
Changed, Removed, Fixed). Checked by running the guard's own functions on a sample: `unreleasedKinds` gives only the
Keep a Changelog names, `unreleasedLevel3`, `unreleasedNamelessHeadings`, `duplicateUnreleasedKinds` and, after
release, `oddSubsections` report nothing. The release-notes script demotes `####` to `###` only, so on the GitHub
release page these read as level-5 headings under each kind, which is the intended nesting.

Other readers of CHANGELOG.md, checked: from [Unreleased], `tools/version.js` and `release-notes.js` read only the
"Next version:" line (kept), and `release-notes.js` demotes a released section's `####` headings; `tests/share-text.test.js` scans [Unreleased] for old Share wording (the rewrites below keep "Copy as text",
not "Copy as text for a forum", except where an entry names the old label as "was …", as on the stage);
`tests/internal-labels.test.js` scans every tracked file (no process labels below).

=====

## [Unreleased]

Next version: 0.4.3 (the plugin and extension manifests carry it; `tests/plugin.test.js` keeps them in step).

#### Added

- **Share your program file.** <!-- VARIANT A: as on the stage. Use it if a link can still start a program by
  itself at release. --> When the last thing you loaded was your own tape, disk, .bin or cartridge image (on a Dragon
  or a CoCo), the Share screen's "More ways to share" offers **Share your program file…**: a note on your rights to
  share it, the file, **Start it when the link opens**, and **Copy program link**. The file travels inside the link
  itself, in the part browsers never send to a server: nothing is uploaded, it is never a short link, and a file over
  64 KB (packed) gets no link. Whoever opens it gets a fresh machine of your model, on your BASIC (the built-in
  firmware, or their own ROMs), with the file loaded and running. On their own ROMs with the switch off, the file
  waits in the deck, the first drive or memory for them to type CLOADM, DIR or EXEC; on the built-in firmware it
  always starts. The card also offers **Start from the beginning**, and **Got a real Dragon?** / **Got a real CoCo?**
  with files for a real machine: .CAS and .WAV, .VDK and .DSK (DragonDOS or RS-DOS), or .ROM. Pages older than 0.4.3
  say such a link was made by a newer CLOADM.

- **Share your program file.** <!-- VARIANT B: [pending: depends on the change that stops a link starting a program
  by itself]. Use it once that change is in, and check each sentence against what it does. --> When the last thing
  you loaded was your own tape, disk, .bin or cartridge image (on a Dragon or a CoCo), the Share screen's "More ways
  to share" offers **Share your program file…**: a note on your rights to share it, the file, and **Copy program
  link**. The file travels inside the link itself, in the part browsers never send to a server: nothing is uploaded,
  it is never a short link, and a file over 64 KB (packed) gets no link. Whoever opens it gets a fresh machine of your
  model, on your BASIC (the built-in firmware, or their own ROMs), with the file in its place: in the deck, the first
  drive, memory or the cartridge port. Nothing starts until they choose to start it. The card also offers **Start
  from the beginning**, and **Got a real Dragon?** / **Got a real CoCo?** with files for a real machine: .CAS and
  .WAV, .VDK and .DSK (DragonDOS or RS-DOS), or .ROM. Pages older than 0.4.3 say such a link was made by a newer
  CLOADM.

- **Type-ins.** When you share a BASIC program you can add **Where it's from (optional)** (for example "Dragon User,
  June 1983, p. 34"; at most 80 plain characters) and tick **Open it as a type-in (typed in line by line)**. Whoever
  opens a type-in sees "A type-in from <source> · N lines" with **Type it in** and **Skip to the end**. BASIC waits at
  its prompt; Type it in types the program a line at a time, at most 25 characters a second, each key held until BASIC
  has read it ("Typing line i of N… A key on the machine types the rest at once."), until "All N lines are in. Type
  RUN to start it." ("The line is in." for one line). A key on the machine, an on-screen key or a gamepad skips to the
  end (that key is not typed). If BASIC stops taking keys, Skip gives up and the card goes; loading a tape, disk or
  program also ends it. A program shared with a source but not as a type-in arrives listed as before, its card saying
  "Someone sent you a BASIC program from <source> (N lines). It's listed below; type RUN to start it." The source is
  only ever shown as text. Like any shared BASIC program, a type-in needs the machine's BASIC ROM.

- **The Speech/Sound Pak on more machines.** The cartridge port's board menu now offers the Pak on the Dragon 32,
  Dragon 200, Dragon 200-E, Dragon 64 Plus and Tano Dragon 64, the Dynacom MX-1600, LZ Color64, Codimex CD-6809 and
  Prológica CP-400, and the PAL CoCo 3, as it already did on the CoCos and the Dragon 64. Their music plays and, with
  your own SP0256-AL2 allophone ROM, their speech. It is still not offered on the Dragon Professional (Alpha).

- **Debugging tools for agents, on the command line and the MCP server.** A crash in someone else's program can now be
  found without writing scripts. `--watch read|write|rw:LO-HI` stops the run at an access to a range of memory and says
  which instruction made it, the address and the value. `--stop-on pc-outside:LO-HI` stops before the first
  instruction outside a range (the jump out, and where it came from), `--stop-on s-below:ADDR` after the instruction
  that takes the stack below an address, and `--stop-on illegal-opcode` before an undefined opcode runs. A stop ends
  the step that was running; the next step continues from it. `--trace-ring N` shows the last N instructions, with
  their registers, at every stop and in a failed run's error. `--hold KEYS:until=COND` holds keys until a `--wait-for`
  condition holds, and `--save-ram NAME` / `--diff-ram NAME` list where memory changed, old bytes and new. The MCP
  server has the same as `set_watchpoints`, `set_stop_conditions`, `trace` and `memory_diff`, and `run_frames` and
  `step` end with status `stopped` on them. The side panel leaves these out: it has the page's Debugger instead.

- **A graphics screen as text.** `--screen-gfx` (and the MCP tool `screen_pixels`) gives the picture on the screen as
  text, for an agent that cannot look at a PNG or needs exact positions: a header naming the mode (for example `RG6
  256x192 2-colour (PMODE 4)`), the picture's size and a one-character legend of its colours, then one character a
  pixel, with x marked every 8 columns and y on every row. It shows what a person sees. A picture wider than 160
  pixels comes in 2x2 (or larger) blocks, each showing its rarest colour so a thin line stays visible (a gap in a line
  can be hidden, so the header says to check lines with a region); `X,Y,W,H` (`region`) shows part of the screen one
  pixel a character. With composite colours on (NTSC artifact colours, PAL blending, the CoCo 3's composite monitor)
  a note says the colours are what a TV shows, not the pixels' values. The side panel leaves the tool out (its
  listing has no room; Claude there sees the screenshot).

- **16-bit pokes.** `--poke-word ADDR=W[,W...]` and the MCP tool `poke_words` write values high byte first, as the
  6809 and 6803 store a word (`0x3100=0x1234` puts `$12` at `$3100` and `$34` at `$3101`).

- **A frozen screen is flagged.** A `--screen` or `--screenshot` (and the MCP `screenshot`) whose picture is exactly
  the last one's, frames later, says `unchanged` and for how many frames, so a run of screenshots of a game that has
  stopped no longer looks like a run of successes. A `--type` the program never takes (a game that reads the keyboard
  itself) now suggests `--hold KEY:10` in its `keys-not-taken` error.

- **Addresses a shell ate are named.** Unquoted on a command line, `$4D24` is the shell variable `$4` followed by
  `D24`, so `--watch write:$4D24` reached CLOADM as `write:D24` and failed as an unreadable number. Every address
  option now says `"D24" looks like an address whose $ the shell removed (with its first digit): quote it ('$' plus the
  full address) or write 0x plus the full address.` (in a script, where no shell is involved: `"D24" is bare hex:
  write $D24 or 0xD24.`). The examples in `--help`, `--describe`, the guides and the agent skill now write `0x4D24`.
  `$4D24` is still accepted when quoted, and in scripts.

##### For contributors

- **Standalone YM2413 FM synthesis and a YM2149 mode for the sound generator**, for the SuperSprite FM+ cartridge in
  development: the two chips as cores, bit-exact against stock ymfm, with their own tests. The cartridge is not wired
  up yet, so users cannot reach them.

- **A standalone Yamaha V9958 core** with scanline RGB output, both sprite modes, the bitmap command engine and
  restorable video state. Not reachable by users yet.

- **The Speech/Sound Pak's new models, as verified.** Each is offered because its Pak instruction lockstep (`run.js
  <model> --ssc`) matches MAME 0.264 to HALT, identical in every register and cycle count. Dragon 32, Dragon 200 and
  Tano Dragon 64 reach HALT at instruction 195,913, the Dragon 64's trace (the four Dragons share the SAM cartridge
  port's `$FF7D`/`$FF7E` decode); their interrupt case (`compare.js`) has not been run and is not claimed. The four NTSC
  clones fold into the CoCo 1/2's trace (HALT at 195,913; 1,164,214 instructions compared) and the PAL CoCo 3 into the
  CoCo 3's (HALT at 213,485). The MX-1600's AY sound was also compared with MAME's recording, identical (187 of 187
  writes, 0 LSB); the other clones' AY and every SP0256 comparison for these five are not run, and the AY and SP0256
  comparisons' own set stays the CoCo 1/2, 2B, 3 and the Dragon 64 (the tools' PROFILES). Dragon 200-E: 1,156,994
  instructions compared, HALT at 195,913; Dragon 64 Plus: 1,145,138 compared, HALT at 195,913; both interrupt cases
  matched device write for device write with identical work RAM. The Dragon Professional (Alpha)'s masked lockstep
  matched too, but it is held back: its interrupt run shows MAME resetting its own Alpha mid-run (measured with no
  Pak in the slot, and with firmware already in its HALT loop). The gate pins each new model's masked trace (`trace
  <model> ssc masked`).

- **The debugging tools' core.** The stop conditions live in the debugger core beside its breakpoints
  (`setConditions`, `traceTail`, `memoryDiff`); no emulation changed, and each stop is checked against a free run's
  instruction trace (`tests/debug-tools.test.js`).

- **Program-file and type-in links.** A program-file link is one of the new link format's (label 5, program files: the
  file in its place, and on the person's ROMs the BASIC that starts it); golden links
  `tests/fixtures/links/l6v1-tape.json`, `l6v1-disk.json` and `l6v1-cart.json`. (`js/file-share.js`,
  `js/media/dos.js`, `js/media/link.js`, `js/ui/share.js`, `js/ui/arrival.js`; `tests/file-link.test.js`, the browser
  check's `fileLink` group.) A type-in link carries the source as its credit and a type-in as its lines typed into
  BASIC (golden links `tests/fixtures/links/l6v1-basic.json` and `l6v1-typein.json`). That RUN runs the typed program
  is not checked automatically yet (it needs a ROM-free BASIC). (`js/typein-share.js`, `js/media/link.js`,
  `js/session.js`, `js/ui/share.js`, `js/ui/arrival.js`; `tests/typein-share.test.js`, the browser check's
  `basicShare` group)

#### Changed

- **One link format for everything you share.** Every Share link (a moment, a BASIC program or type-in, a LIZA
  postcard, a program's source, a program file) now uses one format. A long link carries its own length and a
  checksum, so a link cut short on the way (iOS, for one, silently cuts a URL opened from another app to 2,047
  characters) says "This link was cut short (got N of M characters)… ask the sender for a short link." instead of
  opening half or saying it is damaged. A link changed on the way says "This link is damaged: it was changed on the
  way.", and a link from a newer CLOADM says to reload the page, or update the command-line tool or plugin. Links made
  from 0.4.3 on keep opening in every later version. Links made before 0.4.3 no longer open (see Removed).

- **A script is a `.cloadmscript` file; `.cloadm` is only ever a snapshot.** Scripts of steps for `cli/cloadm.js
  --script` take the new extension (the starter game's `examples/starter-game/catch.cloadmscript` and the examples in
  the automation and game guides do). `--script` refuses a snapshot, whether by its name (`.cloadm`) or by what it
  holds, with exit 3 (`bad-media`) and says to open it with `--load-snapshot`. The MCP tools `save_snapshot` and
  `restore_snapshot`, which took names ending `.cloadm-state`, now take `.cloadm` only, as the page saves (another
  name is `bad-argument`). The file's contents are unchanged: rename `.cloadm-state` files to `.cloadm`, as the
  refusal says. The page tells a snapshot by what a dropped file holds as well as its name: a gzip of anything else
  goes to the other loaders, and a `.cloadm` file that holds no snapshot is said to be one in name only.

- **Short links for moments on your own ROMs or a cartridge.** Copy link now makes a short link for these moments too.
  On the tap, your browser checks the moment against every ROM stored in it (for every machine) and every cartridge
  in the Library, and takes out the copies of their code it finds; the link holds references in their place. The
  button says "Checking for ROM code…" while that takes a while, and the note says "Short link. This browser took out
  the copies of your ROMs it found; whoever opens it adds their own Dragon 64 ROMs." (or the cartridge's, or both). A
  moment whose memory holds ROM code the check can't take out (a copy spread out one byte in every two, three or four)
  gets the long link instead: "Long link: ROM code is mixed into this moment's memory, so it stays off our server. The
  long link is never uploaded." The check can only look for images this browser holds; it does not catch a copy
  changed every few bytes, XORed, compressed or otherwise encoded, or spread out more than 4 bytes apart. Every moment
  is checked, on your ROMs or not, since a program can load a copy of any image you hold. When ROM code is on the
  screen itself, the link goes without its public preview picture. This changes what the short-link server stores:
  sealed moments taken on your own ROMs, with the copies the check found taken out, plus the optional public preview
  picture. NitrOS-9 and your own WAD still get no short link.

- **Copy as text has Plain text.** The Share screen's "Copy as text" (was "Copy as text for a forum") offers Plain
  text, BBCode and Markdown, Plain text first and chosen by default, and remembers your choice. Plain text is the line
  saying what the link opens, then the link on its own line, so Facebook, WhatsApp and email show its preview. Program
  mode's "Copy as text" offers the same three; its Plain text is the listing, a blank line, then the link.

- **Save clip records 6 or 30 seconds, and Stop saves what you have.** A "Clip length" choice (6 s or 30 s) sits beside
  Save clip, remembered in this browser. While it records the button counts down, "Recording… 24 s · Stop", and a tap
  stops it and saves what was recorded. The status names the clip's real length and size: "Saved
  Dragon64-moment.webm: 30 seconds of the screen, 7.8 MB." Clips record at 2 Mbit/s. The GIF stays 6 seconds, and says
  so while 30 s is chosen.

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
  recorded). A read error offers **Rewind and try again**. The reels turn while the tape moves, and stand still where
  the system asks for reduced motion. **Deck details** folds the block, counter and motor, **Fast tape loading** (which
  replaces the "Real speed" switch) and **Tape sound**. The tape line's **Deck** brings the card into view; the phone's
  Tape sheet is the same card. A tape put in with Insert only says what to type from its first file ("ESCAPE is a
  machine-code tape: type CLOADM, or press Load.", "HELLO is a BASIC tape: type CLOAD, or press Load.", "SCORES is a
  data file. It's in the deck for the program that reads it."), and says so when there is no BASIC to type into, or
  offers **Add ROMs…** when BASIC needs ROMs the machine doesn't have. Loads say what happened ("ESCAPE loaded and
  started.", "HELLO loaded. Type RUN to start it.", "Loading ESCAPE through BASIC (CLOADM). The machine was switched
  off and on first."), and before a load loses a BASIC program in memory the page asks first (**Load anyway**,
  **Cancel**). Ctrl+K has **Load a program, tape, disk or cartridge…** and **Insert a tape without loading…**. The
  Media tab's "Load .CAS straight into memory" is now "Load tapes into memory directly (skip BASIC's CLOAD)".
  Recording says "Recording: type CSAVE or CSAVEM, then press Stop and save."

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

- **A wait's budget is its own, and says so.** A `--wait-for`'s timeout counts from the start of that wait (it always
  did, but a time-out reported the machine's frame since power-on beside it, which read as "not reproducible"). Its
  result now gives `from`, the frame the wait started at, beside its own `frames`, and a time-out says both ("timed
  out after 2 s: 100 frames from the wait's start at machine frame 152").

- **Did the keys land?** `--hold` and the MCP `press_keys` report `seen`, the keyboard scans that saw each held key,
  and `read`, whether every key was seen; a key no scan saw is reported on stderr.

- **A script that loads nothing says so.** A `.cloadmscript` script with no `load`, `program`, `asm`, `cart`, `tape`,
  `disk` or `load-snapshot` step (in it or on the command line) runs only the machine's firmware; it now warns once, on
  stderr and in `--json`'s `warnings`.

- **A profile without symbols says its rows are pages.** `--profile` with no `--asm` or `--symbols` ends its table with
  a line saying the names need `--symbols` (its totals are right either way), and says so on stderr.

##### For contributors

- **The link format's internals.** Short links seal the same bytes as long links (sealed version 2, labelled with what
  they open) and are uploaded in upload body version 3. The format, and every number in it, is frozen from 0.4.3
  (AGENTS.md rule 7; docs/automation.md, "Link format (0.4.3)" and "Share links"); its golden links are
  `tests/fixtures/links/l6v1-*.json` and `sealed2-*.json`. (`js/media/link.js`, `js/media/link-crypto.js`,
  `js/host/link-store.js`, `js/session.js` `readLink`, `js/ui/arrival.js` `takeLink`, `shortlink/worker.js`;
  `tests/link-format.test.js`, `tests/link-freeze.test.js`)

- **Where the user-facing changes above live.** `.cloadmscript`: `cli/cloadm.js`, `js/media/snapshot.js`
  `holdsSnapshot`, `tests/script-extension.test.js`. Short links on your ROMs: `Session.shortLinkFile`,
  `Session.shareImages`, `js/media/romrefs.js`; `tests/short-link-roms.test.js`. Copy as text: `js/share-text.js`.
  Phone controls: `js/ui/touch-keys.js`, `js/ui/touch-layout.js`, `js/host/input.js`, `js/machines/cocopia.js`
  (counts the joystick reads), `play/index.html`; a 20% D-pad dead zone, the joystick at 0, 32 or 63, FIRE 112 px
  upright and 150 sideways, a 10 ms buzz. Cassette card: `js/session.js`, `js/ui/tape-panel.js`,
  `js/ui/media-panel.js`, `js/ui/page.js`, `js/ui/command-box.js`, `play/index.html`; `Session.skipTape` is gone, and
  Load is Open…'s loader (`Session.deckTapeFile`, `tapeOffer`, `tapeLoadLoses`, `tapeSays`). The WAV change also asks
  each file's kind once on a ROM drop.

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

#### Removed

- **Links made before 0.4.3.** Share links made by 0.4.2 and earlier, long or short, no longer open. The page says
  "This link was made by an older CLOADM, before 0.4.3, and doesn't open any more. Ask the sender for a new one." To
  share such a moment again, open it from its snapshot file (or load the program again) and copy a new link. An older
  CLOADM can no longer make short links: the server answers "older CLOADM: update CLOADM…". Snapshot files are not
  affected.

##### For contributors

- **The retired link formats.** The link formats of 0.4.2 and the 0.4.3 builds before it (a long link whose first byte
  is 1 to 5, a sealed object of version 1, upload bodies 1 and 2) were retired before 0.4.3 was released. The moments
  those links held stay frozen as snapshot files (`tests/fixtures/snapshots/`, `tests/snapshot-freeze.test.js`), and
  one link of each retired number is kept only to be recognised (`tests/fixtures/old-links/`). Removed:
  `js/media/snapshot.js`'s link code, `Session.readSnapshotLink`, `readProgramLink`, `readShortLink`,
  `postcards.read`, `sources.read`, `fileShares.read` and the arrival's four take…Link readers.

#### Fixed

- **A damaged snapshot or share link is refused, never a page that hangs.** A snapshot can come from anywhere (a file
  someone sent, a slot, a link), and one changed value could hang the page for good or throw on every frame. Every
  value is now checked as it is restored: one of the wrong kind, or out of range where it drives a loop or an index,
  is refused, with the field named ("This snapshot can't be opened: snapshot: "frameBase" is out of range"), and the
  machine in use is kept. Every snapshot CLOADM writes, and every older one, opens as before.

- **An older snapshot or share link opens on a model that has gained an option since.** Adding an option to a released
  model (this version adds the Speech/Sound Pak to ten more models) made every snapshot and link taken before it on
  those models refuse to open. A setting the file doesn't have is now taken as the model's power-on default; a machine
  set to another value, or a setting the model doesn't have, is still refused. Opening such a file on the same model no
  longer asks to restart the machine. A refusal names the value it assumed ("snapshot predates the ssc option (taken
  as none); this machine has ssc = music").

- **A Speech/Sound Pak snapshot opens at once, however long the machine had run.** A snapshot of a CoCo that had run
  for 40 seconds took 22 seconds to open, and one of a long session froze the page for minutes.

- **A cartridge's sound keeps playing after a program turns it off by clearing the PIA's control register.** A program
  that wrote `CLR $FF23` (a common "sound off") was treated as switching sound off for as long as the byte stayed
  clear, while the real machine keeps it on. This affects sound and the sound mux on every Dragon and CoCo, and the
  cassette motor.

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

- **A BASIC tape loaded through `CLOAD` now gets its `RUN` every time, and only once the load is over.** A listing saved
  as text could get `RUN` typed in the middle of its load, and lose it. `RUN` is now typed once the tape has played to
  the program's end and stopped, and not at all if the tape stops before the end.

- **A data file saved to tape in several blocks reads back again.** A file written with `OPEN "O",#-1` and `PRINT#-1`
  (more than about 250 bytes) failed with ?IO (or ?IE) at the first block boundary when read back with `INPUT#-1`,
  from the saved .CAS or the .WAV. The deck, and a .WAV made from a .CAS, now put the gap BASIC expects in front of
  every block of such a file. A snapshot taken with such a tape in the deck by an earlier version opens at the same
  place on the tape.

- **A disk link no longer asks for the disk ROM you have just added.** Adding the DragonDOS or Disk BASIC ROM while a
  disk link was still opening left the card saying "This disk runs on DragonDOS, so it needs the DragonDOS ROM." ROMs
  added while a link's file opens now count, and the card says what is next.

- **Switching machine while a disk link opens, or opening a second link meanwhile, no longer mixes them up.** A switch
  in the few seconds a disk link takes to open put the link's disk into the machine you switched to, or ended in an
  error; now the switch ends that link's arrival (a disk already stored stays in your library). A second link opened
  while the first was still opening now wins, and ROMs added meanwhile count for it.

- **A phone's full-screen chat no longer leaves its screen under the chat bar after you add an API key.**

- **"Take snapshot" means the same everywhere.** Ctrl+K's **Take snapshot** saved a file while the phone's Menu
  **Take snapshot** fills a quick-save slot. Ctrl+K now has both: **Take snapshot** (a slot) and **Download snapshot**
  (the file). The help page's command list gains **WYRMFIRE**.

- **`?touch=pad` works.** The on-screen panel's Arrows mode could not be chosen by a link.

- **`?demo=1` no longer brings up "This link has a setting CLOADM can't use".**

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
  `__proto__` or `toString` is refused like any unknown name: on the command line a usage error (exit 2), not an
  internal error; on the MCP server `bad-option` (or an unknown tool on a `--read-only` server); and in the embed API,
  a URL parameter and the connector.

- **A link's file has a size limit.** `?load=`, `?tape=`, `?disk=` and `?cart=` downloads stop at 64 MB, the limit
  every file CLOADM opens has, counted as the file arrives: a larger one is refused with a message instead of filling
  the browser's memory. The short-link service counts an upload the same way.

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
  mutants of real snapshots of every model, each refused or running inside a time budget. The values checked for range
  are the frame and event times, the CPU's cycle count, the 6803 timer, the SAM's MAME slice clock, a cartridge slot's
  lines, the AY's channels and the Alpha's ROM bank; a point put back onto the running machine, as an undo does, is
  checked on a fresh copy first. Options a file lacks: `js/machines/config.js`, `Machine.checkSnapshot`,
  `Session.snapshotSwitch`; golden fixtures taken on 0.4.2 open in `tests/snapshot-config-defaults.test.js` and
  `tests/link-freeze.test.js`. Speech/Sound Pak snapshots: the card's timer was re-armed from before the CPU's cycle
  count came back; the restored card now keeps the timer the snapshot holds. Disk links: `js/ui/arrival.js`,
  `js/file-share.js`, `js/drives.js`; the browser check's `fileLink` group. Phone chat: `js/ui/claude.js`. Take
  snapshot: `js/ui/command-box.js`, `help/index.html`. `?touch=pad`: `js/config.js`. Model options are now a registry,
  as the models, devices and CPUs are.

- **The PIA's C2 latch, against MAME 0.264.** The PIA's C2 lines are an output latch, not a value read back out of the
  control byte (MAME 0.264's 6821pia.cpp: `control_b_w` loads the latch on every write, bit 3 in set/reset mode and 1
  in strobe mode, whatever bit 5 says). The latch is now kept for all four lines (both PIAs), a port B write or read
  moves it as MAME's `port_b_w`/`port_b_r` do, and CA2's control write loads it only while CA2 is an output, as
  `control_a_w` does. A CA1 edge, with CA2 an output in strobe mode, the CRA3 restore bit clear and the latch at 0,
  sets the latch to 1 (`ca1_w` :915-917; CB1 has no such branch); PIA0's CA1 is HSYNC, so this runs once a line. A
  port A/B read that moves a C2 latch now calls the machine's change hook, as MAME's `port_a_r`/`port_b_r` reach
  their handler. The cassette motor follows CA2's pin, not its latch (`coco.cpp` `pia1_ca2_w`; a CA2 that is an input
  reads high). Nine `cart ...` sound regression hashes moved (listed in the commit). (`js/chips/mc6821.js`,
  `js/machines/cocopia.js`; `tools/mame-diff/sam/cb2-crb.js`, run with `node tools/mame-diff/run.js
  <dragon64|coco|coco3> --cb2-crb` against MAME 0.264: all 35 windows on all three models, plus a CA1-restore window
  that fails without it, 0.0000 on all three; three source-rule tests and a read-moves-`onChange` test.) Machine
  snapshots taken with the reset-default motor on move by the one `deck.motor` boolean, and those goldens are
  re-recorded. The MC-10 has no PIA1 or motor relay, so nothing changes there.

- **Snapshot version 7** adds each PIA's C2 output latch, which the version-6 layout did not save; a version 1 to 6
  file restores it from the saved control byte (what the old build answered from it), so an older file opens at the
  level its machine was left at. `SNAPSHOT_OLDEST` is unchanged. The fixtures that embed the snapshot version are
  re-recorded, and the golden version 7 moment is `tests/fixtures/snapshots/v7-moment.cloadm`
  (`tests/snapshot-freeze.test.js`).

- **The DAC hold, against MAME 0.264.** The level is held while sound is off, as MAME 0.264's `update_sound()` holds
  it; while sound is on it is recomputed for every mux (the DAC, the cassette's bias, the cartridge's bias, or zero),
  as MAME's guard (SNDEN alone) does. Checked against MAME's own recording, window by window (`run.js <machine>
  --snden-hold`: 20 windows, every level exact, spread 0.0000).

- **The Speech/Sound Pak's AY comparison matches MAME again after the sound-hold change.** Holding the DAC's level
  while sound is off made the machine report the cartridge's mux-2 bias at the 6-bit DAC's midpoint (32/63) instead of
  0, as the hardware holds it. The AY audio comparison (`tools/mame-diff/ssc/audio.js`) still centred on 0, so it was
  16,644 LSB (32/63 x 32767) off at every sample and reported `differs` on every model; the SP0256 comparison already
  carried the midpoint conversion. Both now share one helper (`tools/mame-diff/ssc/dac-level.js`), and the three
  models this comparison covers are identical again (0 LSB).

- **The Alpha's AY envelope.** The envelope used the same table as the fixed volumes, which on the AY counts a level-0
  step differently from MAME's envelope table (the two differ by up to half a hundredth of the range at the
  intermediate levels). It now follows MAME 0.264's `m_env_table`, measured against MAME's own recording of a Dragon
  Alpha playing an envelope. (`js/chips/ay8910.js`)

- **Typing.** Key rollover: `js/machines/keyqueue.js`, `js/host/input.js`; `tests/keyboard-rollover.test.js`,
  browser-check group `keyboardRollover`. Long listings and the first key after power-on: `js/machines/typist.js`;
  `tests/typed-listing.test.js`, with our own firmware that stays busy longer after every Enter. Claude's typing and
  `--type` already waited for each key. The `RUN` after `CLOAD`: `js/session.js`; `tests/typed-listing.test.js`.

- **Tape blocks with gaps.** BASIC writes such a file one block at a time: it starts the motor, waits half a second,
  and writes only a short leader of `$55` bytes before the block; reading, it waits the same half second, so on a tape
  the two line up. A .CAS file keeps the bytes but not that silence. Snapshots moved to format version 5 for this.
  (`js/media/cassette.js` `tapeGaps`, `js/media/tape.js`; our own firmware `tools/mame-diff/tape/gapwrite.asm` and
  `gapread.asm`, run against MAME 0.264 by `run-tape.js`; `tests/tape-gapped.test.js`, `tests/state-tape.test.js`)

- **Command line and MCP checks.** `tests/cli-help.test.js` fails if a flag or an error code is left out of `--help`,
  `--describe` or the docs; every parser takes its flags from the same tables (the modes, the steps, `--assemble`'s and
  the servers' options), so a flag cannot be accepted without being listed, and a test adds and removes table rows to
  show it. `tests/host-words.test.js` holds the command line and MCP server to their own words.
  `tests/user-doc-claims.test.js` and `tests/consistency.test.js` hold the docs to the code.

- **Success paths that had only failure tests.** `tests/success-paths.test.js` checks what `insert_disk` (drives 0 and
  1, read back sector by sector by a guest), `set_stop_conditions` with `trace: true`, `--fast-cas`, `--cart`,
  `--tape` and `--assemble --cpu 7000` do when they work. docs/mcp.md and the agent skill say to run one frame after
  the first `insert_disk` before starting a program: plugging in the disk controller restarts the machine on the next
  frame.

- **The ROM self-test is tested.** It had no test of its own, and the page check accepted any count, even nothing
  passed. Now a test runs it on a ROM of ours that shows only `OK` (boot passes, the other seven checks must fail:
  1/8) and on a scripted BASIC (all 11 pass, and each wrong answer fails exactly its own check, as does a BASIC that
  prints BREAK but stays in PMODE 4, or returns to text without printing it), and the page check requires 1/8 with
  each check's verdict. (`tests/selftest.test.js`, `tools/selftest/ok-rom.js`)

- **The regress-cost check no longer reads load as a regression.** `tools/measure-regress-cost.js` times each case by
  its process's CPU time (bash's `times`), not the wall clock, which stretches with whatever else runs; the check's
  delay mutant spends its 2 ms a frame as CPU, not a sleep. Beside a bursty CPU hog on the same two cores, 20 runs
  each: the wall clock gave 4 false alarms, a nine-leg interleaving still 1; CPU time gave none, and missed none (the
  smallest margin 1.84 ms a frame over the 1 ms bar, the zero-delay tree within 0.26 ms of clean). The shell runs in
  the C locale, and a time the tool cannot read fails the run (exit 1, naming it). (`tests/measure-regress-cost.test.js`)

- **Two checks no longer fail on a busy machine, and still catch what they are for.** The measurement tool's delay
  mutant now runs its legs interleaved (clean, delayed, zero, zero, delayed, clean), each case at its fastest over a
  tree's two legs, with the same 2 ms delay and 1 ms bar (none missed in 8 runs under load, against 1 of 8 before). The
  tool prints every point it fits (`point SECONDS NAME`), and its fit uses every pair of points whatever their order.
  The browser check's type-in waits (`basicShare`) are bounded in machine frames instead of 20 s of wall clock, so a
  slow CI shard no longer runs out of time, and a type-in that stalls still fails them.
  (`tools/measure-regress-cost.js`, `tools/browser-check.js`)

=====

## Notes for the reviewer

- **Facts kept, words changed.** Every fact in the stage's [Unreleased] is above, either in a user entry or under
  "For contributors". Merged: the two `.cloadm` naming entries (stage Changed ".cloadmscript" and Fixed "One name for a
  snapshot file") are one entry under Changed; the three Speech/Sound Pak model entries are one user entry plus one
  contributor entry; the PIA latch and CA1/motor entries are two user entries plus one contributor entry.
- **Corrected:** the stage's "A script that loads nothing" said "A `.cloadm` script"; it says `.cloadmscript` here.
- **Left as on the stage, worth a look:** "Snapshots moved to format version 5" in the tape-gaps entry is from an
  earlier change (the format is now version 7); it is under "For contributors" and kept as history.
- The order inside each kind now puts the larger user-visible changes first.
