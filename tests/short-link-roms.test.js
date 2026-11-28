// Run: node tests/short-link-roms.test.js
//
// Short links for moments on the person's own ROMs or a cartridge (Session.shortLinkFile, js/media/romrefs.js): the tap
// checks the moment against EVERY image this browser holds (Session.shareImages: the ROMs stored for every machine's
// and cartridge's sockets, and the cartridges in the Library and the recent list), not only the machine's own, and
// seals what comes out: references by CRC, never a byte of an image. Code it can't take out (a copy spread out one byte
// in every few) gets the long link, and the store is never called.
//
// The "ROMs" are stand-ins made from this project's own firmware (examples/*.bin), never real ROMs.
const fs = require('fs'), path = require('path');
const Emu = require('./load')();

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const rejects = async (p) => { try { await p; return null; } catch (e) { return e; } };

const OURS = Buffer.concat(['liza.bin', 'welcome.bin', 'demo.bin', 'chat.bin'].map((f) => fs.readFileSync(path.join(__dirname, '../examples', f))));
const standIn = (size, seed) => { const b = new Uint8Array(size); for (let i = 0; i < size; i++) b[i] = OURS[(i * 3 + seed) % OURS.length] ^ ((i >> 8) + seed) & 0xFF; return b; };

const W = 16;
const uniform = (a, i) => { for (let k = 1; k < W; k++) if (a[i + k] !== a[i]) return false; return true; };
function windows(images) {
  const set = new Set();
  for (const img of images) for (let i = 0; i + W <= img.length; i++) if (!uniform(img, i)) set.add(Buffer.from(img.subarray(i, i + W)).toString('hex'));
  return set;
}
const firstWindow = (bytes, set) => { for (let i = 0; i + W <= bytes.length; i++) if (!uniform(bytes, i) && set.has(Buffer.from(bytes.subarray(i, i + W)).toString('hex'))) return i; return -1; };
// every byte array in a decoded snapshot (Uint8Arrays and plain arrays of byte values)
function byteArrays(v, out = []) {
  if (v instanceof Uint8Array) out.push(v);
  else if (Array.isArray(v) && v.length && v.every((x) => Number.isInteger(x) && x >= 0 && x <= 255)) out.push(Uint8Array.from(v));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => byteArrays(x, out));
  return out;
}
// a store that keeps what it was sent (the sealed bytes as they would be uploaded) and counts its calls
const keeping = () => {
  const sent = [];
  return { sent, create: async (b) => { sent.push(b); return { id: `id${String(sent.length).padStart(6, '0')}`, deleteToken: 't' }; }, url: (id, key) => `https://s.cloadm.dev/${id}#${key}` };
};
// the moment a short link seals, opened with its key -> { snap, text: the .cloadm's JSON, gunzipped by Node }
async function opened(store, url) {
  const key = url.split('#')[1], { kind, bytes } = await Emu.openMoment(store.sent[store.sent.length - 1].sealed, key);
  const text = require('zlib').gunzipSync(Buffer.from(bytes));
  return { kind, bytes, text, snap: Emu.state.fromJSON(text.toString('utf8')) };
}

(async () => {
  const p = Emu.profiles.dragon64;
  const roms = { basic: standIn(0x4000, 101), basic64: standIn(0x4000, 138) };
  const coco = { bas: standIn(0x2000, 57), extbas: standIn(0x2000, 77) };   // a second machine's ROMs, stored in the same browser
  const pak = standIn(0x2000, 91);                                          // a cartridge in the Library, not plugged in
  const unknown = standIn(0x4000, 211);                                     // an image this browser does NOT hold
  const session = (extra = true) => {
    const s = new Emu.Session({ store: Emu.memoryStore() });
    for (const [k, v] of Object.entries(roms)) s.roms.put('dragon64', k, v, `${k}.rom`);
    if (extra) for (const [k, v] of Object.entries(coco)) s.roms.put('coco', k, v, `${k}.rom`);
    s.switchMachine('dragon64');
    for (let i = 0; i < 20; i++) s.shownMachine.runFrame();
    return s;
  };

  // ---------------- the wider set ----------------
  {
    const s = session();
    await s.media.write('library/game.ccc', pak);
    const set = await s.shareImages();
    const crcs = new Set(set.map((x) => x.crc));
    check('shareImages: every stored ROM of every machine and the Library\'s cartridge, each once',
      set.length === 5 && [...Object.values(roms), ...Object.values(coco), pak].every((b) => crcs.has(Emu.crc32(b))) && set.find((x) => x.crc === Emu.crc32(pak)).kind === 'cartridge',
      JSON.stringify(set.map((x) => [x.kind, x.label])));
  }

  // ---------------- a Dragon 64 in its 64K mode: BASIC copied into RAM, and part of the CoCo's ROM too ----------------
  let made = null;
  {
    const s = session(), m = s.shownMachine;
    m.ram.set(roms.basic64, 0x8000);                       // the 64K mode runs BASIC from RAM
    m.ram.set(coco.extbas.subarray(0x200, 0x600), 0x3000);  // and a program copied part of the other machine's ROM
    const before = windows([...Object.values(roms), ...Object.values(coco)]);
    check('(the control) memory holds both machines\' ROM code before sharing', firstWindow(m.ram, windows(Object.values(roms))) >= 0 && firstWindow(m.ram, windows(Object.values(coco))) >= 0);
    check('a moment on the person\'s own ROMs: no refusal', s.romCodeIn() === 'roms' && s.shortLinkRefusal() === null, String(s.shortLinkRefusal()));
    const store = keeping();
    const r = await s.shortLink(store, { preview: false });
    const o = await opened(store, r.url);
    const arrays = byteArrays(o.snap);
    const left = arrays.map((a) => firstWindow(a, before)).filter((i) => i >= 0);
    check('strips clean against a set that also holds a second machine\'s ROM: no 16-byte window of either machine\'s ROMs in what is sealed (every byte array, and the JSON text)',
      store.sent.length === 1 && o.kind === Emu.SEALED_KIND.moment && left.length === 0 && firstWindow(o.text, before) < 0, `${arrays.length} arrays, left at ${left.join(',')}`);
    check('...the second machine\'s code travels as a reference by CRC, and the link needs that image',
      o.snap.share.refs.some((x) => x.crc === Emu.crc32(coco.extbas) && x.path === 'memory' && x.at === 0x3000 && x.len === 0x400)
      && r.needs.some((x) => x.crc === Emu.crc32(coco.extbas)) && !r.needs.some((x) => x.crc === Emu.crc32(coco.bas)) && r.checked === true,
      JSON.stringify(r.needs.map((x) => x.label)));
    // the narrow strip (the machine's own ROMs only) would have left the CoCo's code in: the wider set is what took it out
    const narrow = await s.shareFile();
    const nar = Emu.state.fromJSON(require('zlib').gunzipSync(Buffer.from(narrow.bytes)).toString('utf8'));
    check('(the control) the long link\'s file, stripped with the machine\'s own ROMs only, still holds the CoCo\'s code', byteArrays(nar).some((a) => firstWindow(a, windows(Object.values(coco))) >= 0));
    made = { r, snap: o.snap, m };
  }

  // the person opening it with the same images (both machines'): the moment comes back exactly
  {
    const s = session();
    s.openSnapshot(made.snap, { link: { kind: 'short', id: 'id000001' } });
    const strip = (mm) => { const x = mm.snapshot(); x.state = Object.assign({}, x.state, { frame: null }); return Emu.state.toJSON(x); };
    check('opened with the same images, the moment is the one shared (the whole snapshot but the picture)', strip(s.shownMachine) === strip(made.m));
    const bare = new Emu.Session({ store: Emu.memoryStore() });
    bare.switchMachine('dragon64');
    const e = (() => { try { bare.openSnapshot(made.snap); return null; } catch (x) { return x; } })();
    check('opened without them, the needs-ROMs message names what is missing', e instanceof Emu.SnapshotRomsError, e && e.message);
  }

  // ---------------- the documented limit: an image this browser does not hold can't be looked for ----------------
  {
    const s = session(), m = s.shownMachine;
    m.ram.set(unknown.subarray(0x100, 0x110), 0x2000);   // a 16-byte fragment of an image NOT in the set
    const store = keeping();
    const r = await s.shortLink(store, { preview: false });
    // THE DOCUMENTED LIMIT (docs/using.md, "Share"): the check can only look for the images this browser holds, so a
    // fragment of any other image passes it and is sealed as it is. This asserts that limit, so a change to it is seen.
    const o = await opened(store, r.url);
    check('a 16-byte fragment of an image NOT in the set passes the check (the documented limit)', store.sent.length === 1 && r.checked
      && byteArrays(o.snap).some((a) => firstWindow(a, windows([unknown.subarray(0x100, 0x110)])) >= 0));
  }

  // ---------------- an interleaved copy: the long link, and the store never called ----------------
  for (const stride of [2, 3, 4]) {
    const s = session(), m = s.shownMachine;
    const src = roms.basic.subarray(0x800, 0xA00);
    for (let i = 0; i < src.length; i++) { m.ram[0x2000 + i * stride] = src[i]; for (let k = 1; k < stride; k++) m.ram[0x2000 + i * stride + k] = (i * 7 + k) & 0xFF; }
    check(`(the control) a copy interleaved one byte in every ${stride} has no 16-byte run of the ROM for a reference to take`, firstWindow(m.ram.subarray(0x2000, 0x2000 + src.length * stride), windows([roms.basic])) < 0);
    const store = keeping();
    const file = await s.shareFile();
    const e = await rejects(s.shortLinkFile(file));
    check(`a byte-interleaved copy (one in every ${stride}) throws: romMixed, with the long-link note`, e instanceof Emu.SessionError && e.romMixed === true
      && e.message === 'Long link: ROM code is mixed into this moment\'s memory, so it stays off our server. The long link is never uploaded.', e && e.message);
    const e2 = await rejects(s.shortLink(store, { preview: false, file }));
    check(`...and shortLink refuses it the same way, before the store is called`, e2 && e2.romMixed && store.sent.length === 0);
    check('...while the long link is still made (it is never uploaded)', /#z=/.test(await s.snapshotLink('https://cloadm.dev/play/', file)));
  }

  // ---------------- a cartridge alone ----------------
  {
    const s = new Emu.Session({ store: Emu.memoryStore() });
    s.switchMachine('coco');
    const cart = standIn(0x2000, 7); cart[0] = 0x20; cart[1] = 0xFE;
    s.load('game.ccc', cart);
    for (let i = 0; i < 10; i++) s.shownMachine.runFrame();
    s.shownMachine.ram.set(cart.subarray(0x100, 0x500), 0x2000);
    const store = keeping();
    const r = await s.shortLink(store, { preview: false });
    const o = await opened(store, r.url);
    check('a cartridge moment: a short link, sealed with no 16-byte window of the cartridge, needing the same cartridge',
      s.romCodeIn() === 'cartridge' && byteArrays(o.snap).every((a) => firstWindow(a, windows([cart])) < 0) && r.needs.length === 1 && r.needs[0].kind === 'cartridge', JSON.stringify(r.needs));
  }

  // ---------------- every moment is checked, not only one on ROMs (the person's other images in RAM) ----------------
  // A machine on the built-in firmware (romCodeIn null) whose RAM holds a copy of an image this browser holds, put there
  // as a program would load it: a stored ROM of another machine, a cartridge in the Library, a cartridge known only from
  // the recent list. The short link holds none of it, each a reference the link then needs.
  {
    const stubWith = async (setup) => {
      const s = new Emu.Session({ store: Emu.memoryStore() });
      await setup(s);
      s.switchMachine('dragon64');
      for (let i = 0; i < 5; i++) s.shownMachine.runFrame();
      return s;
    };
    const cases = [
      ['a stored CoCo ROM, loaded into RAM as a .bin', coco.extbas, async (s) => { for (const [k, v] of Object.entries(coco)) s.roms.put('coco', k, v, `${k}.rom`); }],
      ['a cartridge in the Library', pak, async (s) => { await s.media.write('library/game.ccc', pak); }],
      ['a cartridge only in the recent list', pak, async (s) => { s.switchMachine('coco'); s.load('recent.ccc', pak); await s.index.settled(); }],
    ];
    for (const [what, image, setup] of cases) {
      const s = await stubWith(setup), m = s.shownMachine;
      const copy = image.subarray(0x100, 0x900);   // 2K of it
      m.ram.set(copy, 0x3000);
      const store = keeping();
      const r = await s.shortLink(store, { preview: false });
      const o = await opened(store, r.url);
      check(`every moment is checked: on the built-in firmware, ${what}: sealed with no 16-byte window of it, a reference the link needs`,
        s.romCodeIn() === null && store.sent.length === 1 && byteArrays(o.snap).every((a) => firstWindow(a, windows([copy])) < 0)
        && o.snap.share.refs.some((x) => x.crc === Emu.crc32(image) && x.at === 0x3000 && x.len === 0x800) && r.needs.some((x) => x.crc === Emu.crc32(image)),
        JSON.stringify({ code: s.romCodeIn(), needs: r.needs.map((x) => x.label) }));
    }
    // whose they are, in the note's words: the machine whose ROM was copied, the cartridge's file
    {
      const s1 = await stubWith(async (x) => { for (const [k, v] of Object.entries(coco)) x.roms.put('coco', k, v, `${k}.rom`); });
      s1.shownMachine.ram.set(coco.extbas.subarray(0x100, 0x900), 0x3000);
      const r1 = await s1.shortLink(keeping(), { preview: false }), w1 = s1.shareNeedsNames(r1.needs);
      const s2 = await stubWith(async (x) => { await x.media.write('library/game.ccc', pak); });
      s2.shownMachine.ram.set(pak.subarray(0x100, 0x900), 0x3000);
      const r2 = await s2.shortLink(keeping(), { preview: false }), w2 = s2.shareNeedsNames(r2.needs);
      const s3 = session(); s3.shownMachine.ram.set(roms.basic64, 0x8000); s3.shownMachine.ram.set(coco.extbas.subarray(0x200, 0x600), 0x3000);
      const r3 = await s3.shortLink(keeping(), { preview: false }), w3 = s3.shareNeedsNames(r3.needs);
      const { shortRomNote } = await import('../js/share-text.js');
      check('a built-in-firmware moment that needs another machine\'s ROM names that machine, not the one on screen: "…adds their own CoCo 1/2 ROMs."',
        w1.machine === 'CoCo 1/2' && shortRomNote(w1.machine, r1.needs, w1.cartridge, true) === 'Short link. This browser took out the copies of your ROMs it found; whoever opens it adds their own CoCo 1/2 ROMs.', JSON.stringify(w1));
      check('...one that needs a Library cartridge names its file: "…needs the same cartridge: game.ccc."',
        w2.cartridge === 'game.ccc' && shortRomNote(w2.machine, r2.needs, w2.cartridge, true) === 'Short link. This browser took out the copies of your cartridge it found; whoever opens it needs the same cartridge: game.ccc.', JSON.stringify(w2));
      check('...and a Dragon 64 moment holding a CoCo ROM copy too names both: "Dragon 64 and CoCo 1/2"', w3.machine === 'Dragon 64 and CoCo 1/2', JSON.stringify(w3));
    }
    // (the control) nothing of any image in it: the moment needs nothing
    const s = await stubWith(async (x) => { for (const [k, v] of Object.entries(coco)) x.roms.put('coco', k, v, `${k}.rom`); });
    const r = await s.shortLink(keeping(), { preview: false });
    check('every moment is checked: a moment with none of them in it needs nothing', r.checked && r.needs.length === 0, JSON.stringify(r.needs));
  }

  // ---------------- the preview picture: never when ROM code is on screen ----------------
  // The public preview is drawn from the live screen, not the stripped moment. 512 bytes of a stored ROM in the text
  // screen ($400-$5FF on a Dragon) would be in it: no picture is sent, with the plain "no picture" note (pictureNote null).
  {
    const shot = async (place, preview = true) => {
      const s = session(), m = s.shownMachine;
      m.cpu.cc |= 0x50;   // (a still screen: the stand-in ROM's code is not run)
      place(m);
      const store = keeping();
      const r = await s.shortLink(store, { preview });
      return { r, png: store.sent[0].png, s };
    };
    const onScreen = await shot((m) => m.ram.set(roms.basic.subarray(0x200, 0x400), 0x400));
    check('preview: 512 bytes of a ROM in the text screen ($400-$5FF): no PNG sent, the link made, no "too many colours" note',
      onScreen.png === null && onScreen.r.picture === false && onScreen.r.pictureNote === null && /^https:/.test(onScreen.r.url), JSON.stringify({ png: !!onScreen.png, note: onScreen.r.pictureNote }));
    const offScreen = await shot((m) => m.ram.set(roms.basic.subarray(0x200, 0x400), 0x3000));
    check('preview: (the control) the same bytes off the screen ($3000): the preview is sent', offScreen.png instanceof Uint8Array && offScreen.png.length > 100 && offScreen.r.picture === true,
      JSON.stringify({ png: offScreen.png && offScreen.png.length, note: offScreen.r.pictureNote }));
    const other = await shot((m) => m.ram.set(coco.bas.subarray(0x300, 0x500), 0x400));
    check('preview: another machine\'s stored ROM on screen: no PNG sent either', other.png === null && other.r.picture === false);
    check('preview: a screen moved (the SAM\'s display start at $0E00) is followed: ROM bytes at $0E00 count as on screen, at $400 no longer',
      await (async () => {
        const at = async (addr) => (await shot((m) => { for (let k = 0; k < 7; k++) m.write(0xFFC6 + 2 * k + ((0x0E00 >> (9 + k)) & 1), 0); m.ram.set(roms.basic.subarray(0x200, 0x400), addr); })).png;
        return (await at(0x0E00)) === null && (await at(0x400)) instanceof Uint8Array;
      })());
    // the CoCo 3 copies its ROM into RAM, always: that copy is not on its 32-column screen, so its moment keeps a preview
    const c3 = new Emu.Session({ store: Emu.memoryStore() });
    const c3roms = Object.fromEntries(Emu.profiles.coco3.roms.map((r, k) => [r.id, standIn(r.size || 0x8000, 61 + k * 13)]));
    for (const [k, v] of Object.entries(c3roms)) c3.roms.put('coco3', k, v, `${k}.rom`);
    c3.switchMachine('coco3', { ram: 128 });
    const m3 = c3.shownMachine;
    m3.memoryArray().set(c3roms[Emu.profiles.coco3.roms[0].id], m3.memoryArray().length - 0x8000);
    m3.cpu.cc |= 0x50;
    const st3 = keeping();
    const r3 = await c3.shortLink(st3, { preview: true });
    check('preview: a CoCo 3 with its ROM copied into RAM (off the screen) keeps its preview', st3.sent[0].png instanceof Uint8Array && r3.picture,
      JSON.stringify({ ranges: m3.screenMemory(), note: r3.pictureNote }));
    // what each family says its screen is
    const dr = (() => { const x = new Emu.Session({ store: Emu.memoryStore() }); x.switchMachine('dragon64'); for (let i = 0; i < 5; i++) x.shownMachine.runFrame(); return x.shownMachine.screenMemory(); })(), mc = (() => { const x = new Emu.Session({ store: Emu.memoryStore() }); x.switchMachine('mc10'); return x.shownMachine.screenMemory(); })();
    check('screenMemory: a Dragon\'s text screen from $400, 6K; the MC-10\'s from $4000', JSON.stringify(dr) === JSON.stringify([[0x400, 0x1C00]]) && mc[0][0] === 0x4000, JSON.stringify({ dr, mc }));
  }

  console.log(`${n - fail}/${n} short-link-with-ROMs checks passed`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.error('test crashed:', e); process.exitCode = 1; });
