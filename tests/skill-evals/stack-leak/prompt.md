---
tags: [cloadm]
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, mcp__cloadm__*]
---

stack.bin, in the emulator's media folder, is a small Dragon 64 program (no ROMs needed) that shows a running time on the screen. It runs fine for a while, then crashes. Find the cause: not only where it ends up crashing, but the bug in the program that leads there. Don't read stack.bin's bytes yourself; use the emulator.

Input files: stack.bin
