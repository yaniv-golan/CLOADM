# bb-only: PAINT timing, 16x16 open squares (docs/clean-room-basic-p2.md section 5): N boxes, each drawn and
# filled inside one TIMER span. PMODE 4 (1 up to 1) and PMODE 3, set 0 (3 up to 4). Field count, then picture.
#timeout 400
100 PMODE 4,1:SCREEN 1,1:PCLS
110 P=1:B=1
120 T=TIMER
130 FOR K=0 TO 29
140 X=4+(K AND 5)*20:Y=10+(K/6)*32
150 LINE(X AND 255,Y AND 255)-(X+16 AND 255,Y+16 AND 255),PSET,B
160 PAINT(X+8 AND 255,Y+8 AND 255),P,B
170 NEXT
180 F=TIMER-T
190 PRINT "T";F
200 POKE 1534,81:POKE 1535,113
210 GOTO 210
300 PMODE 3,1:SCREEN 1,0:COLOR 4,1:PCLS
310 P=3:B=4
320 T=TIMER
330 FOR K=0 TO 29
340 X=4+(K AND 5)*20:Y=10+(K/6)*32
350 LINE(X AND 255,Y AND 255)-(X+16 AND 255,Y+16 AND 255),PSET,B
360 PAINT(X+8 AND 255,Y+8 AND 255),P,B
370 NEXT
380 F=TIMER-T
390 PRINT "T";F
400 POKE 1534,83:POKE 1535,113
410 GOTO 410
#nowait
RUN 100
#wait-text Q1$|ERROR IN 1\d\d
#screenshot paint-time-box-4
#graphics-page paint-time-box-4
#break
#nowait
RUN 300
#wait-text S1$|ERROR IN 3\d\d
#screenshot paint-time-box-3
#graphics-page paint-time-box-3
#break
SCREEN 0,0
