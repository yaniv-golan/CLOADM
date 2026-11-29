# bb-only: Stop inside a subroutine and continue through the saved RETURN with variables intact.
# [UM 44, 59–62]
100 A=6:GOSUB 300
120 PRINT "BACK";A:END
300 A=A+1:STOP
320 A=A+2:RETURN
RUN
PRINT A
CONT
