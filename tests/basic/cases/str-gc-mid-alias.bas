# bb-only: Change the middle of a shared value under allocation pressure and inspect both strings.
# [UM 64–65, 70, 78]
100 CLEAR 128:DIM Q$(1)
110 A$=STRING$(12,72):Q$(1)=A$
120 FOR I=1 TO 26:T$=STRING$(18,64+I):NEXT
130 MID$(A$,5,2)="JK"
RUN
PRINT A$:PRINT Q$(1)
