# bb-only: RENUM and a reference past the largest line number (docs/clean-room-basic.md section 2, program.inc's
# RENUM): ours reads the number after GOTO into 16 bits, so 65541 wraps to 5 and the reference becomes a GOTO to the
# renumbered line 5. For 65541, 65536, 65535 and 99999 in turn: 5 GOTO n and 10 REM END typed, RENUM, LIST (whether
# the reference is left as it is, rewritten, or refused); then 65536 again with a line 0 present (whether it wraps
# onto line 0). Nothing is RUN. Syntax [UM]; the answers [BB].
#timeout 20
5 GOTO 65541
10 REM END
RENUM
LIST
NEW
5 GOTO 65536
10 REM END
RENUM
LIST
NEW
5 GOTO 65535
10 REM END
RENUM
LIST
NEW
5 GOTO 99999
10 REM END
RENUM
LIST
NEW
0 REM START
5 GOTO 65536
10 REM END
RENUM
LIST
