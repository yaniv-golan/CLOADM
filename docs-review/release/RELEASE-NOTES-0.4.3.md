# CLOADM 0.4.3

CLOADM 0.4.3 gives everything you share one link format, built to keep opening in later versions, and nothing a link
brings runs until you press Run. It also adds the SuperSprite FM+ cartridge, tools for agents, and many fixes. Links
made before 0.4.3 no longer open: see "Breaking changes".

## What's new

### Sharing

- One link for moments (a moment: a copy of the running machine, as it is now), programs, postcards and files. A link cut short on the way says so.
- A shared moment opens paused, and a shared program waits in its place, until you press Run.
- A new arrival card says what someone sent you; the redesigned Share screen says what a link does in one sentence.
- Short links now work for moments on your own ROMs or a cartridge: your browser takes the ROM code out first.

### Machines and accuracy

- The SuperSprite FM+ cartridge, on the Dragon 32, Dragon 64, Dragon 200-E and CoCo 2B.
- The Speech/Sound Pak on more Dragons, the CoCo clones and the PAL CoCo 3.
- Cartridge sound and the cassette motor follow the hardware more closely.

### Tools for agents

- Stop a run at a memory access or a stray jump, compare memory, read a graphics screen as text, and manage disks.

### Fixes

- A damaged snapshot or link is refused with a message instead of hanging the page.
- Fast typing, and typing just after power-on, no longer drop keys.

## Breaking changes

- **Share links made before 0.4.3, long or short, no longer open.** The page says they were made by an older CLOADM. Ask the sender to share again.
- **For agents:** the MCP tool `press_keys` is now `hold`, and bare digits in an address are decimal.

## Before you upgrade

- **Snapshot files (.cloadm) from every version still open.** Keep them: they carry a moment across versions.
- **Command-line scripts are now .cloadmscript files**, and MCP snapshot files end .cloadm (rename any .cloadm-state file).

More: [Compatibility](../../docs/using.md#compatibility) in the user guide and the full [CHANGELOG](../../CHANGELOG.md).

---

## Sources (for the reviewer; not part of the release text)

Word count of the text above the line: 350 (wc -w, Markdown included).

Checked against the stage at 509de7b. CHANGELOG references are to entries by their bold title in [Unreleased].

- One link format, cut short: Changed "One link format for everything you share"; the page's words `js/arrival-text.js:76-79`.
- Nothing runs before Run: Changed "Nothing a link holds runs before you press Run".
- Arrival card, Share screen: Changed "The arrival card…", "The Share screen, redesigned…".
- Short links on own ROMs/cartridge: Changed "Short links for moments on your own ROMs or a cartridge".
- SuperSprite FM+: Added, first entry. Speech/Sound Pak: Added "The Speech/Sound Pak on more machines" (the Alpha still not offered).
- PIA latch and motor: Fixed "A cartridge's sound keeps playing…", "The cassette motor follows the hardware".
- Agent tools: Added "Debugging tools for agents…", "Disks on the command line and the MCP server", "A graphics screen as text".
- Fixes: Fixed "A damaged snapshot or share link is refused…", the two typing entries.
- Old links: Removed "Breaking change: share links made before 0.4.3 no longer open"; `js/arrival-text.js:84-85`, `js/media/link.js:557`.
- `press_keys` is `hold`; decimal addresses: Changed "`press_keys` is `hold`", "One way to write an address…"; `js/mcp/tools.js:579`, `js/address.js:37`.
- Snapshots from every version: `js/machines/machine.js` (SNAPSHOT_OLDEST 1); tests/fixtures/snapshots/ has versions 1, 2, 3, 4, 6, 7 (no release wrote 5).
- `.cloadmscript`, `.cloadm-state`: Changed "`.cloadm` is only a snapshot…".
- Decisions applied: "moment" explained once; the old-links break under "Breaking changes"; no mention of old short links being deleted; the MCP rename as one clause; no short-link privacy note; all [pending] items landed and are written as landed.
