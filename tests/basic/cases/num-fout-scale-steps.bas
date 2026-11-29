# bb-only: distinguish one large decimal scale step from repeated steps.
# The DATA rows are exact packed values, including a pair differing only in sign.
# R is the first numeric variable. As in num-tiny-print, $1B-1C contains the
# start of the variable table, and R's five numeric bytes start two bytes later.
# The only reads are the two literal low-RAM pointer bytes. Every POKE writes R.
#timeout 60
10 R=0:V=PEEK(27)*256+PEEK(28)+2
20 FOR J=1 TO 8:FOR K=0 TO 4:READ B:POKE V+K AND 32767,B:NEXT:PRINT J;R:NEXT:END
30 DATA 1,0,0,0,236
40 DATA 2,16,0,0,122
50 DATA 2,144,0,0,122
60 DATA 29,34,4,254,107
70 DATA 27,98,34,131,209
80 DATA 65,90,104,101,231
90 DATA 33,0,0,0,161
100 DATA 69,55,249,163,127
RUN
