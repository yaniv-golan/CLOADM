# bb-only: Compare short and long replacements, omitted length, and a zero-length replacement field.
# [UM 70]
A$="1234567"
MID$(A$,2,4)="Q"
PRINT A$
MID$(A$,3,2)="JKLM"
PRINT A$
MID$(A$,4)="XY"
PRINT A$
MID$(A$,1,0)="Z"
PRINT A$
