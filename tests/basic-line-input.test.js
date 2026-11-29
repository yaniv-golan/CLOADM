// Run: node tests/basic-line-input.test.js
//
// LINE INPUT takes the whole line, however long [UM]: a reply typed at the keyboard of 127, 128, 129 and 249
// characters (the line editor keeps up to 249), and a record read from the cassette with LINE INPUT #-1 of 200 and
// 240 characters, each as long as it was and ending as it did. Ours measured the line with a signed byte index
// (TST B,X), so a keyboard reply longer than 128 characters was cut to 128 and a longer record read wrong; it now
// indexes with D, A cleared [OWN]. A mutant with the signed index must fail the long cases.
const { runCase } = require('./basic/harness.js');
const { buildBasic } = require('../tools/build-basic.js');

let n = 0, fail = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };

const letters = (len) => Array.from({ length: len }, (_, i) => String.fromCharCode(65 + (i % 26))).join('');
// the keyboard: LINE INPUT's reply typed after RUN; its length and its last three characters printed
const keyboard = (rom, len) => {
  const r = runCase(rom, `#timeout 200\n5 CLEAR 1000\n10 LINE INPUT A$:PRINT LEN(A$);RIGHT$(A$,3)\n#nowait\nRUN\n${letters(len)}\n`);
  return r.status === 'ok' ? r.transcript[r.transcript.length - 2] : r.status;
};
// the cassette: a record of len characters (len - 3 of A, then XYZ) written with PRINT #-1 and read back with
// LINE INPUT #-1; its length, its last three characters and whether it is the string written (-1)
const tape = (rom, len) => {
  const r = runCase(rom, `#timeout 200\n#tape-blank\n5 CLEAR 1000:B$=STRING$(${len - 3},"A")+"XYZ"\n`
    + '10 OPEN "O",#-1,"L":PRINT #-1,B$:CLOSE #-1:END\nRUN\n#tape-rewind\n'
    + `20 B$=STRING$(${len - 3},"A")+"XYZ":OPEN "I",#-1,"L":LINE INPUT #-1,A$:CLOSE #-1:PRINT LEN(A$);RIGHT$(A$,3);A$=B$\nRUN 20\n`);
  return r.status === 'ok' ? r.transcript[r.transcript.length - 2] : r.status;
};
const KEYS = [[127, ' 127 UVW'], [128, ' 128 VWX'], [129, ' 129 WXY'], [249, ' 249 MNO']];
const TAPES = [[200, ' 200 XYZ-1'], [240, ' 240 XYZ-1']];

const { rom } = buildBasic();
for (const [len, want] of KEYS) { const got = keyboard(rom, len); check(`a keyboard reply of ${len} characters taken whole`, got === want, JSON.stringify(got)); }
for (const [len, want] of TAPES) { const got = tape(rom, len); check(`a cassette record of ${len} characters taken whole`, got === want, JSON.stringify(got)); }

const signed = buildBasic({ edit: (f, s) => {
  if (f !== 'io.inc') return s;
  const from = '        CLRA                    ; (a line can be longer than 127 characters: D, not B, indexes it)\n        CLRB\nLNI2    TST     D,X';
  if (!s.includes(from)) throw new Error('mutant source not found');
  return s.replace(from, '        CLRB\n        NOP\nLNI2    TST     B,X');
} }).rom;
check('mutant "the line measured with a signed byte index": a keyboard reply of 129 characters cut',
  keyboard(signed, 129) !== KEYS[2][1]);
check('mutant "the line measured with a signed byte index": a cassette record of 200 characters read wrong',
  tape(signed, 200) !== TAPES[0][1]);

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
