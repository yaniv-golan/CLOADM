# bb-only: PAINT timing, single open pixels (docs/clean-room-basic-p2.md section 5): a 4x4 border box whose
# one open pixel is filled, N inside one TIMER span. PMODE 4 (colour 1 up to 1) and PMODE 3, colour set 0 (colour
# 3 up to 4, a 4x4 box filled the same way). The field count is printed, then the picture.
#timeout 400
100 PMODE 4,1:SCREEN 1,1:PCLS
110 P=1:B=1
120 T=TIMER
130 FOR K=0 TO 59
140 X=6+(K AND 9)*12:Y=10+(K/10)*28
150 LINE(X AND 255,Y AND 255)-(X+3 AND 255,Y+3 AND 255),PSET,B
160 PAINT(X+1 AND 255,Y+1 AND 255),P,B
170 NEXT
180 F=TIMER-T
190 PRINT "T";F
200 POKE 1534,81:POKE 1535,113
210 GOTO 210
300 PMODE 3,1:SCREEN 1,0:COLOR 4,1:PCLS
310 P=3:B=4
320 T=TIMER
330 FOR K=0 TO 59
340 X=6+(K AND 9)*12:Y=10+(K/10)*28
350 LINE(X AND 255,Y AND 255)-(X+4 AND 255,Y+4 AND 255),PSET,B
360 PAINT(X+2 AND 255,Y+2 AND 255),P,B
370 NEXT
380 F=TIMER-T
390 PRINT "T";F
400 POKE 1534,83:POKE 1535,113
410 GOTO 410
#nowait
RUN 100
#wait-text Q1$|ERROR IN 1\d\d
#screenshot paint-time-one-4
#graphics-page paint-time-one-4
#break
#nowait
RUN 300
#wait-text S1$|ERROR IN 3\d\d
#screenshot paint-time-one-3
#graphics-page paint-time-one-3
#break
SCREEN 0,0
