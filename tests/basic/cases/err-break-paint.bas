# bb-only: Press BREAK during a full-screen PAINT, saving the visible fill before and after the key.
# [UM 16, 44, 100–102]
100 CLS:PMODE 4,1:SCREEN 1,1:COLOR 5,0:PCLS 0
105 FOR I=1 TO 800:NEXT
110 PRINT "FILLING":SCREEN 1,1
200 PAINT(80,80),5,5
300 PRINT "FILLED":END
900 PRINT "INSPECTED":SCREEN 1,1
910 GOTO 910
#nowait
RUN
#wait-text ^FILLING$
#frames 4
#screenshot before-break
#break
#nowait
RUN 900
#wait-text ^INSPECTED$
#frames 2
#screenshot after-break
