# bb-only: Compare literal distances with =numeric-variable; in two directional commands.
# [UM 117–119, 124]
10 PMODE 4,1:SCREEN 1,1:COLOR 5,0:PCLS 0
20 K=14:J=9
30 DRAW "BM40,60R14D9"
40 DRAW "BM100,60R=K;D=J;"
50 SCREEN 1,1
60 POKE 1534,74:POKE 1535,119
63000 GOTO 63000
#nowait
RUN
#wait-text J7$|^\?[^ ]+ ERROR
#screenshot draw-variable-distances
