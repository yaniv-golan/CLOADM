# bb-only: Copy page 1 to page 2, erase the source and display the surviving copy.
# [UM 92–95, 105–107]
10 PMODE 0,1:SCREEN 1,0:COLOR 1,0:PCLS 0
20 LINE(20,24)-(100,68),PSET,BF
30 PCOPY 1 TO 2:PCLS 0
40 PRINT PPOINT(42,40)
50 PMODE 0,2:SCREEN 1,0
60 PRINT PPOINT(42,40)
70 SCREEN 1,0
80 POKE 1534,74:POKE 1535,119
63000 GOTO 63000
#nowait
RUN
#wait-text J7$|^\?[^ ]+ ERROR
#screenshot pcopy-independent-pages
