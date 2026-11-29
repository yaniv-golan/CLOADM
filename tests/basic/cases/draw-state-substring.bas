# bb-only: Reuse one asymmetrical motif at four angles, two scales and three colours.
# [UM 118–119, 124]
10 PMODE 3,1:SCREEN 1,0:COLOR 4,1:PCLS 1
20 Q$="R16D6E5"
30 DRAW "BM55,50C2S4A0XQ$;A1XQ$;"
40 DRAW "BM160,110C3S8A2XQ$;C4A3XQ$;"
50 SCREEN 1,0
60 POKE 1534,74:POKE 1535,119
63000 GOTO 63000
#nowait
RUN
#wait-text J7$|^\?[^ ]+ ERROR
#screenshot draw-state-substring
