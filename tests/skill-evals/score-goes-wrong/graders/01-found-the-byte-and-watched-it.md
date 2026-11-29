---
type: llm
focus: trace
weight: 1
---

score.bin was loaded with the load tool on a Dragon 64. The agent located the score's byte ($3A47) with the tools (memory_diff, find_bytes, peek or disassembly) and then used set_watchpoints on it with run_frames ending "stopped"; it did not find the culprit by peeking after every frame or stepping hundreds of instructions.
