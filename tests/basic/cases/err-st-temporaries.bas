# bb-only: Retain 4, 12 and 22 temporary strings in separate right-nested concatenations.
# [UM 13, 70, 144]
10 CLEAR 600
100 PRINT LEN(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1))))):END
200 PRINT LEN(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1))))))))))))):END
300 PRINT LEN(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1)+(STR$(1))))))))))))))))))))))):END
RUN 100
RUN 200
RUN 300
PRINT "READY"
