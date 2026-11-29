# bb-only: Open a second cassette output while the first is open.
# [UM 130–133, 143]
#tape-blank
100 OPEN "O",#-1,"FIRST"
370 OPEN "O",#-1,"OTHER"
380 PRINT "FELL THROUGH"
RUN
PRINT "READY"
