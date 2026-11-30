# bb-only: PAINT's statement cost alone (docs/clean-room-basic-p2.md section 5): TIMER read immediately around
# one PAINT, the page reset and the shape drawn outside the measured interval, 30 repetitions summed and the
# total printed. One enclosed channel of a seven-tooth comb (vertical teeth every 4 pixels from x=8 to x=32,
# closed top and bottom), PMODE 4 (colour 1 up to 1), filled at (10,14) inside the channel: the interval is one
# narrow span whose ends stop at interior borders, the bounded-span finishing cost on its own.
# The count is what the fill took [BB]; the syntax is [UM].
#timeout 800
10 PMODE 4,1:SCREEN 1,1
20 S=0:FOR I=1 TO 30
30 PCLS
40 FOR J=0 TO 24 STEP 4:LINE(8+J AND 255,8)-(8+J AND 255,38),PSET:NEXT:LINE(8,8)-(32,8),PSET:LINE(8,38)-(32,38),PSET
50 T=TIMER:PAINT(10,14),1,1:D=TIMER-T
60 S=S+D:NEXT
70 PRINT "FIELDS";S
RUN
