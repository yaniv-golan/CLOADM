# bb-only: Find an overlapping target from successive starting positions and just beyond the source.
# [UM 71]
A$="BANANA"
PRINT INSTR(1,A$,"ANA");INSTR(3,A$,"ANA")
PRINT INSTR(4,A$,"ANA");INSTR(5,A$,"ANA")
PRINT INSTR(7,A$,"A")
