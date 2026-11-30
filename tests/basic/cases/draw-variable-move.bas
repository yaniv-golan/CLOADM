# bb-only: Supply x and y independently by =variable; in an absolute M command.
# [UM 117–120, 124]
10 PMODE 4,1:SCREEN 1,1:COLOR 5,0:PCLS 0
20 K=136:J=98
30 DRAW "BM44,52R8D5"
40 DRAW "BM=K;,=J;R8D5"
50 SCREEN 1,1
60 POKE 1534,74:POKE 1535,119
63000 GOTO 63000
#nowait
RUN
#wait-text J7$|^\?[^ ]+ ERROR
#screenshot draw-variable-move
