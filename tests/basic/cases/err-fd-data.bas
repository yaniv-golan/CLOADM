# bb-only: Request a number from the first alphabetic cassette data field.
# [UM 130–133, 143]
#tape data-file
100 OPEN "I",#-1,"DATA"
370 INPUT #-1,N
380 PRINT "FELL THROUGH"
RUN
PRINT "READY"
