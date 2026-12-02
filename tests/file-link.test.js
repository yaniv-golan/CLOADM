// Run: node tests/file-link.test.js
//
// "Share your program file" (js/file-share.js; js/media/link.js, a link labelled program files; js/media/dos.js, the
// disks the downloads make). No ROMs: the programs are our own few bytes, built here (a 14-byte screen fill), the
// cartridge is synthetic bytes, BASIC is the project's stand-ins.
//  * the format: a round trip for each type (cas, bin, vdk, dsk, ccc, rom) through FileShares.linkOf, encodeLink,
//    decodeLink and FileShares.fromLink (byte 0 = 6, the file in its place, the built-in firmware or the ROMs with the
//    DOS and the BASIC typed to start it); the 64 KB cap (no link, and how long it would be); what the Session says of
//    a link cut short, changed on the way, holding two files, or with an option the model doesn't take;
//  * older pages: the 0.4.2 release (its own js/, from the git tag) reads a 0.4.3 program-file link as "made by a newer
//    CLOADM" through every reader its page tries;
//  * the downloads, against the formats' own descriptions (offsets worked out by hand from the DragonDOS and RS-DOS
//    layouts cited in js/media/dos.js) and back through the readers: the cassette reader (formats.identify, wavToCas),
//    readDragonDos and readRsDos, and detectMedia's directory-track test;
//  * the Session: what is offered to share (the person's tape, disk, binary or cartridge; not one of our own
//    programs, not the MC-10, not a disk taken out), what a link holds (builtin or microsoft), and the recipient: the
//    file placed and nothing started until Run (Session.runLink: it starts on the built-in firmware, the link's steps
//    are typed on the ROMs), waiting in the deck / drive / memory with the card's exact words, waiting for ROMs, a
//    disk mounted without asking the media store anything, and Start from the beginning opening a fresh machine from
//    the link's bytes.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const { pathToFileURL } = require('url');
const Emu = require('./load')();
const { build } = require('./fixtures/basic-standin');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const rejects = async (p) => { try { await p; return null; } catch (e) { return e; } };
const same = (a, b) => !!a && !!b && a.length === b.length && Buffer.from(a).equals(Buffer.from(b));
const FILL = Uint8Array.from([0x8E, 0x04, 0x00, 0x86, 0x41, 0xA7, 0x80, 0x8C, 0x06, 0x00, 0x26, 0xF9, 0x20, 0xFE]);
const CFILL = Uint8Array.from([0x8E, 0x04, 0x00, 0x86, 0x43, 0xA7, 0x80, 0x8C, 0x06, 0x00, 0x26, 0xF9, 0x20, 0xFE]);
const cas = (family = 'dragon') => Emu.buildCas([{ name: 'FILL', type: 'binary', load: 0x7000, exec: 0x7000, data: FILL }], { family });
const dragonBin = Emu.formats.writeDragonDos([{ addr: 0x7000, data: FILL }], 0x7000);
const decbBin = Emu.formats.writeDecb([{ addr: 0x7000, data: FILL }], 0x7000);
const cart = (() => { const b = new Uint8Array(0x2000).fill(0x12); b.set(CFILL); return b; })();
const vdk = Emu.toVdk(Emu.dragonDosDisk([{ name: 'FILL', ext: 'BIN', data: dragonBin }]), 40, 1);
const dsk = Emu.toJvc(Emu.rsDosDisk([{ name: 'FILL', ext: 'BIN', type: 'binary', ascii: false, data: decbBin }]), 35, 1);
const header = { machine: 'dragon64', config: { cpu: '6809', ram: 64, ssc: 'none' }, basic: 'builtin', autorun: true };
const fresh = (id = 'dragon64') => { const s = new Emu.Session({ store: Emu.memoryStore() }); s.switchMachine(id, undefined, { menu: false }); return s; };
const screenAll = (s, v) => Array.from({ length: 0x200 }, (_, i) => s.readByte(0x400 + i)).every((b) => b === v);
(async () => {
  // ---------------- 1. the format ----------------
  // the card as a link (FileShares.linkOf), through encodeLink and back (decodeLink, FileShares.fromLink), as a
  // recipient's page reads it
  const fs0 = fresh().fileShares;
  const linkFor = (card) => Emu.encodeLink(fs0.linkOf(card));
  const viaLink = async (s, card) => s.fileShares.fromLink(await Emu.decodeLink(await Emu.encodeLink(s.fileShares.linkOf(card))));
  const hashOf = (bytes) => `#z=${Buffer.from(bytes).toString('base64url')}`;
  const PUT = { cas: 'deck', bin: 'memory', vdk: 'drive', dsk: 'drive', ccc: 'cart', rom: 'cart' };
  for (const [type, name, bytes] of [['cas', 'FILL.CAS', cas()], ['bin', 'fill.bin', dragonBin], ['vdk', 'fill.vdk', vdk], ['dsk', 'fill.dsk', dsk], ['ccc', 'game.ccc', cart], ['rom', 'game.rom', cart]]) {
    const card = Object.assign({}, header, type === 'dsk' ? { machine: 'coco', config: {} } : {}, { name, type, bytes });   // an RS-DOS disk starts on a CoCo
    const link = await linkFor(card), decoded = await Emu.decodeLink(link), st = decoded.open.start, f = st.files[0];
    check(`round trip ${type}: byte 0 is 6, labelled program files, on the built-in firmware, the one file in its place`, link[0] === 6 && Emu.labelOf(decoded) === Emu.LINK_LABEL.files
      && decoded.firmware === 'builtin' && st.files.length === 1 && f.name === name && f.type === type && f.put === PUT[type] && (PUT[type] === 'drive' ? f.drive === 0 : true)
      && (PUT[type] === 'cart' ? st.cart && st.cart.board === 'auto' : st.cart === null) && st.dos === null && st.steps.length === 0, JSON.stringify(Object.assign({}, st, { files: st.files.map((x) => Object.assign({}, x, { data: x.data.length })) })));
    const back = fs0.fromLink(decoded);
    check(`round trip ${type}: the card and the file's bytes come back exactly`, back.type === type && back.name === name && back.machine === card.machine && back.basic === 'builtin'
      && back.autorun === true && JSON.stringify(back.config) === JSON.stringify(card.config) && same(back.bytes, bytes), JSON.stringify(Object.assign({}, back, { bytes: back.bytes.length })));
  }
  // on the model's ROMs: the DOS a disk runs on, and the BASIC typed to start it (worked out by hand: a CAS whose
  // first file is machine code is CLOADM then EXEC; a binary EXEC; DragonDOS LOAD"FILL.BIN" then EXEC; RS-DOS
  // LOADM"FILL":EXEC); a file that waits has no steps, and a cartridge needs none
  const ms = Object.assign({}, header, { basic: 'microsoft' });
  // a DragonDOS disk with a boot sector: track 0 sector 3 (byte 512 of the raw sectors, after the VDK's 12-byte header)
  // starting "OS" (DragonDOS BOOT's signature), and the same disk with "OX" there
  const withBoot = (sig) => { const raw = Emu.dragonDosDisk([{ name: 'FILL', ext: 'BIN', data: dragonBin }]); raw.set(sig, 512); return Emu.toVdk(raw, 40, 1); };
  const bootVdk = withBoot([0x4F, 0x53, 0x86, 0x42]), noSigVdk = withBoot([0x4F, 0x58, 0x86, 0x42]);
  const lowerVdk = withBoot([0x6F, 0x73, 0x86, 0x42]), swappedVdk = withBoot([0x53, 0x4F, 0x86, 0x42]);   // "os", "SO"
  for (const [what, card, dos, steps] of [
    ['a machine-code tape that starts', Object.assign({}, ms, { name: 'FILL.CAS', type: 'cas', autorun: true, bytes: cas() }), null, ['CLOADM', 'EXEC']],
    ['a tape that waits', Object.assign({}, ms, { name: 'FILL.CAS', type: 'cas', autorun: false, bytes: cas() }), null, []],
    ['a binary that starts', Object.assign({}, ms, { name: 'fill.bin', type: 'bin', autorun: true, bytes: dragonBin }), null, ['EXEC']],
    ['a DragonDOS disk that starts', Object.assign({}, ms, { name: 'fill.vdk', type: 'vdk', autorun: true, bytes: vdk }), 'dragondos', ['LOAD"FILL.BIN"', 'EXEC']],
    ['a DragonDOS disk that waits', Object.assign({}, ms, { name: 'fill.vdk', type: 'vdk', autorun: false, bytes: vdk }), 'dragondos', []],
    ['a DragonDOS disk whose boot sector (track 0 sector 3) starts "OS": BOOT alone', Object.assign({}, ms, { name: 'boot.vdk', type: 'vdk', autorun: true, bytes: bootVdk }), 'dragondos', ['BOOT']],
    ['the same disk without the "OS" signature: its program loaded and run', Object.assign({}, ms, { name: 'fill.vdk', type: 'vdk', autorun: true, bytes: noSigVdk }), 'dragondos', ['LOAD"FILL.BIN"', 'EXEC']],
    ['a boot sector starting "os" (lower case, not the signature): LOAD and EXEC, not BOOT', Object.assign({}, ms, { name: 'fill.vdk', type: 'vdk', autorun: true, bytes: lowerVdk }), 'dragondos', ['LOAD"FILL.BIN"', 'EXEC']],
    ['a boot sector starting "SO" (the signature reversed): LOAD and EXEC, not BOOT', Object.assign({}, ms, { name: 'fill.vdk', type: 'vdk', autorun: true, bytes: swappedVdk }), 'dragondos', ['LOAD"FILL.BIN"', 'EXEC']],
    ['an RS-DOS disk that starts', { machine: 'coco', config: {}, basic: 'microsoft', name: 'fill.dsk', type: 'dsk', autorun: true, bytes: dsk }, 'rsdos', ['LOADM"FILL":EXEC']],
    ['a cartridge', Object.assign({}, ms, { name: 'game.rom', type: 'rom', autorun: true, bytes: cart }), null, []]]) {
    const decoded = await Emu.decodeLink(await linkFor(card)), st = decoded.open.start, back = fs0.fromLink(decoded);
    check(`on the ROMs, ${what}: firmware roms, dos ${dos}, steps ${JSON.stringify(steps)}, and the card back as sent`, decoded.firmware === 'roms' && st.dos === dos && JSON.stringify(st.steps) === JSON.stringify(steps)
      && back.basic === 'microsoft' && back.autorun === (card.autorun || card.type === 'rom') && same(back.bytes, card.bytes), `${decoded.firmware} ${st.dos} ${JSON.stringify(st.steps)} ${back.autorun}`);
  }

  // the cap: 64 KB of packed payload (the sheet's policy for a link put in a message)
  check('the cap is 64 KB of packed payload', Emu.FILE_POST_MAX === 65536);
  // bytes that do not compress (SHA-256 in counter mode: the same every run)
  const noise = new Uint8Array(70016);
  for (let i = 0; i < noise.length / 32; i++) noise.set(require('crypto').createHash('sha256').update(`cloadm ${i}`).digest(), i * 32);
  const big = Object.assign({}, header, { name: 'big.bin', type: 'bin', bytes: Uint8Array.from([0x55, 2, 0x10, 0, 0x11, 0x70, 0x10, 0, 0xAA, ...noise.subarray(0, 70000 - 9)]) });
  const bigLink = await fresh().fileShares.link('https://cloadm.dev/play/', big);
  check('a file that packs to more than 64 KB: no link is made, and how long it would be', bigLink.tooBig && bigLink.url === '' && bigLink.chars > 87000, `${bigLink.tooBig} ${bigLink.chars}`);
  // just under the cap, a link is made, and it opens
  const under = Object.assign({}, big, { bytes: big.bytes.subarray(0, 60000) });
  const underLink = await fresh().fileShares.link('https://cloadm.dev/play/', under);
  const underRead = await fresh().readLink(`#${underLink.url.split('#')[1]}`);
  check('a file that packs to just under 64 KB: a link is made and opens', !underLink.tooBig && underRead.what === 'file' && same(underRead.value.bytes, under.bytes));
  // a big disk that compresses well makes a link
  const blank = Emu.toVdk(Emu.dragonDosDisk([{ name: 'FILL', ext: 'BIN', data: dragonBin }]), 40, 1);
  check('a 184 KB disk that packs small makes a short-enough link', (await linkFor(Object.assign({}, header, { name: 'd.vdk', type: 'vdk', bytes: blank }))).length < 4096);

  // through the Session: what the recipient's page is told
  const sr = fresh();
  const good = await linkFor(Object.assign({}, header, { name: 'FILL.CAS', type: 'cas', bytes: cas() }));
  const goodText = Buffer.from(good).toString('base64url');
  const cut = await rejects(sr.readLink(`#z=${goodText.slice(0, goodText.length - 12)}`));
  check('a link cut short: the Session says so, with the characters it got and the ones it should have', cut instanceof Emu.SessionError && cut.message === Emu.LINK_CUT_TEXT(goodText.length - 12, Emu.linkChars(good.length)), cut && cut.message);
  const flipped = good.slice(); flipped[flipped.length - 3] ^= 0x5A;
  const dm = await rejects(sr.readLink(hashOf(flipped)));
  check('a byte changed on the way: damaged, in the link\'s words', dm instanceof Emu.SessionError && dm.message === Emu.LINK_DAMAGED_TEXT, dm && dm.message);
  const two = fs0.linkOf(Object.assign({}, header, { name: 'FILL.CAS', type: 'cas', bytes: cas() }));
  two.open.start.files.push({ name: 'fill.bin', type: 'bin', data: dragonBin, put: 'memory' });
  const twoErr = await rejects(sr.readLink(hashOf(await Emu.encodeLink(two))));
  check('a link with two program files: "...which this version of CLOADM doesn\'t open yet"', twoErr instanceof Emu.SessionError && /more than one program file, which this version of CLOADM doesn't open yet/.test(twoErr.message), twoErr && twoErr.message);
  const optErr = await rejects(linkFor(Object.assign({}, header, { config: { ram: 48 }, name: 'f.cas', type: 'cas', bytes: cas() })));
  check('an option the model doesn\'t take: no link is made', optErr instanceof Emu.LinkError && /ram is not one of its values/.test(optErr.message), optErr && optErr.message);
  const asFile = await sr.readLink(hashOf(good));
  check('the Session reads it as a program file, from a long link', asFile.what === 'file' && asFile.link.kind === 'long' && asFile.value.name === 'FILL.CAS' && same(asFile.value.bytes, cas()));

  // ---------------- 2. older pages ----------------
  {
    let tagged = null;
    try { tagged = cp.execFileSync('git', ['tag', '-l', 'v0.4.2'], { cwd: path.join(__dirname, '..'), encoding: 'utf8' }).trim(); } catch (e) { tagged = null; }
    if (!tagged) console.log('SKIP older pages: the v0.4.2 tag is not here (git fetch --tags)');
    else {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-old-'));
      try {
        const tar = cp.execFileSync('git', ['archive', 'v0.4.2', 'js'], { cwd: path.join(__dirname, '..'), maxBuffer: 256 << 20 });
        cp.execFileSync('tar', ['-x', '-C', tmp], { input: tar });
        const Old = await import(pathToFileURL(path.join(tmp, 'js/emu.js')).href);
        const o = new Old.Session({ store: Old.memoryStore() });
        o.switchMachine('dragon64', undefined, { menu: false });
        const hash = hashOf(good);
        // the order 0.4.2's page tries them (js/ui/main.js): program, postcard, source, then the moment
        const prog = await o.readProgramLink(hash), pc = await o.postcards.read(hash), src = await o.sources.read(hash);
        const snapErr = await rejects(o.readSnapshotLink(hash));
        check('0.4.2 (from its tag): no program, postcard or source reader takes a 0.4.3 program-file link', prog === null && pc === null && src === null);
        check('0.4.2: its moment reader says the link was made by a newer CLOADM', snapErr instanceof Old.SessionError && /This link was made by a newer CLOADM \(link format 6; this page reads 1\)/.test(snapErr.message), snapErr && snapErr.message);
      } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    }
  }

  // ---------------- 3. the downloads ----------------
  {
    // DragonDOS, by hand from its layout: track 20 sector 1 ends 28 12 D7 ED; the bitmap's LSN 360-377 (track 20) and
    // 288-305 (track 16) are used (0 bits) and LSN 378 (track 21 sector 1, the file's) too; entry 0 is the file:
    // attributes 0, FILL and BIN zero padded, one block at LSN $017A of 1 sector, 23 bytes in its last sector; entry 1
    // is a fresh one ($89); track 16 is the same as track 20
    const raw = Emu.dragonDosDisk([{ name: 'FILL', ext: 'BIN', data: dragonBin }]);
    const t20 = raw.subarray(20 * 18 * 256, 21 * 18 * 256), t16 = raw.subarray(16 * 18 * 256, 17 * 18 * 256);
    const bit = (l) => (t20[l >> 3] >> (l & 7)) & 1;
    check('DragonDOS: 40 tracks x 18 sectors, the geometry bytes $FC-$FF of track 20 sector 1 are 28 12 D7 ED', raw.length === 40 * 18 * 256 && [...t20.subarray(0xFC, 0x100)].join() === [0x28, 0x12, 0xD7, 0xED].join());
    check('DragonDOS: the bitmap marks the directory tracks and the file\'s sector used (0) and the rest free (1), the $01 bit for LSN & 7 = 0',
      [360, 377, 288, 305, 378].every((l) => bit(l) === 0) && [0, 287, 306, 359, 379, 719].every((l) => bit(l) === 1) && t20[0] === 0xFF && t20[45] === 0 && t20[47] === 0b11111000, `byte 47 = ${t20[47].toString(2)}`);
    const e0 = t20.subarray(512, 512 + 25), e1 = t20.subarray(512 + 25, 512 + 50);
    check('DragonDOS: entry 0 holds FILL.BIN: attribute 0, the names zero padded, block $017A x 1, 23 bytes in the last sector',
      [...e0].join() === [0, 0x46, 0x49, 0x4C, 0x4C, 0, 0, 0, 0, 0x42, 0x49, 0x4E, 0x01, 0x7A, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 23].join(), [...e0].map((b) => b.toString(16)).join(' '));
    check('DragonDOS: the next entry is a freshly formatted one ($89), and track 16 is a copy of track 20', e1[0] === 0x89 && same(t16, t20));
    check('DragonDOS: the file\'s bytes are at LSN 378 (track 21 sector 1)', same(raw.subarray(378 * 256, 378 * 256 + dragonBin.length), dragonBin));
    check('DragonDOS: detectMedia finds its directory track', Emu.detectMedia('x.dsk', Emu.toJvc(raw, 40, 1)).format === 'DragonDOS disk');
    // a file over 255 sectors takes two blocks, and comes back whole
    const long = Uint8Array.from({ length: 70000 }, (_, i) => (i * 7 + 3) & 0xFF);
    const two = Emu.dragonDosDisk([{ name: 'LONG', ext: 'DAT', data: long }, { name: 'FILL', ext: 'BIN', data: dragonBin }]);
    const back = Emu.readDragonDos(two), le = two.subarray(20 * 18 * 256 + 512, 20 * 18 * 256 + 512 + 25);
    check('DragonDOS: a 274-sector file takes blocks of 255 and 19, and both files read back exactly', le[14] === 255 && le[17] === 19 && back.length === 2 && back[0].name === 'LONG' && back[0].ext === 'DAT' && same(back[0].data, long) && same(back[1].data, dragonBin));
    check('DragonDOS: a disk too full is refused', (() => { try { Emu.dragonDosDisk([{ name: 'A', ext: 'B', data: new Uint8Array(200000) }]); return false; } catch (e) { return e instanceof Emu.DosError; } })());

    // RS-DOS, by hand: FAT[0] = $C1 (the last granule, 1 sector), the rest $FF; directory entry 0 "FILL    BIN", type 2,
    // ASCII $00, granule 0, 26 bytes in the last sector ($00 $1A), then zeros; granule 0 is track 0 sectors 1-9
    const rraw = Emu.rsDosDisk([{ name: 'FILL', ext: 'BIN', type: 'binary', ascii: false, data: decbBin }]);
    const fat = rraw.subarray((17 * 18 + 1) * 256, (17 * 18 + 1) * 256 + 68), dir = rraw.subarray((17 * 18 + 2) * 256, (17 * 18 + 2) * 256 + 32);
    check('RS-DOS: 35 tracks; the granule table: granule 0 is the last ($C1: one sector), the other 67 free ($FF)', rraw.length === 35 * 18 * 256 && fat[0] === 0xC1 && fat.subarray(1).every((v) => v === 0xFF));
    check('RS-DOS: entry 0: FILL BIN space padded, type 2, ASCII $00, granule 0, $001A bytes in the last sector, then zeros',
      [...dir].join() === [0x46, 0x49, 0x4C, 0x4C, 0x20, 0x20, 0x20, 0x20, 0x42, 0x49, 0x4E, 2, 0, 0, 0, decbBin.length, ...new Array(16).fill(0)].join(), [...dir].map((b) => b.toString(16)).join(' '));
    check('RS-DOS: the next entry is the end of the directory ($FF), the file at track 0 sector 1', rraw[(17 * 18 + 2) * 256 + 32] === 0xFF && same(rraw.subarray(0, decbBin.length), decbBin));
    check('RS-DOS: detectMedia finds its directory track', Emu.detectMedia('x.dsk', Emu.toJvc(rraw, 35, 1)).format === 'RS-DOS disk');
    // granule 34 is on track 18 (track 17 skipped); a 19-granule file chains across it; a full last sector is 256
    const span = Uint8Array.from({ length: 34 * 9 * 256 + 256 }, (_, i) => (i * 13) & 0xFF);
    const sraw = Emu.rsDosDisk([{ name: 'SPAN', ext: 'DAT', type: 'data', ascii: true, data: span }]);
    const sfat = sraw.subarray((17 * 18 + 1) * 256, (17 * 18 + 1) * 256 + 68), sdir = sraw.subarray((17 * 18 + 2) * 256);
    check('RS-DOS: a 35-granule file: granules 0-34 chained, the last ($C1) on track 18, its last sector full (256 = $0100)', sfat[33] === 34 && sfat[34] === 0xC1 && sdir[14] === 1 && sdir[15] === 0
      && same(sraw.subarray(18 * 18 * 256, 18 * 18 * 256 + 256), span.subarray(34 * 9 * 256)));
    const sback = Emu.readRsDos(sraw);
    check('RS-DOS: it reads back exactly, ASCII and type kept', sback.length === 1 && sback[0].type === 'data' && sback[0].ascii && same(sback[0].data, span));
    // as MAME reads them: 0 bytes in the last sector is 256, and a last granule of $C0 is one sector
    const zero = sraw.slice();
    zero[(17 * 18 + 2) * 256 + 14] = 0; zero[(17 * 18 + 2) * 256 + 15] = 0;
    const zback = Emu.readRsDos(zero);
    check('RS-DOS: a last sector of "0 bytes" reads as 256 (MAME\'s reading)', zback.length === 1 && same(zback[0].data, span));
    const c0 = Emu.rsDosDisk([{ name: 'ONE', ext: 'DAT', type: 'data', ascii: false, data: new Uint8Array(256).fill(7) }]);
    c0[(17 * 18 + 1) * 256] = 0xC0;
    check('RS-DOS: a last granule of $C0 reads as one sector', (() => { const r = Emu.readRsDos(c0); return r.length === 1 && r[0].data.length === 256 && r[0].data.every((v) => v === 7); })());
    // the writer keeps to Disk BASIC's directory, sectors 3 to 11: 72 entries
    const many = Array.from({ length: 73 }, (_, i) => ({ name: `F${i}`, ext: 'DAT', type: 'data', ascii: false, data: Uint8Array.of(i) }));
    check('RS-DOS: 72 files fit Disk BASIC\'s directory (sectors 3-11), the 73rd is refused', Emu.RS_DIR_ENTRIES === 72 && Emu.readRsDos(Emu.rsDosDisk(many.slice(0, 68))).length === 68
      && (() => { try { Emu.rsDosDisk(many); return false; } catch (e) { return e instanceof Emu.DosError && /directory is full/.test(e.message); } })());

    // VDK and DSK: the same sectors, each image as its format says
    const conv = Emu.diskSectors(vdk, 'fill.vdk');
    check('a VDK\'s sectors as a JVC .DSK and back: the same bytes, the VDK header "dk" 12 0 ... 40 1', same(Emu.toVdk(Emu.diskSectors(Emu.toJvc(conv.raw, 40, 1), 'x.dsk').raw, 40, 1), vdk)
      && [...vdk.subarray(0, 12)].join() === [0x64, 0x6B, 12, 0, 0x10, 0x10, 0x4D, 1, 40, 1, 0, 0].join());
    check('a double-sided JVC gets the [18, 2] header', [...Emu.toJvc(new Uint8Array(40 * 2 * 18 * 256), 40, 2).subarray(0, 2)].join() === '18,2');
    check('a DMK is not a disk the downloads convert', (() => { try { Emu.diskSectors(Emu.blankDisk('dmk', 40, 2), 'x.dmk'); return false; } catch (e) { return e instanceof Emu.DosError; } })());

    // every download of every type, through the Session, back to the program
    const s = fresh();
    const tapeBack = (bytes) => { const d = Emu.formats.identify('x.cas', bytes); return d.kind === 'cas' && d.files.length === 1 && d.files[0].load === 0x7000 && d.files[0].exec === 0x7000 && same(d.files[0].data, FILL); };
    const wavBack = (bytes, casBytes) => { const r = Emu.wavToCas(bytes); return r.badBlocks === 0 && same(r.bytes, casBytes); };
    for (const [machine, type, name, bytes, want] of [
      ['dragon64', 'cas', 'FILL.CAS', cas(), ['.CAS', '.WAV']], ['coco', 'cas', 'FILL.CAS', cas('coco'), ['.CAS', '.WAV']],
      ['dragon64', 'bin', 'fill.bin', dragonBin, ['.CAS', '.WAV', '.VDK']], ['coco', 'bin', 'fill.bin', decbBin, ['.CAS', '.WAV', '.DSK']],
      ['dragon64', 'bin', 'coco.bin', decbBin, ['.CAS', '.WAV', '.VDK']], ['dragon64', 'vdk', 'fill.vdk', vdk, ['.VDK', '.DSK']], ['coco', 'dsk', 'fill.dsk', dsk, ['.VDK', '.DSK']],
      ['dragon64', 'rom', 'game.rom', cart, ['.ROM']], ['coco', 'ccc', 'game.ccc', cart, ['.ROM']]]) {
      const card = { machine, config: {}, basic: 'builtin', name, type, autorun: true, bytes };
      const exts = s.fileShares.downloads(card);
      check(`${machine} ${type}: the buttons are ${want.join(' ')}`, exts.join() === want.join(), exts.join());
      const base = name.replace(/\.[^.]*$/, '');
      for (const ext of exts) {
        const d = s.fileShares.download(card, ext);
        let ok = d.name === `${base}${ext}`;
        if (ext === '.CAS') ok = ok && tapeBack(d.bytes) && (type !== 'cas' || same(d.bytes, bytes));
        if (ext === '.WAV') ok = ok && d.type === 'audio/wav' && wavBack(d.bytes, s.fileShares.download(card, '.CAS').bytes)
          && same(d.bytes, Emu.casToWav(s.fileShares.download(card, '.CAS').bytes, { family: Emu.profiles[machine].lineage, gaps: 'player' }));
        if (ext === '.ROM') ok = ok && same(d.bytes, bytes);
        if (ext === '.VDK' || ext === '.DSK') {
          const raw = Emu.diskSectors(d.bytes, d.name).raw, fmt = Emu.detectMedia(d.name, d.bytes).format;
          if (type === 'vdk' || type === 'dsk') ok = ok && same(raw, Emu.diskSectors(bytes, name).raw) && (ext === '.VDK' ? d.bytes[0] === 0x64 : d.bytes.length === raw.length);
          else if (ext === '.VDK') { const f = Emu.readDragonDos(raw); const p = Emu.formats.identify('X.BIN', f[0].data); ok = ok && fmt === 'VDK disk' && f.length === 1 && f[0].ext === 'BIN' && p.segments[0].addr === 0x7000 && p.exec === 0x7000 && same(p.segments[0].data, FILL); }
          else { const f = Emu.readRsDos(raw); const p = Emu.formats.identify('X.BIN', f[0].data); ok = ok && fmt === 'RS-DOS disk' && f[0].type === 'binary' && p.segments[0].addr === 0x7000 && p.exec === 0x7000 && same(p.segments[0].data, FILL); }
        }
        check(`${machine} ${type} ${ext}: ${d.name} loads back to the same program`, ok, `${d.name} ${d.bytes.length}`);
      }
    }
  }

  // ---------------- 4. the Session: what is offered, what a link holds ----------------
  {
    const s = fresh();
    check('a fresh machine has no file to share', s.fileShares.shareable() === null);
    s.load('ESCAPE.cas', cas());
    const f = s.fileShares.shareable();
    check('the person\'s tape: offered, a tape of 428 bytes on the Dragon 64', !!f && f.kind === 'tape' && f.size === '428 bytes' && f.machineName === 'Dragon 64', JSON.stringify(f && Object.assign({}, f, { bytes: undefined })));
    const card = s.fileShares.card({ autorun: false });
    // the built-in firmware has no BASIC to type CLOADM into: its links always start, and the sheet has no switch
    check('its card: the machine, its options, builtin BASIC (no ROMs), the name and type; it always starts (asked not to)', f.alwaysStarts === true && card.machine === 'dragon64' && card.basic === 'builtin'
      && card.type === 'cas' && card.name === 'ESCAPE.cas' && card.autorun === true && same(card.bytes, cas()), JSON.stringify(Object.assign({}, card, { bytes: undefined })));
    const l = await s.fileShares.link('https://cloadm.dev/play/', card);
    check('its link: a long link (#z=) whose byte 0 is 6, its length counted', /^https:\/\/cloadm\.dev\/play\/\?machine=dragon64.*#z=/.test(l.url) && !l.tooBig && l.chars === l.url.length
      && Buffer.from(l.url.split('#z=')[1], 'base64url')[0] === 6);
    // one of our own programs loaded after it: not offered
    s.load('2048.bin', dragonBin, { remember: false, program: { path: 'examples/2048.json', title: '2048', firmware: 'builtin', shareable: false } });
    check('one of the project\'s own programs loaded after it: nothing offered', s.fileShares.shareable() === null);
    s.load('fill.bin', dragonBin);
    check('the person\'s binary: offered as a program', s.fileShares.shareable().kind === 'program');
    // a cartridge: offered while it is in the port
    s.load('game.rom', cart);
    check('the person\'s cartridge: offered while plugged in, always starting', s.fileShares.shareable().kind === 'cartridge' && s.fileShares.card({ autorun: false }).autorun === true);
    s.takeOutCartridge();
    check('... and not once it is taken out', s.fileShares.shareable() === null);
    // on the built-in firmware a disk with no program to start is not offered (nothing could run it there)
    const empty = Emu.toVdk(Emu.dragonDosDisk([{ name: 'NOTES', ext: 'TXT', data: Uint8Array.from([0x48, 0x49]) }]), 40, 1);
    await s.drives.importImage('notes.vdk', empty, 1);
    check('on the built-in firmware, a disk with no program on it: not offered', s.fileShares.shareable() === null);
    s.drives.eject(1);
    // a disk whose first binary is cut short (its header gives 14 bytes, the file holds 13), a whole one after it: on the
    // built-in firmware it starts nothing (never GOOD.BIN in its place), so it is not offered, a card of it is refused
    // saying why, and a link of it can't be made
    const cutDisk = Emu.toVdk(Emu.dragonDosDisk([{ name: 'CUT', ext: 'BIN', data: dragonBin.subarray(0, 9 + 13) }, { name: 'GOOD', ext: 'BIN', data: Emu.formats.writeDragonDos([{ addr: 0x4000, data: FILL }], 0x4000) }]), 40, 1);
    const CUT_WHY = 'cut.vdk starts no program on the built-in firmware: CUT.BIN is a DragonDOS binary 1 byte shorter than its header says (the header gives 14 bytes of data, the file holds 13)';
    await s.drives.importImage('cut.vdk', cutDisk, 1);
    check('on the built-in firmware, a disk whose first binary is cut short: not offered', s.fileShares.shareable() === null);
    s.drives.eject(1);
    const cutCard = (() => { try { s.fileShares.cardOf('cut.vdk', cutDisk); return null; } catch (e) { return e.message; } })();
    check('... a card of it is refused, saying which file is short and by how much', cutCard === `${CUT_WHY}.`, cutCard);
    const cutLink = await rejects(Emu.encodeLink(s.fileShares.linkOf({ machine: 'dragon64', config: s.shareConfig(s.shownMachine), basic: 'builtin', name: 'cut.vdk', type: 'vdk', autorun: true, bytes: cutDisk })));
    check('... and a link of it can\'t be made, for the same reason', !!cutLink && cutLink.message === `Can't make this link: ${CUT_WHY}.`, cutLink && cutLink.message);
    check('... and Run would start nothing on it (builtinRunStart: no exec, and why)', (() => {
      const at = Emu.builtinRunStart({ firmware: 'builtin', machine: 'dragon64', open: { start: { program: null, build: null, files: [{ name: 'cut.vdk', type: 'vdk', put: 'drive', drive: 0, data: cutDisk }] } } });
      return at.exec === null && /^CUT\.BIN is a DragonDOS binary 1 byte shorter/.test(at.why);
    })());
    // a disk: offered while it is in its drive
    await s.drives.importImage('fill.vdk', vdk, 0);
    check('the person\'s disk: offered while it is in a drive', s.fileShares.shareable().kind === 'disk');
    s.drives.eject(0);
    check('... and not once it is ejected', s.fileShares.shareable() === null);
    // a big file: no link, its length said
    s.load('big.bin', big.bytes);
    const bl = await s.fileShares.link('https://cloadm.dev/play/', s.fileShares.card());
    check('a file over the cap: no link, and how long it would be', bl.tooBig && bl.url === '' && bl.chars > 87000, `${bl.tooBig} ${bl.url.length} ${bl.chars}`);
    // the MC-10 family: not offered
    const mc = fresh('mc10');
    mc.load('fill.c10', Emu.buildCas([{ name: 'FILL', type: 'binary', load: 0x5000, exec: 0x5000, data: Uint8Array.from([0x20, 0xFE]) }], { family: 'mc10' }));
    check('an MC-10 tape: not offered (Dragons and CoCos only)', mc.fileShares.shareable() === null);
    // with the machine's ROMs in use (our stand-in BASIC): basic 'microsoft'
    const w = fresh('coco');
    for (const [k, v] of Object.entries(build(Emu, 'coco'))) w.roms.put('coco', k, v, `${k}.rom`);
    w.switchMachine('coco', undefined, { menu: false });
    w.load('fill.bin', decbBin);
    check('on the machine\'s own ROMs: the link says microsoft, and the switch is the person\'s (off is kept)', w.shownMachine.hasRom && w.fileShares.card().basic === 'microsoft'
      && w.fileShares.shareable().alwaysStarts === false && w.fileShares.card({ autorun: false }).autorun === false);
  }

  // ---------------- 5. the recipient ----------------
  {
    const open = async (card, s = fresh('coco3')) => ({ s, info: await s.fileShares.open(await viaLink(s, (card))) });
    const base = { machine: 'dragon64', config: { cpu: '6809', ram: 64, ssc: 'none' }, basic: 'builtin' };
    // Run (Session.runLink), then a few frames
    const go = (x) => { x.runLink(); x.runFrames(5); };
    // the arrival card a file's info makes (js/arrival-text.js), as "headline / body"; null for none (after Run)
    const said = (info) => { const c = Emu.arrivalCard({ kind: 'long', id: null, machine: info.machineName, program: null, file: info, run: info.state === 'ready' ? 'waiting' : 'done' }); return c ? `${c.head} / ${c.body}` : null; };
    const primary = (info) => Emu.arrivalCard({ kind: 'long', id: null, machine: info.machineName, program: null, file: info, run: 'waiting' }).primary.label;
    let { s, info } = await open(Object.assign({}, base, { name: 'ESCAPE.cas', type: 'cas', autorun: true, bytes: cas() }));
    check('a tape on the built-in firmware: a fresh Dragon 64 without ROMs, in the deck, waiting for Run; "It\'s in the tape deck, not started. Press Run to load and start it."', s.shownMachine.id === 'dragon64' && !s.shownMachine.hasRom
      && info.state === 'ready' && s.linkHeld && said(info) === 'Someone sent you ESCAPE.cas, a tape / It\'s in the tape deck, not started. Press Run to load and start it.', said(info));
    // the held tape (Session.tapeHeld): the deck's words say it waits for Run, whatever the held machine's motor bit is
    const heldSays = Emu.tapeSays(s.tapeStatus(), { held: s.tapeHeld });
    check('... the deck held for Run: Session.tapeHeld, and the deck says "Waiting for Run · N blocks", not "Loading"', s.tapeHeld && /^Waiting for Run · \d+ blocks?$/.test(heldSays), heldSays);
    go(s);
    check('... Run ends the hold (Session.tapeHeld false)', !s.tapeHeld);
    check('... Run starts it: the program ran', info.state === 'running' && screenAll(s, 0x41));
    check('... and after Run the card goes (no card says it is running)', said(s.arrivedFromLink.file) === null);
    check('... and the recipient has nothing of theirs to share from it', s.fileShares.shareable() === null);
    // Start from the beginning: the program's screen changed, then a fresh machine from the link's bytes
    const before = s.shownMachine;
    for (let i = 0; i < 0x200; i++) s.shownMachine.poke(0x400 + i, 0x20);
    s.shownMachine.poke(0x7004, 0x5A);   // (the program now writes "Z")
    await s.fileShares.open(await viaLink(s, (Object.assign({}, base, { name: 'ESCAPE.cas', type: 'cas', autorun: true, bytes: cas() }))));
    go(s);
    check('starting again: a new machine, the program read again from the link (A again, not the changed Z)', s.shownMachine !== before && screenAll(s, 0x41) && s.readByte(0x7004) === 0x41);
    // a built-in-firmware link that says it does not start (hand-made: this page never writes one) starts on Run all
    // the same: there is no BASIC there to type CLOADM, EXEC or DIR into
    for (const [type, name, bytes] of [['cas', 'ESCAPE.cas', cas()], ['bin', 'fill.bin', dragonBin], ['vdk', 'fill.vdk', vdk]]) {
      ({ s, info } = await open(Object.assign({}, base, { name, type, autorun: false, bytes })));
      const ready = info.state === 'ready';
      go(s);
      check(`a built-in-firmware ${type} link with autorun false waits for Run and starts on it (no dead end at "type ..." on the built-in firmware)`, ready && info.state === 'running' && screenAll(s, 0x41), `${info.state} ${said(info)}`);
    }
    ({ s, info } = await open(Object.assign({}, base, { name: 'fill.bin', type: 'bin', autorun: true, bytes: dragonBin })));
    const binText = said(info);
    go(s);
    check('a binary: in memory, "It\'s loaded at $7000, not started."; Run runs it, and the card goes', binText === 'Someone sent you fill.bin, a program / It\'s loaded at $7000, not started.'
      && info.state === 'running' && screenAll(s, 0x41) && said(info) === null, binText);
    ({ s, info } = await open(Object.assign({}, base, { name: 'fill.vdk', type: 'vdk', autorun: true, bytes: vdk })));
    const diskText = said(info);
    go(s);
    check('a disk: in drive 1 (DragonDOS\'s number), for this visit only; Run reads its program off the disk and runs it', diskText === 'Someone sent you fill.vdk, a disk / It\'s in drive 1 for this visit only. It isn\'t added to your Library.'
      && info.state === 'running' && screenAll(s, 0x41) && said(info) === null, diskText);
    ({ s, info } = await open({ machine: 'coco', config: {}, basic: 'builtin', name: 'fill.dsk', type: 'dsk', autorun: true, bytes: dsk }));
    const dskText = said(info);
    go(s);
    check('an RS-DOS disk on a CoCo: in drive 0 (RS-DOS\'s number); Run runs its program', s.shownMachine.id === 'coco' && dskText === 'Someone sent you fill.dsk, a disk / It\'s in drive 0 for this visit only. It isn\'t added to your Library.'
      && info.state === 'running' && screenAll(s, 0x41), dskText);
    ({ s, info } = await open(Object.assign({}, base, { name: 'game.rom', type: 'rom', autorun: true, bytes: cart })));
    const cartText = said(info);
    go(s);
    check('a cartridge: in the port, "It\'s in the cartridge port, not started."; Run starts it, and the card goes', cartText === 'Someone sent you game.rom, a cartridge / It\'s in the cartridge port, not started.'
      && info.state === 'running' && screenAll(s, 0x43) && said(info) === null, cartText);
    // Microsoft BASIC with no ROMs here: the card waits
    ({ s, info } = await open(Object.assign({}, base, { basic: 'microsoft', name: 'ESCAPE.cas', type: 'cas', autorun: true, bytes: cas() })));
    check('Microsoft BASIC and no ROMs here: it waits; "It runs on Microsoft BASIC, so it needs the Dragon 64 ROMs. Add them once and it opens here."', info.state === 'needs-roms' && s.shownMachine.id === 'dragon64'
      && said(info) === 'Someone sent you ESCAPE.cas, a tape / It runs on Microsoft BASIC, so it needs the Dragon 64 ROMs. Add them once and it opens here.', said(info));
    s.touch(s.personMachine);
    check('... and a key on the machine does not take the card away', !!s.arrivedFromLink && s.arrivedFromLink.file.state === 'needs-roms');
    // with the stand-in ROMs stored, the same link opens on them: the tape loads through BASIC (CLOADM typed)
    for (const [k, v] of Object.entries(build(Emu, 'dragon64'))) s.roms.put('dragon64', k, v, `${k}.rom`);
    info = await s.fileShares.open(await viaLink(s, (Object.assign({}, base, { basic: 'microsoft', name: 'ESCAPE.cas', type: 'cas', autorun: false, bytes: cas() }))));
    check('... with the ROMs added it opens on them: in the deck, held for Run, which types CLOADM (the sender chose not to start it)', info.state === 'ready' && s.linkHeld && s.shownMachine.hasRom && !!s.shownMachine.deck.tape
      && JSON.stringify(info.steps) === '["CLOADM"]');
    check('... the card: in the tape deck, with Run, which only loads it (the start switched off: "Press Run to load it."; no "type CLOADM")', said(info) === 'Someone sent you ESCAPE.cas, a tape / It\'s in the tape deck, not started. Press Run to load it.' && primary(info) === 'Run', said(info));
    // a builtin link opens without the ROMs the recipient has
    info = await s.fileShares.open(await viaLink(s, (Object.assign({}, base, { name: 'ESCAPE.cas', type: 'cas', autorun: true, bytes: cas() }))));
    check('a built-in-firmware link opens on the built-in firmware even where the model\'s ROMs are stored (and waits for Run)', !s.shownMachine.hasRom && info.state === 'ready', `${s.shownMachine.hasRom} ${info.state}`);
    // on the ROMs with its steps: the card says what Run will type, and Run types it
    info = await s.fileShares.open(await viaLink(s, (Object.assign({}, base, { basic: 'microsoft', name: 'ESCAPE.cas', type: 'cas', autorun: true, bytes: cas() }))));
    check('on the ROMs, a tape that starts: in the deck; Run types "CLOADM, then EXEC"', info.state === 'ready' && s.shownMachine.hasRom && !!s.shownMachine.deck.tape
      && JSON.stringify(info.steps) === '["CLOADM","EXEC"]' && said(info) === 'Someone sent you ESCAPE.cas, a tape / It\'s in the tape deck, not started. Press Run to load and start it.', said(info));
    // a binary that waits, on ROMs: in memory, not run, and EXEC's address is set to the program's start
    info = await s.fileShares.open(await viaLink(s, (Object.assign({}, base, { basic: 'microsoft', name: 'fill.bin', type: 'bin', autorun: false, bytes: dragonBin }))));
    s.runFrames(3);
    check('a binary on BASIC whose sender chose not to start it: at $7000, not run, EXEC\'s address ($9D-$9E) its start; "It\'s loaded at $7000, not started."; Run types EXEC', info.state === 'ready' && s.readByte(0x7000) === 0x8E
      && !screenAll(s, 0x41) && s.readByte(0x9D) === 0x70 && s.readByte(0x9E) === 0x00 && JSON.stringify(info.steps) === '["EXEC"]' && said(info) === 'Someone sent you fill.bin, a program / It\'s loaded at $7000, not started.', said(info));
    // a disk that waits on BASIC, with no disk ROM here: the card names the disk ROM it needs, and stays
    info = await s.fileShares.open(await viaLink(s, (Object.assign({}, base, { basic: 'microsoft', name: 'fill.vdk', type: 'vdk', autorun: false, bytes: vdk }))));
    check('a Dragon disk that waits, with no disk ROM here: "It runs on DragonDOS, so it needs the DragonDOS ROM. Add it once and it opens here."', info.state === 'needs-dos' && s.drives.status().drives.some((d) => d.drive === 0 && d.file === 'fill.vdk')
      && said(info) === 'Someone sent you fill.vdk, a disk / It runs on DragonDOS, so it needs the DragonDOS ROM. Add it once and it opens here.', said(info));
    s.touch(s.personMachine);
    check('... and a key on the machine does not take that card away', !!s.arrivedFromLink && s.arrivedFromLink.file.state === 'needs-dos');
    // with a disk ROM (synthetic bytes standing in for the person's own: nothing here runs it) the disk waits for DIR
    s.roms.put('dragondos', 'rom', new Uint8Array(0x2000).fill(0x12), 'ddos.rom');
    info = await s.fileShares.open(await viaLink(s, (Object.assign({}, base, { basic: 'microsoft', name: 'fill.vdk', type: 'vdk', autorun: false, bytes: vdk }))));
    check('a Dragon disk whose sender chose not to start it, with a disk ROM: in the first drive, "drive 1" (DragonDOS numbers it 1); its button lists the disk (DIR)', info.state === 'ready'
      && s.drives.status().drives.some((d) => d.drive === 0 && d.file === 'fill.vdk') && said(info) === 'Someone sent you fill.vdk, a disk / It\'s in drive 1 for this visit only. It isn\'t added to your Library.'
      && JSON.stringify(info.steps) === '["DIR"]' && primary(info) === 'List the disk', said(info));
    // the same on a CoCo (the stand-in BASIC and a synthetic disk ROM): RS-DOS counts its first drive as 0
    const c = fresh('coco3');
    for (const [k, v] of Object.entries(build(Emu, 'coco'))) c.roms.put('coco', k, v, `${k}.rom`);
    const cocoDisk = { machine: 'coco', config: {}, basic: 'microsoft', name: 'fill.dsk', type: 'dsk', autorun: false, bytes: dsk };
    info = await c.fileShares.open(await viaLink(c, (cocoDisk)));
    check('a CoCo disk that waits, with no disk ROM here: "It runs on Disk BASIC (RS-DOS), so it needs the Disk BASIC ROM. Add it once and it opens here."', info.state === 'needs-dos'
      && said(info) === 'Someone sent you fill.dsk, a disk / It runs on Disk BASIC (RS-DOS), so it needs the Disk BASIC ROM. Add it once and it opens here.', said(info));
    // nothing here at all: the card names both what the disk and the machine need (never half of it); synthetic bytes
    // stand in for the person's own ROMs below, and nothing here runs them
    const dragonDisk = Object.assign({}, base, { basic: 'microsoft', name: 'fill.vdk', type: 'vdk', autorun: false, bytes: vdk });
    const both = fresh('coco3');
    info = await both.fileShares.open(await viaLink(both, (dragonDisk)));
    check('a Dragon disk on Microsoft BASIC, no ROMs at all here: "It runs on DragonDOS, so it needs the Dragon 64 ROMs and the DragonDOS ROM. Add them once and it opens here."', info.state === 'needs-both'
      && said(info) === 'Someone sent you fill.vdk, a disk / It runs on DragonDOS, so it needs the Dragon 64 ROMs and the DragonDOS ROM. Add them once and it opens here.', said(info));
    both.touch(both.personMachine);
    check('... and a key on the machine does not take that card away', !!both.arrivedFromLink && both.arrivedFromLink.file.state === 'needs-both');
    // the BASIC ROMs added: what is left is the disk ROM
    for (const [k, v] of Object.entries(build(Emu, 'dragon64'))) both.roms.put('dragon64', k, v, `${k}.rom`);
    info = await both.fileShares.open(await viaLink(both, (dragonDisk)));
    check('... the BASIC ROMs added, the card names what is left: "...so it needs the DragonDOS ROM."', info.state === 'needs-dos'
      && said(info) === 'Someone sent you fill.vdk, a disk / It runs on DragonDOS, so it needs the DragonDOS ROM. Add it once and it opens here.', said(info));
    // only the BASIC ROMs missing (a disk ROM stored): the program card's own words
    const basicOnly = fresh('coco3');
    basicOnly.roms.put('dragondos', 'rom', new Uint8Array(0x2000).fill(0x12), 'ddos.rom');
    info = await basicOnly.fileShares.open(await viaLink(basicOnly, (dragonDisk)));
    check('a Dragon disk with a disk ROM but no BASIC ROMs here: "It runs on Microsoft BASIC, so it needs the Dragon 64 ROMs."', info.state === 'needs-roms'
      && said(info) === 'Someone sent you fill.vdk, a disk / It runs on Microsoft BASIC, so it needs the Dragon 64 ROMs. Add them once and it opens here.', said(info));
    const bothCoco = fresh('dragon64');
    info = await bothCoco.fileShares.open(await viaLink(bothCoco, (cocoDisk)));
    check('a CoCo disk on Microsoft BASIC, no ROMs at all here: "It runs on Disk BASIC (RS-DOS), so it needs the CoCo 1/2 ROMs and the Disk BASIC ROM."', info.state === 'needs-both'
      && said(info) === 'Someone sent you fill.dsk, a disk / It runs on Disk BASIC (RS-DOS), so it needs the CoCo 1/2 ROMs and the Disk BASIC ROM. Add them once and it opens here.', said(info));
    c.roms.put('rsdos', 'rom', new Uint8Array(0x2000).fill(0x12), 'disk11.rom');
    info = await c.fileShares.open(await viaLink(c, (cocoDisk)));
    check('a CoCo disk whose sender chose not to start it, with a disk ROM: in the first drive, "drive 0" (RS-DOS numbers it 0); List the disk', info.state === 'ready' && c.shownMachine.id === 'coco'
      && c.drives.status().drives.some((d) => d.drive === 0 && d.file === 'fill.dsk') && said(info) === 'Someone sent you fill.dsk, a disk / It\'s in drive 0 for this visit only. It isn\'t added to your Library.'
      && primary(info) === 'List the disk', said(info));
  }

  // ---------------- a link's disk never waits on the store ----------------
  // It is mounted from memory (Drives.mountTransient): the open asks the media store for nothing, so no switch can
  // land in the middle of it; a switch after it ends the link's arrival, as any switch does, and takes nothing of the
  // link's to the machine switched to.
  {
    const card = { machine: 'dragon64', config: { cpu: '6809', ram: 64, ssc: 'none' }, basic: 'microsoft', name: 'fill.vdk', type: 'vdk', autorun: false, bytes: vdk };
    const s = fresh('coco3');
    for (const [k, v] of Object.entries(build(Emu, 'dragon64'))) s.roms.put('dragon64', k, v, `${k}.rom`);
    s.roms.put('dragondos', 'rom', new Uint8Array(0x2000).fill(0x12), 'ddos.rom');
    const link = await viaLink(s, (card));
    const asked = [];
    for (const k of ['write', 'read', 'readRange', 'stat', 'list', 'remove']) {
      if (typeof s.media[k] !== 'function') continue;
      const orig = s.media[k].bind(s.media);
      s.media[k] = (...a) => { asked.push(`${k} ${a[0]}`); return orig(...a); };
    }
    const info = await s.fileShares.open(link);
    check('a link\'s disk opens without asking the media store anything (mounted from memory)', info.state === 'ready' && asked.filter((x) => /disks\//.test(x)).length === 0
      && s.drives.status().drives.some((d) => d.drive === 0 && d.file === 'fill.vdk' && d.stored === false), JSON.stringify(asked));
    s.switchMachine('coco', undefined, { menu: false });
    const r = { machine: s.shownMachine.id, arrival: !!s.arrivedFromLink, loaded: s.drives.status().drives.filter((d) => d.file).map((d) => d.file), stored: (await s.drives.list()).some((f) => /fill\.vdk$/i.test(f.name)) };
    check('a switch after it: no arrival, nothing of the link\'s in the machine switched to, and the Library never held the disk', r.machine === 'coco' && !r.arrival && r.loaded.length === 0 && !r.stored, JSON.stringify(r));
  }

  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL the suite threw:', e.stack); process.exitCode = 1; });
