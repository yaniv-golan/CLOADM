// Run: node tests/basic-gc.test.js
//
// The string space's garbage collector (basic/strings.inc GARBAG) moving a string up over itself [OWN]: with CLEAR
// 300, A$ (5 A's) and then B$ (A$ and 95 D's) are made, the temporaries A$+... leaves behind are garbage, and X$ (150
// X's) does not fit until a collection packs the strings at the top: B$ moves up by fewer bytes than it is long, so
// its old and new places overlap, and a copy from its start would overwrite its own end before reading it. B$ is
// still 3 A's at its start and 3 D's at its end. Every other string the tests make is one character repeated, which
// a copy in the wrong direction leaves as it was, so this case alone holds the direction. A mutant copying from the
// start must change it.
const { buildBasic } = require('../tools/build-basic.js');
const { runCase } = require('./basic/harness.js');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };

const PROGRAM = '10 CLEAR 300\n20 A$=STRING$(5,"A"):B$=A$+STRING$(95,"D")\n40 X$=STRING$(150,"X")\n'
  + '50 PRINT LEFT$(B$,3);RIGHT$(B$,3);LEN(B$);LEN(X$)\nRUN\n';
const answer = (rom) => { const r = runCase(rom, PROGRAM); return r.status === 'ok' ? r.transcript[r.transcript.length - 2] : r.status; };
const WANT = 'AAADDD 100  150';

check('B$ moved up over itself by the collection keeps its text: AAADDD, 100 and 150 long', answer(buildBasic().rom) === WANT,
  JSON.stringify(answer(buildBasic().rom)));

// the mutant: the same move, copied from the string's start forwards
const forwards = buildBasic({ edit: (f, s) => {
  if (f !== 'strings.inc') return s;
  const from = `        CLRA
        LDB     ,X              ; GCCHK selected a nonempty string
        LEAY    D,Y             ; source and destination both run backwards, including overlap
GC11    LDA     ,-Y
        STA     ,-U
        DECB
        BNE     GC11
`;
  if (!s.includes(from)) throw new Error('mutant source not found');
  return s.replace(from, `        CLRA
        LDB     ,X
        PSHS    D
        TFR     U,D
        SUBD    ,S
        TFR     D,U
        PSHS    U
        LDB     3,S
GC11    LDA     ,Y+
        STA     ,U+
        DECB
        BNE     GC11
        PULS    U
        LEAS    2,S
`);
} }).rom;
check('mutant "the move copied from the string\'s start": B$ changes', answer(forwards) !== WANT, JSON.stringify(answer(forwards)));

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
