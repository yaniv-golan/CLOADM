; joystick-ports.asm - for tests/cli-parity.test.js: reads each stick's x through the comparator at the middle (DAC $80) and
; the fire bits, and sets $3102 to 1 only when the left stick is high, the right one low and left fire is down.
; Written for this project.
 ORG $3000
START ORCC #$50
 CLR $3102
LOOP LDA #$FF
 STA $FF02
 LDA $FF01
 ANDA #$F7
 STA $FF01
 LDA $FF03
 ANDA #$F7
 STA $FF03
 LDA #$80
 STA $FF20
 NOP
 NOP
 LDA $FF00
 STA $3100
 LDA $FF03
 ORA #$08
 STA $FF03
 NOP
 NOP
 LDA $FF00
 STA $3101
 LDA $3100
 ANDA #$80
 BNE LOOP
 LDA $3101
 ANDA #$82
 CMPA #$80
 BNE LOOP
 LDA #1
 STA $3102
 BRA LOOP
 END START
