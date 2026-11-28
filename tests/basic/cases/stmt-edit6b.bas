# bb-only: EDIT's edges from review (docs/clean-room-basic.md section 2; tests/basic-edit.test.js [OWN] rules).
# Variant 2 of 6: where S starts its search. In 10 REM AXAYA, 4 spaces put the cursor on the first A; SA then D
# deletes the character S stopped at (the A under the cursor if the search starts there, the second A if it starts
# after it); then the same with 2SA. LIST shows each. A wait that times out is the result. Syntax [UM]; the answers
# [BB].
#timeout 20
#expect-timeout
10 REM AXAYA
#nowait
EDIT 10
#type 4 SAD\n
LIST
10 REM AXAYA
#nowait
EDIT 10
#type 4 2SAD\n
LIST
