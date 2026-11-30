# bb-only: Replace the next numbered line while stopped, then try CONT before a fresh RUN.
# [UM 38–44, 143]
100 STOP
110 PRINT "OLD"
RUN
110 PRINT "NEW"
CONT
RUN 110
