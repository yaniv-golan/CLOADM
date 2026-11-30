# What keeps working in 0.4.3

0.4.3 changes how share links are made, and links made before it stop opening (see "Breaking changes"). Snapshot files are not affected.

## Keeps working

- **Snapshot files (.cloadm) from every CLOADM version open in 0.4.3**, and will keep opening in later versions. That
  includes snapshots taken on a model that has since gained an option (such as the Speech/Sound Pak): the option is
  taken as it was before it existed.
- **Quick-save slots** stored in your browser keep opening, as snapshot files do.
- **Program pages** (cloadm.dev/2048/, /liza/, /minesweeper/) are unchanged.

## Breaking changes: links made before 0.4.3

- **Share links made before 0.4.3 no longer open**, long (`#z=`) or short (`s.cloadm.dev/…`). The page says: "This link
  was made by an older CLOADM, before 0.4.3, and doesn't open any more. Ask the sender for a new one."
- **Short links made before 0.4.3 are deleted from the server** when 0.4.3 goes live. A copy cached on the way may still
  answer for up to a day, and then says the same.
- **The moments in those old links are not converted for you** (a moment: a copy of the running machine, as it is now). The project keeps them only as its own test files, to
  prove snapshots stay readable. To share a moment again, its owner shares it again from 0.4.3.
- **Making short links needs 0.4.3.** An older page or plugin that tries to upload a short link is refused, with a
  message to update CLOADM.

## Changed names on the command line and the MCP server

- **Scripts of steps are `.cloadmscript` files**; `.cloadm` is only ever a snapshot. `cloadm --script` refuses a
  snapshot (by its name, or by what it holds) with exit code 3 (`bad-media`) and says to open it with
  `--load-snapshot`. Rename your scripts from `.cloadm` to `.cloadmscript`.
- **The MCP tools `save_snapshot` and `restore_snapshot` take names ending `.cloadm`** (they took `.cloadm-state`). Any
  other name is `bad-argument`; the message for a `.cloadm-state` name says to rename it. The file's contents are the
  same, so renaming is all it needs.
- An option, tool or resource named like a built-in JavaScript key (`constructor`, `__proto__`, `toString`) is now an
  unknown name: on the command line a usage error (exit 2) instead of an internal error (exit 4).
- Damaged snapshots are refused with the field named, instead of hanging; every snapshot CLOADM wrote opens as before.

## What to do

1. **Keep your snapshot files.** A .cloadm file is the way to carry a moment from an older version into 0.4.3 and later.
2. **Re-share from 0.4.3.** If you posted links made before 0.4.3, open the moment (from its snapshot file, or by
   loading the program again) and press Copy link again. Links made in 0.4.3 keep opening in every later version.
3. **Rename** command-line scripts to `.cloadmscript` and MCP snapshot files to `.cloadm`.

## [pending: lands before release]

- A shared moment opens paused, and runs when you press Run.
- A link never starts a program by itself (today, a program-file link on the built-in firmware starts it).
- New arrival and Share screens.

---

## Sources (for the reviewer)

- Link format frozen from 0.4.3, old numbers only recognised: AGENTS.md:61-81 (rule 1.7); CHANGELOG.md:116-126, 266-273.
- The "older CLOADM" message: `js/media/link.js:104` (`LINK_OLD_TEXT`), refused at `js/media/link.js:557`; short links
  `js/media/link-crypto.js:40-46`.
- Old uploads refused, "update CLOADM": `shortlink/worker.js:221`, `shortlink/worker.js:234`.
- Old short links deleted at the 0.4.3 deploy, cache up to a day: docs/shortlink-deploy.md:116-148,
  `shortlink/purge-pre-043.js:7,18`.
- Snapshots from every version: `js/machines/machine.js:664` (reads SNAPSHOT_OLDEST..SNAPSHOT_VERSION),
  `js/machines/machine.js:728-735` (converters, OLDEST never rises), `:780-781` (VERSION 7, OLDEST 1);
  CHANGELOG.md:450-454; tests/snapshot-freeze.test.js:11-15,52-58 (golden files of versions 4, 6, 7).
- Snapshots on a model that gained an option: CHANGELOG.md:510-519.
- Quick-save slots frozen with snapshot files since 0.3.0: AGENTS.md:61.
- Old moments kept only as test files: tests/fixtures/snapshots/ (z1-moment, sealed1-moment), tests/fixtures/old-links/;
  docs/verification.md:2482-2485.
- `.cloadmscript`, exit 3: `cli/cloadm.js:26` (media = 3), `:38`, `:473-481`; CHANGELOG.md:128-134.
- `.cloadm` for MCP snapshots: `js/mcp/tools.js:47-49,980`; CHANGELOG.md:353-356.
- Inherited-key names: CHANGELOG.md:296-300; `cli/cloadm.js:26` (usage = 2, internal = 4).
- Damaged snapshots refused: CHANGELOG.md:277-289.
- Pending: `js/file-share.js:106,197` (built-in firmware link always starts).
