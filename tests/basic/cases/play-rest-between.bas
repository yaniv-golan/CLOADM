# bb-only: Two PLAYs in a row with a rest between them, and with a delay loop between them.
# [UM 112–114]
#wav rest-between
PLAY "O3T4V5CP4"
PLAY "O3T4V5C"
#wav-stop
#wav delay-between
PLAY "O3T4V5C"
FOR I=1 TO 300:NEXT
PLAY "O3T4V5E"
#wav-stop
