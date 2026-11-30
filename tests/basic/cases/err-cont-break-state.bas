# bb-only: Interrupt a running loop, set its exit flag at the prompt and resume to a unique marker.
# [UM 16, 44, 47]
100 CLS:F=0
110 PRINT "WAITING"
120 IF F=0 THEN 120
130 PRINT "RESUMED"
#nowait
RUN
#wait-text ^WAITING$
#break
F=1
CONT
