* screen80.asm - a small CoCo 3 program (no ROMs needed) that puts a message on the screen.
        ORG     $3000
START   ORCC    #$50
        LDA     #$40
        STA     $FF90
        LDX     #$FFA0
        LDA     #$38
MMU     STA     ,X+
        INCA
        CMPX    #$FFA8
        BNE     MMU
        LDA     #$30
        STA     $FFA2
        LDX     #$4000
        LDD     #$2008
CLR     STD     ,X++
        CMPX    #$4000+160*24
        BLO     CLR
        LDX     #$4000+160*3+2*10
        LDU     #MSG1
        LDA     #$08
        BSR     PUT
        LDX     #$4000+160*5+2*10
        LDU     #MSG2
        LDA     #$48
        BSR     PUT
        LDX     #$4000+160*5+2*16
        LDU     #MSG3
        LDA     #$08
        BSR     PUT
        LDA     #$03
        STA     $FF98
        LDA     #$15
        STA     $FF99
        CLR     $FF9C
        LDA     #$C0
        STA     $FF9D
        CLR     $FF9E
        CLR     $FF9F
        LDA     #$3A
        STA     $FFA2
        CLR     $4000+160*3+2*10
DONE    BRA     DONE
PUT     LDB     ,U+
        BEQ     PUTX
        EORB    #$55
        STB     ,X+
        STA     ,X+
        BRA     PUT
PUTX    RTS
MSG1    FCB     $01,$1D,$10,$75,$1A,$07,$16,$1D,$14,$07,$11,$75,$12,$14,$01,$10,$75,$1A,$05,$10,$1B,$06,$75,$14,$01,$75,$62,$6F,$61,$60,0
MSG2    FCB     $17,$07,$1C,$1B,$12,0
MSG3    FCB     $01,$1D,$10,$75,$17,$07,$14,$06,$06,$75,$1E,$10,$0C,0
        END     START
