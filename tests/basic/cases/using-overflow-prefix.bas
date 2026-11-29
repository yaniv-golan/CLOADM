# bb-only: Check integer alignment, then overflow by a digit, a negative sign and a rounding carry.
# [UM 127–128]
PRINT USING "[###]";0,7,-7
PRINT USING "[##]";99,100,-9,-10
PRINT USING "[##.#]";99.9,99.96
PRINT "END"
