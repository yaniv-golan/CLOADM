# bb-only: Overflow through multiplication at line 370.
# [UM 67, 144]
110 X=1E30
370 PRINT X*X
380 PRINT "FELL THROUGH"
RUN
PRINT "READY"
