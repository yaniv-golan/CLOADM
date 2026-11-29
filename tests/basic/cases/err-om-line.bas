# bb-only: Request a numeric array too large for the available BASIC workspace.
# [UM 64–65, 143]
370 DIM Q(6000)
380 PRINT "FELL THROUGH"
RUN
PRINT "READY"
