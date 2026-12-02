// Run: node tests/liza-postcard.test.js
//
// LIZA postcards (js/postcard.js; the link: js/media/link.js, labelled a postcard, sealed with label 3):
//  * LIZA's addresses the Session listens at are the assembled sources' symbols, in both builds;
//  * hearing a chat: each line LIZA answers, as READLN kept it (upper case); BYE is not a line; a Reset that runs LIZA
//    again, a LIZA opened from a moment, the Claude chat and another program give no postcard; after BYE the chat can
//    still be sent from the goodbye and the welcome menu;
//  * the link: round trip (long and short), what a reader refuses (damaged, lines LIZA can't have typed, too many, a
//    machine CLOADM lacks or one without LIZA), and a newer CLOADM's (a newer JSON version, a newer byte 0, a newer kind);
//  * the replay: the picture (replayed off-screen from the link) and the recipient's replay are the live screen, pixel
//    for pixel, at 1 and 20 lines, on every model; at 23 lines the postcard keeps the last 20 (from line 4), and its
//    picture is what the recipient sees, not the sender's screen (which answered differently: the rotation);
//  * the recipient: LIZA waits; Replay types at about 25 characters a second, each line once LIZA asks for it; Skip
//    types the rest at once; then it is their turn, and their first key ends the arrival.
const fs = require('fs'), path = require('path');
const Emu = require('./load')();
const PC = require('../js/postcard.js');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const rejects = async (p) => { try { await p; return null; } catch (e) { return e; } };
const ROOT = path.join(__dirname, '..');
const bin = (f) => fs.readFileSync(path.join(ROOT, 'examples', f));
const BASE = 'https://cloadm.dev/play/';

// a fresh Session with LIZA started on `id` (the 6803 build needs its 20K)
function liza(id = 'dragon64', opts = { welcomeMenu: false }) {
  const s = new Emu.Session(opts);
  s.switchMachine(id, id === 'mc10' || id === 'alice' ? { ram: 20 } : {}, { menu: false });
  s.runLiza(bin(s.lizaFile));
  s.runFrames(60);
  return s;
}
const say = (s, lines) => { for (const l of lines) { s.typeText(`${l}\n`); s.runFrames(200); } };
const sameFrame = (a, b) => a.width === b.width && a.height === b.height && a.data.every((v, i) => v === b.data[i]);
// the recipient's replay, skipped to the end and settled
function received(card, kind = 'skip') {
  const r = new Emu.Session({ welcomeMenu: false });
  r.switchMachine('coco3', {}, { menu: false });
  r.postcards.open(card, { kind: 'long' }, bin(r.postcards.fileFor(card.machine)));
  r.runFrames(30);
  if (kind === 'skip') r.postcards.skip(); else r.postcards.play();
  for (let i = 0; i < 20000 && r.arrivedFromLink && r.arrivedFromLink.postcard.state !== 'done'; i++) r.runFrames(1);
  r.runFrames(2);
  return r;
}
// lines that make the rotation matter: the same keyword again and again gets the next reply each time
const MISS = ['I MISS MY DRAGON', 'BECAUSE IT WAS MAGIC', 'I MISS MY DRAGON', 'YOU ARE A COMPUTER', 'I MISS MY DRAGON', 'MY MOTHER LIKED IT',
  'I AM SAD', 'I MISS MY DRAGON', 'YOU ARE A COMPUTER', 'I AM SAD', 'MY FATHER TOO', 'I MISS MY DRAGON', 'HELLO', 'BECAUSE', 'I AM SAD', 'YOU ARE NICE',
  'I MISS MY DRAGON', 'MY DOG', 'I AM SAD', 'YOU ARE A COMPUTER', 'I MISS MY DRAGON', 'BECAUSE', 'I AM SAD'];

(async () => {
  // ---- LIZA's addresses ----
  {
    const inc = (f) => { const p = path.join(ROOT, 'examples', f); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
    const a = Emu.assemble(fs.readFileSync(path.join(ROOT, 'examples/liza.asm'), 'utf8'), '6809', { include: inc });
    const b = [{ MC10: 1, ALICE: 0, SIX09: 0 }, { MC10: 0, ALICE: 1, SIX09: 0 }].map((defines) =>
      Emu.assemble(fs.readFileSync(path.join(ROOT, 'examples/liza6803.asm'), 'utf8'), '6803', { include: inc, defines }));
    const sym = { start: 'START', heard: 'NOTBYE', bye: 'BYENOW', readln: 'READLN', inbuf: 'INBUF' };
    const same = (r, at) => r.ok && Object.entries(sym).every(([k, n]) => r.symbols.get(n) === at[k]);
    check('LIZA_AT is the 6809 build\'s START, NOTBYE, BYENOW, READLN and INBUF', same(a, PC.LIZA_AT['6809']));
    check('... and both 6803 builds\' (MC-10, Alice)', b.every((r) => same(r, PC.LIZA_AT['6803'])));
  }

  // ---- hearing a chat ----
  {
    const s = liza();
    check('nothing typed yet: no postcard', s.postcards.current() === null);
    say(s, ['i miss my dragon', 'BECAUSE IT WAS MAGIC']);
    const c = s.postcards.current();
    check('each line LIZA answered, as READLN kept it (upper case)', !!c && JSON.stringify(c.lines) === '["I MISS MY DRAGON","BECAUSE IT WAS MAGIC"]' && c.all === 2 && c.from === 1 && !c.trimmed && !c.ended, JSON.stringify(c));
    const ev = [];
    s.on((e, a) => { if (e === 'postcard') ev.push(a || 'line'); });
    say(s, ['BYE']);
    const d = s.postcards.current();
    check('BYE ends the chat: it is not a line, and the chat can still be sent', !!d && d.lines.length === 2 && d.ended && ev.join() === 'ended', `${JSON.stringify(d)} ${ev}`);
    // the welcome menu after the goodbye (the page starts it on 'menu'): still offered there
    s.startWelcome(bin('welcome.bin'));
    s.runFrames(5);
    check('after BYE, from the welcome menu: still offered', !!s.postcards.current() && s.bundledRunning === 'welcome');
    s.runGame('examples/2048.json', bin('2048.bin'));
    s.runFrames(5);
    check('... and gone once another program runs', s.postcards.current() === null);
  }
  {
    const s = liza();
    say(s, ['HELLO']);
    s.runFrames(5);
    // BREAK in READLN goes to the goodbye as BYE does
    s.shownMachine.stubKeys.push(3);
    s.runFrames(50);
    const c = s.postcards.current();
    check('BREAK ends the chat as BYE does: the chat can be sent', !!c && c.ended && c.lines.join() === 'HELLO', JSON.stringify(c));
  }
  {
    const s = liza();
    say(s, ['HELLO']);
    s.reset();
    s.runFrames(60);
    say(s, ['I AM SAD']);
    check('a Reset that runs LIZA again (its rotation where it was): no postcard', s.postcards.current() === null);
  }
  {
    // a LIZA opened from a moment: its lines were typed before, somewhere else
    const a = liza();
    say(a, ['HELLO']);
    const file = await a.shareFile();
    const b = new Emu.Session({ welcomeMenu: false });
    b.switchMachine('dragon64', {}, { menu: false });
    b.openSnapshot(await b.readSnapshot(file.bytes));
    say(b, ['I AM SAD']);
    check('a LIZA opened from a moment: no postcard', b.postcards.current() === null);
  }
  {
    // the Claude chat on screen is never LIZA's: no postcard of it (startChat puts its own machine on screen)
    const s = liza();
    say(s, ['HELLO']);
    const shown = s._shown;
    s.chatMachines = { chat: shown, basic: null };
    check('the Claude chat\'s machine on screen: no postcard', s.postcards.current() === null);
    s.chatMachines = null;
    check('... (and the same chat with LIZA on screen: one)', !!s.postcards.current());
  }

  // ---- the link ----
  const card = { machine: 'dragon64', lines: ['I MISS MY DRAGON', 'BECAUSE IT WAS MAGIC'] };
  const zlib = require('zlib');
  const headerOf = (bytes) => { const box = zlib.inflateRawSync(Buffer.from(bytes.subarray(9))); return JSON.parse(box.subarray(4, 4 + box.readUInt32LE(0)).toString()); };
  {
    const q = new Emu.Session({ welcomeMenu: false });
    const bytes = await q.postcards.bytes(card);
    check('the link: byte 0 = 6, labelled a postcard (3)', bytes[0] === 6 && Emu.labelOf(await Emu.decodeLink(bytes)) === 3);
    const back = await q.postcards.fromBytes(bytes);
    check('round trip: the machine and the lines', JSON.stringify(back) === JSON.stringify(card), JSON.stringify(back));
    const h = headerOf(bytes);
    check('what it holds: LIZA started afresh on the built-in firmware, the lines typed into it, nothing else', JSON.stringify(h) === JSON.stringify({ v: 1, machine: 'dragon64', config: {}, firmware: 'builtin',
      open: { start: { program: 'liza', files: [], dos: null, cart: null, steps: [], type: { lines: card.lines, into: 'liza' }, build: null } }, blobs: [] }), JSON.stringify(h));
    const s = liza();
    say(s, card.lines);
    const url = await s.postcards.link(BASE);
    check('the long link: the machine\'s address with the postcard in #z=', /^https:\/\/cloadm\.dev\/play\/\?machine=dragon64#z=[A-Za-z0-9_-]+$/.test(url), url);
    const r = new Emu.Session({ welcomeMenu: false });
    const read = await r.readLink(url.slice(url.indexOf('#')));
    check('... read back as the postcard', read.what === 'postcard' && JSON.stringify(read.value) === JSON.stringify(card));
    const store = new Emu.MemoryShortLinkStore();
    const short = await s.postcards.shortLink(store);
    const id = short.url.split('/').pop().split('#')[0], key = short.url.split('#')[1];
    const kept = store.links.get(id);
    check('the short link: sealed (version 2, label 3), no picture', !!kept && kept.sealed[0] === 2 && kept.sealed[1] === 3 && kept.png === null && kept.machine === 'dragon64', short.url);
    const got = await r.readLink(`#l=${id}.${key}`, store);
    check('... opened with its key: the postcard', got.what === 'postcard' && JSON.stringify(got.value) === JSON.stringify(card) && got.link.id === id);
  }
  {
    const r = new Emu.Session({ welcomeMenu: false });
    // a postcard link built by hand from its header (an encoder never writes a bad one)
    const z = (lines, machine = 'dragon64', extra = {}) => {
      const h = Object.assign({ v: 1, machine, config: {}, firmware: 'builtin', open: Emu.startOpening({ program: 'liza', type: { lines, into: 'liza' } }), blobs: [] }, extra);
      const json = Buffer.from(JSON.stringify(h)), u32 = Buffer.alloc(4); u32.writeUInt32LE(json.length);
      const packed = zlib.deflateRawSync(Buffer.concat([u32, json]));
      const head = Buffer.alloc(9); head[0] = 6; head.writeUInt32LE(packed.length, 1); head.writeUInt32LE(zlib.crc32(packed), 5);
      return `#z=${Buffer.concat([head, packed]).toString('base64url')}`;
    };
    const err = async (hash, re, name) => { const e = await rejects(r.readLink(hash)); check(`refused: ${name}`, e instanceof Emu.SessionError && re.test(e.message), e && e.message); };
    check('a good one reads', JSON.stringify((await r.readLink(z(['HELLO']))).value) === '{"machine":"dragon64","lines":["HELLO"]}');
    await err(z(['HELLO'], 'dragon64', { v: 2 }), /newer CLOADM \(header version 2; this version reads 1\)/, 'a newer header (version 2): "made by a newer CLOADM"');
    await err(z(['hello']), /link is damaged/, 'a line in lower case (READLN keeps none)');
    await err(z(['A'.repeat(61)]), /link is damaged/, 'a line of 61 characters (READLN keeps 60)');
    await err(z(['HI\u0007']), /link is damaged/, 'a control character');
    await err(z(Array(21).fill('HI')), /link is damaged/, '21 lines (a postcard holds 20)');
    await err(z([]), /link is damaged/, 'no lines');
    await err(z([3]), /link is damaged/, 'a line that is not text');
    await err(z(['HELLO'], 'zx81'), /link is damaged/, 'a machine CLOADM lacks');
    await err(z(['HELLO'], 'dragon64', { firmware: 'roms' }), /link is damaged/, 'LIZA on the model\'s ROMs');
    check('a line of 60 characters and 20 lines read', !!(await r.readLink(z(Array(20).fill('B'.repeat(60))))));
    const cut = z(['HELLO']).slice(0, 22);
    check('refused: a link cut short, saying so', /cut short/.test((await rejects(r.readLink(cut))).message));
    check('LIZA\'s build for a model is its card\'s (examples/liza.json), and a model CLOADM lacks has none', PC.lizaBuildFor('alice').file === 'liza6803-alice.bin'
      && PC.lizaBuildFor('alice').needs.ram === 20 && PC.lizaBuildFor('dragon64').file === 'liza.bin' && PC.lizaBuildFor('dragon64').needs === null
      && PC.lizaBuildFor('coco3', { cpu: '6309' }).file === 'liza.bin' && PC.lizaBuildFor('zx81') === null);
    check('the encoder refuses what a reader would', (await rejects(r.postcards.bytes({ machine: 'dragon64', lines: ['lower'] }))) instanceof Emu.SessionError
      && (await rejects(r.postcards.bytes({ machine: 'dragon64', lines: Array(21).fill('X') }))) instanceof Emu.SessionError);
  }

  // ---- the replay: the same screen ----
  for (const n of [1, 20]) {
    const s = liza();
    say(s, MISS.slice(0, n));
    s.runFrames(2);
    const c = s.postcards.current(), live = s.shownMachine.render();
    const pic = s.postcards.replayFrame(await s.postcards.fromBytes(await s.postcards.bytes(c)), bin(s.lizaFile));
    check(`${n} line${n === 1 ? '' : 's'}: the picture (replayed off-screen from the link) is the live screen, pixel for pixel`, sameFrame(pic, live));
    const r = received(c);
    check(`${n} line${n === 1 ? '' : 's'}: the recipient's replay ends on the same screen`, sameFrame(r.shownMachine.render(), live) && r.screenText().join('\n') === s.screenText().join('\n'));
  }
  {
    const s = liza();
    say(s, MISS);
    s.runFrames(2);
    const c = s.postcards.current(), live = s.shownMachine.render();
    check('23 lines: the postcard keeps the last 20, from line 4', c.all === 23 && c.lines.length === 20 && c.from === 4 && c.trimmed && JSON.stringify(c.lines) === JSON.stringify(MISS.slice(3)));
    check('... and says so: "Postcards hold 20 lines: this one starts at your line 4."', PC.POSTCARD_TEXT.trimmed(c.from) === 'Postcards hold 20 lines: this one starts at your line 4.');
    const pic = s.postcards.replayFrame(await s.postcards.fromBytes(await s.postcards.bytes(c)), bin(s.lizaFile));
    const r = received(c);
    check('23 lines: the picture is what the recipient sees', sameFrame(pic, r.shownMachine.render()));
    check('... which is not the sender\'s screen (a fresh LIZA answers the 20 lines differently: its rotation)', !sameFrame(pic, live) && r.screenText().join() !== s.screenText().join());
  }
  // every model with LIZA: one line, the picture is the live screen
  for (const id of Object.keys(Emu.profiles)) {
    const s = liza(id);
    say(s, ['I MISS MY DRAGON']);
    s.runFrames(2);
    const c = s.postcards.current();
    const pic = c && s.postcards.replayFrame(c, bin(s.lizaFile));
    check(`${id}: a chat heard, and its picture is the live screen`, !!c && c.machine === id && sameFrame(pic, s.shownMachine.render()));
  }

  // ---- the recipient ----
  {
    const r = new Emu.Session({ welcomeMenu: false });
    r.switchMachine('coco3', {}, { menu: false });
    const states = [];
    r.on((e) => { if (e === 'arrival') states.push(r.arrivedFromLink && r.arrivedFromLink.postcard ? r.arrivedFromLink.postcard.state : 'none'); });
    const mc = { machine: 'mc10', lines: ['I MISS MY DRAGON', 'HELLO'] };
    r.postcards.open(mc, { kind: 'short', id: 'abcdefgh' }, bin(r.postcards.fileFor('mc10')));
    const m = r.shownMachine;
    check('LIZA started afresh on the sender\'s model (the MC-10 with the 20K LIZA needs), on the built-in firmware', m.id === 'mc10' && m.config.ram >= 20 && r.bundledRunning === 'liza');
    const said = () => { const c = Emu.arrivalCard(r.arrivedFromLink); return `${c.head} / ${c.body}`; };
    check('the arrival: "A postcard from LIZA" / "Someone\'s chat with LIZA, 2 lines. …", ready, a short link\'s id kept', r.arrivedFromLink.postcard.state === 'ready' && r.arrivedFromLink.postcard.lines === 2 && r.arrivedFromLink.id === 'abcdefgh'
      && said() === 'A postcard from LIZA / Someone\'s chat with LIZA, 2 lines. Watch it again, then carry on the conversation.', said());
    r.runFrames(100);
    check('nothing is typed until Replay or Skip', !r.screenText().join('\n').includes('MISS') && r.postcards.pending);
    r.postcards.play();
    let frames = 0;
    for (; frames < 2000 && r.arrivedFromLink.postcard.state !== 'done'; frames++) r.runFrames(1);
    const chars = mc.lines.join('').length + mc.lines.length;
    // about 25 a second: the characters take chars / 25 seconds, plus LIZA's own answering time
    check('Replay types at about 25 characters a second', frames >= Math.floor(chars / 25 * m.fps) && frames < chars / 25 * m.fps + 2 * m.fps, `${frames} frames for ${chars} characters at ${m.fps} fps`);
    check('... then "Your turn: type to LIZA."; the card states went ready, replaying, done', states.join() === 'ready,replaying,done' && !r.postcards.pending && said() === 'A postcard from LIZA / Your turn: type to LIZA.', states.join());
    check('... with both lines answered on the screen', r.screenText().join('\n').includes('> I MISS MY DRAGON') && r.screenText().join('\n').includes('> HELLO'));
    r.typeText('X');
    check('their first key ends the arrival', r.arrivedFromLink === null);
  }
  {
    // a key (Skip) in the middle of the replay types the rest at once
    const r = new Emu.Session({ welcomeMenu: false });
    r.switchMachine('dragon64', {}, { menu: false });
    r.postcards.open({ machine: 'dragon64', lines: MISS.slice(0, 5) }, { kind: 'long' }, bin('liza.bin'));
    r.runFrames(20);
    r.postcards.play();
    r.runFrames(40);
    r.postcards.skip();
    let f = 0;
    for (; f < 2000 && r.arrivedFromLink.postcard.state !== 'done'; f++) r.runFrames(1);
    r.runFrames(2);
    const ref = received({ machine: 'dragon64', lines: MISS.slice(0, 5) });
    check('Skip during the replay: the rest at once, the same end', f < 100 && r.screenText().join() === ref.screenText().join(), `${f} frames`);
    // a machine switch ends the arrival and the replay
    const t = new Emu.Session({ welcomeMenu: false });
    t.switchMachine('dragon64', {}, { menu: false });
    t.postcards.open({ machine: 'dragon64', lines: ['HELLO'] }, { kind: 'long' }, bin('liza.bin'));
    t.switchMachine('coco', {}, { menu: false });
    t.runFrames(5);
    check('a switch ends the postcard\'s arrival and its replay', t.arrivedFromLink === null && !t.postcards.pending && t.postcards.replay === null);
  }

  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})();
