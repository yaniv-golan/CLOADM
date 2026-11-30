# bb-only: Round below, at and above an exactly representable half, including a carry into the integer field.
# [UM 127–128, 131]
PRINT USING "[##.#]";1.24,1.25,1.26
PRINT USING "[##.#]";9.94,9.96,-1.25
PRINT "END"
