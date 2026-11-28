# bb-only: EDIT's edges from review (docs/clean-room-basic.md section 2; tests/basic-edit.test.js [OWN] rules).
# Variant 6 of 6: A after an insertion at the line's end (bb13c stmt-edit5 did it at the start). In 10 PRINT "ABC",
# 20 spaces take the cursor past the end, IZ, SHIFT and the up arrow, then A and ENTER: is the insertion kept? Then
# the same with Q after the insertion instead of A. LIST shows each. A wait that times out is the result. Syntax
# [UM]; the answers [BB].
#timeout 20
#expect-timeout
10 PRINT "ABC"
#nowait
EDIT 10
#type 20 IZ
#keys SHIFT+UP
#type A\n
LIST
10 PRINT "ABC"
#nowait
EDIT 10
#type 20 IZ
#keys SHIFT+UP
#type Q
LIST
