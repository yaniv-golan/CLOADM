# bb-only: what a horizontal LINE costs on the original (docs/clean-room-basic.md section 2's method). In PMODE 4,
# lengths 8, 64 and 190 px along y=row, 200 passes each, each loop started just after a field begins (300-320): the
# count is the fields the loop took. Printed one per line at the end on a cleared screen. Syntax [UM]; the counts [BB].
#timeout 1500
10 DIM T(3):P=200
15 PMODE 4,1:PCLS:SCREEN 1,1
20 GOSUB 300:FOR I=1 TO P:LINE(10,60)-(18,60),PSET:NEXT:T(0)=TIMER
21 GOSUB 300:FOR I=1 TO P:LINE(10,40)-(74,40),PSET:NEXT:T(1)=TIMER
22 GOSUB 300:FOR I=1 TO P:LINE(10,20)-(200,20),PSET:NEXT:T(2)=TIMER
23 CLS:FOR J=0 TO 2:PRINT T(J):NEXT:END
300 W=TIMER
310 IF TIMER=W THEN 310
320 TIMER=0:RETURN
RUN
