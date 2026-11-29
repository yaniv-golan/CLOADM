# bb-only: Divide by a variable set to zero in a numbered program.
# [UM 2, 143]
110 Z=0
370 PRINT 13/Z
380 PRINT "FELL THROUGH"
RUN
PRINT "READY"
