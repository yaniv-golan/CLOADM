* Colour bars that roll: CLOADM
        ORG   $3000
START   LDA   #$8F
FRAME   LDX   #$0400
        TFR   A,B
BAR     STB   ,X+
        ADDB  #$10
        ORB   #$8F
        CMPX  #$0600
        BNE   BAR
        LDY   #$0C00
WAIT    LEAY  -1,Y
        BNE   WAIT
        ADDA  #$10
        ORA   #$8F
        BRA   FRAME
