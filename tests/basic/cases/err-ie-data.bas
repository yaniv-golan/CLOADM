# bb-only: Read one extra field after consuming every field in the tape fixture.
# [UM 130–133, 143]
#tape data-file
100 OPEN "I",#-1,"DATA"
120 FOR I=1 TO 4:LINE INPUT #-1,A$:NEXT
140 PRINT "AT END";EOF(-1)
370 INPUT #-1,A$
380 PRINT "FELL THROUGH"
RUN
PRINT "READY"
