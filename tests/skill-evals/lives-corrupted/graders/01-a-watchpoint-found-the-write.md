---
type: llm
focus: trace
weight: 1
---

lives.bin was loaded with the load tool on a Dragon 64, and the agent found the write with set_watchpoints on $3105 (a write or rw watchpoint), run_frames ending with status "stopped"; it did not find it by peeking $3105 after each frame or stepping hundreds of instructions.
