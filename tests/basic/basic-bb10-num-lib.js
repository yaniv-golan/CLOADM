// The shared part of tests/basic-bb10-num*.test.js: bb10 records of the real Dragon 64 BASIC
// (tests/basic/bb/bb10-real.jsonl) and bb9's rnd-args replayed whole on the clean-room BASIC (docs/clean-room-basic.md
// section 5). Each case is compared with its recorded transcript, including wrapping. Mutants of each rule must change the replay.
const fs = require('fs'), path = require('path');
const { runCase } = require('./harness.js');
const { buildBasic } = require('../../tools/build-basic.js');
let n = 0, fail = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };

const load = (f) => new Map(fs.readFileSync(path.join(__dirname, 'bb', f), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).map((r) => [r.case, r]));
const records = new Map([...load('bb9-real.jsonl'), ...load('bb10-real.jsonl')]);
const caseText = (c) => fs.readFileSync(path.join(__dirname, 'cases', `${c}.bas`), 'utf8');
function replay(rom, c) {
  const want = records.get(c).transcript, got = runCase(rom, caseText(c)).transcript;
  let at = -1;
  for (let i = 0; i < Math.max(want.length, got.length); i++) if (want[i] !== got[i]) { at = i; break; }
  return { same: at < 0, detail: at < 0 ? `${got.length} lines` : `line ${at}: ${JSON.stringify(want[at])} vs ${JSON.stringify(got[at])}` };
}
// A mutant is built without EDIT (the cases here type no EDIT): some add code (TAN as SIN/COS, 41 bytes; FOUT's old
// steps, 19), more than the ROM as built has free, and EDIT's room lets them assemble with the rest of the ROM as is.
const noEdit = (f, t) => (f === 'd64basic.asm' ? t.replace('        INCLUDE "edit.inc"\n', 'EDIT    EQU     UNIMPL\nTXREADY JSR     $0197\n        JMP     READY\n') : t);
const mutant = (file, from, to) => buildBasic({ edit: (f, t) => {
  t = noEdit(f, t);
  if (f !== file) return t;
  if (!t.includes(from)) throw new Error(`mutant source not found in ${file}: ${from}`);
  return t.replace(from, to);
} }).rom;

// the cases on ours, then the mutants ([cases, what, file, from, to]), each of which must change the replay of every
// case it names
function run(CASES, MUTANTS) {
  const { rom } = buildBasic();
  for (const c of CASES) {
    const r = replay(rom, c);
    check(`${c}: ours identical to the original's record [BB]`, r.same, r.detail);
  }
  // the control: each case as recorded on the ROM the mutants are built from (EDIT left out, nothing else changed), so
  // a mutant's difference is its own change's
  const base = buildBasic({ edit: noEdit }).rom;
  for (const c of CASES) check(`${c}: as recorded on the ROM the mutants start from (without EDIT)`, replay(base, c).same, replay(base, c).detail);
  for (const [cases, what, file, from, to] of MUTANTS) {
    const r = mutant(file, from, to);
    for (const c of cases) check(`${c} mutant "${what}": no longer as recorded`, !replay(r, c).same);
  }
}

const tally = () => ({ n, fail });

module.exports = { run, tally };
