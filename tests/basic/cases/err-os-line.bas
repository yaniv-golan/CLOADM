# bb-only: Exhaust a small string reservation while another generated string is live.
# [UM 70, 78, 143]
100 CLEAR 40
110 A$=STRING$(28,65)
370 B$=STRING$(28,66)
380 PRINT "FELL THROUGH"
RUN
PRINT "READY"
