# bb-only: Append one character to a 255-character string with ample heap space.
# [UM 70, 78, 143]
100 CLEAR 1200
110 A$=STRING$(255,82)
370 Q$=A$+"Q"
380 PRINT "FELL THROUGH"
RUN
PRINT "READY"
