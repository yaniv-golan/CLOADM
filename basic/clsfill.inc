* CLSDEF, at $BA77, and CLSB, at $BA79: the text screen cleared, the cursor home; CLSDEF with the default ($60, a
* blank), CLSB with the byte in B [third-party interface: the CMOC C compiler's Dragon library, src/stdlib/cls.c:66,
* "jsr $BA79 ; takes byte to clear with in B", and CLS with no argument at $BA77; on the original, 512 writes of B to
* $0400-$05FF and the cursor ($88-$89) at $0400 [BB]]. tools/build-basic.js puts it there (PINS).
CLSDEF  LDB     #$60
CLSB    TFR     B,A
        JMP     CLSC
