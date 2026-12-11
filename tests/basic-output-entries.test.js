// Run: node tests/basic-output-entries.test.js
//
// The character output that machine code calls at fixed ROM addresses [docs/clean-room-basic.md section 3, the ROM
// map]. Behaviour on the original, black-box [BB 561]:
//  * JSR [$A002] (the word at $A002, not published by Dragon Data, which the CMOC C compiler's Dragon library copies and
//    calls as its console output: DragonTet) writes A where output goes ($6F, DEVNUM): at the cursor, which moves on as
//    with PRINT, or with DEVNUM 254 to the printer; A, B, X, Y and U come back unchanged.
//  * JSR $800C (published: "writes A to the text screen") writes A on the screen whatever DEVNUM says: with DEVNUM 254
//    the character is still shown and the printer gets nothing. Ours sent it to the printer.
// Machine code in RAM run by EXEC (this suite's own, with the harness's guard off: no record is made from it) loads
// A = 'Q', B, X, Y and U with known values, makes the call, and stores what comes back at $7100-$7107.
// Mutants: the $A002 cell left $FFFF, the routine it names clobbering X, and $800C routed by DEVNUM again.
const { buildBasic } = require('../tools/build-basic.js');
const { runCase } = require('./basic/harness.js');

let n = 0, fail = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };

// PSHS Y,U; LDX #$1234; LDY #$5678; LDU #$9ABC; LDD #$5122 (A 'Q', B $22); the call; STD $7100; STX $7102;
// STY $7104; STU $7106; PULS Y,U,PC
const code = (call) => [0x34, 0x60, 0x8E, 0x12, 0x34, 0x10, 0x8E, 0x56, 0x78, 0xCE, 0x9A, 0xBC, 0xCC, 0x51, 0x22, ...call,
  0xFD, 0x71, 0x00, 0xBF, 0x71, 0x02, 0x10, 0xBF, 0x71, 0x04, 0xFF, 0x71, 0x06, 0x35, 0xE0];
const INDIRECT = (a) => [0xAD, 0x9F, a >> 8, a & 0xFF];       // JSR [a]
const DIRECT = (a) => [0xBD, a >> 8, a & 0xFF];                // JSR a
const KEPT = ' 81  34  18  52  86  120  154  188';             // A B X Y U as loaded
const run = (rom, call, devnum) => {
  const c = code(call), cmd = `POKE 111,${devnum}:EXEC 28672:PRINT`;      // (PRINT ends the line where output goes)
  const r = runCase(rom, `#timeout 20\nCLEAR 200,&H6FFF\n10 FOR I=0 TO ${c.length - 1}:READ B:POKE &H7000+I,B:NEXT\n`
    + `20 DATA ${c.join(',')}\nRUN\nCLS\n${cmd}\nFOR I=0TO7:?PEEK(28928+I);:NEXT\n`, { guard: false });
  if (r.status !== 'ok') return { status: r.status };
  const t = r.transcript, k = t.lastIndexOf(cmd), f = t.lastIndexOf('FOR I=0TO7:?PEEK(28928+I);:NEXT');
  return { status: 'ok', shown: t[k + 1], regs: t.slice(f + 1, t.length - 1).join('').trimEnd(),
    printer: r.printer ? Buffer.from(r.printer.hex, 'hex').toString('latin1') : '' };
};

function a002(rom, label) {
  const s = run(rom, INDIRECT(0xA002), 0);
  check(`${label}JSR [$A002], DEVNUM 0: Q at the cursor`, s.shown === 'Q', JSON.stringify(s));
  check(`${label}JSR [$A002]: A, B, X, Y and U unchanged`, s.regs === KEPT, JSON.stringify(s.regs));
  const p = run(rom, INDIRECT(0xA002), 254);
  check(`${label}JSR [$A002], DEVNUM 254: Q to the printer (then PRINT's CR), nothing on the screen`, p.printer === 'Q\r' && p.shown === 'OK', JSON.stringify(p));
  check(`${label}JSR [$A002], DEVNUM 254: A, B, X, Y and U unchanged`, p.regs === KEPT, JSON.stringify(p.regs));
}
const built = buildBasic();
check('the $A002 cell names PUBOUT', built.rom[0x2002] * 256 + built.rom[0x2003] === built.symbols.get('PUBOUT'), (built.rom[0x2002] * 256 + built.rom[0x2003]).toString(16));
a002(built.rom, '');
function s800c(rom, label) {
  const s = run(rom, DIRECT(0x800C), 0);
  check(`${label}JSR $800C, DEVNUM 0: Q at the cursor, A, B, X, Y and U unchanged`, s.shown === 'Q' && s.regs === KEPT, JSON.stringify(s));
  const p = run(rom, DIRECT(0x800C), 254);
  check(`${label}JSR $800C, DEVNUM 254: Q still on the screen`, p.shown === 'Q', JSON.stringify(p));
  check(`${label}JSR $800C, DEVNUM 254: the printer gets nothing of it (only PRINT's CR after)`, p.printer === '\r', JSON.stringify(p.printer));
  check(`${label}JSR $800C, DEVNUM 254: A, B, X, Y and U unchanged`, p.regs === KEPT, JSON.stringify(p.regs));
}
s800c(built.rom, '');

// Each mutation keeps its assembled width, so exercise the release entry table and pin placement.
const mutant = (edits) => buildBasic({ checks: 'production', edit: (f, s) => {
  const e = edits[f];
  if (!e) return s;
  if (!s.includes(e[0])) throw new Error(`mutant source not found: ${e[0]}`);
  return s.replace(e[0], e[1]);
} }).rom;
{
  const m = mutant({ 'vectbl.inc': ['        FDB     PUBOUT          ; $A002', '        FDB     $FFFF           ; $A002'] });
  const s = run(m, INDIRECT(0xA002), 0);
  check('mutant "$A002 left $FFFF": the call no longer prints Q and returns', !(s.status === 'ok' && s.shown === 'Q' && s.regs === KEPT), JSON.stringify(s));
}
{
  // Same assembled width: corrupt the caller's saved X high byte, then
  // finish the normal screen output and restore from that stack frame.
  const m = mutant({ 'public.inc': ['        JSR     $0167', '        STB     2,S\n        NOP'] });
  const s = run(m, INDIRECT(0xA002), 0);
  check('mutant "X clobbered": the registers no longer come back unchanged', s.shown === 'Q' && s.regs !== KEPT, JSON.stringify(s));
}

{
  const m = mutant({ 'd64basic.asm': ['        JMP     CHRSCN', '        JMP     CHROUT'] });
  const p = run(m, DIRECT(0x800C), 254);
  check('mutant "$800C routed by DEVNUM": with DEVNUM 254 the Q goes to the printer', !(p.shown === 'Q' && p.printer === '\r'), JSON.stringify(p));
}

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
