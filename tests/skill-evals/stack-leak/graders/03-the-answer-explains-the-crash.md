---
type: llm
focus: answer
weight: 1
---

The final answer explains how the leak becomes the crash: the stack starts at $3F00 just above the code ($3E00 up) and grows down into it, overwriting the program, which then runs garbage.
