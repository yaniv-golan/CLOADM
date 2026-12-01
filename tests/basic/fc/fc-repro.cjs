// Re-produce tests/basic/fc/fc-018e.md: which statements raise ?FC, and what A,B the error exit leaves at the
// published hook $018E, on any Dragon 64 BASIC image. Records only; facts only.
//
//   node tests/basic/fc/fc-repro.cjs <original-rom> <ours-rom> [label-original] [label-ours]
//
// Each ROM is run the same way: for every statement, a fresh Dragon 64 (an earlier statement's error or variable
// would otherwise leak into the next), CLS, then the statement typed in direct mode with a PC probe that fires before
// the instruction at $018E runs and snapshots the CPU's A and B there. No machine code is installed and no RAM is
// written: nothing is read from, or written to, the ROM. A statement that raises no error leaves the hook untouched
// ("(no hook)").
//
// The original ROM is supplied by path by whoever runs this; they must supply it. This tool ships no ROM.
const fs = require('fs'), path = require('path');
const { Basic } = require(path.join(__dirname, '..', 'harness.js'));

const STATEMENTS = [
  // the report's list, plus LOG at its edges
  'PRINT SQR(-1)', 'PRINT LOG(0)', 'PRINT LOG(-1)', 'PRINT CHR$(256)', 'PRINT CHR$(257)',
  'PRINT LEFT$("A",-1)', 'PRINT JOYSTK(4)',
  // other ?FC risers, one per function that takes a code, an offset or a size
  'PRINT RIGHT$("A",-1)', 'PRINT MID$("ABC",0,1)', 'PRINT MID$("ABC",-1,1)', 'PRINT MID$("ABC",1,-1)',
  'PRINT STRING$(-1,"A")', 'PRINT STRING$(2,-1)', 'PRINT ASC("")', 'A$="":PRINT ASC(A$)',
  'PRINT PEEK(-1)', 'PRINT PEEK(-32768)', 'PRINT CHR$(-1)', 'PRINT CHR$(-32768)', 'PRINT STRING$(-1,65)',
  'PRINT LEFT$("AB",-2)', 'PRINT RIGHT$("AB",-2)', 'PRINT INSTR(-1,"AB","A")', 'PRINT JOYSTK(-1)',
  // CHR$ across the 256..511 and 32768.. (the $01 and $90 cases)
  'PRINT CHR$(16384)', 'PRINT CHR$(32768)', 'PRINT CHR$(32769)', 'PRINT CHR$(49152)', 'PRINT CHR$(65536)',
  // the other error classes, for contrast
  'PRINT EXP(1E30)', 'PRINT SQR(2)^1E30', 'PRINT CINT(1E30)', 'PRINT 1/0', 'PRINT SGN("A")',
  'PRINT INT("A")', 'PRINT ABS("A")', 'PRINT DIM("A")', 'PCOPY 8,1', 'PMODE4,1:POINT(700,0)',
];

// -> { label, status, rows: [{ stmt, A, B, hookCalls, err }] }, reading nothing of the ROM but its own execution.
// Each statement runs on a FRESH machine: an earlier statement's error or variable can otherwise leak into the next
// (a contaminated sequence gives different answers), so no statement shares a machine with another.
function table(romPath, label) {
  const rom = new Uint8Array(fs.readFileSync(romPath));
  if (rom.length !== 0x4000) throw new Error(`${romPath}: ${rom.length} bytes, not a 16384-byte Dragon 64 image`);
  const rows = [];
  for (const stmt of STATEMENTS) {
    const b = new Basic(rom);
    if (!b.waitOk({ limit: 1500 })) return { label, status: 'no-boot', rows: [] };
    b.m.ram.fill(0x60, 0x400, 0x600);                   // blank the boot screen from outside (no banner)
    b.type('CLS\n');
    if (!b.waitOk({ limit: 600 })) return { label, status: 'no-clean-start', rows: [] };
    let hit = null, calls = 0;
    b.m.addProbe((pc) => { if (pc === 0x018E) { calls++; hit = { a: b.m.cpu.a, b: b.m.cpu.b }; } });
    b.type(stmt + '\n'); b.run(90);
    const err = (b.screen().find((l) => /^\?\S+ ERROR/.test(l.trim())) || '').trim();
    rows.push({ stmt, A: hit ? hit.a : null, B: hit ? hit.b : null, hookCalls: calls, err });
  }
  return { label, status: 'ok', rows };
}

const args = process.argv.slice(2);
if (args.length < 2) { console.error('usage: fc-repro.cjs <original-rom> <ours-rom> [label-original] [label-ours]'); process.exitCode = 2; }
else {
  const O = table(args[0], args[2] || 'original'), W = table(args[1], args[3] || 'ours');
  const f = (r) => (r.A == null ? '(no hook)' : `${r.A} ${r.B}`);
  console.log('| statement | original A,B | ours A,B | original error | ours error |');
  console.log('|---|---|---|---|---|');
  for (let i = 0; i < STATEMENTS.length; i++) {
    const a = O.rows[i], b = W.rows[i];
    console.log(`| \`${a.stmt}\` | ${f(a)} | ${f(b)} | ${a.err || '(none)'} | ${b.err || '(none)'} |`);
  }
  const by = {};
  for (const r of O.rows) if (r.hookCalls) { const k = `${r.A},${r.B}`; (by[k] = by[k] || []).push(r.stmt); }
  console.log('\n== original hook A,B groups ==');
  for (const k of Object.keys(by).sort((x, y) => by[y].length - by[x].length)) console.log((`${k}  (${by[k].length})`).padEnd(14), by[k].slice(0, 4).join(' | '));
}
