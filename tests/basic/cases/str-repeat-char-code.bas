# bb-only: Compare numeric and quoted characters, a zero count, a multi-character argument and invalid counts.
# [UM 70, 143]
PRINT "[";STRING$(4,"A");"][";STRING$(4,65);"]"
PRINT LEN(STRING$(0,"A"))
PRINT STRING$(4,"JET")
PRINT LEN(STRING$(-1,"Q"))
PRINT LEN(STRING$(256,82))
