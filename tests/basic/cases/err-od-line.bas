# bb-only: Read one item beyond the program DATA.
# [UM 73–77, 143]
100 DATA 19
200 READ X
370 READ Y
380 PRINT "FELL THROUGH"
RUN
PRINT "READY"
