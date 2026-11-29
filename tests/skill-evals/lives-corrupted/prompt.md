---
tags: [cloadm]
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, mcp__cloadm__*]
---

lives.bin, in the emulator's media folder, is a small Dragon 64 game loop (no ROMs needed). It keeps the player's lives in the byte at 0x3105: the game sets them to 3 when it starts, and saving the level writes them back as they are, but after the game has run for a little while the lives are wrong. Find the instruction that makes them wrong, the value it writes, and why it does. Don't read lives.bin's bytes yourself; use the emulator.

Input files: lives.bin
