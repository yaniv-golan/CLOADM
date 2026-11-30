# bb-only: PAINT's statement cost alone, the largest single probe (docs/clean-room-basic-p2.md section 5): TIMER
# read immediately around ONE PAINT of the whole cleared page, PMODE 4 (colour 1 up to 1), no shape drawn (the
# REM line holds the shape's place so the program is otherwise identical), the single field count printed. The
# interval is the full 6,144-byte walk.
# The count is what the fill took [BB]; the syntax is [UM].
#timeout 800
10 PMODE 4,1:SCREEN 1,1
20 S=0:FOR I=1 TO 1
30 PCLS
40 REM
50 T=TIMER:PAINT(9,9),1,1:D=TIMER-T
60 S=S+D:NEXT
70 PRINT "FIELDS";S
RUN
