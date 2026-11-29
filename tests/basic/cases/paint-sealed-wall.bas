# bb-only: Fill nested boxes with the inner border intact.
# [UM 100–102]
10 PMODE 3,1:SCREEN 1,0:COLOR 4,1:PCLS 1
20 LINE(12,12)-(140,150),PSET,B
30 LINE(32,32)-(108,112),PSET,B
40 PAINT(48,52),2,4
50 PRINT PPOINT(48,52);PPOINT(24,22);PPOINT(6,6)
60 SCREEN 1,0
70 POKE 1534,74:POKE 1535,119
63000 GOTO 63000
#nowait
RUN
#wait-text J7$|^\?[^ ]+ ERROR
#screenshot paint-sealed-wall
