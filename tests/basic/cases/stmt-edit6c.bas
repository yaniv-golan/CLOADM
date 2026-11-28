# bb-only: EDIT's edges from review (docs/clean-room-basic.md section 2; tests/basic-edit.test.js [OWN] rules).
# Variant 3 of 6: where K starts its search. In 10 REM AXAYA, 4 spaces put the cursor on the first A; KA deletes up
# to the A it finds (nothing if the search starts at the cursor, AX if it starts after it); then 2KA. LIST shows
# each. A wait that times out is the result. Syntax [UM]; the answers [BB].
#timeout 20
#expect-timeout
10 REM AXAYA
#nowait
EDIT 10
#type 4 KA\n
LIST
10 REM AXAYA
#nowait
EDIT 10
#type 4 2KA\n
LIST
