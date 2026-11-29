# bb-only: Interrupt INPUT at its prompt, inspect the sentinel value and check subsequent input.
# [UM 16, 23, 44]
100 CLS:A=91
200 INPUT "VALUE";A
300 PRINT "READ";A
#nowait
RUN
#wait-text ^VALUE\?
#break
PRINT "STORED";A
#nowait
RUN 200
#type 42\n
#wait-text ^READ *42
