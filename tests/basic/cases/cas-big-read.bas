# bb-only: a data file over 255 bytes, the two blocks it becomes and the gap the deck gives back (docs/clean-room-basic.md
# section 12): a file of 40 records written in one program line, its data blocks of 255 and the rest; then, read
# back from the recording's own decoding (the tape the write made, decoded and replayed), whether every block is
# read or the ones after the motor's stop are missed. The syntax is [UM]; the blocks and the read [BB].
#timeout 300
#tape-blank
10 OPEN "O",#-1,"BIG"
20 FOR I=1 TO 40:PRINT #-1,"RECORD";I:NEXT
30 CLOSE #-1
RUN
#tape-blocks big-write
#tape-rewind
NEW
10 OPEN "I",#-1,"BIG":N=0
20 IF EOF(-1) THEN 40
30 INPUT #-1,A$,B:N=N+B:GOTO 20
40 CLOSE #-1:PRINT A$;N
RUN
#tape-blocks big-read
