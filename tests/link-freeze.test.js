// Run: node tests/link-freeze.test.js
//
// The share-link format is FROZEN from 0.4.3 (AGENTS.md, "Formats are frozen"; docs/automation.md, "Share links"):
// every link and sealed object written in it keeps opening. (The formats before 0.4.3 were retired before 0.4.3 was
// released: tests/fixtures/old-links/ keeps a few of their links, which a page only recognises to say so.) This suite holds that, with golden links made once by tools/gen-link-fixtures.js and
// committed (tests/fixtures/links/l6v1-*.json, sealed2-*.json):
//  * the fixtures' bytes: each file's SHA-256 is written below; a fixture that changes fails here (a new format version
//    gets NEW fixtures beside these, never regenerated ones); the generator keeps every existing fixture, and writes
//    only into the folder it is given;
//  * each fixture opens to what it was made from, every header field checked against values written out here, and
//    its files against what they hold, worked out by hand (a tape's blocks, a disk's directory, a source's crc), then
//    run on a fresh machine without ROMs (or on the stand-in BASIC, tests/fixtures/basic-standin.js):
//      - l6v1-moment, sealed2-moment: a Dragon 64 whose fill filled the text screen with "A" and loops at $700C;
//      - l6v1-basic: a 3-line program (credit set) that lists as written, nothing typed; l6v1-typein: the same lines
//        waiting to be typed, nothing loaded;
//      - l6v1-postcard, sealed2-postcard: three lines LIZA answers one by one;
//      - l6v1-source: the fill's 9 lines, building to the crc; Run fills the screen;
//      - l6v1-tape, sealed2-tape: FILL.CAS on the built-in firmware (no steps: Run starts it), stick right, title and
//        notes; it fills the screen;
//      - l6v1-disk: an RS-DOS disk holding HELLO.BAS, on a CoCo's own ROMs with dos rsdos and RUN"HELLO";
//      - l6v1-cart: a Program Pak of the fill on a CoCo's built-in firmware: it fills the screen;
//  * the golden program card, tests/fixtures/cards/liza.json (a .json card on disk, not packed: LIZA's three builds as
//    variants): its bytes, its catalog, and which build each machine gets, read through cardFromJson from examples/.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const Emu = require('./load')();
const L = require('../js/media/link.js');
const { build } = require('./fixtures/basic-standin');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const DIR = path.join(__dirname, 'fixtures/links');
// the fixtures as committed: never change these, and never regenerate a fixture to match them
const GOLDEN = {
  'l6v1-moment.json': 'b5844f6f9b079022861c13ac0fd1f604cb413eb03259891cbe5c1562d5eb6abe',
  'sealed2-moment.json': '0153df6d76e51a1a79b0bfbbcdd105a4f7763d790af5462610af07c70267113b',
  'l6v1-basic.json': 'df187669796011827043d3eb7462e3814ec23ab79193eeaad5e82903726937e9',
  'l6v1-typein.json': '4b8400efe49df40fcf45939d7e6733044d66d0d5646787c2ae1c1243f8a5031a',
  'l6v1-postcard.json': '92b595d26a04a5535376ae0b7f6fa8efc3fe4de9b84c87dfa76ef375100a5e4d',
  'sealed2-postcard.json': 'fa1849aea5da9b921f42ac3dd0f249205d48c2ab8fef211f9cc25c6c4db7eca4',
  'l6v1-source.json': 'e5c0ee9f6daba604d94e04d140810713bd137894794722d5b9fadf817bdd822a',
  'l6v1-tape.json': 'a1315592899975d4405192c0ff4327b61e46b700a94afddcf53185a54c3ff491',
  'sealed2-tape.json': '9496d0966e2b5430f47103461b8b6227ea92e6797083d2f1288b0011ecf66a62',
  'l6v1-disk.json': '8be142842e00956d29053c16d5cc09a95f89ee32f619455ac669dc56dadd1cd8',
  'l6v1-cart.json': '2a25079bed06d68e9a23e6978901185b9fcc6c499a8c1383442effef72fbf8b0',
};
const CARDS = path.join(__dirname, 'fixtures/cards');
const GOLDEN_CARDS = { 'liza.json': '20afe8f98cc141e9f6da468f06e53cadff62e9d8dd5a84700b955593bea59316' };
const FILL = [0x8E, 0x04, 0x00, 0x86, 0x41, 0xA7, 0x80, 0x8C, 0x06, 0x00, 0x26, 0xF9, 0x20, 0xFE];
const LISTED = '10 REM GOLDEN\n20 FOR I=1 TO 3:PRINT "Hi";I:NEXT\n30 GOTO 20';
const CREDIT = 'Dragon User, June 1983, p. 34';
const POSTCARD = ['I MISS MY DRAGON', 'BECAUSE IT WAS MAGIC', 'YOU ARE A COMPUTER'];
const D64 = { cpu: '6809', ram: 64, ssc: 'none' };
const fixture = (name) => JSON.parse(fs.readFileSync(path.join(DIR, name), 'utf8'));
const fresh = (id = 'coco3') => { const s = new Emu.Session({ store: Emu.memoryStore() }); s.switchMachine(id, undefined, { menu: false }); return s; };
const text = (u8) => new TextDecoder().decode(u8);
const screenA = (s) => Array.from({ length: 0x200 }, (_, i) => s.readByte(0x400 + i)).every((b) => b === 0x41);
const json = (v) => JSON.stringify(v);
// a fixture -> { link, label, bytes }: a long link decoded, or a sealed object opened with its key
async function open(name) {
  const f = fixture(name);
  if (f.z) { const bytes = new Uint8Array(Buffer.from(f.z, 'base64url')); return { f, bytes, link: await L.decodeLink(bytes), label: null }; }
  const got = await L.openSealedLink(new Uint8Array(Buffer.from(f.sealed, 'base64url')), f.key);
  return { f, bytes: got.bytes, link: got.link, label: got.label, sealed: Buffer.from(f.sealed, 'base64url') };
}
// the header as written, with the files replaced by their names and sizes
const shape = (link) => JSON.parse(JSON.stringify(link, (k, v) => (ArrayBuffer.isView(v) ? `<${v.length}>` : v)));

(async () => {
  // ---- 1. the fixtures' bytes ----
  const names = fs.readdirSync(DIR).sort();
  check('the fixtures are the ones committed, no more and no fewer', json(names) === json(Object.keys(GOLDEN).sort()), names.join(' '));
  for (const [name, hash] of Object.entries(GOLDEN)) {
    const got = crypto.createHash('sha256').update(fs.readFileSync(path.join(DIR, name))).digest('hex');
    check(`${name}: its bytes are the committed ones`, got === hash, got);
  }
  // the generator never overwrites, and writes only where it is told (a temporary copy of the committed files)
  {
    const os = require('os'), cp = require('child_process');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-links-'));
    const hashOf = (dir, n) => crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, n))).digest('hex');
    try {
      for (const n of Object.keys(GOLDEN)) fs.copyFileSync(path.join(DIR, n), path.join(tmp, n));
      const out = cp.execFileSync(process.execPath, [path.join(__dirname, '../tools/gen-link-fixtures.js'), tmp], { encoding: 'utf8' });
      const kept = Object.keys(GOLDEN).filter((n) => new RegExp(`^${n.replace('.', '\\.')}: exists, kept`, 'm').test(out));
      check('tools/gen-link-fixtures.js refuses to overwrite: every existing fixture kept, bytes unchanged, nothing written', kept.length === Object.keys(GOLDEN).length
        && Object.entries(GOLDEN).every(([n, h]) => hashOf(tmp, n) === h) && !/written/.test(out), out.trim().replace(/\n/g, ' | '));
      const missing = 'l6v1-tape.json';
      fs.rmSync(path.join(tmp, missing));
      const out2 = cp.execFileSync(process.execPath, [path.join(__dirname, '../tools/gen-link-fixtures.js'), tmp], { encoding: 'utf8' });
      check('tools/gen-link-fixtures.js writes into the folder it is given: a fixture missing from the copy is written there, the rest kept',
        new RegExp(`^${missing.replace('.', '\\.')}: written`, 'm').test(out2) && fs.existsSync(path.join(tmp, missing))
        && Object.keys(GOLDEN).filter((n) => n !== missing).every((n) => new RegExp(`^${n.replace('.', '\\.')}: exists, kept`, 'm').test(out2)), out2.trim().replace(/\n/g, ' | '));
      check('... and the tracked fixtures were not touched', Object.entries(GOLDEN).every(([n, h]) => hashOf(DIR, n) === h));
    } catch (e) {
      check('tools/gen-link-fixtures.js runs', false, String(e.stderr || e.message).split('\n').slice(0, 3).join(' | '));
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }

  // ---- the page's one reader (Session.readLink) takes each, long or short, as what it holds ----
  {
    const WHAT = { moment: 'moment', basic: 'program', typein: 'program', postcard: 'postcard', source: 'source', tape: 'file', disk: 'file', cart: 'file' };
    for (const name of Object.keys(GOLDEN)) {
      const f = fixture(name), kind = name.replace(/^(l6v1|sealed2)-|\.json$/g, '');
      const s = fresh();
      let got;
      if (f.z) got = await s.readLink(`#z=${f.z}`);
      else {
        const st = new Emu.MemoryShortLinkStore();
        st.links.set('golden01', { machine: f.machine, sealed: new Uint8Array(Buffer.from(f.sealed, 'base64url')), png: null, deleteToken: 'x' });
        got = await s.readLink(`#l=golden01.${f.key}`, st);
      }
      check(`${name}: Session.readLink takes it as ${WHAT[kind]}, a ${f.z ? 'long' : 'short'} link`, got.what === WHAT[kind] && got.link.kind === (f.z ? 'long' : 'short') && (f.z || got.link.id === 'golden01'), `${got.what} ${JSON.stringify(got.link)}`);
    }
  }

  // ---- 2. each opens to what it was made from ----
  // the moment, long and short
  for (const name of ['l6v1-moment.json', 'sealed2-moment.json']) {
    const { f, bytes, link, label, sealed } = await open(name);
    check(`${name}: byte 0 = 6 (with its packed length and CRC-32), header v 1, a moment on a Dragon 64, built-in firmware`, bytes[0] === 6 && link.v === 1 && link.machine === 'dragon64' && link.firmware === 'builtin'
      && !!link.open.moment && link.open.moment.program === null && f.format.linkFormat === 6 && f.format.v === 1, json(f.format));
    if (sealed) check(`${name}: sealed version 2, label 1 (a moment), in the clear`, sealed[0] === 2 && sealed[1] === 1 && label === 1);
    const snap = link.open.moment.snapshot;
    check(`${name}: its snapshot is a Dragon 64's, its picture left out, its config the header's (no mameCompat, no hires: those stay in the snapshot)`, snap.format === 'cloadm-state' && snap.machine === 'dragon64'
      && snap.state.frame === null && json(link.config) === json({ cpu: '6809', ram: 64, ssc: 'none' }) && snap.config.hires === 'none', json(link.config));
    const s = fresh();
    s.openSnapshot(snap, { shared: true, link: { kind: sealed ? 'short' : 'long' } });
    const m = s.shownMachine;
    check(`${name}: a Dragon 64 without ROMs, the screen all "A", the 14 bytes at $7000`, m.id === 'dragon64' && !m.hasRom && screenA(s)
      && Array.from({ length: 14 }, (_, i) => s.readByte(0x7000 + i)).join() === FILL.join());
    s.runFrames(2);
    check(`${name}: it runs on in its last loop (BRA * at $700C)`, m.cpu.pc === 0x700C, m.cpu.pc.toString(16));
  }
  // the BASIC program and its type-in
  {
    const { link } = await open('l6v1-basic.json');
    check('l6v1-basic: header as written', json(shape(link)) === json({ v: 1, machine: 'dragon64', config: D64, firmware: 'roms', about: { credit: CREDIT },
      open: { start: { program: null, files: [{ name: 'GOLDEN.BAS', type: 'bas', data: `<${LISTED.length}>`, put: 'program' }], dos: null, cart: null, steps: ['RUN'], type: null, build: null } } }), json(shape(link)));
    check('l6v1-basic: the listing is the program as written; label 2', text(link.open.start.files[0].data) === LISTED && L.labelOf(link) === 2);
    const s = new Emu.Session({ store: Emu.memoryStore() });
    for (const [k, v] of Object.entries(build(Emu, 'dragon64'))) s.roms.put('dragon64', k, v, `${k}.rom`);
    s.switchMachine('mc10', undefined, { menu: false });
    const r = s.openSharedProgram({ machine: link.machine, config: link.config, text: LISTED, source: link.about.credit, typeIn: false });
    const rd = (a) => s.readByte(a), w = (a) => (rd(a) << 8) | rd(a + 1);
    check('l6v1-basic: on the stand-in BASIC, the program is in memory and lists as written', r.state === 'listed' && r.lines === 3 && s.shownMachine.id === 'dragon64'
      && Emu.listProgram(rd, w(0x19), 'dragon') === LISTED, json(r));
  }
  {
    const { link } = await open('l6v1-typein.json');
    check('l6v1-typein: header as written', json(shape(link)) === json({ v: 1, machine: 'dragon64', config: D64, firmware: 'roms', about: { credit: CREDIT },
      open: { start: { program: null, files: [], dos: null, cart: null, steps: [], type: { lines: LISTED.split('\n'), into: 'basic' }, build: null } } }), json(shape(link)));
    check('l6v1-typein: label 2', L.labelOf(link) === 2);
    const s = new Emu.Session({ store: Emu.memoryStore() });
    for (const [k, v] of Object.entries(build(Emu, 'dragon64'))) s.roms.put('dragon64', k, v, `${k}.rom`);
    s.switchMachine('mc10', undefined, { menu: false });
    const r = s.openSharedProgram({ machine: link.machine, config: link.config, text: link.open.start.type.lines.join('\n'), source: link.about.credit, typeIn: true }, { kind: 'long' });
    const rd = (a) => s.readByte(a), w = (a) => (rd(a) << 8) | rd(a + 1);
    check('l6v1-typein: on the stand-in BASIC nothing is loaded; its 3 lines wait to be typed', r.state === 'type-in' && r.lines === 3 && w(w(0x19)) === 0, json(r));
  }
  // the postcard, long and short
  for (const name of ['l6v1-postcard.json', 'sealed2-postcard.json']) {
    const { link, label, sealed } = await open(name);
    check(`${name}: header as written`, json(shape(link)) === json({ v: 1, machine: 'dragon64', config: D64, firmware: 'builtin',
      open: { start: { program: 'liza', files: [], dos: null, cart: null, steps: [], type: { lines: POSTCARD, into: 'liza' }, build: null } } }), json(shape(link)));
    if (sealed) check(`${name}: sealed version 2, label 3 (a postcard)`, sealed[0] === 2 && sealed[1] === 3 && label === 3);
    const s = fresh();
    const pc = { machine: link.machine, lines: link.open.start.type.lines };
    s.postcards.open(pc, { kind: 'long' }, fs.readFileSync(path.join(__dirname, '../examples', s.postcards.fileFor(pc.machine))));
    s.postcards.skip();
    for (let i = 0; i < 3000 && s.arrivedFromLink && s.arrivedFromLink.postcard.state !== 'done'; i++) s.runFrames(1);
    const screen = s.screenText().join('\n');
    check(`${name}: LIZA on a Dragon 64 answers each line, to the end`, s.arrivedFromLink.postcard.state === 'done' && POSTCARD.every((l) => screen.includes(`> ${l}`)), screen.replace(/\s+/g, ' ').slice(-100));
  }
  // the source
  {
    const { link } = await open('l6v1-source.json');
    const src = text(link.open.start.files[0].data);
    check('l6v1-source: fill.asm, 9 lines, for the Dragon 64\'s built-in firmware; label 4', link.firmware === 'builtin' && link.open.start.files[0].name === 'fill.asm'
      && link.open.start.files[0].put === 'assembler' && src.split('\n').length === 9 && L.labelOf(link) === 4);
    const built = Emu.assemble(src, '6809');
    check('l6v1-source: it builds to its crc here, the fill\'s 14 bytes at $7000', Emu.sourceCrc(built.segments, built.exec) === link.open.start.build.crc
      && built.exec === 0x7000 && Array.from(built.segments[0].data).join() === FILL.join(), String(link.open.start.build.crc));
    const s = fresh();
    const card = { machine: link.machine, config: link.config, name: 'fill.asm', source: src, crc: link.open.start.build.crc };
    const a = s.sources.open(card, { kind: 'long' });
    s.runFrames(3);
    check('l6v1-source: opened, nothing runs', a.state === 'ready' && !screenA(s));
    s.sources.run(card);
    s.runFrames(3);
    check('l6v1-source: Run fills the screen, the program in its last loop', screenA(s) && s.shownMachine.cpu.pc === 0x700C, s.shownMachine.cpu.pc.toString(16));
  }
  // the tape, long and short
  for (const name of ['l6v1-tape.json', 'sealed2-tape.json']) {
    const { link, label, sealed } = await open(name);
    const cas = link.open.start.files[0].data;
    check(`${name}: header as written`, json(shape(link)) === json({ v: 1, machine: 'dragon64', config: D64, firmware: 'builtin', about: { title: 'Fill', notes: 'It fills the screen with A, then waits.' },
      hints: { input: { stick: 'right' } }, open: { start: { program: null, files: [{ name: 'FILL.CAS', type: 'cas', data: `<${cas.length}>`, put: 'deck' }], dos: null, cart: null, steps: [], type: null, build: null } } }), json(shape(link)));
    if (sealed) check(`${name}: sealed version 2, label 5 (program files)`, sealed[0] === 2 && sealed[1] === 5 && label === 5);
    // the tape worked out by hand: a namefile block, one data block of 14 bytes, the end-of-file block, each after a
    // 128-byte $55 leader, with 5 bytes around its data ($3C, type, length, checksum, $55)
    const t = Emu.formats.identify('FILL.CAS', cas);
    check(`${name}: FILL.CAS holds one machine-code file FILL at $7000, the fill's 14 bytes`, cas.length === 3 * 128 + (5 + 15) + (5 + 14) + 5 && t.kind === 'cas' && t.files.length === 1
      && t.files[0].name === 'FILL' && t.files[0].fileType === 2 && t.files[0].load === 0x7000 && t.files[0].exec === 0x7000 && Array.from(t.files[0].data).join() === FILL.join(), String(cas.length));
    const s = fresh();
    await s.fileShares.open({ machine: link.machine, config: link.config, basic: 'builtin', name: 'FILL.CAS', type: 'cas', autorun: true, bytes: cas });
    s.runLink();
    s.runFrames(5);
    check(`${name}: on a fresh Dragon 64 without ROMs, Run loads it, runs it, and it fills the screen`, s.shownMachine.id === 'dragon64' && !s.shownMachine.hasRom && screenA(s) && s.shownMachine.cpu.pc === 0x700C, s.shownMachine.cpu.pc.toString(16));
  }
  // the disk
  {
    const { link } = await open('l6v1-disk.json');
    const dsk = link.open.start.files[0].data;
    check('l6v1-disk: header as written', json(shape(link)) === json({ v: 1, machine: 'coco', config: { cpu: '6809', ram: 64 }, firmware: 'roms',
      open: { start: { program: null, files: [{ name: 'HELLO.DSK', type: 'dsk', data: `<${dsk.length}>`, put: 'drive', drive: 0 }], dos: 'rsdos', cart: null, steps: ['RUN"HELLO"'], type: null, build: null } } }), json(shape(link)));
    // a 35-track RS-DOS disk (35 x 18 x 256 bytes) whose directory holds HELLO.BAS, an ASCII BASIC program
    const dir = Emu.readRsDos(dsk);
    check('l6v1-disk: a 35-track RS-DOS disk holding HELLO.BAS (ASCII BASIC) and nothing else; label 5', dsk.length === 35 * 18 * 256 && dir.length === 1 && dir[0].name === 'HELLO'
      && dir[0].ext === 'BAS' && dir[0].type === 'basic' && dir[0].ascii === true && text(dir[0].data) === '10 PRINT "HELLO"\r' && L.labelOf(link) === 5, json(dir.map((d) => [d.name, d.ext, d.type, d.ascii])));
  }
  // the cartridge
  {
    const { link } = await open('l6v1-cart.json');
    check('l6v1-cart: header as written', json(shape(link)) === json({ v: 1, machine: 'coco', config: { cpu: '6809', ram: 64 }, firmware: 'builtin',
      open: { start: { program: null, files: [{ name: 'FILL.ROM', type: 'rom', data: '<14>', put: 'cart' }], dos: null, cart: { board: 'auto' }, steps: [], type: null, build: null } } }), json(shape(link)));
    check('l6v1-cart: the Program Pak is the fill\'s 14 bytes; label 5', Array.from(link.open.start.files[0].data).join() === FILL.join() && L.labelOf(link) === 5);
    const s = fresh();
    await s.fileShares.open({ machine: link.machine, config: link.config, basic: 'builtin', name: 'FILL.ROM', type: 'rom', autorun: true, bytes: link.open.start.files[0].data });
    s.runFrames(10);
    check('l6v1-cart: on a fresh CoCo without ROMs the cartridge starts and fills the screen (looping at $C00C)', s.shownMachine.id === 'coco' && !s.shownMachine.hasRom && screenA(s)
      && s.shownMachine.cpu.pc === 0xC00C, s.shownMachine.cpu.pc.toString(16));
  }

  // the golden program card: LIZA's three builds, by machine
  {
    const names = fs.readdirSync(CARDS).sort();
    check('the golden program cards are the ones committed, no more and no fewer', json(names) === json(Object.keys(GOLDEN_CARDS)), names.join(' '));
    for (const [name, hash] of Object.entries(GOLDEN_CARDS)) {
      const got = crypto.createHash('sha256').update(fs.readFileSync(path.join(CARDS, name))).digest('hex');
      check(`cards/${name}: its bytes are the committed ones`, got === hash, got);
    }
    const text = fs.readFileSync(path.join(CARDS, 'liza.json'), 'utf8');
    const fromExamples = (n) => new Uint8Array(fs.readFileSync(path.join(__dirname, '../examples', n)));
    for (const [machine, config, variant, file, ram] of [['dragon64', {}, 0, 'liza.bin', undefined], ['coco3', { cpu: '6309' }, 0, 'liza.bin', undefined], ['dragon32', {}, 0, 'liza.bin', undefined],
      ['coco', {}, 0, 'liza.bin', undefined], ['mc10', {}, 1, 'liza6803-mc10.bin', 20], ['alice', {}, 2, 'liza6803-alice.bin', 20]]) {
      const r = await L.cardFromJson(text, fromExamples, { machine, config });
      const f = r.link.open.start.files[0];
      check(`cards/liza.json on the ${machine}${config.cpu ? ` (${config.cpu})` : ''}: variant ${variant + 1}, ${file} in memory, built-in firmware${ram ? `, ram ${ram}` : ''}`,
        r.variant === variant && f.name === file && f.put === 'memory' && f.type === 'bin' && r.link.firmware === 'builtin' && r.link.config.ram === ram
        && Buffer.from(f.data).equals(Buffer.from(fromExamples(file))) && r.link.open.start.steps.length === 0, `${r.variant} ${f.name}`);
    }
    const r = await L.cardFromJson(text, fromExamples, { machine: 'dragon64' });
    check('cards/liza.json: title LIZA with a description; catalog: in the menu, not shareable; keys translated', r.link.about.title === 'LIZA' && /ELIZA/.test(r.link.about.description)
      && json(r.catalog) === json({ menu: true, shareable: false }) && json(r.link.hints) === json({ input: { keys: 'translated' } }));
    check('cards/liza.json: the link a variant makes packs and opens to the same', (await L.decodeLink(await L.encodeLink(r.link))).open.start.files[0].name === 'liza.bin');
  }

  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL the suite threw:', e.stack); process.exitCode = 1; });
