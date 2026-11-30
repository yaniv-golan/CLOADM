# bb-only: Press BREAK during a sustained PLAY and record sound, the reported line and the following marker.
# [UM 16, 44, 112–114]
100 CLS:FOR I=1 TO 800:NEXT
110 PRINT "SOUNDING"
200 PLAY "O2T1L1DAFD"
300 PRINT "FINISHED"
#wav interrupted
#nowait
RUN
#wait-text ^SOUNDING$
#frames 4
#break
#wav-stop
PRINT "READY"
