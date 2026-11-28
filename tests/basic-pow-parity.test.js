// Run: node tests/basic-pow-parity.test.js
//
// A negative base to a whole power takes its sign from the power's parity (docs/clean-room-basic.md section 5, ^):
// the whole exponent's lowest bit, at every size the mantissa holds. The bb14b record of the real Dragon 64 BASIC
// (tests/basic/bb/bb14b-real.jsonl, case fn-pow-odd) replayed whole, which ours must give identically: (-1)^32767
// -1.00000529, ^32768 1.00000529, ^32769 -1.00000529, ^65537 -1.00001058, with SGN of each, and (-1)^3, (-1)^4.
// Mutants of the parity rule must not be identical. Then [OWN] the edges the record does not reach: a power of
// 2^31+1 (the top of what QINT turns into an integer) is odd, and 2^33 and 2^33+4 (no lower bit in the mantissa)
// even.
const fs = require('fs'), path = require('path');
const { runCase } = require('./basic/harness.js');
const { buildBasic } = require('../tools/build-basic.js');
const { compare } = require('../tools/basic-bb/compare.js');
let n = 0, fail = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };

const record = fs.readFileSync(path.join(__dirname, 'basic/bb/bb14b-real.jsonl'), 'utf8').trim().split('\n')
  .map((l) => JSON.parse(l)).find((r) => r.case === 'fn-pow-odd');
const text = fs.readFileSync(path.join(__dirname, 'basic/cases/fn-pow-odd.bas'), 'utf8');
const same = (rom) => {
  const r = runCase(rom, text);
  return compare(new Map([['fn-pow-odd', record]]), new Map([['fn-pow-odd', { ...r, case: 'fn-pow-odd' }]]));
};
const mutant = (from, to) => buildBasic({ edit: (f, t) => {
  if (f !== 'mathfn.inc') return t;
  if (!t.includes(from)) throw new Error(`mutant source not found: ${from}`);
  return t.replace(from, to);
} }).rom;

const { rom } = buildBasic();
check('the record holds fn-pow-odd', !!record);
{
  const r = same(rom);
  check('fn-pow-odd: ours identical to the original\'s record [BB bb14b]', r.same === 1, r.report.slice(0, 3).join(' | '));
}
const MUTANTS = [
  ['a power of 32768 and more taken as even', '        CMPA    #128+32         ; 2^32', '        CMPA    #128+15         ; 2^32'],
  ['the parity never set', '        ROL     <PWSGN', '        TST     <PWSGN'],
  ['the parity from the second bit', '        LSR     <FACM+3\n', '        LSR     <FACM+3\n        LSR     <FACM+3\n'],
];
for (const [what, from, to] of MUTANTS) check(`mutant "${what}": no longer identical`, same(mutant(from, to)).same === 0);

// [OWN] the edges: SGN((-1)^(2^31+1)) is -1; SGN((-1)^(2^33)) and SGN((-1)^(2^33+4)) are 1 (2^33+4 is held exactly,
// its mantissa's lowest bit set, so taking it as odd shows)
const edges = '#timeout 20\nPRINT SGN((-1)^2147483649);SGN((-1)^8589934592);SGN((-1)^8589934596)\n';
const edgeOk = (r) => r.status === 'ok' && r.transcript.includes('-1  1  1');
{
  const r = runCase(rom, edges);
  check('[OWN] (-1)^(2^31+1) is negative, (-1)^(2^33) and (-1)^(2^33+4) positive', edgeOk(r), r.transcript.slice(-3).join(' | '));
}
check('mutant "2^32 and up not taken as even": the edge check fails',
  !edgeOk(runCase(mutant('        BHI     PW2\n        JSR     QINT', '        BRN     PW2\n        JSR     QINT'), edges)));

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
