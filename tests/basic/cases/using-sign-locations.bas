# bb-only: Force a sign at each end, then check a trailing minus on positive and negative values.
# [UM 128, 131]
PRINT USING "[+###]";7,-7
PRINT USING "[###+]";7,-7
PRINT USING "[###-]";7,-7
PRINT "END"
