# bb-only: Try illegal notes, octave and length separately, then play a valid note.
# [UM 110, 112–113, 143]
#wav b-sharp
PLAY "B#"
#wav-stop
#wav c-flat
PLAY "C-"
#wav-stop
#wav octave
PLAY "O6"
#wav-stop
#wav length
PLAY "L0"
#wav-stop
#wav recovery
PLAY "O3T4L8F"
#wav-stop
