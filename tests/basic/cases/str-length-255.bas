# bb-only: Build a 255-byte value, check both ends and its centre, and copy its complete contents.
# [UM 70–71, 78, 143]
CLEAR 1500
A$="L"+STRING$(253,77)+"R"
PRINT LEN(A$);ASC(A$);ASC(RIGHT$(A$,1))
PRINT MID$(A$,127,3)
B$=LEFT$(A$,255):PRINT LEN(B$);(B$=A$)
