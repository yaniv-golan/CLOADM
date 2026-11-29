# bb-only: Compare literal zero, unary negative zero and signed values that round to zero.
# [UM 127–128]
PRINT USING "[+##.#]";0,-0
PRINT USING "[##.#-]";-.03125,.03125
PRINT "END"
