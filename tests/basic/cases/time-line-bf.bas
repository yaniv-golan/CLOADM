# bb-only: what the BF (filled box) form costs on the original (section 2's method). In PMODE 4, a 64x64 and a
# 190x180 box drawn with ,PSET,BF, 200 passes each, each loop started just after a field begins (300-320). One count
# per line. [UM]; [BB].
#timeout 1500
10 DIM T(2):P=200
15 PMODE 4,1:PCLS:SCREEN 1,1
20 GOSUB 300:FOR I=1 TO P:LINE(10,10)-(74,74),PSET,BF:NEXT:T(0)=TIMER
21 GOSUB 300:FOR I=1 TO P:LINE(10,10)-(200,190),PSET,BF:NEXT:T(1)=TIMER
22 CLS:FOR J=0 TO 1:PRINT T(J):NEXT:END
300 W=TIMER
310 IF TIMER=W THEN 310
320 TIMER=0:RETURN
RUN
