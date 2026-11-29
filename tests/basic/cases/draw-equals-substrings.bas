# bb-only: Compare X, X= and bare = on one string motif and photograph each surviving framebuffer.
# [UM 119, 124]
100 GOSUB 500:DRAW "XQ$;":END
200 GOSUB 500:DRAW "X=Q$;":END
300 GOSUB 500:DRAW "=Q$;":END
500 PMODE 4,1:SCREEN 1,1:COLOR 5,0:PCLS 0
510 Q$="R25G13L6":DRAW "BM90,80":RETURN
700 SCREEN 1,1
710 GOTO 710
RUN 100
#nowait
RUN 700
#screenshot x-control
#break
RUN 200
#nowait
RUN 700
#screenshot x-equals
#break
RUN 300
#nowait
RUN 700
#screenshot equals
