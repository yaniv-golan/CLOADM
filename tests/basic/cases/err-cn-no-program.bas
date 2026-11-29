# bb-only: Try CONT with no stored program and after an explicit END with a following line.
# [UM 44, 46, 143]
10 PRINT "OLD"
NEW
CONT
100 END
110 PRINT "AFTER END"
RUN
CONT
PRINT "READY"
