// A moment's long link through the Session (Session.snapshotLink / readLink; the format itself is
// tests/link-format.test.js's, js/media/link.js):
//  * on every model: the moment opened from a #z= link in another Session runs on as the original does
//  * what the program pages and the Share screen measure: LIZA's and 2048's links stay well under the old form's length
//  * links from before 0.4.3 (byte 0 = 1-5, the pre-launch #s=) are refused, saying so or as no link at all
//  * damaged, cut and newer links: refused with a message, never a crash; no #z= and no #l= is no link
const Emu = require('./load')();

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const rejects = async (p) => { try { await p; return null; } catch (e) { return e; } };
const outcome = async (p) => { try { return { threw: false, value: await p }; } catch (e) { return { threw: true, value: e }; } };
const fnv = (h, v) => { h ^= v & 0xFFFFFFFF; return Math.imul(h, 0x01000193) >>> 0; };
function run(m, frames, pixelsFrom = 0) {
  let h = 0x811C9DC5;
  m.cpu.trace = (c) => { h = fnv(h, c.pc); h = fnv(h, c.a | 0); h = fnv(h, c.b | 0); h = fnv(h, c.x | 0); h = fnv(h, c.totalCycles); };
  for (let f = 0; f < frames; f++) { m.runFrame(); if (f >= pixelsFrom) { const px = m.render().data; for (let i = 0; i < px.length; i += 3) h = fnv(h, px[i]); } }
  m.cpu.trace = null;
  const mem = m.memoryArray();
  for (let i = 0; i < mem.length; i++) h = fnv(h, mem[i]);
  return h >>> 0;
}

(async () => {
  // ---------------- every model: the Session's link, opened in a fresh Session ----------------
  for (const [id, config] of [['dragon32', {}], ['dragon64', {}], ['coco', {}], ['coco3', { ram: 128 }], ['mc10', {}], ['d64plus', {}]]) {
    const s = new Emu.Session();
    s.switchMachine(id, config);
    const m = s.shownMachine;
    for (let i = 0; i < 25; i++) m.runFrame();
    m.runCycles(m.frameBase + (m.frameCycles >> 2));
    m.poke(0x4000 & (m.memoryArray().length - 1), 0xA5);
    const file = await s.shareFile(new Date('2026-11-23T10:00:00Z'));
    const url = await s.snapshotLink('https://cloadm.dev/play/', file);
    const u = new URL(url);
    const bytes = Emu.fromBase64Url(u.hash.slice(3));
    check(`${id}: the link is /play/ with the machine, the moment after #z= (byte 0 = 6, a moment)`, u.pathname === '/play/' && new URLSearchParams(u.search).get('machine') === id
      && /^#z=[A-Za-z0-9_-]+$/.test(u.hash) && bytes[0] === 6 && Emu.labelOf(await Emu.decodeLink(bytes)) === Emu.LINK_LABEL.moment, url.slice(0, 80));
    // the form pre-launch builds wrote (base64url of the .cloadm file under #s=) is no link: readLink gives null
    const older = await outcome(s.readLink('#s=' + Emu.toBase64Url(file.bytes)));
    check(`${id}: a pre-launch #s= link is no link: readLink gives null`, !older.threw && older.value === null, older.threw ? `threw: ${older.value.message}` : '');
    const want = run(m, 12, 1);
    const b = new Emu.Session();
    b.switchMachine('dragon64');
    const got = await b.readLink(u.hash);
    check(`${id}: read as a moment, a long link`, got.what === 'moment' && got.link.kind === 'long' && got.value.machine === id);
    b.openSnapshot(got.value);
    check(`${id}: opened from #z= in another Session, it runs on identically (instructions, cycles, frames after the first, memory)`, b.shownMachine.id === id && run(b.shownMachine, 12, 1) === want);
  }

  // ---------------- what the program pages and the Share screen measure: LIZA and 2048 on the built-in firmware ----------------
  {
    const fs = require('fs'), path = require('path');
    for (const what of ['liza', '2048']) {
      const s = new Emu.Session();
      s.switchMachine('dragon64');
      for (let i = 0; i < 60; i++) s.shownMachine.runFrame();
      if (what === 'liza') s.runLiza(fs.readFileSync(path.join(__dirname, '../examples', s.lizaFile)));
      else s.runGame(`examples/${what}.json`, fs.readFileSync(path.join(__dirname, '../examples', `${what}.bin`)));
      for (let i = 0; i < 120; i++) s.shownMachine.runFrame();
      const f = await s.shareFile();
      const z = await s.snapshotLink('https://cloadm.dev/play/', f);
      const old = `${s.shareUrl('https://cloadm.dev/play/').split('#')[0]}#s=${Emu.toBase64Url(f.bytes)}`;
      // the moment as a link is about half the length of the .cloadm file in base64url: hold the line at 70%
      check(`${what}: the #z= link is at most 70% of the .cloadm file's base64url`, z.length <= 0.7 * old.length, `${z.length} vs ${old.length} characters`);
      const got = await new Emu.Session().readLink(new URL(z).hash);
      check(`${what}: the moment says which bundled program it is of`, got.value.program === what, String(got.value.program));
    }
  }

  // ---------------- refusals ----------------
  {
    const s = new Emu.Session();
    s.switchMachine('dragon64');
    const good = new URL(await s.snapshotLink('https://cloadm.dev/play/')).hash;
    const bytes = Emu.fromBase64Url(good.slice(3));
    const withByte0 = (b) => '#z=' + Emu.toBase64Url(Uint8Array.from([b, ...bytes.subarray(1)]));
    const said = async (hash, re) => { const e = await rejects(s.readLink(hash)); return { ok: e instanceof Emu.SessionError && re.test(e.message), msg: e ? e.message : 'accepted' }; };
    for (const [what, hash, re] of [
      ['cut short (200 characters off)', good.slice(0, good.length - 200), /was cut short \(got \d+ of \d+ characters\)/],
      ['cut to one character', '#z=B', /was cut short \(got 1 characters\)/],
      ['empty', '#z=', /damaged/],
      ['not base64url', '#z=not*base64!', /damaged/],
      ['junk ("junk": byte 0 = $8E)', '#z=junk', /damaged/],
      ['byte 0 = 0', withByte0(0), /damaged/], ['byte 0 = 200', withByte0(200), /damaged/],
      ['a changed byte (the CRC)', '#z=' + Emu.toBase64Url(Uint8Array.from(bytes, (v, i) => (i === 20 ? v ^ 1 : v))), /damaged/],
      ['byte 0 = 1, a moment link from before 0.4.3', withByte0(1), /older CLOADM, before 0\.4\.3.*Ask the sender for a new one/],
      ['byte 0 = 5, a program file link from before 0.4.3', withByte0(5), /older CLOADM, before 0\.4\.3/],
      ['byte 0 = 7, a newer CLOADM\'s', withByte0(7), /newer CLOADM \(link format 7; this version reads 6\): reload the page, or update the command-line tool or plugin\./],
      ['a short link of the wrong form', '#l=abc', /This short link is damaged/]]) {
      const r = await said(hash, re);
      check(`refused: ${what}`, r.ok, r.msg);
    }
    check('no #z= and no #l= is no link', (await s.readLink('#zz=1')) === null && (await s.readLink('#share')) === null && (await s.readLink('')) === null);
    const noStore = await rejects(s.readLink('#l=abcdefgh.AAAAAAAAAAAAAAAAAAAAAA'));
    check('a short link with no store to fetch it from: refused, saying so', noStore instanceof Emu.SessionError && /can't be opened here/.test(noStore.message), noStore && noStore.message);
    // the committed link of a 0.4.2 moment: recognised, never decoded
    const fs = require('fs'), path = require('path');
    const old = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/old-links/z1-moment.json'), 'utf8')).z;
    const r = await said(`#z=${old}`, /older CLOADM, before 0\.4\.3/);
    check('a real 0.4.2 moment link (byte 0 = 1): made before 0.4.3, ask for a new one', r.ok, r.msg);
  }

  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL the suite threw:', e.stack); process.exitCode = 1; });
