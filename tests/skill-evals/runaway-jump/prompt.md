---
tags: [cloadm]
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, mcp__cloadm__*]
---

crash.bin, in the emulator's media folder, is a small Dragon 64 program (no ROMs needed) that crashes a moment after it starts: its code is all in 0x3000-0x30FF, and at some point it ends up running somewhere else. Find the instruction that sends it out of its own code, and what about the machine's state at that moment makes it go wrong. Tell me the instruction's address and the register values that explain it. Don't read crash.bin's bytes yourself; use the emulator.

Input files: crash.bin
