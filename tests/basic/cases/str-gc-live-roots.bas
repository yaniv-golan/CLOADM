# bb-only: Keep two computed strings in scalar and array variables while short-lived allocations exceed the reserved heap.
# [UM 64–65, 70, 78]
100 CLEAR 128:DIM Q$(2)
110 A$=STRING$(15,65)+"Z":Q$(1)=A$
120 Q$(2)="B"+STRING$(14,67):A$=Q$(2)
130 FOR I=1 TO 60
140 T$=STRING$(18,65+I-20*INT(I/20))
150 NEXT
160 PRINT Q$(1):PRINT Q$(2):PRINT A$
170 PRINT LEN(T$);ASC(T$)
RUN
