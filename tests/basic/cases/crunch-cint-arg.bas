# bb-only: what PRINT CINT(1E30) is, read as a variable followed by a parenthesised argument (as the cruncher leaves
# it on the original) rather than as C + INT(1E30). CINT is not a function: CINT=3 makes it the variable, and
# X=CINT(1) is an ordinary use. The parenthesised 1E30 is a string, whose INT conversion is ?FC, so the original
# raises ?FC there. Contrast PRINT INT(1E30) and PRINT C INT(1E30), which agree on both. Syntax [UM]; errors [BB].
#timeout 120
CINT=3:PRINT CINT
X=CINT(1)
X=CINT(1):PRINT X
PRINT CINT(1E30)
PRINT INT(1E30)
PRINT C INT(1E30)
PRINT CINTA(1E30)
PRINT CINT
