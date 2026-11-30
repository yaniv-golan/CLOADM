# bb-only: Trace each cardinal and diagonal direction with unequal lengths from an absolute move.
# [UM 117–119, 124]
10 PMODE 4,1:SCREEN 1,1:COLOR 5,0:PCLS 0
20 DRAW "BM110,94U14E9R12F6D15G7L19H8"
30 SCREEN 1,1
40 POKE 1534,74:POKE 1535,119
63000 GOTO 63000
#nowait
RUN
#wait-text J7$|^\?[^ ]+ ERROR
#screenshot draw-compass-moves
