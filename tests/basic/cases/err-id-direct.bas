# bb-only: Execute DEF FN directly, then define and call it in a stored program.
# [UM 143]
DEF FNP(X)=X+3
100 DEF FNP(X)=X+3
120 PRINT FNP(2)
RUN
