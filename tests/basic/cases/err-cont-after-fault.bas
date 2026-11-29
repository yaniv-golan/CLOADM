# bb-only: Attempt CONT after a division error and record whether the later line can run.
# [UM 44, 143]
100 PRINT 1/0
110 PRINT "PAST ERROR"
RUN
CONT
PRINT "READY"
