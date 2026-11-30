# 0.4.3 release texts: questions for the owner

## Wording decisions (my recommendation first)

1. **"Moment" in public text.** The page says "this moment"; the release notes use it unexplained. Recommend keeping
   it (it is the page's word) and adding "(a snapshot of the running machine)" once, in the intro, if you think new
   readers will see the notes.
2. **How loud to be about old links.** Recommend the intro says it in one sentence and "Before you upgrade" puts it
   first, in bold, as drafted. Alternative: a separate "Breaking change" heading.
3. **"Deleted" vs "removed" for old short links.** Recommend "deleted" (what the purge does; docs/shortlink-deploy.md
   says "deleted"). Say *when* only if the deploy date is fixed; the draft says "when 0.4.3 goes live".
4. **Should the release notes mention MCP `.cloadm-state` → `.cloadm`?** Recommend yes, one clause (it breaks agents'
   saved paths). The inherited-key names (`constructor`) fix is in COMPATIBILITY only; recommend leaving it out of the
   release notes.
5. **Pending items.** Three bullets are marked "[pending: lands before release]". If any slips, delete its bullet; if
   "a link never starts a program by itself" lands, the program-file entry in CHANGELOG ("Start it when the link opens",
   "on the built-in firmware it always starts", CHANGELOG.md:53-64) must change too, or the two will contradict.
6. **Link to COMPATIBILITY-0.4.3.md.** It lives under docs-review/ for now. Recommend folding its text into a
   "Compatibility" section of docs/using.md and pointing the release notes there before publishing.

## Claims I could not fully back

7. **"Snapshot files from every version still open."** The code reads versions 1 to 7 (`js/machines/machine.js:664`,
   `SNAPSHOT_OLDEST = 1`), but golden snapshot files exist only for versions 4, 6 and 7
   (tests/fixtures/snapshots/). Versions 1, 2, 3 and 5 have no committed file proving they open. Recommend either
   adding golden files for them (if any old ones exist) or softening to "snapshot files keep opening" without "every".
8. **"Old short links are deleted when 0.4.3 goes live"** is a manual deploy step (docs/shortlink-deploy.md:116-148),
   not code that runs by itself. Fine to promise only if you will run it.

## [Unreleased] entries that look wrong, duplicated or too internal

9. **Stale docs on the stage contradict the CHANGELOG:**
   - docs/automation.md:1182-1185 still says the new link format is "Being introduced … Node-only so far; the page
     switches to it in the next change". The switch has landed (CHANGELOG.md:116-126, 266-273).
   - docs/using.md:593 describes the long link as "a version byte, then the snapshot packed with deflate" (the old
     format); it now starts with its length and a CRC-32.
   - docs/using.md:679: "A link with neither is the same link as before, which every CLOADM opens" is no longer true:
     every 0.4.3 link is the new format, which pre-0.4.3 pages cannot open.
   - docs/using.md:615 lists "a moment on your ROMs, a cartridge" as needing the long link, which CHANGELOG.md:172-187
     and README.md:140 now say gets a short link.
10. **Duplicated / overlapping:** CHANGELOG.md:128-134 (".cloadmscript") and 353-356 ("One name for a snapshot file")
    are one story: what `.cloadm` means. Recommend one entry under Changed. Also CHANGELOG.md:165 still says "A
    `.cloadm` script with no `load`…" — should be `.cloadmscript`.
11. **Too internal for users** (fine for contributors, but they dominate [Unreleased]): file and test names in almost
    every entry; "For contributors" entries (CHANGELOG.md:140-155, 347-351, 379-406); MAME function names and line
    numbers (424-448); "Snapshot version 7" (450-454); "sealed version 2", "upload body version 3" (121-122);
    the regress-cost CPU-time entry (387-395). Recommend a "For contributors" subsection at the end of each heading,
    or moving these to docs/verification.md, so the user-facing entries read first.
12. **The YM2413 / V9958 entries** (CHANGELOG.md:82-86) describe cores no user can reach yet. Recommend marking them
    "for contributors" or leaving them for the release that wires the cartridge up.
13. **The Dragon Alpha's AY envelope fix** (CHANGELOG.md:534-537) says "half a hundredth of the range"; recommend
    "slightly wrong volume" for users.
14. **"Short links for moments on your own ROMs"** (CHANGELOG.md:172-187) says "This changes what the short-link server
    stores". That is a privacy statement; recommend it also goes in the release notes or the privacy section of
    docs/using.md, not only in the CHANGELOG. I left it out of the release notes for length; please decide.
