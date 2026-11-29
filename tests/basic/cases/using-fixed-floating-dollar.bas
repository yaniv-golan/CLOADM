# bb-only: Compare fixed and floating dollar signs on positive and negative amounts.
# [UM 129, 131]
PRINT USING "[$###.##]";3.5,-3.5
PRINT USING "[$$###.##]";3.5,-3.5
PRINT "END"
