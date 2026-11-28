# bb-only: EDIT's edges from review (docs/clean-room-basic.md section 2; tests/basic-edit.test.js [OWN] rules).
# Variant 4 of 6: control keys inside C. In 10 PRINT 7: 2C then ENTER, Q, R and ENTER (ours takes ENTER as no change
# and stores 10 QRINT 7; the original may end the edit there and run QR as a line); then 2C, LEFT, Q, R, ENTER (is
# LEFT a change, a step back, or nothing?). LIST shows each. A wait that times out is the result. Syntax [UM]; the
# answers [BB].
#timeout 20
#expect-timeout
10 PRINT 7
#nowait
EDIT 10
#type 2C\nQR\n
LIST
10 PRINT 7
#nowait
EDIT 10
#type 2C
#keys LEFT
#type QR\n
LIST
