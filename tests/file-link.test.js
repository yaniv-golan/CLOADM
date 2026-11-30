// Run: node tests/file-link.test.js
//
// "Share your program file" (js/file-share.js; js/media/snapshot.js, the program file link: a long link's byte 0 = 5;
// js/media/dos.js, the disks the downloads make). No ROMs: the programs are our own few bytes, built here (a 14-byte
// screen fill, as tests/link-freeze.test.js's), the cartridge is synthetic bytes, BASIC is the project's stand-ins.
//  * the format: a round trip for each type (cas, bin, vdk, dsk, ccc, rom); the 64 KB cap (encodeFileLink refuses a
//    link over it, the decoder refuses one, the Session gives no link and says how long it would be); a header of
//    version 2 and a link naming basic 'cloadm' (reserved) are "made by a newer CLOADM"; a link cut short, or with its
//    header changed, is damaged in exactly the brief's words; the sealer refuses kind 5, and a sealed object that says
//    kind 5 is a newer CLOADM's;
//  * older pages: the 0.4.2 release (its own js/, from the git tag) reads a kind-5 link as "made by a newer CLOADM"
//    through every reader the page tries, and this page's moment reader says it holds a program file;
//  * the downloads, against the formats' own descriptions (offsets worked out by hand from the DragonDOS and RS-DOS
//    layouts cited in js/media/dos.js) and back through the readers: the cassette reader (formats.identify, wavToCas),
//    readDragonDos and readRsDos, and detectMedia's directory-track test;
//  * the Session: what is offered to share (the person's tape, disk, binary or cartridge; not one of our own
//    programs, not the MC-10, not a disk taken out), what a link holds (builtin or microsoft), and the recipient: it
//    runs, waits in the deck / drive / memory with the card's exact words, waits for ROMs, and Start from the
//    beginning opens a fresh machine from the link's bytes.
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
// a container written by hand, as the format describes it: u32 LE header length, the JSON, the file
const container = async (json, file) => {
  const h = Buffer.from(JSON.stringify(json)), box = Buffer.alloc(4 + h.length + file.length);
  box.writeUInt32LE(h.length, 0); h.copy(box, 4); Buffer.from(file).copy(box, 4 + h.length);
  const packed = require('zlib').deflateRawSync(box);
  return Uint8Array.from([5, ...packed]);
};

(async () => {
  // ---------------- 1. the format ----------------
  for (const [type, name, bytes] of [['cas', 'FILL.CAS', cas()], ['bin', 'fill.bin', dragonBin], ['vdk', 'fill.vdk', vdk], ['dsk', 'fill.dsk', dsk], ['ccc', 'game.ccc', cart], ['rom', 'game.rom', cart]]) {
    const link = await Emu.encodeFileLink(Object.assign({}, header, { name, type, bytes }));
    const back = await Emu.decodeFileLink(link);
    check(`round trip ${type}: byte 0 is 5, and the header and the file's bytes come back exactly`, link[0] === 5 && back.type === type && back.name === name && back.machine === 'dragon64'
      && back.basic === 'builtin' && back.autorun === true && JSON.stringify(back.config) === JSON.stringify(header.config) && same(back.bytes, bytes), JSON.stringify(Object.assign({}, back, { bytes: back.bytes.length })));
    check(`round trip ${type}: the container is the one the format describes (deflate-raw of u32 LE length, JSON header, the file)`, (() => {
      const box = require('zlib').inflateRawSync(Buffer.from(link.subarray(1))), j = box.readUInt32LE(0), h = JSON.parse(box.subarray(4, 4 + j).toString('utf8'));
      return h.format === 'cloadm-file' && h.version === 1 && Object.keys(h).join() === 'format,version,machine,config,basic,name,type,autorun' && same(box.subarray(4 + j), bytes);
    })());
  }
  // a hand-written container opens too (the decoder reads the format, not only our encoder's output)
  const hand = await container({ format: 'cloadm-file', version: 1, machine: 'coco', config: {}, basic: 'microsoft', name: 'x.bin', type: 'bin', autorun: false }, decbBin);
  const hb = await Emu.decodeFileLink(hand);
  check('a container written by hand from the format\'s description opens', hb.machine === 'coco' && hb.basic === 'microsoft' && hb.autorun === false && same(hb.bytes, decbBin));
  // forward compatibility: version 1 readers ignore header keys they don't know (a change older pages must not silently
  // ignore raises `version`)
  const extra = await Emu.decodeFileLink(await container({ format: 'cloadm-file', version: 1, machine: 'dragon64', config: {}, basic: 'builtin', name: 'f.cas', type: 'cas', autorun: true, later: { any: 'thing' } }, cas()));
  check('a version-1 header carrying a key this page doesn\'t know opens (the key is ignored)', extra.name === 'f.cas' && same(extra.bytes, cas()) && !('later' in extra));
  // writing refuses what it may not write: 'cloadm' (reserved), an unknown type, a bad name, no bytes
  for (const [what, bad] of [['basic cloadm (reserved, never written yet)', { basic: 'cloadm' }], ['type wav', { type: 'wav' }], ['a name with /', { name: 'a/b.cas' }], ['no bytes', { bytes: new Uint8Array(0) }], ['autorun not a boolean', { autorun: 1 }]]) {
    const e = await rejects(Emu.packFileLink(Object.assign({}, header, { name: 'f.cas', type: 'cas', bytes: cas() }, bad)));
    check(`the writer refuses ${what}`, e instanceof Emu.SnapshotError, e && e.message);
  }

  // the cap: 64 KB of packed payload
  check('the cap is 64 KB of packed payload', Emu.FILE_LINK_MAX === 65536);
  // bytes that do not compress (SHA-256 in counter mode: the same every run)
  const noise = new Uint8Array(70016);
  for (let i = 0; i < noise.length / 32; i++) noise.set(require('crypto').createHash('sha256').update(`cloadm ${i}`).digest(), i * 32);
  const big = Object.assign({}, header, { name: 'big.bin', type: 'bin', bytes: Uint8Array.from([0x55, 2, 0x10, 0, 0x11, 0x70, 0x10, 0, 0xAA, ...noise.subarray(0, 70000 - 9)]) });
  const packedBig = await Emu.packFileLink(big);
  const over = await rejects(Emu.encodeFileLink(big));
  check('a file that packs to more than 64 KB: no link is made', packedBig.length - 1 > 65536 && Emu.fileLinkTooBig(packedBig) && over instanceof Emu.SnapshotError, over && over.message);
  check('... and a link over the cap is not read either (damaged)', ((await rejects(Emu.decodeFileLink(packedBig))) || {}).message === Emu.FILE_DAMAGED);
  // just under the cap, a link is made
  const under = Object.assign({}, big, { bytes: big.bytes.subarray(0, 60000) });
  check('a file that packs to just under 64 KB: a link is made and opens', same((await Emu.decodeFileLink(await Emu.encodeFileLink(under))).bytes, under.bytes));
  // a big disk that compresses well makes a link
  const blank = Emu.toVdk(Emu.dragonDosDisk([{ name: 'FILL', ext: 'BIN', data: dragonBin }]), 40, 1);
  check('a 184 KB disk that packs small makes a short-enough link', (await Emu.encodeFileLink(Object.assign({}, header, { name: 'd.vdk', type: 'vdk', bytes: blank }))).length < 4096);

  // newer, damaged
  const newer = (e) => e instanceof Emu.SnapshotError && /made by a newer CLOADM|needs a newer CLOADM/.test(e.message);
  const v2 = await rejects(Emu.decodeFileLink(await container({ format: 'cloadm-file', version: 2, machine: 'dragon64', config: {}, basic: 'builtin', name: 'f.cas', type: 'cas', autorun: true, more: 1 }, cas())));
  check('a header of version 2: "made by a newer CLOADM"', newer(v2) && /made by a newer CLOADM/.test(v2.message), v2 && v2.message);
  const cl = await rejects(Emu.decodeFileLink(await container({ format: 'cloadm-file', version: 1, machine: 'dragon64', config: {}, basic: 'cloadm', name: 'f.cas', type: 'cas', autorun: true }, cas())));
  check('basic \'cloadm\' (reserved for CLOADM\'s own BASIC): the link needs a newer CLOADM', newer(cl), cl && cl.message);
  const good = await Emu.encodeFileLink(Object.assign({}, header, { name: 'FILL.CAS', type: 'cas', bytes: cas() }));
  const DAMAGED = 'This link\'s program file is damaged: it was cut short or changed on the way.';
  for (const [what, bytes] of [['cut short', good.subarray(0, good.length - 6)], ['cut to its first byte', good.subarray(0, 1)], ['a byte changed in the middle', (() => { const b = good.slice(); b[Math.floor(b.length / 2)] ^= 0x5A; return b; })()],
    ['a header of another format', await container({ format: 'cloadm-basic', version: 1 }, cas())], ['a header that is not JSON', Uint8Array.from([5, ...require('zlib').deflateRawSync(Buffer.from([3, 0, 0, 0, 0x7B, 0x7B, 0x7B, 1]))])],
    ['no file after the header', await container({ format: 'cloadm-file', version: 1, machine: 'dragon64', config: {}, basic: 'builtin', name: 'f.cas', type: 'cas', autorun: true }, new Uint8Array(0))],
    ['an unknown type', await container({ format: 'cloadm-file', version: 1, machine: 'dragon64', config: {}, basic: 'builtin', name: 'f.wav', type: 'wav', autorun: true }, cas())],
    ['a BASIC that is none of the three', await container({ format: 'cloadm-file', version: 1, machine: 'dragon64', config: {}, basic: 'tandy', name: 'f.cas', type: 'cas', autorun: true }, cas())]]) {
    const e = await rejects(Emu.decodeFileLink(bytes));
    check(`${what}: damaged, in those words`, e instanceof Emu.SnapshotError && e.message === DAMAGED, e && e.message);
  }
  // through the Session: a SessionError with the same words; a machine this CLOADM lacks, or a config it doesn't take
  const sr = fresh();
  const viaHash = async (bytes) => rejects(sr.fileShares.read(`#z=${Buffer.from(bytes).toString('base64url')}`));
  check('the Session says a cut link is damaged, in those words', ((await viaHash(good.subarray(0, good.length - 6))) || {}).message === DAMAGED);
  check('the Session says a version-2 link is from a newer CLOADM', /made by a newer CLOADM/.test(((await viaHash(await container({ format: 'cloadm-file', version: 2 }, cas()))) || {}).message || ''));
  check('a machine CLOADM doesn\'t have: refused', /machine this CLOADM doesn't have/.test(((await viaHash(await Emu.encodeFileLink(Object.assign({}, header, { machine: 'zx81', name: 'f.cas', type: 'cas', bytes: cas() })))) || {}).message || ''));
  check('an option the model doesn\'t take: damaged', ((await viaHash(await Emu.encodeFileLink(Object.assign({}, header, { config: { ram: 48 }, name: 'f.cas', type: 'cas', bytes: cas() })))) || {}).message === DAMAGED);
  check('a moment\'s link is not a program file (read gives null)', (await sr.fileShares.read(`#z=${Buffer.from(Uint8Array.from([1, 2, 3])).toString('base64url')}`)) === null);

  // never sealed
  const sealErr = await rejects(Emu.sealMoment(good, 5));
  check('the sealer refuses kind 5, in its words: a program file is never put in a short link', sealErr instanceof Emu.LinkCryptoError
    && sealErr.message === 'A program file is never put in a short link: it goes only in a long link, and is never uploaded.' && Emu.NEVER_SEALED.includes(5), sealErr && sealErr.message);
  check('SEALED_KIND has no 5', !Object.values(Emu.SEALED_KIND).includes(5));
  const fakeSealed = Uint8Array.from([1, 5, ...new Array(40).fill(0)]);
  const headErr = (() => { try { Emu.sealedHead(fakeSealed); return null; } catch (e) { return e; } })();
  check('a sealed object that says kind 5 is read as a newer CLOADM\'s (sealed kinds 5-31 stay reserved)', headErr && /newer CLOADM/.test(headErr.message), headErr && headErr.message);
  // this page's moment reader, given a program file link
  const asMoment = await rejects(Emu.decodeLongLink(good));
  check('this page\'s moment reader says the link holds a program file', asMoment && asMoment.message === 'This link holds a program file, not a moment.', asMoment && asMoment.message);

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
        const hash = `#z=${Buffer.from(good).toString('base64url')}`;
        // the order 0.4.2's page tries them (js/ui/main.js): program, postcard, source, then the moment
        const prog = await o.readProgramLink(hash), pc = await o.postcards.read(hash), src = await o.sources.read(hash);
        const snapErr = await rejects(o.readSnapshotLink(hash));
        check('0.4.2 (from its tag): no program, postcard or source reader takes a kind-5 link', prog === null && pc === null && src === null);
        check('0.4.2: its moment reader says the link was made by a newer CLOADM', snapErr instanceof Old.SessionError && /This link was made by a newer CLOADM \(link format 5; this page reads 1\)/.test(snapErr.message), snapErr && snapErr.message);
        const oldShort = await rejects(Old.sealMoment(good, 5));
        check('0.4.2: had nothing to seal a kind 5 with either', !!oldShort);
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
    check('its link: a long link (#z=) whose byte 0 is 5, its length counted', /^https:\/\/cloadm\.dev\/play\/\?machine=dragon64.*#z=/.test(l.url) && !l.tooBig && l.chars === l.url.length
      && Buffer.from(l.url.split('#z=')[1], 'base64url')[0] === 5);
    // one of our own programs loaded after it: not offered
    s.load('2048.bin', dragonBin, { remember: false, ours: true });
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
    const open = async (card, s = fresh('coco3')) => ({ s, info: await s.fileShares.open(await s.fileShares.fromBytes(await Emu.encodeFileLink(card))) });
    const base = { machine: 'dragon64', config: { cpu: '6809', ram: 64, ssc: 'none' }, basic: 'builtin' };
    let { s, info } = await open(Object.assign({}, base, { name: 'ESCAPE.cas', type: 'cas', autorun: true, bytes: cas() }));
    s.runFrames(5);
    check('a tape that starts: a fresh Dragon 64 on the built-in firmware, the program ran', s.shownMachine.id === 'dragon64' && !s.shownMachine.hasRom && info.state === 'running' && screenAll(s, 0x41));
    check('... the card: "Someone sent you ESCAPE.cas (a tape). It\'s running."', Emu.fileArrivalText(s.arrivedFromLink.file) === 'Someone sent you ESCAPE.cas (a tape). It\'s running.');
    check('... and the recipient has nothing of theirs to share from it', s.fileShares.shareable() === null);
    // Start from the beginning: the program's screen changed, then a fresh machine from the link's bytes
    const before = s.shownMachine;
    for (let i = 0; i < 0x200; i++) s.shownMachine.poke(0x400 + i, 0x20);
    s.shownMachine.poke(0x7004, 0x5A);   // (the program now writes "Z")
    await s.fileShares.open(await s.fileShares.fromBytes(await Emu.encodeFileLink(Object.assign({}, base, { name: 'ESCAPE.cas', type: 'cas', autorun: true, bytes: cas() }))));
    s.runFrames(5);
    check('starting again: a new machine, the program read again from the link (A again, not the changed Z)', s.shownMachine !== before && screenAll(s, 0x41) && s.readByte(0x7004) === 0x41);
    // a built-in-firmware link that says it does not start (hand-made: this page never writes one) starts all the same:
    // there is no BASIC there to type CLOADM, EXEC or DIR into
    for (const [type, name, bytes] of [['cas', 'ESCAPE.cas', cas()], ['bin', 'fill.bin', dragonBin], ['vdk', 'fill.vdk', vdk]]) {
      ({ s, info } = await open(Object.assign({}, base, { name, type, autorun: false, bytes })));
      s.runFrames(5);
      check(`a built-in-firmware ${type} link with autorun false starts anyway (no dead end at "type ..." on the built-in firmware)`, info.state === 'running' && screenAll(s, 0x41), `${info.state} ${Emu.fileArrivalText(info)}`);
    }
    ({ s, info } = await open(Object.assign({}, base, { name: 'fill.bin', type: 'bin', autorun: true, bytes: dragonBin })));
    s.runFrames(5);
    check('a binary that starts: it ran; "(a program). It\'s running."', info.state === 'running' && screenAll(s, 0x41) && Emu.fileArrivalText(info) === 'Someone sent you fill.bin (a program). It\'s running.');
    ({ s, info } = await open(Object.assign({}, base, { name: 'fill.vdk', type: 'vdk', autorun: true, bytes: vdk })));
    s.runFrames(5);
    check('a disk that starts: its program read off the disk and run', info.state === 'running' && screenAll(s, 0x41) && Emu.fileArrivalText(info) === 'Someone sent you fill.vdk (a disk). It\'s running.');
    ({ s, info } = await open({ machine: 'coco', config: {}, basic: 'builtin', name: 'fill.dsk', type: 'dsk', autorun: true, bytes: dsk }));
    s.runFrames(5);
    check('an RS-DOS disk that starts, on a CoCo: its program run', s.shownMachine.id === 'coco' && info.state === 'running' && screenAll(s, 0x41));
    ({ s, info } = await open(Object.assign({}, base, { name: 'game.rom', type: 'rom', autorun: true, bytes: cart })));
    s.runFrames(5);
    check('a cartridge: plugged in and running; "(a cartridge). It\'s running."', info.state === 'running' && screenAll(s, 0x43) && Emu.fileArrivalText(info) === 'Someone sent you game.rom (a cartridge). It\'s running.');
    // Microsoft BASIC with no ROMs here: the card waits
    ({ s, info } = await open(Object.assign({}, base, { basic: 'microsoft', name: 'ESCAPE.cas', type: 'cas', autorun: true, bytes: cas() })));
    check('Microsoft BASIC and no ROMs here: it waits; "This program runs on Microsoft BASIC, so it needs the Dragon 64 ROMs."', info.state === 'needs-roms' && s.shownMachine.id === 'dragon64'
      && Emu.fileArrivalText(info) === 'This program runs on Microsoft BASIC, so it needs the Dragon 64 ROMs.');
    s.touch(s.personMachine);
    check('... and a key on the machine does not take the card away', !!s.arrivedFromLink && s.arrivedFromLink.file.state === 'needs-roms');
    // with the stand-in ROMs stored, the same link opens on them: the tape loads through BASIC (CLOADM typed)
    for (const [k, v] of Object.entries(build(Emu, 'dragon64'))) s.roms.put('dragon64', k, v, `${k}.rom`);
    info = await s.fileShares.open(await s.fileShares.fromBytes(await Emu.encodeFileLink(Object.assign({}, base, { basic: 'microsoft', name: 'ESCAPE.cas', type: 'cas', autorun: false, bytes: cas() }))));
    check('... with the ROMs added it opens on them: in the deck, waiting for CLOADM', info.state === 'waiting' && s.shownMachine.hasRom && !!s.shownMachine.deck.tape);
    check('... "It\'s in the deck: type CLOADM."', Emu.fileArrivalText(info) === 'Someone sent you ESCAPE.cas (a tape). It\'s in the deck: type CLOADM.', Emu.fileArrivalText(info));
    // a builtin link opens without the ROMs the recipient has
    info = await s.fileShares.open(await s.fileShares.fromBytes(await Emu.encodeFileLink(Object.assign({}, base, { name: 'ESCAPE.cas', type: 'cas', autorun: true, bytes: cas() }))));
    check('a built-in-firmware link opens on the built-in firmware even where the model\'s ROMs are stored', !s.shownMachine.hasRom && info.state === 'running', `${s.shownMachine.hasRom} ${info.state}`);
    // a binary that waits, on ROMs: in memory, not run, and EXEC's address is set to the program's start
    info = await s.fileShares.open(await s.fileShares.fromBytes(await Emu.encodeFileLink(Object.assign({}, base, { basic: 'microsoft', name: 'fill.bin', type: 'bin', autorun: false, bytes: dragonBin }))));
    s.runFrames(3);
    check('a binary that waits on BASIC: at $7000, not run, EXEC\'s address ($9D-$9E) its start; "It\'s loaded at $7000: type EXEC."', info.state === 'waiting' && s.readByte(0x7000) === 0x8E
      && !screenAll(s, 0x41) && s.readByte(0x9D) === 0x70 && s.readByte(0x9E) === 0x00 && Emu.fileArrivalText(info) === 'Someone sent you fill.bin (a program). It\'s loaded at $7000: type EXEC.', Emu.fileArrivalText(info));
    // a disk that waits on BASIC, with no disk ROM here: the card names the disk ROM it needs, and stays
    info = await s.fileShares.open(await s.fileShares.fromBytes(await Emu.encodeFileLink(Object.assign({}, base, { basic: 'microsoft', name: 'fill.vdk', type: 'vdk', autorun: false, bytes: vdk }))));
    check('a Dragon disk that waits, with no disk ROM here: "This disk runs on DragonDOS, so it needs the DragonDOS ROM."', info.state === 'needs-dos' && s.drives.status().drives.some((d) => d.drive === 0 && d.file === 'fill.vdk')
      && Emu.fileArrivalText(info) === 'This disk runs on DragonDOS, so it needs the DragonDOS ROM.', Emu.fileArrivalText(info));
    s.touch(s.personMachine);
    check('... and a key on the machine does not take that card away', !!s.arrivedFromLink && s.arrivedFromLink.file.state === 'needs-dos');
    // with a disk ROM (synthetic bytes standing in for the person's own: nothing here runs it) the disk waits for DIR
    s.roms.put('dragondos', 'rom', new Uint8Array(0x2000).fill(0x12), 'ddos.rom');
    info = await s.fileShares.open(await s.fileShares.fromBytes(await Emu.encodeFileLink(Object.assign({}, base, { basic: 'microsoft', name: 'fill.vdk', type: 'vdk', autorun: false, bytes: vdk }))));
    check('a Dragon disk that waits, with a disk ROM: in the first drive; "It\'s in drive 1: type DIR." (DragonDOS numbers it 1)', info.state === 'waiting'
      && s.drives.status().drives.some((d) => d.drive === 0 && d.file === 'fill.vdk') && Emu.fileArrivalText(info) === 'Someone sent you fill.vdk (a disk). It\'s in drive 1: type DIR.', Emu.fileArrivalText(info));
    // the same on a CoCo (the stand-in BASIC and a synthetic disk ROM): RS-DOS counts its first drive as 0
    const c = fresh('coco3');
    for (const [k, v] of Object.entries(build(Emu, 'coco'))) c.roms.put('coco', k, v, `${k}.rom`);
    const cocoDisk = { machine: 'coco', config: {}, basic: 'microsoft', name: 'fill.dsk', type: 'dsk', autorun: false, bytes: dsk };
    info = await c.fileShares.open(await c.fileShares.fromBytes(await Emu.encodeFileLink(cocoDisk)));
    check('a CoCo disk that waits, with no disk ROM here: "This disk runs on Disk BASIC (RS-DOS), so it needs the Disk BASIC ROM."', info.state === 'needs-dos'
      && Emu.fileArrivalText(info) === 'This disk runs on Disk BASIC (RS-DOS), so it needs the Disk BASIC ROM.', Emu.fileArrivalText(info));
    // nothing here at all: the card names both what the disk and the machine need (never half of it); synthetic bytes
    // stand in for the person's own ROMs below, and nothing here runs them
    const dragonDisk = Object.assign({}, base, { basic: 'microsoft', name: 'fill.vdk', type: 'vdk', autorun: false, bytes: vdk });
    const both = fresh('coco3');
    info = await both.fileShares.open(await both.fileShares.fromBytes(await Emu.encodeFileLink(dragonDisk)));
    check('a Dragon disk on Microsoft BASIC, no ROMs at all here: "This disk runs on DragonDOS, so it needs the Dragon 64 ROMs and the DragonDOS ROM."', info.state === 'needs-both'
      && Emu.fileArrivalText(info) === 'This disk runs on DragonDOS, so it needs the Dragon 64 ROMs and the DragonDOS ROM.', Emu.fileArrivalText(info));
    both.touch(both.personMachine);
    check('... and a key on the machine does not take that card away', !!both.arrivedFromLink && both.arrivedFromLink.file.state === 'needs-both');
    // the BASIC ROMs added: what is left is the disk ROM
    for (const [k, v] of Object.entries(build(Emu, 'dragon64'))) both.roms.put('dragon64', k, v, `${k}.rom`);
    info = await both.fileShares.open(await both.fileShares.fromBytes(await Emu.encodeFileLink(dragonDisk)));
    check('... the BASIC ROMs added, the card names what is left: "...so it needs the DragonDOS ROM."', info.state === 'needs-dos'
      && Emu.fileArrivalText(info) === 'This disk runs on DragonDOS, so it needs the DragonDOS ROM.', Emu.fileArrivalText(info));
    // only the BASIC ROMs missing (a disk ROM stored): the program card's own words
    const basicOnly = fresh('coco3');
    basicOnly.roms.put('dragondos', 'rom', new Uint8Array(0x2000).fill(0x12), 'ddos.rom');
    info = await basicOnly.fileShares.open(await basicOnly.fileShares.fromBytes(await Emu.encodeFileLink(dragonDisk)));
    check('a Dragon disk with a disk ROM but no BASIC ROMs here: "This program runs on Microsoft BASIC, so it needs the Dragon 64 ROMs."', info.state === 'needs-roms'
      && Emu.fileArrivalText(info) === 'This program runs on Microsoft BASIC, so it needs the Dragon 64 ROMs.', Emu.fileArrivalText(info));
    const bothCoco = fresh('dragon64');
    info = await bothCoco.fileShares.open(await bothCoco.fileShares.fromBytes(await Emu.encodeFileLink(cocoDisk)));
    check('a CoCo disk on Microsoft BASIC, no ROMs at all here: "This disk runs on Disk BASIC (RS-DOS), so it needs the CoCo 1/2 ROMs and the Disk BASIC ROM."', info.state === 'needs-both'
      && Emu.fileArrivalText(info) === 'This disk runs on Disk BASIC (RS-DOS), so it needs the CoCo 1/2 ROMs and the Disk BASIC ROM.', Emu.fileArrivalText(info));
    c.roms.put('rsdos', 'rom', new Uint8Array(0x2000).fill(0x12), 'disk11.rom');
    info = await c.fileShares.open(await c.fileShares.fromBytes(await Emu.encodeFileLink(cocoDisk)));
    check('a CoCo disk that waits, with a disk ROM: in the first drive; "It\'s in drive 0: type DIR." (RS-DOS numbers it 0)', info.state === 'waiting' && c.shownMachine.id === 'coco'
      && c.drives.status().drives.some((d) => d.drive === 0 && d.file === 'fill.dsk') && Emu.fileArrivalText(info) === 'Someone sent you fill.dsk (a disk). It\'s in drive 0: type DIR.', Emu.fileArrivalText(info));
  }

  // ---------------- a machine switch while a link's disk opens ----------------
  // A disk's open waits on the store (its import into the library). A switch meanwhile leaves that link's arrival, as
  // any switch does (Session.leaveSharedMoment): the open ends as 'left', with no arrival, nothing of the link's in any
  // drive of the machine switched to and no disk cartridge plugged into it; the library keeps the disk only if the
  // switch came after the store's write of it. The switch is made at once (before the open's first wait), or from
  // inside the store call the open is waiting on (its write of the disk, the mount's read), so the open resumes after
  // that await on the new machine, as after a person's click.
  {
    const card = { machine: 'dragon64', config: { cpu: '6809', ram: 64, ssc: 'none' }, basic: 'microsoft', name: 'fill.vdk', type: 'vdk', autorun: false, bytes: vdk };
    for (const [when, to] of [['at once', 'coco'], ['write', 'coco'], ['readRange', 'coco'], ['readRange', 'mc10']]) {
      const s = fresh('coco3');
      for (const [k, v] of Object.entries(build(Emu, 'dragon64'))) s.roms.put('dragon64', k, v, `${k}.rom`);
      const link = await s.fileShares.fromBytes(await Emu.encodeFileLink(card));
      let switched = false;
      if (when !== 'at once') {
        const media = s.media, orig = media[when];
        media[when] = function (...a) { media[when] = orig; const r = orig.apply(this, a); s.switchMachine(to, undefined, { menu: false }); switched = true; return r; };
      }
      const opening = s.fileShares.open(link);
      if (when === 'at once') { s.switchMachine(to, undefined, { menu: false }); switched = true; }
      let info = null, err = null;
      try { info = await opening; } catch (e) { err = e; }
      const stored = (await s.drives.list()).some((f) => /fill\.vdk$/i.test(f.name));
      const r = { state: info && info.state, err: err && err.message, switched, machine: s.shownMachine.id, arrival: !!s.arrivedFromLink,
        loaded: s.drives.status().drives.filter((d) => d.file).map((d) => d.file), controller: !!s.drives.controller, cart: !!s.shownMachine.cartPort, stored };
      check(`a switch to the ${to} ${when === 'at once' ? 'at once, before the disk open\'s first wait' : `while the disk open waits on the store's ${when === 'write' ? 'write of the disk' : 'read for the mount'}`}: the open ends as 'left', no arrival, no disk in a drive, no disk cartridge plugged in, the library holding the disk only if the write came before the switch`,
        switched && !err && r.state === 'left' && !r.arrival && r.machine === to && r.loaded.length === 0 && !r.controller && !r.cart && r.stored === (when !== 'at once'), JSON.stringify(r));
    }
  }

  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL the suite threw:', e.stack); process.exitCode = 1; });
