# bb-only: Press BREAK while CLOAD searches a blank cassette and bound the wait for OK.
# [UM 16, 35–37, 44]
#tape-blank
#nowait
CLOAD "ABSENT"
#frames 20
#timeout 3
#expect-timeout
#break
