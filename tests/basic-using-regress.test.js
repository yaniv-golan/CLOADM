// Run: node tests/basic-using-regress.test.js
//
// PRINT USING's numeric field scanner (basic/using.inc USNUM) on the edges a review found no test held
// (docs/clean-room-basic.md section 2, PRINT USING): ** with $ (positive and negative), ** alone, $$, ** with $ and
// places, a trailing + with a negative number, a partial ^^^ printed as literals, and a field that ends at the very
// end of its format string (the format A$, one #, lies just below B$, "#", in the string space: the scanner must stop
// at A$'s length). The answers are the original's [BB bb14 using-star-dollar]. Each mutant of the scanner's rules must
// change one answer. Then formats of 124 to 129 letters and a field, replayed whole against the original's record
// [BB bb14 using-long-format]: a format character at 128 and beyond is read on into the format, not before it.
// Last, a string field with no closing %, after 124 to 130 letters [OWN: the original's is not recorded]: the field
// runs to the format's end, so "%" and five spaces are six places and "XYZWVU" fills them; the letters, the string and
// "/" are on the screen, each line starting afresh. Mutants: the field scan reading with a signed index (from the
// 128th character it reads before the format) and the scan reading one byte past the format's end.
// Then fields with both a leading + and a trailing - (one sign column for two signs: UNMINUS gives the + its place
// back), with and without an exponent [OWN: no record has such a field; ours as built, held so that a change to the
// sign columns shows; "+.##^^^^" on 999999999 printing "%+1.00E+09" is the original's, BB bb10 using-exp-edge].
// Mutant: UNMINUS's INC <USPOS gone (the + keeps a column of its own).
const { buildBasic } = require('../tools/build-basic.js');
const { runCase } = require('./basic/harness.js');
const fs = require('fs'), path = require('path');
const { compare } = require('../tools/basic-bb/compare.js');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };

const CASES = [
  ['"**$##";42', '**$42'], ['"**$##";-42', '*-$42'], ['"**##";42', '**42'], ['"$$##";42', ' $42'], ['"**$##.##";42', '**$42.00'],
  ['"##+";-5', ' 5-'], ['"##^^^";1.5', ' 2^^^'],
];
const program = CASES.map(([u], i) => `${10 + i * 10} PRINT USING ${u}`).join('\n')
  + '\n100 B$="#"+"":A$="#"+"":PRINT USING A$;55\nRUN\n';
const answers = (rom) => {
  const t = runCase(rom, program).transcript, k = t.lastIndexOf('RUN');
  return t.slice(k + 1, k + 1 + CASES.length + 1);
};
const want = [...CASES.map(([, w]) => w), '%55'];
{
  const got = answers(buildBasic().rom);
  CASES.forEach(([u, w], i) => check(`PRINT USING ${u}: ${JSON.stringify(w)}`, got[i] === w, JSON.stringify(got[i])));
  check('PRINT USING A$;55 with A$ "#" just below B$ "#": the field is one place, "%55"', got[CASES.length] === '%55', JSON.stringify(got[CASES.length]));
}
for (const [what, from, to] of [
  ['** without the $ that follows it', '        LDA     #8\n        BSR     UNFLAG\n        BRA     UNPLACE\n', '        LDA     #0\n        BSR     UNFLAG\n        BRA     UNPLACE\n'],
  ['a trailing + taken as a leading one', '        LDA     #32\n        BRA     UNTRAIL\n', '        LDA     #16\n        BRA     UNTRAIL\n'],
  ['three carets taken as an exponent', '        LDY     #4\n', '        LDY     #3\n'],
  ['no end-of-format test', '        BHS     UNEND\n', '        BRN     UNEND\n'],
]) {
  const rom = buildBasic({ edit: (f, t) => { if (f !== 'using.inc') return t; if (!t.includes(from)) throw new Error(`mutant source not found: ${from}`); return t.replace(from, to); } }).rom;
  const got = answers(rom);
  check(`mutant "${what}": an answer changes`, JSON.stringify(got) !== JSON.stringify(want), JSON.stringify(got));
}

const longRecord = fs.readFileSync(path.join(__dirname, 'basic/bb/bb14-real.jsonl'), 'utf8').trim().split('\n')
  .map((l) => JSON.parse(l)).find((r) => r.case === 'using-long-format');
const longText = fs.readFileSync(path.join(__dirname, 'basic/cases/using-long-format.bas'), 'utf8');
const longSame = (rom) => {
  const r = runCase(rom, longText);
  return compare(new Map([['using-long-format', longRecord]]), new Map([['using-long-format', { ...r, case: 'using-long-format' }]]));
};
{
  const r = longSame(buildBasic().rom);
  check('using-long-format: ours identical to the original\'s record [BB bb14]', r.same === 1, r.report.slice(0, 3).join(' | '));
}
for (const [what, from, to] of [
  ['USCHR reads with a signed index', '        LDA     D,X\n', '        LDA     B,X\n'],
  ['the field scan reads with a signed index', '        LDA     D,U\n', '        LDA     B,U\n'],
]) {
  const rom = buildBasic({ edit: (f, t) => { if (f !== 'using.inc') return t; if (!t.includes(from)) throw new Error(`mutant source not found: ${from}`); return t.replace(from, to); } }).rom;
  check(`mutant "${what}": using-long-format no longer identical`, longSame(rom).same === 0);
}

// fields with a leading + and a trailing -
const SIGNED = [
  ['"+##.#-";-1.25', '-1.3-'], ['"+##.#-";1.25', '+1.3'], ['"+.##^^^^-";999999999;-1', '%+1.00E+09 %-.10E+01-'],
  ['"+###-";-7', ' -7-'], ['"+###-";7', ' +7'], ['"+#.##-";-.5', '%-0.50-'], ['"##.#-";-1.25', ' 1.3-'], ['"+##.#";-1.25', ' -1.3'],
];
const signedProgram = SIGNED.map(([u], i) => `${10 + i * 10} PRINT USING ${u}`).join('\n') + '\nRUN\n';
const signed = (rom) => {
  const t = runCase(rom, signedProgram).transcript, k = t.lastIndexOf('RUN');
  return t.slice(k + 1, k + 1 + SIGNED.length);
};
{
  const got = signed(buildBasic().rom);
  SIGNED.forEach(([u, w], i) => check(`PRINT USING ${u}: ${JSON.stringify(w)}`, got[i] === w, JSON.stringify(got[i])));
  const from = '        INC     <USPOS\nUNMIN1';
  const rom = buildBasic({ edit: (f, t) => { if (f !== 'using.inc') return t; if (!t.includes(from)) throw new Error('mutant source not found: UNMINUS'); return t.replace(from, '        NOP\n        NOP\nUNMIN1'); } }).rom;
  const m = signed(rom);
  check('mutant "UNMINUS keeps the + its own column" (INC <USPOS gone): the signed fields change', m.length === SIGNED.length && JSON.stringify(m) !== JSON.stringify(SIGNED.map(([, w]) => w)), JSON.stringify(m));
}

// the unclosed string field: N letters, then the field "%" and five spaces, run to the format's end
const OPEN = 'CLEAR 1000:FOR N=124 TO 130:F$=STRING$(N,"A")+"%     ":PRINT USING F$;"XYZWVU";:PRINT "/":NEXT';
const openRows = (rom) => {
  const t = runCase(rom, OPEN + '\n').transcript, k = t.lastIndexOf('NG F$;"XYZWVU";:PRINT "/":NEXT');
  return t.slice(k + 1, t.lastIndexOf('OK'));
};
const rows = (text) => { const r = []; for (let i = 0; i < text.length; i += 32) r.push(text.slice(i, i + 32)); return r; };
const openWant = [];
for (let N = 124; N <= 130; N++) openWant.push(...rows('A'.repeat(N) + 'XYZWVU/'));
check('a string field with no closing %, after 124 to 130 letters: it runs to the format\'s end, six places', JSON.stringify(openRows(buildBasic().rom)) === JSON.stringify(openWant));
for (const [what, from, to] of [
  ['the string field scan reads with a signed index', '        LDA     D,Y             ; unsigned', '        LDA     B,Y             ; unsigned'],
  ['the string field scan reads one byte past the format', '        BHS     USS3            ; an unterminated', '        BHI     USS3            ; an unterminated'],
]) {
  const rom = buildBasic({ edit: (f, t) => { if (f !== 'using.inc') return t; if (!t.includes(from)) throw new Error(`mutant source not found: ${from}`); return t.replace(from, to); } }).rom;
  check(`mutant "${what}": the unclosed field's lines change`, JSON.stringify(openRows(rom)) !== JSON.stringify(openWant));
}
console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
