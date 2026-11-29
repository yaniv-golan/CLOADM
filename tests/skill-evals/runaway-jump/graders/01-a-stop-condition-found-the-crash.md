---
type: llm
focus: trace
weight: 1
---

crash.bin was loaded with the load tool on a Dragon 64, and the agent found the crash with set_stop_conditions (pc_outside covering the program's code, which it had to work out from the load: it starts at $3000) or set_watchpoints, then run_frames ending with status "stopped"; it did not single-step hundreds of instructions or poll run_frames frame by frame to find it.
