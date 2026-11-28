# bb-only: the order of RENUM's errors (docs/clean-room-basic.md section 2, program.inc's RENUM): with lines 1, 2
# and 3, RENUM 10,0,33000 (the last new number past 65535: ours gives ?OM before its range check), RENUM 63999,0,1
# (past 63999: ours ?FC), RENUM 10,0,0 (a step of 0) and RENUM 0,0,10 (a new start of 0). After each, LIST shows
# whether the program is intact (or renumbered). Syntax [UM]; the answers [BB].
#timeout 20
1 PRINT 1:GOTO 2
2 PRINT 2:GOTO 3
3 PRINT 3
RENUM 10,0,33000
LIST
RENUM 63999,0,1
LIST
RENUM 10,0,0
LIST
RENUM 0,0,10
LIST
