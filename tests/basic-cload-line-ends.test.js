// Run: node tests/basic-cload-line-ends.test.js
//
// CLOAD of a program saved as text (an ASCII file): which bytes end a line [BB 532 and BB 558, on the original]. Every
// line feed ($0A) is dropped as it is read from the tape, wherever it is: after a carriage return (CR LF, as other
// machines' text files end their lines), before one, alone between two lines (the text either side then makes one
// line), in the middle of a keyword (dropped before the line is tokenised), first in the file, or two together. Only a
// carriage return ends a line, and a last line with no carriage return is not stored. Every load ends at OK.
// Ours stored the LF: after CR LF it began the next line, which had no number (?DS ERROR, the line lost); in a line it
// stayed inside it; and ours stored a last line with no CR. Each tape is a fixture written here (our own text, nothing
// from a ROM). Mutants: a line feed kept in the line (case 4 tokenised differently), and the unterminated last line
// stored (case 5), and every control byte below 13 dropped (a tab no longer stored).
const fs = require('fs'), os = require('os'), path = require('path');
const { buildBasic } = require('../tools/build-basic.js');
const { runCase } = require('./basic/harness.js');

let n = 0, fail = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cload-line-ends-'));
const tape = (name, text) => fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify({
  provenance: 'Written by tests/basic-cload-line-ends.test.js: our own short program as text, for which bytes end a line.',
  files: [{ name: 'P', type: 'basic', ascii: true, data: [...text].map((c) => c.charCodeAt(0)) }],
}));
const TWO = ['10 PRINT 1', '20 PRINT 2'];
const CASES = [
  ['cr', '10 PRINT 1\r20 PRINT 2\r', TWO, 'a carriage return ends each line'],
  ['lf', '10 PRINT 1\n20 PRINT 2\r', ['10 PRINT 120 PRINT 2'], '1, a lone line feed between lines: dropped, one line'],
  ['lfcr', '10 PRINT 1\n\r20 PRINT 2\n\r', TWO, '2, LF CR: the line feeds dropped'],
  ['crlf', '10 PRINT 1\r\n20 PRINT 2\r\n', TWO, '3, CR LF: the line feeds dropped'],
  ['mid', '20 PR\nINT 2\r', ['20 PRINT 2'], '4, a line feed inside PRINT: dropped before the line is tokenised'],
  ['nocr', '10 PRINT 1\n', [], '5, one line with a line feed and no carriage return: nothing stored'],
  ['first', '\n10 PRINT 1\r', ['10 PRINT 1'], '6, a line feed first in the file'],
  ['crlflf', '10 PRINT 1\r\n\n20 PRINT 2\r', TWO, '7, CR LF LF: both line feeds dropped'],
  ['lastnocr', '10 PRINT 1\r20 PRINT 2', ['10 PRINT 1'], 'a last line with no carriage return: not stored'],
];
for (const [name, text] of CASES) tape(name, text);
tape('lfref', '10 PRINT 120 PRINT 2\r');   // case 1's text with no LF at all
tape('tab', '10 REM A\tB\r');               // another control byte (9, a tab) inside a line: still stored
tape('tabref', '10 REM AB\r');
const load = (rom, name, after) => runCase(rom, `#tape ${name}\nCLOAD\n${after}\n`, { tapes: dir });
const listed = (rom, name) => {
  const r = load(rom, name, 'LIST');
  if (r.status !== 'ok') return [r.status];
  const t = r.transcript, k = t.lastIndexOf('LIST');
  return t.slice(k + 1, t.lastIndexOf('OK'));
};
const loadedOK = (rom, name) => {
  const r = load(rom, name, 'REM');
  return r.status === 'ok' && !r.transcript.some((l) => /ERROR/.test(l));
};
// the program's end (VARTAB, $1B-$1C): a stored LF makes it a byte longer, which LIST cannot show (an LF prints nothing)
const programEnd = (rom, name) => {
  const r = load(rom, name, 'PRINT PEEK(27)*256+PEEK(28)');
  return r.status === 'ok' ? r.transcript[r.transcript.length - 2] : r.status;
};
// case 4's line as stored: the bytes after its link and number (PRINT's token $87, a space, the digit 2, the end)
const midBytes = (rom) => {
  const r = load(rom, 'mid', 'PRINT PEEK(&H1E05);PEEK(&H1E06);PEEK(&H1E07);PEEK(&H1E08)');
  return r.status === 'ok' ? r.transcript[r.transcript.length - 2] : r.status;
};

const { rom } = buildBasic();
for (const [name, , want, what] of CASES) {
  const got = listed(rom, name);
  check(`CLOAD, ${what}: LIST shows ${JSON.stringify(want)}`, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got));
  check(`CLOAD, ${what}: the load ends at OK, no error`, loadedOK(rom, name));
}
check('1: the one line as long as the same text without the line feed', programEnd(rom, 'lf') === programEnd(rom, 'lfref'), `${programEnd(rom, 'lf')} ${programEnd(rom, 'lfref')}`);
check('a control byte other than LF or CR (a tab) still stored: the program a byte longer than without it', +programEnd(rom, 'tab') === +programEnd(rom, 'tabref') + 1, `${programEnd(rom, 'tab')} ${programEnd(rom, 'tabref')}`);
check('4: the line stored as PRINT\'s token, a space, 2 ($87 $20 $32) and its end', midBytes(rom) === ' 135  32  50  0', JSON.stringify(midBytes(rom)));

const mutant = (from, to) => buildBasic({ edit: (f, s) => {
  if (f !== 'cassette.inc') return s;
  if (!s.includes(from)) throw new Error(`mutant source not found: ${from}`);
  return s.replace(from, to);
} }).rom;
const keptLF = mutant('CLA2B   CMPA    #10 ', 'CLA2B   CMPA    #$FF ');
check('mutant "a line feed kept": case 4 no longer stored as PRINT 2', midBytes(keptLF) !== ' 135  32  50  0', JSON.stringify(midBytes(keptLF)));
const storesLast = mutant('CLA4    TST     <CLDBAS', 'CLA4    LBSR    CLLINE\n        TST     <CLDBAS');
const dropsLow = mutant('        BNE     CLA2B', '        BNE     CLA3A');
check('mutant "every byte below 13 dropped": the tab no longer stored', +programEnd(dropsLow, 'tab') !== +programEnd(dropsLow, 'tabref') + 1, `${programEnd(dropsLow, 'tab')} ${programEnd(dropsLow, 'tabref')}`);
check('mutant "the last line stored without its CR": case 5 lists a line', JSON.stringify(listed(storesLast, 'nocr')) !== '[]', JSON.stringify(listed(storesLast, 'nocr')));
fs.rmSync(dir, { recursive: true, force: true });

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
