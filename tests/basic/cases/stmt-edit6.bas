# bb-only: EDIT's edges from review, one per case so a wait that times out ends only its own (docs/clean-room-basic.md
# section 2, EDIT's full set; tests/basic-edit.test.js [OWN] rules). Variant 1 of 6: EDIT straight after output that
# leaves the cursor mid-row, PRINT "XY";:EDIT 10 on one line (ours starts the first copy on the next line): where the
# copies go, and whether X, Z and ENTER store 10 PRINT "ABC"Z with nothing of the row before it. LIST and RUN show.
# A wait that times out (still in edit mode) is the result. Syntax [UM]; the answers [BB].
#timeout 20
#expect-timeout
10 PRINT "ABC"
#nowait
PRINT "XY";:EDIT 10
#type XZ\n
LIST
RUN
