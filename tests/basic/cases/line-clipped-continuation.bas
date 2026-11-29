# bb-only: Follow a line crossing the right edge with a line from the remembered endpoint.
# [UM 96–99]
10 PMODE 4,1:SCREEN 1,1:COLOR 5,0:PCLS 0
20 LINE(220,32)-(280,80),PSET
30 LINE-(180,140),PSET
40 PSET(255,191,5)
50 SCREEN 1,1
60 POKE 1534,74:POKE 1535,119
63000 GOTO 63000
#nowait
RUN
#wait-text J7$|^\?[^ ]+ ERROR
#screenshot line-clipped-continuation
