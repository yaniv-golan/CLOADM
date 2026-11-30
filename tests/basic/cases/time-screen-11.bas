# bb-only: what SCREEN 1,1 costs on the original (docs/clean-room-basic.md section 2's method). Spiralizer
# (COMPUTE! Program 4) runs SCREEN 1,1 in its LINE subroutine on every pass of its main loop (line 1000). This case
# isolates that one statement. In fields counted by TIMER (each loop started just after a field begins, 300-320),
# 2000 passes each: the empty loop for its own cost, then SCREEN 1,1 twice with the picture already in the mode.
# Each SCREEN 1,1 is a count less the empty loop's. Syntax [UM]; the counts [BB].
#timeout 300
10 DIM T(9):P=2000
15 PCLS:PMODE 4,1
20 GOSUB 300:FOR I=1 TO P:NEXT:T(0)=TIMER
30 GOSUB 300:FOR I=1 TO P:SCREEN 1,1:NEXT:T(1)=TIMER
40 GOSUB 300:FOR I=1 TO P:SCREEN 1,1:NEXT:T(2)=TIMER
50 CLS:FOR J=0 TO 2:PRINT T(J);:NEXT:PRINT:END
300 W=TIMER
310 IF TIMER=W THEN 310
320 TIMER=0:RETURN
RUN
