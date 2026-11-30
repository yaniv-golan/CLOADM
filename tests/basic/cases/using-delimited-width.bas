# bb-only: Expose truncation and padding at the left and right delimiters of fixed string fields.
# [UM 129, 131]
PRINT USING "[%  %]";"K","LIME","PEACH"
PRINT USING "[%%]";"","ABCD"
PRINT "END"
