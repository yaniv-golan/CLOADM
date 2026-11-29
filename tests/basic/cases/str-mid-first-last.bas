# bb-only: Replace at the first, last and just-past-last positions, showing the length after each write.
# [UM 70]
A$="CLOVE"
MID$(A$,1,2)="XY"
PRINT A$;LEN(A$)
MID$(A$,5,3)="ZED"
PRINT A$;LEN(A$)
MID$(A$,6,1)="Q"
PRINT A$;LEN(A$)
