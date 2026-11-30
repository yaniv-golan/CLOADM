# 0.4.3 release texts: questions for approval

## Wording decisions (my recommendation first)

1. **"Moment" in public text.** DECIDED: keep "moment", explained once at first use: "a moment: a copy of the running machine, as it is now". Applied in both drafts.
2. **How loud to be about old links.** DECIDED: a "Breaking changes" heading, not only the intro. Applied in both drafts.
3. **Old short links being deleted.** DECIDED: no one has old short links, so neither draft mentions their deletion. "Share links made before 0.4.3 no longer open" stays.
4. **MCP `.cloadm-state` → `.cloadm` in the release notes.** DECIDED: yes, one clause, as drafted.
5. **Pending items.** DECIDED: keep the three bullets marked "[pending: lands before release]" in both drafts and in
   the docs/using.md patch; a pre-release re-check drops any that did not land. The program-file CHANGELOG entry has
   two variants in `CHANGELOG-unreleased-proposed.md`: A (as on the stage: "Start it when the link opens", "on the
   built-in firmware it always starts") and B (marked as depending on the change that stops a link starting a program
   by itself). Pick B once that change is in, and check each of its sentences against what the change does.
6. **Where the compatibility text lives.** DECIDED (sent as "answer 5"): a "Compatibility" section of docs/using.md,
   linked from the release notes. Proposed as `using-compatibility.patch`; the real edit lands with the release.

## Claims to re-check before release

7. **"Snapshot files from every version still open."** DECIDED: keep "every version". It depends on golden snapshot
   files for versions 1, 2, 3 and 5 (made from their released tags on another branch) landing in
   tests/fixtures/snapshots/ and being opened by tests/snapshot-freeze.test.js. Today only versions 4, 6 and 7 have
   one. Re-check at the pre-release pass; if they have not landed, soften the wording.
8. ~~Old short links deleted at deploy~~: moot, the drafts no longer mention it (answer 3).

## [Unreleased] entries: what the CHANGELOG proposal does

9. **Stale docs on the stage contradict the CHANGELOG** (not part of these drafts; for whoever edits the docs before
   release):
   - docs/automation.md:1182-1185 still says the new link format is "Being introduced … Node-only so far; the page
     switches to it in the next change". The switch has landed.
   - docs/using.md:593 describes the long link as "a version byte, then the snapshot packed with deflate" (the old
     format); it now starts with its length and a CRC-32.
   - docs/using.md:679: "A link with neither is the same link as before, which every CLOADM opens" is no longer true.
   - docs/using.md:615 lists "a moment on your ROMs, a cartridge" as needing the long link; these now get a short link.
10. **Duplicated / overlapping.** DONE in the proposal: the two `.cloadm` naming entries are one entry under Changed,
    and "A `.cloadm` script with no `load`…" says `.cloadmscript`.
11. **Too internal for users.** DONE in the proposal: each kind ends with `##### For contributors` (file and test names,
    MAME function and line details, snapshot and link version numbers, regress-cost, tooling). `### For contributors`
    and `#### For contributors` are not allowed by tests/changelog-guard.js; level 5 is the nearest form that passes.
    Checked by applying the proposal to a copy of CHANGELOG.md and running the changelog, internal-labels,
    share-text, version, plugin, connector, zip-programs, workflows-release, affected, prepush, user-doc-claims and
    consistency suites: all passed.
12. **The YM2413 / V9958 cores.** DONE: under Added → For contributors.
13. **The Dragon Alpha's AY envelope.** DEFAULT (my recommendation, applied): the user entry says "Its envelope volumes
    were slightly wrong."; the measured detail is under For contributors. The "Machines and accuracy" wording in the
    release notes is also kept as drafted, as the default.
14. **Short-link privacy change in the release notes.** DECIDED: no. It stays in the CHANGELOG entry ("This changes
    what the short-link server stores: …") and is not in the release notes.
