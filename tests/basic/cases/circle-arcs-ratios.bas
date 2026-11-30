# bb-only: Compare wide and narrow arcs, a whole outline and a wrap across the angle origin.
# [UM 101–104]
10 PMODE 3,1:SCREEN 1,0:COLOR 4,1:PCLS 1
20 CIRCLE(62,52),32,2,.5,0,.5
30 CIRCLE(166,54),20,3,2,.25,.75
40 CIRCLE(64,142),28,4,1
50 CIRCLE(168,132),27,2,1,.875,.125
60 SCREEN 1,0
70 POKE 1534,74:POKE 1535,119
63000 GOTO 63000
#nowait
RUN
#wait-text J7$|^\?[^ ]+ ERROR
#screenshot circle-arcs-ratios
