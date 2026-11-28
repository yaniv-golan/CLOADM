# bb-only: EDIT's edges from review (docs/clean-room-basic.md section 2; tests/basic-edit.test.js [OWN] rules).
# Variant 5 of 6: control keys inside an insertion. In 10 A$="7":PRINT LEN(A$), 4 spaces, I, then RIGHT and Z, ENTER
# (ours: RIGHT goes nowhere, so the string is 7 and Z, length 2); then the same with CLEAR in place of RIGHT; then
# with DOWN. RUN and LIST show each. A wait that times out is the result. Syntax [UM]; the answers [BB].
#timeout 20
#expect-timeout
10 A$="7":PRINT LEN(A$)
#nowait
EDIT 10
#type 4 I
#keys RIGHT
#type Z\n
RUN
LIST
10 A$="7":PRINT LEN(A$)
#nowait
EDIT 10
#type 4 I
#keys CLEAR
#type Z\n
RUN
LIST
10 A$="7":PRINT LEN(A$)
#nowait
EDIT 10
#type 4 I
#keys DOWN
#type Z\n
RUN
LIST
