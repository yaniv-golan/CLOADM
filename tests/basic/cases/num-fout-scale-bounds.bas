# bb-only: rounding across a decade, adjacent inputs, trigger for a large step.
# R is the first numeric variable. As in num-tiny-print, $1B-1C contains the
# start of the variable table, and R's five numeric bytes start two bytes later.
# The only reads are the two literal low-RAM pointer bytes. Every POKE writes R.
#timeout 60
10 R=0:V=PEEK(27)*256+PEEK(28)+2
20 FOR J=1 TO 10:FOR K=0 TO 4:READ B:POKE V+K AND 32767,B:NEXT:PRINT J;R:NEXT:END
30 DATA 2,89,199,220,232
40 DATA 2,89,199,220,233
50 DATA 99,9,112,95,63
60 DATA 107,104,165,1,3
70 DATA 125,76,204,204,198
80 DATA 128,127,255,255,249
90 DATA 128,127,255,255,253
100 DATA 155,62,188,32,15
110 DATA 155,62,188,32,16
120 DATA 155,62,188,32,17
RUN
