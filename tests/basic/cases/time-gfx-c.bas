# bb-only: what a full CIRCLE at radius 20, 60 and 160 px costs on the original (docs/clean-room-basic.md section 2's method).
# Each loop is 100 passes, started just after a field begins (300-320); the count is the fields it took,
# printed one per line at the end on a cleared screen. Syntax [UM]; the counts [BB].
#timeout 1800
11 DIM T(3):P=100
12 PMODE 4,1:PCLS:SCREEN 1,1
20 GOSUB 300:FOR I=1 TO P:CIRCLE(128,96),20:NEXT:T(0)=TIMER
21 GOSUB 300:FOR I=1 TO P:CIRCLE(128,96),60:NEXT:T(1)=TIMER
22 GOSUB 300:FOR I=1 TO P:CIRCLE(128,96),160:NEXT:T(2)=TIMER
23 CLS:FOR J=0 TO 2:PRINT T(J):NEXT:END
300 W=TIMER
310 IF TIMER=W THEN 310
320 TIMER=0:RETURN
RUN
