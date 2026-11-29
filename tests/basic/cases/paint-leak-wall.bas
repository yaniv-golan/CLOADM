# bb-only: Fill nested boxes through a gap in the inner border.
# [UM 100–102]
10 PMODE 3,1:SCREEN 1,0:COLOR 4,1:PCLS 1
20 LINE(12,12)-(140,150),PSET,B
30 LINE(32,32)-(108,112),PSET,B
40 LINE(54,32)-(66,32),PRESET
50 PAINT(48,52),2,4
60 PRINT PPOINT(48,52);PPOINT(24,22);PPOINT(6,6)
70 SCREEN 1,0
80 POKE 1534,74:POKE 1535,119
63000 GOTO 63000
#nowait
RUN
#wait-text J7$|^\?[^ ]+ ERROR
#screenshot paint-leak-wall
