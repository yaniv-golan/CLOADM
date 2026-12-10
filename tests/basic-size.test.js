// Run: node tests/basic-size.test.js
//
// tools/basic-size.js, which ranks the clean-room BASIC's routines and gives its budget (docs/clean-room-basic.md,
// section 2): a routine ends at the next label or at its module's end, a label that emits no bytes (on a line of its
// own, or RMB 0) still starts one, an EQU does not; and the budget counts as free only the gap between the code's
// end and the vectors, with the published entry points ($8006-$8029, $A000-$A00D) reserved. Checked on hand-built listings whose sizes are counted by hand,
// and on the real build against a count made from the listing line by line.
const { routines, budget } = require('../tools/basic-size.js');
const { buildBasic } = require('../tools/build-basic.js');
let n = 0, fail = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const size = (rs, name) => (rs.find((r) => r.name === name) || {}).size;

// a hand-built listing: module a.inc (CODE 3 bytes + 2 bytes, then LAST 1 byte), then b.inc (a bare label TABLE
// over 4 bytes of data, an EQU between, then MARK RMB 0 and 2 bytes; END at the same address as MARK's last + 1)
const L = (file, addr, src, bytes = []) => ({ file, addr, src, bytes });
const hand = [
  L('a.inc', 0x8100, 'CODE    LDX     #1', [0x8E, 0, 1]),
  L('a.inc', 0x8103, '        BRA     CODE', [0x20, 0xFB]),
  L('a.inc', 0x8105, '* a comment'),
  L('a.inc', 0x8105, 'LAST    RTS', [0x39]),
  L('b.inc', 0x0010, 'NAMED   EQU     $10'),
  L('b.inc', 0x8106, 'TABLE'),
  L('b.inc', 0x8106, '        FCB     1,2', [1, 2]),
  L('b.inc', 0x8106, 'ALIAS   EQU     TABLE'),
  L('b.inc', 0x8108, '        FCB     3,4', [3, 4]),
  L('b.inc', 0x810A, 'MARK    RMB     0'),
  L('b.inc', 0x810A, '        FDB     TABLE', [0x81, 0x06]),
  L(null, 0x810C, 'ROMEND  RMB     0'),
];
const hr = routines(hand);
check('a routine runs to the next label', size(hr, 'CODE') === 5, `CODE ${size(hr, 'CODE')}`);
check('a module\'s last routine ends with its module (not the next module\'s tables)', size(hr, 'LAST') === 1, `LAST ${size(hr, 'LAST')}`);
check('a label on a line of its own starts a routine', size(hr, 'TABLE') === 4, `TABLE ${size(hr, 'TABLE')}`);
check('an RMB 0 label starts a routine', size(hr, 'MARK') === 2, `MARK ${size(hr, 'MARK')}`);
check('an EQU is not a routine', !hr.some((r) => r.name === 'NAMED' || r.name === 'ALIAS'), hr.map((r) => r.name).join(' '));
check('every byte is counted once', hr.reduce((s, r) => s + r.size, 0) === 12, String(hr.reduce((s, r) => s + r.size, 0)));

// the two rules each hold on their own: in one module the bare label TABLE still ends LAST; across modules, with no
// label at TABLE, the module's end does (without either, LAST took TABLE's 4, as PLD5 took tokens.inc's 611)
const noModule = hand.map((l) => ({ ...l, file: 'one.inc' }));
const noBare = hand.filter((l) => l.src !== 'TABLE');
check('one module: the bare label ends LAST', size(routines(noModule), 'LAST') === 1, String(size(routines(noModule), 'LAST')));
check('no bare label: the module\'s end ends LAST', size(routines(noBare), 'LAST') === 1, String(size(routines(noBare), 'LAST')));
check('neither: LAST runs on (what the rules prevent)', size(routines(noModule.filter((l) => l.src !== 'TABLE')), 'LAST') === 5);

// the real build
const b = buildBasic();
const rs = routines(b.listing);
const pl = b.listing.filter((l) => l.file === 'play.inc');
const at = pl.findIndex((l) => /^FSQR\b/.test(l.src));
const byHand = pl.slice(at).reduce((s, l) => s + (l.bytes ? l.bytes.length : 0), 0);
check('FSQR, play.inc\'s last routine, holds play.inc\'s last bytes only', at >= 0 && size(rs, 'FSQR') === byHand && byHand < 16, `${size(rs, 'FSQR')} (by the listing ${byHand})`);
check('PLD5 still counts only TFR D,X and RTS', size(rs, 'PLD5') === 3, String(size(rs, 'PLD5')));
for (const [t, file] of [['KWSTMT', 'statement-tokens.inc'], ['KWFUNC', 'kwfunc.inc'], ['STMTDS', 'statement-tokens.inc'], ['FUNCDS', 'funcds.inc']]) {
  check(`${file}'s ${t} is a routine of its own`, rs.some((r) => r.name === t && r.file === file && r.size > 0));
}
// no routine crosses a module: its bytes are its module's lines from its label to the next label
const inRom = b.listing.filter((l) => l.bytes && l.bytes.length && l.addr >= 0x8000 && l.addr < 0xC000);
const romBytes = inRom.reduce((s, l) => s + l.bytes.length, 0);
const counted = rs.reduce((s, r) => s + r.size, 0);
check('the routines count no byte twice and miss none but the vectors\' and unlabelled lines', counted <= romBytes && romBytes - counted <= 14 + 16, `${counted} of ${romBytes}`);

const g = budget(b);
check('the budget: occupied is the bytes the build lays down', g.occupied === b.used && g.occupied === romBytes, `${g.occupied}`);
check('the budget: the published entry points reserved (36 + 14 bytes), never counted free', g.reserved === 50, String(g.reserved));
check('the budget: free is the gap from the code\'s end to the vectors', g.free === 0xBFF0 - b.symbols.get('ROMEND') && g.free >= 0, `${g.free}`);
// ROMEND points one byte past the last instruction or table. The last four tail bytes stay available.
check('four bytes remain free immediately before the reserved vector area',
  b.symbols.get('ROMEND') <= 0xBFEC && b.rom.subarray(0x3FEC, 0x3FF0).every(v => v === 0xFF),
  `ROMEND $${b.symbols.get('ROMEND').toString(16)}`);
const exsn = b.symbols.get('EXSN'), fishRoom = b.symbols.get('FISHROOM');
check('EXSN holds the two-byte JMP through the syntax-error RAM hook',
  b.rom[exsn - 0x8000] === 0x0E &&
  b.rom[exsn - 0x8000 + 1] === b.symbols.get('ZSNERR'));
check('three unoccupied bytes at $83ED are available for the Fishy Business entry',
  fishRoom === 0x83ED && !inRom.some(l => l.addr < fishRoom + 3 && l.addr + l.bytes.length > fishRoom) &&
  b.rom.subarray(fishRoom - 0x8000, fishRoom - 0x8000 + 3).every(v => v === 0xFF));
// nothing of ours but the jumps and the table's words lies in the reserved spans: every line placed there is a JMP,
// an FDB or an RMB (the listing, line by line)
const inReserved = b.listing.filter((l) => l.bytes && l.bytes.length && [[0x8006, 0x802A], [0xA000, 0xA00E]].some(([s, e]) => l.addr < e && l.addr + l.bytes.length > s));
// (10 lines: the 8 jumps of ours, $A000's word and $A002's, the output CMOC programs call through [BB 561])
check('only the published jumps and words are placed in the reserved spans', inReserved.length === 15 && inReserved.every((l) => /^\S*\s+(JMP|FDB)\s/.test(l.src)), inReserved.map((l) => l.src.trim().split(/\s+/).slice(0, 2).join(' ')).join(', '));

// EVFUNC's bound for the functions whose handlers take their bracketed argument from FNARGN (SGN to PEEK) is written
// as 24 (T_PEEKF is defined after expr.inc): it must be twice PEEK's place among the function tokens
{
  const at = b.listing.find((l) => l.file === 'expr.inc' && /^\s+CMPA\s+#24\s/.test(l.src) && l.addr > b.symbols.get('EVFUNC') && l.addr < b.symbols.get('EVF1'));
  check('EVFUNC: CMPA #24 is twice PEEK\'s place (T_PEEKF - $80)', !!at && 2 * (b.symbols.get('T_PEEKF') - 0x80) === 24, String(b.symbols.get('T_PEEKF')));
}

// GET and PUT's rows: the build refuses a mode whose row is over 256 bits (PMODE 1 and 3 without x halved: 512)
for (const [what, from, to] of [['PMODE 1', '$60,12*8+4,$23,$C0', '$60,12*8+4,$22,$C0'], ['PMODE 3', '$70,24*8+6,$21,$C0', '$70,24*8+6,$20,$C0']]) {
  let msg = '';
  try { buildBasic({ edit: (f, t) => (f === 'gfx.inc' ? t.replace(from, to) : t) }); } catch (e) { msg = e.message; }
  check(`the build refuses ${what} with x not halved (a 512-bit row for GET and PUT)`, msg.includes(`${what} exceeds GET and PUT's 256-bit row`), msg);
}

// $BFF0-$BFF1, read at $FFF0, is the HD6309 trap vector's word on the 6309 CPU options: the build refuses a byte of
// ours on either address, and builds one that ends just below them. A NOP is put in after the code's end at each place.
{
  const nopAt = (at) => {
    try {
      const m = buildBasic({ checks: 'production', edit: (f, t) => (f === 'd64basic.asm'
        ? t.replace('ROMEND  RMB     0', `        RMB     ${at - b.symbols.get('ROMEND')}\n        NOP\nROMEND  RMB     0`) : t) });
      return m.rom[at - 0x8000] === 0x12 ? 'built' : 'misplaced';
    } catch (e) { return e.message; }
  };
  check('a NOP at $BFEF, the last free byte, is built', nopAt(0xBFEF) === 'built', nopAt(0xBFEF));
  for (const at of [0xBFF0, 0xBFF1]) {
    const msg = nopAt(at);
    check(`the build refuses a byte at $${at.toString(16).toUpperCase()}`, msg.includes('the HD6309 trap vector\'s word and must stay free'), msg);
  }
  check('the image leaves $BFF0-$BFF1 unwritten', b.rom[0x3FF0] === 0xFF && b.rom[0x3FF1] === 0xFF);
}

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
