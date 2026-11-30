# bb-only: Draw corner pixels, a broken filled box and joined lines in PMODE 1, colour set 1.
# [UM 68, 92–99]
10 PMODE 1,1:SCREEN 1,1:COLOR 8,5:PCLS 5
20 PSET(0,0,8):PSET(255,191,8):PSET(23,19,6)
30 LINE(72,40)-(102,70),PSET,BF:PRESET(86,54)
40 LINE(12,80)-(52,35),PSET:LINE-(68,80),PSET
50 LINE(140,100)-(170,130),PSET,B
60 PRINT PPOINT(0,0);PPOINT(86,54);PPOINT(23,19)
70 SCREEN 1,1
80 POKE 1534,74:POKE 1535,119
63000 GOTO 63000
#nowait
RUN
#wait-text J7$|^\?[^ ]+ ERROR
#screenshot pmode1-screen1-marks
