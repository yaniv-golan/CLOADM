# bb-only: printing the smallest numbers (docs/clean-room-basic.md section 5 and open question 12a): bb10
# num-literal-bytes and bb12 num-small-mul show the original printing the bytes 1,89,199,220,238 as 5.00000001E-39
# (ours 5E-39), 4,89,199,220,238 as 4.00000001E-38, 31,74,210,247,246 as 5.00000001E-30 and 5,31,255,255,255 as
# 5.87747176E-38 (ours ...175), where the steps of 1E9 that fit every other record print as ours does. First the
# literals 5E-39, 2.9E-39, 3E-39 and 1E-38 put in R (the program's first variable: its value is at the variable
# table's start + 2, $1B-1C [BB bb3]) and printed with R's five bytes; then 1E-30 to 1E-38 times 1, 3 and 7, each
# with its bytes; then R given each exponent byte 1 to 40 with the mantissas 89,199,220,238, 127,255,255,255 and 0,0,0,0 by
# POKE, the exponent byte and the value printed (where the printing parts from ours). Low RAM is PEEKed only at
# $1B-1C (literal), and PEEKed and POKEd only at R's own five bytes, through "AND 32767" (bb-only, reviewed by
# hand). Syntax [UM]; the output [BB].
#timeout 300
10 R=0:V=PEEK(27)*256+PEEK(28)+2
20 R=5E-39:GOSUB 900:R=2.9E-39:GOSUB 900:R=3E-39:GOSUB 900:R=1E-38:GOSUB 900
30 FOR E=30 TO 38:FOR M=1 TO 3:R=VAL(MID$("137",M,1))*VAL("1E-"+MID$(STR$(E),2)):GOSUB 900:NEXT:NEXT
40 FOR J=1 TO 3:READ A,B,C,D:FOR E=1 TO 40:POKE V AND 32767,E:POKE V+1 AND 32767,A:POKE V+2 AND 32767,B
50 POKE V+3 AND 32767,C:POKE V+4 AND 32767,D:PRINT E;R:NEXT:NEXT:END
60 DATA 89,199,220,238,127,255,255,255,0,0,0,0
900 PRINT R;:FOR K=0 TO 4:PRINT MID$(STR$(PEEK(V+K AND 32767)),2);",";:NEXT:PRINT:RETURN
RUN
