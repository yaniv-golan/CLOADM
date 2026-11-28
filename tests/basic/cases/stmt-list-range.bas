# bb-only: LIST's ranges (docs/clean-room-basic.md section 4, program.inc's LIST) and LIST in a program at new angles
# after bb13c stmt-list-end: with lines 10 to 40, LIST 20, LIST 10-20, LIST -20, LIST 20-, LIST 15-25 (no line at
# either end), LIST 30-20 (a range backwards) and LIST 25 (no such line); then LLIST 20-30 (the printer's bytes are
# the record's printer). Then in a program: 10 FOR I=1 TO 2:LIST 20:NEXT (does LIST end the loop?) and
# 10 GOSUB 30 with 30 LIST 20-20:RETURN (does it come back?). Syntax [UM]; the answers [BB].
#timeout 30
10 PRINT 1
20 PRINT 2
30 PRINT 3
40 PRINT 4
LIST 20
LIST 10-20
LIST -20
LIST 20-
LIST 15-25
LIST 30-20
LIST 25
LLIST 20-30
NEW
10 FOR I=1 TO 2:LIST 20:NEXT:PRINT "N"
20 PRINT I
RUN
NEW
10 GOSUB 30:PRINT "B"
20 END
30 LIST 20-20:RETURN
RUN
