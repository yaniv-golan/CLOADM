* KBPOLL, at $BBE5: the keyboard polled, as $8006 does (KEYIN: A = a new key's code, or 0). Programs call $BBE5 for
* it [third-party interface: Dig-It's published source, StoneRaiderII.asm, KEY2 JSR $BBE5, beside JSR $8006; the 1983
* Blitz type-in's source names $BBE5 as the Dragon 32's keyboard routine]. tools/build-basic.js puts it there (PINS),
* between two routines. ABS occupies the three bytes immediately before the entry.
* Absolute value of FAC.
ABS     CLR     <FACSGN
        RTS

KBPOLL  JMP     KEYIN
