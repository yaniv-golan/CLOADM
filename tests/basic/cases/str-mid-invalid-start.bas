# bb-only: Try a zero start and a negative length, inspecting the destination after each error.
# [UM 70, 143]
A$="CLAY"
MID$(A$,0,2)="XY"
PRINT A$
MID$(A$,2,-1)="Y"
PRINT A$
