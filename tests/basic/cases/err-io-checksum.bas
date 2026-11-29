# bb-only: Load an authored ASCII tape with a deliberately bad checksum.
# [UM 35–37, 143]
#tape bad-block
370 CLOAD "BAD"
380 PRINT "FELL THROUGH"
RUN
PRINT "READY"
