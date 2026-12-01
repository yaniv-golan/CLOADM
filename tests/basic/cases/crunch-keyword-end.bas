# bb-only: how the cruncher treats a keyword at the END of a word, against one at its START. A name that only ENDS
# in a keyword is an ordinary variable on the original (AUTO, ABOR, AON, AFN, AIF, CINT, CINTA, ABCDEF, AINTX, XTAN,
# XTO, XOR); a name that BEGINS with one is refused on both (FOR, FORT, INTX). Function keywords take part the same
# way: ABCDEF ends in ATN. Prints the value read back for each name. Syntax [UM]; screen text and errors [BB].
#timeout 120
AUTO=3:PRINT AUTO
ABOR=3:PRINT ABOR
AON=3:PRINT AON
AFN=3:PRINT AFN
AIF=3:PRINT AIF
CINTA=3:PRINT CINTA
ABCDEF=3:PRINT ABCDEF
AINTX=3:PRINT AINTX
XTAN=3:PRINT XTAN
XTO=3:PRINT XTO
XOR=3:PRINT XOR
FOR=3:PRINT FOR
FORT=3:PRINT FORT
INTX=3:PRINT INTX
