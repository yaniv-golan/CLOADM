# bb-only: what LOG, EXP, SQR and ^ cost at other arguments than bb14b time-math's (docs/clean-room-basic.md section
# 10, item 14): time-math timed one argument a function, and ours' LOG(2) takes about 600 cycles less than its
# LOG(.625), which matches the original's to the field. In fields counted by TIMER, as time-math times its loops, each
# loop started just after a field begins (300-320): the empty loop (A=X) for its own cost, then A=LOG(X) with X=2,
# A=LOG(Y) with Y=1.5, A=LOG(V) with V=1.0001, A=EXP(W) with W=0, A=EXP(U) with U=-50, A=SQR(X) and A=X^H with H=.5,
# each loop of P passes. The counts are printed at the end on a cleared screen. Syntax [UM]; the counts [BB].
#timeout 300
10 DIM T(9):X=2:Y=1.5:V=1.0001:W=0:U=-50:H=.5:P=120
20 GOSUB 300:FOR I=1 TO P:A=X:NEXT:T(0)=TIMER
30 GOSUB 300:FOR I=1 TO P:A=LOG(X):NEXT:T(1)=TIMER
40 GOSUB 300:FOR I=1 TO P:A=LOG(Y):NEXT:T(2)=TIMER
50 GOSUB 300:FOR I=1 TO P:A=LOG(V):NEXT:T(3)=TIMER
60 GOSUB 300:FOR I=1 TO P:A=EXP(W):NEXT:T(4)=TIMER
70 GOSUB 300:FOR I=1 TO P:A=EXP(U):NEXT:T(5)=TIMER
80 GOSUB 300:FOR I=1 TO P:A=SQR(X):NEXT:T(6)=TIMER
90 GOSUB 300:FOR I=1 TO P:A=X^H:NEXT:T(7)=TIMER
95 CLS:FOR J=0 TO 7:PRINT T(J);:NEXT:PRINT:END
300 W0=TIMER
310 IF TIMER=W0 THEN 310
320 TIMER=0:RETURN
RUN
