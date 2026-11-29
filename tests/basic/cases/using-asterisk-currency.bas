# bb-only: Check asterisk padding alone and in combination with a floating currency sign.
# [UM 128–129, 131]
PRINT USING "[**###.##]";0,23.5
PRINT USING "[**$###.##]";23.5,-23.5
PRINT "END"
