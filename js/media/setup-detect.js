/*
 * Setup detection (0.4.3): what a link's header should say for a set of files, read from the files themselves. The
 * page's setup sheet (the next branch) shows each answer with how sure it is and why, and the person confirms or
 * changes it. Pure: no machine, no ROM, no DOM; it loads in Node. docs/automation.md, "Setup detection".
 *
 * detectSetup(files) -> { field: { value, level, why } }
 *   files   [{ name, bytes }]: what the person put in (a tape, a binary, a disk, a cartridge, a BASIC listing)
 *   level   'sure' (the file says so) | 'likely' (a good guess the sheet pre-fills) | 'ask' (the sheet asks; value is
 *           only its default)
 *   why     the reasons, a list of sentences, one for each rule that gave the answer
 * When two rules give a field different values it drops to 'ask', its why holds every reason and `options` lists the
 * values (the first is the default). The fields (each present only when something gave it):
 *   lineage          'dragon' | 'coco' | 'mc10': whose media they are (a model's lineage, js/machines/profiles.js)
 *   machine          a profile id, given only when the files need one model ('coco3' for Super Extended BASIC)
 *   firmware         'roms' | 'builtin' (header.firmware)
 *   dos              null | 'dragondos' | 'rsdos' (header.open.start.dos)
 *   cart             null | { board } (header.open.start.cart)
 *   files            [{ name, type, put, drive? }]: each file's link type and where it goes (header.open.start.files,
 *                    without its data)
 *   steps            the commands typed on Run (header.open.start.steps; each passes checkLinkStep), for firmware 'roms'
 *   builtinStart     on the built-in firmware (no steps), what Run starts: link.js builtinRunStart's answer for these
 *                    files (the one rule: the cartridge, else the binary in memory, else the tape, else the lowest
 *                    drive's first machine-code file with a start address) -> { from, name, drive?, exec? } or null;
 *                    'ask' when more than one file could be started, since a made link has decided and detection
 *                    has not
 *   hints.fastLoad   whether a tape may be put straight into memory (header.hints.fastLoad)
 *   hints.input.keys 'positional' when a BASIC program reads the keyboard's matrix itself (PEEK(65280))
 *   controls         { joystick: true } when a BASIC program reads the joysticks (JOYSTK)
 *   ram              the least RAM, in K, the files need (a bound for config.ram, not a choice of it)
 *   monitor          'cmp' | 'rgb': the CoCo 3 monitor a BASIC program asks for (CMP, RGB)
 *   loader           true when a tape's BASIC program loads more of the tape (CLOADM inside it)
 *   skipped          [names]: files that are none of the kinds a link carries, or empty or unreadable
 *   refused          a reason: the files can't be shared in 0.4.3 (an OS-9 disk, a system ROM as a cartridge)
 *
 * The rules (the design's 5.1 to 5.5). Format facts come from the readers this project already has, each with its own
 * sources: js/media/formats.js (the tape's namefile, the DragonDOS and DECB binaries), js/media/cassette.js casBlocks,
 * js/media/detect.js (disk layouts), js/media/dos.js (the two directories), js/media/os9.js and js/media/basic.js
 * (the keyword tables, sourced in its header). The disk rules that the DOS manuals settle are cited at DISK_RULES.
 */
import { formats } from './formats.js';
import { casBlocks } from './cassette.js';
import { detectMedia } from './detect.js';
import { diskSectors, readDragonDos, readRsDos, dragonBootable, DosError } from './dos.js';
import { inspectOs9Disk } from './os9.js';
import { DIALECTS, parseProgram } from './basic.js';
import { checkLinkStep, builtinRunStart, LINK_FILE_TYPES, LinkError } from './link.js';
import { profiles, cartridgeRoms } from '../machines/profiles.js';
import { autoCartBoard, ORCH90_CRC } from '../machines/carts.js';
import { crc32, hex } from '../util.js';

export const SETUP_LEVELS = Object.freeze(['sure', 'likely', 'ask']);
const RANK = { sure: 0, likely: 1, ask: 2 };
const ext = (name) => (/\.([^./\\]+)$/.exec(name) || [])[1]?.toLowerCase() || '';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------------- the disk rules the manuals settle ----------------
// The disk rules, each with its primary source. The design left the DragonDOS binary and AUTOEXEC rules "to be
// determined": a rule no primary source settles stays at 'ask' (the sheet asks; its steps are only the default).
const TANDY_DISK = 'Color Computer Disk System, Owners Manual & Programming Guide (Tandy, 1981)';
export const DISK_RULES = Object.freeze({
  // "RUN filename, R - Loads filename from disk and runs it" [TANDY_DISK p.89, Appendix H]; BAS is the default
  // extension [p.87, LOAD]
  rsdosBasic: { level: 'sure', source: `${TANDY_DISK}, p.89 (RUN)` },
  // "LOADM filename ... Loads a machine-language program file from disk", BIN the default extension [p.87]; after
  // LOADM "The Computer would begin executing it at" the address SAVEM gave it [p.61]. EXEC with no address: "If you
  // omit address, control is transferred to address set in last CLOADM" (Getting Started with Extended Color BASIC,
  // Tandy 1984, p.261). That page names the tape's CLOADM, not LOADM: the rule rests on the two pages together.
  rsdosBinary: { level: 'sure', source: `${TANDY_DISK}, p.87 (LOADM) and p.61; Getting Started with Extended Color BASIC (Tandy, 1984), p.261 (EXEC)` },
  // "DOS - With the OS-9 system diskette in Drive 0, the DOS command boots the OS-9 operating system" (Color Computer
  // Disk BASIC Quick Reference Guide, Tandy/InterTAN 1987, cat. 26-3133, p.3; Getting Started With OS-9, Tandy 1986,
  // p.2-2). That the boot track is track 34 and starts "OS" is the design's rule, which no manual states: 'likely'.
  rsdosBoot: { level: 'likely', source: 'Disk BASIC Quick Reference Guide (Tandy, 1987), p.3 (DOS)' },
  // The DragonDOS rules below cite Dragon Data, "An Introduction to DragonDOS" by printed page. RUN"NAME" for a BASIC
  // program is settled by Inside the Dragon (Smeed and Sommerville) p.353: with DragonDOS, RUN "now relate[s] to the DOS".
  dragondosBasic: { level: 'sure', source: 'Inside the Dragon (Smeed and Sommerville), p.353 (RUN relates to the DOS)' },
  // p.46, LOAD: 'LOAD"CODE.BIN" will load the binary code ... into the same area of memory from which it was originally
  // saved, and will set the default EXEC address to the entry point specified when the file was saved' (pp.8-9: SAVE
  // start,end,entry, the entry being that default). So LOAD does not run it: EXEC does. Measured on DragonDOS 1.0 as
  // well: LOAD"X.BIN" runs nothing, and a bare EXEC enters at the saved entry.
  dragondosBinary: { level: 'sure', source: 'Dragon Data, An Introduction to DragonDOS, p.46 (LOAD) and pp.8-9; measured on DragonDOS 1.0', steps: (n) => [`LOAD"${n}"`, 'EXEC'] },
  // p.4, power-up: the copyright messages and one that the disk drive is attached, "followed by OK and the usual cursor";
  // the booklet never names AUTOEXEC. DragonDOS runs nothing by itself, so the link types the RUN. Taking a file named
  // AUTOEXEC, BOOT or MENU first is this project's heuristic (RANKED), so a pick among several is 'likely'. Measured on
  // DragonDOS 1.0: power-on with a bootable disk holding AUTOEXEC.BAS gives OK and reads no sector.
  dragondosNoAutorun: { level: 'sure', source: 'Dragon Data, An Introduction to DragonDOS, p.4 (power-up); measured on DragonDOS 1.0' },
  // p.27, BOOT: it "loads an operating system from a disk into memory, starting at 9728" (also p.22), which agrees with
  // the measurement on the address only. Measured on DragonDOS 1.0: BOOT reads track 0 sector 3 first, and that sector
  // must start with exactly "OS" in bytes 0-1 ("XY", "OX", "os", "XOS" and a blank sector each give ?BT ERROR); it loads
  // sectors 3 to 18 to $2600-$35FF and jumps to $2602 by itself. So the step is BOOT alone (the booklet's EXEC9730 is not
  // needed), and a disk whose track 0 sector 3 starts "OS" is a boot disk.
  dragondosBoot: { level: 'sure', source: 'measured on DragonDOS 1.0; Dragon Data, An Introduction to DragonDOS, p.27 (BOOT)', steps: ['BOOT'] },
});

// ---------------- proposals and how they settle ----------------
// a field's answers from every rule -> one { value, level, why[, options] }
const best = (ps) => ps.reduce((l, p) => (RANK[p.level] < RANK[l] ? p.level : l), 'ask');
const COMBINE = {
  // a bound: the files need the most any of them needs, as surely as the surest rule that says so
  ram: (ps) => { const top = Math.max(...ps.map((p) => p.value)); return { value: top, level: best(ps.filter((p) => p.value === top)) }; },
  // every file left out, each named once
  skipped: (ps) => ({ value: [...new Set(ps.flatMap((p) => p.value))], level: 'sure' }),
};
function settle(field, ps) {
  if (COMBINE[field]) return Object.assign(COMBINE[field](ps), { why: ps.map((p) => p.why) });
  const values = [];
  for (const p of ps) if (!values.some((v) => same(v, p.value))) values.push(p.value);
  if (values.length === 1) return { value: values[0], level: best(ps), why: ps.map((p) => p.why) };
  // they disagree: the person decides, shown every reason; the default is the surest answer's
  const first = ps.reduce((a, p) => (RANK[p.level] < RANK[a.level] ? p : a), ps[0]);
  return { value: first.value, level: 'ask', why: ps.map((p) => p.why), options: [first.value, ...values.filter((v) => !same(v, first.value))] };
}
class Proposals {
  constructor() { this.by = new Map(); }
  add(field, value, level, why) {
    if (!RANK.hasOwnProperty(level)) throw new Error(`no level ${level}`);
    if (!this.by.has(field)) this.by.set(field, []);
    this.by.get(field).push({ value, level, why });
  }
  has(field) { return this.by.has(field); }
  result() {
    const out = {};
    for (const [f, ps] of this.by) out[f] = settle(f, ps);
    return out;
  }
}

// ---------------- RAM ----------------
// the least RAM a byte at addr needs, by lineage: the Dragons and CoCos have RAM from $0000 (4K, 16K, 32K, and 64K
// when the upper 32K, normally the ROMs, is switched to RAM); the MC-10's is at $4000 (4K) and up to $8FFF (20K)
function ramFor(addr, lineage) {
  if (lineage === 'mc10') return addr <= 0x4FFF ? 4 : 20;
  return addr <= 0x0FFF ? 4 : addr <= 0x3FFF ? 16 : addr <= 0x7FFF ? 32 : 64;
}
// level: how sure the address is (a load address is; what a BASIC program asks for is likely)
function addRam(P, lineage, top, what, level = 'sure') {
  const k = ramFor(top, lineage);
  if (k === 4) return;   // every model of the line has that
  P.add('ram', k, level === 'sure' && (lineage === 'mc10' || top <= 0x7FFF) ? 'sure' : 'likely',
    top > 0x7FFF && lineage !== 'mc10' ? `${what} reaches ${hex(top)}, above $7FFF, where a 16K or 32K machine has its ROMs: 64K is likely`
      : `${what} reaches ${hex(top)}: at least ${k}K`);
}

// ---------------- BASIC ----------------
// A tokenised program's bytes (as CSAVE writes them: per line a 2-byte link, the line number, the crunched text and a
// 0; two zero bytes end it) -> [{ number, bytes }], or null when they are not one
function programLines(b) {
  const lines = [];
  let p = 0;
  while (p + 1 < b.length) {
    if (b[p] === 0 && b[p + 1] === 0) return lines.length ? lines : null;
    if (p + 4 > b.length) return null;
    const number = (b[p + 2] << 8) | b[p + 3];
    let z = p + 4;
    while (z < b.length && b[z] !== 0) z++;
    if (z >= b.length || number > 63999) return null;
    lines.push({ number, bytes: b.subarray(p + 4, z) });
    p = z + 1;
  }
  return lines.length ? lines : null;   // a program cut short of its end link still lists
}

// keywords that never begin a statement: an operator, a function, or a word that only follows another
const NOT_A_STATEMENT = new Set(['TO', 'SUB', 'THEN', 'NOT', 'STEP', 'OFF', '+', '-', '*', '/', '^', 'AND', 'OR', '>', '=', '<',
  'TAB(', 'FN', 'USING', 'AS', 'FROM']);
// the commands that may also stand inside a statement (ON x GO TO, AUDIO ON, LINE INPUT, PUT(…),A,PSET, IF … ELSE)
const INSIDE = new Set([...NOT_A_STATEMENT, 'GO', 'ON', 'ELSE', 'INPUT', 'PSET', 'PRESET', 'GOTO', 'GOSUB', 'CMP', 'RGB']);
// a dialect's lines -> { words: [{ k, rest }] each keyword used (rest: the text after it, to the end of the statement),
// odd: tokens that make no sense in this dialect (undefined, a function where a statement starts, or a command inside
// one) }
function readTokens(lines, d) {
  const byBytes = new Map(d.keywords.map(([k, b]) => [b.join(','), k]));
  const fns = new Set(d.keywords.filter(([, b]) => b.length === 2).map(([k]) => k));
  const words = [];
  let odd = 0;
  for (const { bytes } of lines) {
    let quote = false, start = true;
    const open = [];   // words whose statement is still being read
    const text = (s) => { for (const w of open) w.rest += s; };
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      if (b === 0x22) { quote = !quote; text('"'); start = false; continue; }
      if (quote) { text(String.fromCharCode(b)); continue; }
      if (b === 0x3A) { open.length = 0; start = true; continue; }
      if (b < 0x80) { if (b !== 0x20) start = false; text(String.fromCharCode(b)); continue; }
      let k = null;
      if (b === 0xFF && i + 1 < bytes.length) { k = byBytes.get(`255,${bytes[i + 1]}`); if (k) i++; }
      else k = byBytes.get(String(b));
      if (!k) { odd++; start = false; continue; }
      if (start ? NOT_A_STATEMENT.has(k) || fns.has(k) : !INSIDE.has(k) && !fns.has(k)) odd++;
      const w = { k, rest: '' };
      text(` ${k} `);
      words.push(w);
      open.push(w);
      start = k === 'THEN' || k === 'ELSE';
      if (k === 'REM' || k === "'" || k === 'DATA') { if (k !== 'DATA') break; while (i + 1 < bytes.length && bytes[i + 1] !== 0x3A) i++; }
    }
  }
  return { words, odd };
}

// The keyword groups the rules look for, by dialect (basic.js's tables)
const SECB = ['WIDTH', 'PALETTE', 'HSCREEN', 'LPOKE', 'HCLS', 'HCOLOR', 'HPAINT', 'HCIRCLE', 'HLINE', 'HGET', 'HPUT', 'HBUFF', 'HPRINT', 'ERR',
  'BRK', 'LOCATE', 'HSTAT', 'HSET', 'HRESET', 'HDRAW', 'CMP', 'RGB', 'ATTR', 'LPEEK', 'BUTTON', 'HPOINT', 'ERNO', 'ERLIN'];
const DISK = {
  coco: ['DIR', 'DRIVE', 'FIELD', 'FILES', 'KILL', 'LOAD', 'LSET', 'MERGE', 'RENAME', 'RSET', 'SAVE', 'WRITE', 'VERIFY', 'UNLOAD',
    'DSKINI', 'BACKUP', 'COPY', 'DSKI$', 'DSKO$', 'DOS', 'CVN', 'FREE', 'LOC', 'LOF', 'MKN$', 'AS'],
  dragon: ['AUTO', 'BACKUP', 'BEEP', 'BOOT', 'CHAIN', 'COPY', 'CREATE', 'DIR', 'DRIVE', 'DSKINIT', 'FREAD', 'FWRITE', 'ERROR', 'KILL',
    'LOAD', 'MERGE', 'PROTECT', 'WAIT', 'RENAME', 'SAVE', 'SREAD', 'SWRITE', 'VERIFY', 'FROM', 'FLREAD', 'SWAP',
    'LOF', 'FREE', 'ERL', 'ERR', 'HIMEM', 'LOC', 'FRE$'],
};
const DOS_OF = { coco: 'rsdos', dragon: 'dragondos' };
const num = (t) => (/^&H/i.test(t) ? parseInt(t.slice(2), 16) : Number(t));
const NUM = '(&H[0-9A-F]{1,4}|\\d{1,5})';

// What a BASIC program says about its setup (5.5). lines: tokenised in `dialect` ('coco' | 'dragon'). what: how the
// reasons name it. sure: the dialect is certain (from the file), so its keywords are too.
function basicRules(P, lines, dialect, what, sure) {
  const { words } = readTokens(lines, DIALECTS[dialect]);
  const used = new Set(words.map((w) => w.k));
  const lvl = sure ? 'sure' : 'likely';
  if (dialect === 'coco') {
    const sec = SECB.filter((k) => used.has(k));
    if (sec.length) {
      P.add('machine', 'coco3', lvl, `${what} uses Super Extended BASIC (${sec.slice(0, 4).join(', ')}), which only the CoCo 3 has`);
      P.add('lineage', 'coco', lvl, `${what} uses Super Extended BASIC, a CoCo's`);
    }
    if (used.has('CMP') !== used.has('RGB')) P.add('monitor', used.has('CMP') ? 'cmp' : 'rgb', 'likely', `${what} sets the CoCo 3's palette for ${used.has('CMP') ? 'a composite monitor (CMP)' : 'an RGB monitor (RGB)'}`);
    else if (used.has('CMP')) P.add('monitor', 'cmp', 'ask', `${what} uses both CMP and RGB: it may ask which monitor you have`);
  }
  const disk = DISK[dialect].filter((k) => used.has(k));
  if (disk.length) P.add('dos', DOS_OF[dialect], lvl, `${what} uses disk commands (${disk.slice(0, 4).join(', ')}): it needs ${dialect === 'coco' ? 'Disk BASIC (RS-DOS)' : 'DragonDOS'}`);
  if (used.has('JOYSTK')) P.add('controls', { joystick: true }, 'likely', `${what} reads the joysticks (JOYSTK)`);
  for (const w of words) {
    const r = w.rest.replace(/\s+/g, '');
    if (w.k === 'PEEK' && new RegExp('^\\((65280|&HFF00)\\)').test(r)) P.add('hints.input.keys', 'positional', 'likely', `${what} reads the keyboard's rows itself (PEEK(65280)): keys by position`);
    if (w.k === 'CLEAR') {
      const m = new RegExp(`^${NUM},${NUM}`, 'i').exec(r);
      if (m && num(m[2]) <= 0xFFFF) addRam(P, dialect, num(m[2]), `${what}'s CLEAR ${m[1]},${m[2]}`, 'likely');
    }
    if (w.k === 'PCLEAR') {
      const m = /^(\d)/.exec(r);
      // each graphics page is 1.5K, from $0600: PCLEAR n reserves up to $0600 + n * $600; Extended BASIC needs 16K
      if (m && Number(m[1]) >= 5) addRam(P, dialect, 0x0600 + Number(m[1]) * 0x600, `${what}'s PCLEAR ${m[1]} (graphics pages of 1.5K from $0600)`, 'likely');
    }
  }
  // CLOADM is CLOAD's token followed by an M (Color BASIC and Dragon BASIC have no token of its own)
  if (words.some((w) => w.k === 'CLOAD' && /^M/.test(w.rest.replace(/\s+/g, '')))) P.add('loader', true, 'likely', `${what} loads machine code from the tape itself (CLOADM): a loader`);
  return used;
}

// Which dialect tokenised these lines: the one in which they read as BASIC (fewest tokens that make no sense) ->
// { dialect, sure: false } or null when both read alike
function guessDialect(lines) {
  const coco = readTokens(lines, DIALECTS.coco).odd, dragon = readTokens(lines, DIALECTS.dragon).odd;
  if (coco === dragon) return null;
  return { dialect: coco < dragon ? 'coco' : 'dragon', coco, dragon };
}

// A tokenised program of unknown origin: the dialect it reads as gives its lineage (likely), then its rules
function tokenisedBasic(P, lines, what, lineage) {
  if (lineage === 'coco' || lineage === 'dragon') { basicRules(P, lines, lineage, what, true); return; }
  if (lineage === 'mc10') return;   // Micro Color BASIC: later
  const g = guessDialect(lines);
  if (!g) {
    P.add('lineage', 'dragon', 'ask', `${what} reads alike as Dragon and as CoCo BASIC`);
    // what both readings say holds either way
    const as = (d) => { const Q = new Proposals(); basicRules(Q, lines, d, what, false); return Q; };
    const coco = as('coco'), dragon = as('dragon');
    for (const [f, ps] of coco.by) for (const p of ps) if ((dragon.by.get(f) || []).some((q) => same(q.value, p.value))) P.add(f, p.value, p.level, p.why);
    return;
  }
  P.add('lineage', g.dialect, 'likely', `${what} reads as ${g.dialect === 'coco' ? 'CoCo' : 'Dragon'} BASIC (its tokens: ${g.coco} out of place as CoCo BASIC, ${g.dragon} as Dragon BASIC)`);
  basicRules(P, lines, g.dialect, what, false);
}

// A program as text (an ASCII listing, or a .bas file): crunched in each dialect; a keyword only one of them has names
// its lineage (likely)
function asciiBasic(P, text, what, lineage) {
  const crunched = {};
  for (const d of ['coco', 'dragon']) {
    try { crunched[d] = parseProgram(text, d); } catch (e) { crunched[d] = null; }
  }
  if (!crunched.coco && !crunched.dragon) { P.add('skipped', [what], 'sure', `${what} is not a BASIC listing: a line has no line number or is too long`); return false; }
  if (lineage === 'coco' || lineage === 'dragon') { if (crunched[lineage]) basicRules(P, crunched[lineage], lineage, what, true); return true; }
  if (lineage === 'mc10') return true;
  const words = (d) => (crunched[d] ? new Set(readTokens(crunched[d], DIALECTS[d]).words.map((w) => w.k)) : new Set());
  const coco = words('coco'), dragon = words('dragon');
  // keywords one dialect has and the other crunches as plain letters
  const onlyCoco = [...coco].filter((k) => !DIALECTS.dragon.keywords.some(([x]) => x === k));
  const onlyDragon = [...dragon].filter((k) => !DIALECTS.coco.keywords.some(([x]) => x === k));
  if (onlyCoco.length && !onlyDragon.length) {
    P.add('lineage', 'coco', 'likely', `${what} uses keywords only a CoCo has (${onlyCoco.slice(0, 4).join(', ')})`);
    basicRules(P, crunched.coco, 'coco', what, false);
  } else if (onlyDragon.length && !onlyCoco.length) {
    P.add('lineage', 'dragon', 'likely', `${what} uses keywords only a Dragon has (${onlyDragon.slice(0, 4).join(', ')})`);
    basicRules(P, crunched.dragon, 'dragon', what, false);
  } else {
    if (onlyCoco.length) P.add('lineage', 'coco', 'ask', `${what} uses keywords only a CoCo has (${onlyCoco.slice(0, 4).join(', ')})`);
    if (onlyDragon.length) P.add('lineage', 'dragon', 'ask', `${what} uses keywords only a Dragon has (${onlyDragon.slice(0, 4).join(', ')})`);
    // the keywords both share have the same names: the common rules hold either way
    basicRules(P, crunched.coco || crunched.dragon, crunched.coco ? 'coco' : 'dragon', what, false);
  }
  return true;
}

// ---------------- tapes (5.1) ----------------
// Are these .CAS bytes nothing but standard blocks: each file a namefile block, its data blocks and an end-of-file
// block, every checksum right, and only $55 leader bytes (or $00 silence) between them? -> null, or why not
function nonStandard(b) {
  let at = 0, inFile = false, n = 0;
  const gap = (from, to) => { for (let i = from; i < to; i++) if (b[i] !== 0x55 && b[i] !== 0x00) return i; return -1; };
  for (const k of casBlocks(b)) {
    const g = gap(at, k.start);
    if (g >= 0) return `bytes at ${g} are outside any standard block`;
    if (!k.ok) return `the block at ${k.start} has a bad checksum or is cut short`;
    if (k.type === 0x00) { if (inFile || k.data.length < 15) return `the namefile block at ${k.start} is not one BASIC writes`; inFile = true; }
    else if (k.type === 0x01) { if (!inFile) return `the data block at ${k.start} belongs to no file`; }
    else if (k.type === 0xFF) { if (!inFile) return `the end-of-file block at ${k.start} ends no file`; inFile = false; }
    else return `the block at ${k.start} is of type ${hex(k.type, 2)}, not one BASIC writes`;
    at = k.end; n++;
  }
  if (!n) return 'it has no blocks';
  const g = gap(at, b.length);
  if (g >= 0) return `bytes at ${g} are outside any standard block`;
  if (inFile) return 'its last file has no end-of-file block';
  return null;
}

function tapeRules(P, name, d, lineage, out) {
  const files = d.files;
  const first = files[0];
  if (lineage) P.add('lineage', lineage, 'sure', `${name} is a .${ext(name)} tape, an MC-10's`);
  out.files.push({ name, type: 'cas', put: 'deck' });
  const label = (f) => (f.name ? `"${f.name}"` : 'the first file');
  const said = `${name}'s ${label(first)}`;
  if (first.fileType === 0) {
    P.add('steps', ['CLOAD', 'RUN'], 'sure', `${said} is a BASIC program (file type 0): CLOAD, then RUN`);
    P.add('firmware', 'roms', 'sure', `${said} is a BASIC program: it needs BASIC, from the model's ROMs`);
    if (first.ascii) {
      P.add('hints.fastLoad', false, 'sure', `${said} is saved as text (ASCII): only BASIC's CLOAD can read it`);
      asciiBasic(P, new TextDecoder('latin1').decode(first.data).replace(/\r/g, '\n'), said, lineage);
    } else {
      const lines = programLines(first.data);
      if (lines) tokenisedBasic(P, lines, said, lineage);
    }
  } else if (first.fileType === 2) {
    P.add('steps', ['CLOADM', 'EXEC'], 'sure', `${said} is machine code (file type 2): CLOADM, then EXEC`);
    P.add('firmware', 'roms', 'ask', `${said} is machine code: it may run on the built-in firmware, or call BASIC's ROMs`);
  } else {
    P.add('steps', [], 'sure', `${said} is a data file (file type ${first.fileType}): a program reads it, nothing is typed`);
  }
  for (const f of files) {
    if (f.fileType !== 2) continue;
    const top = Math.max(Math.min(f.load + Math.max(f.data.length, 1) - 1, 0xFFFF), f.exec);   // a segment past $FFFF needs all 64K, it doesn't wrap
    addRam(P, lineage, top, `${name}'s ${label(f)} (loaded at ${hex(f.load)}, ${f.data.length} bytes, started at ${hex(f.exec)})`);
  }
  const why = nonStandard(d.bytes);
  if (why) P.add('hints.fastLoad', false, 'sure', `${name} is not all standard blocks (${why}): a custom loader reads it, at the tape's real speed`);
  else if (!first.ascii || first.fileType !== 0) P.add('hints.fastLoad', true, 'likely', `${name} is all standard blocks: it can be put straight into memory`);
}

// ---------------- binaries (5.2) ----------------
function binaryRules(P, name, d, out) {
  const lineage = d.format.startsWith('DragonDOS') ? 'dragon' : 'coco';
  P.add('lineage', lineage, 'sure', lineage === 'dragon' ? `${name} has a DragonDOS header ($55 … $AA): a Dragon's` : `${name} is DECB segments ($00 length address … $FF): a CoCo's`);
  if (d.basic) {
    P.add('skipped', [name], 'sure', `${name} is a DragonDOS BASIC file: a link carries a program as its listing or on a disk`);
    return;
  }
  out.files.push({ name, type: 'bin', put: 'memory' });
  P.add('steps', d.exec != null ? ['EXEC'] : [], 'sure', `${name} is put in memory${d.exec != null ? `; EXEC starts it at ${hex(d.exec)}` : ', with no start address'}`);
  P.add('firmware', 'roms', 'ask', `${name} is machine code: it may run on the built-in firmware, or call BASIC's ROMs`);
  let top = d.exec ?? 0;
  for (const s of d.segments) top = Math.max(top, Math.min(s.addr + Math.max(s.data.length, 1) - 1, 0xFFFF));
  addRam(P, lineage, top, name);
}

// ---------------- disks (5.3) ----------------
const RANKED = ['AUTOEXEC', 'BOOT', 'MENU'];
function diskRules(P, name, bytes, media, index, out) {
  const header = media.diskFormat === 'dmk' ? 0 : media.diskFormat === 'vdk' ? 12 : bytes.length % 256;
  const os9 = inspectOs9Disk(bytes.subarray(header));
  if (os9.os9) {
    P.add('refused', `${name} is an OS-9 disk${os9.label ? ` ("${os9.label}")` : ''}: 0.4.3's links don't carry OS-9 disks yet`, 'sure', `${name}'s first sector holds OS-9 volume information`);
    return;
  }
  const type = media.diskFormat === 'vdk' ? 'vdk' : 'dsk';
  const entry = { name, type, put: 'drive', drive: index };
  out.files.push(entry);
  if (index > 0) out.extraDisks.push(name);
  const layout = media.family === 'dragon' ? 'dragondos' : media.family === 'coco' ? 'rsdos' : null;
  if (!layout) {
    P.add('dos', null, 'ask', `${name} has no DragonDOS or RS-DOS directory: it may boot by itself, or be another DOS's`);
    return;
  }
  P.add('lineage', media.family, 'sure', `${name} ${media.reason}`);
  P.add('dos', layout, 'sure', `${name} has a${layout === 'dragondos' ? ' DragonDOS' : 'n RS-DOS'} directory track`);
  P.add('firmware', 'roms', 'likely', `${name} is a disk: its DOS runs on BASIC, from the model's ROMs`);
  if (index > 0) return;   // the steps are the first disk's

  let files = [], raw = null;
  try {
    raw = diskSectors(bytes, name).raw;
    files = layout === 'rsdos' ? readRsDos(raw) : readDragonDos(raw);
  } catch (e) {
    if (!(e instanceof DosError)) throw e;
    P.add('steps', ['DIR'], 'ask', `${name}'s directory can't be read (${e.message})`);
    return;
  }
  const cite = (rule) => (rule.source ? ` (${rule.source})` : ' (no primary source settles this rule, so it is asked)');
  // the programs on it: BASIC and machine code (RS-DOS by file type; DragonDOS by the header of each file)
  const kind = (f) => {
    if (layout === 'rsdos') return f.type === 'basic' ? 'basic' : f.type === 'binary' ? 'binary' : null;
    const d = formats.parseDragonDos(f.data);
    if (d) return d.basic ? 'basic' : 'binary';
    return formats.identify(`${f.name}.BIN`, f.data).error ? 'cut' : null;   // a program cut short (formats.js identify)
  };
  const progs = files.map((f) => ({ f, kind: kind(f), full: f.ext ? `${f.name}.${f.ext}` : f.name })).filter((p) => p.kind);
  // a boot track: RS-DOS's DOS command boots track 34 when it starts "OS"; DragonDOS's BOOT is dos.js dragonBootable
  const at = 34 * 18 * 256;
  if (layout === 'rsdos' && raw.length >= at + 2 && raw[at] === 0x4F && raw[at + 1] === 0x53) {
    P.add('steps', ['DOS'], DISK_RULES.rsdosBoot.level, `${name}'s track 34 starts "OS": a boot track, which DOS starts${cite(DISK_RULES.rsdosBoot)}`);
    return;
  }
  let bootToo = null;
  if (layout === 'dragondos' && dragonBootable(bytes, name)) {
    const why = `${name}'s track 0 sector 3 starts "OS": a boot disk, which BOOT loads and starts by itself${cite(DISK_RULES.dragondosBoot)}`;
    // the sector may be a file's data that happens to start "OS", or the disk may hold programs as well: then it's asked
    const owner = files.find((f) => f.sectors && f.sectors.includes(2));
    if (!owner && !progs.length) { P.add('steps', DISK_RULES.dragondosBoot.steps, DISK_RULES.dragondosBoot.level, why); return; }
    bootToo = `${why}; but ${owner ? `that sector is ${owner.ext ? `${owner.name}.${owner.ext}` : owner.name}'s data` : `${name} lists programs too`}, so which to start is asked`;
    P.add('steps', DISK_RULES.dragondosBoot.steps, 'ask', bootToo);
  }
  if (!progs.length) { P.add('steps', ['DIR'], 'ask', `${name} holds no BASIC or machine-code file to start`); return; }
  // the command for a program, or why a link can't type one: RS-DOS's RUN and LOADM add BAS and BIN to a name without an
  // extension [p.87], so another extension is typed in full, and a file with none can't be named
  const stepsFor = (p) => {
    const r = layout === 'rsdos' ? (p.kind === 'basic' ? DISK_RULES.rsdosBasic : DISK_RULES.rsdosBinary)
      : p.kind === 'basic' ? DISK_RULES.dragondosBasic : DISK_RULES.dragondosBinary;
    if (!p.f.ext) return { no: `${p.full} has no extension, which the DOS would add` };
    const n = layout === 'rsdos' && p.f.ext === (p.kind === 'basic' ? 'BAS' : 'BIN') ? p.f.name : p.full;
    const steps = p.kind === 'basic' ? [`RUN"${n}"`] : layout === 'rsdos' ? [`LOADM"${n}":EXEC`] : r.steps(n);
    try {
      for (const s of steps) checkLinkStep(s);   // never propose a step a link can't type
    } catch (e) {
      if (!(e instanceof LinkError)) throw e;
      return { no: `${JSON.stringify(p.full)} can't be typed by a link (${e.detail})` };
    }
    return { steps, rule: r };
  };
  // AUTOEXEC, BOOT, MENU first (this project's heuristic), then the directory's order; the first a link can type
  const ranked = RANKED.map((n) => progs.find((p) => p.f.name === n)).filter(Boolean);
  const order = [...ranked, ...progs.filter((p) => !ranked.includes(p))], untyped = [];
  let pick = null, made = null;
  for (const p of order) {
    // a program cut short is the one the order reaches: it can't load, and no other is typed in its place (as
    // dos.js diskProgram stops at it)
    if (p.kind === 'cut') {
      P.add('steps', ['DIR'], 'ask', `${name}'s ${p.full} is ${formats.identify(`${p.f.name}.BIN`, p.f.data).error}, so no program is picked${untyped.length ? `; ${untyped.join('; ')}` : ''}`);
      return;
    }
    made = stepsFor(p);
    if (!made.no) { pick = p; break; }
    untyped.push(made.no);
  }
  const notes = untyped.length ? `; ${untyped.join('; ')}` : '';
  if (!pick) { P.add('steps', ['DIR'], 'ask', `${name}'s programs can't be started by a link${notes}`); return; }
  const { steps, rule } = made;
  // one program: the rule's level; a ranked pick among several: our heuristic, at most likely; else asked
  const top = pick === ranked[0];
  const level = progs.length === 1 ? rule.level : RANK[rule.level] > RANK.likely ? rule.level : top ? 'likely' : 'ask';
  const why = top ? `${name}'s ${pick.full} ranks first (a file named ${pick.f.name})`
    : progs.length === 1 ? `${name} holds one ${pick.kind === 'basic' ? 'BASIC program' : 'machine-code file'}, ${pick.full}`
      : `${name} holds ${progs.length} programs (${progs.slice(0, 4).map((p) => p.full).join(', ')}); ${pick.full} is the default`;
  // DragonDOS runs nothing at power-up, AUTOEXEC.BAS included: the link types its RUN
  const noAuto = layout === 'dragondos' && pick.f.name === 'AUTOEXEC' ? `; DragonDOS runs nothing by itself at power-up (${DISK_RULES.dragondosNoAutorun.source})` : '';
  P.add('steps', steps, bootToo ? 'ask' : level, `${why}: ${steps.join(', ')}${cite(rule)}${noAuto}${notes}`);
}

// ---------------- cartridges (5.4) ----------------
// the CRC-32 of every system ROM CLOADM knows (each model's BASIC and character ROMs, the disk cartridges' ROMs)
export function systemRomCrcs() {
  const out = new Map();
  for (const p of Object.values(profiles)) for (const s of p.roms || []) for (const c of s.crcs || []) out.set(c, `${p.name}'s ${s.label}`);
  for (const c of Object.values(cartridgeRoms)) for (const s of c.roms) for (const x of s.crcs || []) out.set(x, `the ${c.name}'s ${s.label}`);
  return out;
}
function cartRules(P, name, bytes, out) {
  const crc = crc32(bytes), sys = systemRomCrcs().get(crc);
  if (sys) {
    P.add('refused', `${name} is ${sys} (CRC ${crc}), not a cartridge: a link never carries a system ROM`, 'sure', `${name}'s CRC-32 is that of ${sys}`);
    return;
  }
  const e = ext(name);
  out.files.push({ name, type: e === 'ccc' ? 'ccc' : 'rom', put: 'cart' });
  const board = autoCartBoard(bytes);
  P.add('cart', { board }, board === 'orch90' ? 'sure' : 'likely', board === 'orch90' ? `${name}'s CRC-32 is the Orchestra-90's (${ORCH90_CRC})`
    : board === 'banked' ? `${name} is ${bytes.length} bytes, over 16K: a banked board (a Games Master Cartridge holds as much)` : `${name} is ${bytes.length} bytes: a Program Pak`);
  if (e === 'dgn' || e === 'ccc') P.add('lineage', e === 'dgn' ? 'dragon' : 'coco', 'likely', `.${e} is a ${e === 'dgn' ? 'Dragon' : 'CoCo'} cartridge`);
  else P.add('lineage', 'dragon', 'ask', `${name} fits a Dragon's cartridge port and a CoCo's alike`);
  P.add('steps', [], 'sure', `a cartridge starts itself from the port: nothing is typed`);
  P.add('firmware', 'roms', 'ask', `${name} may run on the built-in firmware, or call BASIC's ROMs`);
  // a cartridge never sits beside a DOS in a v1 link (both need the port)
  P.add('dos', null, 'sure', `${name} takes the cartridge port, where a DOS's controller would go`);
}

// ---------------- the entry point ----------------
export function detectSetup(files) {
  if (!Array.isArray(files)) throw new TypeError('detectSetup takes a list of { name, bytes }');
  for (const f of files) {
    if (!f || typeof f.name !== 'string' || !(f.bytes instanceof Uint8Array)) throw new TypeError('each file is { name: a string, bytes: a Uint8Array }');
  }
  const P = new Proposals(), out = { files: [], extraDisks: [] };
  const skip = (name, why) => P.add('skipped', [name], 'sure', why);
  // each file by its kind, in the order given; a disk's BASIC programs are only named (RUN"NAME"), never read for a dialect
  let disks = 0;
  for (const { name, bytes } of files) {
    if (!bytes.length) { skip(name, `${name} is empty`); continue; }
    const e = ext(name);
    if (e === 'bas' || e === 'txt') {
      if (asciiBasic(P, new TextDecoder('latin1').decode(bytes), name, null)) {
        out.files.push({ name, type: 'bas', put: 'program' });
        P.add('firmware', 'roms', 'sure', `${name} is a BASIC listing: it needs BASIC, from the model's ROMs`);
        P.add('steps', ['RUN'], 'likely', `${name} is put in as the program: RUN starts it`);
      }
      continue;
    }
    if (e === 'asm' || e === 's') { skip(name, `${name} is a source: it goes in the Assembler, which says what it builds to`); continue; }
    let media;
    try { media = detectMedia(name, bytes); } catch (err) { skip(name, `${name} can't be read (${err.message})`); continue; }
    if (media.kind === 'disk') { diskRules(P, name, bytes, media, disks++, out); continue; }
    if (media.kind === 'cart') { cartRules(P, name, bytes, out); continue; }
    if (media.kind === 'binary') { binaryRules(P, name, formats.identify(name, bytes), out); continue; }
    const d = formats.identify(name, bytes);
    if (d.kind === 'cas' && d.files.length && e !== 'wav') { tapeRules(P, name, d, media.family === 'mc10' ? 'mc10' : null, out); continue; }
    if (d.kind === 'basictext') {
      if (asciiBasic(P, d.text, name, null)) {
        out.files.push({ name, type: 'bas', put: 'program' });
        P.add('firmware', 'roms', 'sure', `${name} is a BASIC listing: it needs BASIC, from the model's ROMs`);
        P.add('steps', ['RUN'], 'likely', `${name} is put in as the program: RUN starts it`);
      }
      continue;
    }
    skip(name, d.kind === 'wav' || e === 'wav' ? `${name} is a recording: decode it to a .CAS tape first` : `${name} is none of the kinds a link carries (a tape, a binary, a disk, a cartridge, a BASIC listing)`);
  }
  if (out.files.length) {
    for (const f of out.files) if (!LINK_FILE_TYPES.includes(f.type)) throw new Error(`setup-detect made a file of type ${f.type}`);
    P.add('files', out.files, out.extraDisks.length ? 'ask' : 'sure', out.extraDisks.length
      ? `there are ${disks} disks: which goes in which drive is asked (the first, ${out.files.find((f) => f.put === 'drive').name}, in drive 0 by default)`
      : `each file goes where its kind goes`);
    if (!P.has('firmware')) P.add('firmware', 'roms', 'ask', 'nothing here says whether it needs BASIC');
    if (!P.has('dos')) P.add('dos', null, 'sure', 'no file here needs a disk');
    if (!P.has('cart')) P.add('cart', null, 'sure', 'no cartridge here');
  }
  const r = P.result();
  if (out.files.length) r.builtinStart = builtinStart(out.files, files, r.lineage ? r.lineage.value : null);
  return r;
}

// What Run starts on the built-in firmware: link.js builtinRunStart, the one rule, asked of a link holding these files.
// The model only matters for a disk, whose directory is read as its lineage's DOS would; detection then asks when more
// than one placed file could be started (builtinRunStart decides by its order; the person may want another).
const LINEAGE_MODEL = { dragon: 'dragon64', coco: 'coco', mc10: 'mc10' };
function builtinStart(placed, inputs, lineage) {
  const bytes = new Map();
  for (const f of inputs) if (!bytes.has(f.name)) bytes.set(f.name, f.bytes);
  const files = placed.map((f) => Object.assign({}, f, { data: bytes.get(f.name) }));
  const value = builtinRunStart({ firmware: 'builtin', machine: LINEAGE_MODEL[lineage] || 'dragon64',
    open: { start: { program: null, build: null, files } } });
  const runnable = placed.filter((f) => ['cart', 'memory', 'deck', 'drive'].includes(f.put));
  if (!value) return { value: null, level: 'sure', why: ['nothing here is one the built-in firmware starts (a BASIC listing needs BASIC)'] };
  const what = `on the built-in firmware Run starts ${value.name}${value.from === 'drive' ? (value.exec != null ? `'s first machine-code file, at ${hex(value.exec)}` : value.why ? `, which starts nothing: ${value.why}` : ', which holds no machine-code file with a start address') : ''}`;
  if (runnable.length > 1) {
    return { value, level: 'ask', why: [`${what}: the cartridge comes first, then the binary in memory, the tape and the lowest drive (builtinRunStart); ${runnable.filter((f) => f.name !== value.name).map((f) => f.name).join(', ')} could be started instead`] };
  }
  return { value, level: 'sure', why: [what] };
}
