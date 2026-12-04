# Using CLOADM

[CLOADM](../README.md) › Using CLOADM

How to load programs, tapes, disks and cartridges, the keys, snapshots, sharing and embedding. The site's own [Help page](https://cloadm.dev/help/) has the short version.

## Quick fixes

* **Black screen, or no `OK`:** if BASIC hasn't started 5 seconds after power-on, a box over the screen says why,
  from the ROMs: usually a file CLOADM doesn't recognise (another revision, a damaged copy, or a ROM for
  another machine). **Add ROMs** shows them; **Run without ROMs** runs the machine without them.
* **No `OK` after Reset:** **Reset** keeps memory, as on the real machine, and many games set BASIC's warm-start
  vector so that Reset goes back into them. The box then says a program took over Reset; **Switch off and on**
  gives a clean BASIC.
* **No sound:** browsers only allow sound after a click or a key press. Click the screen, and check **Sound** is
  ticked (Input tab). Sound plays on the browser's audio thread (an AudioWorklet), so a busy page doesn't make it
  crackle: it keeps playing what is already queued (usually 10-80 ms) and then fades to silence until the
  page runs again. It then waits for 40 ms of sound before it fades back in, so it doesn't stutter while it refills. A browser without AudioWorklet, or a copy served over plain `http://` from an address other than
  `localhost`, falls back to the older ScriptProcessorNode, which still plays. So does a browser whose AudioWorklet
  module hasn't loaded within 3 s (seen with Chromium 140 in automated testing): the fallback starts the sound then.
* **A tape won't load:** loading through `CLOAD`/`CLOADM` needs the machine's BASIC ROM; watch the tape counter
  on the cassette card under the screen (**Fast tape loading** speeds it up). Without ROMs, the card's **Load a tape…** puts a
  machine-code tape straight into memory and starts it. An MC-10 tape (`.c10`, `.k7`) needs the MC-10, and CLOADM offers to
  switch.
* **Wrong disk type:** CLOADM tells a DragonDOS disk from an RS-DOS one by its directory track and says which
  machine it is for. `DIR` and the other disk commands need the machine's disk ROM (the DragonDOS or Delta
  cartridge, or Disk BASIC). Without it a disk still goes in, on the disk controller alone, for programs that read
  the disk themselves; the drives under the screen say so, and **Add disk ROM…** (in a drive's menu and in the
  mount's message) opens **Your ROMs** on the disk ROM's card ("Disk drives: DragonDOS or Delta DOS", tagged optional; on a
  CoCo, "Disk BASIC (RS-DOS)").
* **Wrong symbols when typing:** the keyboard has two modes (Input tab). **Translated** types what you type, so
  the shifted symbols follow your PC keyboard (`:` is `:` though your keyboard needs Shift for it and the
  machine does not; the machine's SHIFT follows the character, and your Shift still shifts letters and the
  arrows): `Esc` is BREAK, `Home` is CLEAR, `Backspace` is ←. **Positional**
  sends each key's position instead, so the letters printed on the machine are the ones your fingers find, even
  on an AZERTY keyboard. In translated mode a digit or symbol held before Shift still types that character
  (unshifted), so a game that chords digits or symbols with SHIFT wants positional mode.
* **ROMs gone in a new browser:** ROMs are kept per browser. Use **Save ROM pack…** in the old one and drop the
  file on CLOADM in the new one.

## ROMs

> [!TIP]
> Drop whatever you have onto the page: single files, a folder or a ZIP, with any file names. CLOADM recognises
> each ROM by its contents, puts it in the right socket for every machine it fits, and tells you which ones it
> verified as good dumps.

The BASIC, DOS and character-generator ROMs are copyrighted by their owners (Microsoft, Tandy, Dragon Data and
others). CLOADM doesn't include them, doesn't download them and doesn't fetch them from anywhere on your behalf,
and its tests never use them.

* **Own the machine?** Dumping the ROMs from your own hardware is the cleanest route (an EPROM reader, or a
  program that sends the ROM out of the cassette or serial port). A dump that comes out as one combined file is
  fine: CLOADM splits it.
* **The ROM requirement is said once**, by the Welcome menu's **3 ADD YOUR ROMS FOR BASIC**; elsewhere, **Add ROMs…**
  is a plain button (the header's beside the machine, or the phone's Menu item) that opens Add ROMs. On a first visit the
  side card only asks which computer you had; once you answer or dismiss it, there is no card. The side card comes back
  only when it has something to say: if you keep the ROMs but choose **Run without ROMs** (or the Welcome menu comes up on a
  machine whose ROMs are stored), it reads *Running without your ROMs.*, with a **[Use my ROMs]** button on it, and the
  Welcome menu's option 3 says **USE YOUR ROMS FOR BASIC** rather than asking you to add the ROMs it already has.
* **Looking for the files?** [Where to get ROMs](https://cloadm.dev/roms/) says where the ROM sets XRoar uses are
  kept. That site isn't part of this project, CLOADM never contacts it, and whether you may download from it
  depends on the law where you live and on the copyright holders' terms.
* **Drop the files on the page.** CLOADM checks each one's CRC32 against the ROMs it recognises and keeps it in your
  browser's storage only. CLOADM itself never uploads your ROMs, never puts them in share links and never includes them
  in exported settings. If you use Claude, what it reads from the machine's memory (ROM areas included) is sent to
  Anthropic as part of your conversation. **Save ROM pack…** carries your ROMs to another browser.
* **Choose the files.** Add ROMs' **Choose files…** and **Choose folder…** list the usual dump extensions (`.rom .bin .zip .ccc .dat .a .b
  .0 .1 .2`, and the models' own names such as `.ci24` and `.ic1`) and `application/octet-stream`, never images or video:
  on an iPhone they open the Files app, not the Photo Library or the camera. A dump with a name outside the list is
  still offered through `application/octet-stream`; how an iPhone treats such a file is to be confirmed on a phone;
  until then, drop it on the page or add it from a computer if a phone hides it.
* **See what went where.** **Add ROMs** (**Add ROMs…** in the header, or in a phone's Menu, **Add or see ROMs…** at
  the foot of the machine menu, the ROMs row at the top of Machine settings, **Your ROMs** in Ctrl+K, or key 3 on the
  Welcome menu) shows **Your ROMs**: what each one takes (size and usual
  file names), whether it is required, and what it holds or what you miss without it. It lists what each dropped
  file turned out to be, explains a file that loaded but isn't recognised (with its CRC32 to compare), offers to
  switch to other machines your files set up, and has **Switch on** once BASIC can boot. A file that isn't a ROM image at
  all is said at once, in a toast and on a line under the drop zone ("fake.rom isn't a ROM image, so it wasn't added.";
  for several, "3 files weren't ROM images, so they weren't added. See What you dropped.", which takes you to the list).
  A dropped ROM that couldn't be used (a copy of another in the same drop, say) is said beside the list of sockets.
  Only a machine whose required ROMs are **recognised** dumps is listed as *Also ready to run BASIC*: a file that
  was only *loaded, not a known dump* is kept and tried on its machine, but it is not proof of a working BASIC.

The early CoCo ROMs (`bas10`, `bas11`, `extbas10`) have known bugs, so prefer later revisions. Disk BASIC
(RS-DOS, DragonDOS) lives in the disk cartridge, not the computer; CLOADM recognises those ROMs and keeps
them for the disk cartridges. The Alice 32 and Alice 90 are different machines from the Matra
Alice. Every socket, alias and the CRC32 of every known-good dump are in [roms.md](roms.md).

## Storage

ROMs, the Library and the last few programs you loaded live in browser-private storage
(the Origin Private File System), which survives a reload and needs no permission. A browser without it falls back
to keeping them for the visit, with a download and an import button for the files you want to keep. Several tabs of
CLOADM share the browser's storage (or one chosen folder): what one tab adds or removes (a ROM, a Library item, a
recent program) appears in the others without a reload and nothing one tab stored is lost to another's write; when two
tabs put different ROMs in the same socket, the one put last stays. A delete with Undo leaves the other tabs alone until
its toast ends. On the ROM screen a socket another tab changed while you look says **Changed in another tab**; a ROM
another tab removed or replaced stays in this tab's running machine (the row says so) until you switch it off and on. (Download and open keeps each tab's files apart.) The Library's
**Where your library is kept** changes this: inside this browser, a folder on your computer (File System Access,
Chrome and Edge: ordinary files, and disk writes go straight back to the image file), or download and open. Choosing
another place copies what CLOADM keeps there (the library, disk images, ROMs, recent programs; nothing else in your
folder) and leaves the old copies where they were; it is refused while a stored disk is in a drive (a DriveWire
drive too, including one a NitrOS-9 boot or the guest's create mounted while the move waited). An import, a
rename, a delete or a save already under way when you choose a new place finishes first, and the move copies what
it wrote; one started while the move copies is refused ("The library is being moved: try again once it is done").
An operation that never finishes (a folder whose permission went) does not hold the move for good: after 30 seconds
in all — the drives' last writes and the Library's operations wait together under that one limit — it stops and
your library stays where it was. Which ROM is in
which socket and the ROMs' file names are merged with what the new place already has, so moving back to a folder
keeps the ROMs you set up in the meantime; the recent list is the library's own. The choice is remembered, and so is the folder (its handle in
IndexedDB); if the browser asks for the folder's permission again after a reload, the Library offers **Reconnect the
folder**, and until then what you load is kept in the browser; reconnecting copies what this visit added into the
folder too (only that: what the browser had from earlier visits is not, so nothing deleted from the folder comes back). When a ROM
or program was stored by an older CLOADM in `localStorage`, it is moved into the new storage once, on the first
load, and the old copy is removed. Small settings (the machine, its options and the flags) stay in
`localStorage`.

## What works today

The [README](../README.md#what-works) has the short version of this table.

| | Today | Coming |
|---|---|---|
| **Machine menu** | The 17 models in five sections, each with a line saying what it holds (DRAGON: "Dragon Data's machines and their Spanish and US versions"; COCO; MC-10; CLONES; KITS, which holds the Prológica CP-400); the ✓ / needs ROMs tags once any ROMs are stored (none before: the Welcome menu says what ROMs are for); the footer describes the model under the pointer or the focus ("Codimex CD-6809: a CoCo clone, 1983."; on a phone there is no such line, and a screen reader hears the same words with the item); **Which one is mine? ↗** opens [Help's list of the machines](../help/#machines), what each is and the ROMs it takes | |
| **Cassette** | `.CAS` played as a real 1200/2400 Hz signal through the cassette port, motor relay, fast loading; WAV recordings in; what `CSAVE`/`CSAVEM` write recorded with **Record**, and **Stop and save** puts it in your Library as a `.CAS` named after the first file's name (`CSAVE "HELLO"` saves HELLO.CAS; characters a file name can't take become `_`; no name gives "Recording HH-MM.cas"; a name already there gets " (2)"; several CSAVEs make one tape, and the message says how many files), with **Download** in its message (where the browser keeps nothing, it is downloaded under that name instead), or as `.WAV` (a recording still running when the machine is switched is offered for saving first, the same way); **Eject** beside **Rewind** takes the tape out (a `CLOAD` waiting for it keeps waiting, as on a real machine) and Ctrl+K has **Load a program, tape, disk or cartridge…** (loads and starts it), **Insert a tape without loading…** (for typing `CLOAD` or `CLOADM` yourself), **Rewind the tape** and **Eject the tape** (with no tape in, the last two are listed muted, "No tape in", and choosing one says why instead of running); a power cycle keeps the tape, the cartridge and its disks, as on real hardware; any tape exported as `.WAV` (with the silence and leaders a tape player adds, as the emulated deck plays it); a program built into a tape for a real machine from the command line (`--assemble --format cas|wav`, [the guide](automation.md#a-tape-for-a-real-dragon-or-coco)); one cassette card under the screen: empty, **Load a tape…** (loads and starts the first program on it, as **Open…** does) and **Insert only (I'll type CLOAD)…**; with a tape in, its name ("File 2 of 3" under it on a tape of several files), what the deck is doing in one set of words ("In the deck", "Waiting for Run · 3 blocks" for a link's tape until Run, "Loading · block 2 of 3", "Paused · block 2 of 3" while the machine is paused mid-load, "Loaded and started", "At the end · block 3 of 3", "Read error at block 2", the last as its own row with **Rewind and try again**), a progress bar, **Load** (**Load again** once loaded) **Rewind** **Eject** **Save .WAV** (hidden, not disabled, with no tape; **Save last recording (.WAV)** with no tape once something was recorded) and **Record** ("Recording to a new tape" with no tape in), the deck picture's reels turning while the tape moves (still, where the system asks for reduced motion), and **Deck details** (block, and on a tape of several files which file, counter, motor, fast-forward or real speed; **Fast tape loading**, the Media tab's own setting; **Tape sound**); a tape put in with Insert only says which command loads it and offers **Load** (or **Add ROMs…** for a BASIC tape the machine has no ROMs for); a line on the screen's border while a tape loads (name, the card's words, **Deck**, which brings the card into view); **Tape sound**, the tape heard as a recorder's speaker plays it (on by default; its switch in that line and the Media tab) | the tape signal through the machine's own sound (`AUDIO ON`: MAME 0.264 mixes none in, so neither does CLOADM; Tape sound is how you hear it) |
| **Floppy** | The Dragon DOS cartridge (WD2797), the Premier / Delta cartridge (WD2791) and the RS-DOS cartridge (WD1773), cycle for cycle as MAME has them; VDK, JVC (`.dsk`) and DMK images read and written, including headerless NitrOS-9 / OS-9 `.dsk` images of 18 x 256-byte sectors, whose LSN 0 states the geometry (a 40-track two-sided image used to be read as 80 single-sided, and on the CoCo's drive did not mount at all); 4 drives (the Dragon Alpha's own 2), write-protect; the drives card under the screen: click a drive to insert a file, a disk from your library or a new blank disk (the sizes the disk system uses: 40 or 80 tracks, one or two sides for DragonDOS and Delta; 35 or 40 for Disk BASIC; VDK, JVC or, double-sided, DMK), see its light while it works, write-protect, download it with what was written, eject. A drive whose changes the browser's storage refused is marked "not saved" (Download keeps them). Without a disk ROM a disk still mounts (a drop, **Open…**, the Library, a drive's menu, the `disk=` link, the command line's `--disk`): the disk controller goes in on its own, with nothing in its ROM socket, and the program running keeps running, so a game that drives the controller through its registers ($FF40-$FF4B) reads its level disk on the built-in firmware. The card says "Drives · no disk ROM · disks work for programs that read them directly"; a drive's menu offers **Insert disk…**, **New blank disk**, **From Library…** (and **Eject**) and notes that `DIR` and the other disk commands need DragonDOS or Delta DOS (on a CoCo, Disk BASIC), with **Add disk ROM…**; the cartridge port shows "Dragon disk controller · no disk ROM" (on a CoCo, "CoCo disk controller"), and **Take out** removes it. A disk ROM added afterwards goes in at the next reset or power cycle, and the page says so. Ctrl+K has **Insert a disk…**, **New blank disk** and **Eject disk** (muted, "No disk in", with no disk in). On a phone, a slot holding media comes first under the keyboard panel, so a mounted disk is never below an empty cassette card. Disks are written back to the stored image a sector at a time. The disk ROM is yours, as every ROM; the Alpha needs none; [booting NitrOS-9](#booting-nitros-9) Level 2 on the CoCo 3 from your own 40-track floppy image, with CLOADM's own loader instead of a ROM | Booting NitrOS-9 from 80-track floppies |
| **Cartridges** | ROM cartridges (`.ROM`, `.CCC`, `.DGN`) at `$C000`, autostarting; banked ROM cartridges (up to 128K in 16K pages); the Games Master Cartridge (SN76489A) and the Orchestra-90 (stereo DACs), sound included; the SuperSprite FM+ (its own V9958 screen, chosen in Display > Screen, and YM2413 FM / YM2149 sound) on the Dragon 32, Dragon 64, Dragon 200-E and CoCo 2B; the Multi-Pak with four slots; all as MAME has them on the CoCo 1/2, the CoCo 3 and the Dragons (MAME offers the banked board only on the CoCos). The cartridge port's board menu picks the board, or picks it from the image; its Multi-Pak section fills the four slots and sets the front-panel switch. The Multi-Pak also takes a disk controller (DragonDOS, Delta DOS or Disk BASIC, your ROM) on the Dragon 64 and the CoCo, compared with MAME in slot 4; a slot's board menu offers it, and the drives card uses it. The Speech/Sound Pak is offered as a board on the CoCo 1/2, CoCo 2B, CoCo 3, the Dragon 64, Dragon 32, Dragon 200, Tano Dragon 64, Dragon 200-E and Dragon 64 Plus, the CoCo clones (Dynacom MX-1600, LZ Color64, Codimex CD-6809, Prológica CP-400) and the PAL CoCo 3: its music, and its speech from your own SP0256-AL2 allophone ROM (optional; without it the Pak plays music only). Its instruction lockstep is compared with MAME on every model it is offered on; the AY sound, SP0256 timing and SP0256 sound comparisons cover the CoCo 1/2, 2B, 3 and the Dragon 64, with the AY one also run on the Dragon 32, the MX-1600 and the Dragon 200-E | Speech/Sound Pak: the `$FF7E` sound-activity bit is a stub (always high) |
| **Printer, serial, DriveWire** | Printer (Dragon parallel, CoCo/MC-10 serial), in Settings → Machine: the printout as text with its line count, saved as a `.txt`; the bit-banger and the 6551 ACIA (Dragon 64, 200, 200-E, Tano and 64 Plus) with a terminal or loopback plug; DriveWire 4 over the CoCo's Becker port, served in the browser: drives 0-3 from images in the browser's storage, printing, virtual serial channels to WebSockets; [booting NitrOS-9](#booting-nitros-9) Level 2 on the CoCo 3 from your own DriveWire image, with CLOADM's own loader instead of a ROM; serving a real CoCo over Web Serial (untested on hardware) | the full screens |
| **Games** | 2048 and Minesweeper, written for CLOADM, on every 6809 model with 32K or more, with or without ROMs ([details](#games)); WYRMFIRE, a GPL 3D game for the Dragon 64 with the Freedoom level, or E1M1 of your own DOOM WAD converted in the browser ([details](#wyrmfire)) | |
| **Input** | Keyboard in two modes (translated: the character typed; positional: the physical key), keyboard joystick, gamepads (two joysticks, dead zone), the Tandy and CoCo Max 3 Hi-Res interfaces, the CoCo 3 "The Rat" mouse, mouse as the right joystick; an on-screen keyboard on phones and tablets (split for the thumbs when held sideways), Arrows and a touch joystick (an 8-way D-pad or an analogue stick, FIRE, either port), a pad with an 8-way thumb stick for WYRMFIRE, a tappable welcome menu | |
| **Tools** | Assembler, Debugger (breakpoints, watchpoints, stop conditions, memory changes), snapshots, POKE book; a command line, MCP server and Node API for CI and agents, with watchpoints, stop conditions, the instruction trace, memory diffs, a graphics screen as text, and share links made, read and opened as this page does them, nothing in a link run until it is run ([Automation](automation.md#share-links-from-the-command-line-and-mcp), [MCP](mcp.md)) | Step back (rewind) |
| **The tour** | `?demo=1`: a two-minute loop of what CLOADM does, on a Dragon 64 with the built-in firmware (no ROMs): WYRMFIRE walking its Freedoom level, the CRT and Sharp views, the Debugger stopping WYRMFIRE's main loop and stepping it, the Assembler typing and running a short program, LIZA, Minesweeper and a BASIC listing as a link brings one, each with its caption, then its end card and again from a fresh power-on. `?demo=social`: a thirty-second cut, played once, ending on its card; `record=1` (and `aspect=16:9`) plays it in the record layout. It stores nothing: your settings, Library, ROMs, quick snapshots and Claude key are never read or changed, and no other tab is told anything. Anything that would reach your storage or send something (Add ROMs, the Library, a file, snapshots, Share, every download, settings export and import, Install, DriveWire, Claude, the bug report) first asks "Leave the tour? CLOADM opens normally; the tour's game isn't kept." [Open CLOADM] [Stay]. The first key, tap or Stop tour hands the machine over where it is, with its sound. A share link, `program=`, `app=`, `nitros9=`, `embed=1` and a link's files and ROMs open instead of it. On a phone (700 px wide or less) the Debugger and the Assembler are one column with the caption in a bar at the bottom (one panel at a time where they don't fit), and the emulator's scenes caption on the bezel; without WebGL there is no Display scene; with Reduce motion nothing plays until **Play the 2-minute tour** is pressed, and every change is a cut. | |
| **Links, embedding, offline** | Every setting as a URL parameter (machine, RAM, CPU, a program, tape, cartridge or disk to load, display, input); the Share screen's one **Copy link**: an untouched bundled program gives its page (`cloadm.dev/2048/`), otherwise a short link (`s.cloadm.dev/<id>#<key>`, about 50 characters, sealed in your browser, with a QR code and an optional public preview picture; online, and on your own ROMs or a cartridge too once a check in your browser finds none of their code in the moment), or the long link where a short one can't be made; with a BASIC program in memory, **What to share**: the program (its text only, listed, not run, on a fresh machine for whoever opens it, with where it's from if you say; or as a type-in, typed into BASIC line by line for them; or as a **.CAS / .WAV** tape); from the Debugger's Assembler, **Share…** sends a program as its source (built and run only when they press Run); with LIZA running, the chat as a postcard (only the lines you typed, which LIZA replays for whoever opens it, with a **Replay** card); **Share your program file…** puts the tape, disk, .bin or cartridge image you loaded in a long link, never uploaded, with the files for a real machine on the arrival card; one line saying which link a tap gives, and an orange warning with **Use a short link** for a long link over 2,000 characters; **Link options** (folded): the preview picture switch, the long link, "Always use long links"; **Save a file**: **Picture** (the share card: the true-pixel picture in a CRT monitor with its name and cloadm.dev), **Clip** (6 or 30 seconds, with Stop), **GIF** (6 seconds, looping, the machine's own pixels at 2x) and **Snapshot** (the file); **Copy as text** (Plain text, BBCode or Markdown; it never uploads: the short link once Copy link has made one, else the program's page or the long link); **Copy bug report** (a preview first, never your key or ROMs); the FAQ and About pages; a phone held sideways gets a two-column Share screen; plus the embed code for a blog post; whoever opens a shared moment gets an arrival card (Start from the beginning, Send it back); embed mode with a JavaScript API; works offline once visited; **Install CLOADM…** in the app bar's **More ▾** (behind **Menu** on a phone), runs the browser's own prompt where there is one and shows the steps elsewhere, with a one-time offer once a program has run a minute; settings export and import (never ROMs) | A touch keyboard in embeds |

### Games

2048 and Minesweeper, written for CLOADM: the welcome menu's **5 PLAY A GAME**, which shows NEW GAMES FOR AN OLD MACHINE (1 2048, 2 Minesweeper, 3 WYRMFIRE (Dragon 64), 0 back), `?program=examples/2048.json` or `?program=examples/minesweeper.json`, the Media tab's "Runs without ROMs", or `--load examples/2048.json` on the command line. They draw on the VDG's 128x192 four-colour screen, play their sounds on the DAC and read the keys through the firmware, so they run on every 6809 model with 32K or more (Dragon, CoCo 1/2/3, the clones, the 6309 option); not on a 4K or 16K CoCo (CLOADM says so) or the MC-10 or Alice (6803). 2048: the arrows or W A S D slide the tiles, R starts again. A move is animated: its tiles travel to where they land, the joined squares flash once, then the new tile pops in; a key pressed during the animation ends it at once and is played as the next move. Minesweeper (8x8, ten mines, the first square always safe): the arrows or either joystick (or the keyboard joystick) move the cursor, SPACE or ENTER opens, F flags, R starts again. On a joystick, fire opens on a tap and flags when held 0.4 s, and after a win or a loss fire starts again once you let it go. BREAK (Esc), on the title page too, leaves a game for the welcome menu, which then offers it as its last option. Like LIZA, the colour demo and the menu itself, the games always start on the built-in firmware, without your ROMs, even when you have added them: your ROMs stay stored and untouched, a moment of a game holds none of their code (so it can have a short link that anyone can open), and BASIC comes back from the menu's option 3 (use your ROMs for BASIC) or a reload. Starting one restarts the machine, so a BASIC program in memory is not kept: picking a program from the Programs list asks first ("Starting LIZA restarts the Dragon 64, and the BASIC program in memory (3 lines) will be lost.", with Start LIZA and Cancel), and with your ROMs stored the status line says "LIZA loaded · runs without ROMs; yours are untouched".

Each program has a program page of its own for sharing, with its own preview picture and a Play button: [cloadm.dev/2048/](https://cloadm.dev/2048/), [cloadm.dev/liza/](https://cloadm.dev/liza/) and [cloadm.dev/minesweeper/](https://cloadm.dev/minesweeper/). Opening one goes straight to its start link, `/play/?program=<its card's path>`, and works offline after a first visit to the site.

Sources: `examples/2048.asm`, `examples/minesweeper.asm`, `examples/games.inc`

### WYRMFIRE

[WYRMFIRE](https://github.com/yaniv-golan/wyrmfire) is a 3D game engine for the Dragon 64 that plays a Doom-format
level from a disk, free software under the GNU GPL version 3 or later. CLOADM serves its engine unchanged
(`examples/wyrmfire/`, pinned in `js/wyrmfire/pin.js`) and a level disk made by WYRMFIRE's converter from map E1M1 of
[Freedoom](https://freedoom.github.io) 0.13.0 (BSD 3-Clause); the disk carries the credit and the licence, and **C** on
the title screen shows them (Enter goes on). Start it from **Programs** ("Runs without ROMs":
**WYRMFIRE**, "A 3D game for the Dragon 64"; its licence and credits are in its Details and on its card under the
screen), Ctrl+K's **WYRMFIRE**
(it answers to doom, game, 3d, freedoom), or a link, `?program=examples/wyrmfire/wyrmfire.json`.

* It runs on the Dragon 64 (64K, 6809) without ROMs (Dragon 64 ROMs of yours come back when it ends: at the next
  switch off and on, or switch of machine), with the DragonDOS disk controller in the cartridge port without
  its ROM and the level write-protected in drive 0. A link switches straight away; from the page, with another machine
  or a program running, the switch question asks first ("Switching to Dragon 64 to play WYRMFIRE resets the …"). A disk
  ROM of yours is not used and stays where it is. `?program=examples/wyrmfire/wyrmfire.json` alone opens the Dragon 64
  (its card names it); with `machine=` another model the link's machine opens and the status line says WYRMFIRE runs on
  the Dragon 64 (what a link asks for comes before the card); with `app=claude` the chat opens instead, and the status
  line says so.
* The first time, the engine and the level (about 730 KB) are downloaded before anything changes: a strip under the
  screen says "WYRMFIRE · Getting the game… 42%", with **Cancel**, then "Starting…". Once kept for offline use it starts
  at once. Offline and not yet kept, or a failed download, the strip says so with **Try again**, and the machine is left
  as it was. A tab in the background waits until it is shown.
* Keys: Up and Down move, Left and Right turn, Z and X strafe, Space fires or punches, E opens a door or uses the
  exit, 1 2 3 pick a weapon, D toggles the wall hatching, Enter skips a tune and restarts. On a touch screen it opens on
  **Arrows** (the switch is Keys · Arrows: the game reads the keyboard): a thumb stick that presses the arrow keys in eight
  directions (nothing within its inner fifth), FIRE (Space) and USE (E) as two big buttons, and a row with STRAFE ◀ ▶ (Z
  and X) and WEAPON 1 2 3, beside ENTER and ABC. The stick and each button take their own finger. Sideways the stick is left
  of the screen and the buttons right of it; upright they are under the screen, and a phone suggests once "Turn sideways
  for a bigger view." The choice of Keys or Arrows is kept for WYRMFIRE.
* On a phone held upright, while it plays, the screen takes the page's width (where the height is short the pad's keys
  shrink to 44 px first) and the card under it is one line, "WYRMFIRE · Freedoom level (BSD) · Details" ("your
  <file>" with your own WAD); **Details** opens the whole card as a sheet, closed by ✕, a tap outside it or Esc.
* From the welcome menu: **5 PLAY A GAME**, then **3 WYRMFIRE (DRAGON 64)** on the Dragon and CoCo, or **5 PLAY WYRMFIRE
  (DRAGON 64)** on the MC-10 and Alice. On the Dragon 64 it starts at once; on any other machine CLOADM switches to the
  Dragon 64 without asking (the menu is all that machine had) and says "WYRMFIRE runs on the Dragon 64, so CLOADM switched
  to it." The download, offline and failure cases are the strip's, as above; offline and not yet kept, the menu stays.
* While it plays, the strip shows "WYRMFIRE 0.1.0 · Source ↗ · Level from Freedoom ↗ · Not affiliated with id
  Software", and "While WYRMFIRE runs: no snapshots. With your own WAD, no clips and no Claude screen reads." Snapshots
  are off (the quick-save slots say so); **Share** gives `?program=examples/wyrmfire/wyrmfire.json` ("Opens WYRMFIRE from the start, with the
  Freedoom level."), never the game's state; a screenshot or clip of the Freedoom level carries "-freedoom" in its
  name and "Level: Freedoom (BSD)" (in the PNG's text too). Claude's chat works, and Claude reads the screen and
  memory as it does on any machine: with the Freedoom level loaded nothing is held back.
* **Your own WAD.** Have DOOM (the 1993 game)? **Use your DOOM1.WAD or DOOM.WAD…** in the strip, **Your ROMs → Your
  game files**, or drop a `.wad` anywhere on the page. Your WAD stays in this browser: it's converted here (WYRMFIRE's
  own converter, GPL, in a worker) and never uploaded. Only the converted level and the WAD's file name are kept, in
  Your game files, with **Play** and **Remove**: never the WAD, and never in the Library, the recent list, the carry-on,
  a snapshot, a share link, a drive's Download, `insert_disk` or a settings export. A second tab sees the change.
  What can go wrong is said in the strip and a toast: "That isn't a WAD file.", "That's an add-on. WYRMFIRE needs the
  main game file (DOOM1.WAD or DOOM.WAD).", "This WAD has no E1M1. WYRMFIRE plays the first level of DOOM's episode 1.",
  "Too big to convert here (over 40 MB).", "E1M1 in this WAD is too much for the Dragon's memory. The Freedoom level
  still works.", and "Converted, but this browser can't keep it: it will play now and be gone after reload." Once your
  own WAD's level has run on the machine, until it is switched off and on (taking the disk out, a Reset or loading
  something else does not end it; switching machines or opening a snapshot does), clips and screenshots are off,
  snapshots are off, and Claude (the chat, the side panel, the MCP tools, `registers` and `step` included) and a page
  embedding CLOADM can't read the screen or memory: "Claude can't look at the screen or memory while your own
  WAD is loaded: it's id Software's game data." DOOM is a registered trademark of ZeniMax Media
  Inc. CLOADM and WYRMFIRE are independent projects, not affiliated with or endorsed by id Software, ZeniMax Media or
  Microsoft. References to DOOM describe file compatibility only.

Help → WYRMFIRE also says what it does and doesn't do (E1M1 only; 6.4 pictures a second within a part of the level and
about a second to load the next, measured in CLOADM headless), and offers the Freedoom disk to keep as `.vdk` or `.dsk`
(JVC, 720K) with `WYRMFIRE.BIN`, for a real Dragon 64 with a WD2797 DragonDOS-compatible controller and an 80-track
double-sided drive (untested on real hardware). A level made from your own WAD is never offered for download.
In Share, an option that is off stays listed with its reason beside it.

Sources and licences: `examples/wyrmfire/SOURCE.txt`, `COPYING-GPL-3.0.txt`, `freedoom/COPYING.txt`; Help → WYRMFIRE.


**Speech/Sound Pak wiring.** The Pak is a CoCo cartridge holding three devices: a TMS7040 ("PIC") microcontroller running its own firmware, a GI SP0256 speech chip, and an AY-3-8913 sound chip. The 6809 never talks to the SP0256 directly: it writes a byte at `$FF7E` and interrupts the TMS7040, whose ports drive the speech chip and the AY. In MAME's `src/devices/bus/coco/coco_ssc.cpp` the SP0256 sits on the TMS7040's port C control lines (ALD on `C_ALD`, speech-ROM clock and chip selects alongside) and the TMS7040's port D is the data bus; the SP0256's `LRQ` and `SBY` come back to the host through the status read at `$FF7E` (`0x40` is `sby_r()`, `0x20` the sound-activity circuit, `0x80` the TMS7000 busy flag), and `$FF7D` bit 0 resets the speech chip along with the PIC and the AY. Port C bit 3 (`0x08`) does two jobs: it is the static RAM's read/write line and the AY-3-8913's `BDIR`, separated by the chip-select bits 4 and 6, which the firmware never asserts together. Our `js/chips/sp0256.js` models the speech chip itself, and the cartridge needs the TMS7040 core as well. At run time the Pak's two ROMs (the TMS7040's internal ROM and the SP0256-AL2's allophone data) are supplied by the user, like BASIC and DOS. For verification the project uses its own TMS7040 firmware and its own SP0256 programs (built by `tools/mame-diff/ssc/sp0256-asm.js`), never the real dumps, and runs MAME through its checksum-mismatch path as for the other diagnostic firmware.

## Booting NitrOS-9

[NitrOS-9](https://www.nitros9.org/) is the multitasking OS-9 operating system for the 6809 and 6309. On the
CoCo 3 CLOADM boots it from your own disk image, over DriveWire or from the floppy drive, and needs no ROM at all:
its own loaders (`js/machines/nitros9.js`, written for this project) take the place of the CoCo 3's internal ROM,
read the boot track from drive 0 and start it, as Disk BASIC's `DOS` command does.

1. **Get the image.** CLOADM doesn't include or download NitrOS-9. The disk images are **not** on the project's
   GitHub releases page (a release there has only the "Source code" archives); they are the v3.3.0 files on
   [its SourceForge page](https://sourceforge.net/projects/nitros9/files/releases/v3.3.0/) (that page shows a
   "this project can be found here" banner pointing to GitHub, but the disk
   images are only on SourceForge). Download
   `nos96809l2v030300coco3.zip` for the 6809, or `nos96309l2v030300coco3.zip` for the HD6309, and unzip it. Of the
   `.dsk` files inside, take **`nos96809l2v030300coco3_becker.dsk`** (or `nos96309l2v030300coco3_becker.dsk`) to boot
   over DriveWire, or **`..._40d_1.dsk`** (Disk 1 of the 40-track floppy set) to boot from the floppy drive. The
   other files (`_80d`, `_arduino`, `_cocosdc`, `_dw`, `_headless`, `_50hz`) are for other hardware, or are refused.
2. **Boot it.** Pick the CoCo 3, then under the screen **NitrOS-9 · Add image…** and choose the file: it goes into
   your library (a DriveWire image with the DriveWire images, a floppy with the disks) and boots at once. Next time
   pick it in the list and press **Boot NitrOS-9**. Dropping the file on the page (or **Open…**) offers **Boot
   NitrOS-9** too, from any machine.
3. You land at NitrOS-9's shell, `{Term|02}/DD:`. The floppy's startup first asks for the time (`Time ?`): press
   Enter, or type it as `yyyy/mm/dd hh:mm:ss`. Then type `dir`, `mdir`, `free`… **Reset** and **Switch off and on**
   boot it again; **Back to BASIC** puts the machine's own ROMs back (so does choosing another machine).

What it does to the machine: for the 6309 build it switches the CPU to the HD6309 (the 6809 build runs on either);
RAM stays as it is (128K or 512K). A DriveWire image goes in DriveWire drive 0 with the Becker port turned on. A
floppy goes in drive 0 of the CoCo disk controller (Disk BASIC's WD1773 cartridge): the one in the cartridge port, or
one plugged in without a ROM (the loader drives it; Disk BASIC is never needed), which Back to BASIC takes out again.
What NitrOS-9 writes goes into the image in your library, as with any DriveWire drive or floppy.

Images it refuses, and says why: a file that isn't an OS-9 disk; a NitrOS-9 disk without a boot track (Disk 2 of
the floppy set); the 80-track floppies (`_80d`), as the CoCo's drives here have 40 tracks; the bit-banger, Arduino
and CoCo SDC builds (`_dw`, `_arduino`, `_cocosdc`), which talk to other hardware; and the headless builds
(`_becker_headless`), whose console is a DriveWire terminal rather than the screen. A floppy boot through a
Multi-Pak is refused (take it out first). NitrOS-9 boots on the NTSC CoCo 3 only; on another machine CLOADM says so.

**Links.** `?nitros9=1` opens the CoCo 3 and boots NitrOS-9 from the image in your library (the one in DriveWire
drive 0, else the one in floppy drive 0, else one for the link's CPU); `?nitros9=NAME` boots that image. The link
never holds the image, so whoever opens it needs their own; without one CLOADM says where to get it. **Share** while
NitrOS-9 runs gives such a link: a NitrOS-9 moment is never put in a link as a snapshot, because its memory is your
copy of NitrOS-9. Snapshots you keep (Snapshot 1–3, a `.cloadm` file) work as usual; a DriveWire one reopens with
whatever image is in DriveWire drive 0 then.

**What is verified** ([details](verification.md#nitros-9-boot-test)):

* **DriveWire:** the official v3.3.0 Level 2 CoCo 3 `_becker.dsk` images, 6809 and 6309, boot to the shell and list
  the root with `dir`: in Node, with every DriveWire transaction (but the clock's) identical to MAME 0.264 running the
  same image and loader at 512K; through the Session at 512K and 128K; and in the real page in Chromium, `dir` typed
  on the keyboard.
* **Floppy:** the v3.3.0 `_40d_1.dsk` images, 6809 and 6309, boot to the shell, take Return at the time prompt and
  list the root with `dir`: in Node at 512K, with every write to the disk controller's registers identical, in order,
  to MAME 0.264 running the same image and loader; through the Session at 512K and 128K (at 128K the 6809 build's
  startup skips the time prompt, as it does in MAME); and in the real page, Return and `dir` typed on the keyboard.
  The floppy loader itself runs in instruction lockstep with MAME on both CPUs, and the controller's HALT and NMI
  during halted sector reads at both CPU rates are compared with MAME instruction for instruction (the fix this
  needed is in [verification.md](verification.md#nitros-9-boot-test)).
* **Not tested:** other NitrOS-9 versions and other OS-9 boot disks; the `_40d_1_50hz` floppies (they boot, but they
  are PAL builds and their clock runs fast on the NTSC CoCo 3); 128K against MAME.

## Loading programs

* **`.BIN`**: DragonDOS binaries (9-byte `$55 … $AA` header) and segmented DECB-style binaries. The emulator writes them into RAM and jumps to the exec address. DragonDOS BASIC files are loaded and `RUN`. A DragonDOS file loads the number of bytes its header gives: bytes after them (a file padded out to a block) are ignored, as XRoar ignores them, and a file shorter than its header says is not loaded at all (stricter than XRoar, which loads what it reads); CLOADM says how many bytes it lacks ("a DragonDOS binary 1 byte shorter than its header says"). On a disk, a cut-short binary that the built-in firmware would start (the first machine-code file) means the disk starts nothing, not the next binary, and sharing it or making a link of it says why.
* **`.CAS`**: tape images. With ROMs loaded, the emulator restarts the machine (as if you had just switched it on: memory is cleared, the tape and any cartridge stay; the message says "Loading HELLO through BASIC (CLOAD). The machine was switched off and on first."; with a BASIC program in memory it asks first, **Load anyway** or **Cancel**, as the program would be lost; a BASIC tape loaded into memory directly over a program asks too: "Loading HELLO replaces the BASIC program in memory (12 lines)."), plays the tape through the cassette port and types `CLOAD`, then `RUN` once the tape has played to the program's end-of-file block and stopped (its keys go in as BASIC reads the keyboard again; never while the motor rests between the blocks of a listing saved as text, which BASIC stores as it goes; no `RUN` if the tape stops before the end), or `CLOADM`, then `EXEC` on a line of its own once the tape has stopped and BASIC is back at its prompt. A tape that starts itself is left alone: nothing is typed once its program is running. If the machine is running without ROMs because you chose so (the welcome menu, LIZA, the colour demo, **Run without ROMs**) and its ROMs are stored, the tape uses them again (the message starts "Using your ROMs again"); without stored ROMs, or if they don't start BASIC, a machine-code tape goes straight into memory, as before. The tape is played as a recording sounds: with silence around each namefile block and a full leader in front of the blocks BASIC looks for after starting the motor, even where the `.CAS` file has shortened them, so multi-part and autorun loaders work. Tick *Load tapes into memory directly (skip BASIC's CLOAD)* (Media tab) to skip BASIC's `CLOAD`: for **Open…**, drops and the Library when BASIC is running, a machine-code tape then goes straight into memory and starts ("ESCAPE loaded and started.", the addresses under **Details**), and a BASIC program goes into memory ready for `RUN` ("HELLO loaded. Type RUN to start it."). Only machine code and tokenised BASIC are loaded that way: an ASCII BASIC listing always goes through `CLOAD` (it needs the ROMs), and a DATA file is only put in the deck for the program that reads it. The cassette card's **Insert only (I'll type CLOAD)…** only puts a tape in the deck: its message names the command the first file needs ("ESCAPE is a machine-code tape: type CLOADM, or press Load."; without BASIC, "ESCAPE is in the deck. Without BASIC there's no CLOADM to type: press Load."; a BASIC tape whose stored ROMs can run it, "HELLO is a BASIC tape: press Load to run it through BASIC."; a BASIC tape with no ROMs, "HELLO is a BASIC tape, and BASIC needs the Dragon 32 ROMs." with **Add ROMs…**; a data file, "SCORES is a data file. It's in the deck for the program that reads it."), and **Load** loads and starts it as **Open…** or a drop on the screen does.
* **`.WAV`**: tape recordings (8, 16, 24 or 32-bit, mono or stereo, any sample rate). They are decoded to `.CAS` bytes and then load like a `.CAS`.
* **`.ROM` / `.DGN` / `.CCC`**: cartridges mapped at `$C000`, which autostart. Up to 16K goes on a Program Pak, more
  (up to 128K) on a banked board, and the Orchestra-90's own ROM on an Orchestra-90; the board menu in the cartridge
  port overrides the choice (Program Pak, Banked ROM, Games Master, Orchestra-90). The port's Multi-Pak section takes an
  image and a board for each of the four slots and the front-panel switch, and inserts them together; a slot's board
  menu also offers the machine's disk controllers (no image needed: the disk ROM is the one you added), which the drives
  card then uses. A cartridge-sized `.rom` inside a ZIP or folder is reported under "Not ROMs", not loaded — a `.rom`
  is a ROM dump's extension too, and a drop cannot tell a cartridge image from such a dump; open the `.rom` on its
  own to use it as a cartridge.
* **`.BAS` / `.TXT`**: BASIC listings, which are typed in (each key waits until BASIC has read the one before, however
  long it takes to store a line in a long program, so no line loses its start). Typing waits for as long as the machine
  is not reading the keyboard; a program that never reads it holds the rest of the typing back, and **Reset**, a power
  cycle or loading something else ends typing that is waiting.
* **A program that needs BASIC, without its ROM.** Most programs call BASIC's ROM for something (clearing the screen,
  printing a number). Without the ROMs, CLOADM's built-in firmware has only the routines that read the keyboard and
  print (POLCAT and CHROUT), so such a call returns at once with nothing done and the screen fills with junk. The first
  time a program you loaded calls BASIC this way, a card at the foot of the screen says so: "*file* needs the
  *machine*'s BASIC ROM, which isn't added yet.", with **Add ROMs** and **Dismiss** (and, under **Details**, the address
  it called and when). The machine keeps running under it. Once the ROMs are added the card offers **Run *file* again
  with ROMs**, which switches the machine off and on with them and loads the file again (if you dismissed the card, a
  toast offers it instead). It says this once per load, and never for the bundled programs, a cartridge's own code, the
  all-RAM map, a machine that has its ROMs, or while the Debugger has the machine stopped or is stepping it.
* **A program card** (`.json`): a program's description, in the share link's own format (a link card with a
  `catalog`): its file or files, which file each model or CPU gets (its `variants`), whether it runs on CLOADM's
  built-in firmware (`"firmware": "builtin"`: it never needs BASIC) or on the model's own ROMs, the RAM it needs, and
  whether it may be shared as a file. See [Program cards](#program-cards).
* **A memory dump**: a `.bin` that is none of the above, a `.raw`, `.ram`, `.dmp` or `.mem` file, or a file with no
  extension loads as raw data at an address you enter.
* **Any other file** (a photo, a PDF) is not loaded: CLOADM says "*name* isn't a file CLOADM opens.", with the kinds it
  opens under **Details**, and **Load as raw data at an address…** to load it as a memory dump all the same. NitrOS-9
  DriveWire images (`.img`) open from the DriveWire panel, not here.


## Program cards

Every program CLOADM brings (the welcome menu, LIZA, the colour demo, 2048, Minesweeper, WYRMFIRE and the starter game)
has a card beside its file: `examples/liza.json`, `examples/2048.json`, `examples/wyrmfire/wyrmfire.json`. A card is a
share link's card (the format of a link's `card.json`, [docs/automation.md](automation.md#program-cards)) with two
more keys a link never carries: `catalog` (shown in the Programs list or not, shareable as a file or not, the RAM it
needs, what it is played with) and `variants` (one build per model or CPU: LIZA's 6809 build, and the MC-10's and the
Alice's own 6803 builds, which need the 20K RAM option). A program is always loaded **by its card's path**:

* the page: **Programs** (the Media tab's "Runs without ROMs") lists the cards marked for it, each a link,
  `?program=examples/liza.json`, that starts it on the machine in use (a card of one machine, WYRMFIRE's, names its
  own: the Dragon 64). Only the paths of CLOADM's own cards are taken there, never a URL;
* the command line: `--load examples/liza.json` (from any folder: CLOADM's own cards are found where CLOADM is);
  `--describe` lists them;
* the MCP server: `load` with `path: "examples/liza.json"`; its description lists them.

Your own program can have a card too: `game.json` beside `game.bin` is found when `game.bin` is loaded on the
command line or through the MCP server (a sidecar), and a `.json` of yours loads as its card says. A card reaches only files
in its own folder: a file it names with a path (`../x.bin`, `/etc/…`, `sub/x.bin`) is refused. `catalog.id` and
`catalog.runs` are for CLOADM's own programs only (the names links and snapshots use, and the Session's own start):
a card of yours that has them is refused, saying so. What is said
explicitly (the command line's `--machine` and `--option`) comes first, then the card, then what is detected from the
file. The Programs list is written from the cards by `tools/build-examples.js` (`js/program-index.js`), never by hand.

## Library and type-ins

This is how most of us learned: a magazine open beside the keyboard. BASIC listings need the machine's BASIC, so
add your ROMs first; then open the **Library** (in the header), paste a listing into the type-in card and CLOADM
types it in for you at keyboard speed, line by line, with the machine's screen beside it. The Library also keeps
every tape, disk, cartridge and program you load (disk images under `disks/` in the store, where the drives find them:
clicking one mounts it; one in a drive can't be renamed or deleted until it is ejected), so next time it's one click:
click a spine or a tile, or drag it onto the machine's screen in the type-in card. A library kept in a folder on macOS
or Windows treats `GAME.DSK` and `game.dsk` as one file, so CLOADM does too: the two cannot be in two drives at once,
and a name that differs from a stored one only in case is the same name to every guard here. Its **ROMs** chip is there
even in an empty Library, whose ROMs card says so when none are stored. Under the chip (never under **All**) the card
says how many ROMs are stored and which machines use them, with a link to **Your ROMs**, where they are added (a ROM
dropped on the Library goes there too, and its message offers **Open Your ROMs**); below it each stored ROM image has
a tile with its file name, its size, what uses it ("Used by Dragon 64, Tano Dragon 64", or a disk cartridge) and
**Remove**. Remove takes it out of every socket at once, so a reload can't bring it back, and its message ("Removed
d64_1.rom.") offers **Undo** for 8 s, which puts it back in every socket it was in (except one you have put another ROM in since: that one stays, and
the message says so). A machine running that ROM is not
reset: it keeps it until you switch it off and on (the message's second line offers that), and its socket in **Your
ROMs** reads "Removed · still in the running machine".
Its magazine rack links the
archives below. **Select** (beside "Add files…") turns clicks into a selection: load or rename one item (the name is
edited on the item: Enter saves, Esc cancels), download several, or delete them. Delete asks nothing; the items
leave the shelf at once and an Undo toast stays for 8 seconds before they are really removed. Done or Esc goes back to
loading on click. On a phone the actions sit in a bar along the bottom edge.

* *The Rainbow* (1981–1993) and *Hot CoCo* (1983–1986), the American CoCo magazines, at the
  [Color Computer Archive](https://colorcomputerarchive.com/repo/Documents/Magazines/). Their BASIC listings often
  run on a Dragon with small changes.
* Dragon 32 type-in listings at the
  [Centre for Computing History](https://www.computinghistory.org.uk/cgi/archive.pl?platform=Dragon+32&type=Listing),
  including 1983 games from *Popular Computing Weekly*.
* *Dragon User*, [all 69 issues](https://www.os9projects.com/DragonTop/DragonMag/DragonUser/DragonUser.html)
  (May 1983 to January 1989).
* *INPUT*, the 52-part programming course with Dragon 32 versions of its programs, at
  [Retromags](https://www.retromags.com/gallery/category/1043-input/).

## Keys

`Esc` = BREAK, `Home` = CLEAR, `Backspace`/arrows = arrow keys, `Enter` = ENTER. Symbols type what your keyboard
says (translated mode): `:` is `:` and `*` is `*`, whichever of them needs Shift on your keyboard or the machine's.

Typing fast is safe: each key is held long enough for the machine to read it, and in translated mode a key you press
before letting go of the previous one (a letter, digit, symbol, Space, Enter or Clear) reaches the machine on its own,
a moment after the earlier key comes up, since the machines' BASIC can ignore a key pressed while another is down.
That wait lasts up to 12 frames (about 240 ms on a Dragon, 200 ms on a CoCo), enough for a fast typist who lets keys
go late. A key you keep held longer than that still goes down together with the next one, so a game that chords two
letter keys, or a letter and Space, in this mode gets up to those 12 frames of delay on the second key. The arrows (an
arrow held with Space fires at once), Break, Shift and the keyboard joystick are never delayed; positional mode passes
every overlap through as it is, so it suits such a game.

On a Mac keyboard without `Home` or forward `Delete`, CLEAR is `Fn`+`←` (Home) or `Fn`+`Delete`. `Option` and `Cmd`
stay with the Mac (on the CoCo 3, `Option` alone is ALT).

In LIZA, BREAK leaves exactly as typing `BYE` does (the goodbye, then the welcome menu without ROMs), and CLEAR
clears the screen to the title and a fresh `>` prompt, dropping anything half typed; the conversation goes on.
The MC-10 and Alice have no CLEAR key of their own: on the built-in firmware `Home`, `Delete` or the on-screen CLEAR
still give it. With Micro Color BASIC in, LIZA sees whatever code its keyboard routine returns (not checked here).

The machine gets the keyboard while its screen has focus (click it, or just start typing on a fresh page). Anywhere
else the page keeps the keys: `Tab` moves between controls, `Enter` and `Space` press buttons, arrows move sliders
and `Esc` closes a dialog. `Tab` and `Shift+Tab` never go to the machine, so the screen is never a keyboard trap:
reached by keyboard it shows a ring (CLEAR is `Home` or `Delete`). On a computer one line under the screen says what to
do next: "Click or press a key for sound" until the browser lets the page play sound, then the key hint ("Esc = BREAK ·
Home = CLEAR · Backspace = ←") until your first `Esc` or 30 seconds of typing, then, while the screen has the
focus, "Typing goes to the machine · Tab leaves the screen" until you have pressed `Tab` out of the screen once or typed
into it for 30 seconds (remembered in this browser; it is not a setting). Otherwise the line holds the Ask panel's
example questions (none with Claude features Off). A touch screen shows no line there; the same words sit on the bezel while the screen has focus.

`Esc` answers "no" to a question waiting above the screen (a confirmation, an offer, a snapshot's "needs ROMs")
and closes an open menu (the machine menu, Menu's links on a phone, a drive's menu, Ctrl+K, the touch keys' Menu)
wherever the focus is; a menu gives the focus back to the button that opened it (Ctrl+K to what had it). A menu
also closes when `Tab` leaves it (the machine menu) or on a press outside it, and the focus goes back to its
button unless the press landed on something that takes the focus. Otherwise `Esc` is BREAK while the screen has
focus, and anywhere else it closes the topmost thing that is open: a card above the screen (an offer, a snapshot's
"needs ROMs"), a view (Share, the Library, Add ROMs, the Debugger), then the Claude chat (the Ask panel or the full
screen), and focus goes back to the screen. Screen readers hear Ctrl+K's match count ("3 commands", or "No command
matches. Enter asks Claude.") when the typing pauses, and the Library's "N selected" when the count changes. In the full-screen chat the screen is the chat, and `Esc` there escalates:
while a reply streams it is BREAK and stops the reply; while a line is typed it is BREAK and drops the line; on an
empty, idle prompt it leaves the chat, exactly as **← Emulator** does. With focus on the chat's bar (or anywhere off
the screen) `Esc` returns to the emulator and the reply goes on. Controls that use `Esc` themselves keep it: a rename in the Library cancels, select
mode ends, the Ask panel's drawer rail closes. Each view, and the full-screen chat, adds one entry to the browser's
history, so Back returns to the emulator; one opened from another replaces it (a view opened from the full-screen
chat takes its place; the conversation moves to the side panel, which reopens when you return to the emulator), and one the page was opened on (a link to
`#library`, or a reload on it) closes to the emulator rather than leaving the page. Every "← Emulator" returns to
the emulator, whatever the address (`?app=claude` included) and the history behind it.

On a phone or tablet an on-screen panel appears under the screen; held sideways it is fixed around the screen. Its ← key
(marked DEL) is the machine's backspace, and → follows it.
The **Keys · Arrows · Joystick** switch (named Controls) picks what the panel is. **Arrows** and **Joystick** are one
layout: a D-pad left, SPACE, ENTER, the running program's own keys (Minesweeper's F) and ABC between (ABC shows the keyboard
for one key), and a round button right. Held sideways the D-pad (up to 198 px) is left of the screen, the keys top
right and the round button (up to 150 px) under them; upright they are one row under the screen, the D-pad 156 px and
the round button 112 (where the height is short, 104 and 96, so the screen keeps the page's whole width).

* The D-pad is one surface: where your finger is on it picks one of eight directions (nothing in its middle fifth), and
  sliding the finger changes direction without lifting. Its arms are buttons named Up, Down, Left and Right, in a group
  named "Arrow keys" or "Joystick"; a pressed arm is lighter and sinks.
* **Arrows** holds the arrow keys (a diagonal holds two), and its round button is SPACE.
* **Joystick** (offered when the machine has a joystick port free — not the MC-10 or Alice, not for 2048 or LIZA, which
  never read one, and not in the phone's chat) is a **touch joystick**. Its D-pad pushes all the way (0, 32 or 63 on
  each axis); its round button is **FIRE (joystick button)**, orange, the joystick's button bit, which shares a keyboard
  row line as a real stick's fire button does and on the CoCo 3 raises the keyboard interrupt. Between the keys are
  SPACE, ENTER and ABC. The D-pad and FIRE can be held at once.
* Under the D-pad, **Right joystick · D-pad ▾** opens the joystick's settings: **Port** (Right joystick, most games', or Left
  joystick), **Shape** (D-pad: full push in 8 directions; or Analogue stick: drag as far as you push) and **FIRE on the
  left** (the row mirrored); Done or Esc closes them. They are remembered per program and machine. The analogue stick's zone says "Drag from
  anywhere here": where your finger lands is its centre, about 56 px of travel is full deflection, with the gamepads'
  small dead zone. With a Hi-Res interface or The Rat in the right port, the on-screen joystick is the left one, and a
  toast says so once.
* A gamepad drives the right joystick: while one is connected an on-screen joystick on that port stands down, and the
  toast says "Your gamepad is the right joystick now. Disconnect it to use the on-screen one."
* A program you load that reads the joystick while the panel is on Keys or Arrows gets the toast "This program reads the
  joystick." with **Use the joystick**, once per program; the panel never switches by itself.
* Input tab → **Vibrate when you press the game controls** (on by default): a short buzz as FIRE goes down and as the
  D-pad's direction changes. Android only: iPhone browsers don't let a page vibrate. The controls always show their
  state too.
* A program opens in the mode it is played with: 2048 and Minesweeper on Arrows, WYRMFIRE on Arrows with its thumb
  stick, LIZA, BASIC and anything else on Keys. The switch's choice is remembered per program and machine, and
  `?touch=joystick`, `?touch=pad` (Arrows) or `?touch=keys` sets it for the visit.
* Keys mode: held sideways the keyboard splits for your thumbs, BREAK, CLEAR, the switch and Menu sit under it (on a
  first visit, before a program has run or ROMs are added, **Open…** sits left of BREAK and **Add ROMs…** right of
  Menu). Menu is the same list as upright (below), plus the rows the upright app bar has as buttons: Open…, Ask
  Claude… and Machine… (the machine picker), and **Hide keys** last; the ports and Power say what they hold on a second
  line, as there are no chips. It opens above Menu at the right, 260 px wide, as tall as the window allows, and
  scrolls. `SHIFT` shifts the next key. Input tab → On-screen keyboard: Automatic, Always or Never.
* **Menu**, on a phone either way up, is one list in four groups parted by a thin rule: Programs…, Open…, Ask Claude…,
  Share…; Machine…, Tape, disks and cartridge…, Power…, Add ROMs…, Settings…; Take snapshot, Restore snapshot…;
  Commands…, Library, Debugger, Help, Install CLOADM…, GitHub ↗, Hide keys. A row shows only where what it opens is not
  already on screen: upright, Open…, Ask Claude… and the machine are the app bar's and Hide keys is in Power; the ports
  and Power only where the chips are not shown (a short phone upright, or held sideways), with their state under them;
  Add ROMs… only while the machine has no BASIC (and not while the first visit's Add ROMs… button sits by Menu held
  sideways, nor Open… while its button does); Install CLOADM… only while it is offered; no Ask Claude… with Claude
  features Off (Commands… stays: the box works without its Claude rows); neither in an embed or a page framed in another
  site, and no Share… in an embed. It is one column, never wrapping; it scrolls,
  its bottom fading while there is more below, and it never stops through a row's text. The machine picker opens with
  the machine in use in the middle of the list.
* On a phone held upright the whole panel fits on screen with the browser's toolbars up, the row with ENTER included:
  the strip [Keys · Arrows · Joystick] [BREAK] [CLEAR] [⌄] lies between the screen and the keys, and the screen takes the room
  that is left — the page's whole width with Arrows, Joystick or the keys hidden. **⌄** hides the keys; **⌨** at the bottom
  right brings them back. The app bar is one row: the machine, Open…, Ask Claude and **Menu** (Add ROMs… is in Menu
  while the machine has no BASIC). On a touch screen the hints say "tap a key"
  and "tap BREAK", and the install offer never appears on a phone (Install CLOADM…, in Menu, or in the panel's Menu held sideways, installs).
  On an upright phone Menu's rows, the Programs sheet's and the machine list's grow toward 52 px with the window's
  height (44 px at the least; a phone held sideways keeps them at 44 or its own size), and Menu scrolls inside the
  window rather than run past it.
  A key types when your finger lifts, or once it has rested on the key a moment (so a held key works in
  games); a finger that slides off it first types nothing, so a drag or a scroll that starts on the keyboard never
  presses a key. The keys between the D-pad and the round button work the same way, so held they register after about
  100 ms; the D-pad, the analogue stick and the round button act at once.
  The welcome menu's lines can be tapped (in Joystick mode a tap on the screen never reaches the menu).
  Files can be dropped anywhere on the page, and after the first ROMs are added CLOADM asks the browser to keep
  them, saying if it may not. **Open…** sorts what it is given as a drop does: a ROM image (by its contents or its
  usual name, such as `d64_1.rom`) goes to Your ROMs, never into the cartridge slot, and the rest loads as usual.

The programs that run without ROMs (the Media tab's "Runs without ROMs" on a desktop, **Programs…** on a phone) are one
row each, on every model only the ones it runs, each with the same two lines: its name, and one short line saying what
it is (Welcome menu, "CLOADM's start menu"; LIZA, "An ELIZA-style chat program"; Colour demo, "The machine's colours and
sound"; 2048, "Slide and join the tiles"; Minesweeper, "Find the ten mines"; WYRMFIRE, "A 3D game for the Dragon 64";
Chat with Claude, "Claude, on the machine's screen"), with "on screen now" on the right of the one running.

On a desktop the app bar's links are **Programs…** (the Media tab's programs), **Library** and **More ▾**, which lists
**Debugger**, **Commands…**, **Help**, **GitHub** and **Install CLOADM…** (only while the page can be installed). The
speed is a green dot while the machine runs, its words ("49 fps · 98%") in its tooltip; paused or stopped, the words
show beside it.

## Commands

`Ctrl+K` (`⌘K` on a Mac), or **Commands…** in the app bar's **More ▾** (behind **Menu** on a phone, and in the touch keys' Menu held sideways), opens the
command box. With nothing typed it lists every command by group (Claude, Files, Views, Settings, Machine); `↓` chooses one, `Enter`
runs it; `↓` on the last row goes back to the first, and `↑` before choosing goes to the last. Type to filter, or type
a question for Claude. Typing finds a command by the start of a word of its name first, then by other words it answers
to ("delete rom" finds **Your ROMs**, "guide" finds **Help**, "computer" finds **Switch machine…**), then by a word of
four letters or more with one letter wrong, missing or extra ("rset" finds **Reset**, "setings" the settings); at most
8 commands show, with the matched part highlighted, and **Ask Claude** after them. A model's name finds **Switch to**
that model, which asks first, as the machine menu does; "switch" or "machine" alone finds **Switch machine…**, which
opens the machine menu. **Help** opens this guide's Help page in a new tab. Every command is always listed: one that
doesn't apply now (**Rewind the tape** or **Eject the tape** with no tape in, **Eject disk** with no disk in,
**Switch to** the model you are using) shows why not as its second line ("No tape in", "No disk in", "Running now"),
after the ones that do, and choosing it says why in the box, which stays open and does nothing. Commands run on the
page and are never sent to Claude. The
[Help page](../help/) lists the commands, the shortcuts and what Claude can read and do.

## Display

The Display tab: CRT · composite (composite colour, a WebGL CRT look with curvature, phosphor glow and
scan lines) or Sharp · RGB (the pixels as they are); NTSC artifact phase; integer scaling; 4:3 or fill; remembered.

* **Defaults:** CRT · composite with artifact phase 1 (MAME's default), curvature 35 %, glow 55 %, 4:3, no
  integer scaling. So composite colour is on from the start, and the CoCo 3 starts on its composite monitor's
  palette; Sharp · RGB switches it to the RGB monitor's.
* **Old TV warm-up** (off by default; kept with your settings and in a settings export, never in a link): a one-second
  warm-up when the machine is switched on (the page starting, Switch off and on, a machine switch), drawn over the
  screen in the CRT view: a dot becomes a horizontal line, the line opens to full height over-bright, then the picture
  fades in from 40%. It never plays on a visit from a share link (`#z=`, `#l=`) or a program page (a visit opened with
  `program=` naming a program's card: LIZA's, the games', WYRMFIRE's; the welcome menu's `program=examples/welcome.json`
  still has it), with the arrival
  card up, with the tour (`?demo=1`, `?demo=social`) or `?embed=1`, with your system's Reduce motion or
  Save data, or when the picture ran below 45 fps over the last 2 seconds (at the page's start there are not yet 2
  seconds to measure, so it plays). Keys go to the machine while it plays, and it is never in a share card, GIF or screenshot.
* **Dragon 64 Plus:** the Display tab also picks which of its two screens you see, the Dragon's own (MC6847) or
  the 80-column board's (HD6845S). Claude's `screen_text` reads the one shown: the 80-column screen's text comes
  from the board's video RAM, so Claude can read it even without the character generator ROM, which only draws
  it ([claude.md](claude.md#claude) says what it reads and when it declines). The embed API's `screenText` reads
  the same screen.

## The speed POKEs

`POKE 65495,0` sets the address-dependent rate, `POKE 65497,0` the fast rate, and `POKE 65494,0` / `POKE 65496,0`
go back. Machine settings shows the rate and lights the SAM chip when it changes; the POKEs tab has a
POKE book that types them in, and lights the chip line of the entry that makes the change, however it was typed. Without ROMs, CLOADM carries out typed `POKE address,value` lines.

## Snapshots and sharing

(Ask Claude's restore points are a different thing: kept in memory only while the chat is open, and lost on a
reload, when the chat ends or when you switch machine. See [claude.md](claude.md#claude).)

**Share** in the header takes a snapshot: the machine, its RAM, CPU, chips, the tape in the deck and
the cartridge, and the picture. **Snapshot** (under **Save a file**, its size on the button; **Download snapshot** in
Ctrl+K) saves it as a `.cloadm` file (the command line and the MCP server use the same name); drop the file on the screen
(or pick it with **Open…**) to restore it. **Picture** saves the share card: the picture at the machine's true
pixels in a CRT monitor, the program's or machine's name beside it and "cloadm.dev" on it (1200x630 PNG).

Three quick-save slots (**Snapshot 1–3**) keep a snapshot in this browser: **Take snapshot** and **Restore** on each
slot, in the Media tab (in **Programs…** on a phone). On a phone, **Menu** has **Take snapshot** (into the first empty
slot, else the one taken longest ago; the toast's **Undo** puts back what it held) and **Restore snapshot…** (the slots
list) under **Share…**. Ctrl+K has the same words: **Take snapshot** (into a slot, as Menu's) and **Download
snapshot** (the `.cloadm` file, as the Share screen's). The slots' heading never stands alone: hidden until they are listed, and with all three empty
it says "No snapshots yet. Take one from Menu → Take snapshot."; so does the Library's **Snapshots** filter with none.

A snapshot never contains ROMs, only the CRC of each ROM it ran with. Opening one needs exactly those ROMs in this
browser (or none, if it ran without ROMs); otherwise CLOADM says which ROM it needs and opens the snapshot as
soon as you add it. A snapshot of another model or RAM size asks before switching; a
shared link's moment switches without asking when the machine on screen holds nothing of yours (nothing typed,
loaded or put in it). A link's BASIC program, LIZA postcard or program with its source asks the same way and on the same
test, asked of the machine on screen when the link arrives (one switched to while it was being fetched counts too):
**Switch** holds the focus, so Enter answers the question instead of typing into the machine, and **Cancel** leaves the
machine and your work as they were; a long link goes back into the address, so a reload offers it again. A restored moment is not a
power-on: whatever the program on screen is doing (a game, a program that took over Reset), opening a snapshot
never brings up the "No OK after 5 seconds" box. **Switch off and on** and adding ROMs are power-ons again, with
their box as before; **Reset** keeps RAM and never reports a failed boot - if a program holds BASIC's warm-start
vector it says "A program took over Reset" and offers **Switch off and on**, and otherwise shows no box. Restoring
(Claude's undo included) takes down a box the run it replaced had raised, and no box comes back for the moment put
back: a restored moment is never reported as a failed boot, even one taken on a boot that had failed.

**Switching machine or RAM** asks first and names what comes out: "Switching to Dragon 32 resets the Dragon 64
and takes out the tape GAME.CAS, the cartridge and the disk WORK.VDK in drive 0." Tapes, cartridges and disks from your
Library stay there. A disk that came with a snapshot is not kept: **Save to Library** on the question keeps it
first. DriveWire disks stay mounted. After the switch a message says what was taken out.

A page reads the snapshot versions it knows and says so when a file is newer or older, or was saved by a
pre-release build, whose snapshots it does not read (the format is in [architecture.md](architecture.md#snapshot-format)).
A file saved before a model gained a setting opens all the same, on that setting's power-on value: the file says nothing
about a setting that did not exist, so it cannot have meant anything else. **Snapshots** in the drawer's Media tab keeps three
snapshots in this browser's storage (as `library/snapshots/slot-N.cloadm`, so the Library lists them under
Snapshots); loading one works like opening a snapshot file.

The **Share screen** has one job: send this exact moment to someone. The app bar's **Share** opens it. It starts with
what the link does, as a heading and one sentence: "Share this moment" / "Opens a copy of this Dragon 64 exactly as it is
now, including anything you typed.", and when whoever opens it needs something of their own, the same sentence says so,
once: "They'll need their own Dragon 64 ROMs; yours are left out." (or "the same cartridge (&lt;its file name&gt;)", or
both). Where there is a choice, **What to share** picks what the link holds: this moment or the program in memory, the
chat as a postcard, the program and its source, or an untouched bundled program from the start or this exact moment.

**Send a link** has **Share…** (where the browser has a share sheet; it hands over the link only) and **Copy link**;
Share… is the main button where there is one, otherwise Copy link is. One line under them says which link a tap gives:
"Short link. Stored sealed on cloadm.dev: only people with the link can open it.", "Long link. Everything is inside it;
nothing is uploaded.", "Long link (you're offline). …", "Long link. ROM code is mixed into this moment, so it stays off
our server.", or, for a program page, "Link to the program page." (nothing uploaded). A long link over 2,000 characters gets an orange panel
under that line, "This link is 2,345 characters. Some apps cut long links short.", with **Use a short link**, which makes
a short link for this share only (Always use long links stays as you set it); with no short link to be had there is no
button, and it adds "If it doesn't open for them, send the snapshot file instead." **Link options**, folded, holds the
rest: **Preview picture in chat apps (public)**, the long link with its Copy, **Always use long links**, a program's
source and type-in fields, the made short link's **QR code** and **Delete this link**, and **How short links work**,
which opens Help. The short link a tap made is shown under the link line, with its own Copy.

**Save a file** is on the screen itself: **Picture** (the share card: the picture at true pixels in a CRT monitor, the
program's or machine's name and "cloadm.dev", 1200x630, the same picture a short link's preview shows), **Clip** (6 or 30
seconds of the screen, as **Clip length** beside it says; this browser remembers the choice), **GIF** (6 seconds of the
machine's own pixels at 2x, no CRT look, looping) and **Snapshot (n KB)** (the `.cloadm` file). WYRMFIRE's rules hold for
the GIF as for the picture and the clip: off for your own WAD's level, and "-freedoom" with the level's credit for the
Freedoom level. While a clip records, its button counts down ("Recording… 24 s · Stop") and a tap on it stops and saves
what has been recorded; the status says how long the clip is and its size ("Saved Dragon64-moment.webm: 30 seconds of the
screen, 7.8 MB."; under 1 MB in whole KB, "640 KB"). Clips record at 2 Mbit/s, about 7 to 8 MB for 30 seconds; the GIF
stays 6 seconds whatever the clip's length. Folded below: **Copy as text**, a link with a one-line description, as
**Plain text** (the default: the line, then the link on a line of its own, for Facebook, WhatsApp and email), **BBCode**
(forums) or **Markdown** (GitHub, Discord); the choice is remembered (text only: attach the GIF to show the picture). It
never uploads anything: it carries the short link once Copy link has made one, otherwise an untouched program's page,
otherwise the long link. And **Embed in a web page**: the embed code. After a tap, the field the tap made (the short
link, or the long link) is opened in Link options, scrolled into view and focused.

A moment on your own ROMs or a cartridge has a short link too: on the tap your browser checks the moment against every
ROM stored in it (for every machine, not only this one) and every cartridge in the Library, and takes out the copies of
their code it finds, so the sealed moment holds references to them by CRC in their place ("Checking for ROM code…" on the
button while it takes a while); the sentence then names whose ROMs whoever opens it needs. The server then stores that
sealed moment, with the copies the check found taken out, and the optional public preview picture. What the check does
not catch: an image this browser doesn't hold (even a fragment of one passes); a copy changed every few bytes (no 16-byte
run of it is left); a copy XORed, compressed or otherwise encoded; and a copy spread out more than 4 bytes apart. Every
moment is checked, on your ROMs or not (a program can load a copy of a ROM or cartridge you hold into RAM), and where ROM
code is on the screen itself the link goes without its preview picture, which is public. Where ROM code is mixed into
memory in a way that can't be taken out (a copy spread out one byte in every few), the tap gives the long link, its line
says "Long link. ROM code is mixed into this moment, so it stays off our server.", and nothing is sent. While NitrOS-9 runs
the link starts NitrOS-9 fresh instead (no snapshot file). The long link carries the moment itself, in the fragment after `#z=`, which browsers never send to a server: a
format byte, the packed length and its CRC-32, then deflate of a small header (the machine, its options, what the link
opens) and the snapshot's byte arrays, raw rather than in base64, without the rendered picture, which the machine draws
again on the first frame after it opens. A short link seals exactly those bytes. The format is in
[Link format (0.4.3)](automation.md#link-format-043); saved `.cloadm` files are unchanged, and a link made before
0.4.3 says "This link was made by an older CLOADM, before 0.4.3, and doesn't open any more. Ask the sender for a new
one." The embed builder writes the iframe and script for the machine, program and options you pick.

**One link.** The Share screen offers one **Copy link** (with **Share…** beside it where the browser has a share sheet).
What a tap gives depends on what is on screen:

* **A bundled program nobody has touched since it started** (2048, LIZA, Minesweeper, opened from its page or the menu
  and not yet played) has nothing of its own to send: the tap copies its **program page** (`cloadm.dev/2048/` and so on)
  under the heading "Share 2048": "Opens 2048 from the start on a Dragon 64, for anyone." (a program page never needs
  ROMs); **What to share** offers "This exact moment" instead, and the picture's caption reads "2048 · Dragon 64". The
  program page itself is all that is shared: the tap uploads nothing. Press a key, move the joystick, type a line, load
  something, or let a tool change memory, and it is a moment from then on.
* **Otherwise a short link**, made on the tap: `https://s.cloadm.dev/<id>#<key>`, about 50 characters, copied for you,
  with its field and a QR toggle. It is the moment sealed in your browser (AES-GCM) before it is sent; the key exists
  only in the part of the link after `#`, which browsers never send to a server, so the server stores bytes it cannot read.
  Links don't expire; a link reported for abuse can be removed ("Report this link" on the page the link opens first). Only
  people with the link can open it (Help's "How short links work" says the same). The preview picture (**Preview picture
  in chat apps (public)**, in Link options, on by default) is public:
  anyone with the address can see it, even without the key, and turning the switch off leaves it out. It is also left out when the screen has more colours than the 16-colour preview can hold exactly (the page says so under the link). The server keeps no
  addresses and nothing about who made or opened a link: totals only (links made, opened and removed), at
  s.cloadm.dev/stats/. **Delete this link** removes it (the browser that made it keeps its delete token); copies cached on
  the way may still open for up to a day.
* **The long link where a short one can't be made**: offline, a NitrOS-9 moment or one with your own WAD's level
  loaded, a moment whose memory holds ROM code mixed in so that it can't be taken out, one too large for a short
  link (over its 64 KB sealed), or the short-link server unavailable (a moment on your own ROMs or a cartridge gets a
  short link, as above). The tap copies the long link instead, and the link line says so ("Long link (you're
  offline). …"; the server's unavailability is said under the buttons). A bundled program that has been played keeps the
  moment's short link, and **Link options** adds
  **Link to &lt;program&gt; from the start** for its page. **Copy never leaves you with nothing**: if the browser refuses
  the clipboard, the link is shown selected with "Press Ctrl+C to copy the link".

**A phone held sideways** (a screen at most 420px tall in landscape) gets its own Share layout: the picture on the left
(at most 40% of the width, 30% under 300px of height, with its caption one line under it), and on the right a column that
scrolls on its own: the heading and its sentence, What to share, Send a link (Share…, Copy link, the link line, the
warning), Link options, Save a file, then **Copy as text** and **Embed in a web page**. A desktop and a phone held upright
keep their layout.

**Long links.** **Link options** always holds the long link, with its field and Copy. **Always use long links**,
remembered in this browser, makes Copy link give the long link, and the link line says "Long link. Everything is inside
it; nothing is uploaded." The card under the picture says when the moment was captured, relative to now:
"captured just now", then "3 minutes ago" (hours or days if the screen stays open that long). The picture's caption is
one line, "This moment · &lt;machine&gt;": a
bundled program's page reads "&lt;program&gt; · &lt;machine&gt;" instead. It never wraps, and what gives way is the machine name, which ends in "…" — the prefix is never cut.

A moment the page's guardrails keep out of a link at all switches Copy off, with the reason inline (said once, there,
not also under the picture). A short link is never
offered for a NitrOS-9 moment or one with your own WAD's level loaded: the long link works there (NitrOS-9's boots it from their own image; WYRMFIRE's starts the Freedoom level).

**Share your program.** With a BASIC program in memory, **What to share** offers "This moment" and "The program (N
lines)". The moment stays the default; the program shares its text instead: the heading reads "Share your program", the
sentence "Sends its N lines of BASIC. It opens listed on a fresh Dragon 64, ready to RUN.", the picture is the first lines
LIST shows, in the machine's own font, captioned "What they'll see first · LIST" ("LIST" is never cut: on a narrow column
the prefix gives way), and "This moment" switches back. Copy link makes a short link that
holds only the program's text, sealed in your browser as a moment's is, with no preview picture, and it works with your
own ROMs in (the program carries no ROM code); offline, or with "Always use long links", it gives the long link, which
carries the text. **Save a file** then offers **.bas** (the listing as a text file), **.CAS** and **.WAV** (the program
as a tape, as CSAVE writes it: `NAME.CAS` on a Dragon or CoCo, `NAME.C10` on the MC-10 and Alice, and the WAV a real
machine's cassette port plays; "Name on tape", 8 upper case letters and digits at most, starts as the loaded file's name
or PROGRAM; the note says "For &lt;Dragon|CoCo|MC-10&gt; BASIC: CLOAD it in another emulator, or play the WAV into a
real machine's cassette port."; the command box's "Save program as .CAS/.WAV" opens it; a program holding bytes of your
ROMs is not saved) and **Copy as text** (Plain text: the listing, a blank line, then the link; or the listing in a
`[code]` block or a Markdown code fence, then the link; the same remembered choice as the moment's). A program that can't
be shared as text says "This program can't be shared as text: share the whole moment instead.", with "This moment" one
tap away: one whose
listing is over load_basic's 65536 characters, or one with a byte that would not type back the same (a graphics
character in a string, a control code, lower case outside a string). Whoever opens the link gets a fresh machine of the
same model, the program loaded as Claude's load_basic loads it (nothing is typed) and listed, not run: the arrival card
(below) says "Someone sent you a BASIC program" / "N lines, listed on the screen. It isn't running yet." with **▶ Run**,
which types RUN; it goes then, or at the first key (a short link's has Report this link). Without that machine's BASIC
ROM, it says "N lines. To run it, this &lt;machine&gt; needs its BASIC ROM; here is the listing meanwhile." with the
listing as text, **Add ROMs…** and **Copy the listing**; once the ROMs are added, the program loads and is listed by
itself. The link's
format: [Share links](automation.md#share-links-what-each-one-holds).

**Type-ins.** In program mode, in **Link options**, **Where it's from (optional)** (for example "Dragon User, June 1983,
p. 34"; at most 80 characters, plain letters, digits and punctuation: anything else says "Use plain letters, digits and
punctuation." and Copy link waits until it is fixed) and **Open it as a type-in, typed line by line** go into the
link. A type-in is not loaded for whoever opens it: BASIC waits at its prompt, and the card says "A type-in from
&lt;source&gt;" ("A type-in, sent to you" with no source) / "N lines, ready to be typed in for you, line by line, as from
the magazine." with **Type it in** and **All at once**. Type
it in types the program into BASIC a line at a time, each key held until BASIC has read it and each line once BASIC is ready for it, at most 25 characters a
second (through the keyboard, as you would; a BASIC on its keyboard takes about 10 a second), saying "Typing line i of
N… A key on the machine types the rest at once."; a key on the machine (on a phone, an on-screen key; a gamepad too),
or All at once, types the rest as fast as BASIC takes it, and that key is not typed itself. If BASIC stops reading
the keyboard meanwhile (five or six seconds without taking a key), All at once gives up and the card goes: nothing
more is typed. After a line's Enter, BASIC that does not read the keyboard again within those five or six seconds ends it too,
typing or skipping. Loading a tape, a disk or a program while it types ends the type-in the same way (one that is
refused, a file CLOADM can't open, changes nothing). Then "All N lines are in." ("The line is in." for one) with
**▶ Run**, which types RUN; the card goes then, or at your first key. A program shared with a source but not as a
type-in arrives listed as before, its card saying "Someone sent you a BASIC program from &lt;source&gt;". The source is
only ever shown as text. A link with either or neither opens in CLOADM 0.4.3 or later: the source is `about.credit` and
a type-in is `type` in the link ([Link format (0.4.3)](automation.md#link-format-043)), and a page from before 0.4.3
says the link was made by a newer CLOADM. A type-in needs the machine's BASIC
ROM, as any shared program does.

**Share your program and its source.** In the Debugger's Assembler, **Share…** comes on once the source has assembled
(Assemble &amp; run, or Save .BIN) and opens the Share screen on "Share your program and its source": the picture is the
program's screen if you ran it, else its first lines; the caption says "&lt;name&gt; · N lines of 6809 source"; the
sentence says "They get &lt;name&gt; (N lines) and build it themselves. Nothing runs until they press Run." The link holds only the source
(64 KB at most), its name, the machine and what it builds to, never the built program; too large for a short link, it is
the long link. A build that holds bytes of your ROMs is not shared ("Not shared: the built program contains bytes of
your ROMs."). Whoever opens it gets a fresh machine of the same model with the source in the Assembler and a card:
"Someone sent you a program with its source" / "&lt;name&gt;, N lines, is open in the Assembler. Nothing runs until you
press Run." with **▶ Run** and **Show source**. Nothing runs until Run, which builds it and starts it only if it builds
to exactly what yours did (INCLUDE reads only CLOADM's own examples); otherwise the card says "&lt;name&gt; builds
differently in this version of CLOADM, so it can't run here. You can still read it." with Show source.

**Share your program file.** When the last thing you loaded on this machine was a file of your own (a tape, a disk, a
.bin or a cartridge image, opened or dropped from your device) and it is still in its drive or port, **Send a link**
offers **Share your program file…** (on the Dragons and the CoCos). Its sheet starts with the rights line, "Only share
programs you have the right to share: your own, or ones whose author lets them be passed on." (for a cartridge: "Only
share cartridges you have the right to share: your own, or ones whose author lets them be passed on. Never a commercial
cartridge."), then the file (its name, tape, disk, program or cartridge, its size and the machine), **Start it when they
press Run** (on; only when you run it on your ROMs: on the built-in firmware, and for a cartridge, Run always starts it, as
there is no BASIC there to type CLOADM into) and **Copy program link**. On the built-in firmware a disk is offered only
when it holds a program to start. The file lives in the link's fragment (after `#`), which browsers never send
to a server: the file is never uploaded, and it is always a long link (the line under the button says "Long link (N
characters). The file is inside it; nothing is uploaded."). A file that would make a link of over 64 KB
packed (about 87,000 characters) gets none: "This file makes a link of N characters, too long for most posts. Share the
file itself instead." The link opens on your machine and your BASIC: the built-in firmware, or, if you ran it on your
ROMs, the recipient's own ROMs ("It runs on Microsoft BASIC, so it needs the &lt;machine&gt; ROMs. Add them once and it
opens here." with **Add ROMs…** and **Not now**; adding them never starts it by itself). Whoever opens it gets a fresh
machine with the file placed and nothing running until **▶ Run**: "Someone sent you &lt;NAME&gt;, a tape" / "It's in the
tape deck, not started. Press Run to load and start it." (a disk: "It's in drive 1 for this visit only. It isn't added to
your Library.", drive 0 on a CoCo, as RS-DOS numbers it; a program: "It's loaded at $XXXX, not started."; a cartridge:
"It's in the cartridge port, not started."). Run starts it on the built-in firmware, or on your ROMs types what loads and
runs it; if you turned the switch off, Run types only the load (CLOAD or CLOADM, EXEC for a program) and, for a disk,
lists it (**List the disk** types DIR); a tape's card then says "It's in the tape deck, not started. Press Run to load it."
Until Run, the tape's line on the screen's border and the cassette card say "Waiting for Run · 3 blocks" (motor off),
and nothing announces it playing. The card goes on Run. A link's disk goes into its drive from memory: it is never
written to the recipient's Library, and what the program writes changes only that copy. A disk with no disk ROM here says
"It runs on DragonDOS, so it needs the DragonDOS ROM. Add it once and it opens here." (on a CoCo: Disk BASIC (RS-DOS),
the Disk BASIC ROM), and with the machine's ROMs missing too "...so it needs the &lt;machine&gt; ROMs and the DragonDOS
ROM."; one **Add ROMs…** opens the ROM screen at the first one missing. On the built-in firmware, Run on a disk runs the
first machine-code file in its directory, read off the disk (no disk ROM needed). The card's last line, "For a real
Dragon:" (or CoCo:), makes the files for a real machine from the link: **.CAS** and **.WAV** for a tape, **.VDK** and
**.DSK** for a disk, **.CAS**, **.WAV** and **.VDK** (DragonDOS) or **.DSK** (RS-DOS) for a program, **.ROM** for a
cartridge. The link's format: [Share
links](automation.md#share-links-what-each-one-holds).

**Send a postcard from LIZA.** While LIZA runs and you have typed at least one line to it, **What to share** offers
"This moment" and "The chat as a postcard". The postcard holds only the lines you typed (no
picture, no memory, nothing of your machine): LIZA always answers the same lines the same way when it starts afresh, so
whoever opens it sees your chat replayed. Its heading says "Send a postcard from LIZA" and its sentence "Replays your N
lines and LIZA's answers. Anyone with the link can read them."; a postcard holds 20 lines, so a longer chat says "Postcards
hold 20 lines: this one starts at your line M." (and LIZA, starting at that line, may answer differently from the chat
you had: the picture shows what they will see). The picture is the postcard replayed, and **Picture** saves it as
`liza-postcard.png`. **Copy postcard link** (on a phone, **Share postcard…**, then **Copy link**) follows the same rules
as every link: a short link made on the tap, sealed in your browser, else the long link. After you type BYE (or press
BREAK), the line under the screen offers "Send this chat as a postcard…" once (a toast on a phone). Never for the Claude
chat. Whoever opens it gets LIZA, started afresh on the same model, and a card: "A postcard from LIZA" / "Someone's chat
with LIZA, N lines. Watch it again, then carry on the conversation." with **Replay** (your lines typed at about 25
characters a second, LIZA answering each) and **Skip to the end**; any key during the replay skips to the end, and then
the card says "Your turn: type to LIZA." until their first key. No
ROMs are needed on either side.

Someone who opens a shared moment that runs without ROMs arrives on that moment, not on the setup: **Add ROMs…** stays out
of the way while they look at it, and comes back once they leave it (**Reset** back to the menu, **Switch off and on**,
or another machine).

**The arrival card.** What a link brought is said on one card, beside the screen and never over it: under the screen
on a phone, above it on a larger window, and left of it on a phone held sideways (the screen moves to the right edge; the
on-screen keys give way while a link waits for Run; a card with nothing to press, such as a postcard's "Your turn:
type to LIZA.", is one line above the screen instead, over no key, and a short link's **Report this link** is then in
the keys' **Menu**). A screen reader hears each card as it changes; the focus stays on the
machine. A headline says what arrived and that someone sent it, one sentence says its
state, and one green button (first) does the thing to do, **▶ Run** wherever something can start; a short link's card
has **Report this link** on its last line. A link that can't open says why on the same card in orange, with one button:
"This link didn't arrive whole" (cut short on the way: "The app it came through cut it short, so part of it is missing.
Ask the sender for a short link, or to send the file instead."; damaged: its own sentence), "This short link no longer works", "This link was made
by a newer CLOADM" (**Reload**) or "...by an older CLOADM".

Whoever opens a shared moment (a long or a short link) finds it paused on its last frame, a PAUSED mark in the screen's
corner, and the card: "Someone sent you a Dragon 64" ("Someone sent you 2048 on a Dragon 64" for a bundled program's) /
"It's paused exactly where they left it. It's your copy: nothing you do here changes theirs." with **▶ Run** and **Start
from the beginning** (the program the moment is of, 2048, LIZA, Minesweeper, from its beginning, or the same machine
switched off and on). Nothing runs or plays until Run (a key on the machine doesn't start it), the rule for every link:
nothing a link holds runs, types or plays before Run, and a page address that carries a share link never fetches the
files or ROMs its query names (`load=`, `rom=` and the rest are refused beside `#z=` or `#l=`). Run starts the sound too,
and the card goes; a load or a machine switch takes it down at any time. A moment made on ROMs this browser doesn't have
says "It was made with the Dragon 64's BASIC, so it needs the Dragon 64 ROMs. Add them once and it opens here, paused where
they left it." with **Add ROMs…** and **Not now** (or **Use the Dragon 64 without ROMs** from another machine), and
**What are ROMs?**. A program page (`cloadm.dev/2048/`) opens the program, not a moment, so it has no card. Opening a
snapshot file or a slot says so on a toast with **Start over**, which does the same as Start from the beginning.

Pasted in a chat or a post, a link to cloadm.dev shows a preview: the welcome menu in a monitor, the name and one line
(`img/og.png`, made by `tools/capture-og.js` from the welcome program with no ROMs).

A shared moment holds no byte of a ROM or a cartridge (`Session.shareFile`, `js/media/romrefs.js`), even when it ran
on your own ROMs. It names them by CRC: the machine's ROMs, the cartridge's image, a disk controller's disk ROM. Every
copy of their code in memory travels as a reference (which image, where in it, how long) with the bytes left out.
BASIC copies itself into RAM on the Dragon 64 in its 64K mode and on the CoCo 3; a program can copy any ROM, print it
or send it down a DriveWire channel, so the printout and DriveWire's buffers and queues are scanned too, and a tape
being recorded is left out of the link (its pulse timings could carry anything). Before a
link is made, CLOADM checks that no 16-byte run of any of those images is left in it (a run of one repeated byte
aside), and it refuses to make one otherwise. The person opening the link needs their own copies of the same
versions: with them the moment opens exactly, rebuilt from their images; without them the card says which ROMs (or
which cartridge, by size and CRC) to add, and the moment opens once they are in; another version of a ROM is refused
with both CRCs, never loaded. A moment on the built-in firmware needs nothing. Shared links are much shorter with
ROMs in use: a Dragon 64 whose memory holds BASIC's 16K copy of itself shares in about 3 KB instead of about 21 KB.
The references ride in the snapshot's `share` field, which only shared moments have. Snapshots you keep (the Snapshots panel and its slots) stay complete: they never leave your browser.

## Compatibility

What keeps working from one CLOADM version to the next, and what changed in 0.4.3.

**Snapshot files keep opening.** A snapshot file (`.cloadm`) or quick-save slot from any CLOADM version opens in
this one and in every later one, including one taken on a model that has since gained an option (such as the
Speech/Sound Pak): the option is taken as it was before it existed. A damaged snapshot is refused with the field named,
and the machine in use is kept. Keep your snapshot files: they are how a moment (a copy of the running machine, as it is
now) moves from one version to the next.

**Share links from 0.4.3 on keep opening.** Every link made in 0.4.3 or later (long `#z=` links and short
`s.cloadm.dev` links) opens in every later version. A link made by a newer CLOADM than the page says so: reload the
page, or update the command-line tool or plugin.

**Breaking change: share links made before 0.4.3 no longer open.** That is every long or short link made by 0.4.2 or
earlier. The page says "This link was made by an older CLOADM" and "It's from before 0.4.3, and doesn't open any
more. Ask the sender for a new one." The moments in those links are not converted: to share one again, open it from
its snapshot file (or load the program again) and press **Copy link**. An older page or plugin can no longer make
short links; it is told to update CLOADM.

**Command line and MCP server (0.4.3).**

* A script of steps for `--script` is a `.cloadmscript` file; `.cloadm` is only ever a snapshot. `--script` refuses a
  snapshot (by its name or by what it holds) with exit code 3 (`bad-media`) and says to open it with
  `--load-snapshot`. Rename your scripts.
* The MCP tools `save_snapshot` and `restore_snapshot` take names ending `.cloadm` (they took `.cloadm-state`).
  Another name is `bad-argument`. The contents are the same, so renaming the file is all it needs.
* An option, tool or resource named `constructor`, `__proto__` or `toString` is an unknown name: on the command line a
  usage error (exit 2), not an internal error (exit 4).
* Renamed: the MCP tool `press_keys` is `hold`, and the command line's `--set-register` is `--set-registers`.
  `set_stop_conditions`' `trace` is a number of instructions (0 to 1024), not `true` or `false`.
* Addresses: bare digits are decimal everywhere (the MCP server read `"3000"` as hex; it is 3000 now), and hex digits
  with no prefix (`"C000"`) are refused: write `$C000` or `0xC000`.
* `--wait-for text:` is a plain substring, not a regular expression (`\n` in it is a newline).
* `--save-snapshot` takes only a name ending `.cloadm` (exit 2 otherwise) and writes over an existing file only if it
  is a snapshot (exit 3).
* Error codes: a file a step or tool does not take is `bad-media` on both surfaces (`--load`, `--disk`, `load` and
  `insert_disk` said `rejected`); an unknown MCP tool is `unknown-tool` (it was `bad-argument`); a register value too
  wide, or a register the CPU lacks, is exit 2 on the command line (a missing register was exit 3).
* `boot` on the built-in firmware, and the command line's machine, run the firmware's first two frames before your
  program, so a frame count includes them.

## Settings

Machine tab → **Settings file** → **Export…** saves your settings (machines and their options, display,
the choices you made) as `cloadm-settings.json`; **Import…** in another browser takes them up. ROMs and stored
programs are never in that file, and are ignored if someone adds them.

## Links and embedding

Every link CLOADM writes opens `/play/`. `js/config.js` reads and checks these parameters; a value a machine
doesn't have is reported in a message (with Details) and the rest of the link still applies.

| Parameter | Values | |
|---|---|---|
| `machine` | `dragon32`, `dragon64`, `coco`, `coco3`, `mc10`, … (the machine menu's models) | |
| `ram`, `cpu` | the machine's own options, e.g. `ram=128` or `ram=512` on the CoCo 3 | checked against the model |
| `start` | `welcome`, `liza`, `2048`, `minesweeper`, `wyrmfire` | runs that program straight away, no welcome menu first (`wyrmfire` on the Dragon 64, whatever `machine` says: [WYRMFIRE](#wyrmfire)) (the games on the 6809 machines; elsewhere the status line says why). It stays in the address while the program runs and goes when you leave it, so a reload then is a plain visit. The Media tab's "Runs without ROMs" entries are these links (right-click or long-press → Copy link) |
| `app` | `claude` | opens the Claude chat ([claude.md](claude.md#claude)); the Media tab's "Chat with Claude" is this link. With `start` too, the chat opens and `start` is ignored, saying so |
| `nitros9` | `1`, or an image's name | CoCo 3: boots NitrOS-9 from your own DriveWire or floppy image ([Booting NitrOS-9](#booting-nitros-9)); never carries the image |
| `load` | a link to a program, tape or cartridge | loads and runs it, as a dropped file |
| `tape` | a link to a `.cas` or `.wav` | puts it in the deck; with `autorun` it loads and runs |
| `cart` | a link to a cartridge ROM | plugs it in; it starts |
| `disk` | a link to a disk image (`.vdk`, `.dsk`, `.dmk`) | puts it in the first free drive, before the link's other media: `?load=game.bin&disk=level.vdk` mounts the disk, then loads and runs the game. Without your disk ROM it goes in on the disk controller alone (see **Floppy** above) |
| `rom` | a link to a ROM image (repeatable), never the Color Computer Archive | with `selftest=1`, the ROM self-test |
| `display`, `phase`, `aspect`, `integer`, `curvature`, `glow` | `crt`/`sharp`, `1`/`2`, `4:3`/`fill`, `1`/`0`, `0`-`100` | for that visit only, never stored |
| `joy` | `mouse`, `off` | the mouse as the right joystick |
| `touch` | `joystick`, `pad`, `keys` | the on-screen panel's mode on a touch screen: the touch joystick, Arrows (the D-pad), or the keyboard alone (not for embeds) |
| `sound`, `fasttape`, `turbo` | `1`, `0` | |
| `embed` | `1` | the screen alone, for an iframe |
| `askclaude` | `1` | with `embed=1`: a small **Ask Claude ↗** chip in the screen's corner, which opens this moment in a new tab with the chat (off by default; the Share screen's **Offer 'Ask Claude ↗'**) |
| `record` | `1` | for recording a video of the screen: no page chrome (no app bar, drawer, controls, toasts or hints), the picture integer-scaled and centred in the largest 4:3 frame the window holds. URL only: nothing on the page leads here, and nothing is stored |
| `aspect` | `16:9` | with `record=1` only: a 16:9 frame, the 4:3 picture pillarboxed (black bars beside it); without `record=1` it is refused |
| `storage` | `opfs`, `fsa`, `fallback` | where ROMs and programs are kept |
| `demo` | `1`, `social` | the tour: `1` a two-minute loop, `social` a thirty-second cut played once, on a Dragon 64 with the built-in firmware. Only on a plain visit: a share link (`#z=`, `#l=`), `program`, `app`, `nitros9`, `embed` and the link's `load`, `tape`, `cart`, `disk` and `rom` open instead, and the status line says `demo=1 is ignored: … opens instead`. While it plays, `machine`, the model's options, the Display settings, `sound`, `turbo`, `fasttape`, `autorun`, `selftest`, `joy`, `touch` and `storage` are ignored, one line each; `record=1` stays. Any other value is refused in one line |

Files given by link are fetched by the browser, so their server must allow CORS.

**Embedding.** Put `<iframe src="https://cloadm.dev/play/?embed=1&machine=dragon64">` in a page, include
`https://cloadm.dev/embed/cloadm.js`, and drive it. The Claude chat is not available when CLOADM is shown inside
another page, with or without `embed=1`. The full page in a frame offers **Ask Claude ↗** in its app bar instead: a
link that opens this moment in a new tab, top-level, where the chat runs (`app=claude`, never `embed=1`). A
screen-only embed draws nothing unless its link has `askclaude=1` (the Share screen's embed builder: **Offer 'Ask
Claude ↗'**); then a chip in the screen's corner does the same. See [claude.md](claude.md#claude).
If the host's iframe is sandboxed without `allow-popups-to-escape-sandbox`, the new tab inherits the sandbox and may
not see the key saved in your browser.


```js
const m = await CLOADM.attach(document.querySelector('iframe'));
await m.load('game.cas', bytes);          // also type, insertTape, reset, powerCycle, switchMachine,
await m.type('PRINT 2+2\n');              // peek, poke, screenText, setDisplay, info
m.on('frame', (f) => {});                 // and 'machine', 'loaded', 'reset'
await m.loadBasic('10 PRINT "HI"\n20 GOTO 10');   // into program memory, no typing: needs BASIC at OK
```

`loadBasic` is `Session.loadBasic`, the same implementation as Claude's `load_basic` tool
([claude.md](claude.md#claude)) without its confirmation card: it resolves to `{lines, bytes, start, end}` or
rejects with a coded message such as `no-basic: ...` or `not-at-prompt: ...`.

## Offline

After one visit CLOADM works without a network (`sw.js`, a service worker that always asks the
network first and keeps a copy of the whole site). ROMs and programs stay in the browser's own storage
either way.

**Install it as an app** (`manifest.webmanifest`, `js/ui/install.js`). **Install CLOADM…**, in the app bar's **More ▾** (behind **Menu** on a phone), runs the browser's own install prompt where there is one and shows the steps
otherwise; the Help page's **Install CLOADM as an app on this device** has them for Chrome and Edge on a computer, Chrome on Android,
Samsung Internet, Firefox on Android, Safari on a Mac (File → Add to Dock), iOS Safari and Chrome or Edge on iOS. Installed, it opens in its own window,
without the browser's tabs and address bar, and still works offline.

Once a program has run for a minute on a visit, the page offers it in a card of its own, floating over the page
where it covers nothing you look at or press: the bottom-right corner, else beside the screen, else (a phone held
upright, with the on-screen keyboard) a one-line strip between the screen and the keys. It never covers the
screen, Reset and the machine controls, the app bar or an on-screen key, and never moves the page. Where there is no such room (a phone held sideways with the keyboard, a small window) the offer is deferred:
nothing is spent, and it comes when the window is resized or turned and there is room. It is never a modal, never
takes the keyboard from the machine and never a step in the browser's Back history. A menu or a screen such as the
Library opening takes it away without answering it; it comes back when they close.
**Not now** (or `Esc`, anywhere but the screen: there `Esc` stays the machine's BREAK) offers again in 14 days,
and a second **Not now** stops the offers;
**Don't ask again** stops them at once. Once it is installed, or the browser reports the install, CLOADM says so
and never offers again. With the browser's storage switched off, nothing is remembered and the card is not
offered; the Menu item still works. The Menu item's own card (where the browser has no prompt of its own) is
never held back, since you asked for it: at a size with no clear place, such as a phone held sideways with the
on-screen keyboard, it may sit over some keys until you close it.

## Assembler

The Assembler, in the Source pane of the **Debugger** screen (in the header), is a two-pass 6809, 6309 and 6803 assembler (`js/asm/`). Write or open source, click
**Assemble & run** to run it on the emulated machine, or click **Save .BIN** to download the binary the open machine loads (DragonDOS on a Dragon, DECB on a CoCo; Save is off on the MC-10 and Alice, which load `.c10` tapes).
Wrong code is never emitted without an error: an operand that doesn't fit its field (`LDA #$1234`, `FCB 300`, `FDB $12345`,
a 16-bit address or offset past 64K), a division by zero, a label defined twice (by a line label or `EQU`), and an
`ORG` or `RMB` whose value is defined only later in the source (it would move every label after it) are errors
with the line. `FCC`, `FCS` and `FCN` take `"text"` or text between two of the same delimiter, one of `/`, `!`, `|`, `:`, `^`, `~`, `?`, `\` or a backtick
(`FCC /a,b/`).

**Stop when** and **Memory changes**, in the Debugger, find a program that goes wrong with no address to stop
at. **Stop when** stops the running machine when the PC leaves a range (before the first instruction outside it,
saying where it jumped from), when S goes below an address (a stack running over), or before an undefined opcode;
**Set** sets the three at once, **Clear** clears them. **Save memory** keeps a copy of the 64K the CPU sees;
**Compare with now** lists what changed since, each range with its old and new bytes (click one to see it in the
memory view). They are the command line's `--stop-on`, `--save-ram` and `--diff-ram`, and the MCP server's
`set_stop_conditions` and `memory_diff`, through the same Debugger and Session functions.

Writing a game: [Game development](game-development.md) covers the memory map, the keyboard matrix, the VDG and SAM
modes, DAC sound and frame timing, with a starter game (`examples/starter-game/catch.asm`, which runs with no ROMs)
and how to test a game from the command line.

## A Debugger stop on the emulator

A stop in the **Debugger** (its Pause, a step, a breakpoint or watchpoint, a run that reached its limit) stays when
you go back to the emulator: the machine is not run on behind your back. The emulator says so in three places: the
**Pause** button reads **Resume**; a strip above the screen (between the header and the screen on a phone) says why
and where ("Stopped at breakpoint $C0F3.", "Stopped: the watchpoint on $0400 was written at $C0F3."), with
**Resume** and **Open Debugger**; and the status line reads "Stopped in the Debugger" (or "Paused" for the page's own
Pause) instead of a speed. Resume, wherever you press it (the button, the strip, the Debugger's F5), ends either kind
of pause.

Starting something runs it: Run again, a program from Runs without ROMs, Open or a dropped program, tape or disk, a
disk put in from the Library, booting NitrOS-9, Reset, Switch off and on and a machine switch each release the stop (the toast adds "The
Debugger's stop at $C0F3 was released.") and end the page's Pause. A file that is refused (a .wav with no tape in it,
BASIC on a machine without its ROM) starts nothing, so the stop stays. Your breakpoints stay set. The same holds for what Claude or the MCP server
starts. While the machine is stopped, typing is refused rather than kept for later (keys, a tap on the welcome menu,
a paste): a toast says "The machine is stopped: press Resume, then type." once per stop.

## ROM self-test

No ROMs are distributed with the emulator. Anyone who has a model's ROMs can verify the emulator against them, on
any model:

1. Open **Add ROMs…** and add the machine's ROMs (**Choose files…**, or drop them), or open
   `play/?machine=coco&rom=URL1&rom=URL2&selftest=1`. The server hosting the ROMs must allow CORS.
2. Click **ROM self-test**, under the machine's ROMs (the link's `selftest=1` runs it for you).

The self-test boots the ROMs on a hidden machine of the model you have open and drives BASIC through the emulated
keyboard. It checks these things, as far as the model's BASIC has them:

* booting to `OK` (if that fails, nothing else is checked)
* arithmetic
* every shifted symbol on the keyboard
* the field-sync interrupt, via `TIMER` (Extended BASIC: not with the CoCo's Color BASIC alone, nor on the MC-10 or Alice)
* `CLOADM`/`EXEC` and ASCII `CLOAD` from generated tapes
* `JOYSTK` (not on the MC-10 or Alice, which have no joystick port)
* `SOUND`
* `PMODE 4` graphics and BREAK back to text (Extended BASIC, as for `TIMER`)
* `MEM`
* switching to 64K mode with `EXEC` (the Dragon 64, 200, 200-E, Tano and 64 Plus, with their 64K-mode ROM)

When a check fails, the report shows the screen it saw. The result is `passed/checked`; the ASCII `CLOAD` and `MEM`
checks only inform (a different BASIC may answer them differently), so they never count as a pass when they differ.

The report contains no ROM data, only sizes, CRC32s (matched against known-good dumps) and results, so it can be shared freely.

---

See also: [Machines](machines.md) · [LIZA and Claude](claude.md) · [ROM list](roms.md) · [Verification](verification.md) · [Comparison with XRoar, MAME and VCC](comparison.md)

## Claude features: On or Off

**Settings → Machine → Claude features** is On by default. **Off** hides the app bar's **Ask Claude**, the command
box's Claude rows and its "Ask Claude" row, and the Programs row **Chat with Claude**; the welcome menu's own Claude
item stays (it is the firmware's). With Off no door can start a turn: the example questions under the machine and
in the Ask panel don't show, and a link with `app=claude` (or the tab an embed's **Ask Claude ↗** chip opens) doesn't
open the chat; the page says "Claude features are off (Settings → Machine)." instead, as the welcome menu's item does.
Turning Off stops a turn that is running and ends the full-screen chat. The choice is kept in this browser and goes
with an exported settings file.
**Suggest questions with Claude**, directly under it (off by default; hidden while Claude features is Off; without
an API key it shows, disabled, "Needs your API key"): "When you open an empty chat, sends the screen's text to Claude to
suggest questions. Uses your API key." On, opening Ask Claude on an empty chat sends the machine's name and the screen's
text to Claude Haiku once (at most once per screen and once per 30 seconds; never on a graphics screen or while your own WAD's level is loaded), and its
questions replace the page's own under "Suggested by Claude" if they arrive within 3 seconds
([claude.md](claude.md#claude)).

Either way nothing goes to Anthropic until you send a message (or, with Suggest questions with Claude on, open an empty chat). Ask Claude says so
in one card, **What Claude sees**, before your first message: then your message, the machine's facts and the chat so
far go to Anthropic with your API key, and Claude can read the screen and any memory, ROM areas included, without
asking; anything that changes the machine asks you first. After that a line under the message box says "Sent to
Anthropic with your key.", and its **What's shared** opens the same text in the panel's settings (the gear).

## Known differences from MAME

[/deviations/](https://cloadm.dev/deviations/) lists where CLOADM differs from MAME 0.264 on purpose, with each
difference's source. It is generated from [verification.md's "Deviations from MAME"](verification.md#deviations-from-mame)
by `node tools/gen-deviations.js` (`tests/deviations.test.js` fails when the two differ); the FAQ's accuracy answer
links it.

## Reporting a bug

**Copy bug report** (in the command box, <kbd>Ctrl</kbd> <kbd>K</kbd>, and Help's "Copy a bug report →", which opens
`play/#bug-report`) shows the report before anything is copied: the version stamp (`v<version> · <commit>`, also in
Help, About and the settings drawer's credits line), the machine and its options, the browser, the file loaded last
(its name and SHA-256) and, only if you tick **Include a snapshot**, the moment as a share link that holds no part of
your ROMs. It never holds your Claude key, your ROMs' bytes or file names (ROMs appear as CRCs), or a WAD. Nothing is
sent: paste it into an issue. The FAQ (`/faq/`) and About (`/about/`) pages are linked from Help and the drawer.
