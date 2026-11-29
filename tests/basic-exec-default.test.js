// Run: node tests/basic-exec-default.test.js
//
// A bare EXEC at a fresh prompt: on the original it jumps to the address its cold start leaves at $9D-$9E and returns
// [BB 532]. Ours left $9D-$9E at 0 and refused EXEC with ?FC. Ours now seeds $9D-$9E at a cold start with an address of
// our own choosing, an RTS (EXRTS), so a bare EXEC returns at once and the prompt comes back; an EXEC or CLOADM with an
// address replaces it as before (and a 0 POKEd there is still refused rather than run). A mutant without the seed must
// fail.
const { buildBasic } = require('../tools/build-basic.js');
const { runCase } = require('./basic/harness.js');

let n = 0, fail = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };

const run = (rom, text, opts) => runCase(rom, `#timeout 5\n${text}`, opts);
const last = (r) => (r.status === 'ok' ? r.transcript[r.transcript.length - 2] : r.status);

const built = buildBasic(), { rom } = built, exrts = built.symbols.get('EXRTS');
check('EXRTS is an RTS in the ROM', rom[exrts - 0x8000] === 0x39, rom[exrts - 0x8000].toString(16));
{
  const r = run(rom, 'PRINT PEEK(157)*256+PEEK(158)\n');
  check(`a fresh machine: $9D-$9E hold EXRTS ($${exrts.toString(16).toUpperCase()})`, last(r) === ` ${exrts}`, JSON.stringify(last(r)));
}
{
  const r = run(rom, 'EXEC\nPRINT "BACK"\n');
  const t = r.transcript || [];
  check('a bare EXEC at a fresh prompt returns with no error', r.status === 'ok' && t.includes('BACK') && !t.some((l) => /\?FC|ERROR/.test(l)), JSON.stringify(t.slice(-6)));
}
{
  // our own machine code at $7000: LDA #42; STA $7100; RTS -- then a bare EXEC runs it again after an EXEC &H7000
  const r = run(rom, 'CLEAR 200,&H6FFF\nPOKE &H7000,&H86:POKE &H7001,42:POKE &H7002,&HB7:POKE &H7003,&H71:POKE &H7004,0:POKE &H7005,&H39\n'
    + 'EXEC &H7000:POKE &H7100,0:EXEC:PRINT PEEK(&H7100);PEEK(157)*256+PEEK(158)\n', { guard: false });
  check('EXEC &H7000 replaces the default: a bare EXEC after it runs $7000 again', last(r) === ' 42  28672', JSON.stringify(last(r)));
}

const unseeded = buildBasic({ edit: (f, s) => {
  if (f !== 'boot.inc') return s;
  const from = '        LDD     #EXRTS          ; EXEC\'s default';
  if (!s.includes(from)) throw new Error('mutant source not found');
  return s.replace(from, '        LDD     #0              ; EXEC\'s default');
} }).rom;
{
  const r = run(unseeded, 'EXEC\nPRINT "BACK"\n', { guard: false });
  check('mutant "no seed": a bare EXEC at a fresh prompt refused again (?FC)', r.status !== 'ok' || (r.transcript || []).some((l) => /\?FC/.test(l)), JSON.stringify((r.transcript || []).slice(-4)));
}

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
