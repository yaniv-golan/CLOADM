# bb-only: Reserve the minimum one page, try counts 0 and 9, then run a newly entered program.
# [UM 92, 143]
PCLEAR 1
PRINT MEM
PCLEAR 0
PCLEAR 9
10 PRINT "ALIVE"
RUN
#screenshot page-errors
