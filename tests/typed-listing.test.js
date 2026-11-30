// Run: node tests/typed-listing.test.js
//
// A BASIC listing typed in at the keyboard loses no key, however long the machine is busy after each ENTER.
//
// The bug this guards against: `cloadm --load prog.bas` (and dropping a .bas on the page, the MCP load tool, the
// Type-in panel, pasted text, a postcard skipped to its end) typed with the typist's fixed timing: each key held 3
// frames, let go 2, the next pressed straight after an ENTER. BASIC storing a line in a long program reads no keys for
// longer the longer the program grows, so the first characters of a line typed then were never seen: on a Dragon 64
// with its BASIC ROM, line 1710 RETURN lost its "17" and became line 10, replacing it. The typist now types those keys
// by what the machine reads (js/machines/typist.js), with no timeout on the wait after an ENTER.
//
// The oracle is our own firmware (tests/typing-firmware.js, 'grow'), installed as the BASIC ROM: it scans the keyboard
// matrix as BASIC does, logs every new key press as column*8+row, and after the n-th ENTER is busy for n times ten
// frames (about n*170 ms on a Dragon) without reading the keyboard, as BASIC is storing each line of a growing program.
// The last ENTERs here keep it busy for more than six seconds, longer than paced typing's timeout. Expected key codes
// come from the machine's own matrix layout (Machine.keyPos), not from the code under test. No ROM is used.
//
// Paths covered (each one types through Typist.type):
//  * cloadm --load listing.bas (child process; the ROM files are the firmware): every key, in order, and nothing more;
//  * Session.load of a .bas (what the page's drop and open and the MCP load tool call), on the Dragon 64, the CoCo 3
//    and the MC-10;
//  * Session.typeText (the Type-in panel, pasted text) and Session.queueText (a postcard's lines, skipped to the end at once
//    or replayed one character at a time);
//  * the MCP load tool with a .bas from its media root (child process, cloadm --mcp);
//  * cloadm --type (paced typing, as Claude's type_text) on the same firmware, with a shorter listing (its keys are paced
//    with a timeout, which it reports): every key arrives;
//  * the first key after power-on or a reset (--type as the first step, or at frame 1 to 60; typing right after a reset of a
//    running machine; --frames 200 --power-cycle --type; --frames 200 --load of a .cas, which restarts it), on firmware whose
//    start-up takes the keys held then as already down, as the real Dragon 64 BASIC was seen to: not lost;
//  * the start of a --type after earlier typing that ended with the same key (ENTER, a letter, {BREAK}): a press of its own;
//  * RUN after a BASIC tape's CLOAD (Session.loadMedia): typed once the tape reaches its end-of-file block, never while the
//    motor rests mid-file (BASIC storing lines), whatever the pause; not typed when the tape stops short.
// Mutants (each turns this red): Typist.type()'s keys back on the fixed timing; the key let go as soon as it was held
// PACE.holdFrames, read or not; the next key pressed without waiting for the machine to see the one before go up; that
// wait forgotten when the next key is queued after the one before is over; a paced job's first key not waiting for it;
// {BREAK} back on a fixed 3 frames; the first key pressed before the machine reads the keyboard after power-on; RUN after
// CLOAD back on "the motor off for a second".
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync, spawn } = require('child_process');
const Emu = require('./load')();
require('./home.js').isolateHome('typed-listing');   // the server must not read the person's own CLOADM settings (tests/home.js)
const firmware = require('./typing-firmware');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const CLI = path.join(__dirname, '..', 'cli', 'cloadm.js');
const made = [];
const tmpdir = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-typed-listing-')); made.push(d); return d; };

// a listing of n lines, "10 A" to "<n*10> <letter>": numbers that run to three digits, so a lost first digit shows
const listing = (n) => Array.from({ length: n }, (_, i) => `${(i + 1) * 10} ${String.fromCharCode(65 + (i % 26))}`).join('\n') + '\n';
// what loading it types: NEW, its lines, and RUN unless run is false (Session.loadMedia's basictext)
const typedFor = (text, run = true) => `NEW\n${text}${run ? 'RUN\n' : ''}`;
const LONG = listing(36);    // NEW + 36 lines + RUN: 38 ENTERs, the last ones keep the firmware busy for over 6 s

const SLOT = { dragon64: 0x4000, coco3: 0x8000, mc10: 0x2000 };
const info = (id) => {
  const m = Emu.createMachine(id), six = id === 'mc10' ? '6803' : '6809';
  const code = (k) => m.keyPos[k][1] * 8 + m.keyPos[k][0];
  const base = id === 'mc10' ? 0x4300 : 0x0300;
  // the keys a person presses for text: one per character
  const keysFor = (text) => [...text].map((c) => code(Emu.charToKeys(c).key));
  return { six, enter: code('ENTER'), base, logAt: base + (id === 'mc10' ? 0x50 : 0x40), keysFor };
};
const fwFor = (id, extra = '') => {
  const { six, enter } = info(id);
  const asm = Emu.assemble(firmware(six, enter, 'grow') + extra, six);
  if (!asm.ok) throw new Error(asm.errors.map((e) => `line ${e.line}: ${e.message}`).join('; '));
  return asm;
};

// ---- a Session whose machine runs the firmware as its BASIC ROM ----
function session(id) {
  const s = new Emu.Session({ store: Emu.memoryStore() });
  s.switchMachine(id);
  const m = s.shownMachine, asm = fwFor(id), rom = new Uint8Array(SLOT[id]).fill(0xFF);
  rom.set(asm.segments[0].data, 0);
  m.setRoms({ basic: rom });
  m.reset(true);
  m.cpu.jump(asm.exec);
  s.runFrames(6);
  const { base, logAt, keysFor } = info(id);
  const log = () => Array.from({ length: m.ram[base] }, (_, i) => m.ram[logAt + i]);
  return { s, m, log, keysFor, started: m.hasRom && m.ram[base + 1] === 0x5A };
}
// run until the typist is done (at most `max` frames), then a little more: what the firmware logged
function typed(t, max = 20000) {
  let n = 0;
  while (t.m.typist.busy && n < max) { t.s.runFrames(10); n += 10; }
  t.s.runFrames(60);
  return { got: t.log(), frames: n, busy: t.m.typist.busy };
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const firstDiff = (a, b) => { const i = a.findIndex((x, k) => x !== b[k]); return `${a.length} of ${b.length} keys seen, first difference at ${i < 0 ? a.length : i}`; };

for (const id of ['dragon64', 'coco3', 'mc10']) {
  {
    const t = session(id);
    check(`${id}: the firmware is the BASIC ROM and it runs`, t.started);
    const msg = t.s.load('listing.bas', new TextEncoder().encode(LONG), { remember: false });
    const r = typed(t), want = t.keysFor(typedFor(LONG).replace(/\n/g, '\r'));
    check(`${id}: a .bas loaded (the page's drop and open, the MCP load tool): every key of NEW, 36 lines and RUN, in order, through busy times up to ${Math.round(38 * 18750 * 8 / 0.89e6)} s after an ENTER`,
      /typing BASIC listing/.test(msg) && !r.busy && same(r.got, want), `${msg}: ${firstDiff(r.got, want)}`);
    check(`${id}: nothing is left held down`, t.m.keyCols.every((c) => c === 0));
  }
  {
    const t = session(id), text = listing(24);
    t.s.typeText(`NEW\n${text}`);
    const r = typed(t), want = t.keysFor(`NEW\n${text}`.replace(/\n/g, '\r'));
    check(`${id}: Session.typeText (the Type-in panel, pasting): every key of a 24-line listing, in order`, !r.busy && same(r.got, want), firstDiff(r.got, want));
  }
}
{
  // a machine that debounces (a key counts only when two reads of its column in a row agree): a key is held until its column has
  // been read PACE.holdScans times, and one read once before the machine went busy is held on (READ_HOLD_FRAMES) for the next read
  const s = new Emu.Session({ store: Emu.memoryStore() });
  s.switchMachine('dragon64');
  const m = s.shownMachine, { six, enter, base, logAt, keysFor } = info('dragon64');
  const asm = Emu.assemble(firmware(six, enter, 'busy', { debounce: true }), six), rom = new Uint8Array(0x4000).fill(0xFF);
  rom.set(asm.segments[0].data, 0);
  m.setRoms({ basic: rom }); m.reset(true); m.cpu.jump(asm.exec);
  s.runFrames(6);
  const text = listing(12);
  s.typeText(text);
  for (let i = 0; i < 20000 && m.typist.busy; i += 10) s.runFrames(10);
  s.runFrames(60);
  const got = Array.from({ length: m.ram[base] }, (_, i) => m.ram[logAt + i]), want = keysFor(text.replace(/\n/g, '\r'));
  check('dragon64: typing into firmware that debounces each key over two reads: every key, in order', same(got, want), firstDiff(got, want));
}
{
  // a postcard's lines, skipped to the end, go in at once through Session.queueText
  const t = session('dragon64'), text = listing(20);
  t.s.queueText(text, t.m);
  const r = typed(t), want = t.keysFor(text.replace(/\n/g, '\r'));
  check('dragon64: Session.queueText (a postcard\'s lines): every key, in order', !r.busy && same(r.got, want), firstDiff(r.got, want));
}
{
  // a postcard's replay queues one character at a time, each once the typist is idle (js/postcard.js step): a key queued after
  // the one before was let go still waits until the machine has seen that one go up (after an ENTER, until it stored the line)
  const t = session('dragon64'), text = '10 AA\n20 BB\n100 CC\n200 DD\n1000 EE\n';
  let i = 0, n = 0;
  while ((i < text.length || t.m.typist.busy) && n < 20000) { if (!t.m.typist.busy && i < text.length) t.s.queueText(text[i++], t.m); t.s.runFrames(1); n++; }
  t.s.runFrames(60);
  const got = t.log(), want = t.keysFor(text.replace(/\n/g, '\r'));
  check('dragon64: one character queued at a time, each once the typing before it is over (a postcard\'s replay): every key, repeated letters and the digits after each ENTER too',
    same(got, want), firstDiff(got, want));
}
{
  // a machine that stops reading the keyboard after an ENTER: the rest waits (nothing is pressed that nothing reads),
  // and dropping the typing (another load) lets go of every key
  const s = new Emu.Session({ store: Emu.memoryStore() });
  s.switchMachine('dragon64');
  const m = s.shownMachine, { six, enter, base, logAt, keysFor } = info('dragon64');
  const asm = Emu.assemble(firmware(six, enter, 'hang'), six), rom = new Uint8Array(0x4000).fill(0xFF);
  rom.set(asm.segments[0].data, 0);
  m.setRoms({ basic: rom }); m.reset(true); m.cpu.jump(asm.exec);
  s.runFrames(6);
  s.typeText('AB\nCD\n');
  s.runFrames(1500);
  const got = Array.from({ length: m.ram[base] }, (_, i) => m.ram[logAt + i]);
  check('firmware that stops reading after an ENTER (read once): ENTER is let go, the keys after it wait (still queued after 30 s), none pressed', same(got, keysFor('AB\r')) && m.typist.busy && m.keyCols.every((c) => c === 0), `${got.join()} busy ${m.typist.busy}`);
  m.typist.dropTyped();
  check('...and dropping the typing (a new load) ends the wait', !m.typist.busy && m.keyCols.every((c) => c === 0));
}

// ---- the command line: ROM files that are the firmware ----
function romDir() {
  const asm = fwFor('dragon64', '\n        ORG     $BFFE\n        FDB     START\n'), rom = new Uint8Array(0x4000).fill(0xFF);
  for (const seg of asm.segments) rom.set(seg.data, seg.addr - 0x8000);
  const dir = tmpdir();
  fs.writeFileSync(path.join(dir, 'd64_1.rom'), rom); fs.writeFileSync(path.join(dir, 'd64_2.rom'), rom);
  return dir;
}
const roms = romDir(), D = info('dragon64');
const peekLog = (json, n) => {
  const p = (json.steps || []).filter((x) => x.step === 'peek');
  return { count: p[0] && p[0].bytes[0], log: p[1] ? p[1].bytes.slice(0, n) : [] };
};
const parse = (out) => { try { return JSON.parse(out); } catch (e) { return { unparsable: String(out).slice(0, 300) }; } };
{
  const dir = tmpdir(), file = path.join(dir, 'listing.bas');
  fs.writeFileSync(file, LONG);
  const want = D.keysFor(typedFor(LONG).replace(/\n/g, '\r'));
  const r = spawnSync(process.execPath, [CLI, '--json', '--machine', 'dragon64', '--roms', roms, '--frames', '10', '--load', file,
    '--timeout', '600', '--wait-for', `mem:0x300=${want.length}`, '--frames', '100', '--peek', '0x300:1', '--peek', `0x340:${want.length + 8}`], { encoding: 'utf8' });
  const j = parse(r.stdout), p = peekLog(j, want.length + 8);
  check(`cloadm --load listing.bas: every key of NEW, 36 lines and RUN reaches the busy machine, in order, and nothing more (${want.length} keys)`,
    r.status === 0 && p.count === want.length && same(p.log.slice(0, p.count), want), `exit ${r.status} ${j.error ? j.error.message : ''} count ${p.count} ${firstDiff(p.log.slice(0, p.count || 0), want)}`);
}
{
  const text = listing(12), want = D.keysFor(text.replace(/\n/g, '\r'));
  const r = spawnSync(process.execPath, [CLI, '--json', '--machine', 'dragon64', '--roms', roms, '--frames', '10', '--timeout', '120', '--type', text,
    '--frames', '30', '--peek', '0x300:1', '--peek', `0x340:${want.length}`], { encoding: 'utf8' });
  const j = parse(r.stdout), p = peekLog(j, want.length);
  check('cloadm --type a 12-line listing (paced as type_text): every key, in order', r.status === 0 && same(p.log.slice(0, p.count), want), `exit ${r.status} ${j.error ? j.error.message : ''} ${firstDiff(p.log.slice(0, p.count || 0), want)}`);
}

// ---- the first key typed after power-on: not pressed until the machine reads the keyboard ----
// Maintainers' runs with the real Dragon 64 ROMs: `--frames N --type 'CLOAD "SPACEDEF"'` went in as LOAD for N = 1 to 60 and as CLOAD
// from 80, and XYZ typed at frame 1 as YZ: BASIC's start-up looks at the matrix once and takes a key held then as one already down.
// The firmware's 'baseline' start-up does that (about 40 frames reading nothing, then one read of every column as the keys already
// down); the typist waits until the machine has read the keyboard in START_READ_FRAMES frames since power-on.
function romDirFor(busy, opts) {
  const asm = Emu.assemble(firmware('6809', D.keysFor('\r')[0], busy, opts) + '\n        ORG     $BFFE\n        FDB     START\n', '6809');
  if (!asm.ok) throw new Error(asm.errors.map((e) => `line ${e.line}: ${e.message}`).join('; '));
  const rom = new Uint8Array(0x4000).fill(0xFF);
  for (const seg of asm.segments) rom.set(seg.data, seg.addr - 0x8000);
  const dir = tmpdir();
  fs.writeFileSync(path.join(dir, 'd64_1.rom'), rom); fs.writeFileSync(path.join(dir, 'd64_2.rom'), rom);
  return dir;
}
const cliLog = (dir, steps) => {
  const r = spawnSync(process.execPath, [CLI, '--json', '--machine', 'dragon64', '--roms', dir, ...steps, '--frames', '60', '--peek', '0x300:1', '--peek', '0x340:64'], { encoding: 'utf8' });
  const j = parse(r.stdout), p = peekLog(j, 64);
  return { code: r.status, j, log: p.log.slice(0, p.count || 0) };
};
{
  const startup = romDirFor('busy', { baseline: true });
  for (const [steps, text] of [[[], 'CLOAD\n'], [['--frames', '1'], 'CLOAD\n'], [['--frames', '30'], 'CLOAD\n'], [['--frames', '60'], 'CLOAD\n'], [['--frames', '1'], 'XYZ']]) {
    const r = cliLog(startup, [...steps, '--type', text]), want = D.keysFor(text.replace(/\n/g, '\r'));
    check(`--type ${JSON.stringify(text)} ${steps.length ? `at frame ${steps[1]}` : 'as the first step'} after power-on, on a start-up that takes the keys held as already down: the first key is not lost`,
      r.code === 0 && same(r.log, want), `exit ${r.code} ${r.j.error ? r.j.error.message : ''} ${firstDiff(r.log, want)} ${r.log.join()}`);
  }
  {
    // a reset re-arms the wait: the machine runs well past its start-up first (the typist has seen it read the keyboard), then is
    // reset and typed to at once, as a load that restarts the machine does
    const s = new Emu.Session({ store: Emu.memoryStore(), welcomeMenu: false });
    s.switchMachine('dragon64', undefined, { menu: false });
    const m = s.shownMachine, rom = fs.readFileSync(path.join(startup, 'd64_1.rom'));
    m.setRoms({ basic: new Uint8Array(rom) }); m.reset(true);
    s.runFrames(200);
    const before = m.ram[0x301] === 0x5A && m.typist.started;
    m.reset(true);
    s.typeText('XYZ\n');
    for (let i = 0; i < 600 && m.typist.busy; i++) m.runFrame();
    s.runFrames(60);
    const got = Array.from({ length: m.ram[0x300] }, (_, i) => m.ram[0x340 + i]), want = D.keysFor('XYZ\r');
    check('typing right after a reset of a machine that had been running 200 frames, on that start-up: the first key is not lost', before && same(got, want), `ran ${before} ${firstDiff(got, want)} ${got.join()}`);
  }
}

{
  // the user's paths. --power-cycle on a machine that has been running, then --type at once: only the typist's wait sees the restart.
  // A tape loaded on a running machine (--load prog.cas) restarts it too, but Session.restartForLoad runs it on until it has booted
  // (150 frames and more) before CLOAD is typed, so that path keeps its C by its own wait as well
  const startupPc = romDirFor('busy', { baseline: true });
  {
    const r = cliLog(startupPc, ['--frames', '200', '--power-cycle', '--type', 'CLOAD\n']), want = D.keysFor('CLOAD\r');
    check('cloadm --frames 200 --power-cycle --type CLOAD, on that start-up: CLOAD keeps its C', r.code === 0 && same(r.log, want), `exit ${r.code} ${r.j.error ? r.j.error.message : ''} ${firstDiff(r.log, want)} ${r.log.join()}`);
  }
  const startup = romDirFor('busy', { baseline: true }), dir = tmpdir(), file = path.join(dir, 'prog.cas');
  fs.writeFileSync(file, Emu.buildCas([{ name: 'PROG', type: 'basic', ascii: true, data: new TextEncoder().encode('10 PRINT 1\r') }], { family: 'dragon' }));
  const r = cliLog(startup, ['--frames', '200', '--load', file, '--frames', '300']), want = D.keysFor('CLOAD\r');
  const msg = r.j.steps && r.j.steps.find((x) => x.step === 'load');
  check('cloadm --frames 200 --load prog.cas on that start-up: the machine is restarted and CLOAD keeps its C',
    r.code === 0 && msg && /switched off and on/.test(msg.message) && same(r.log, want), `exit ${r.code} ${msg && msg.message} ${firstDiff(r.log, want)} ${r.log.join()}`);
}

// ---- the start of a --type after earlier typing: the key typed before it must have been seen to go up ----
// A typing job ends once its last key is let go, without waiting for the machine to see it go up. The next --type pressing the same
// key at once (ENTER after ENTER, B after B) is then one press to the machine, and the second is lost: the next typing waits for that.
{
  const busy = romDirFor('busy');
  const BREAK = (() => { const m = Emu.createMachine('dragon64'); return m.keyPos.BREAK[1] * 8 + m.keyPos.BREAK[0]; })();
  for (const [what, steps, want] of [
    ['ENTER after a --type that ended with ENTER', ['--frames', '10', '--type', 'PRINT\n', '--type', '\n'], D.keysFor('PRINT\r\r')],
    ['B after a --type that ended with B', ['--frames', '10', '--type', 'AB', '--type', 'BC\n'], D.keysFor('ABBC\r')],
    ['RUN after a --load (its last key ENTER), ENTER first', ['--frames', '10', '--load', 'LISTING', '--type', '\n'], D.keysFor('NEW\r10 A\rRUN\r\r')],
    ['{BREAK} after {BREAK}', ['--frames', '10', '--type', 'P{BREAK}', '--type', '{BREAK}Q\n'], [...D.keysFor('P'), BREAK, BREAK, ...D.keysFor('Q\r')]],
  ]) {
    const dir = tmpdir(), file = path.join(dir, 'listing.bas');
    fs.writeFileSync(file, '10 A\n');
    const r = cliLog(busy, steps.map((x) => (x === 'LISTING' ? file : x)));
    check(`the start of a --type: ${what} is a press of its own`, r.code === 0 && same(r.log, want), `exit ${r.code} ${r.j.error ? r.j.error.message : ''} ${firstDiff(r.log, want)} ${r.log.join()}`);
  }
}

// ---- RUN after a BASIC tape's CLOAD: typed once the tape has played to its end-of-file block, never in a pause mid-load ----
// The firmware ('tape') reads CLOAD's keys, then runs the tape as BASIC loading a tape with gaps does: on, stopped for `off` frames
// (storing lines), on again to the end. RUN used to follow "motor off for a second", so a pause longer than that got RUN typed
// mid-load (and lost while BASIC was busy) on some listings and not others. On a Dragon (a padded tape: silence and leaders the
// deck adds), a CoCo (its two ROM sockets) and the MC-10 (no motor relay: its deck runs while the cassette input is polled, and its
// tapes play unpadded), as Tape.bytePosition and the file's end are counted differently on each.
{
  const listingText = '10 PRINT "HELLO"\r20 GOTO 10\r';
  const tapeSession = (id, tape) => {
    const s = new Emu.Session({ store: Emu.memoryStore(), welcomeMenu: false });
    s.switchMachine(id, undefined, { menu: false });
    const m = s.shownMachine, { six, enter, base, logAt, keysFor } = info(id);
    const org = six === '6809' ? 0x8000 : 0xE000, vector = six === '6809' ? 'BFFE' : 'FFFE';
    const asm = Emu.assemble(firmware(six, enter, 'tape', { tape }) + '\n        ORG     $' + vector + '\n        FDB     START\n', six);
    if (!asm.ok) throw new Error(asm.errors.map((e) => `line ${e.line}: ${e.message}`).join('; '));
    const rom = new Uint8Array(six === '6809' ? 0x4000 : 0x2000).fill(0xFF);
    for (const seg of asm.segments) rom.set(seg.data, seg.addr - org);
    m.setRoms(id === 'coco' ? { extbas: rom.slice(0, 0x2000), bas: rom.slice(0x2000) } : { basic: rom });
    m.reset(true);
    s.runFrames(10);
    const family = id === 'mc10' ? 'mc10' : id === 'coco' ? 'coco' : 'dragon';
    const cas = Emu.buildCas([{ name: 'PROG', type: 'basic', ascii: true, data: new TextEncoder().encode(listingText) }], { family });
    const msg = s.load('prog.cas', cas, { remember: false });
    const log = () => Array.from({ length: m.ram[base] }, (_, i) => m.ram[logAt + i]);
    return { s, m, msg, log, keysFor };
  };
  // frames the tape runs before the pause: into the data block, short of the end-of-file block
  const ON1 = { dragon64: 150, coco: 150, mc10: 60 };
  for (const id of ['dragon64', 'coco', 'mc10']) {
    const rPos = Emu.createMachine(id).keyPos.R;
    for (const off of id === 'dragon64' ? [30, 150, 400] : [150]) {
      const t = tapeSession(id, { on1: ON1[id], off, on2: 400 });
      let early = false, motorRan = false, paused = false, at = -1;
      for (let i = 0; i < 3000 && (t.m.typist.busy || i < 100); i++) {
        t.m.runFrame();
        if (t.m.deck.motor) motorRan = true;
        // while the tape rests mid-file, RUN is neither pressed nor queued as keys
        if (motorRan && !t.m.deck.motor && !t.m.deck.tape.atEnd()) {
          paused = true; at = t.m.deck.tape.bytePosition();
          if ((t.m.keyCols[rPos[1]] & (1 << rPos[0])) || t.m.typist.queue.some((x) => typeof x === 'string')) early = true;
        }
      }
      t.s.runFrames(60);
      const want = t.keysFor('CLOAD\rRUN\r'), R = t.keysFor('R')[0];
      check(`${id}: CLOAD of a tape that rests ${off} frames mid-file (at byte ${at}): RUN typed once, after the end-of-file block, never in the pause`,
        /through BASIC \(CLOAD\)/.test(t.msg) && paused && !early && same(t.log(), want) && t.log().filter((c) => c === R).length === 1, `${t.msg} paused ${paused} early ${early} ${firstDiff(t.log(), want)}`);
    }
    {
      // the tape stops short of its end (BASIC stopped with an error): no RUN, and the decision is dropped in time
      const t = tapeSession(id, { on1: ON1[id], off: 40, on2: 20 });
      let n = 0;
      while (t.m.typist.busy && n < 6000) { t.m.runFrame(); n++; }
      t.s.runFrames(60);
      check(`${id}: CLOAD of a tape that stops before its end-of-file block: no RUN is typed, and the typing ends`, !t.m.typist.busy && same(t.log(), t.keysFor('CLOAD\r')), `busy ${t.m.typist.busy} ${t.log().join()}`);
    }
  }
}

// ---- the MCP load tool, with a .bas from its media root ----
async function mcp() {
  const media = tmpdir(), text = listing(20);
  fs.writeFileSync(path.join(media, 'listing.bas'), text);
  const p = spawn(process.execPath, [CLI, '--mcp', '--media-root', media, '--roms', roms], { cwd: path.join(__dirname, '..') });
  let buf = '', id = 0;
  const waiting = new Map();
  p.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      let msg; try { msg = JSON.parse(line); } catch (e) { continue; }
      if (msg.id != null && waiting.has(msg.id)) { waiting.get(msg.id).resolve(msg); waiting.delete(msg.id); }
    }
  });
  // a server that exits fails what was waiting on it (otherwise the suite would end with nothing pending, and pass)
  let stderr = '', gone = null;
  p.stderr.on('data', (d) => { stderr += d; });
  p.on('exit', (code) => { gone = new Error(`the server exited (${code}): ${stderr.trim().slice(0, 300)}`); for (const w of waiting.values()) w.reject(gone); waiting.clear(); });
  const request = (method, params) => new Promise((resolve, reject) => {
    if (gone) return reject(gone);
    const rid = ++id; waiting.set(rid, { resolve, reject }); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: rid, method, params }) + '\n');
  });
  const call = async (name, args) => { const r = await request('tools/call', { name, arguments: args }); return r.result ? JSON.parse(r.result.content[0].text) : { rpcError: r.error }; };
  try {
    await request('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'typed-listing.test', version: '1' } });
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    const boot = await call('boot', { model: 'dragon64', roms: true });
    const mid = boot.machine && boot.machine.machine_id;
    await call('run_frames', { machine_id: mid, frames: 10 });
    const load = await call('load', { machine_id: mid, path: 'listing.bas', run: false });
    const want = D.keysFor(typedFor(text, false).replace(/\n/g, '\r'));
    // peek's hex is lines of "$ADDR: XX XX ..."
    const hex = (o) => [...Buffer.from(o.machine_output.hex.map((l) => l.replace(/^\$[0-9A-F]+:/i, '')).join('').replace(/\s/g, ''), 'hex')];
    let count = 0;
    for (let i = 0; i < 40 && count < want.length; i++) {
      await call('run_frames', { machine_id: mid, frames: 1000 });
      count = hex(await call('peek', { machine_id: mid, address: 0x300, length: 1 }))[0];
    }
    await call('run_frames', { machine_id: mid, frames: 100 });
    const pk = await call('peek', { machine_id: mid, address: 0x300, length: 1 });
    const lg = await call('peek', { machine_id: mid, address: 0x340, length: want.length });
    const n = hex(pk)[0], got = hex(lg).slice(0, n);
    check(`MCP load of a .bas (run false): every key of NEW and 20 lines, in order (${want.length} keys)`, !load.error && same(got, want), `${JSON.stringify(load).slice(0, 200)} ${firstDiff(got, want)}`);
  } finally { p.stdin.end(); p.kill(); }
}

process.exitCode = 1;   // until the end below says otherwise: a suite that stops early never passes
mcp().catch((e) => { fail++; console.log(`FAIL MCP load: ${e.stack}`); }).finally(() => {
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exitCode = fail ? 1 : 0;
});
