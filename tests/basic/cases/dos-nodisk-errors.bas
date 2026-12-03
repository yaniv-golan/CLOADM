# bb-only: the error each DOS command gives on the original with no DragonDOS present, one command a line.
# Syntax [UM]; the screen text [BB].
#timeout 120
10 CLS
DIR
LOAD "A"
SAVE "A"
KILL "A"
RENAME "A" TO "B"
COPY "A" TO "B"
