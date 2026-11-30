# bb-only: Search empty and nonempty sources for an empty target at and beyond the last character.
# [UM 71]
PRINT INSTR(1,"","")
PRINT INSTR(1,"","A")
PRINT INSTR(1,"AB","");INSTR(2,"AB","")
PRINT INSTR(3,"AB","");INSTR(4,"AB","")
