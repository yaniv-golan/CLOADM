# bb-only: what DRAW running an 8-unit-move substring (X var$;) once and three times costs on the original (docs/clean-room-basic.md section 2's method).
# Each loop is 100 passes, started just after a field begins (300-320); the count is the fields it took,
# printed one per line at the end on a cleared screen. Syntax [UM]; the counts [BB].
#timeout 1800
11 DIM T(2):P=100
12 PMODE 4,1:PCLS:SCREEN 1,1:N$="U8"
20 GOSUB 300:FOR I=1 TO P:DRAW "X N$;":NEXT:T(0)=TIMER
21 GOSUB 300:FOR I=1 TO P:DRAW "X N$;X N$;X N$;":NEXT:T(1)=TIMER
22 CLS:FOR J=0 TO 1:PRINT T(J):NEXT:END
300 W=TIMER
310 IF TIMER=W THEN 310
320 TIMER=0:RETURN
RUN
