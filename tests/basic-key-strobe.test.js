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
// KEYIN's cycles, measured directly: machine code with interrupts masked marks the cycle before and after each JSR
// $8006 by a write to $7200-$7202, and every PIA 0 access in between is timed from the first mark: a new key ('1'
// pressed at the mark), the same key still held on the next call, and a bounce (the key let go after the scan's eight
// reads, before the debounce reads it again). The figures are the clean-room ROM's own, identical before and after
// the key-matrix size pass (a661f35c and its successor); they hold the debounce's 300 passes and every PIA access to
// the cycle. Mutant: the debounce one pass short (LDX #299), which only the sound and cassette suites caught before.
const { buildBasic } = require('../tools/build-basic.js');
const { runCase, Basic } = require('./basic/harness.js');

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

// ---- KEYIN's cycles ----
// ORCC #$50; LDX #0; LEAX -1,X; BNE (about 35 fields, for the typed line's ENTER to be let go); JSR $8006 (the matrix
// as it is); STA $7200; JSR $8006; STA $7201; JSR $8006; STA $7202; ANDCC #$AF; RTS
const TIMED = [0x1A, 0x50, 0x8E, 0, 0, 0x30, 0x1F, 0x26, 0xFC, 0xBD, 0x80, 0x06, 0xB7, 0x72, 0x00, 0xBD, 0x80, 0x06,
  0xB7, 0x72, 0x01, 0xBD, 0x80, 0x06, 0xB7, 0x72, 0x02, 0x1C, 0xAF, 0x39];
// { first, second: the cycles from one mark to the next (a JSR $8006 and a STA extended each), pia: the PIA 0
// accesses of the first call, 'w' and the byte written to $FF02 or 'r' a read of $FF00, at their cycle from the mark }
function keyinCycles(rom, scenario) {
  const b = new Basic(rom);
  b.waitOk({ limit: 600, stable: 3 });
  const m = b.m, marks = [], pia = [];
  TIMED.forEach((v, i) => { m.ram[0x7000 + i] = v; });
  let t0 = null, reads = 0;
  m.busTaps.addWriteTap({ start: 0x7200, end: 0x7202 }, (a) => {
    marks.push(m.ioTime());
    if (a === 0x7200) { t0 = m.ioTime(); if (scenario !== 'none') m.setKey('1', true); }
  });
  m.busTaps.addReadTap({ start: 0xFF00, end: 0xFF00 }, () => {
    if (t0 === null || marks.length > 1) return;
    pia.push(`r${m.ioTime() - t0}`);
    if (scenario === 'bounce' && ++reads === 8) m.setKey('1', false);
  });
  m.busTaps.addWriteTap({ start: 0xFF02, end: 0xFF02 }, (a, v) => {
    if (t0 !== null && marks.length === 1) pia.push(`w${v.toString(16)}@${m.ioTime() - t0}`);
  });
  b.type('EXEC &H7000\n');
  for (let i = 0; i < 300 && marks.length < 3; i++) b.frame();
  m.setKey('1', false);
  return marks.length < 3 ? null : { first: marks[1] - marks[0], second: marks[2] - marks[1], pia: pia.join(' ') };
}
// the scan: each column strobed and read, 64 cycles apart (106 after the column with the key, which is counted)
const SCAN_KEY = 'wfe@44 r49 wfd@108 r113 wfb@214 r219 wf7@278 r283 wef@342 r347 wdf@406 r411 wbf@470 r475 w7f@534 r539';
const SCAN_NONE = 'wfe@44 r49 wfd@108 r113 wfb@172 r177 wf7@236 r241 wef@300 r305 wdf@364 r369 wbf@428 r433 w7f@492 r497';
const KEYIN_WANT = {
  // the debounce reads the key's column again at 3038 (300 passes later), then SHIFT's, then all columns low
  new: { first: 3130, second: 586, pia: `${SCAN_KEY} wfd@3038 r3043 w7f@3072 r3077 w0@3111` },
  // the key gone at the debounce's read: forgotten, all columns low, as quickly as a new key's decoding
  bounce: { first: 3130, second: 586, pia: `${SCAN_KEY} wfd@3038 r3043 w0@3111` },
  none: { first: 586, second: 586, pia: `${SCAN_NONE} w0@567` },
};
for (const [scenario, want] of Object.entries(KEYIN_WANT)) {
  const got = keyinCycles(rom, scenario);
  check(`KEYIN, ${scenario}: ${want.first} cycles, then ${want.second} for the next call (the key held, or none)`, got && got.first === want.first && got.second === want.second, JSON.stringify(got));
  check(`KEYIN, ${scenario}: every PIA 0 access at its cycle`, got && got.pia === want.pia, JSON.stringify(got && got.pia));
}
const shortDebounce = buildBasic({ edit: (f, s) => {
  if (f !== 'keyboard.inc') return s;
  const from = '        LDX     #300\n';
  if (!s.includes(from)) throw new Error('mutant source not found');
  return s.replace(from, '        LDX     #299\n');
} }).rom;
{
  const got = keyinCycles(shortDebounce, 'new');
  check('mutant "the debounce a pass short" (LDX #299): a new key no longer takes 3130 cycles', got !== null && got.first !== KEYIN_WANT.new.first, JSON.stringify(got));   // (the run must reach its three marks)
}

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
