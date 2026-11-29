# bb-only: Distinguish a blank move, a restored position and signed relative M.
# [UM 117–120, 124]
10 PMODE 4,1:SCREEN 1,1:COLOR 5,0:PCLS 0
20 DRAW "BM90,60NU19R24BD14NM+11,-8M-9,+16L10"
30 SCREEN 1,1
40 POKE 1534,74:POKE 1535,119
63000 GOTO 63000
#nowait
RUN
#wait-text J7$|^\?[^ ]+ ERROR
#screenshot draw-position-flags
