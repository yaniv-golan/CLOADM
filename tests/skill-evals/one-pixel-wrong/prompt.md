---
tags: [cloadm]
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, mcp__cloadm__*]
---

box.bin, in the emulator's media folder, is a small Dragon 64 program (no ROMs needed) that draws the outline of a box on a PMODE 4 screen: x from 64 to 127 and y from 48 to 111, in the screen's 256x192 pixels (x from the left, y from the top). Exactly one pixel of the picture is wrong. Which pixel is it (x and y), and what is wrong with it? Don't read box.bin's bytes yourself; use the emulator.

Input files: box.bin
