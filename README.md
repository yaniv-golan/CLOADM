<h1 align="center">CLOADM</h1>

<p align="center"><b>Dragon · Tandy Color Computer · MC-10 in your browser, checked cycle by cycle against MAME where MAME has the hardware.</b></p>

<p align="center">
  <img src="img/readme-demo.gif" width="640" alt="An emulated Dragon 64 with no ROMs, looping: the welcome menu (talk to LIZA, colour and sound, add your ROMs for BASIC, chat with Claude, play a game), then LIZA: I MISS MY DRAGON. DO COMPUTERS WORRY YOU? BECAUSE IT WAS MAGIC. IS THAT THE REAL REASON?">
</p>

<p align="center">
  <a href="https://cloadm.dev/play/"><b>▶ Play at cloadm.dev</b></a> ·
  <a href="https://cloadm.dev/help/">Help</a> ·
  <a href="docs/using.md">User guide</a> ·
  <a href="#machines">Machines</a> ·
  <a href="docs/verification.md">Verification</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <a href="https://github.com/yaniv-golan/CLOADM/actions/workflows/tests.yml"><img src="https://github.com/yaniv-golan/CLOADM/actions/workflows/tests.yml/badge.svg?branch=main" alt="tests workflow status on main" height="20"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" height="20"></a>
  <a href="https://cloadm.dev/play/"><img src="https://img.shields.io/badge/live%20demo-cloadm.dev-brightgreen" alt="Live demo at cloadm.dev" height="20"></a>
</p>

CLOADM (named after the BASIC command that loads machine code from tape) emulates the Dragon 32/64/200, the Tandy
Color Computer 1/2/3, the MC-10 and their clones in a web page. It is plain JavaScript with no build step and no
dependencies, and it is checked instruction by instruction and pixel by pixel against MAME wherever MAME has the
hardware; the exceptions are listed under [How we know it's right](#how-we-know-its-right).

**1,028,112** instructions identical to MAME on the Dragon 64 · **20/20** Dragon 64 display modes pixel-identical ·
**17** models · **0** dependencies · **MIT**

> [!IMPORTANT]
> **Pre-release.** CLOADM is public and usable, but still young: expect rough edges and changes between visits.
> Please [report what breaks](https://github.com/yaniv-golan/cloadm/issues).

> [!NOTE]
> CLOADM includes no ROMs and never downloads them by itself (the MCP server's `add_roms` fetches only a URL you give it). You supply your own dumps once; they stay in your browser, and CLOADM never uploads them (what Claude reads from the machine's memory, ROM areas included, goes to Anthropic if you use it).
> Without them, a built-in firmware still runs machine-code programs and the programs written for this project.
> [Where to get ROMs →](https://cloadm.dev/roms/)

## Try it

<table>
<tr>
<td width="50%"><img src="img/readme-welcome.png" width="100%" alt="The welcome program on an emulated Dragon 64: the eight VDG colours, CLOADM in block letters, and a menu: 1 talk to LIZA, 2 colour and sound, 3 add your ROMs for BASIC, 4 chat with Claude, 5 play a game."></td>
<td>

1. **Open [cloadm.dev](https://cloadm.dev/play/).** It's already running: the welcome program, with LIZA one key
   away.
2. **Add your ROMs for BASIC:** drop the files, a folder or a ZIP on the screen. Names don't matter.
   [Where to get ROMs →](https://cloadm.dev/roms/)
3. **Drop a program on it:** a `.cas` tape, a `.bin`, a `.rom` cartridge or a BASIC listing. With
   ROMs, CLOADM restarts the machine and types `CLOADM` and `EXEC` (or `CLOAD` and `RUN`) for you.

</td>
</tr>
</table>

### With Claude

**Install the CLOADM plugin.** One plugin works everywhere Claude does.

1. Customize → Plugins → Add marketplace → `yaniv-golan/CLOADM` → Add **CLOADM**. In Claude Code:
   `/plugin marketplace add yaniv-golan/CLOADM`, then `/plugin install cloadm@cloadm-marketplace`.
2. On the web and in desktop chat: open the plugin's Connectors tab and click **Connect** next to *CLOADM side panel*, then
   **Continue**. The emulator then opens in Claude's side panel.

   Already added https://mcp.cloadm.dev/mcp as a custom connector? The plugin's CLOADM side panel uses that same connector, so you won't have two; you can keep it.

   On phones the plugin and connector install, but the side panel can't be used yet. Use claude.ai on a computer or the desktop app. <!-- phones-not-yet: remove once the side panel works on phones (PHONE_VIEW_WORKS in tests/readme.test.js) -->

In Cowork and Claude Code it runs on your computer instead, with your ROM files and the ~/CLOADM folder; nothing to connect.

**Updating the plugin.** In Claude Code, new versions arrive automatically when auto-update is on for the marketplace (off by default in Claude Code for a third-party marketplace; turn it on in `/plugin` → Marketplaces; [install](https://code.claude.com/docs/en/plugins/install.md), [loading](https://code.claude.com/docs/en/plugins/loading.md)). To get one at once: `/plugin` → Marketplaces → cloadm-marketplace → Update marketplace (or `claude plugin update cloadm@cloadm-marketplace`), then `/reload-plugins`. claude.ai and the desktop app keep their own record of the installed version and don't read the manifest's, so they don't update by themselves: Plugins → Add → Manage marketplace, remove `yaniv-golan/CLOADM` and add it again, then **Connect** *CLOADM side panel* (in 0.3.0 the server was renamed from *cloadm-panel*). Maintainer-verified on 2026-11-25.

**The badge next to *CLOADM side panel*.** Claude shows this for any connector Anthropic hasn't reviewed. CLOADM's runs at mcp.cloadm.dev, needs no sign-in, and sees only the emulator in that panel. Nothing else of yours. It's open source: [source](https://github.com/yaniv-golan/CLOADM/tree/main/connector).

| Where you use Claude | What you get |
|---|---|
| claude.ai on the web, desktop chat | the live side panel (after Connect) |
| Desktop Cowork, Claude Code | on your computer, with your ROMs and files |
| Phone | not yet. On phones the plugin and connector install, but the side panel can't be used yet. Use claude.ai on a computer or the desktop app. <!-- phones-not-yet: remove once the side panel works on phones (PHONE_VIEW_WORKS in tests/readme.test.js) --> |
| Other agents (Cursor, Codex, Gemini CLI, …) | the MCP entry for `node cli/cloadm.js --mcp` ([docs/mcp.md](docs/mcp.md#cursor-gemini-cli-codex-and-other-mcp-clients)) |

The plugin's two servers are *CLOADM side panel* (the side panel, at `https://mcp.cloadm.dev/mcp`) and *CLOADM on this
computer* (on your computer, `node cli/cloadm.js --mcp`, the name the Desktop extension has too); each Claude app uses
the one it can. Claude lists the plugin as **CLOADM**. The plugin format has no field for a server's display name: the
key under `mcpServers` is the name, so the keys are these readable names, which Claude Code lists. How claude.ai's plugin
page and chat menu show them is to be confirmed by the maintainer after release (they showed the earlier keys).

#### Without the plugin

Add `https://mcp.cloadm.dev/mcp` as a custom connector and name it **CLOADM** (no sign-in). You get the side panel but not the skill that teaches Claude to play it well. Already added https://mcp.cloadm.dev/mcp as a custom connector? The plugin's CLOADM side panel uses that same connector, so you won't have two; you can keep it. To add the skill on its own, download `cloadm-skill.zip` from the [Releases](https://github.com/yaniv-golan/CLOADM/releases) page and add it in claude.ai under Settings → Capabilities → Skills (steps not yet verified by the maintainers). Claude Code 2.1.331 or later gets the skill from the connector itself, over MCP ([The agent skill over MCP](docs/mcp.md#the-agent-skill-over-mcp)); whether claude.ai chat does is not yet verified.

Every way to install, in full: [docs/mcp.md](docs/mcp.md#which-way-should-i-install-cloadm-for-claude).

Something not working? The [quick fixes](https://cloadm.dev/help/#fixes) cover a black screen, no sound, a tape
that won't load, a disk that shows nothing and the keyboard.

## Use it with AI coding agents and Claude

* **Claude:** the CLOADM plugin above; the install steps are in
  [docs/mcp.md](docs/mcp.md#use-with-claude).
* **Any MCP client** (Claude Code, Cursor, Claude Desktop, Codex, Gemini CLI, …): `node cli/cloadm.js --mcp` is a
  stdio server that boots machines, runs programs, types, reads the screen and memory, steps the CPU and takes
  screenshots ([docs/mcp.md](docs/mcp.md)). It needs Node 22.12 or later and a checkout, and nothing to install.
* **Scripts and CI:** `node cli/cloadm.js --load examples/liza.json --screen` runs a program headless and prints the screen
  ([docs/automation.md](docs/automation.md)).
* **Changing CLOADM with an agent:** [AGENTS.md](AGENTS.md) is the contributor guide for people and coding agents
  alike, and says what you must show before a change counts as done.

## Machines

| | Machine | CPU · video | Against MAME |
|---|---|---|---|
| **DRAGON** | Dragon 32, Dragon 64, Dragon 200, Dragon 200-E, Tano Dragon 64 | 6809 (6309 option on the 64 and Tano) · MC6847 | ✅ trace · ✅ video 20/20, PAL colour blending included on the PAL models |
| **DRAGON** | Dragon 64 Plus: a second, 80-column screen | 6809 · MC6847 + HD6845S CRTC | ✅ trace · ✅ 80-column screen geometry (see [verification](docs/verification.md)) |
| **DRAGON** | Dragon Professional (Alpha): AY-3-8912 sound, built-in disk interface | 6809 · MC6847 | ✅ trace · ✅ video 20/20 · ✅ disk images byte-identical · ✅ sound within a stated tolerance |
| **COCO** | CoCo 1/2 (6309 option), CoCo 2B (MC6847T1 with lowercase), Prológica CP 400 | 6809 · MC6847 / T1 | ✅ trace · ✅ video 20/20, artifact colours included on the 1/2 and 2B |
| **COCO 3** | CoCo 3, 128K / 512K (6309 option) | 6809 · GIME | ✅ trace · ⚠️ video 34/49, the rest differ only in text glyph shapes · ⚠️ PAL not verified |
| **MC-10** | MC-10, Matra Alice | 6803 · MC6847 | ✅ trace · ✅ video 20/20 on the MC-10 |
| **CLONES** | Dynacom MX-1600, LZ Color64, Codimex CD-6809 | 6809 · MC6847 | ✅ trace |

Pick the machine from the menu at the top left of the emulator: each section says what it holds, the model under the pointer or the focus is described at its foot, and **Which one is mine? ↗** opens [Help's list of the machines](help/#machines) with the ROMs each one takes. RAM, CPU and the CPU rate are in Machine settings (in the settings drawer, or **RAM, CPU and speed…** in the machine menu).
Per-machine notes, RAM options and the chip-by-chip list: [docs/machines.md](docs/machines.md).

## What works

| | Today | Coming |
|---|---|---|
| **Cassette** | `.CAS` played as a real signal through the cassette port, one cassette card (**Load a tape…** loads and starts it, **Insert only** for typing `CLOAD` yourself), WAV recordings in, fast loading, the tape counter, the tape's progress on the screen's border while it loads, Tape sound (the tape heard as a recorder's speaker plays it); Eject; `CSAVE`/`CSAVEM` recorded into your Library as a `.CAS` named after the program (or saved as `.WAV`) | The tape signal through the machine's own sound (`AUDIO ON`: MAME 0.264 mixes none in) |
| **Floppy** | DragonDOS (WD2797), Premier / Delta (WD2791) and RS-DOS (WD1773) cartridges; VDK, JVC (`.dsk`) and DMK images read and written, headerless NitrOS-9 / OS-9 `.dsk` images included; new blank disks; 4 drives, write-protect; without your disk ROM a disk still mounts on the controller alone, for programs that read it directly; booting NitrOS-9 Level 2 on the CoCo 3 from your own floppy image, no ROM needed ([how](docs/using.md#booting-nitros-9)) | Booting NitrOS-9 from 80-track floppies |
| **Cartridges** | ROM cartridges, banked ROM cartridges up to 128K, Games Master, Orchestra-90, Multi-Pak (with a disk cartridge in slot 4); the SuperSprite FM+ on the Dragon 32, Dragon 64, Dragon 200-E and CoCo 2B, with its own V9958 screen (Display > Screen follows the card's video switch) and its YM2413/YM2149 sound (compared with MAME 0.264 instruction for instruction to HALT and pixel for pixel; its mixed audio is not yet); the Speech/Sound Pak on the CoCo 1/2, CoCo 2B, CoCo 3, the Dragon 64, Dragon 32, Dragon 200, Tano Dragon 64, Dragon 200-E and Dragon 64 Plus, the CoCo clones (Dynacom MX-1600, LZ Color64, Codimex CD-6809, Prológica CP-400) and the PAL CoCo 3, music and speech (speech from your own allophone ROM; the Pak's instruction lockstep is compared with MAME on every model it is offered on, and its AY and SP0256 comparisons on the CoCo 1/2, 2B, 3 and Dragon 64, with the AY one also run on the Dragon 32, the MX-1600 and the Dragon 200-E) | The Speech/Sound Pak's sound-activity status bit |
| **Printer, serial, DriveWire** | Printer; bit-banger and the 6551 (Dragon 64, 200, 200-E, Tano and 64 Plus) with a terminal or loopback plug; a DriveWire 4 server in the browser over the CoCo's Becker port; booting NitrOS-9 Level 2 on the CoCo 3 from your own DriveWire image, no ROM needed ([how](docs/using.md#booting-nitros-9)); serving a real CoCo over Web Serial (untested on hardware) | |
| **Input** | Translated and positional keyboard, keyboard joystick, gamepads, Hi-Res interfaces, the CoCo 3 mouse; an on-screen keyboard and joystick on phones and tablets, and a thumb-stick pad for WYRMFIRE | |
| **Display** | CRT · composite (composite colour, a WebGL CRT look with curvature, phosphor glow and scan lines) or Sharp · RGB (the pixels as they are); NTSC artifact phase; integer scaling; 4:3 or fill; remembered. **Old TV warm-up** (off by default, kept with your settings and in a settings export, never in a link): a one-second warm-up when the machine is switched on, in the CRT view — a dot becomes a line, the line opens to full height over-bright, then the picture fades in. Never on a visit from a share link or a program page, with the tour (`?demo=1`, `?demo=social`) or `?embed=1`, with Reduce motion or Save data, or when the picture ran below 45 fps over the last 2 seconds | |
| **Games** | 2048 and Minesweeper, our own, no ROMs needed (32K or more): the welcome menu's **5 PLAY A GAME**, which lists 1 2048, 2 Minesweeper and 3 WYRMFIRE (Dragon 64), or [`?program=examples/2048.json`](https://cloadm.dev/play/?program=examples/2048.json) / [`?program=examples/minesweeper.json`](https://cloadm.dev/play/?program=examples/minesweeper.json); to share, [cloadm.dev/2048/](https://cloadm.dev/2048/), [/minesweeper/](https://cloadm.dev/minesweeper/) and [/liza/](https://cloadm.dev/liza/) have their own previews; [WYRMFIRE](https://github.com/yaniv-golan/wyrmfire), a GPL 3D game for the Dragon 64 with a [Freedoom](https://freedoom.github.io) level, no ROMs needed: Programs, that same games menu (on any model: it switches to the Dragon 64), or [`?program=examples/wyrmfire/wyrmfire.json`](https://cloadm.dev/play/?program=examples/wyrmfire/wyrmfire.json); your own DOOM1.WAD or DOOM.WAD converted in the browser, never uploaded ([details](docs/using.md#wyrmfire)) | |
| **Program cards** | Every program CLOADM brings has a `.json` card beside its file (`examples/liza.json`), in the share link's own format: which file each model gets, what it needs (RAM, a CPU), that it runs without BASIC and whether it may be shared as a file. The Programs list is written from the cards, and the page (`?program=examples/liza.json`), the command line (`--load examples/liza.json`) and the MCP server's `load` all take a program by its card's path; a card of your own, or one beside your `.bin`, works the same way ([details](docs/using.md#program-cards)) | |
| **Library** | Every tape, disk, cartridge and program you load, kept for next time, in the browser or a folder on your computer; your ROMs as tiles under the ROMs chip, each removable on its own (with Undo); paste a magazine listing and CLOADM types it in | |
| **Claude** | Chat with Claude full screen on the green screen (phones included), or Ask Claude in a side panel; Claude reads only the emulated machine (its screen text and memory, never anything else on your computer; it says so when it can't read a screen), and acts on it (POKE, typing, loading a BASIC program, BREAK) only with your permission, with undo; **Suggest questions with Claude** (Settings → Machine, off by default) can ask Claude for questions about what is on the screen when you open an empty chat: on, one request per screen at most, and nothing else goes until you ask | The chat over DriveWire to a real machine; the CoCo 3's 80-column chat screen |
| **Sharing** | One **Copy link** on the Share screen: an unchanged bundled program gives its program page (nothing uploaded), otherwise a short link (`s.cloadm.dev/<id>#<key>`, sealed in your browser so the server can't read it, with a QR code; on your own ROMs or a cartridge too, once a check in your browser finds none of their code in it), or the long link (the whole moment in the address, works offline) where a short one can't be made; a chat with LIZA as a **postcard** (only your lines: LIZA replays them for whoever opens it); a BASIC program as a **type-in** (with where it's from: typed into BASIC line by line for whoever opens it) or a **.CAS / .WAV** tape; an assembly program as its **source** (they build it and press Run); the **program file** you loaded (tape, disk, .bin or cartridge image) in a long link, never uploaded, with .CAS / .WAV / .VDK / .DSK / .ROM for a real machine on the arrival card; program pages for [2048](https://cloadm.dev/2048/), [LIZA](https://cloadm.dev/liza/) and [Minesweeper](https://cloadm.dev/minesweeper/) ([details](docs/using.md)) | |
| **Tools** | Assembler, Debugger (breakpoints, watchpoints, stop conditions, memory changes), POKE book, snapshots; a command line, MCP server and Node API for agents (with watchpoints, stop conditions, the instruction trace and memory diffs for finding a crash, a graphics screen as text, and share links made, read and opened as the page does, nothing in them run until you say), and a claude.ai connector that runs the emulator in Claude's side panel ([automation](docs/automation.md), [MCP](docs/mcp.md), [side panel](docs/mcp.md#claude-on-the-web-side-panel)) | Step back (rewind) |
| **The tour** | [`?demo=1`](https://cloadm.dev/play/?demo=1): two minutes of what CLOADM does, on a Dragon 64 with no ROMs, each scene captioned, looping: WYRMFIRE walking its level, the CRT and Sharp views, the Debugger stopping it and stepping, the Assembler typing and running a program, LIZA, Minesweeper and a BASIC listing as a link brings one. `?demo=social` is a thirty-second cut played once (with `record=1` for recording it). It stores nothing and reads nothing of yours (settings, Library, ROMs, snapshots, Claude key); anything that would reach them or send something first asks "Leave the tour?". The first key or tap hands the machine over where it is. Phones get a one-column layout; with Reduce motion it waits for Play. | |
| **Links, embedding, offline** | Every setting as a URL parameter (`?record=1`: the screen alone, integer-scaled, for recording a video); a link that opens exactly this moment (with a picture and one line where it is pasted), a 6- or 30-second clip or a looping GIF, a framed picture (the true-pixel screen in a CRT monitor, with its name and cloadm.dev); the link as plain text, BBCode or Markdown; embed code and a JavaScript API; **Copy bug report**, shown before it is copied; works offline once visited; **Install CLOADM…** in the app bar's **More ▾** (behind **Menu** on a phone), and a one-time offer once a program has run a minute (its own window, offline) | |

How to load each kind of file, the keys, snapshots, sharing and embedding: [docs/using.md](docs/using.md). Running it from scripts and CI (`node cli/cloadm.js`): [docs/automation.md](docs/automation.md). Writing a game and testing it end to end (keys, screen, pictures, sound), with a starter game: [docs/game-development.md](docs/game-development.md).

## ROMs: bring your own

The BASIC, DOS and character-generator ROMs are copyrighted by their owners (Microsoft, Tandy, Dragon Data and
others). CLOADM doesn't include them, doesn't download them and doesn't fetch them on your behalf, and its tests
never use them.

* **Own the machine?** Dumping the ROMs from your own hardware is the cleanest route. A dump that comes out as one
  combined file is fine: CLOADM splits it.
* **Looking for the files?** [Where to get ROMs](https://cloadm.dev/roms/) says where the ROM sets XRoar uses are
  kept. That site isn't part of this project, and whether you may download from it depends on the law where you
  live and on the copyright holders' terms.
* **Drop them on the page,** with any file names. CLOADM recognises each ROM by its CRC32, puts it in the right
  socket for every machine it fits, and keeps it in your browser only. CLOADM itself never uploads your ROMs and never
  puts them in share links or exported settings. If you use Claude, what it reads from the machine's memory (ROM
  areas included) is sent to Anthropic as part of your conversation. **Save ROM pack…** carries them to another browser.
* **Add ROMs…** (in the header) shows each socket, what it needs and what each file you dropped turned out to be.

What each machine needs:

<!-- rom-table:start (generated by tools/gen-rom-docs.js) -->
| Machine | Required | Optional | Total size |
|---|---|---|---|
| Dragon 32 | Dragon 32 BASIC (16K) | – | 16K |
| Dragon 64 | 32K-mode BASIC (16K) | 64K-mode BASIC (16K) | 32K |
| Dragon 200 | 32K-mode BASIC (16K) | 64K-mode BASIC (16K) | 32K |
| Dragon 200-E | 32K-mode BASIC (16K), Character generator (4K) | 64K-mode BASIC (16K) | 36K |
| Tano Dragon 64 | 32K-mode BASIC (16K) | 64K-mode BASIC (16K) | 32K |
| Dragon Professional (Alpha) | Boot ROM (8K), BASIC (16K) | – | 24K |
| Dragon 64 Plus | 32K-mode BASIC (16K), Character generator (80-column board) (8K) | 64K-mode BASIC (16K), Timing PROM (not used) (0.5K) | 40.5K |
| CoCo 1/2 | Color BASIC (8K) | Extended Color BASIC (8K) | 16K |
| CoCo 2B | Color BASIC (8K) | Extended Color BASIC (8K) | 16K |
| Dynacom MX-1600 | Color BASIC (8K) | Extended Color BASIC (8K) | 16K |
| LZ Color64 | Color BASIC (8K) | Extended Color BASIC (8K) | 16K |
| Codimex CD-6809 | Color BASIC (8K) | Extended Color BASIC (8K) | 16K |
| Prológica CP-400 | CP 400 BASIC (16K) | – | 16K |
| CoCo 3 | Super Extended Color BASIC (32K) | – | 32K |
| CoCo 3 (PAL) | Super Extended Color BASIC (32K) | – | 32K |
| MC-10 | Micro Color BASIC (8K) | – | 8K |
| Matra Alice | BASIC (8K) | – | 8K |
<!-- rom-table:end -->

Disk BASIC (RS-DOS, DragonDOS) lives in the disk cartridge, not the computer; CLOADM recognises those
ROMs and uses them in the disk cartridges. Every socket, alias and the CRC32 of every known-good dump are in
[docs/roms.md](docs/roms.md).

## How we know it's right

Both CLOADM and MAME run diagnostic firmware written for this project, in lockstep, with no copyrighted ROM. Every
instruction's registers and cycle count must match, every display mode must match pixel for pixel, disk images
written by both must be byte-identical, and cartridge sound is compared with MAME's recording. A regression gate
(`node tests/regress.test.js`) replays the verified traces and frames in seconds after every change. Where MAME and
the hardware disagree, the hardware wins and the difference is documented.

This holds where MAME has the hardware. The exceptions: the CoCo 3's video is 34/49 identical (the rest differ only
in text glyph shapes); the PAL CoCo 3 cannot be verified, because MAME does not run a PAL field for it; the
Speech/Sound Pak's sound-activity status bit is a stub; the SuperSprite FM+'s mixed audio does not yet match MAME's
(it is not claimed), and the card is not offered on the CoCo 3, whose trace diverges at the field sync; and the clones
(Dynacom MX-1600, LZ Color64, Codimex CD-6809) and the Matra Alice are compared by instruction trace only, not by video.

MAME 0.264 is the reference. A few areas are compared on MAME 0.289; [docs/verification.md](docs/verification.md)
lists them, with the results for every machine and device.

## LIZA and Claude

In 1983 a computer that talked back was a trick. **LIZA**, written for this project, is that trick: ELIZA-style
keyword matching in 3 KB of 6809. It runs with no ROMs: press 1 on the Welcome menu, or open
[cloadm.dev/play/?program=examples/liza.json](https://cloadm.dev/play/?program=examples/liza.json).

**Claude** is the same machine forty years on: press 4 on the Welcome menu, or open
[cloadm.dev/play/?app=claude](https://cloadm.dev/play/?app=claude). (The games have links of their own too:
[?program=examples/2048.json](https://cloadm.dev/play/?program=examples/2048.json) and [?program=examples/minesweeper.json](https://cloadm.dev/play/?program=examples/minesweeper.json);
every program in the Media tab's "Runs without ROMs" is a link you can copy.) Firmware written for this project replaces
BASIC and holds the conversation on the green screen, in a lowercase font drawn by the machine itself. Claude can
work on the BASIC session kept alongside the chat: read its screen and memory, POKE, type in short programs or load longer ones (asking first) and RUN them,
press BREAK, and one click undoes it all. It runs on your own Anthropic API key, kept in your browser and never
visible to the emulated machine, snapshots, share links or exported settings. What Claude reads from the machine's memory (ROM
areas included) is sent to Anthropic as part of your conversation. More in [docs/claude.md](docs/claude.md).

## FAQ

* **Why do I need ROMs?** BASIC and the DOS are copyrighted; CLOADM can't ship them. Without them it still runs
  machine-code programs, LIZA, the welcome program and its two games.
* **Does it work on a phone?** Yes: an on-screen keyboard appears, split for the thumbs when held sideways,
  and a switch turns it into arrow keys or a touch joystick (a D-pad or an analogue stick, and FIRE) for games.
* **Does it work offline?** Yes, after one visit. Browsers offer to install it, and **Install CLOADM…** in the app bar's
  **More ▾** (behind **Menu** on a phone) makes it an app of its own (its own window, offline);
  the page offers it once a program has run for a minute.
* **Where are my ROMs and programs kept?** In your browser's private storage, or a folder you choose. CLOADM itself never
  uploads them. If you use Claude, what it reads from the machine's memory (ROM areas included) is sent to Anthropic as
  part of your conversation.
* **Where does my Anthropic API key go?** It stays in this browser and goes only to Anthropic's API, never into the
  machine, snapshots, share links or exported settings.
* **How does it compare to XRoar, MAME and VCC?** [docs/comparison.md](docs/comparison.md).
* **Which keys are BREAK and CLEAR?** `Esc` and `Home`. The rest: [docs/using.md](docs/using.md#keys).

## Why this exists

I was thirteen, in Israel, in 1983, when my parents gave me a Dragon 64 for my Bar Mitzvah. Not a Dragon 32: a 64.

It started with my dad's Casio FX-702P, a programmable calculator from 1981 with a one-line screen and a BASIC
interpreter. I learned to program from its manual. You wrote a line, and it ran it. That was magic. Then came a
ZX81, in an afternoon programming course in the basement of our school.

There was no internet, and computer books and magazines were hard to find in Israel. Whenever my dad or anyone
else flew to the US, they came back with my magazines in their suitcase. I spent countless hours on the Dragon,
and I still know some of its PEEKs and POKEs by heart.

CLOADM is that machine, switched on again, made exact enough to trust and simple enough to open in a browser
tab. — Yaniv

Some of them:

```
POKE 65495,0
POKE 65494,0
EXEC
?PEEK(25)*256+PEEK(26)
```

## Contributing

Bug reports and pull requests are welcome: [open an issue](https://github.com/yaniv-golan/cloadm/issues). To run it
locally, serve the repository with any static server (`python3 -m http.server`) and open `/play/`; `node
tests/all.js` runs every test. There is no `package.json`, on purpose: nothing to install, so run `node tests/all.js`
rather than `npm test`. Changes follow [AGENTS.md](AGENTS.md): nothing counts as done until it passes the proof it asks for, which includes
matching MAME wherever the change touches hardware behaviour.
[CONTRIBUTING.md](CONTRIBUTING.md) also says how to put your own program on the shelf of programs that run without
ROMs. The internals: [docs/architecture.md](docs/architecture.md) and [docs/development.md](docs/development.md).

## Credits

CLOADM is built on decades of other people's work: [MAME](https://www.mamedev.org/) and the authors of its Dragon
and CoCo drivers, [XRoar](https://www.6809.org.uk/xroar/) by Ciaran Anscomb, [VCC](https://github.com/VCCE/VCC),
the Color Computer Archive, the Dragon Archive, DriveWire, and everyone who documented the SAM, VDG and GIME. The
full list is in [CREDITS.md](CREDITS.md). Missing someone? Please open a pull request.

## License

[MIT](LICENSE). It covers the emulator's own code and firmware, not the machines' ROMs, which belong to their
copyright holders and are never included. "Dragon", "Tandy", "TRS-80", "Color Computer", "MC-10", "Matra Alice",
"Prológica CP-400" and the other product names used here are trademarks of their respective owners. CLOADM is an
independent project, not affiliated with or endorsed by any of them. DOOM is a registered trademark of ZeniMax
Media Inc. CLOADM and WYRMFIRE are independent projects, not affiliated with or endorsed by id Software, ZeniMax
Media or Microsoft. References to DOOM describe file compatibility only. Changes: [CHANGELOG.md](CHANGELOG.md).
Security: [SECURITY.md](SECURITY.md).
