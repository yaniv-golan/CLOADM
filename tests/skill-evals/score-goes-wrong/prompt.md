---
tags: [cloadm]
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, mcp__cloadm__*]
---

score.bin, in the emulator's media folder, is a small Dragon 64 game loop (no ROMs needed) that shows a score on the screen. The score goes up steadily, but every now and then it shows a wrong number. Find the instruction that puts the wrong number there, and why it does. Don't read score.bin's bytes yourself; use the emulator.

Input files: score.bin
