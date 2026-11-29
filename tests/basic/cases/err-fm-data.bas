# bb-only: Read from a cassette opened for output.
# [UM 130–133, 143]
#tape-blank
100 OPEN "O",#-1,"WRITE"
370 INPUT #-1,Q$
380 PRINT "FELL THROUGH"
RUN
PRINT "READY"
