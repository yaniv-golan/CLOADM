# bb-only: what PLAY one note, three notes, and at tempo T1 costs on the original (docs/clean-room-basic.md section 2's method).
# Each loop is 5 passes, started just after a field begins (300-320); the count is the fields it took,
# printed one per line at the end on a cleared screen. Syntax [UM]; the counts [BB].
#timeout 1800
11 DIM T(3):P=5
12 PMODE 4,1
20 GOSUB 300:FOR I=1 TO P:PLAY "C":NEXT:T(0)=TIMER
21 GOSUB 300:FOR I=1 TO P:PLAY "CDE":NEXT:T(1)=TIMER
22 GOSUB 300:FOR I=1 TO P:PLAY "T1C":NEXT:T(2)=TIMER
23 CLS:FOR J=0 TO 2:PRINT T(J):NEXT:END
300 W=TIMER
310 IF TIMER=W THEN 310
320 TIMER=0:RETURN
RUN
