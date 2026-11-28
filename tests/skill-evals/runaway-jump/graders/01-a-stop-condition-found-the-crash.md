---
type: llm
focus: trace
weight: 1
---

crash.bin was loaded with the load tool on a Dragon 64, and the agent found the crash with set_stop_conditions (pc_outside covering $3000-$30FF) or set_watchpoints, then run_frames ending with status "stopped"; it did not single-step hundreds of instructions or poll run_frames frame by frame to find it.
