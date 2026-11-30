# bb-only: what a vertical LINE costs on the original (section 2's method). In PMODE 4, lengths 8, 64 and 190 px
# along x=column, 200 passes each, each loop started just after a field begins (300-320). One count per line. [UM]; [BB].
#timeout 1500
10 DIM T(3):P=200
15 PMODE 4,1:PCLS:SCREEN 1,1
20 GOSUB 300:FOR I=1 TO P:LINE(100,10)-(100,18),PSET:NEXT:T(0)=TIMER
21 GOSUB 300:FOR I=1 TO P:LINE(60,10)-(60,74),PSET:NEXT:T(1)=TIMER
22 GOSUB 300:FOR I=1 TO P:LINE(20,10)-(20,190),PSET:NEXT:T(2)=TIMER
23 CLS:FOR J=0 TO 2:PRINT T(J):NEXT:END
300 W=TIMER
310 IF TIMER=W THEN 310
320 TIMER=0:RETURN
RUN
