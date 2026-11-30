# bb-only: Copy a detailed two-colour source over crossing destination stripes using PRESET.
# [UM 120–125]
10 PMODE 4,1:SCREEN 1,1:COLOR 5,0:PCLS 0
20 DIM Q(15,15)
30 LINE(16,32)-(23,47),PSET,BF
40 PSET(27,35,5)
50 LINE(80,66)-(95,69),PSET,BF
60 GET(16,32)-(31,47),Q,G
70 PUT(80,64)-(95,79),Q,PRESET
80 PRINT PPOINT(80,64);PPOINT(80,67);PPOINT(94,67);PPOINT(94,78)
90 SCREEN 1,1
100 POKE 1534,74:POKE 1535,119
63000 GOTO 63000
#nowait
RUN
#wait-text J7$|^\?[^ ]+ ERROR
#screenshot put-pattern-preset
