# bb-only: PAINT's statement cost alone (docs/clean-room-basic-p2.md section 5): TIMER read immediately around
# one PAINT, the page reset and the shape drawn outside the measured interval, 30 repetitions summed and the
# total printed. A 40x40 open interior inside a border box (LINE from (8,8) to (49,49) as a box), PMODE 4 (colour
# 1 up to 1), filled from its centre: one pixel wider than paint-iso-39, so the interior spans change where they
# end against their bytes and the finishing cost differs.
# The count is what the fill took [BB]; the syntax is [UM].
#timeout 800
10 PMODE 4,1:SCREEN 1,1
20 S=0:FOR I=1 TO 30
30 PCLS
40 LINE(8,8)-(49,49),PSET,B
50 T=TIMER:PAINT(9,9),1,1:D=TIMER-T
60 S=S+D:NEXT
70 PRINT "FIELDS";S
RUN
