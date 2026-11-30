# bb-only: what GET a 10x10 and a 40x40 rectangle into an array costs on the original (docs/clean-room-basic.md section 2's method).
# Each loop is 400 passes, started just after a field begins (300-320); the count is the fields it took,
# printed one per line at the end on a cleared screen. Syntax [UM]; the counts [BB].
#timeout 1800
10 CLEAR 200,28671
11 DIM T(2),G(2000):P=400
12 PMODE 4,1:PCLS:SCREEN 1,1
20 GOSUB 300:FOR I=1 TO P:GET(0,0)-(10,10),G:NEXT:T(0)=TIMER
21 GOSUB 300:FOR I=1 TO P:GET(0,0)-(40,40),G:NEXT:T(1)=TIMER
22 CLS:FOR J=0 TO 1:PRINT T(J):NEXT:END
300 W=TIMER
310 IF TIMER=W THEN 310
320 TIMER=0:RETURN
RUN
