# bb-only: Load an ASCII program with an unnumbered line, then try loading a named data file.
# [UM 35–37, 143]
#tape multi-text
CLOAD "NONUM"
LIST
#tape data-file
CLOAD "DATA"
PRINT "READY"
