# bb-only: PAINT's statement cost alone, the shortest timing probes (docs/clean-room-basic-p2.md section 5): TIMER
# read immediately around one PAINT, the page reset and the shape drawn outside the measured interval, 120
# repetitions summed and the total printed. A single open pixel inside a 3x3 border box, PMODE 4 (colour 1 up to
# 1), so the interval is one span of one pixel and the field quantisation of a single call is visible in the sum.
# The count is what the fill took [BB]; the syntax is [UM].
#timeout 800
10 PMODE 4,1:SCREEN 1,1
20 S=0:FOR I=1 TO 120
30 PCLS
40 LINE(8,8)-(10,10),PSET,B
50 T=TIMER:PAINT(9,9),1,1:D=TIMER-T
60 S=S+D:NEXT
70 PRINT "FIELDS";S
RUN
