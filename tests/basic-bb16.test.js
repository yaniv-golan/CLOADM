// Run: node tests/basic-bb16.test.js
//
// The clean-room BASIC (assembled at test time) against the original's black-box records of batch bb16
// (tests/basic/bb/bb16-real.jsonl: 100 cases of PLAY, PRINT USING, graphics, errors and strings), each case's program
// (tests/basic/cases/<case>.bas) replayed on ours through the black-box harness and compared as
// tools/basic-bb/compare.js compares them. Every case is identical but the ones listed in OPEN, which are the
// differences still to be fixed (docs/clean-room-basic.md section 10); a case in OPEN that becomes identical fails
// too, so the list is kept exact. Then mutants of the fixes made from this batch, each turning its case red.
const fs = require('fs'), path = require('path');
const { buildBasic } = require('../tools/build-basic.js');
const { runCase } = require('./basic/harness.js');
const { compare } = require('../tools/basic-bb/compare.js');

let n = 0, fail = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };

const records = fs.readFileSync(path.join(__dirname, 'basic/bb/bb16-real.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const caseText = (name) => fs.readFileSync(path.join(__dirname, 'basic/cases', `${name}.bas`), 'utf8');
const same = (rom, rec) => {
  const o = runCase(rom, caseText(rec.case));
  return compare(new Map([[rec.case, rec]]), new Map([[rec.case, { ...o, case: rec.case }]]));
};

// the differences still open: MID$ as an assignment target, PLAY's
// relative octave and tempo, its ?FC rules, dotted lengths and sound after an error, and five more (PAINT under
// BREAK, the first DAC level of five PLAY cases, play-soft-loud-soft)
const OPEN = new Set([
  'str-mid-first-last', 'str-mid-invalid-start', 'str-mid-replacement-width', 'str-gc-mid-alias',
  'play-octave-operators', 'play-tempo-halves', 'play-invalid-domain', 'play-dotted-default', 'play-substring-terminator',
  'err-break-paint', 'play-letter-number-pairs', 'play-nested-substrings', 'play-note-suffixes', 'play-rest-between-tones',
  'play-soft-loud-soft',
]);

const { rom } = buildBasic();
check('bb16 holds 100 recorded cases, every one with its program', records.length === 100 && records.every((r) => fs.existsSync(path.join(__dirname, 'basic/cases', `${r.case}.bas`))));
for (const rec of records) {
  const r = same(rom, rec);
  if (OPEN.has(rec.case)) check(`${rec.case}: still open (differs from the original's record)`, r.same === 0, 'now identical: take it out of OPEN');
  else check(`${rec.case}: identical to the original's record [BB bb16]`, r.same === 1, r.report.slice(0, 2).join(' | '));
}

// mutants of this batch's fixes
const rec = (name) => records.find((r) => r.case === name);
for (const [what, file, from, to, name] of [
  ['INSTR: an empty t$ found at a start past s$\'s end', 'strfunc.inc', '        BLS     INNO\n', '        BLO     INNO\n', 'str-instr-empty-edges'],
  ['DRAW: a name in the string read by PTRGET straight (?SN for X=Q$;)', 'mini.inc', '        JSR     MSNAME', '        JSR     PTRGET', 'draw-equals-substrings'],
  ['PRINT USING: nothing printed after the last item\'s ;', 'using.inc', '        CLR     <USANY          ; ;', '        BRA     US9\n        CLR     <USANY          ; ;', 'using-semicolon-cursor'],
]) {
  const m = buildBasic({ edit: (f, s) => { if (f !== file) return s; if (!s.includes(from)) throw new Error(`mutant source not found: ${from}`); return s.replace(from, to); } }).rom;
  check(`mutant "${what}": ${name} no longer identical`, same(m, rec(name)).same === 0);
}

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
