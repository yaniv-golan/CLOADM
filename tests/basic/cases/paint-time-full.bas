# bb-only: PAINT timing, whole-screen fills (docs/clean-room-basic-p2.md section 5): N fills from a point with
# no border in reach. PMODE 4 (1 up to 1) and PMODE 3, set 0 (3 up to 4). Field count, then picture.
#timeout 400
100 PMODE 4,1:SCREEN 1,1:PCLS
110 P=1:B=1
120 T=TIMER
130 FOR K=0 TO 5
140 Z=0
150 PCLS
160 PAINT(64 AND 255,96 AND 255),P,B
170 NEXT
180 F=TIMER-T
190 PRINT "T";F
200 POKE 1534,81:POKE 1535,113
210 GOTO 210
300 PMODE 3,1:SCREEN 1,0:COLOR 4,1:PCLS
310 P=3:B=4
320 T=TIMER
330 FOR K=0 TO 5
340 Z=0
350 PCLS
360 PAINT(64 AND 255,96 AND 255),P,B
370 NEXT
380 F=TIMER-T
390 PRINT "T";F
400 POKE 1534,83:POKE 1535,113
410 GOTO 410
#nowait
RUN 100
#wait-text Q1$|ERROR IN 1\d\d
#screenshot paint-time-full-4
#graphics-page paint-time-full-4
#break
#nowait
RUN 300
#wait-text S1$|ERROR IN 3\d\d
#screenshot paint-time-full-3
#graphics-page paint-time-full-3
#break
SCREEN 0,0
