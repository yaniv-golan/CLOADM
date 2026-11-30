# 0.4.3 release texts: decisions, as applied

All questions are answered and applied in the pre-release pass (stage at 509de7b):

1. "Moment" is kept, explained once where it first appears ("a moment: a copy of the running machine, as it is now"),
   in the release notes, the CHANGELOG and docs/using.md's Compatibility section.
2. The old-links break is under "Breaking changes" in the release notes, and is the first, bold sentence of
   CHANGELOG [Unreleased] Removed ("Breaking change: …") and of the Compatibility section. A "Breaking changes"
   heading is not used in the CHANGELOG: `tests/changelog-guard.js` allows only Keep a Changelog names at level 4.
3. No mention of old short links being deleted, anywhere.
4. The MCP `.cloadm-state` → `.cloadm` rename is one clause in the release notes.
5. Every [pending] item landed and is written as landed: moments open paused until Run, a link never starts a program
   by itself, the new arrival card and Share screen. The program-file CHANGELOG entry is the landed one.
6. The compatibility summary is docs/using.md's "Compatibility" section; the release notes link to it.
7. "Every version" stands: golden snapshot files for versions 1, 2 and 3 landed; no release wrote version 5.
8. The CHANGELOG [Unreleased] has `##### For contributors` at the end of each kind (Added, Changed, Removed, Fixed),
   the nearest form `tests/changelog-guard.js` allows; user entries are in plain words with their facts kept.
9. No short-link privacy note in the release notes (it stays in its CHANGELOG entry).
10. The Dragon Alpha's AY fix reads "Its envelope volumes were slightly wrong." for users; the detail is under For
    contributors.

Added in this pass (beyond the earlier drafts): the SuperSprite FM+ cartridge and the first-visit reload fix in the
CHANGELOG's user entries; for agents, `press_keys` → `hold` and decimal addresses in the release notes' Breaking
changes, and every behaviour-changing command-line and MCP change in docs/using.md's Compatibility section.
