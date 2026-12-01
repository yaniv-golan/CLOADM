// Run: node tests/link-consent.test.js
//
// The consent rule for every link (0.4.3): nothing a link holds runs, types or plays before the person presses Run,
// and nothing of a link's is written to their Library. Browser-free, no network, no ROMs (BASIC is our stand-in,
// tests/fixtures/basic-standin.js; the programs are our own few bytes).
//  * a moment opens paused on its last frame: the page's clock (Session.advance) runs no frame while the arrival
//    waits for Run (Session.linkHeld), a key on the machine neither runs it nor ends the arrival (a load does), and Run
//    (Session.runLink) resumes it, after which the first key ends the arrival as before;
//  * a program file is placed, never started: on the built-in firmware Run starts what builtinRunStart
//    (js/media/link.js) says it starts (a cartridge, else the binary in memory, else the tape, else the disk's
//    program), and nothing runs before it; on the model's ROMs Run types the link's steps (each as written, with
//    its Enter) and nothing is typed before it; Skip leaves everything placed and types nothing;
//  * a disk from a link is mounted from memory: the media store is never written, the Library never lists it, and
//    what the program writes changes only that copy;
//  * query media (load=, rom=, tape=, disk=, cart=) never act beside a link's fragment (js/config.js parseUrlConfig
//    with the page's hash: LINK_QUERY_REFUSAL), and a share link's address carries none of the visit's.
'use strict';
const Emu = require('./load')();
const { build } = require('./fixtures/basic-standin');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const rejects = async (p) => { try { await p; return null; } catch (e) { return e; } };
// the fill: LDX #$0400 / LDA #$41 / STA ,X+ / CMPX #$0600 / BNE / BRA * (the text screen all "A")
const FILL = Uint8Array.from([0x8E, 0x04, 0x00, 0x86, 0x41, 0xA7, 0x80, 0x8C, 0x06, 0x00, 0x26, 0xF9, 0x20, 0xFE]);
const CFILL = Uint8Array.from([0x8E, 0x04, 0x00, 0x86, 0x43, 0xA7, 0x80, 0x8C, 0x06, 0x00, 0x26, 0xF9, 0x20, 0xFE]);   // "C"
const FIRMWARE = new Uint8Array(require('fs').readFileSync(require('path').join(__dirname, '..', 'examples/chat.bin')));
const chatOn = (s) => s.startChat({ backend: new Emu.ClaudeBackend({ fetch: async () => null, apiKey: 'sk-ant-test' }), channel: new Emu.MemoryChannel(), firmware: FIRMWARE, brief: '', tools: false });
const screenAll = (s, v) => Array.from({ length: 0x200 }, (_, i) => s.readByte(0x400 + i)).every((b) => b === v);
const fresh = (id = 'coco3') => { const s = new Emu.Session({ store: Emu.memoryStore() }); s.switchMachine(id, undefined, { menu: false }); return s; };
// the page's clock: a second of real time, frame by frame
const second = (s) => { let n = 0; for (let i = 0; i < 50; i++) n += s.advance(1000 / s.shownMachine.fps + 0.01); return n; };
const hashOf = (bytes) => `#z=${Buffer.from(bytes).toString('base64url')}`;
// the Session's media store, every write it is asked for counted
const counting = (s) => { const w = [], write = s.media.write.bind(s.media); s.media.write = (...a) => { w.push(a[0]); return write(...a); }; return w; };

const cas = (family = 'dragon') => Emu.buildCas([{ name: 'FILL', type: 'binary', load: 0x7000, exec: 0x7000, data: FILL }], { family });
const dragonBin = Emu.formats.writeDragonDos([{ addr: 0x7000, data: FILL }], 0x7000);
const cart = (() => { const b = new Uint8Array(0x2000).fill(0x12); b.set(CFILL); return b; })();
const vdk = Emu.toVdk(Emu.dragonDosDisk([{ name: 'FILL', ext: 'BIN', data: dragonBin }]), 40, 1);
const D64 = { machine: 'dragon64', config: { cpu: '6809', ram: 64, ssc: 'none' } };

(async () => {
  // ---------------- 1. a moment opens paused until Run ----------------
  {
    const a = fresh('dragon64');
    a.inject([{ addr: 0x7000, data: FILL }], 0x7000);
    a.runFrames(5);
    const link = await a.snapshotLink('https://cloadm.dev/play/');
    const s = fresh('coco3');
    const got = await s.readLink(new URL(link).hash);
    s.openSnapshot(got.value, { shared: true, link: got.link });
    const m = s.shownMachine, f0 = m.frameCount, pc0 = m.cpu.pc, cyc0 = m.cpu.cycles;
    check('a moment from a link arrives waiting for Run (arrivedFromLink.run, Session.linkHeld)', s.arrivedFromLink && s.arrivedFromLink.run === 'waiting' && s.linkHeld === true, JSON.stringify(s.arrivedFromLink));
    const ran = second(s);
    check('... and the page\'s clock runs no frame of it while it waits: paused on its last frame', ran === 0 && m.frameCount === f0 && m.cpu.cycles === cyc0 && m.cpu.pc === pc0, `${ran} frames, ${m.frameCount - f0}`);
    // the picture it waits on: a link leaves the picture out, so it is drawn by a copy run aside for a frame -- the
    // sender's screen (static: the fill's "A"s), never a blank one, and the copy touched none of the machine's memory
    const pic = Array.from(m.render().data), sent = Array.from(a.shownMachine.render().data);
    const memSame = Array.from(m.memoryArray()).every((v, i) => v === a.shownMachine.memoryArray()[i]);
    check('... its screen shows the moment, not a blank picture (drawn by a copy run aside: Session.openSnapshot)',
      pic.some((v) => v !== pic[0]) && pic.every((v, i) => v === sent[i]) && memSame, `${pic.some((v) => v !== pic[0])} ${pic.every((v, i) => v === sent[i])} ${memSame}`);
    s.personInput(s.personMachine);
    check('... a key on the machine neither runs it nor ends the arrival (Run is the way on)', s.arrivedFromLink && s.arrivedFromLink.run === 'waiting' && second(s) === 0 && m.frameCount === f0);
    s.runLink();
    check('Run resumes it: the arrival says done, nothing is held, and the clock runs it on', s.arrivedFromLink && s.arrivedFromLink.run === 'done' && !s.linkHeld && second(s) > 0 && m.frameCount > f0 && screenAll(s, 0x41));
    s.personInput(s.personMachine);
    check('... and after Run the first key ends the arrival, as before', s.arrivedFromLink === null);
    // a load before Run still ends a waiting arrival (the person chose something else), as it ends any arrival
    const l = fresh('coco3');
    l.openSnapshot(got.value, { shared: true, link: got.link });
    l.load('fill.bin', dragonBin);
    check('a load before Run ends the waiting arrival, and nothing is held any more', l.arrivedFromLink === null && !l.linkHeld);
    // a moment opened from a file (not a link) is not held
    const b = fresh('coco3');
    b.openSnapshot(got.value);
    check('a snapshot opened from a file is not held (no link, no Run)', !b.linkHeld && second(b) > 0);
    // leaving the moment (a switch) ends the hold
    const c = fresh('coco3');
    c.openSnapshot(got.value, { shared: true, link: got.link });
    c.switchMachine('coco', undefined, { menu: false });
    check('a switch away from a waiting moment ends the hold with the arrival', !c.linkHeld && c.arrivedFromLink === null && second(c) > 0);
  }

  // ---------------- 1a. Not now starts nothing ----------------
  // dismissArrival (the card's Not now) on a link held for Run is a no-op: still held, nothing typed, no frame run; on a
  // file waiting for its ROMs it takes the card away and runs or types nothing
  {
    const a = fresh('dragon64');
    a.inject([{ addr: 0x7000, data: FILL }], 0x7000);
    a.runFrames(5);
    const got = await a.readLink(new URL(await a.snapshotLink('https://cloadm.dev/play/')).hash);
    const s = fresh('coco3');
    s.openSnapshot(got.value, { shared: true, link: got.link });
    const typed = [], q = s.queueText.bind(s);
    s.queueText = (t, ...r) => { typed.push(t); return q(t, ...r); };
    const m = s.personMachine, f0 = m.frameCount, cyc0 = m.cpu.cycles;
    s.dismissArrival();
    const ran = second(s);
    check('Not now (dismissArrival) on a link held for Run: a no-op -- still held, nothing typed, no frame run',
      !!s.arrivedFromLink && s.arrivedFromLink.run === 'waiting' && s.linkHeld && typed.length === 0 && ran === 0 && m.frameCount === f0 && m.cpu.cycles === cyc0,
      JSON.stringify({ arrived: s.arrivedFromLink && s.arrivedFromLink.run, typed, ran }));
    const k = fresh('coco3');
    const typed2 = [], q2 = k.queueText.bind(k);
    k.queueText = (t, ...r) => { typed2.push(t); return q2(t, ...r); };
    await k.fileShares.open(k.fileShares.fromLink(await Emu.decodeLink(await Emu.encodeLink(k.fileShares.linkOf(Object.assign({}, D64, { basic: 'microsoft', autorun: true, name: 'FILL.CAS', type: 'cas', bytes: cas() }))))));
    const needs = k.arrivedFromLink && k.arrivedFromLink.file && k.arrivedFromLink.file.state;
    const pc0 = k.personMachine.cpu.pc, tape0 = !!k.personMachine.deck.tape;
    k.dismissArrival();
    check('Not now on a file waiting for its ROMs: the card goes, and nothing is typed, loaded or started (the machine as it was)',
      needs === 'needs-roms' && k.arrivedFromLink === null && typed2.length === 0 && !!k.personMachine.deck.tape === tape0 && k.personMachine.cpu.pc === pc0,
      JSON.stringify({ needs, typed2, tape0 }));
  }

  // ---------------- 1b. the hold is the PERSON's machine's, wherever it is shown ----------------
  // A full-screen Claude chat runs its own machine on the page's clock, and the person's beside it (runBeside): a link's
  // moment, or a program file placed, waiting for Run is held there too -- the chat runs, the link's machine does not --
  // until Run. And text typed at a held machine is dropped, not kept to type once Run is pressed.
  {
    const a = fresh('dragon64');
    a.inject([{ addr: 0x7000, data: FILL }], 0x7000);
    a.runFrames(5);
    const got = await a.readLink(new URL(await a.snapshotLink('https://cloadm.dev/play/')).hash);
    const s = fresh('dragon64');
    s.openSnapshot(got.value, { shared: true, link: got.link });
    const m = s.personMachine, f0 = m.frameCount, cyc0 = m.cpu.cycles;
    chatOn(s);
    const chat = s.shownMachine, c0 = chat.frameCount;
    const ran = second(s);
    check('a link\'s moment beside a full-screen chat: the chat runs, and the held moment runs no frame (runBeside: Session.held)',
      chat !== m && s.besideMachine() === m && ran > 0 && chat.frameCount > c0 && m.frameCount === f0 && m.cpu.cycles === cyc0 && s.arrivedFromLink.run === 'waiting',
      `${ran} frames; chat +${chat.frameCount - c0}, moment +${m.frameCount - f0}`);
    s.runLink();
    second(s);
    check('... and after Run it runs on beside the chat', m.frameCount > f0, `moment +${m.frameCount - f0}`);
  }
  {
    const s = fresh('dragon64');
    const card = Object.assign({}, D64, { basic: 'builtin', autorun: true, name: 'game.rom', type: 'rom', bytes: cart });
    await s.fileShares.open(s.fileShares.fromLink(await Emu.decodeLink(await Emu.encodeLink(s.fileShares.linkOf(card)))));
    const m = s.personMachine, f0 = m.frameCount;
    const waiting = !!s.arrivedFromLink && s.arrivedFromLink.run === 'waiting' && !!m.cartPort;
    chatOn(s);
    const ran = second(s);
    check('a link\'s cartridge placed, beside a full-screen chat: the chat runs, the held machine runs no frame', waiting && ran > 0 && m.frameCount === f0 && s.arrivedFromLink.run === 'waiting',
      `${ran} frames; machine +${m.frameCount - f0}`);
  }
  {
    // typed text while held: dropped (nothing queued), and none of it typed after Run
    const a = fresh('dragon64');
    a.runFrames(5);
    const got = await a.readLink(new URL(await a.snapshotLink('https://cloadm.dev/play/')).hash);
    const s = fresh('dragon64');
    s.openSnapshot(got.value, { shared: true, link: got.link });
    const queued = [];
    const q = s.queueText.bind(s);
    s.queueText = (t, ...r) => { queued.push(t); return q(t, ...r); };
    const n = s.typeText('PRINT 1\n');
    s.runLink();
    second(s);
    check('text typed at a held moment is dropped: typeText takes none of it, nothing is queued, nothing typed after Run', n === 0 && queued.length === 0, JSON.stringify({ n, queued }));
  }

  // ---------------- 2. a program file is placed, never started ----------------
  const viaLink = async (s, card) => s.fileShares.fromLink(await Emu.decodeLink(await Emu.encodeLink(s.fileShares.linkOf(card))));
  const builtin = Object.assign({}, D64, { basic: 'builtin', autorun: true });
  for (const [what, card, want, check0] of [
    ['a tape', Object.assign({}, builtin, { name: 'FILL.CAS', type: 'cas', bytes: cas() }), 'deck', (s) => !!s.shownMachine.deck.tape],
    ['a binary', Object.assign({}, builtin, { name: 'fill.bin', type: 'bin', bytes: dragonBin }), 'memory', (s) => s.readByte(0x7000) === 0x8E],
    ['a disk', Object.assign({}, builtin, { name: 'fill.vdk', type: 'vdk', bytes: vdk }), 'drive', (s) => s.drives.status().drives.some((d) => d.drive === 0 && d.file === 'fill.vdk')],
    ['a cartridge', Object.assign({}, builtin, { name: 'game.rom', type: 'rom', bytes: cart }), 'cart', (s) => !!s.shownMachine.cartPort]]) {
    const s = fresh('coco3');
    const c = await viaLink(s, card);
    const info = await s.fileShares.open(c);
    const m = s.shownMachine, f0 = m.frameCount;
    const runs = Emu.builtinRunStart(s.fileShares.linkOf(c));
    check(`built-in firmware, ${what}: placed (${want}), waiting for Run, and builtinRunStart names it`, info.state === 'ready' && s.linkHeld && check0(s) && runs && runs.from === want, `${info.state} ${JSON.stringify(runs)}`);
    second(s);
    check(`built-in firmware, ${what}: nothing runs before Run (no frame, the screen not filled)`, m.frameCount === f0 && !screenAll(s, 0x41) && !screenAll(s, 0x43));
    const after = s.runLink();
    for (let i = 0; i < 6; i++) second(s);
    check(`built-in firmware, ${what}: Run starts it (the screen filled), and the card says it is running`, (screenAll(s, 0x41) || screenAll(s, 0x43)) && s.arrivedFromLink.file.state === 'running' && after && after.state === 'running', `${s.arrivedFromLink.file.state}`);
  }

  // on the model's ROMs (our stand-in BASIC): the steps are typed on Run, and only then
  {
    const s = fresh('coco3');
    for (const [k, v] of Object.entries(build(Emu, 'dragon64'))) s.roms.put('dragon64', k, v, `${k}.rom`);
    const c = await viaLink(s, Object.assign({}, D64, { basic: 'microsoft', autorun: true, name: 'FILL.CAS', type: 'cas', bytes: cas() }));
    check('item 6: the card read from the link keeps its steps, dos, put and drive', JSON.stringify(c.steps) === '["CLOADM","EXEC"]' && c.put === 'deck' && c.dos === null && c.drive === null, JSON.stringify(Object.assign({}, c, { bytes: undefined })));
    const typed = [];
    const q = s.queueText.bind(s);
    s.queueText = (t, ...a) => { typed.push(t); return q(t, ...a); };
    const info = await s.fileShares.open(c);
    const cardOf = (x) => Emu.arrivalCard(x.arrivedFromLink);
    check('on the ROMs, a tape with steps: in the deck, waiting for Run, and the card says so, with Run (no command to type)', info.state === 'ready' && s.linkHeld && !!s.shownMachine.deck.tape
      && cardOf(s).head === 'Someone sent you FILL.CAS, a tape' && cardOf(s).body === 'It\'s in the tape deck, not started. Press Run to load and start it.' && cardOf(s).primary.id === 'run', JSON.stringify(cardOf(s)));
    second(s);
    check('... nothing is typed before Run', typed.length === 0, JSON.stringify(typed));
    s.runLink();
    check('... Run types the steps, each as written with its Enter, in order; the card goes', typed.join('') === 'CLOADM\nEXEC\n' && !s.linkHeld && cardOf(s) === null, JSON.stringify(typed));
    // a link whose sender chose not to start it (no steps): still placed and held, and Run types the load alone (no card
    // asks the person to type it)
    const k = fresh('coco3');
    for (const [kk, v] of Object.entries(build(Emu, 'dragon64'))) k.roms.put('dragon64', kk, v, `${kk}.rom`);
    const typed2 = [];
    const q2 = k.queueText.bind(k);
    k.queueText = (t, ...a) => { typed2.push(t); return q2(t, ...a); };
    await k.fileShares.open(await viaLink(k, Object.assign({}, D64, { basic: 'microsoft', autorun: false, name: 'FILL.CAS', type: 'cas', bytes: cas() })));
    check('autorun off: the tape in the deck, held for Run, nothing typed', !!k.shownMachine.deck.tape && k.linkHeld && typed2.length === 0 && second(k) === 0, JSON.stringify(typed2));
    k.runLink();
    check('... Run types the load alone (CLOADM: the sender chose not to start it)', typed2.join('') === 'CLOADM\n' && !k.linkHeld, JSON.stringify(typed2));
  }

  // item 6: an unsupported single file is refused for what it is, not as "more than one"
  {
    const s = fresh('coco3');
    const link = s.fileShares.linkOf(Object.assign({}, builtin, { name: 'FILL.CAS', type: 'cas', bytes: cas() }));
    link.open.start.files = [{ name: 'NOTES.ASM', type: 'asm', data: new TextEncoder().encode(' NOP\n'), put: 'assembler' }];
    const e = (() => { try { s.fileShares.fromLink(link); return null; } catch (x) { return x; } })();
    check('a link holding one file this version doesn\'t open from a program-file link: refused by its name and type, not as "more than one"',
      e instanceof Emu.SessionError && e.message === 'This link holds NOTES.ASM, a file this version of CLOADM doesn\'t open from a program file link yet.', e && e.message);
  }

  // ---------------- 3. a link's disk is mounted from memory ----------------
  {
    const s = fresh('coco3'), writes = counting(s), writesBefore = writes.length;
    const c = await viaLink(s, Object.assign({}, builtin, { name: 'fill.vdk', type: 'vdk', bytes: vdk }));
    await s.fileShares.open(c);
    const lib = await s.drives.list();
    const st = s.drives.status().drives.find((d) => d.drive === 0);
    check('a link\'s disk: in drive 0, not linked to the Library (stored false), and the media store never written', !!st && st.stored === false
      && writes.slice(writesBefore).every((n) => !/^disks\//.test(n)) && !lib.some((f) => /fill\.vdk$/i.test(f.name)), JSON.stringify({ st, writes: writes.slice(writesBefore), lib }));
    // nothing of the person's on it yet: the link's own disk, before Run, is not a switch question (another link opened
    // over it, a switch); once Run has started its program (it may write the disk), it is
    check('... before Run, switching away loses nothing of the person\'s: the link\'s own disk is not counted (Session.switchLoses)',
      s.takenOut('dragon64').some((x) => x.kind === 'disk') && s.switchLoses('dragon64') === false);
    s.runLink();
    check('... after Run (its program started), the disk counts: switching away asks', s.switchLoses('dragon64') === true);
    for (let i = 0; i < 4; i++) second(s);
    await s.drives.writesDone();
    check('... after Run too: the program\'s disk is still only in memory', !(await s.drives.list()).some((f) => /fill\.vdk$/i.test(f.name)) && writes.slice(writesBefore).every((n) => !/^disks\//.test(n)));
  }
  // The person's OWN Library disk carrying the link file's name is theirs (Session.switchLoses: only the link's
  // unstored disk is exempted). Every way the person puts a disk in is their input (a touch: it ends the arrival and is
  // itself something to lose), so the state -- a held arrival, nothing touched, and their stored fill.vdk in the drive
  // -- is put together here: the mount's own touch is set aside, so only the disk can make the switch ask.
  {
    const s = fresh('dragon64');
    await s.drives.newDisk(1, { format: 'vdk', tracks: 40, heads: 1 }, { name: 'fill.vdk' });   // their own disk, in the Library
    await s.fileShares.open(await viaLink(s, Object.assign({}, builtin, { name: 'fill.vdk', type: 'vdk', bytes: vdk })));
    const held = s.arrivedFromLink;
    check('the person\'s own Library disk: (the control) the link\'s held disk alone loses nothing', !!held && held.run === 'waiting' && s.switchLoses('coco') === false);
    await s.drives.eject(0);
    const touch = s.touch;
    s.touch = () => 0;
    try { await s.drives.mount(0, 'fill.vdk'); } finally { s.touch = touch; }   // their stored fill.vdk, where the link's was
    const st = s.drives.status().drives.find((d) => d.drive === 0);
    check('the person\'s own Library disk named as the link\'s file is NOT exempted: switching away asks (it is stored, theirs)',
      !!st && st.stored === true && st.file === 'fill.vdk' && s.arrivedFromLink === held && held.run === 'waiting' && s.touches() === 0 && s.touches(s.personMachine) === 0
      && s.switchLoses('coco') === true, JSON.stringify([st, s.touches()]));
  }

  // ---------------- 4. query media never act beside a link's fragment ----------------
  {
    const parse = (q, hash) => Emu.parseUrlConfig(`?${q}`, 'dragon64', { hash });
    const plain = parse('machine=coco&load=https://example.com/a.bin&rom=https://example.com/b.rom', '');
    check('(the control) without a fragment the query\'s media and ROMs are read as before', plain.media.length === 1 && plain.roms.length === 1, JSON.stringify(plain.media));
    for (const hash of ['#z=AAAA', '#l=abcdefgh.key']) {
      const c = parse('machine=coco&load=https://example.com/a.bin&tape=https://example.com/t.cas&disk=https://example.com/d.dsk&cart=https://example.com/c.ccc&rom=https://example.com/b.rom', hash);
      check(`beside ${hash.slice(0, 3)}: no media and no ROMs are taken from the query, and the refusal is said`, c.media.length === 0 && c.roms.length === 0
        && c.errors.some((x) => x === Emu.LINK_QUERY_REFUSAL), JSON.stringify(c.errors));
    }
    // nitros9= too: it would boot the person's own image onto the machine the link's file is held on (the file still
    // placed, for Run to start on top of NitrOS-9)
    check('(the control) without a fragment nitros9= boots NitrOS-9 as before', parse('machine=coco3&nitros9=1', '').nitros9 === true);
    for (const hash of ['#z=AAAA', '#l=abcdefgh.key']) {
      const c = parse('machine=coco3&becker=1&nitros9=myboot.dsk', hash);
      check(`beside ${hash.slice(0, 3)}: nitros9= boots nothing, and the refusal is said once`, c.nitros9 === null
        && c.errors.filter((x) => x === Emu.LINK_QUERY_REFUSAL).length === 1 && !c.errors.some((x) => /^nitros9/.test(x)), JSON.stringify(c.errors));
    }
    const odd = parse('machine=dragon64&nitros9=1', '#z=AAAA');
    check('beside a fragment, nitros9= on a machine it does not boot on is the same refusal, not its own message', odd.nitros9 === null
      && odd.errors.length === 1 && odd.errors[0] === Emu.LINK_QUERY_REFUSAL, JSON.stringify(odd.errors));
    const s = fresh('coco3');
    const url = new URL(await s.snapshotLink('https://cloadm.dev/play/?load=https://example.com/a.bin&rom=https://example.com/b.rom&tape=x'));
    check('a share link\'s address carries none of the visit\'s query media', !['load', 'rom', 'tape', 'disk', 'cart'].some((k) => url.searchParams.has(k)), url.search);
  }

  // ---------------- 5. a link never replaces the person's own Library disk of the same name ----------------
  // The recipient already has a fill.vdk of their own in the Library; a link's disk is named fill.vdk too. Opening the
  // link, pressing Run and letting its program run writes nothing to the media store, and their disk keeps its bytes.
  // (A shared moment carries no disk bytes at all: it finds a drive's image among the recipient's stored images by CRC,
  // a read, and restores it unstored - Session.snapshotRoms, imageByCrc.)
  {
    const mine = Emu.toVdk(Emu.dragonDosDisk([{ name: 'MINE', ext: 'DAT', data: Uint8Array.from([1, 2, 3, 4]) }]), 40, 1);
    const ownDisk = async (s) => { await s.media.write('disks/fill.vdk', mine); return counting(s); };
    const same = async (s) => { const b = await s.media.read('disks/fill.vdk'); return b.length === mine.length && b.every((v, i) => v === mine[i]); };
    const names = async (s) => (await s.drives.list()).map((f) => f.name).filter((n) => /fill\.vdk$/i.test(n));
    {
      const s = fresh('dragon64'), writes = await ownDisk(s);
      await s.fileShares.open(await viaLink(s, Object.assign({}, D64, { basic: 'builtin', autorun: true, name: 'fill.vdk', type: 'vdk', bytes: vdk })));
      const st = s.drives.status().drives.find((d) => d.drive === 0);
      check('a file link\'s disk named as the person\'s own Library disk: held for Run, in drive 0 unstored; nothing written, their disk as it was',
        s.linkHeld && !!st && st.stored === false && writes.length === 0 && await same(s) && (await names(s)).length === 1, JSON.stringify({ st, writes }));
      s.runLink();
      for (let i = 0; i < 4; i++) second(s);
      await s.drives.writesDone();
      check('... after Run and its program running: still nothing written, their fill.vdk keeps its bytes, the Library lists it once',
        writes.length === 0 && await same(s) && (await names(s)).length === 1, JSON.stringify(writes));
    }
  }

  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL the suite threw:', e.stack); process.exitCode = 1; });
