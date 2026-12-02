// Run: node tests/setup-detect.test.js
//
// Setup detection (js/media/setup-detect.js; docs/automation.md, "Setup detection"): what a link's header should say
// for a set of files, each answer 'sure', 'likely' or 'ask' with its reasons. The oracle is media whose answer is known
// by construction: built here with the project's own writers (buildCas, the BASIC cruncher per dialect, writeDragonDos,
// writeDecb, dragonDosDisk, rsDosDisk) from values written by hand, and the examples, whose builds are known
// (tools/build-examples.js writes them as DragonDOS binaries). Every expected value below is written by hand; none is
// produced by detectSetup.
const fs = require('fs');
const path = require('path');
const Emu = require('./load')();
const { detectSetup, systemRomCrcs, SETUP_LEVELS } = require('../js/media/setup-detect.js');
const { buildCas } = require('../js/media/cassette.js');
const { parseProgram, buildProgram } = require('../js/media/basic.js');
const { writeDragonDos, writeDecb } = require('../js/media/formats.js');
const { dragonDosDisk, rsDosDisk, toVdk, toJvc, dragonBootable } = require('../js/media/dos.js');
const { checkLinkStep, builtinRunStart } = require('../js/media/link.js');
const { crc32 } = require('../js/util.js');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// field f of r is { value, level } as given (and why non-empty)
const is = (name, r, f, value, level) => {
  const x = r[f];
  check(`${name}: ${f} = ${JSON.stringify(value)} (${level})`, x && same(x.value, value) && x.level === level && Array.isArray(x.why) && x.why.length > 0 && x.why.every((w) => typeof w === 'string' && w.length),
    JSON.stringify(x));
};
const absent = (name, r, f) => check(`${name}: no ${f}`, !(f in r), JSON.stringify(r[f]));
const whyHas = (name, r, f, re) => check(`${name}: ${f}'s reasons say ${re}`, r[f] && r[f].why.some((w) => re.test(w)), JSON.stringify(r[f] && r[f].why));
const enc = (s) => new TextEncoder().encode(s);
const prog = (text, dialect) => buildProgram(parseProgram(text, dialect), 0x1E01);
const basicTape = (text, dialect, name = 'GAME') => buildCas([{ name, type: 'basic', data: prog(text, dialect) }]);
const code = (n, seed = 1) => Uint8Array.from({ length: n }, (_, i) => (i * 37 + seed * 11) & 0xFF);
const casFile = (name, bytes) => ({ name, bytes });

// every result is well formed: each field { value, level in SETUP_LEVELS, why: [strings] }, options only on 'ask',
// and every step one a link can type
function wellFormed(name, r) {
  let ok = true;
  for (const [f, x] of Object.entries(r)) {
    if (!SETUP_LEVELS.includes(x.level) || !Array.isArray(x.why) || !x.why.length) ok = false;
    if (x.options && x.level !== 'ask') ok = false;
    if (f === 'steps') for (const s of x.value) { try { checkLinkStep(s); } catch (e) { ok = false; } }
  }
  check(`${name}: well formed`, ok, JSON.stringify(r));
}
const run = (name, files) => { const r = detectSetup(files); wellFormed(name, r); return r; };

// ---------------- 5.1 tapes ----------------
{
  const r = run('tokenised BASIC tape', [casFile('game.cas', basicTape('10 FOR I=1 TO 10:PRINT I:NEXT', 'coco'))]);
  is('tokenised BASIC tape', r, 'steps', ['CLOAD', 'RUN'], 'sure');
  is('tokenised BASIC tape', r, 'firmware', 'roms', 'sure');
  is('tokenised BASIC tape', r, 'lineage', 'coco', 'likely');
  is('tokenised BASIC tape', r, 'hints.fastLoad', true, 'likely');
  is('tokenised BASIC tape', r, 'files', [{ name: 'game.cas', type: 'cas', put: 'deck' }], 'sure');
  is('tokenised BASIC tape', r, 'dos', null, 'sure');
  is('tokenised BASIC tape', r, 'cart', null, 'sure');
  is('tokenised BASIC tape', r, 'builtinStart', { from: 'deck', name: 'game.cas' }, 'sure');
  absent('tokenised BASIC tape', r, 'ram');
  absent('tokenised BASIC tape', r, 'machine');
}
{
  // the same program crunched as Dragon BASIC: TO is $BB there, which CoCo BASIC reads as LINE inside a FOR
  const r = run('Dragon BASIC tape', [casFile('d.cas', basicTape('10 FOR I=1 TO 10:PRINT I:NEXT', 'dragon'))]);
  is('Dragon BASIC tape', r, 'lineage', 'dragon', 'likely');
  // a program that reads alike in both: the lineage is asked
  const t = run('either BASIC tape', [casFile('e.cas', basicTape('10 PRINT A', 'coco'))]);
  check('either BASIC tape: lineage asked', t.lineage && t.lineage.level === 'ask', JSON.stringify(t.lineage));
  // read alike, what the two readings say differently is dropped: as Dragon BASIC this CLEAR is LIST and CLOAD is NEW
  const l = run('either loader', [casFile('l.cas', basicTape('10 CLEAR 200,&H7FFF\n20 CLOADM:EXEC', 'coco'))]);
  check('either loader: lineage asked', l.lineage && l.lineage.level === 'ask', JSON.stringify(l.lineage));
  absent('either loader', l, 'loader');
  absent('either loader', l, 'ram');
}
{
  const r = run('machine-code tape', [casFile('m.cas', buildCas([{ name: 'MC', type: 'binary', load: 0x3000, exec: 0x3010, data: code(0x100) }]))]);
  is('machine-code tape', r, 'steps', ['CLOADM', 'EXEC'], 'sure');
  is('machine-code tape', r, 'firmware', 'roms', 'ask');
  is('machine-code tape', r, 'ram', 16, 'sure');                         // $3000-$30FF: above 4K, under 16K
  is('machine-code tape', r, 'builtinStart', { from: 'deck', name: 'm.cas' }, 'sure');
  is('machine-code tape', r, 'hints.fastLoad', true, 'likely');
  const hi = run('machine code above $7FFF', [casFile('h.cas', buildCas([{ name: 'HI', type: 'binary', load: 0x8000, exec: 0x8000, data: code(0x10) }]))]);
  is('machine code above $7FFF', hi, 'ram', 64, 'likely');
  const mid = run('machine code to $7FFF', [casFile('h.cas', buildCas([{ name: 'MID', type: 'binary', load: 0x7F00, exec: 0x7F00, data: code(0x100) }]))]);
  is('machine code to $7FFF', mid, 'ram', 32, 'sure');
  const low = run('machine code under 4K', [casFile('l.cas', buildCas([{ name: 'LO', type: 'binary', load: 0x0E00, exec: 0x0E00, data: code(0x100) }]))]);
  absent('machine code under 4K', low, 'ram');
  // the exec address counts too: loaded low, started high
  const ex = run('exec above the load', [casFile('x.cas', buildCas([{ name: 'X', type: 'binary', load: 0x0E00, exec: 0x5000, data: code(0x10) }]))]);
  is('exec above the load', ex, 'ram', 32, 'sure');
  // a file that runs past $FFFF needs all 64K: its end doesn't wrap to the bottom of memory
  const wrap = run('machine code past $FFFF', [casFile('w.cas', buildCas([{ name: 'W', type: 'binary', load: 0xFFF0, exec: 0x0E00, data: code(0x40) }]))]);
  is('machine code past $FFFF', wrap, 'ram', 64, 'likely');
}
{
  const r = run('data tape', [casFile('d.cas', buildCas([{ name: 'SCORES', type: 'data', data: enc('1,2,3\r') }]))]);
  is('data tape', r, 'steps', [], 'sure');
  whyHas('data tape', r, 'steps', /a program reads it/);
  is('data tape', r, 'firmware', 'roms', 'ask');
}
{
  const r = run('ASCII BASIC tape', [casFile('a.cas', buildCas([{ name: 'LIST', type: 'basic', ascii: true, data: enc('10 PRINT "HI"\r20 GOTO 10\r') }]))]);
  is('ASCII BASIC tape', r, 'firmware', 'roms', 'sure');
  is('ASCII BASIC tape', r, 'steps', ['CLOAD', 'RUN'], 'sure');
  is('ASCII BASIC tape', r, 'hints.fastLoad', false, 'sure');
  whyHas('ASCII BASIC tape', r, 'hints.fastLoad', /ASCII/);
}
{
  // a BASIC loader followed by machine code: CLOAD, RUN; the program's CLOADM marks it a loader, and the code's addresses
  // give the RAM
  const tape = buildCas([{ name: 'LOADER', type: 'basic', data: prog('10 CLEAR 200,&H2FFF\n20 FOR I=1 TO 2:NEXT:CLOADM:EXEC', 'coco') },
    { name: 'CODE', type: 'binary', load: 0x6000, exec: 0x6000, data: code(0x200) }]);
  const r = run('BASIC loader', [casFile('l.cas', tape)]);
  is('BASIC loader', r, 'steps', ['CLOAD', 'RUN'], 'sure');
  is('BASIC loader', r, 'loader', true, 'likely');
  is('BASIC loader', r, 'ram', 32, 'sure');                               // $6000-$61FF; the CLEAR's $2FFF gives only 16K
  check('BASIC loader: both RAM reasons kept', r.ram.why.length === 2, JSON.stringify(r.ram.why));
  is('BASIC loader', r, 'builtinStart', { from: 'deck', name: 'l.cas' }, 'sure');
  is('BASIC loader', r, 'hints.fastLoad', true, 'likely');
}
{
  // custom loaders: bytes outside the standard blocks, a bad checksum, a block of an unknown type
  const good = buildCas([{ name: 'A', type: 'binary', load: 0x3000, exec: 0x3000, data: code(64) }]);
  const junk = Uint8Array.from([...good, 0x12, 0x34, 0x56, 0x78]);
  is('custom loader (extra bytes)', run('extra bytes', [casFile('j.cas', junk)]), 'hints.fastLoad', false, 'sure');
  const bad = good.slice();
  bad[good.length - 30] ^= 0xFF;   // a byte inside the data block: its checksum no longer holds
  is('custom loader (bad checksum)', run('bad checksum', [casFile('b.cas', bad)]), 'hints.fastLoad', false, 'sure');
  const odd = Uint8Array.from([...good, 0x55, 0x55, 0x3C, 0x07, 0x01, 0x00, 0x08, 0x55]);   // a block of type $07, checksum right
  const r = run('unknown block type', [casFile('o.cas', odd)]);
  is('custom loader (block type)', r, 'hints.fastLoad', false, 'sure');
  whyHas('custom loader (block type)', r, 'hints.fastLoad', /type \$07/);
}
{
  // an MC-10 tape: the extension names the lineage; its RAM is from $4000
  const r = run('MC-10 tape', [casFile('p.c10', buildCas([{ name: 'P', type: 'binary', load: 0x5000, exec: 0x5000, data: code(0x20) }], { family: 'mc10' }))]);
  is('MC-10 tape', r, 'lineage', 'mc10', 'sure');
  is('MC-10 tape', r, 'ram', 20, 'sure');
  is('MC-10 tape', r, 'steps', ['CLOADM', 'EXEC'], 'sure');
  const s = run('MC-10 4K tape', [casFile('q.c10', buildCas([{ name: 'Q', type: 'binary', load: 0x4100, exec: 0x4100, data: code(0x20) }], { family: 'mc10' }))]);
  absent('MC-10 4K tape', s, 'ram');
}

// ---------------- 5.5 BASIC ----------------
{
  const r = run('Super Extended BASIC', [casFile('s.cas', basicTape('10 HSCREEN 2:PALETTE RGB\n20 HCLS 3', 'coco'))]);
  is('Super Extended BASIC', r, 'machine', 'coco3', 'likely');
  is('Super Extended BASIC', r, 'monitor', 'rgb', 'likely');
  is('Super Extended BASIC', r, 'lineage', 'coco', 'likely');
  const c = run('CMP', [casFile('c.cas', basicTape('10 PALETTE CMP:WIDTH 40', 'coco'))]);
  is('CMP', c, 'monitor', 'cmp', 'likely');
  const both = run('CMP and RGB', [casFile('c.cas', basicTape('10 INPUT A:IF A=1 THEN PALETTE CMP ELSE PALETTE RGB', 'coco'))]);
  check('CMP and RGB: monitor asked', both.monitor && both.monitor.level === 'ask', JSON.stringify(both.monitor));
  // keywords inside strings and REM are not used
  const quiet = run('keywords in a string', [casFile('q.cas', basicTape('10 PRINT "HSCREEN JOYSTK":REM DIR PCLEAR 8\n20 FOR I=1 TO 2:NEXT', 'coco'))]);
  absent('keywords in a string', quiet, 'machine');
  absent('keywords in a string', quiet, 'controls');
  check('keywords in a string: no DOS', quiet.dos && quiet.dos.value === null, JSON.stringify(quiet.dos));
  // a token's byte inside a string (a graphics character a program can hold) is a character, not WIDTH ($E2)
  const inString = buildProgram([{ number: 10, bytes: [0x87, 0x20, 0x22, 0xE2, 0x22] }, ...parseProgram('20 FOR I=1 TO 2:NEXT', 'coco')], 0x1E01);
  const s2 = run('a token byte in a string', [casFile('s.cas', buildCas([{ name: 'S', type: 'basic', data: inString }]))]);
  is('a token byte in a string', s2, 'lineage', 'coco', 'likely');
  absent('a token byte in a string', s2, 'machine');
}
{
  const r = run('controls', [casFile('j.cas', basicTape('10 X=JOYSTK(0):K=PEEK(65280)\n20 FOR I=1 TO 2:NEXT', 'coco'))]);
  is('controls', r, 'controls', { joystick: true }, 'likely');
  is('controls', r, 'hints.input.keys', 'positional', 'likely');
  const h = run('PEEK(&HFF00)', [casFile('k.cas', basicTape('10 K=PEEK(&HFF00):FOR I=1 TO 2:NEXT', 'coco'))]);
  is('PEEK(&HFF00)', h, 'hints.input.keys', 'positional', 'likely');
  const o = run('another PEEK', [casFile('k.cas', basicTape('10 K=PEEK(65281):FOR I=1 TO 2:NEXT', 'coco'))]);
  absent('another PEEK', o, 'hints.input.keys');
}
{
  // disk keywords in a tape's program: it needs a DOS, and the dialect's DOS
  const r = run('disk keywords', [casFile('k.cas', basicTape('10 FOR I=1 TO 2:NEXT:DIR:KILL "X"', 'coco'))]);
  is('disk keywords', r, 'dos', 'rsdos', 'likely');
  const d = run('DragonDOS keywords', [casFile('k.cas', basicTape('10 FOR I=1 TO 2:NEXT:BEEP 3:DIR', 'dragon'))]);
  is('DragonDOS keywords', d, 'dos', 'dragondos', 'likely');
}
{
  const r = run('CLEAR high', [casFile('c.cas', basicTape('10 CLEAR 200,&H7FFF:FOR I=1 TO 2:NEXT', 'coco'))]);
  is('CLEAR high', r, 'ram', 32, 'likely');
  const t = run('CLEAR above $7FFF', [casFile('c.cas', basicTape('10 CLEAR 200,40000:FOR I=1 TO 2:NEXT', 'coco'))]);
  is('CLEAR above $7FFF', t, 'ram', 64, 'likely');
  const p = run('PCLEAR 8', [casFile('p.cas', basicTape('10 PCLEAR 8:FOR I=1 TO 2:NEXT', 'coco'))]);
  is('PCLEAR 8', p, 'ram', 16, 'likely');
  const q = run('PCLEAR 2', [casFile('p.cas', basicTape('10 PCLEAR 2:FOR I=1 TO 2:NEXT', 'coco'))]);
  absent('PCLEAR 2', q, 'ram');
}
{
  // a listing file: crunched in both dialects; a keyword only one has names the lineage
  const r = run('.bas listing', [casFile('hello.bas', enc('10 HSCREEN 1\n20 GOTO 20\n'))]);
  is('.bas listing', r, 'files', [{ name: 'hello.bas', type: 'bas', put: 'program' }], 'sure');
  is('.bas listing', r, 'firmware', 'roms', 'sure');
  is('.bas listing', r, 'steps', ['RUN'], 'likely');
  is('.bas listing', r, 'lineage', 'coco', 'likely');
  is('.bas listing', r, 'machine', 'coco3', 'likely');
  const d = run('Dragon listing', [casFile('d.bas', enc('10 BEEP 2\n20 GOTO 20\n'))]);
  is('Dragon listing', d, 'lineage', 'dragon', 'likely');
  is('Dragon listing', d, 'dos', 'dragondos', 'likely');
  const n = run('not a listing', [casFile('n.bas', enc('HELLO THERE\n'))]);
  is('not a listing', n, 'skipped', ['n.bas'], 'sure');
  absent('not a listing', n, 'files');
}

// ---------------- 5.2 binaries ----------------
{
  const dd = writeDragonDos([{ addr: 0x3000, data: code(0x80) }], 0x3000);
  const r = run('DragonDOS binary', [casFile('g.bin', dd)]);
  is('DragonDOS binary', r, 'lineage', 'dragon', 'sure');
  is('DragonDOS binary', r, 'files', [{ name: 'g.bin', type: 'bin', put: 'memory' }], 'sure');
  is('DragonDOS binary', r, 'steps', ['EXEC'], 'sure');
  is('DragonDOS binary', r, 'builtinStart', { from: 'memory', name: 'g.bin' }, 'sure');
  is('DragonDOS binary', r, 'ram', 16, 'sure');
  const decb = writeDecb([{ addr: 0x0E00, data: code(0x10) }, { addr: 0x9000, data: code(0x10, 2) }], 0x0E00);
  const c = run('DECB binary', [casFile('c.bin', decb)]);
  is('DECB binary', c, 'lineage', 'coco', 'sure');
  is('DECB binary', c, 'ram', 64, 'likely');
  // by hand, as the writer refuses it: $00, length $0040, address $FFF0, the bytes; then $FF $0000 and the start $0E00
  const wrapBin = run('DECB segment past $FFFF', [casFile('w.bin', Uint8Array.from([0x00, 0x00, 0x40, 0xFF, 0xF0, ...code(0x40), 0xFF, 0x00, 0x00, 0x0E, 0x00]))]);
  is('DECB segment past $FFFF', wrapBin, 'ram', 64, 'likely');
  // both at once: the two sure answers disagree, so the lineage is asked, with both reasons
  const both = run('Dragon and CoCo binaries', [casFile('g.bin', dd), casFile('c.bin', decb)]);
  is('Dragon and CoCo binaries', both, 'lineage', 'dragon', 'ask');
  check('Dragon and CoCo binaries: both reasons', both.lineage.why.length === 2 && /DragonDOS header/.test(both.lineage.why[0]) && /DECB/.test(both.lineage.why[1]), JSON.stringify(both.lineage));
  check('Dragon and CoCo binaries: both options', same(both.lineage.options, ['dragon', 'coco']), JSON.stringify(both.lineage.options));
}
{
  // the examples: tools/build-examples.js writes each as a DragonDOS binary for the 6809 at $3000
  for (const [file, end, ram] of [['2048.bin', 0x3000 + 0x11D5 - 1, 32], ['minesweeper.bin', 0x3000 + 0x0FE7 - 1, 16]]) {
    const bytes = new Uint8Array(fs.readFileSync(path.join(__dirname, '..', 'examples', file)));
    check(`${file}: built at $3000 to ${end.toString(16)}`, bytes[0] === 0x55 && ((bytes[2] << 8) | bytes[3]) === 0x3000 && 0x3000 + ((bytes[4] << 8) | bytes[5]) - 1 === end);
    const r = run(file, [casFile(file, bytes)]);
    is(file, r, 'lineage', 'dragon', 'sure');
    is(file, r, 'steps', ['EXEC'], 'sure');
    is(file, r, 'builtinStart', { from: 'memory', name: file }, 'sure');
    is(file, r, 'ram', ram, 'sure');   // 2048 ends at $41D4, past 16K; minesweeper at $3FE6
  }
}

// ---------------- 5.3 disks ----------------
const rsDisk = (files) => toJvc(rsDosDisk(files), 35, 1);
const ddDisk = (files) => toVdk(dragonDosDisk(files), 40, 1);
const decbFile = (name, addr = 0x3000) => ({ name, ext: 'BIN', type: 'binary', ascii: false, data: writeDecb([{ addr, data: code(0x40) }], addr) });
const rsBasic = (name) => ({ name, ext: 'BAS', type: 'basic', ascii: false, data: Uint8Array.from([0xFF, 0x00, 0x10, ...prog('10 PRINT 1', 'coco')]) });
{
  const r = run('RS-DOS, one BASIC program', [casFile('one.dsk', rsDisk([rsBasic('HELLO')]))]);
  is('RS-DOS, one BASIC program', r, 'lineage', 'coco', 'sure');
  is('RS-DOS, one BASIC program', r, 'dos', 'rsdos', 'sure');
  is('RS-DOS, one BASIC program', r, 'files', [{ name: 'one.dsk', type: 'dsk', put: 'drive', drive: 0 }], 'sure');
  is('RS-DOS, one BASIC program', r, 'steps', ['RUN"HELLO"'], 'sure');
  whyHas('RS-DOS, one BASIC program', r, 'steps', /Disk System.*p\.89/);
  is('RS-DOS, one BASIC program', r, 'firmware', 'roms', 'likely');
  is('RS-DOS, one BASIC program', r, 'builtinStart', { from: 'drive', name: 'one.dsk', drive: 0, exec: null }, 'sure');
  const b = run('RS-DOS, one binary', [casFile('bin.dsk', rsDisk([decbFile('GAME')]))]);
  is('RS-DOS, one binary', b, 'steps', ['LOADM"GAME":EXEC'], 'sure');
  whyHas('RS-DOS, one binary', b, 'steps', /Disk System.*p\.87.*Extended Color BASIC.*p\.261/);
  is('RS-DOS, one binary', b, 'builtinStart', { from: 'drive', name: 'bin.dsk', drive: 0, exec: 0x3000 }, 'sure');
  // AUTOEXEC, BOOT or MENU ranks first, whatever the directory order
  const m = run('RS-DOS, a MENU', [casFile('menu.dsk', rsDisk([decbFile('ALPHA'), rsBasic('MENU'), decbFile('BETA')]))]);
  // a ranked pick among several programs is this project's heuristic: likely
  is('RS-DOS, a MENU', m, 'steps', ['RUN"MENU"'], 'likely');
  whyHas('RS-DOS, a MENU', m, 'steps', /ranks first/);
  const a = run('RS-DOS, AUTOEXEC before MENU', [casFile('a.dsk', rsDisk([rsBasic('MENU'), decbFile('AUTOEXEC')]))]);
  is('RS-DOS, AUTOEXEC before MENU', a, 'steps', ['LOADM"AUTOEXEC":EXEC'], 'likely');
  // the ranked order is AUTOEXEC, BOOT, MENU, whatever order the directory holds them in
  const all3 = run('RS-DOS, MENU BOOT AUTOEXEC', [casFile('r.dsk', rsDisk([rsBasic('MENU'), rsBasic('BOOT'), rsBasic('AUTOEXEC')]))]);
  is('RS-DOS, MENU BOOT AUTOEXEC', all3, 'steps', ['RUN"AUTOEXEC"'], 'likely');
  const bm = run('RS-DOS, MENU then BOOT', [casFile('r.dsk', rsDisk([rsBasic('MENU'), rsBasic('BOOT')]))]);
  is('RS-DOS, MENU then BOOT', bm, 'steps', ['RUN"BOOT"'], 'likely');
  // RUN and LOADM add .BAS and .BIN to a bare name (Disk System manual, p.87): any other extension is typed in full
  const exe = run('RS-DOS, GAME.EXE', [casFile('e.dsk', rsDisk([{ name: 'GAME', ext: 'EXE', type: 'binary', ascii: false, data: writeDecb([{ addr: 0x3000, data: code(0x40) }], 0x3000) }]))]);
  is('RS-DOS, GAME.EXE', exe, 'steps', ['LOADM"GAME.EXE":EXEC'], 'sure');
  const bas = run('RS-DOS, HELLO.PRG', [casFile('p.dsk', rsDisk([Object.assign(rsBasic('HELLO'), { ext: 'PRG' })]))]);
  is('RS-DOS, HELLO.PRG', bas, 'steps', ['RUN"HELLO.PRG"'], 'sure');
  // a binary with no extension: RUN and LOADM would add .BIN to the name (p.87), so no step can name it, and the link
  // falls back to DIR, asked
  const bare = run('RS-DOS, GAME with no extension', [casFile('x.dsk', rsDisk([{ name: 'GAME', ext: '', type: 'binary', ascii: false, data: writeDecb([{ addr: 0x3000, data: code(0x40) }], 0x3000) }]))]);
  is('RS-DOS, GAME with no extension', bare, 'steps', ['DIR'], 'ask');
  // one program named MENU: the rule's own level
  is('RS-DOS, only a MENU', run('RS-DOS, only a MENU', [casFile('m1.dsk', rsDisk([rsBasic('MENU')]))]), 'steps', ['RUN"MENU"'], 'sure');
  // two programs, none ranked: asked, the first the default
  const two = run('RS-DOS, two programs', [casFile('two.dsk', rsDisk([decbFile('ALPHA'), decbFile('BETA')]))]);
  is('RS-DOS, two programs', two, 'steps', ['LOADM"ALPHA":EXEC'], 'ask');
  // nothing to start
  const none = run('RS-DOS, no program', [casFile('none.dsk', rsDisk([{ name: 'NOTES', ext: 'DAT', type: 'data', ascii: true, data: enc('X') }]))]);
  is('RS-DOS, no program', none, 'steps', ['DIR'], 'ask');
  // a boot track: track 34 starting "OS"
  const raw = rsDosDisk([decbFile('GAME')]);
  raw.set([0x4F, 0x53], 34 * 18 * 256);
  const boot = run('RS-DOS boot track', [casFile('boot.dsk', toJvc(raw, 35, 1))]);
  is('RS-DOS boot track', boot, 'steps', ['DOS'], 'likely');
}
{
  const ddBin = (name) => ({ name, ext: 'BIN', data: writeDragonDos([{ addr: 0x3000, data: code(0x40) }], 0x3000) });
  const ddBas = (name) => ({ name, ext: 'BAS', data: writeDragonDos([{ addr: 0x2401, data: prog('10 PRINT 1', 'dragon') }], 0, { type: 1 }) });
  const r = run('DragonDOS, one binary', [casFile('g.vdk', ddDisk([ddBin('GAME')]))]);
  is('DragonDOS, one binary', r, 'lineage', 'dragon', 'sure');
  is('DragonDOS, one binary', r, 'dos', 'dragondos', 'sure');
  is('DragonDOS, one binary', r, 'files', [{ name: 'g.vdk', type: 'vdk', put: 'drive', drive: 0 }], 'sure');
  // LOAD sets the default EXEC address and does not run it (An Introduction to DragonDOS, p.46): LOAD, then EXEC
  is('DragonDOS, one binary', r, 'steps', ['LOAD"GAME.BIN"', 'EXEC'], 'sure');
  whyHas('DragonDOS, one binary', r, 'steps', /Introduction to DragonDOS, p\.46/);
  is('DragonDOS, one binary', r, 'builtinStart', { from: 'drive', name: 'g.vdk', drive: 0, exec: 0x3000 }, 'sure');
  const b = run('DragonDOS, one BASIC program', [casFile('b.vdk', ddDisk([ddBas('HELLO')]))]);
  is('DragonDOS, one BASIC program', b, 'steps', ['RUN"HELLO.BAS"'], 'sure');
  const auto = run('DragonDOS, AUTOEXEC', [casFile('a.vdk', ddDisk([ddBin('GAME'), ddBas('AUTOEXEC')]))]);
  // ranked first among two (likely); DragonDOS runs nothing at power-up (p.4), so the link types the RUN
  is('DragonDOS, AUTOEXEC', auto, 'steps', ['RUN"AUTOEXEC.BAS"'], 'likely');
  whyHas('DragonDOS, AUTOEXEC', auto, 'steps', /runs nothing by itself at power-up.*p\.4/);
  // a binary cut short (its header gives 64 bytes, the file holds 63) ahead of a whole one: nothing is picked in its place,
  // and on the built-in firmware Run starts nothing, saying why (as dos.js diskProgram stops at it)
  const cutBin = (name) => ({ name, ext: 'BIN', data: writeDragonDos([{ addr: 0x3000, data: code(0x40) }], 0x3000).subarray(0, 9 + 63) });
  const cutDisk = run('DragonDOS, a binary cut short first', [casFile('c.vdk', ddDisk([cutBin('CUT'), ddBin('GOOD')]))]);
  is('DragonDOS, a binary cut short first', cutDisk, 'steps', ['DIR'], 'ask');
  whyHas('DragonDOS, a binary cut short first', cutDisk, 'steps', /^c\.vdk's CUT\.BIN is a DragonDOS binary 1 byte shorter than its header says \(the header gives 64 bytes of data, the file holds 63\), so no program is picked$/);
  is('DragonDOS, a binary cut short first', cutDisk, 'builtinStart', { from: 'drive', name: 'c.vdk', drive: 0, exec: null,
    why: 'CUT.BIN is a DragonDOS binary 1 byte shorter than its header says (the header gives 64 bytes of data, the file holds 63)' }, 'sure');
  whyHas('DragonDOS, a binary cut short first', cutDisk, 'builtinStart', /Run starts c\.vdk, which starts nothing: CUT\.BIN is a DragonDOS binary 1 byte shorter/);
  const cutAfter = run('DragonDOS, a whole binary first', [casFile('w.vdk', ddDisk([ddBin('GOOD'), cutBin('CUT')]))]);
  is('DragonDOS, a whole binary first', cutAfter, 'builtinStart', { from: 'drive', name: 'w.vdk', drive: 0, exec: 0x3000 }, 'sure');
  // a boot disk: track 0 sector 3 starting exactly "OS" (measured on DragonDOS 1.0): BOOT, which jumps to $2602 by
  // itself, so no EXEC follows
  const bootDisk = (sig, files = [ddBin('GAME')]) => { const raw = dragonDosDisk(files); raw.set(sig, 2 * 256); return toVdk(raw, 40, 1); };
  const boot = run('DragonDOS boot track', [casFile('boot.vdk', bootDisk([0x4F, 0x53], []))]);
  is('DragonDOS boot track', boot, 'steps', ['BOOT'], 'sure');
  whyHas('DragonDOS boot track', boot, 'steps', /measured on DragonDOS 1\.0/);
  // a boot sector on a disk that lists programs too: which to start is asked, BOOT the default, the program the other
  const both = run('DragonDOS boot track and a program', [casFile('boot.vdk', bootDisk([0x4F, 0x53]))]);
  is('DragonDOS boot track and a program', both, 'steps', ['BOOT'], 'ask');
  check('DragonDOS boot track and a program: options', same(both.steps.options, [['BOOT'], ['LOAD"GAME.BIN"', 'EXEC']]), JSON.stringify(both.steps));
  whyHas('DragonDOS boot track and a program', both, 'steps', /lists programs too/);
  // track 0 sector 3 is a data file's, and that file starts "OS": not a boot sector for sure
  {
    const raw = dragonDosDisk([{ name: 'NOTES', ext: 'DAT', data: enc('OS is the start of this note') }]);
    const e = 20 * 18 * 256 + 2 * 256, from = ((raw[e + 12] << 8) | raw[e + 13]) * 256;
    raw.set(raw.subarray(from, from + 256), 2 * 256);
    raw.set([0, 2, 1], e + 12);   // its one block: LSN 2, one sector
    const r = run('DragonDOS "OS" in a file', [casFile('d.vdk', toVdk(raw, 40, 1))]);
    is('DragonDOS "OS" in a file', r, 'steps', ['BOOT'], 'ask');
    check('DragonDOS "OS" in a file: options', same(r.steps.options, [['BOOT'], ['DIR']]), JSON.stringify(r.steps));
    whyHas('DragonDOS "OS" in a file', r, 'steps', /NOTES\.DAT's data/);
  }
  // the ranked order on DragonDOS too
  const all3 = run('DragonDOS, MENU BOOT AUTOEXEC', [casFile('r.vdk', ddDisk([ddBas('MENU'), ddBin('BOOT'), ddBas('AUTOEXEC')]))]);
  is('DragonDOS, MENU BOOT AUTOEXEC', all3, 'steps', ['RUN"AUTOEXEC.BAS"'], 'likely');
  const bm = run('DragonDOS, MENU then BOOT', [casFile('r.vdk', ddDisk([ddBas('MENU'), ddBin('BOOT')]))]);
  is('DragonDOS, MENU then BOOT', bm, 'steps', ['LOAD"BOOT.BIN"', 'EXEC'], 'likely');
  // the near misses BOOT refuses with ?BT ERROR are not boot disks: the disk's program is started instead
  for (const [what, sig] of [['os', [0x6F, 0x73]], ['SO', [0x53, 0x4F]], ['Os', [0x4F, 0x73]], ['XOS', [0x58, 0x4F, 0x53]], ['OX', [0x4F, 0x58]], ['XY', [0x58, 0x59]]]) {
    const r = run(`DragonDOS "${what}" at track 0 sector 3`, [casFile('nb.vdk', bootDisk(sig))]);
    is(`DragonDOS "${what}" at track 0 sector 3`, r, 'steps', ['LOAD"GAME.BIN"', 'EXEC'], 'sure');
    check(`DragonDOS "${what}": dragonBootable agrees`, dragonBootable(bootDisk(sig), 'nb.vdk') === false);
  }
  // the boot rule is dos.js dragonBootable's, the one home of it: detection says BOOT exactly when it does
  check('DragonDOS "OS": dragonBootable agrees', dragonBootable(bootDisk([0x4F, 0x53], []), 'boot.vdk') === true);
}
{
  // names a link can't type (a space, lower case, * or "): never thrown; the next program that can be typed, else DIR
  const rsNamed = (bytes8, more = []) => {
    const raw = rsDosDisk([decbFile('XXXXXXXX'), ...more]);
    raw.set(bytes8, (17 * 18 + 2) * 256);   // the first entry's name, 8 bytes padded with spaces
    return casFile('n.dsk', toJvc(raw, 35, 1));
  };
  const ddNamed = (bytes8, more = []) => {
    const raw = dragonDosDisk([{ name: 'XXXXXXXX', ext: 'BIN', data: writeDragonDos([{ addr: 0x3000, data: code(0x40) }], 0x3000) }, ...more]);
    raw.set(bytes8, 20 * 18 * 256 + 2 * 256 + 1);   // the first entry's name, 8 bytes padded with zeros
    return casFile('n.vdk', toVdk(raw, 40, 1));
  };
  const pad = (t, n, c) => [...enc(t), ...Array(n - t.length).fill(c)];
  for (const name of ['MY GAME', 'game', 'G*ME', 'G"ME']) {
    let r;
    try { r = run(`RS-DOS name ${JSON.stringify(name)}`, [rsNamed(pad(name, 8, 0x20))]); } catch (e) { check(`RS-DOS name ${JSON.stringify(name)}: no throw`, false, e.message); continue; }
    is(`RS-DOS name ${JSON.stringify(name)}`, r, 'steps', ['DIR'], 'ask');
    whyHas(`RS-DOS name ${JSON.stringify(name)}`, r, 'steps', /can't be typed by a link/);
  }
  for (const name of ['G ME', 'game', 'G*ME', 'G"ME']) {
    let r;
    try { r = run(`DragonDOS name ${JSON.stringify(name)}`, [ddNamed(pad(name, 8, 0))]); } catch (e) { check(`DragonDOS name ${JSON.stringify(name)}: no throw`, false, e.message); continue; }
    is(`DragonDOS name ${JSON.stringify(name)}`, r, 'steps', ['DIR'], 'ask');
    whyHas(`DragonDOS name ${JSON.stringify(name)}`, r, 'steps', /can't be typed by a link/);
  }
  // one a link can't type and one it can: the second is started, and the first is named in the reason
  const rs2 = run('RS-DOS, an untypeable name and GAME', [rsNamed(pad('MY GAME', 8, 0x20), [decbFile('GAME')])]);
  is('RS-DOS, an untypeable name and GAME', rs2, 'steps', ['LOADM"GAME":EXEC'], 'ask');
  whyHas('RS-DOS, an untypeable name and GAME', rs2, 'steps', /"MY GAME\.BIN" can't be typed by a link/);
  const dd2 = run('DragonDOS, an untypeable name and GAME', [ddNamed(pad('G ME', 8, 0), [{ name: 'GAME', ext: 'BIN', data: writeDragonDos([{ addr: 0x3000, data: code(0x40) }], 0x3000) }])]);
  is('DragonDOS, an untypeable name and GAME', dd2, 'steps', ['LOAD"GAME.BIN"', 'EXEC'], 'ask');
  whyHas('DragonDOS, an untypeable name and GAME', dd2, 'steps', /"G ME\.BIN" can't be typed by a link/);
}
{
  // more than one disk: which drive is asked, the first in drive 0 by default; the steps are the first disk's
  const r = run('two disks', [casFile('a.dsk', rsDisk([decbFile('GAME')])), casFile('b.dsk', rsDisk([decbFile('DATA')]))]);
  is('two disks', r, 'files', [{ name: 'a.dsk', type: 'dsk', put: 'drive', drive: 0 }, { name: 'b.dsk', type: 'dsk', put: 'drive', drive: 1 }], 'ask');
  is('two disks', r, 'steps', ['LOADM"GAME":EXEC'], 'sure');
  // a Dragon disk and a CoCo disk: the lineage and the DOS are asked
  const mix = run('Dragon and CoCo disks', [casFile('a.dsk', rsDisk([decbFile('GAME')])), casFile('b.vdk', ddDisk([{ name: 'X', ext: 'BIN', data: writeDragonDos([{ addr: 0x3000, data: code(4) }], 0x3000) }]))]);
  is('Dragon and CoCo disks', mix, 'lineage', 'coco', 'ask');
  is('Dragon and CoCo disks', mix, 'dos', 'rsdos', 'ask');
  check('Dragon and CoCo disks: DOS options', same(mix.dos.options, ['rsdos', 'dragondos']), JSON.stringify(mix.dos));
}
{
  // an OS-9 disk: LSN 0 with OS-9's volume information (a size, an allocation map, a cluster size of 1, 18 sectors a
  // track, a root directory at LSN 3 whose descriptor says "directory"): refused in 0.4.3
  const img = new Uint8Array(35 * 18 * 256);
  img.set([0x00, 0x02, 0x76, 0x00, 0x00, 0x4F, 0x00, 0x01, 0x00, 0x00, 0x03], 0);   // DD.TOT 630, DD.MAP 79, DD.BIT 1, DD.DIR 3
  img[0x11] = 0x00; img[0x12] = 18;                                         // DD.SPT
  img.set(enc('GAMES'), 0x1F); img[0x1F + 4] |= 0x80;                       // the label, its last character's top bit set
  img[3 * 256] = 0xBF;                                                      // the root's descriptor: a directory
  const r = run('OS-9 disk', [casFile('os9.dsk', img)]);
  is('OS-9 disk', r, 'refused', 'os9.dsk is an OS-9 disk ("GAMES"): 0.4.3\'s links don\'t carry OS-9 disks yet', 'sure');
  absent('OS-9 disk', r, 'files');
  absent('OS-9 disk', r, 'steps');
}
{
  // a disk with no directory either DOS writes: the DOS is asked
  const r = run('blank disk', [casFile('blank.dsk', new Uint8Array(35 * 18 * 256).fill(0xE5))]);
  is('blank disk', r, 'dos', null, 'ask');
  is('blank disk', r, 'files', [{ name: 'blank.dsk', type: 'dsk', put: 'drive', drive: 0 }], 'sure');
}

// ---------------- 5.4 cartridges ----------------
// bytes with a chosen CRC-32: data, then 4 bytes that bring the CRC to target (the CRC run backwards from it)
const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function withCrc(data, target) {
  let reg = (parseInt(target, 16) ^ 0xFFFFFFFF) >>> 0;
  for (let k = 0; k < 4; k++) {
    const j = TABLE.findIndex((t) => t >>> 24 === reg >>> 24);
    reg = (((reg ^ TABLE[j]) << 8) | j) >>> 0;
  }
  let c = 0xFFFFFFFF;
  for (const b of data) c = (TABLE[(c ^ b) & 0xFF] ^ (c >>> 8)) >>> 0;
  const x = (reg ^ c) >>> 0;
  return Uint8Array.from([...data, x & 0xFF, (x >>> 8) & 0xFF, (x >>> 16) & 0xFF, x >>> 24]);
}
{
  check('withCrc makes the CRC it is asked for', crc32(withCrc(code(100), 'DEADBEEF')) === 'DEADBEEF');
  const r = run('8K .ccc', [casFile('game.ccc', code(0x2000))]);
  is('8K .ccc', r, 'cart', { board: 'pak' }, 'likely');
  is('8K .ccc', r, 'lineage', 'coco', 'likely');
  is('8K .ccc', r, 'files', [{ name: 'game.ccc', type: 'ccc', put: 'cart' }], 'sure');
  is('8K .ccc', r, 'steps', [], 'sure');
  is('8K .ccc', r, 'dos', null, 'sure');
  is('8K .ccc', r, 'builtinStart', { from: 'cart', name: 'game.ccc' }, 'sure');
  const d = run('.dgn', [casFile('game.dgn', code(0x2000))]);
  is('.dgn', d, 'lineage', 'dragon', 'likely');
  is('.dgn', d, 'files', [{ name: 'game.dgn', type: 'rom', put: 'cart' }], 'sure');
  const big = run('32K .rom', [casFile('big.rom', code(0x8000))]);
  is('32K .rom', big, 'cart', { board: 'banked' }, 'likely');
  is('32K .rom', big, 'lineage', 'dragon', 'ask');
  const o = run('Orchestra-90', [casFile('orch.rom', withCrc(code(0x2000 - 4), '15FB39AF'))]);
  is('Orchestra-90', o, 'cart', { board: 'orch90' }, 'sure');
  // a system ROM by its CRC: refused, whatever the extension
  const crcs = systemRomCrcs();
  check('system ROM CRCs: every model\'s listed CRC', crcs.has('D8F4D15E') && crcs.has('54368805') && crcs.has('F876ABE9'), [...crcs.keys()].join(' '));
  const rom = run('a system ROM', [casFile('bas13.rom', withCrc(code(0x2000 - 4), 'D8F4D15E'))]);
  check('a system ROM: refused, naming it', rom.refused && rom.refused.level === 'sure' && /Color BASIC/.test(rom.refused.value), JSON.stringify(rom.refused));
  absent('a system ROM', rom, 'files');
  // a cartridge beside a disk: the cartridge needs the port, the disk a DOS: the DOS is asked, with both reasons
  const both = run('cartridge and disk', [casFile('game.ccc', code(0x2000)), casFile('one.dsk', rsDisk([rsBasic('HELLO')]))]);
  is('cartridge and disk', both, 'dos', null, 'ask');
  check('cartridge and disk: both reasons', both.dos.why.some((w) => /cartridge port/.test(w)) && both.dos.why.some((w) => /RS-DOS directory/.test(w)), JSON.stringify(both.dos));
}

// ---------------- builtinStart is link.js builtinRunStart, the one rule ----------------
{
  // each set of media through both: detectSetup's builtinStart must be what builtinRunStart says of a link holding the
  // same files (written here by hand: where each goes, which drive), and is asked exactly when more than one could start
  const tape = buildCas([{ name: 'T', type: 'binary', load: 0x3000, exec: 0x3000, data: code(8) }]);
  const bin = writeDragonDos([{ addr: 0x3000, data: code(8) }], 0x3000);
  const cart = code(0x2000);
  const coco = rsDisk([decbFile('GAME', 0x4000)]), coco2 = rsDisk([decbFile('OTHER', 0x5000)]);
  const dragon = ddDisk([{ name: 'X', ext: 'BIN', data: writeDragonDos([{ addr: 0x2800, data: code(8) }], 0x2800) }]);
  const F = (name, bytes, put, drive) => ({ name, bytes, put, drive });
  const sets = [
    ['a tape', 'coco', [F('t.cas', tape, 'deck')]],
    ['a binary', 'dragon', [F('b.bin', bin, 'memory')]],
    ['a cartridge', 'coco', [F('c.ccc', cart, 'cart')]],
    ['a CoCo disk', 'coco', [F('d.dsk', coco, 'drive', 0)]],
    ['a Dragon disk', 'dragon', [F('d.vdk', dragon, 'drive', 0)]],
    ['a cartridge and a tape', 'coco', [F('t.cas', tape, 'deck'), F('c.ccc', cart, 'cart')]],
    ['a tape and a binary', 'dragon', [F('t.cas', tape, 'deck'), F('b.bin', bin, 'memory')]],
    ['a tape and a disk', 'coco', [F('d.dsk', coco, 'drive', 0), F('t.cas', tape, 'deck')]],
    ['two disks', 'coco', [F('a.dsk', coco, 'drive', 0), F('b.dsk', coco2, 'drive', 1)]],
    ['two tapes', 'coco', [F('one.cas', tape, 'deck'), F('two.cas', tape, 'deck')]],
    ['a BASIC listing', 'coco', [F('p.bas', enc('10 PRINT 1\n'), 'program')]],
  ];
  const model = { dragon: 'dragon64', coco: 'coco' };
  for (const [what, lineage, set] of sets) {
    const r = run(`builtinStart: ${what}`, set.map((f) => casFile(f.name, f.bytes)));
    const link = { firmware: 'builtin', machine: model[lineage],
      open: { start: { program: null, build: null, files: set.map((f) => Object.assign({ name: f.name, put: f.put, data: f.bytes }, f.drive !== undefined ? { drive: f.drive } : {})) } } };
    const want = builtinRunStart(link);
    const runnable = set.filter((f) => f.put !== 'program').length;
    check(`builtinStart: ${what}: builtinRunStart's answer`, r.builtinStart && same(r.builtinStart.value, want), `${JSON.stringify(r.builtinStart)} vs ${JSON.stringify(want)}`);
    check(`builtinStart: ${what}: asked exactly when more than one could start`, r.builtinStart && (r.builtinStart.level === 'ask') === (runnable > 1), JSON.stringify(r.builtinStart));
  }
  // the order, written by hand: the cartridge before the tape, memory before the deck, the deck before a drive
  const ct = run('order', [casFile('t.cas', tape), casFile('c.ccc', cart)]);
  is('order: cartridge first', ct, 'builtinStart', { from: 'cart', name: 'c.ccc' }, 'ask');
  whyHas('order: cartridge first', ct, 'builtinStart', /t\.cas could be started instead/);
  is('order: memory before the deck', run('order', [casFile('t.cas', tape), casFile('b.bin', bin)]), 'builtinStart', { from: 'memory', name: 'b.bin' }, 'ask');
  is('order: the deck before a drive', run('order', [casFile('d.dsk', coco), casFile('t.cas', tape)]), 'builtinStart', { from: 'deck', name: 't.cas' }, 'ask');
  is('a BASIC listing: nothing', run('listing', [casFile('p.bas', enc('10 PRINT 1\n'))]), 'builtinStart', null, 'sure');
}

// ---------------- more than one rule on one field ----------------
{
  // a BASIC tape and a machine-code tape: the steps disagree
  const r = run('two tapes', [casFile('a.cas', basicTape('10 FOR I=1 TO 2:NEXT', 'coco')), casFile('b.cas', buildCas([{ name: 'B', type: 'binary', load: 0x3000, exec: 0x3000, data: code(4) }]))]);
  is('two tapes', r, 'steps', ['CLOAD', 'RUN'], 'ask');
  check('two tapes: both reasons', r.steps.why.length === 2 && /CLOAD/.test(r.steps.why[0]) && /CLOADM/.test(r.steps.why[1]), JSON.stringify(r.steps));
  // firmware: 'sure' and 'ask' agree on roms: the surest level holds
  is('two tapes', r, 'firmware', 'roms', 'sure');
}

// ---------------- malformed and empty input ----------------
{
  check('no files: nothing', same(detectSetup([]), {}));
  const threw = (f) => { try { f(); return false; } catch (e) { return e instanceof TypeError; } };
  check('not a list: TypeError', threw(() => detectSetup(null)) && threw(() => detectSetup({ name: 'x', bytes: new Uint8Array(1) })));
  check('a file without bytes: TypeError', threw(() => detectSetup([{ name: 'x.cas' }])) && threw(() => detectSetup([{ name: 'x.cas', bytes: [1, 2] }])));
  check('a file without a name: TypeError', threw(() => detectSetup([{ bytes: new Uint8Array(1) }])));
  const e = run('empty file', [casFile('e.cas', new Uint8Array(0))]);
  is('empty file', e, 'skipped', ['e.cas'], 'sure');
  absent('empty file', e, 'files');
  const j = run('junk', [casFile('junk.xyz', Uint8Array.from([1, 2, 3, 4, 200]))]);
  is('junk', j, 'skipped', ['junk.xyz'], 'sure');
  const w = run('a recording', [casFile('t.wav', enc('RIFF'))]);
  is('a recording', w, 'skipped', ['t.wav'], 'sure');
  const s = run('a source', [casFile('game.asm', enc(' ORG $3000\n'))]);
  is('a source', s, 'skipped', ['game.asm'], 'sure');
  // a tape cut short inside its data: still a tape, its steps from the namefile, not fast-loaded
  const cut = buildCas([{ name: 'C', type: 'binary', load: 0x3000, exec: 0x3000, data: code(200) }]).subarray(0, 180);
  const c = run('cut tape', [casFile('cut.cas', cut)]);
  is('cut tape', c, 'steps', ['CLOADM', 'EXEC'], 'sure');
  is('cut tape', c, 'hints.fastLoad', false, 'sure');
  // two skipped files and one good one: the skipped list names both once
  const m = run('mixed', [casFile('e.cas', new Uint8Array(0)), casFile('j.xyz', Uint8Array.from([9])), casFile('g.ccc', code(0x2000))]);
  is('mixed', m, 'skipped', ['e.cas', 'j.xyz'], 'sure');
  // a damaged RS-DOS disk: a granule chain off the disk; the directory can't be read
  const raw = rsDosDisk([decbFile('GAME')]);
  raw[(17 * 18 + 1) * 256] = 0x00;   // granule 0 points at itself: a chain that never ends
  const d = run('damaged directory', [casFile('bad.dsk', toJvc(raw, 35, 1))]);
  is('damaged directory', d, 'steps', ['DIR'], 'ask');
  // a tokenised program cut short: still a tape, its lineage unread
  const tp = run('broken program', [casFile('p.cas', buildCas([{ name: 'P', type: 'basic', data: Uint8Array.from([0x1E, 0x10, 0x00]) }]))]);
  is('broken program', tp, 'steps', ['CLOAD', 'RUN'], 'sure');
  absent('broken program', tp, 'lineage');
}

console.log(fail ? `\n${fail} FAILED` : '\nall passed');
process.exitCode = fail ? 1 : 0;
