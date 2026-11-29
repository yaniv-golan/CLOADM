# bb-only: Reserve all eight pages, select the last page in PMODE 0 and mark its far corner.
# [UM 92–97]
10 PCLEAR 8
20 PMODE 0,8:SCREEN 1,0:COLOR 1,0:PCLS 0
30 LINE(228,160)-(254,190),PSET,B
40 PSET(240,180,1)
50 PRINT PPOINT(240,180)
60 SCREEN 1,0
70 POKE 1534,74:POKE 1535,119
63000 GOTO 63000
#nowait
RUN
#wait-text J7$|^\?[^ ]+ ERROR
#screenshot pclear-last-page
