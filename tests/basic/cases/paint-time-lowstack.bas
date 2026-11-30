# bb-only: PAINT timing, a fill that runs into the low-stack limit (docs/clean-room-basic-p2.md section 5). A
# checkerboard of border dots (every other pixel on every other row) gives PAINT an isolated one-pixel gap beside
# each dot, and a DIMmed array takes the free memory down to near the stack, so the seeds run out part way: PAINT
# gives ?OM ERROR and the picture holds the fill as far as it went. TIMER is read across the statement, so the field
# count is what the fill took up to its error; the picture records where it stopped. Then a box fill in PMODE 3 with
# memory free, a complete fill to compare against. Syntax [UM]; the timing and the pictures [BB].
#timeout 600
10 DIM Z(2000)
20 PMODE 4,1:PCLS:SCREEN 1,1
30 FOR Y=0 TO 191 STEP 2
40 FOR X=0 TO 255 STEP 2
50 PSET(X AND 255,Y AND 255)
60 NEXT
70 NEXT
80 T=TIMER:PAINT(1,1),1,1:F=TIMER-T
90 PRINT "T";F
100 POKE 1534,81:POKE 1535,113
109 GOTO 109
200 PMODE 3,1:PCLS:SCREEN 1,1:COLOR 5,1
210 T=TIMER
220 FOR K=0 TO 29
230 X=10+(K AND 7)*30:Y=10+(K/8)*40
240 LINE(X AND 255,Y AND 255)-(X+20 AND 255,Y+20 AND 255),PSET,B
250 PAINT(X+10 AND 255,Y+10 AND 255),3,4
260 NEXT
270 F=TIMER-T
280 PRINT "T";F
290 POKE 1534,83:POKE 1535,113
299 GOTO 299
#nowait
RUN
#wait-text Q1$|ERROR
#screenshot paint-time-lowstack-4
#graphics-page paint-time-lowstack-4
#break
#nowait
RUN 200
#wait-text S1$|ERROR IN 2\d\d
#screenshot paint-time-lowstack-3
#graphics-page paint-time-lowstack-3
#break
SCREEN 0,0
