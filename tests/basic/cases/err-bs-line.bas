# bb-only: Read one past a declared array and record the faulting line.
# [UM 64–65, 143]
110 DIM Q(3)
370 PRINT Q(4)
380 PRINT "FELL THROUGH"
RUN
PRINT "READY"
