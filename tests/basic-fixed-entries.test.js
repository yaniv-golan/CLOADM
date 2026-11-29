// Run: node tests/basic-fixed-entries.test.js
//
// Entry points other programs call at fixed ROM addresses outside the published table [third-party interface:
// docs/clean-room-basic.md section 3, the ROM map]. Each is pinned where its callers jump, and each is held here by its place in
// the build and by what it does, so a layout change that moves one fails this suite rather than silently sending a
// program into the middle of another routine (as $BBE5 was: an RTS on one build, inside PLAY on the next).
//  * $8000-$8001 read $7E $BB, CROSS-LIB's sign of a Dragon, and the jump there is to the keyboard poll.
//  * $BBE5 polls the keyboard as $8006 does (Dig-It's KEY2 JSR $BBE5; the Blitz type-in): A = a new key's code, or 0.
// Behaviour through machine code in RAM run by EXEC (this suite's own cases, with the harness's guard off: no record
// is made from them). Mutants: the stub one byte off (tools/build-basic.js then cannot pin it and a mutant's build puts
// it after the code), and $8000's jump straight to KEYIN (the signature lost).
const { buildBasic } = require('../tools/build-basic.js');
const { runCase } = require('./basic/harness.js');

let n = 0, fail = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };

// machine code at $7000: JSR entry; BEQ back (no key yet); STA $7100; RTS -- then PRINT the key read
const pollVia = (entry) => [0xBD, entry >> 8, entry & 0xFF, 0x27, 0xFB, 0xB7, 0x71, 0x00, 0x39];
// machine code at $7000: JSR entry once; STA $7100; RTS -- with no key down, the poll gives 0
const pollOnce = (entry) => [0xBD, entry >> 8, entry & 0xFF, 0xB7, 0x71, 0x00, 0x39];
const program = (code) => `#timeout 20\nCLEAR 200,&H6FFF\n10 FOR I=0 TO ${code.length - 1}:READ B:POKE &H7000+I,B:NEXT\n`
  + `20 DATA ${code.join(',')}\nRUN\n`;
const lastLine = (r) => (r.status === 'ok' ? r.transcript[r.transcript.length - 2] : r.status);
// a key typed while the loop waits: Q (81)
const keyRead = (rom, entry) => lastLine(runCase(rom, program(pollVia(entry)) + '#nowait\nEXEC &H7000\nQ\nPRINT PEEK(&H7100)\n', { guard: false }));
const idleRead = (rom, entry) => lastLine(runCase(rom, program(pollOnce(entry)) + 'EXEC &H7000:PRINT PEEK(&H7100)\n', { guard: false }));

function entries(built) {
  const rom = built.rom, at = (a) => rom[a - 0x8000];
  check('$8000-$8001 read $7E $BB (CROSS-LIB\'s sign of a Dragon)', at(0x8000) === 0x7E && at(0x8001) === 0xBB, `${at(0x8000).toString(16)} ${at(0x8001).toString(16)}`);
  check('KBPOLL is at $BBE5 in the build', built.symbols.get('KBPOLL') === 0xBBE5, (built.symbols.get('KBPOLL') || 0).toString(16));
  check('JSR $BBE5 with Q typed returns its code, 81', keyRead(rom, 0xBBE5) === ' 81', JSON.stringify(keyRead(rom, 0xBBE5)));
  check('JSR $BBE5 with no key down returns 0', idleRead(rom, 0xBBE5) === ' 0', JSON.stringify(idleRead(rom, 0xBBE5)));
  check('JSR $8000 with Q typed returns its code, 81 (the jump there is the poll too)', keyRead(rom, 0x8000) === ' 81', JSON.stringify(keyRead(rom, 0x8000)));
}
entries(buildBasic());

const mutant = (file, from, to) => buildBasic({ edit: (f, s) => {
  if (f !== file) return s;
  if (!s.includes(from)) throw new Error(`mutant source not found: ${from}`);
  return s.replace(from, to);
} });
{
  const m = mutant('kbpoll.inc', 'KBPOLL  JMP     KEYIN', '        NOP\nKBPOLL  JMP     KEYIN');
  check('mutant "the stub one byte off": JSR $BBE5 no longer returns the key', keyRead(m.rom, 0xBBE5) !== ' 81', JSON.stringify(keyRead(m.rom, 0xBBE5)));
}
{
  const m = mutant('d64basic.asm', '        ORG     $8000\n        JMP     KBPOLL', '        ORG     $8000\n        JMP     KEYIN');
  check('mutant "$8000 jumps straight to KEYIN": the sign is lost', !(m.rom[0] === 0x7E && m.rom[1] === 0xBB), `${m.rom[0].toString(16)} ${m.rom[1].toString(16)}`);
}

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
