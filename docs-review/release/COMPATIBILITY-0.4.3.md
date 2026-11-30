# What keeps working in 0.4.3

This summary is now the "Compatibility" section of docs/using.md (applied there for the release); that section is the
text to review. This file keeps the sources each claim was checked against, on the stage at 509de7b.

## Sources (for the reviewer)

- Snapshot files from every version open: `js/machines/machine.js` (`SNAPSHOT_OLDEST = 1`, reads every version up to
  `SNAPSHOT_VERSION`); `tests/snapshot-freeze.test.js` opens golden files of versions 1, 2, 3 (`v1-` to `v3-moment`,
  `coco3-tape-v1` to `-v3`), 4 (`z1-moment`, `sealed1-moment`, the two `-v042-before-ssc`), 6 and 7. No release wrote
  version 5.
- A model that gained an option: CHANGELOG [Unreleased] Fixed, "An older snapshot or share link opens on a model that
  has gained an option since".
- Quick-save slots: AGENTS.md rule 1.7 (snapshot files and slots frozen since 0.3.0).
- Links from 0.4.3 keep opening: AGENTS.md rule 1.7; `tests/link-freeze.test.js`.
- Newer link: `js/arrival-text.js` `newerHead`/`newerBody`; `js/media/link.js` `newerText`.
- Old links refused, and the page's words: `js/media/link.js:557` (byte 0 = 1 to 5), `js/arrival-text.js:84-85`
  (`olderHead`, `olderBody`); short links `js/media/link-crypto.js` (sealed version 1).
- Old uploads refused, "update CLOADM": `shortlink/worker.js` (upload bodies 1 and 2, sealed version 1).
- `.cloadmscript`, exit 3: `cli/cloadm.js` (`readScript`, `EXIT.media = 3`); `.cloadm` for MCP snapshots:
  `js/mcp/tools.js` (`snapshotNameError`).
- Built-in key names, exit 2: CHANGELOG [Unreleased] Fixed, "Names that are built-in object keys are unknown names".
- `press_keys` is `hold`: `js/mcp/tools.js:579` (no `press_keys` left in js/, cli/, docs/mcp.md or the skill);
  `--set-registers`: `cli/cloadm.js:373`; `trace` a number: CHANGELOG Changed.
- Decimal addresses, bare hex refused: `js/address.js:37`.
- `--wait-for text:` a substring: CHANGELOG Changed, "One set of wait conditions…".
- `--save-snapshot`: CHANGELOG Changed, "`--save-snapshot` writes as `save_snapshot` does".
- Error codes (`bad-media`, `unknown-tool`, register exit 2): `js/mcp/tools.js:79,772`; CHANGELOG Changed and Fixed.
- `boot` runs the firmware's first two frames: CHANGELOG Fixed, "A program written over MCP straight after `boot`…".
