// Run: node tests/basic-key-strobe.test.js
//
// The keyboard's column strobe after a key scan. On the original, the keyboard routines (JSR $8006, JSR $BBE5, and the
// scan at the idle prompt) leave PIA 0 port B ($FF02) at $00, every column driven low [BB 561], so a program that
// reads $FF00 right after them, with no strobe of its own, sees any key held as a row bit at 0: Dig-It reads LDA $FF00
// : ANDA #1 for its '1' (row 0). Ours left $FF02 at $FF (no column driven), and such a read saw no key. KEYIN's two
// exits now write 0 rather than $FF (LDB #0 for LDB #$FF: the same bytes and cycles).
// Machine code in RAM run by EXEC (this suite's own, with the harness's guard off: no record is made from it): it
// polls through the entry until a key comes, then reads $FF00 and stores it at $7100; '1' is typed and held. Then
// the same with one more poll first, which finds no new key while '1' is still held (KEYIN's other exit, the one a
// program waiting on a held key goes through), its A stored at $7101.
// Mutants: each of KEYIN's two exits leaving $FF again.
const { buildBasic } = require('../tools/build-basic.js');
const { runCase } = require('./basic/harness.js');

let n = 0, fail = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };

// JSR entry; BEQ back (no key yet); LDA $FF00; STA $7100; RTS
const code = (entry) => [0xBD, entry >> 8, entry & 0xFF, 0x27, 0xFB, 0xB6, 0xFF, 0x00, 0xB7, 0x71, 0x00, 0x39];
// JSR entry; BEQ back; JSR entry (no new key: A = 0); STA $7101; LDA $FF00; STA $7100; RTS
const codeNone = (entry) => [0xBD, entry >> 8, entry & 0xFF, 0x27, 0xFB, 0xBD, entry >> 8, entry & 0xFF, 0xB7, 0x71, 0x01,
  0xB6, 0xFF, 0x00, 0xB7, 0x71, 0x00, 0x39];
// the row bits read after the call with '1' (row 0, column 1) held: PRINT PEEK(&H7100) AND 1 (0: seen); with none,
// also the second poll's A
const row0 = (rom, entry, none = false) => {
  const c = none ? codeNone(entry) : code(entry);
  const r = runCase(rom, `#timeout 20\nCLEAR 200,&H6FFF\n10 FOR I=0 TO ${c.length - 1}:READ B:POKE &H7000+I,B:NEXT\n`
    + `20 DATA ${c.join(',')}\nRUN\n#nowait\nEXEC &H7000\n1\nPRINT PEEK(&H7100) AND 1${none ? ';PEEK(&H7101)' : ''}\n`, { guard: false });
  return r.status === 'ok' ? r.transcript[r.transcript.length - 2] : r.status;
};

const { rom, symbols } = buildBasic();
// The contact-to-character map, including the electrically unused contacts. Zero
// here means silent; $FE is the action that toggles case, as in the matrix map.
{
  const at = (name) => symbols.get(name) - 0x8000;
  const plain = [...Buffer.from('0123456789:;,-./@ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 94, 10, 8, 9, 32, 13, 12, 3, 0, 0, 0, 0, 0];
  const shifted = [254, ...Buffer.from("!\"#$%&'()*+<=>?"), 19, ...Buffer.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ'),
    95, 91, 21, 93, 32, 13, 92, 3, 0, 0, 0, 0, 0];
  for (const [plane, expected] of [['KPLAIN', plain], ['KSHIFT', shifted]]) {
    const actual = [];
    let group = 0;
    for (let key = 0; key < 56; key++) {
      if (key === rom[at('KENDKEY') + group]) group++;
      const value = key ^ rom[at(plane) + group];
      actual.push(value >= 128 ? 0 : value === 0 ? 254 : value);
    }
    check(plane + ' decodes all 56 matrix contacts', actual.join() === expected.join());
  }
  let message = '';
  try {
    buildBasic({ edit: (f, t) => f === 'program.inc' ? t.replace('KPLAIN  FCB', '        FCB     0\nKPLAIN  FCB') : t });
  } catch (e) { message = e.message; }
  check('an extra byte between the keyboard planes is refused', message.includes('keyboard mask planes'));
}
for (const entry of [0x8006, 0xBBE5]) {
  check(`after JSR $${entry.toString(16).toUpperCase()} returns a key, $FF00 reads the held '1' (row 0) low`, row0(rom, entry) === ' 0', JSON.stringify(row0(rom, entry)));
}
check('a second poll with \'1\' still held: no new key (A = 0), and $FF00 reads it low', row0(rom, 0x8006, true) === ' 0  0', JSON.stringify(row0(rom, 0x8006, true)));
const kept = buildBasic({ edit: (f, s) => {
  if (f !== 'keyboard.inc') return s;
  const from = 'KIOK    LDB     #0 ';
  if (!s.includes(from)) throw new Error('mutant source not found');
  return s.replace(from, 'KIOK    LDB     #$FF ');
} }).rom;
check('mutant "the columns left high after a key": $FF00 no longer reads the held key', row0(kept, 0x8006) !== ' 0', JSON.stringify(row0(kept, 0x8006)));

const keptNone = buildBasic({ edit: (f, s) => {
  if (f !== 'keyboard.inc') return s;
  const from = 'KINONE  LDB     #0\n';
  if (!s.includes(from)) throw new Error('mutant source not found');
  return s.replace(from, 'KINONE  LDB     #$FF\n');
} }).rom;
check('mutant "the columns left high when no key is new": $FF00 no longer reads the held key', row0(keptNone, 0x8006, true) !== ' 0  0', JSON.stringify(row0(keptNone, 0x8006, true)));

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
