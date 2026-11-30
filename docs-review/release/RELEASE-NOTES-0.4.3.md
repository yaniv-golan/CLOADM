# CLOADM 0.4.3

CLOADM 0.4.3 gives everything you share one link format, built to keep opening in every later version. It also brings
the Speech/Sound Pak to more machines, debugging tools for agents, and many fixes. Links made before 0.4.3 no longer
open: see "Breaking changes" below.

## What's new

### Sharing

- One link for moments (a moment: a copy of the running machine, as it is now), BASIC programs, LIZA postcards, sources and program files, which says so if it was cut short or changed on the way.
- Short links now work for moments on your own ROMs or a cartridge: your browser takes the ROM code out first.
- Share the tape, disk or cartridge image you loaded, in a link that is never uploaded.
- Share a BASIC program as a type-in, typed into BASIC line by line for whoever opens it.
- [pending: lands before release] A shared moment opens paused until you press Run, and a link never starts a program by itself.
- [pending: lands before release] New arrival and Share screens.

### Machines and accuracy

- The Speech/Sound Pak is offered on more Dragons, the CoCo clones and the PAL CoCo 3.
- Cartridge sound and the cassette motor follow the hardware more closely.

### Tools for agents

- The command line and the MCP server can stop a run at a memory access or a stray jump, show the last instructions, compare memory, and read a graphics screen as text.

### Fixes

- A damaged snapshot or link is refused with a message instead of hanging the page.
- Fast typing, and typing just after power-on, no longer drop keys.
- Data files saved to tape in several blocks read back again.

## Breaking changes

- **Share links made before 0.4.3, long or short, no longer open.** The page says they were made by an older CLOADM. Ask the sender to share again.

## Before you upgrade

- **Snapshot files (.cloadm) from every version still open.** Keep them: they carry a moment across versions.
- **Command-line scripts are now .cloadmscript files**, and MCP snapshot files end .cloadm (rename any .cloadm-state file).

More: [Compatibility](../../docs/using.md#compatibility) in the user guide and the full [CHANGELOG](../../CHANGELOG.md).

---

## Sources (for the reviewer; not part of the release text)

Word count of the text above the line: 371 (wc -w, Markdown included).

- One link format, cut/damaged messages: CHANGELOG.md:116-126; `js/media/link.js:557` (byte 0 = 1-5 → old), docs/automation.md:1190-1200.
- Short links on own ROMs/cartridge: CHANGELOG.md:172-187; README.md:140.
- Program-file links, never uploaded: CHANGELOG.md:53-64; `js/file-share.js:44`.
- Type-ins: CHANGELOG.md:66-80; docs/using.md:664-681.
- Pending items: not on the stage. `js/file-share.js:106,197` still starts a program-file link by itself on the built-in firmware (and offers "Start it when the link opens"); `js/ui/arrival.js` has no paused-until-Run arrival for moments.
- Speech/Sound Pak models: CHANGELOG.md:88-112 (the Dragon Alpha is held back).
- PIA latch / motor: CHANGELOG.md:424-448.
- Agent tools: CHANGELOG.md:13-39 (graphics screen as text 13-22, debugging 27-39).
- Fixes: CHANGELOG.md:277-289 (damaged snapshots), 463-504 (typing), 521-532 (tape blocks).
- Breaking changes and Before you upgrade: see COMPATIBILITY-0.4.3.md's Sources.
- Owner decisions applied: "moment" glossed at first use (QUESTIONS 1); old-links break under "Breaking changes" (QUESTIONS 2); no mention of old short links being deleted (owner answer 3); MCP rename kept as one clause (owner answer 4); the link goes to docs/using.md's Compatibility section, proposed in using-compatibility.patch (owner answer 5).
