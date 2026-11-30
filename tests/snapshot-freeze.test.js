// Run: node tests/snapshot-freeze.test.js
//
// Snapshot versions and options are FROZEN since 0.3.0 (AGENTS.md, "Formats are frozen"; js/machines/machine.js, its
// versioning comment): every snapshot ever written keeps opening, through its converters. This suite holds the moments
// that once travelled in 0.4.2-era share links (tests/fixtures/snapshots/, written once from those links' snapshots
// when the link formats before 0.4.3 were retired; never regenerated), and the snapshot config rule:
//  * the fixtures' bytes: each file's SHA-256 is written below; a fixture that changes fails here;
//  * each opens, in a fresh Session, to what it was made from, checked against values worked out by hand from the
//    program that made it (our own 14-byte fill at $7000 on the built-in firmware: the text screen $0400-$05FF all "A"
//    ($41), the CPU looping at $700C):
//      - v1-moment.cloadm, v2-moment.cloadm, v3-moment.cloadm: snapshot versions 1, 2 and 3, each saved by the
//        RELEASED CLOADM that wrote that version, with its own code (Session.snapshotFile), on a Dragon 64: v1 by tag
//        v0.1.1-pre (1751c190), v2 by v0.1.6-pre (5bab3a74), v3 by v0.1.7-pre (e1794d14), the last tag writing each
//        (each made once, from a checkout of its tag: a Session switched to the Dragon 64 with no ROMs, 3 frames, the
//        fill poked at $7000 and the PC set to it, 5 frames, then snapshotFile; never regenerated). Version 5 was never written by a release (v0.1.8-pre to v0.4.2
//        write 4; 5, 6 and 7 came after), so it has no released fixture;
//      - coco3-tape-v1.cloadm, coco3-tape-v2.cloadm, coco3-tape-v3.cloadm: the same three tags' CoCo 3, made once the
//        same way with a tape in the deck (fixture.cas: a gapped file, its 128-byte leader, the namefile block, eight
//        255-byte data blocks and the end-of-file block) and its motor on (PIA1 CA2 high through the machine's own bus
//        write, $FF21 = $3C), 480 frames, the cassette input read
//        once so the deck has caught up, then snapshotFile. They carry the CoCo 3's state before haltDefer (v1: none;
//        v2, v3: null) and the tape before layouts (v1, v2) and in layout 2 (v3), so the converters run: the tape
//        opens at the byte of the image it was at, by numbers not from the code under test: v1 and v2 counted 128
//        leader bytes and then the image, 16 entries a byte (idx 25608 -> 1600 - 128 = byte 1472); v3's byte is what
//        v0.1.7-pre's own Tape.bytePosition() reads from the file (873, in the third data block, past the first
//        block whose made-up leader layout 3 adds and layout 2 had not);
//      - v6-moment.cloadm: snapshot version 6, the first with the DAC's held level (dacLevel), on a Dragon 64; its
//        PIAs' C2 output latches (which version 6 lacks) are derived from the saved control bytes;
//      - z1-moment.cloadm: the moment 0.4.2's golden long link (byte 0 = 1) held, snapshot version 4, on a Dragon 64;
//      - sealed1-moment.cloadm: the .cloadm 0.4.2's golden short link sealed, its decrypted bytes verbatim (version 4);
//      - v7-moment.cloadm: snapshot version 7, the first with each PIA's C2 output latch (outC2): the latches are the
//        file's own;
//      - dragon32-v042-before-ssc.cloadm: a Dragon 32 moment of 0.4.2, its config without ssc (the model gained the
//        option later): it opens on the option's power-on default;
//      - mx1600-v042-before-ssc.cloadm: the same for the Dynacom MX-1600;
//  * the snapshot config rule (Session.checkedSnapshot): a moment's config is the keys its model takes, each with one
//    of its values, and from a link mameCompat is off; anything else is damaged; what is remembered as the model's
//    config is only its own options, never mameCompat or hires.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const Emu = require('./load')();

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const rejects = async (p) => { try { await p; return null; } catch (e) { return e; } };
const DIR = path.join(__dirname, 'fixtures/snapshots');
const GOLDEN = {
  'coco3-tape-v1.cloadm': '45c75d125826b9c699f913a541ed72d9d2547f053c69caef6e68ee27c69e6e82',
  'coco3-tape-v2.cloadm': '3989355392029238c5c215ea4b12d32199de9b85f8275745a7535c9f95c6f7df',
  'coco3-tape-v3.cloadm': '941a8f0b406257cf84796be288236476157a6d66ee851bb04c88ad515b061833',
  'v1-moment.cloadm': '2c9d99c3f83da20c52b73d87fb2df996e7c9213375eb14245c10c6ebd7f1221c',
  'v2-moment.cloadm': '23d2c48344a9a2c17f1db41c552b32c8d7f1697bb103e2d49038352327006c27',
  'v3-moment.cloadm': '3673964ddeb708a925900f47294a58518f2f708a39dd5443def5033ebf2c01b2',
  'v6-moment.cloadm': '1a8b0d98f9ead86e6c8ab235ae57e993d2208533245fe4a2e648fafbd75ab91b',
  'v7-moment.cloadm': '61f1b1ae170b9c8b73dd2fb9ae9ac218f6a9e4962412c3368cf44b99c64b5522',
  'z1-moment.cloadm': 'ad75dcef71a0aa46a8c7aaed7caf791fc358ba822b17ca162f50278459b45096',
  'sealed1-moment.cloadm': '6c421128835ab3ac7ab5790167d464f26d7a65ca41506107ef5e45a1679ade48',
  'dragon32-v042-before-ssc.cloadm': 'c58770dd250ce994b56fb183be4a57ee73b496fa199df39f369c68ee68aedb12',
  'mx1600-v042-before-ssc.cloadm': '4ea474e55338b8a88f3af0c5c54293618124c30393e2a466dc036c1947c165ba',
};
const FILL = [0x8E, 0x04, 0x00, 0x86, 0x41, 0xA7, 0x80, 0x8C, 0x06, 0x00, 0x26, 0xF9, 0x20, 0xFE];
const fresh = (id = 'coco3') => { const s = new Emu.Session({ store: Emu.memoryStore() }); s.switchMachine(id, undefined, { menu: false }); return s; };
const screenA = (s) => Array.from({ length: 0x200 }, (_, i) => s.readByte(0x400 + i)).every((b) => b === 0x41);

(async () => {
  // ---- 1. the fixtures' bytes ----
  const names = fs.readdirSync(DIR).sort();
  check('the snapshot fixtures are the ones committed, no more and no fewer', JSON.stringify(names) === JSON.stringify(Object.keys(GOLDEN).sort()), names.join(' '));
  for (const [name, hash] of Object.entries(GOLDEN)) {
    const got = crypto.createHash('sha256').update(fs.readFileSync(path.join(DIR, name))).digest('hex');
    check(`${name}: its bytes are the committed ones`, got === hash, got);
  }

  // ---- 2. each opens to what it was made from ----
  for (const [name, id, version, extra] of [
    ...[1, 2, 3].map((v) => [`v${v}-moment.cloadm`, 'dragon64', v, (snap) => !('dacLevel' in snap.state) && !('outC2' in snap.state.pia1.b)]),
    ...[1, 2, 3].map((v) => [`coco3-tape-v${v}.cloadm`, 'coco3', v, (snap) => !('dacLevel' in snap.state) && (v === 1 ? !('haltDefer' in snap.state) : snap.state.haltDefer === null)
      && (v === 3 ? snap.state.deck.tape.layout === 2 : !('layout' in snap.state.deck.tape))]),
    ['v6-moment.cloadm', 'dragon64', 6, (snap) => 'dacLevel' in snap.state],
    ['v7-moment.cloadm', 'dragon64', 7, (snap) => 'outC2' in snap.state.pia1.b && 'outC2' in snap.state.pia0.a],
    ['z1-moment.cloadm', 'dragon64', 4, (snap) => !('dacLevel' in snap.state)], ['sealed1-moment.cloadm', 'dragon64', 4, (snap) => !('dacLevel' in snap.state)],
    ['dragon32-v042-before-ssc.cloadm', 'dragon32', 4, (snap) => !Object.hasOwn(snap.config, 'ssc')], ['mx1600-v042-before-ssc.cloadm', 'mx1600', 4, (snap) => !Object.hasOwn(snap.config, 'ssc')]]) {
    const s = fresh(id === 'dragon64' ? 'coco3' : id);
    const snap = await s.readSnapshot(fs.readFileSync(path.join(DIR, name)));
    check(`${name}: a ${id} moment in snapshot version ${version}${version === 6 ? ' with a dacLevel' : version === 7 ? ' with each PIA\'s C2 latch (outC2)' : id === 'coco3' ? ` (${version === 1 ? 'no haltDefer' : 'haltDefer null'}, the tape ${version === 3 ? 'in layout 2' : 'from before layouts'})` : version < 4 ? ' (no dacLevel, no C2 latch: the converters\' defaults)' : id === 'dragon64' ? ' (no dacLevel: the converter\'s default)' : ', its config with no ssc key'}`, snap.machine === id && snap.version === version && extra(snap), `${snap.machine} ${snap.version} ${JSON.stringify(snap.config)}`);
    s.openSnapshot(snap);
    const m = s.shownMachine;
    check(`${name}: a ${id} on the built-in firmware, the screen all "A", the 14 bytes at $7000`, m.id === id && !m.hasRom && screenA(s)
      && Array.from({ length: 14 }, (_, i) => s.readByte(0x7000 + i)).join() === FILL.join(), m.id);
    if (version === 4 && id !== 'dragon64') check(`${name}: ssc reads its power-on default`, m.config.ssc === 'none', String(m.config.ssc));
    // version 1 to 6 has no C2 latch: it is DERIVED from the saved control bytes (deriveC2); the fill left the PIAs as
    // the firmware found them (SNDEN on, the mux on the DAC), so each latch is its control byte's own
    if (version === 6) check(`${name}: its C2 latches are derived from the saved control bytes (version 1 to 6 files have none)`,
      m.pia1.b.c2() === true && m.pia0.a.c2() === false && m.pia0.b.c2() === false, `${m.pia1.b.c2()} / ${m.pia0.a.c2()} / ${m.pia0.b.c2()}`);
    // version 7 carries them: each is the file's own
    if (version === 7) check(`${name}: its C2 latches are the file's (SNDEN on is the latch 1 it was taken with)`,
      m.pia1.b.c2() === snap.state.pia1.b.outC2 && snap.state.pia1.b.outC2 === true && m.pia0.a.c2() === snap.state.pia0.a.outC2,
      `${m.pia1.b.c2()} vs ${snap.state.pia1.b.outC2}`);
    // the tape opens where it was: the motor on, at the byte of the image the tag's own layout says (see the header)
    if (id === 'coco3') {
      const t = m.deck.tape, want = version === 3 ? 873 : 1472;
      check(`${name}: the tape is in the deck with its motor on, at byte ${want} of the image`, !!t && t.name === 'fixture.cas' && m.deck.motor === true && t.bytePosition() === want,
        t ? `${t.name} motor ${m.deck.motor} byte ${t.bytePosition()}` : 'no tape');
    }
    s.runFrames(2);
    check(`${name}: it runs on in its last loop (BRA * at $700C)`, m.cpu.pc === 0x700C, m.cpu.pc.toString(16));
  }

  // a version 7 file's C2 latch is READ, not derived: in the fixture each saved latch equals what its control byte
  // derives, so it can't tell the two apart. A copy edited here (in memory; the committed file is untouched) saves the
  // latch the other way: PIA0 port A's control byte ($34: CA2 an output, set by hand, low) derives false, the file says
  // true, and the opened machine's CA2 must be the file's
  {
    const json = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(DIR, 'v7-moment.cloadm'))).toString('utf8'));
    const derived = json.state.pia0.a.outC2;
    json.state.pia0.a.outC2 = !derived;
    const s = fresh();
    const snap = await s.readSnapshot(zlib.gzipSync(Buffer.from(JSON.stringify(json))));
    s.openSnapshot(snap);
    check('v7-moment.cloadm, edited so a saved C2 latch differs from what its control byte derives: the saved latch wins',
      json.state.pia0.a.cr === 0x34 && derived === false && s.shownMachine.pia0.a.c2() === true, `cr ${json.state.pia0.a.cr} derived ${derived} c2 ${s.shownMachine.pia0.a.c2()}`);
  }

  // ---- 3. the snapshot config rule ----
  {
    // a real moment (Dragon 64, built-in firmware), its config then changed as a damaged or hostile one would be
    const a = fresh('dragon64');
    const file = await a.shareFile();
    const base = file.moment.snap;
    const asFile = (config) => Emu.encodeSnapshot(Object.assign({}, base, { config }), file.moment.meta);
    const damagedFile = (e) => e instanceof Emu.SessionError && /This snapshot is damaged/.test(e.message);
    const ok = Object.assign({}, base.config);
    // a link's moment with its snapshot's config changed by hand (an encoder never writes one): the link is damaged
    const goodBytes = Emu.fromBase64Url(new URL(await a.snapshotLink('https://cloadm.dev/play/', file)).hash.slice(3));
    const box = zlib.inflateRawSync(Buffer.from(goodBytes.subarray(9))), H = box.readUInt32LE(0), header = JSON.parse(box.subarray(4, 4 + H).toString());
    const asLink = (config) => {
      const h = JSON.parse(JSON.stringify(header));
      h.open.moment.snapshot.config = config;
      const json = Buffer.from(JSON.stringify(h)), u32 = Buffer.alloc(4); u32.writeUInt32LE(json.length);
      const packed = zlib.deflateRawSync(Buffer.concat([u32, json, box.subarray(4 + H)]));
      const head = Buffer.alloc(9); head[0] = 6; head.writeUInt32LE(packed.length, 1); head.writeUInt32LE(zlib.crc32(packed), 5);
      return `#z=${Buffer.concat([head, packed]).toString('base64url')}`;
    };
    check('(the moment\'s own config opens, from a link and from a file)', (await fresh().readLink(asLink(ok))).what === 'moment' && !!(await fresh().readSnapshot(await asFile(ok))));
    for (const [what, config] of [['mameCompat on', Object.assign({}, ok, { mameCompat: true })], ['an option the model doesn\'t have (becker on a Dragon 64)', Object.assign({}, ok, { becker: true })],
      ['a value the option doesn\'t take (ram 48)', Object.assign({}, ok, { ram: 48 })], ['a value of the wrong type (ram "64")', Object.assign({}, ok, { ram: '64' })],
      ['a key no model has', Object.assign({}, ok, { turbo: 1 })], ['no config', null], ['a config that is an array', []]]) {
      const e = await rejects(fresh().readLink(asLink(config)));
      check(`a link's moment with ${what}: damaged`, e instanceof Emu.SessionError && e.message === Emu.LINK_DAMAGED_TEXT, e && e.message);
    }
    // (a file with no config at all is refused earlier, by the snapshot reader: "This CLOADM snapshot is incomplete.")
    const none = await rejects(fresh().readSnapshot(await asFile(null)));
    check('a snapshot file with no config: refused', none instanceof Emu.SessionError, none && none.message);
    for (const [what, config] of [['an option the model doesn\'t have', Object.assign({}, ok, { becker: true })], ['a value the option doesn\'t take', Object.assign({}, ok, { ram: 48 })]]) {
      const e = await rejects(fresh().readSnapshot(await asFile(config)));
      check(`a snapshot file with ${what}: damaged`, damagedFile(e), e && e.message);
    }
    // handed straight to openSnapshot from a link: refused, nothing switched, nothing remembered
    const r = fresh('coco3');
    const before = JSON.stringify(r.savedConfig('dragon64'));
    const e = (() => { try { r.openSnapshot(Object.assign({}, base, { config: Object.assign({}, ok, { mameCompat: true }) }), { shared: true, link: { kind: 'long' } }); return null; } catch (x) { return x; } })();
    check('openSnapshot of a link\'s moment with mameCompat on: refused; no switch; the Dragon 64\'s config not remembered', e instanceof Emu.SessionError && /This link's snapshot is damaged/.test(e.message)
      && r.shownMachine.id === 'coco3' && JSON.stringify(r.savedConfig('dragon64')) === before, e && e.message);
    // a person's own file may hold mameCompat and a Hi-Res interface (their own machine): it opens with them, and
    // what is remembered as the model's config is its own options only (never mameCompat or hires)
    const own = fresh('coco3');
    const coco = fresh('coco');
    coco.switchMachine('coco', { ram: 32, hires: 'tandy-right' }, { menu: false });
    const ownFile = await coco.snapshotFile();
    const ownSnap = await own.readSnapshot(ownFile.bytes);
    ownSnap.config = Object.assign({}, ownSnap.config, { mameCompat: true });
    own.openSnapshot(ownSnap);
    const saved = own.savedConfig('coco');
    check('a person\'s own file with mameCompat and a Hi-Res interface opens with them', own.shownMachine.config.mameCompat === true && own.shownMachine.config.hires === 'tandy-right');
    check('... and the model\'s remembered config is its own options only: ram kept, never mameCompat or hires', saved.ram === 32 && !('mameCompat' in saved) && !('hires' in saved), JSON.stringify(saved));
    // what was remembered before stays, under the moment's own options: the person's own Hi-Res interface for the CoCo
    // is kept when a link's moment (with none) switches to the CoCo, and the moment's RAM goes over the remembered RAM
    const kept = new Emu.Session({ store: Emu.memoryStore() });
    kept.switchMachine('coco', { ram: 16, hires: 'tandy-right' }, { menu: false });
    kept.switchMachine('coco3', undefined, { menu: false });
    const sender = fresh('coco');
    sender.switchMachine('coco', { ram: 64 }, { menu: false });
    const moment = (await kept.readLink(new URL(await sender.snapshotLink('https://cloadm.dev/play/')).hash)).value;
    kept.openSnapshot(moment, { shared: true, link: { kind: 'long' } });
    const merged = kept.savedConfig('coco');
    check('a link\'s moment switching to the CoCo keeps the person\'s remembered Hi-Res interface, its RAM over the remembered RAM', kept.shownMachine.id === 'coco'
      && merged.hires === 'tandy-right' && merged.ram === 64 && !('mameCompat' in merged), JSON.stringify(merged));
  }

  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL the suite threw:', e.stack); process.exitCode = 1; });
