# bb-only: Try the same 32-character allocation under three CLEAR reservations around its size.
# [UM 70, 78, 143]
CLEAR 31
A$=STRING$(32,65):PRINT LEN(A$)
CLEAR 32
A$=STRING$(32,65):PRINT LEN(A$)
CLEAR 33
A$=STRING$(32,65):PRINT LEN(A$)
