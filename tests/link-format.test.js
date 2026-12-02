// Run: node tests/link-format.test.js
//
// The 0.4.3 link format (js/media/link.js; docs/automation.md, "Link format (0.4.3)"), in Node:
//  * every shape (a moment, a BASIC program, a type-in, a postcard, a source, a tape, a disk, a cartridge) makes bytes
//    and opens back to the same link; the bytes are laid out as the format says, unpacked here with Node's own zlib;
//    a link card (card.json and its files) gives the same bytes, and unpack -> pack -> unpack is the same card;
//  * strictness: an unknown key at every level, a wrong type or a value outside its list makes the link damaged;
//    a header v above the page's (and firmware "cloadm", and a snapshot newer than the page's) is "made by a newer
//    CLOADM"; byte 0 = 1 to 5 says "made before 0.4.3" and decodes nothing; 7 to 31 is newer; anything else damaged;
//  * the caps: packed, unpacked (an inflation bomb stops early), header, the blobs adding up, 7 files, the per-type
//    sizes; and the combination rules;
//  * the label each shape gets for a short link.
// Links refused here are built by hand (tests' own deflate of a JSON header), so the checks see what a damaged or
// hostile link would hold, not what the encoder would write.
const zlib = require('zlib');
const Emu = require('./load')();
const L = require('../js/media/link.js');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const rejects = async (p) => { try { await p; return null; } catch (e) { return e; } };
const enc = (s) => new TextEncoder().encode(s);
const eq = (a, b) => Buffer.from(a).equals(Buffer.from(b));
const clone = (v) => JSON.parse(JSON.stringify(v));

// a link's bytes built by hand: byte 0, the packed length and its CRC-32 (zlib's, the same ISO-HDLC CRC), then
// deflate-raw of [u32 LE H][header JSON][blobs]
const head = (byte0, packed) => { const h = Buffer.alloc(9); h[0] = byte0; h.writeUInt32LE(packed.length, 1); h.writeUInt32LE(zlib.crc32(packed), 5); return h; };
function raw(header, blobs = [], { byte0 = 6, headerText = null } = {}) {
  const json = Buffer.from(headerText !== null ? headerText : JSON.stringify(header));
  const u32 = Buffer.alloc(4); u32.writeUInt32LE(json.length);
  const packed = zlib.deflateRawSync(Buffer.concat([u32, json, ...blobs.map((b) => Buffer.from(b))]));
  return new Uint8Array(Buffer.concat([head(byte0, packed), packed]));
}
// the bytes unpacked here: { H, header, rest }
function unpack(bytes) {
  const box = zlib.inflateRawSync(Buffer.from(bytes.subarray(9)));
  const H = box.readUInt32LE(0);
  return { H, header: JSON.parse(box.subarray(4, 4 + H).toString('utf8')), rest: box.subarray(4 + H) };
}

const FILL = Uint8Array.from([0x8E, 0x04, 0x00, 0x86, 0x41, 0xA7, 0x80, 0x8C, 0x06, 0x00, 0x26, 0xF9, 0x20, 0xFE]);
const CAS = Emu.buildCas([{ name: 'FILL', type: 'binary', load: 0x7000, exec: 0x7000, data: FILL }], { family: 'dragon' });
const LISTING = '10 REM GOLDEN\n20 FOR I=1 TO 3:PRINT "Hi";I:NEXT\n30 GOTO 20';
const SOURCE = '        ORG     $7000\nSTART   LDX     #$0400\n        LDA     #$41\nLOOP    STA     ,X+\n        CMPX    #$0600\n        BNE     LOOP\nDONE    BRA     DONE\n        END     START\n';
const DSK = Emu.rsDosDisk([{ name: 'HELLO', ext: 'BAS', type: 'basic', ascii: true, data: enc('10 PRINT"HELLO"\r') }]);
const PAK = Uint8Array.from({ length: 2048 }, (_, i) => (i < 2 ? [0x20, 0xFE][i] : 0x12));

const D64 = { cpu: '6809', ram: 64, ssc: 'none' };
const start = (machine, config, firmware, s, extra = {}) => Object.assign({ v: 1, machine, config, firmware, open: L.startOpening(s) }, extra);
const SHAPES = {
  basic: () => start('dragon64', D64, 'roms', { files: [{ name: 'GOLDEN.BAS', type: 'bas', data: enc(LISTING), put: 'program' }], steps: ['RUN'] }, { about: { credit: 'Dragon User, June 1983, p. 34' } }),
  typein: () => start('dragon64', D64, 'roms', { type: { lines: LISTING.split('\n'), into: 'basic' } }),
  postcard: () => start('dragon64', D64, 'builtin', { program: 'liza', type: { lines: ['I MISS MY DRAGON', 'BECAUSE IT WAS MAGIC', 'YOU ARE A COMPUTER'], into: 'liza' } }),
  source: () => start('dragon64', D64, 'builtin', { files: [{ name: 'fill.asm', type: 'asm', data: enc(SOURCE), put: 'assembler' }], build: { crc: 0x12345678 } }),
  tape: () => start('dragon64', D64, 'roms', { files: [{ name: 'FILL.CAS', type: 'cas', data: CAS, put: 'deck' }], steps: ['CLOADM', 'EXEC'] },
    { about: { title: 'Fill', notes: 'It fills the screen with A.' }, hints: { input: { stick: 'right', fire: true }, display: { view: 'crt', phase: 2 }, fastLoad: true } }),
  disk: () => start('coco', { ram: 64, cpu: '6809' }, 'roms', { files: [{ name: 'GAMES.DSK', type: 'dsk', data: DSK, put: 'drive', drive: 0 }], dos: 'rsdos', steps: ['RUN"HELLO"'] }),
  cart: () => start('coco', { ram: 64 }, 'roms', { files: [{ name: 'PAK.ROM', type: 'rom', data: PAK, put: 'cart' }], cart: { board: 'auto' } }),
};
const LABELS = { basic: 2, typein: 2, postcard: 3, source: 4, tape: 5, disk: 5, cart: 5 };

(async () => {
  // a moment: a Dragon 64 on the built-in firmware that ran the fill
  const s = new Emu.Session({ store: Emu.memoryStore() });
  s.switchMachine('dragon64', undefined, { menu: false });
  s.inject([{ addr: 0x7000, data: FILL }], 0x7000);
  s.runFrames(5);
  const shared = await s.shareFile(new Date('2026-11-29T00:00:00Z'));
  SHAPES.moment = () => Object.assign({ v: 1, firmware: 'builtin' }, L.momentOpening(shared.moment.snap, null));
  // the Dragon 64's state holds Uint8Arrays only; other machines' and devices' hold other typed arrays, which a
  // moment carries the same way: these stand in for them (the state is the machine's own business)
  const PROBES = { u16: Uint16Array.of(1, 0xFFFF, 0x1234), i32: Int32Array.of(-5, 7), f64: Float64Array.of(0.5, -2.25), f32: Float32Array.of(1.5) };
  const withProbes = () => { const l = SHAPES.moment(); l.open.moment.snapshot.state = Object.assign({}, l.open.moment.snapshot.state, { probes: PROBES }); return l; };
  LABELS.moment = 1;
  // the moment's firmware is what its snapshot ran on: 'roms' exactly when every required BASIC socket names a ROM
  {
    const asRoms = Object.assign(SHAPES.moment(), { firmware: 'roms' });
    const e1 = await rejects(L.encodeLink(asRoms));
    check('a moment on the built-in firmware that says firmware \'roms\': no link is made', e1 instanceof L.LinkError && /firmware is roms/.test(e1.message), e1 && e1.message);
    const onRoms = SHAPES.moment(), snap = onRoms.open.moment.snapshot;
    snap.roms = Object.fromEntries(Emu.profiles.dragon64.roms.filter((r) => r.required).map((r) => [r.id, '12345678']));
    const e2 = await rejects(L.encodeLink(onRoms));
    check('a moment whose snapshot names the required ROMs but says firmware \'builtin\': no link is made', e2 instanceof L.LinkError && /firmware is builtin/.test(e2.message), e2 && e2.message);
    onRoms.firmware = 'roms';
    check('... and with firmware \'roms\' it is made', (await rejects(L.encodeLink(onRoms))) === null);
    // an OPTIONAL socket filled (the Dragon 64's 64K-mode BASIC) and no required one: that is not the model's own BASIC
    // running, so the firmware is 'builtin', and 'roms' is refused
    const optional = SHAPES.moment(), osnap = optional.open.moment.snapshot;
    const opt = Emu.profiles.dragon64.roms.filter((r) => !r.required);
    osnap.roms = Object.fromEntries(opt.map((r) => [r.id, '12345678']));
    check('a moment whose snapshot names only an optional ROM (no required one) is made with firmware \'builtin\'', opt.length > 0 && (await rejects(L.encodeLink(optional))) === null);
    const e3 = await rejects(L.encodeLink(Object.assign({}, optional, { firmware: 'roms' })));
    check('... and refused with firmware \'roms\' (it didn\'t run on the model\'s ROMs)', e3 instanceof L.LinkError && /firmware is roms/.test(e3.message), e3 && e3.message);
  }

  // ---------------- every shape: bytes and back ----------------
  for (const [name, make] of Object.entries(SHAPES)) {
    const link = make();
    const bytes = await L.encodeLink(link);
    const back = await L.decodeLink(bytes);
    const u = unpack(bytes);
    const P = Buffer.from(bytes).readUInt32LE(1);
    check(`${name}: byte 0 is 6, then the packed length and its CRC-32 (as zlib computes it)`, bytes[0] === 6 && P === bytes.length - 9
      && Buffer.from(bytes).readUInt32LE(5) === zlib.crc32(Buffer.from(bytes.subarray(9))), `P ${P}`);
    check(`${name}: the header's length its u32, the blobs its lengths, adding up to the rest`, u.header.v === 1
      && u.header.blobs.reduce((n, b) => n + b, 0) === u.rest.length, `${bytes.length} bytes, H ${u.H}, blobs ${JSON.stringify(u.header.blobs).slice(0, 60)}`);
    check(`${name}: the header holds no byte array, only {"$b"} references`, !/"\$typed"|"b64"/.test(JSON.stringify(u.header)));
    check(`${name}: it opens to the same link (every key and value; byte arrays by type and length here, by content below)`, canon(back) === canon(link), canon(back).slice(0, 100));
    if (back.open.start) {
      const f0 = link.open.start.files, f1 = back.open.start.files;
      check(`${name}: every file's bytes come back`, f0.length === f1.length && f0.every((f, i) => eq(f.data, f1[i].data) && f1[i].data instanceof Uint8Array && f.name === f1[i].name));
      check(`${name}: the file blobs are, in order, the files' bytes`, eq(u.rest, Buffer.concat(f0.map((f) => Buffer.from(f.data)))));
    }
    check(`${name}: its short-link label is ${LABELS[name]}`, L.labelOf(back) === LABELS[name] && L.labelOf(link) === LABELS[name], String(L.labelOf(back)));
    // the card, both ways
    const card = await L.cardFromLink(back);
    const again = await L.encodeLink(await L.linkFromCard(card));
    const card2 = await L.cardFromLink(await L.decodeLink(again));
    check(`${name}: pack -> unpack -> pack gives the same bytes, and the card comes back the same`, eq(bytes, again)
      && JSON.stringify(card.card) === JSON.stringify(card2.card) && [...card.files.keys()].join() === [...card2.files.keys()].join(), JSON.stringify(card.card).slice(0, 120));
  }
  // a link as text, keys sorted, each byte array as its type and length
  function canon(v) {
    if (ArrayBuffer.isView(v)) return `"<${v.constructor.name} ${v.byteLength}>"`;
    if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
    if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
    return JSON.stringify(v === undefined ? null : v);
  }

  // the moment in detail: its typed arrays come back as the same types and bytes, its picture is left out
  {
    const link = withProbes();
    const back = await L.decodeLink(await L.encodeLink(link));
    const a = link.open.moment.snapshot.state, b = back.open.moment.snapshot.state;
    const arrays = [];
    (function walk(x, y, at) {
      if (ArrayBuffer.isView(x)) { arrays.push([at, x, y]); return; }
      if (x && typeof x === 'object') for (const k of Object.keys(x)) walk(x[k], y && y[k], `${at}.${k}`);
    })(a, b, 'state');
    check('moment: every typed array in its state comes back with its type and bytes (memory and the four probes)', arrays.length === 5 && arrays.every(([, x, y]) => y && y.constructor === x.constructor && eq(new Uint8Array(x.buffer, x.byteOffset, x.byteLength), new Uint8Array(y.buffer, y.byteOffset, y.byteLength))),
      `${arrays.length} arrays: ${[...new Set(arrays.map(([, x]) => x.constructor.name))].join(', ')}`);
    check('moment: no picture (state.frame null); the header config is the snapshot\'s without mameCompat and hires, which stay in the snapshot', b.frame === null
      && !('mameCompat' in back.config) && !('hires' in back.config) && back.open.moment.snapshot.config.hires === 'none'
      && JSON.stringify(back.config) === JSON.stringify(Object.fromEntries(Object.entries(shared.moment.snap.config).filter(([k]) => k !== 'mameCompat' && k !== 'hires'))), JSON.stringify(back.config));
    const u = unpack(await L.encodeLink(link));
    const pr = u.header.open.moment.snapshot.state.probes, mem = u.header.open.moment.snapshot.state.memory;
    check('moment: non-Uint8Array blobs say what they are ("as"), Uint8Array ones don\'t', pr.u16.as === 'Uint16Array' && pr.i32.as === 'Int32Array' && pr.f64.as === 'Float64Array' && pr.f32.as === 'Float32Array'
      && Object.keys(mem).join() === '$b' && !/"as":"Uint8Array"/.test(JSON.stringify(u.header)), JSON.stringify(pr));
    // a non-finite number in the state travels as {"$num"}
    const inf = SHAPES.moment();
    inf.open.moment.snapshot.state = Object.assign({}, inf.open.moment.snapshot.state, { probe: Infinity, probe2: -Infinity });
    const ib = await L.decodeLink(await L.encodeLink(inf));
    check('moment: Infinity and -Infinity in the state come back', ib.open.moment.snapshot.state.probe === Infinity && ib.open.moment.snapshot.state.probe2 === -Infinity);
    // (frozen: the names a moment may carry. Each is the catalog.id of one card in the programs index, which is how a
    // page finds the program it starts again; tests/program-index.test.js holds every frozen id to its card)
    check('the moment programs are LIZA and the games (Session.momentProgramId\'s): the cards that run liza or game', JSON.stringify(L.LINK_MOMENT_PROGRAMS) === JSON.stringify(['liza', '2048', 'minesweeper'])
      && JSON.stringify(Emu.PROGRAM_INDEX.filter((e) => e.runs === 'liza' || e.runs === 'game').map((e) => e.id).sort()) === JSON.stringify([...L.LINK_MOMENT_PROGRAMS].sort())
      && L.LINK_MOMENT_PROGRAMS.every((p) => Emu.Session.momentProgramId(p) === p) && Emu.Session.momentProgramId('demo') === null && Emu.Session.momentProgramId('tetris') === null);
  }

  // ---------------- what byte 0 says ----------------
  const good = await L.encodeLink(SHAPES.tape());
  for (const b of [1, 2, 3, 4, 5]) {
    const x = Uint8Array.from(good); x[0] = b;
    const e = await rejects(L.decodeLink(x));
    check(`byte 0 = ${b} (before 0.4.3): "made by an older CLOADM, before 0.4.3 … ask the sender for a new one"`, e instanceof L.LinkError && e.reason === 'old' && e.message === L.LINK_OLD_TEXT
      && /before 0\.4\.3/.test(e.message) && /Ask the sender for a new one/.test(e.message), e && e.message);
  }
  // an old link's real bytes (the committed 0.4.2-era fixtures) say the same, and nothing of them is decoded
  for (const f of ['z1-moment.json', 'z2-program.json', 'z3-postcard.json', 'z4-source.json', 'z5-file.json']) {
    const z = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'fixtures/old-links', f), 'utf8')).z;
    const e = await rejects(L.decodeLink(new Uint8Array(Buffer.from(z, 'base64url'))));
    check(`${f}: an old link is recognised as made before 0.4.3`, e && e.reason === 'old', e && e.message);
  }
  for (const [b, reason] of [[7, 'newer'], [31, 'newer'], [0, 'damaged'], [32, 'damaged'], [255, 'damaged']]) {
    const x = Uint8Array.from(good); x[0] = b;
    const e = await rejects(L.decodeLink(x));
    check(`byte 0 = ${b}: ${reason}`, e instanceof L.LinkError && e.reason === reason && (reason !== 'newer' || /newer CLOADM/.test(e.message)), e && e.message);
  }
  check('none: damaged; byte 0 alone: cut short', (await rejects(L.decodeLink(Uint8Array.of(6)))).reason === 'truncated' && (await rejects(L.decodeLink(new Uint8Array(0)))).reason === 'damaged');

  // ---------------- cut short on the way, or corrupted ----------------
  // A long link opened from another app may arrive cut (iOS cuts a URL opened from outside Safari to 2,047 characters,
  // silently). Every cut is refused as 'truncated', before anything is inflated, saying how much arrived of how much.
  {
    const fs = require('fs'), path = require('path');
    const fx = (n) => new Uint8Array(Buffer.from(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/links', n), 'utf8')).z, 'base64url'));
    const cutOK = (e, got, of) => e instanceof L.LinkError && e.reason === 'truncated' && /was cut short/.test(e.message) && /ask the sender for a short link/.test(e.message)
      && e.message.includes(`got ${got}`) && (of === null ? !/ of \d/.test(e.message) : e.message.includes(`of ${of} characters`));
    for (const name of ['l6v1-tape.json', 'l6v1-moment.json', 'l6v1-basic.json', 'l6v1-disk.json']) {
      const bytes = fx(name), u = unpack(bytes), H = u.H, total = L.linkChars(bytes.length);
      const bad = [];
      // every length short of the whole: right after byte 0, inside the length and CRC, inside the packed header, in each blob
      for (let n = 1; n < bytes.length; n++) {
        const e = await rejects(L.decodeLink(bytes.subarray(0, n)));
        if (!cutOK(e, L.linkChars(n), n < 5 ? null : total)) bad.push(`${n}: ${e && e.message}`);
      }
      check(`${name}: cut at every one of its ${bytes.length - 1} shorter lengths, each refused as cut short, naming got N of ${total}`, !bad.length, bad.slice(0, 2).join(' | '));
      check(`${name}: (its packed header is ${H} bytes unpacked and its blobs ${u.header.blobs.length}, so the cuts fell inside each)`, H > 0);
    }
    // the TEXT cut at every length, as it arrives in a fragment (a 4k+1 cut leaves a character base64url never ends
    // with): through decodeLinkText each says exactly how many characters came, and of how many
    for (const name of ['l6v1-tape.json', 'l6v1-moment.json']) {
      const z = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/links', name), 'utf8')).z;
      const bad = [];
      let fourK1 = 0;
      for (let n = 1; n < z.length; n++) {
        const e = await rejects(L.decodeLinkText(z.slice(0, n)));
        if (n % 4 === 1) fourK1++;
        // M is known once bytes 1-4 have arrived: 5 bytes, 7 characters (5 x 8 / 6, rounded up)
        if (!cutOK(e, n, n < 7 ? null : z.length)) bad.push(`${n}: ${e && e.message}`);
      }
      check(`${name}: its #z= text cut at every one of its ${z.length - 1} shorter lengths (${fourK1} of them 4k+1): "got <characters> of ${z.length}" each`, !bad.length, bad.slice(0, 2).join(' | '));
      check(`${name}: the whole text opens through decodeLinkText`, (await L.decodeLinkText(z)).v === 1);
    }
    check('decodeLinkText: text that is not base64url is damaged, not cut', (await rejects(L.decodeLinkText('Bg+/'))).reason === 'damaged' && (await rejects(L.decodeLinkText(null))).reason === 'damaged');
    // the fragment cut where iOS cuts it: the whole URL at 2,047 characters
    const BASE = 'https://cloadm.dev/play/#z=';
    const big = Object.assign(SHAPES.tape(), { open: L.startOpening({ files: [{ name: 'N.CAS', type: 'cas', data: new Uint8Array(require('crypto').randomBytes(3000)), put: 'deck' }] }) });
    const bigBytes = await L.encodeLink(big), url = BASE + Buffer.from(bigBytes).toString('base64url');
    // (with this page's address the fragment is then 2,020 characters, a multiple of four; a longer or shorter address
    // leaves 1, 2 or 3 over: each is cut here too)
    const seen = new Set();
    for (const cutAt of [2047, 2048, 2049, 2050]) {
      const z = url.slice(0, cutAt).slice(BASE.length);
      seen.add(z.length % 4);
      const ez = await rejects(L.decodeLinkText(z));
      check(`a ${url.length}-character link cut to ${cutAt} characters${cutAt === 2047 ? ' (as iOS cuts one opened from another app)' : ''}: its fragment ${z.length} characters (${z.length % 4} past a group of four), refused as cut short, got ${z.length} of ${url.length - BASE.length}`,
        ez && ez.reason === 'truncated' && ez.message.includes(`got ${z.length} of ${url.length - BASE.length} characters`), ez && ez.message);
    }
    check('(those cuts left 0, 1, 2 and 3 characters past a group of four)', seen.size === 4);
    // the same characters dropped from the middle are not a cut: the CRC refuses it as corrupted
    const flip = Uint8Array.from(fx('l6v1-tape.json')); flip[flip.length >> 1] ^= 0x10;
    const ef = await rejects(L.decodeLink(flip));
    check('one flipped byte in the packed bytes: refused as damaged (its CRC-32), not as cut short', ef && ef.reason === 'damaged' && /CRC-32/.test(ef.detail) && !/cut short/.test(ef.message), ef && ef.detail);
    const flipLen = Uint8Array.from(fx('l6v1-tape.json')); flipLen[1] ^= 1;
    const el = await rejects(L.decodeLink(flipLen));
    check('the length field changed: refused (cut short or damaged, never decoded)', el && ['truncated', 'damaged'].includes(el.reason), el && el.reason);
    const longer = new Uint8Array([...fx('l6v1-tape.json'), 0]);
    const eg = await rejects(L.decodeLink(longer));
    check('a byte more than its length: damaged', eg && eg.reason === 'damaged' && /longer than its length/.test(eg.detail), eg && eg.detail);
    const crc = Uint8Array.from(fx('l6v1-tape.json')); crc[6] ^= 0x80;
    check('the CRC field changed: damaged', (await rejects(L.decodeLink(crc))).reason === 'damaged');
    check('LINK_CUT_TEXT names the truncation and the remedy', L.LINK_CUT_TEXT(2020, 2700) === 'This link was cut short (got 2020 of 2700 characters). Links this long can be shortened by the app they were sent through: ask the sender for a short link.');
  }

  // ---------------- strictness: a header built by hand, each part wrong ----------------
  const base = unpack(good);
  const blobs = [CAS];
  const opens = async (h, bl = blobs, opts) => { try { return await L.decodeLink(raw(h, bl, opts)); } catch (e) { return e; } };
  check('(the hand-built header opens as it is)', !((await opens(base.header)) instanceof Error));
  const damaged = async (what, mutate, bl = blobs) => {
    const h = clone(base.header); mutate(h);
    const e = await opens(h, bl);
    check(`damaged: ${what}`, e instanceof L.LinkError && e.reason === 'damaged' && e.message === L.LINK_DAMAGED_TEXT, e instanceof Error ? e.detail : 'it opened');
  };
  const st = (h) => h.open.start;
  // unknown keys, at every level
  await damaged('an unknown key in the header', (h) => { h.extra = 1; });
  await damaged('an unknown key in about', (h) => { h.about.subtitle = 'x'; });
  await damaged('an unknown key in hints', (h) => { h.hints.speed = 2; });
  await damaged('an unknown key in hints.display', (h) => { h.hints.display.glow = 50; });
  await damaged('an unknown key in hints.input', (h) => { h.hints.input.port = 1; });
  await damaged('an unknown key in open', (h) => { h.open.extra = {}; });
  await damaged('an unknown key in start', (h) => { st(h).url = 'https://example.com/x.cas'; });
  await damaged('an unknown key in a file', (h) => { st(h).files[0].url = 'https://example.com/'; });
  await damaged('an unknown key in a blob reference', (h) => { st(h).files[0].data.x = 1; });
  await damaged('"as" on a file\'s blob', (h) => { st(h).files[0].data.as = 'Uint16Array'; });
  await damaged('an option the model doesn\'t have (becker on a Dragon 64)', (h) => { h.config.becker = true; });
  await damaged('mameCompat in the config', (h) => { h.config.mameCompat = false; });
  await damaged('hires in the config (a device in a joystick port: a link never sets it)', (h) => { h.config.hires = 'none'; });
  await damaged('hires in the config, a real interface', (h) => { h.config.hires = 'tandy-right'; });
  // missing keys
  for (const k of ['v', 'machine', 'config', 'firmware', 'open', 'blobs']) await damaged(`no ${k}`, (h) => { delete h[k]; });
  for (const k of ['program', 'files', 'dos', 'cart', 'steps', 'type', 'build']) await damaged(`start without ${k}`, (h) => { delete st(h)[k]; });
  // wrong types and values outside their lists
  for (const [what, m] of [
    ['v 0', (h) => { h.v = 0; }], ['v "1"', (h) => { h.v = '1'; }], ['v 1.5', (h) => { h.v = 1.5; }], ['a machine CLOADM lacks', (h) => { h.machine = 'zx81'; }], ['machine "__proto__"', (h) => { h.machine = '__proto__'; }],
    ['ram 48', (h) => { h.config.ram = 48; }], ['ram "64"', (h) => { h.config.ram = '64'; }], ['config an array', (h) => { h.config = []; }], ['config null', (h) => { h.config = null; }],
    ['firmware "rom"', (h) => { h.firmware = 'rom'; }], ['firmware null', (h) => { h.firmware = null; }],
    ['about empty', (h) => { h.about = {}; }], ['a title of 61 characters', (h) => { h.about.title = 'T'.repeat(61); }], ['an empty title', (h) => { h.about.title = ''; }],
    ['notes of 281 characters', (h) => { h.about.notes = 'n'.repeat(281); }], ['a credit of 81 characters', (h) => { h.about.credit = 'c'.repeat(81); }],
    ['notes with a newline', (h) => { h.about.notes = 'a\nb'; }], ['notes with a letter outside ASCII', (h) => { h.about.notes = 'é'; }], ['a title that is a number', (h) => { h.about.title = 5; }],
    ['hints empty', (h) => { h.hints = {}; }], ['view "tv"', (h) => { h.hints.display.view = 'tv'; }], ['phase 3', (h) => { h.hints.display.phase = 3; }], ['phase "2"', (h) => { h.hints.display.phase = '2'; }],
    ['stick "up"', (h) => { h.hints.input.stick = 'up'; }], ['fire 1', (h) => { h.hints.input.fire = 1; }], ['keys "qwerty"', (h) => { h.hints.input.keys = 'qwerty'; }], ['fastLoad "yes"', (h) => { h.hints.fastLoad = 'yes'; }],
    ['open with both start and moment', (h) => { h.open.moment = {}; }], ['open empty', (h) => { h.open = {}; }],
    ['program "2048" (only LIZA is bundled for a start)', (h) => { st(h).program = '2048'; }], ['files not a list', (h) => { st(h).files = {}; }],
    ['a file type "wav"', (h) => { st(h).files[0].type = 'wav'; }], ['a tape put in a drive', (h) => { st(h).files[0].put = 'drive'; st(h).files[0].drive = 0; }],
    ['a tape with a drive number', (h) => { st(h).files[0].drive = 0; }], ['a file name with /', (h) => { st(h).files[0].name = 'a/b.cas'; }], ['a file name of 65 characters', (h) => { st(h).files[0].name = 'x'.repeat(65); }],
    ['a file name ".."', (h) => { st(h).files[0].name = '..'; }], ['a file name with a control code', (h) => { st(h).files[0].name = 'A\u0001.CAS'; }],
    ['dos "nitros9"', (h) => { st(h).dos = 'nitros9'; }], ['steps not a list', (h) => { st(h).steps = 'CLOADM'; }], ['a step in lower case', (h) => { st(h).steps = ['cloadm']; }],
    ['a step that is a program line', (h) => { st(h).steps = ['10 POKE 65497,0']; }], ['type with no lines', (h) => { st(h).steps = []; st(h).type = { lines: [], into: 'basic' }; }],
    ['type into "kbd"', (h) => { st(h).steps = []; st(h).type = { lines: ['10 END'], into: 'kbd' }; }], ['a crc of -1', (h) => { st(h).build = { crc: -1 }; }],
    ['blobs not a list', (h) => { h.blobs = 5; }], ['a blob length of -1', (h) => { h.blobs = [-1]; }],
    ['a blob reference past the blobs', (h) => { st(h).files[0].data = { $b: 1 }; }], ['a blob reference that is a string', (h) => { st(h).files[0].data = { $b: '0' }; }],
    ['a file\'s data that is not a blob', (h) => { st(h).files[0].data = 'FILL.CAS'; }],
    ['a blob reference in about', (h) => { h.about.title = { $b: 0 }; }], ['a {"$num"} in the config', (h) => { h.config.ram = { $num: 'Infinity' }; }]]) await damaged(what, m);
  // blobs: unused, used twice, and not adding up
  await damaged('a blob nothing uses', (h) => { h.blobs = [CAS.length, 3]; }, [CAS, Uint8Array.of(1, 2, 3)]);
  await damaged('one blob used by two files (a tape and a disk, each in its own place)', (h) => { st(h).files.push({ name: 'B.DSK', type: 'dsk', data: { $b: 0 }, put: 'drive', drive: 0 }); });
  await damaged('blob lengths adding up to less than the rest', (h) => { h.blobs = [CAS.length - 1]; });
  await damaged('blob lengths adding up to more than the rest', (h) => { h.blobs = [CAS.length + 1]; });
  await damaged('blob lengths adding up, but the rest is one byte longer', (h) => {}, [CAS, Uint8Array.of(0)]);
  // the header itself
  {
    const e1 = await opens(null, [], { headerText: '{"v":1,' });
    const e2 = await opens(null, [], { headerText: '[1,2]' });
    const bad8 = Buffer.concat([Buffer.from('{"v":1,"x":"'), Buffer.from([0xC3, 0x28]), Buffer.from('"}')]);
    const e3 = await opens(null, [], { headerText: bad8 });
    check('damaged: a header that is not JSON, not an object, or not UTF-8', [e1, e2, e3].every((e) => e instanceof L.LinkError && e.reason === 'damaged'), [e1, e2, e3].map((e) => e && e.detail).join(' | '));
    const junk = Buffer.from([0xFF, 0x13, 0x77, 1, 2, 3]);
    const noise = new Uint8Array(Buffer.concat([head(6, junk), junk]));
    check('damaged: bytes that are not deflate-raw (their length and CRC right)', (await rejects(L.decodeLink(noise))).reason === 'damaged');
    const small = zlib.deflateRawSync(Buffer.from([1, 0]));
    const tooSmall = new Uint8Array(Buffer.concat([head(6, small), small]));
    check('damaged: a container too small for its header length', (await rejects(L.decodeLink(tooSmall))).reason === 'damaged');
  }

  // ---------------- newer ----------------
  {
    const newer = async (what, mutate) => {
      const h = clone(base.header); mutate(h);
      const e = await opens(h);
      check(`newer: ${what}`, e instanceof L.LinkError && e.reason === 'newer' && /newer CLOADM/.test(e.message) && e.message.endsWith(': reload the page, or update the command-line tool or plugin.'), e && e.message);
    };
    await newer('header v 2 (with a key this page doesn\'t know: a newer header is not judged by this page\'s rules)', (h) => { h.v = 2; h.later = { anything: true }; });
    await newer('header v 99', (h) => { h.v = 99; });
    // a newer header is judged before its blobs: it may lay them out in a way this page doesn't know
    for (const [what, hdr, bl] of [['v 2 with no blobs key at all', { v: 2, anything: 1 }, [CAS]], ['v 2 whose blob lengths don\'t add up', { v: 2, blobs: [1] }, [CAS]],
      ['v 2 with blobs that are not a list', { v: 2, blobs: 'x' }, []]]) {
      const e = await opens(hdr, bl);
      check(`newer: ${what} (checked before the blobs)`, e instanceof L.LinkError && e.reason === 'newer', e && `${e.reason}: ${e.detail}`);
    }
    await newer('firmware "cloadm" (CLOADM\'s own BASIC, reserved)', (h) => { h.firmware = 'cloadm'; });
    const m = clone(unpack(await L.encodeLink(SHAPES.moment())));
    m.header.open.moment.snapshot.version = Emu.SNAPSHOT_VERSION + 1;
    const mb = await L.encodeLink(SHAPES.moment());
    const e = await rejects(L.decodeLink(raw(m.header, [m.rest])));
    check('newer: a moment whose snapshot is newer than this page\'s', e && e.reason === 'newer' && /snapshot version/.test(e.message), e && e.message);
    check('(the moment\'s rest is one run of its blobs)', unpack(mb).rest.length === m.header.blobs.reduce((n, b) => n + b, 0));
  }

  // ---------------- the moment's rules ----------------
  {
    const m = unpack(await L.encodeLink(withProbes()));
    const mom = async (what, mutate, reason = 'damaged') => {
      const h = clone(m.header); mutate(h);
      const e = await rejects(L.decodeLink(raw(h, [m.rest])));
      check(`moment ${reason}: ${what}`, e instanceof L.LinkError && e.reason === reason, e ? e.detail : 'it opened');
    };
    const sn = (h) => h.open.moment.snapshot;
    await mom('an unknown key in the moment', (h) => { h.open.moment.at = 1; });
    await mom('an unknown key in the snapshot (name: the file\'s, never the link\'s)', (h) => { sn(h).name = 'Dragon 64'; });
    await mom('the snapshot of another machine', (h) => { sn(h).machine = 'dragon32'; });
    await mom('a header config other than the snapshot\'s', (h) => { h.config.cpu = '6309'; });
    await mom('mameCompat on in the snapshot', (h) => { sn(h).config.mameCompat = true; });
    await mom('a snapshot config value the model doesn\'t take', (h) => { sn(h).config.ram = 48; });
    await mom('a moment of a program this page doesn\'t bundle', (h) => { h.open.moment.program = 'zaxxon'; });
    await mom('not a CLOADM snapshot', (h) => { sn(h).format = 'cloadm-snapshot'; });
    await mom('snapshot version 0', (h) => { sn(h).version = 0; });
    await mom('a ROM CRC that is not a string', (h) => { sn(h).roms = { basic: 1 }; });
    await mom('"as" naming no typed array', (h) => { sn(h).state.probes.u16.as = 'BigInt64Array'; });
    await mom('"as": "Uint8Array" (written only without "as")', (h) => { sn(h).state.memory.as = 'Uint8Array'; });
    await mom('"as" whose blob is not a whole number of its elements', (h) => { sn(h).state.probes.f64.as = 'Float32Array'; sn(h).state.probes.u16.as = 'Uint32Array'; });
    await mom('an unknown key beside "$b"', (h) => { sn(h).state.memory.o = 0; });
    await mom('one blob used twice inside the state', (h) => { sn(h).state.again = clone(sn(h).state.memory); });
    await mom('a $num that is not a non-finite number', (h) => { sn(h).state.probe = { $num: '5' }; });
    await mom('a moment marked as a start', (h) => { h.open = { start: h.open.moment }; });
  }

  // ---------------- the caps ----------------
  {
    const rnd = (n) => new Uint8Array(require('crypto').randomBytes(n));   // noise: it does not compress
    // packed over LINK_MAX: noise does not compress
    const noisy = rnd(L.LINK_MAX + 1024);
    const h = clone(base.header); h.open.start.files[0].name = 'BIG.CAS'; h.blobs = [noisy.length];
    const big = raw(h, [noisy]);
    check(`(the noise link is over ${L.LINK_MAX} packed)`, big.length - 1 > L.LINK_MAX, String(big.length));
    const e1 = await rejects(L.decodeLink(big));
    check('a link packed over 512 KB: damaged, before it is unpacked (by its length field)', e1 && e1.reason === 'damaged' && /longer than a link can be/.test(e1.detail), e1 && e1.detail);
    const e2 = await rejects(L.encodeLink(Object.assign(SHAPES.tape(), { open: L.startOpening({ files: [{ name: 'BIG.BIN', type: 'bin', data: rnd(0x20000), put: 'memory' }, { name: 'BIG.CAS', type: 'cas', data: rnd(600000), put: 'deck' }] }) })));
    check('making a link over 512 KB packed: refused as too long ("big")', e2 && e2.reason === 'big' && e2.detail === 'packed', e2 && e2.message);
    // an inflation bomb: 9 MB of zeros packs to a few KB, and is stopped at 8 MB
    const bombH = clone(base.header); bombH.blobs = [9 << 20];
    const t0 = Date.now();
    const bomb = raw(bombH, [new Uint8Array(9 << 20)]);
    const e3 = await rejects(L.decodeLink(bomb));
    check(`an inflation bomb (${bomb.length} bytes packed, 9 MB unpacked): damaged, stopped at 8 MB`, e3 && e3.reason === 'damaged' && /unpacks to over 8 MB/.test(e3.detail), `${e3 && e3.detail}, ${Date.now() - t0} ms`);
    // the header over 16 KB (notes can't be that long, so a long unknown key stands in: the length is checked first)
    const longH = clone(base.header); longH.pad = 'x'.repeat(L.HEADER_MAX);
    const e4 = await rejects(L.decodeLink(raw(longH, blobs)));
    check('a header over 16 KB: damaged (its length is checked before it is parsed)', e4 && e4.reason === 'damaged' && /header is over/.test(e4.detail), e4 && e4.detail);
    // 7 files
    const seven = Array.from({ length: 7 }, (_, i) => ({ name: `D${i}.DSK`, type: 'dsk', data: DSK, put: 'drive', drive: i }));
    const e5 = await rejects(L.encodeLink(start('coco', {}, 'roms', { files: seven, dos: 'rsdos' })));
    check('7 files: refused', e5 && e5.reason === 'invalid' && /at most 6/.test(e5.detail), e5 && e5.detail);
    const sevenH = clone(base.header); sevenH.open.start.files = Array.from({ length: 7 }, (_, i) => ({ name: `F${i}.CAS`, type: 'cas', data: { $b: i }, put: 'deck' })); sevenH.blobs = Array(7).fill(CAS.length);
    const e6 = await rejects(L.decodeLink(raw(sevenH, Array(7).fill(CAS))));
    check('a link of 7 files: damaged', e6 && e6.reason === 'damaged', e6 && e6.detail);
    // per-type sizes
    for (const [what, f] of [['a disk over 737,536 bytes', { name: 'BIG.DSK', type: 'dsk', data: new Uint8Array(737280 + 257), put: 'drive', drive: 0 }],
      ['a cartridge over 128K', { name: 'BIG.ROM', type: 'rom', data: new Uint8Array(0x20001), put: 'cart' }], ['an empty tape', { name: 'E.CAS', type: 'cas', data: new Uint8Array(0), put: 'deck' }],
      ['a listing that isn\'t one (an unnumbered line)', { name: 'P.BAS', type: 'bas', data: enc('10 PRINT\nRUN'), put: 'program' }],
      ['a listing with a control code', { name: 'P.BAS', type: 'bas', data: enc('10 PRINT\r'), put: 'program' }],
      ['a source that isn\'t UTF-8', { name: 'S.ASM', type: 'asm', data: Uint8Array.of(0x20, 0xC3, 0x28), put: 'assembler' }]]) {
      const extra = f.put === 'cart' ? { cart: { board: 'auto' } } : f.type === 'asm' ? { build: { crc: 1 } } : {};
      const e = await rejects(L.encodeLink(start('coco', {}, f.type === 'asm' ? 'builtin' : 'roms', Object.assign({ files: [f] }, f.put === 'drive' ? { dos: 'rsdos' } : {}, extra))));
      check(`refused: ${what}`, e instanceof L.LinkError && e.reason === 'invalid', e && e.detail);
    }
    const okDisk = await L.encodeLink(start('coco', {}, 'roms', { files: [{ name: 'FULL.DSK', type: 'dsk', data: new Uint8Array(737280 + 256), put: 'drive', drive: 0 }], dos: 'rsdos' }));
    check('a disk of exactly 737,536 bytes (80 tracks, two sides, a 256-byte header): made', okDisk instanceof Uint8Array);
  }

  // ---------------- the combination rules ----------------
  {
    const refused = async (what, link) => {
      const e = await rejects(L.encodeLink(link));
      check(`refused: ${what}`, e instanceof L.LinkError && e.reason === 'invalid', e ? e.detail : 'it was made');
    };
    const made = async (what, link) => { const r = await rejects(L.encodeLink(link)); check(`made: ${what}`, r === null, r && r.detail); };
    const lines = ['I MISS MY DRAGON'];
    await refused('LIZA\'s lines without program: liza', start('dragon64', {}, 'builtin', { type: { lines, into: 'liza' } }));
    await made('LIZA\'s lines with program: liza', start('dragon64', {}, 'builtin', { program: 'liza', type: { lines, into: 'liza' } }));
    await refused('21 postcard lines', start('dragon64', {}, 'builtin', { program: 'liza', type: { lines: Array(21).fill('HI'), into: 'liza' } }));
    await refused('a postcard line in lower case', start('dragon64', {}, 'builtin', { program: 'liza', type: { lines: ['hello'], into: 'liza' } }));
    await refused('LIZA on the model\'s ROMs', start('dragon64', {}, 'roms', { program: 'liza', type: { lines, into: 'liza' } }));
    await refused('LIZA with a file', start('dragon64', {}, 'builtin', { program: 'liza', files: [{ name: 'FILL.CAS', type: 'cas', data: CAS, put: 'deck' }] }));
    const asm = (name = 'fill.asm') => ({ name, type: 'asm', data: enc(SOURCE), put: 'assembler' });
    await refused('build without an asm file', start('dragon64', {}, 'builtin', { files: [{ name: 'FILL.CAS', type: 'cas', data: CAS, put: 'deck' }], build: { crc: 1 } }));
    await refused('an asm file without build', start('dragon64', {}, 'builtin', { files: [asm()] }));
    await refused('two asm files', start('dragon64', {}, 'builtin', { files: [asm('a.asm'), asm('b.asm')], build: { crc: 1 } }));
    const bas = { name: 'P.BAS', type: 'bas', data: enc('10 END'), put: 'program' };
    await refused('a BASIC program on the built-in firmware', start('dragon64', {}, 'builtin', { files: [bas] }));
    await refused('two BASIC programs', start('dragon64', {}, 'roms', { files: [bas, Object.assign({}, bas, { name: 'Q.BAS' })] }));
    await refused('a type-in on the built-in firmware', start('dragon64', {}, 'builtin', { type: { lines: ['10 END'], into: 'basic' } }));
    await refused('steps and type both', start('dragon64', {}, 'roms', { type: { lines: ['10 END'], into: 'basic' }, steps: ['RUN'] }));
    await refused('two tapes in the deck', start('dragon64', {}, 'builtin', { files: [{ name: 'A.CAS', type: 'cas', data: CAS, put: 'deck' }, { name: 'B.CAS', type: 'cas', data: CAS, put: 'deck' }] }));
    await refused('two disks in drive 1', start('coco', {}, 'roms', { files: [0, 1].map((i) => ({ name: `D${i}.DSK`, type: 'dsk', data: DSK, put: 'drive', drive: 1 })), dos: 'rsdos' }));
    await made('four disks in drives 0-3, a tape and a binary (6 files)', start('coco', {}, 'roms', { files: [...[0, 1, 2, 3].map((i) => ({ name: `D${i}.DSK`, type: 'dsk', data: DSK, put: 'drive', drive: i })),
      { name: 'T.CAS', type: 'cas', data: CAS, put: 'deck' }, { name: 'B.BIN', type: 'bin', data: FILL, put: 'memory' }], dos: 'rsdos' }));
    await refused('two files with one name (case aside)', start('coco', {}, 'roms', { files: [{ name: 'a.dsk', type: 'dsk', data: DSK, put: 'drive', drive: 0 }, { name: 'A.DSK', type: 'dsk', data: DSK, put: 'drive', drive: 1 }], dos: 'rsdos' }));
    await refused('a cartridge without cart', start('coco', {}, 'roms', { files: [{ name: 'PAK.ROM', type: 'rom', data: PAK, put: 'cart' }] }));
    await refused('cart without a cartridge', start('coco', {}, 'roms', { files: [{ name: 'T.CAS', type: 'cas', data: CAS, put: 'deck' }], cart: { board: 'auto' } }));
    await refused('a cartridge board "ssc" (it takes no image)', start('coco', {}, 'roms', { files: [{ name: 'PAK.ROM', type: 'rom', data: PAK, put: 'cart' }], cart: { board: 'ssc' } }));
    await refused('RS-DOS on a Dragon', start('dragon64', {}, 'roms', { files: [{ name: 'G.DSK', type: 'dsk', data: DSK, put: 'drive', drive: 0 }], dos: 'rsdos' }));
    await refused('DragonDOS on a CoCo', start('coco', {}, 'roms', { files: [{ name: 'G.DSK', type: 'dsk', data: DSK, put: 'drive', drive: 0 }], dos: 'dragondos' }));
    await refused('a DOS on the built-in firmware', start('coco', {}, 'builtin', { files: [{ name: 'G.DSK', type: 'dsk', data: DSK, put: 'drive', drive: 0 }], dos: 'rsdos' }));
    await refused('Dragon or CoCo files on an MC-10', start('mc10', {}, 'roms', { files: [{ name: 'T.CAS', type: 'cas', data: CAS, put: 'deck' }] }));
    await refused('a stick on the MC-10 (no joystick port)', Object.assign(start('mc10', {}, 'roms', { type: { lines: ['10 END'], into: 'basic' } }), { hints: { input: { stick: 'right' } } }));
    await refused('steps on the built-in firmware (no BASIC to type into: Run starts the program)', start('dragon64', {}, 'builtin', { files: [{ name: 'T.CAS', type: 'cas', data: CAS, put: 'deck' }], steps: ['CLOADM', 'EXEC'] }));
    await made('a tape on the built-in firmware without steps', start('dragon64', {}, 'builtin', { files: [{ name: 'T.CAS', type: 'cas', data: CAS, put: 'deck' }] }));
    await refused('a cartridge and a disk with its DOS (a Multi-Pak, not in v1)', start('coco', {}, 'roms', { files: [{ name: 'PAK.ROM', type: 'rom', data: PAK, put: 'cart' },
      { name: 'G.DSK', type: 'dsk', data: DSK, put: 'drive', drive: 0 }], cart: { board: 'auto' }, dos: 'rsdos' }));
    await made('a cartridge and a disk without a DOS', start('coco', {}, 'roms', { files: [{ name: 'PAK.ROM', type: 'rom', data: PAK, put: 'cart' },
      { name: 'G.DSK', type: 'dsk', data: DSK, put: 'drive', drive: 0 }], cart: { board: 'auto' } }));
    await refused('hires in a link\'s config', Object.assign(start('coco', { hires: 'tandy-right' }, 'roms', { files: [{ name: 'T.CAS', type: 'cas', data: CAS, put: 'deck' }] })));
    await refused('a start that opens nothing', start('dragon64', {}, 'builtin', {}));
    await refused('a link given its own blobs key', Object.assign(SHAPES.tape(), { blobs: [1] }));
    // the decoder holds the same rules: one hand-built header per rule family
    const byHand = async (what, mutate) => {
      const h = clone(base.header); mutate(h);
      const e = await opens(h);
      check(`damaged (read): ${what}`, e instanceof L.LinkError && e.reason === 'damaged', e instanceof Error ? e.detail : 'it opened');
    };
    await byHand('LIZA\'s lines without program: liza', (h) => { h.firmware = 'builtin'; st(h).steps = []; st(h).files = []; h.blobs = []; st(h).type = { lines: ['HI'], into: 'liza' }; });
    await byHand('steps on the built-in firmware', (h) => { h.firmware = 'builtin'; });
    await byHand('a cartridge beside a DOS', (h) => { st(h).files = [{ name: 'PAK.ROM', type: 'rom', data: { $b: 0 }, put: 'cart' }]; st(h).cart = { board: 'auto' }; st(h).dos = 'dragondos'; st(h).steps = []; });
    await byHand('build without an asm file', (h) => { st(h).build = { crc: 5 }; });
    await byHand('steps and type both', (h) => { h.firmware = 'roms'; st(h).type = { lines: ['10 END'], into: 'basic' }; });
    await byHand('a cartridge board without a cartridge', (h) => { st(h).cart = { board: 'auto' }; });
  }

  // ---------------- a disk on the built-in firmware: Run starts its first binary with a start address ----------------
  {
    // a binary of our own (DragonDOS header: $55, type 2, load $7000, length 14, exec $7000, $AA; then the fill) on a
    // DragonDOS disk, and an RS-DOS disk with the same program as a DECB binary (one segment, then the exec block)
    const dd = Uint8Array.from([0x55, 0x02, 0x70, 0x00, 0x00, 0x0E, 0x70, 0x00, 0xAA, ...FILL]);
    const decb = Uint8Array.from([0x00, 0x00, 0x0E, 0x70, 0x00, ...FILL, 0xFF, 0x00, 0x00, 0x70, 0x00]);
    const dragonDisk = Emu.dragonDosDisk([{ name: 'README', ext: 'TXT', data: enc('HI') }, { name: 'FILL', ext: 'BIN', data: dd }]);
    const cocoDisk = Emu.rsDosDisk([{ name: 'HELLO', ext: 'BAS', type: 'basic', ascii: true, data: enc('10 END\r') }, { name: 'FILL', ext: 'BIN', type: 'binary', data: decb }]);
    const onBuiltin = (machine, disk, extra = []) => start(machine, {}, 'builtin', { files: [{ name: 'GAME.DSK', type: 'dsk', data: disk, put: 'drive', drive: 1 }, ...extra] });
    for (const [what, link] of [['a DragonDOS disk on a Dragon 64', onBuiltin('dragon64', dragonDisk)], ['an RS-DOS disk on a CoCo', onBuiltin('coco', cocoDisk)]]) {
      const bytes = await rejects(L.encodeLink(link)).then((e) => (e ? e : null));
      const back = bytes === null ? await L.decodeLink(await L.encodeLink(link)) : null;
      const run = back && L.builtinRunStart(back);
      check(`${what}, built-in firmware: made, and Run starts the disk's first binary, at $7000`, bytes === null && run && run.from === 'drive' && run.drive === 1 && run.name === 'GAME.DSK' && run.exec === 0x7000,
        bytes ? bytes.detail : JSON.stringify(run));
    }
    const noProgram = Emu.rsDosDisk([{ name: 'HELLO', ext: 'BAS', type: 'basic', ascii: true, data: enc('10 END\r') }]);
    const e = await rejects(L.encodeLink(onBuiltin('coco', noProgram)));
    check('a disk with no machine-code program on the built-in firmware: refused, saying why', e instanceof L.LinkError && e.reason === 'invalid' && /holds no machine-code program with a start address/.test(e.message), e && e.message);
    const eh = await rejects(L.decodeLink(raw(Object.assign(clone(base.header), { firmware: 'builtin', blobs: [noProgram.length], open: { start: { program: null, files: [{ name: 'G.DSK', type: 'dsk', data: { $b: 0 }, put: 'drive', drive: 0 }], dos: null, cart: null, steps: [], type: null, build: null } } }), [noProgram])));
    check('... and such a link read by a page: damaged', eh && eh.reason === 'damaged' && /no machine-code program/.test(eh.detail), eh && eh.detail);
    const withTape = await rejects(L.encodeLink(onBuiltin('coco', noProgram, [{ name: 'T.CAS', type: 'cas', data: CAS, put: 'deck' }])));
    check('the same disk beside a tape: made (Run starts the tape: cartridge, then memory, then the deck, then a disk)', withTape === null && L.builtinRunStart(onBuiltin('coco', noProgram, [{ name: 'T.CAS', type: 'cas', data: CAS, put: 'deck' }])).from === 'deck');
    // the lowest drive's disk is the one Run starts
    const blank = noProgram;
    const twoDisks = (lower, upper) => start('coco', {}, 'builtin', { files: [{ name: 'UPPER.DSK', type: 'dsk', data: upper, put: 'drive', drive: 1 }, { name: 'LOWER.DSK', type: 'dsk', data: lower, put: 'drive', drive: 0 }] });
    const e01 = await rejects(L.encodeLink(twoDisks(blank, cocoDisk)));
    check('a program-less disk in drive 0 and a program disk in drive 1: refused (Run starts drive 0\'s)', e01 instanceof L.LinkError && /LOWER\.DSK holds no machine-code program/.test(e01.message), e01 && e01.message);
    const ok10 = twoDisks(cocoDisk, blank);
    const r10 = L.builtinRunStart(ok10);
    check('the reverse (the program disk in drive 0): made, and Run starts drive 0 at $7000', (await rejects(L.encodeLink(ok10))) === null && r10.drive === 0 && r10.name === 'LOWER.DSK' && r10.exec === 0x7000, JSON.stringify(r10));
    check('builtinRunStart: a cartridge before a binary before a tape', L.builtinRunStart(start('coco', {}, 'builtin', { files: [{ name: 'T.CAS', type: 'cas', data: CAS, put: 'deck' }, { name: 'B.BIN', type: 'bin', data: FILL, put: 'memory' }, { name: 'P.ROM', type: 'rom', data: PAK, put: 'cart' }], cart: { board: 'auto' } })).from === 'cart'
      && L.builtinRunStart(start('coco', {}, 'builtin', { files: [{ name: 'T.CAS', type: 'cas', data: CAS, put: 'deck' }, { name: 'B.BIN', type: 'bin', data: FILL, put: 'memory' }] })).from === 'memory');
    check('builtinRunStart: null on the ROMs, for LIZA and for a source', L.builtinRunStart(SHAPES.tape()) === null && L.builtinRunStart(SHAPES.postcard()) === null && L.builtinRunStart(SHAPES.source()) === null);
  }

  // ---------------- labels ----------------
  check('the labels are 1 moment, 2 BASIC, 3 postcard, 4 source, 5 files', JSON.stringify(L.LINK_LABEL) === JSON.stringify({ moment: 1, basic: 2, postcard: 3, source: 4, files: 5 }));

  // ---------------- cards ----------------
  {
    const { card, files } = await L.cardFromLink(SHAPES.tape());
    check('a card: card.json names each file by its name, with no blobs key, and the files are beside it', card.open.start.files[0].data === 'FILL.CAS' && !('blobs' in card)
      && files.size === 1 && eq(files.get('FILL.CAS'), CAS), JSON.stringify(card));
    const m = await L.cardFromLink(SHAPES.moment());
    check('a moment\'s card: its snapshot is moment.cloadm, a snapshot file CLOADM opens', m.card.open.moment.snapshot === 'moment.cloadm' && (await Emu.decodeSnapshot(m.files.get('moment.cloadm'))).machine === 'dragon64');
    const bad = async (what, c) => { const e = await rejects(L.linkFromCard(c)); check(`a card refused: ${what}`, e instanceof L.LinkError && e.reason === 'invalid', e && e.message); };
    await bad('a file it names is not beside it', { card, files: new Map() });
    await bad('a file beside it that it doesn\'t name', { card, files: new Map([['FILL.CAS', CAS], ['EXTRA.BIN', FILL]]) });
    await bad('a moment whose snapshot is not moment.cloadm', { card: Object.assign({}, m.card, { open: { moment: { snapshot: 'x.cloadm', program: null } } }), files: m.files });
    await bad('a moment.cloadm that isn\'t a snapshot', { card: m.card, files: new Map([['moment.cloadm', enc('not a snapshot')]]) });
    await bad('open neither start nor moment', { card: Object.assign({}, card, { open: { later: {} } }), files });
  }

  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL the suite threw:', e.stack); process.exitCode = 1; });
