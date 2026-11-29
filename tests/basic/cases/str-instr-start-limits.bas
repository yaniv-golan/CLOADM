# bb-only: Try start positions zero and 256, then locate the final character at position 255.
# [UM 70–71, 78, 143]
CLEAR 900
A$=STRING$(254,65)+"Z"
PRINT INSTR(0,A$,"A")
PRINT INSTR(256,A$,"Z")
PRINT INSTR(255,A$,"Z")
