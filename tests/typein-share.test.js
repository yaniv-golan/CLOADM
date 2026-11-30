// Run: node tests/typein-share.test.js
//
// Type-ins (0.4.3; js/typein-share.js, js/media/link.js, js/ui/arrival.js):
//  1. the link: a type-in is its lines typed into BASIC (type: { lines, into: 'basic' }) on the model's ROMs, where it
//     is from its credit (1-80 characters, $20-$7E); a plain program is its listing (PROGRAM.BAS); both round-trip
//     through the long link and the short link (sealed version 2, label 2); a credit over 80 characters or with a
//     character outside $20-$7E, a line that is not a numbered program line: damaged;
//  2. a page of 0.4.2 (its decoders, taken from the git tag) refuses this version's links as "made by a newer CLOADM",
//     long and short, never misreading one;
//  3. the sender: "Where it's from" as typed (sourceFromField: trimmed, empty = none, "Use plain letters, digits and
//     punctuation." otherwise) and the type-in switch reach the link through Session.programLink / programShortLink;
//  4. the arrival: a type-in opens on BASIC (our stand-in, tests/fixtures/basic-standin.js, its idle loop reading the
//     keyboard: no ROM) with nothing loaded and its card waiting; Type it in types each line, only after the line
//     before was read (each key a paced key: held until read, given again if not; a BASIC that reads no key gets
//     nothing past the first) and the machine reads the keyboard again; Skip types the rest; the card's words at each step;
//     without the BASIC ROM it waits as any program does, and a plain link with a source says it on its usual card;
//     a source that looks like markup is kept as the text it is;
//  5. the pace: POSTCARD_CPS (25) characters a second of the machine's time, measured on the built-in firmware, whose
//     line editor takes a key code as fast as it is given (through the keyboard matrix, with BASIC, the Typist's own
//     rate is lower: about 10 a second on a Dragon); a key's skip types the rest faster than that.
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const { pathToFileURL } = require('url');
const Emu = require('./load')();
const { build } = require('./fixtures/basic-standin');
const TI = require('../js/typein-share.js');
const { POSTCARD_CPS } = require('../js/postcard.js');
const { PACE } = require('../js/machines/typist.js');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const rejects = async (p) => { try { await p; return null; } catch (e) { return e; } };
const BASE = 'https://cloadm.dev/play/';
const SOURCE = 'Dragon User, June 1983, p. 34';
const TEXT = '10 PRINT "HELLO"\n20 GOTO 10\n30 END';
const zlib = require('zlib');
// a link's header, unpacked by hand (byte 0, the 9-byte head, deflate-raw of [u32 H][header][blobs])
const unpack = (bytes) => { const box = zlib.inflateRawSync(Buffer.from(bytes.subarray(9))); return JSON.parse(box.subarray(4, 4 + box.readUInt32LE(0)).toString()); };
// a link built by hand from a header with no blobs (a type-in has none)
const pack = (h) => {
  const json = Buffer.from(JSON.stringify(Object.assign({ blobs: [] }, h))), u32 = Buffer.alloc(4); u32.writeUInt32LE(json.length);
  const packed = zlib.deflateRawSync(Buffer.concat([u32, json]));
  const head = Buffer.alloc(9); head[0] = 6; head.writeUInt32LE(packed.length, 1); head.writeUInt32LE(zlib.crc32(packed), 5);
  return new Uint8Array(Buffer.concat([head, packed]));
};
const LINES = TEXT.split('\n');
// a Session on the stand-in BASIC (for the machines given), the machine on screen another one
function standinSession(ids = ['dragon64'], { scan = true } = {}) {
  const s = new Emu.Session({ store: Emu.memoryStore() });
  for (const id of ids) for (const [k, v] of Object.entries(build(Emu, id, { scan }))) s.roms.put(id, k, v, `${k}.rom`);
  s.switchMachine('mc10', undefined, { menu: false });
  return s;
}

(async () => {
  // ---- 1. the link ----
  {
    const s0 = new Emu.Session({ store: Emu.memoryStore() });
    const plain = unpack(await Emu.encodeLink(s0.programLinkOf({ machine: 'dragon64', config: {}, text: TEXT, source: null, typeIn: false })));
    check('a plain program: its listing as PROGRAM.BAS, RUN on Run, no credit', plain.open.start.files[0].name === 'PROGRAM.BAS' && JSON.stringify(plain.open.start.steps) === '["RUN"]' && !plain.about && plain.open.start.type === null);
    const typeIn = unpack(await Emu.encodeLink(s0.programLinkOf({ machine: 'dragon64', config: {}, text: TEXT, source: SOURCE, typeIn: true })));
    check('a type-in with a source: its lines typed into BASIC, on the model\'s ROMs, no file, the source as the credit', JSON.stringify(typeIn.open.start.type) === JSON.stringify({ lines: LINES, into: 'basic' })
      && typeIn.open.start.files.length === 0 && typeIn.firmware === 'roms' && typeIn.about.credit === SOURCE && typeIn.blobs.length === 0, JSON.stringify(typeIn));
    const back = s0.programOf(await Emu.decodeLink(await Emu.encodeLink(s0.programLinkOf({ machine: 'dragon64', config: {}, text: TEXT, source: SOURCE, typeIn: true }))));
    check('a type-in round-trips', back.machine === 'dragon64' && back.text === TEXT && back.source === SOURCE && back.typeIn === true, JSON.stringify(back));
    const back1 = s0.programOf(await Emu.decodeLink(await Emu.encodeLink(s0.programLinkOf({ machine: 'dragon64', config: {}, text: TEXT, source: null, typeIn: false }))));
    check('a plain program reads with no source and not a type-in', back1.source === null && back1.typeIn === false && back1.text === TEXT, JSON.stringify(back1));
    const edge = '~ !"#$%&\'()*+,-./0123456789:;<=>?@AZ[\\]^_`az{|}'.padEnd(80, 'x');
    check('(the edge source is 80 characters, $20 to $7E)', edge.length === 80);
    const e80 = s0.programOf(await Emu.decodeLink(await Emu.encodeLink(s0.programLinkOf({ machine: 'dragon64', config: {}, text: TEXT, source: edge, typeIn: false }))));
    check('80 characters of $20-$7E round-trip as they are', e80.source === edge);
    const tooLong = await rejects(Emu.encodeLink(s0.programLinkOf({ machine: 'dragon64', config: {}, text: TEXT, source: 'x'.repeat(81), typeIn: false })));
    check('the encoder refuses a credit of 81 characters', tooLong instanceof Emu.LinkError && /credit is 1 to 80/.test(tooLong.detail), tooLong && tooLong.detail);
    const s = new Emu.Session({ store: Emu.memoryStore() });
    const read = (bytes) => rejects(s.readLink(`#z=${Buffer.from(bytes).toString('base64url')}`));
    const damaged = (e) => e instanceof Emu.SessionError && e.message === Emu.LINK_DAMAGED_TEXT;
    const v = (about, lines = LINES) => pack(Object.assign({ v: 1, machine: 'dragon64', config: {}, firmware: 'roms', open: Emu.startOpening({ type: { lines, into: 'basic' } }) }, about === undefined ? {} : { about }));
    check('(the hand-built type-in opens)', (await s.readLink(`#z=${Buffer.from(v({ credit: SOURCE })).toString('base64url')}`)).value.source === SOURCE);
    check('a credit of 81 characters: damaged', damaged(await read(v({ credit: 'x'.repeat(81) }))));
    check('a credit with a control character (a tab): damaged', damaged(await read(v({ credit: 'a\tb' }))));
    check('a credit with a newline: damaged', damaged(await read(v({ credit: 'a\nb' }))));
    check('a credit with $7F: damaged', damaged(await read(v({ credit: 'a\x7Fb' }))));
    check('a credit past $7E (é): damaged', damaged(await read(v({ credit: 'café' }))));
    check('an empty credit: damaged', damaged(await read(v({ credit: '' }))));
    check('a credit that is not a string: damaged', damaged(await read(v({ credit: 42 }))));
    check('a line that is not a numbered program line (a command): damaged', damaged(await read(v(undefined, ['10 PRINT', 'RUN']))));
    const newer = await read(pack({ v: 2, machine: 'dragon64' }));
    check('a header version 2 is a newer CLOADM\'s', newer instanceof Emu.SessionError && /newer CLOADM \(header version 2; this version reads 1\)/.test(newer.message), newer && newer.message);
    const html = '<script>alert(1)</script>';
    const h = s0.programOf(await Emu.decodeLink(await Emu.encodeLink(s0.programLinkOf({ machine: 'dragon64', config: {}, text: TEXT, source: html, typeIn: false }))));
    check('a credit that looks like markup is plain $20-$7E text: it round-trips as those characters', h.source === html);
  }

  // ---- 2. a page of 0.4.2 refuses this version's links as newer ----
  {
    // the released 0.4.2 page's js/media/snapshot.js and link-crypto.js, their imports pointed at this tree's modules
    const show = (f) => { try { return cp.execFileSync('git', ['show', `refs/tags/v0.4.2:${f}`], { cwd: path.join(__dirname, '..'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { return null; } };
    const old = show('js/media/snapshot.js'), oldCrypto = show('js/media/link-crypto.js');
    if (old === null || oldCrypto === null) console.log('SKIP the 0.4.2 decoders: tag v0.4.2 was not found here (git fetch --tags)');
    else {
      const js = (f) => pathToFileURL(path.join(__dirname, '../js', f)).href;
      const src = old.replace("from '../util.js'", `from '${js('util.js')}'`).replace("from '../machines/machine.js'", `from '${js('machines/machine.js')}'`).replace("from '../machines/profiles.js'", `from '${js('machines/profiles.js')}'`);
      const csrc = oldCrypto.replace("from '../util.js'", `from '${js('util.js')}'`);
      check('(the 0.4.2 decoders: long link byte 0 = 1-5, sealed version 1)', /export const LONG_LINK_VERSION = 1;/.test(src) && /export const SEALED_VERSION = 1;/.test(csrc) && !/from '\.\.?\//.test(src + csrc));
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-v042page-'));
      try {
        fs.writeFileSync(path.join(tmp, 'snapshot.mjs'), src);
        fs.writeFileSync(path.join(tmp, 'link-crypto.mjs'), csrc);
        const v042 = await import(pathToFileURL(path.join(tmp, 'snapshot.mjs')).href), c042 = await import(pathToFileURL(path.join(tmp, 'link-crypto.mjs')).href);
        const s0 = new Emu.Session({ store: Emu.memoryStore() });
        const bytes = await Emu.encodeLink(s0.programLinkOf({ machine: 'dragon64', config: {}, text: TEXT, source: SOURCE, typeIn: true }));
        // the 0.4.2 page tries its program reader (byte 0 = 2 only) and then its moment reader on a #z= link
        check('0.4.2\'s program reader does not take it (byte 0 is not 2)', !v042.isProgramLink(bytes));
        const e = await rejects(v042.decodeLongLink(bytes));
        check('0.4.2\'s moment reader refuses it as made by a newer CLOADM (link format 6)', e && /made by a newer CLOADM \(link format 6; this page reads 1\)/.test(e.message), e && e.message);
        const sealed = await Emu.sealLink(bytes, 2);
        const se = (() => { try { c042.sealedHead(sealed.sealed); return null; } catch (x) { return x; } })();
        check('0.4.2 refuses its short link as made by a newer CLOADM (sealed format 2)', se && /made by a newer CLOADM \(sealed format 2; this page reads 1\)/.test(se.message), se && se.message);
      } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    }
  }

  // ---- 3. the sender ----
  {
    check('the field\'s words, exactly', TI.TYPEIN_TEXT.field === 'Where it\'s from (optional)' && TI.TYPEIN_TEXT.placeholder === 'Dragon User, June 1983, p. 34'
      && TI.TYPEIN_TEXT.badSource === 'Use plain letters, digits and punctuation.' && TI.TYPEIN_TEXT.checkbox === 'Open it as a type-in (typed in line by line)');
    const field = (v) => { try { return TI.sourceFromField(v); } catch (e) { return e; } };
    check('an empty field, or only spaces: no source', field('') === null && field('   ') === null && field(undefined) === null);
    check('spaces at the ends are dropped', field('  ' + SOURCE + ' ') === SOURCE);
    for (const bad of ['café', 'a\tb', 'a’s', '\u{1F600}']) {
      const e = field(bad);
      check(`"${JSON.stringify(bad)}": "Use plain letters, digits and punctuation."`, e instanceof Emu.SessionError && e.message === 'Use plain letters, digits and punctuation.', e && e.message);
    }
    const long = field('y'.repeat(95));
    check('95 characters (an API caller; the field\'s maxlength is 80): "The source is too long: at most 80 characters (this one has 95)."', long instanceof Emu.SessionError && long.message === 'The source is too long: at most 80 characters (this one has 95).', long && long.message);
    // the sender's Session: a program in memory on the stand-in, shared with the field and the switch
    const s = standinSession(['dragon64'], { scan: false });
    s.switchMachine('dragon64', undefined, { menu: false });
    for (let i = 0; i < 10; i++) s.advance(1000 / s.shownMachine.fps + 0.01);
    s.loadBasic(TEXT);
    const prog = s.sharedProgram();
    check('(the sender has the 3-line program in memory)', prog && prog.lines === 3 && prog.text === TEXT, JSON.stringify(prog));
    const plainUrl = await s.programLink(BASE, prog);
    const plainJson = unpack(Buffer.from(plainUrl.split('#z=')[1], 'base64url'));
    check('no source and not a type-in: the long link is the listing, with no credit', !plainJson.about && plainJson.open.start.files.length === 1 && plainJson.open.start.type === null);
    check('an empty field and the switch off: the same', !unpack(Buffer.from((await s.programLink(BASE, prog, { source: '  ', typeIn: false })).split('#z=')[1], 'base64url')).about);
    const url = await s.programLink(BASE, prog, { source: ` ${SOURCE} `, typeIn: true });
    const opened = (await standinSession().readLink(url.slice(url.indexOf('#')))).value;
    check('the long link carries the source (trimmed) and the type-in', opened.source === SOURCE && opened.typeIn === true && opened.text === TEXT, JSON.stringify(opened));
    const bad = await rejects(s.programLink(BASE, prog, { source: 'café', typeIn: true }));
    check('a source with é: no link, the field\'s message', bad instanceof Emu.SessionError && bad.message === 'Use plain letters, digits and punctuation.', bad && bad.message);
    const store = new Emu.MemoryShortLinkStore();
    const short = await s.programShortLink(store, prog, { source: SOURCE, typeIn: true });
    const kept = store.links.get(short.id);
    check('the short link\'s sealed object: version 2, label 2 (a BASIC program), the source never in the clear', kept.sealed[0] === 2 && kept.sealed[1] === 2 && !Buffer.from(kept.sealed).toString('latin1').includes('Dragon User'));
    const got = await standinSession().readLink(`#l=${short.id}.${short.url.split('#')[1]}`, store);
    check('the short link opens with the source and the type-in', got.what === 'program' && got.value.source === SOURCE && got.value.typeIn === true && got.value.text === TEXT, JSON.stringify(got.value));
    check('a short link with a bad source: refused, nothing stored', (await rejects(s.programShortLink(store, prog, { source: 'a\tb' }))) instanceof Emu.SessionError && store.links.size === 1);
  }

  // ---- 4. the arrival ----
  {
    check('the card\'s words, exactly', TI.TYPEIN_TEXT.arrival(SOURCE, 3) === 'A type-in from Dragon User, June 1983, p. 34 · 3 lines' && TI.TYPEIN_TEXT.arrival(null, 3) === 'A type-in · 3 lines'
      && TI.TYPEIN_TEXT.typing(2, 3) === 'Typing line 2 of 3… A key on the machine types the rest at once.' && TI.TYPEIN_TEXT.done(3) === 'All 3 lines are in. Type RUN to start it.'
      && TI.TYPEIN_TEXT.arrival(SOURCE, 1) === 'A type-in from Dragon User, June 1983, p. 34 · 1 line', TI.TYPEIN_TEXT.arrival(SOURCE, 3));
    check('the one-line forms, exactly', TI.TYPEIN_TEXT.arrival(null, 1) === 'A type-in · 1 line' && TI.TYPEIN_TEXT.typing(1, 1) === 'Typing line 1 of 1… A key on the machine types the rest at once.'
      && TI.TYPEIN_TEXT.done(1) === 'The line is in. Type RUN to start it.', TI.TYPEIN_TEXT.done(1));
    check('a plain program\'s card with a source, exactly (and one line: "(1 line)"); without one, as before',
      TI.programArrivalText(3, true, SOURCE) === 'Someone sent you a BASIC program from Dragon User, June 1983, p. 34 (3 lines). It\'s listed below; type RUN to start it.'
      && TI.programArrivalText(1, true, SOURCE) === 'Someone sent you a BASIC program from Dragon User, June 1983, p. 34 (1 line). It\'s listed below; type RUN to start it.'
      && TI.programArrivalText(3, true) === 'Someone sent you a BASIC program (3 lines). It\'s listed below; type RUN to start it.'
      && TI.programArrivalText(1, true, null) === 'Someone sent you a BASIC program (1 line). It\'s listed below; type RUN to start it.'
      && TI.programArrivalText(3, false, SOURCE) === 'Someone sent you a BASIC program from Dragon User, June 1983, p. 34 (3 lines).', TI.programArrivalText(1, true, SOURCE));
    const s = standinSession();
    const states = [];
    s.on((ev) => { if (ev !== 'arrival') return; const a = s.arrivedFromLink; if (a && a.typeIn) states.push(`${a.typeIn.state}:${a.typeIn.line}`); });
    const r = s.openSharedProgram({ machine: 'dragon64', config: {}, text: TEXT, source: SOURCE, typeIn: true }, { kind: 'long' });
    const m = s.shownMachine, rd = (a) => s.readByte(a), w = (a) => (rd(a) << 8) | rd(a + 1);
    check('a type-in opens on a fresh Dragon 64 at BASIC\'s prompt, nothing loaded', r.state === 'type-in' && r.lines === 3 && m.id === 'dragon64' && w(w(0x19)) === 0 && s.screenText()[0].startsWith('OK'), JSON.stringify(r));
    check('its card: ready, 3 lines, the source', JSON.stringify(s.arrivedFromLink.typeIn) === JSON.stringify({ lines: 3, source: SOURCE, state: 'ready', line: 0 }) && !s.arrivedFromLink.basic);
    // what is typed, and when (frame), against the machine's keyboard reads: through the keyboard every key is a paced
    // key (Typist.typePaced), each one given only once the one before was read
    let f = 0;
    const typed = [];
    const tp = m.typist.typePaced.bind(m.typist);
    m.typist.typePaced = (t) => { const prev = typed.length ? typed[typed.length - 1].job : null; const job = tp(t); typed.push({ f, t: t.replace('\r', '\n'), scans: m.keyScans, idle: !m.typist.busy || m.typist.queue.length === 1, prevDone: !prev || prev.status === 'done', job }); return job; };
    const qt = s.queueText.bind(s);
    let unpaced = 0;
    s.queueText = (t, mm) => { unpaced++; return qt(t, mm); };
    s.runFrames(20);
    check('nothing is typed until Type it in', typed.length === 0 && s.typeIns.pending);
    s.typeIns.play();
    check('Type it in: "Typing line 1 of 3"', s.arrivedFromLink.typeIn.state === 'typing' && s.arrivedFromLink.typeIn.line === 1);
    // (after each frame: the keys whose paced job has just ended, with the frame and the keyboard reads by then. The
    // type-in looks at its keys after the frame too, so a line started without waiting for BASIC's next reads would
    // start in the very frame its Enter was seen read)
    for (; f < 3000 && s.arrivedFromLink && s.arrivedFromLink.typeIn.state !== 'done'; f++) {
      s.runFrames(1);
      for (const x of typed) if (x.doneF === undefined && x.job.status !== 'typing') { x.doneF = f; x.doneScans = m.keyScans; }
    }
    check('every line typed, each with its Enter, in order, each key a paced key (none unpaced)', typed.map((x) => x.t).join('') === `${TEXT}\n` && unpaced === 0, JSON.stringify(typed.map((x) => x.t).join('')));
    check('each key given only once the one before was read (its paced job done), and each was read', typed.every((x) => x.prevDone) && typed.every((x) => x.job.status === 'done' && x.job.consumed === 1));
    // a line's first key comes only once the Enter before it was taken (the typist idle) and the keyboard read again
    const firsts = typed.filter((x, i) => i > 0 && typed[i - 1].t === '\n');
    const enters = typed.filter((x) => x.t === '\n');
    check('each line after the first starts only once its Enter was read, and in a later frame, after PACE.resumeScans more reads of the keyboard', firsts.length === 2
      && firsts.every((x, i) => x.prevDone && enters[i].doneF !== undefined && x.f > enters[i].doneF && x.scans - enters[i].doneScans >= PACE.resumeScans),
      JSON.stringify(firsts.map((x, i) => [x.f, enters[i].doneF, x.scans - enters[i].doneScans])));
    check('the card said each line, then all are in', states.join(' ') === 'ready:0 typing:1 typing:2 typing:3 done:3', states.join(' '));
    check('the card is pending no more: a key now goes to BASIC (RUN), and ends the card', !s.typeIns.pending && s.arrivedFromLink.typeIn.state === 'done');
    s.typeText('RUN\n');
    check('... typing RUN ends the arrival', s.arrivedFromLink === null);

    // a BASIC that never reads the keyboard (the stand-in without its scan): the first key is held, never read, and
    // given again; nothing after it is ever given, however long it waits (no timing assumption)
    const deaf = standinSession(['dragon64'], { scan: false });
    deaf.openSharedProgram({ machine: 'dragon64', config: {}, text: TEXT, typeIn: true }, { kind: 'long' });
    const dm = deaf.shownMachine, given = [];
    const dtp = dm.typist.typePaced.bind(dm.typist);
    dm.typist.typePaced = (t) => { given.push(t); return dtp(t); };
    deaf.typeIns.play();
    deaf.runFrames(1000);
    check('a machine that reads no key: only the first key is ever given (again when not read), the card still on line 1',
      given.length >= 2 && given.every((t) => t === '1') && deaf.arrivedFromLink.typeIn.state === 'typing' && deaf.arrivedFromLink.typeIn.line === 1, JSON.stringify(given));
    // ... and Skip always ends it: the key not read once more, the type-in ends and its card goes
    deaf.typeIns.skip();
    deaf.runFrames(PACE.timeoutFrames + 20);
    const after = given.length;
    deaf.runFrames(200);
    check('... Skip ends it there: the card goes, the type-in stops, nothing more is given', deaf.arrivedFromLink === null && deaf.typeIns.run === null && given.length === after
      && !dm.typist.busy, JSON.stringify(given));

    // the person's own input during the type-in (an on-screen key, a gamepad, the embed API, a pasted line): Skip to
    // the end, not the end of the arrival; the key itself is not typed
    const pi = standinSession();
    pi.openSharedProgram({ machine: 'dragon64', config: {}, text: TEXT, typeIn: true }, { kind: 'long' });
    const pm = pi.shownMachine, pgiven = [];
    const ptp = pm.typist.typePaced.bind(pm.typist);
    pm.typist.typePaced = (t) => { pgiven.push(t); return ptp(t); };
    pi.typeIns.play();
    pi.runFrames(30);
    pi.personInput(pm);
    check('personInput while typing (a gamepad, an on-screen key): the type-in skips to the end, its card stays',
      !!pi.arrivedFromLink && pi.arrivedFromLink.typeIn.state === 'typing' && pi.typeIns.run && pi.typeIns.run.fast === true && pi.typeIns.pending);
    check('... and a key the person types meanwhile is taken as the skip, not typed', pi.typeText('X') === 0 && pi.typeInTakesKey(pm) === true);
    for (let i = 0; i < 3000 && pi.arrivedFromLink && pi.arrivedFromLink.typeIn.state !== 'done'; i++) pi.runFrames(1);
    check('... every line still goes in, and nothing else', pi.arrivedFromLink && pi.arrivedFromLink.typeIn.state === 'done' && pgiven.join('').replace(/\r/g, '\n') === `${TEXT}\n`, JSON.stringify(pgiven.join('')));
    check('... and once done, the person\'s key is theirs again (it ends the card)', pi.typeInTakesKey(pm) === false && (pi.personInput(pm), pi.arrivedFromLink === null));
    const ready = standinSession();
    ready.openSharedProgram({ machine: 'dragon64', config: {}, text: TEXT, typeIn: true }, { kind: 'long' });
    ready.personInput(ready.shownMachine);
    check('personInput while the card still waits (ready): it starts the skip, the card stays', !!ready.arrivedFromLink && ready.arrivedFromLink.typeIn.state === 'typing' && ready.typeIns.run.fast);

    // a tape or a program loaded meanwhile ends it: nothing more typed, its card gone
    // a tape, a program, a disk or a BASIC program (load_basic) put in meanwhile ends it: nothing more typed, its card
    // gone. One that is refused ends nothing: the type-in goes on.
    const midway = ({ typing = true } = {}) => {
      const ld = standinSession();
      ld.openSharedProgram({ machine: 'dragon64', config: {}, text: TEXT, typeIn: true }, { kind: 'long' });
      const lm = ld.shownMachine, lgiven = [];
      const ltp = lm.typist.typePaced.bind(lm.typist);
      lm.typist.typePaced = (t) => { lgiven.push(t); return ltp(t); };
      if (typing) { ld.typeIns.play(); ld.runFrames(30); }
      return { ld, lgiven };
    };
    const disk = async (x) => { await x.media.write('disks/m.vdk', Emu.blankDisk('vdk', 40, 1)); return x.drives.mount(0, 'disks/m.vdk'); };
    for (const [what, act, opts] of [['a tape inserted', (x) => x.insertTape('T.CAS', Emu.buildCas([{ name: 'T', type: 'binary', load: 0x3000, exec: 0x3000, data: Uint8Array.of(0x39) }], { family: 'dragon' }))],
      ['a program loaded', (x) => x.load('P.BIN', Uint8Array.of(0, 0, 1, 0x30, 0, 0x39, 0xFF, 0, 0, 0x30, 0), { run: false })],
      ['a disk mounted', disk],
      // (load_basic needs BASIC at its prompt with nothing going in: the card still waiting)
      ['a BASIC program loaded (load_basic) while the card waits', (x) => x.loadBasic('10 PRINT "LOADED"'), { typing: false }]]) {
      const { ld, lgiven } = midway(opts);
      let err = null;
      try { await act(ld); } catch (e) { err = e.message; }
      const n = lgiven.length;
      ld.runFrames(300);
      check(`${what} mid-type-in ends it: its card goes, nothing more is typed`, !err && ld.arrivedFromLink === null && ld.typeIns.run === null && lgiven.length === n, `${err || ''} ${n} -> ${lgiven.length}`);
    }
    for (const [what, act] of [['a recording with no tape blocks', (x) => x.insertTape('N.WAV', new Uint8Array(64))],
      ['a disk that is not in the Library', (x) => x.drives.mount(0, 'disks/none.vdk')],
      ['a file of an unknown format loaded', (x) => x.load('E.BIN', new Uint8Array(0), { run: false })],
      // (load_basic refuses while keys are going in: the person's request is the type-in's skip, as any input is)
      ['load_basic while it types', (x) => x.loadBasic('10 PRINT "LOADED"')]]) {
      const { ld } = midway();
      let err = null;
      try { await act(ld); } catch (e) { err = e.message; }
      for (let i = 0; i < 3000 && ld.arrivedFromLink && ld.arrivedFromLink.typeIn.state !== 'done'; i++) ld.runFrames(1);
      check(`${what}, refused: the type-in goes on to the end`, !!err && !!ld.arrivedFromLink && ld.arrivedFromLink.typeIn.state === 'done', err);
    }

    // the bound is per Enter: BASIC slow after every Enter (its keyboard reads held for 200 frames each time, under
    // PACE.timeoutFrames) adds up to well over it across the lines, and the type-in still finishes
    {
      const { ld, lgiven } = midway();
      const lm = ld.shownMachine;
      let real = lm.keyScans, hold = 0;
      Object.defineProperty(lm, 'keyScans', { configurable: true, get: () => (hold > 0 ? hold : real), set: (v) => { real = v; } });
      const HOLD = 200, enters = [];
      let last = null, total = 0;
      for (let i = 0; i < 20000 && ld.arrivedFromLink && ld.arrivedFromLink.typeIn.state !== 'done'; i++) {
        const r = ld.typeIns.run, inResume = !!r && r.phase === 'resume';
        if (inResume && last !== r.line) { last = r.line; enters.push(i); hold = real; for (let k = 0; k < HOLD; k++) { ld.runFrames(1); total++; } hold = 0; }
        ld.runFrames(1);
      }
      check(`BASIC slow after every Enter (${HOLD} frames each, ${enters.length} Enters, ${total} frames in all, over PACE.timeoutFrames): the type-in still finishes, every key in`,
        HOLD < PACE.timeoutFrames && total > PACE.timeoutFrames && enters.length === 3 && !!ld.arrivedFromLink && ld.arrivedFromLink.typeIn.state === 'done'
        && lgiven.join('').replace(/\r/g, '\n') === `${TEXT}\n`, JSON.stringify([enters, ld.arrivedFromLink && ld.arrivedFromLink.typeIn]));
    }

    // after an Enter, a machine that never reads the keyboard again: the type-in ends after PACE.timeoutFrames frames,
    // typing or skipping (with a key on the machine), and gives no more keys
    for (const how of ['typing', 'skipped', 'a key on the machine']) {
      const { ld, lgiven } = midway();
      const lm = ld.shownMachine;
      let f = 0;
      for (; f < 2000 && !(ld.typeIns.run && ld.typeIns.run.phase === 'resume'); f++) ld.runFrames(1);
      const frozen = lm.keyScans;
      Object.defineProperty(lm, 'keyScans', { configurable: true, get: () => frozen, set: () => {} });
      if (how === 'skipped') ld.typeIns.skip();
      if (how === 'a key on the machine') ld.personInput(lm);
      const n = lgiven.length;
      ld.runFrames(PACE.timeoutFrames - 10);
      const still = !!ld.arrivedFromLink && ld.typeIns.run && ld.typeIns.run.phase === 'resume';
      ld.runFrames(20);
      check(`after an Enter, the keyboard never read again (${how}): it waits, then ends after PACE.timeoutFrames frames, giving no more keys`,
        f < 2000 && still && ld.arrivedFromLink === null && ld.typeIns.run === null && lgiven.length === n && !ld.typeInTakesKey(lm), `${f} ${still} ${n} -> ${lgiven.length}`);
    }

    // Skip to the end from the start, and a key while typing
    const k = standinSession();
    k.openSharedProgram({ machine: 'dragon64', config: {}, text: TEXT, typeIn: true }, { kind: 'short', id: 'abc' });
    check('no source: the card has none', k.arrivedFromLink.typeIn.source === null && k.arrivedFromLink.kind === 'short' && k.arrivedFromLink.id === 'abc');
    k.typeIns.skip();
    check('Skip to the end from the card: typing, line 1', k.arrivedFromLink.typeIn.state === 'typing' && k.arrivedFromLink.typeIn.line === 1);
    let n = 0;
    for (; n < 3000 && k.arrivedFromLink.typeIn.state !== 'done'; n++) k.runFrames(1);
    check('... and every line goes in', k.arrivedFromLink.typeIn.state === 'done' && k.arrivedFromLink.typeIn.line === 3, n);

    // one line: its card counts one line, and ends "The line is in."
    const one = standinSession();
    one.openSharedProgram({ machine: 'dragon64', config: {}, text: '10 END', typeIn: true }, { kind: 'long' });
    const oneCard = () => { const t = one.arrivedFromLink.typeIn; return t.state === 'done' ? TI.TYPEIN_TEXT.done(t.lines) : t.state === 'typing' ? TI.TYPEIN_TEXT.typing(t.line, t.lines) : TI.TYPEIN_TEXT.arrival(t.source, t.lines); };
    const seen = [oneCard()];
    one.typeIns.play();
    seen.push(oneCard());
    for (let i = 0; i < 2000 && one.arrivedFromLink.typeIn.state !== 'done'; i++) one.runFrames(1);
    seen.push(oneCard());
    check('a one-line type-in: "A type-in · 1 line", "Typing line 1 of 1…", "The line is in. Type RUN to start it."',
      JSON.stringify(seen) === JSON.stringify(['A type-in · 1 line', 'Typing line 1 of 1… A key on the machine types the rest at once.', 'The line is in. Type RUN to start it.']), JSON.stringify(seen));

    // without the BASIC ROM: it waits as any program does, then is a type-in once the ROMs are there
    const nr = new Emu.Session({ store: Emu.memoryStore() });
    const w8 = nr.openSharedProgram({ machine: 'dragon64', config: {}, text: TEXT, source: SOURCE, typeIn: true }, { kind: 'long' });
    check('no BASIC ROM: it waits for the ROMs, the listing shown, the source with it', w8.state === 'needs-roms' && nr.arrivedFromLink.basic && !nr.arrivedFromLink.basic.listed && nr.arrivedFromLink.basic.source === SOURCE && !nr.typeIns.pending);
    for (const [kk, v] of Object.entries(build(Emu, 'dragon64', { scan: true }))) nr.roms.put('dragon64', kk, v, `${kk}.rom`);
    nr.switchMachine('dragon64', undefined, { menu: false });
    const again = nr.openSharedProgram({ machine: 'dragon64', config: {}, text: TEXT, source: SOURCE, typeIn: true }, { kind: 'long' });
    check('... with the ROMs added, it opens as the type-in', again.state === 'type-in' && nr.typeIns.pending && nr.arrivedFromLink.typeIn.state === 'ready');

    // a plain link with a source: loaded and listed as always, the source on its card
    const pl = standinSession();
    const lr = pl.openSharedProgram({ machine: 'dragon64', config: {}, text: TEXT, source: SOURCE, typeIn: false }, { kind: 'long' });
    check('a plain link with a source: loaded and listed, its card holding the source', lr.state === 'listed' && pl.arrivedFromLink.basic.listed && pl.arrivedFromLink.basic.source === SOURCE && !pl.arrivedFromLink.typeIn && !pl.typeIns.pending);
    const pl0 = standinSession();
    pl0.openSharedProgram({ machine: 'dragon64', config: {}, text: TEXT }, { kind: 'long' });
    check('a version 1 link: no source on its card', pl0.arrivedFromLink.basic.source === null);

    // the arrival leaves (a switch): the type-in goes with it, typing nothing more
    const lv = standinSession(['dragon64', 'coco']);
    lv.openSharedProgram({ machine: 'dragon64', config: {}, text: TEXT, typeIn: true }, { kind: 'long' });
    lv.typeIns.play();
    lv.runFrames(10);
    lv.switchMachine('coco', undefined, { menu: false });
    lv.runFrames(2);
    check('a switch away ends the type-in', !lv.typeIns.pending && lv.typeIns.run === null);
  }

  // ---- 5. the pace, on the built-in firmware (its line editor echoes each key code as it takes it) ----
  {
    const s = new Emu.Session({ store: Emu.memoryStore(), welcomeMenu: false });
    s.switchMachine('dragon64', undefined, { menu: false });
    s.runFrames(20);
    const m = s.shownMachine;
    const LINES = ['10 PRINT "THE QUICK BROWN FOX"', '20 GOTO 10'];
    // an arrival record as openSharedProgram makes one (the stub has no BASIC, so the card is set up here)
    s.arrivedFromLink = { kind: 'long', id: null, machine: m.profile.name, program: null, basic: null, typeIn: { lines: 2, source: null, state: 'ready', line: 0 } };
    s.typeIns.begin(m, LINES);
    s.typeIns.play();
    const taken = [];
    let base = m.stubKeysTaken, f = 0;
    for (; f < 1000 && s.arrivedFromLink.typeIn.state !== 'done'; f++) { s.runFrames(1); for (; base < m.stubKeysTaken; base++) taken.push(f); }
    const first = LINES[0].length;   // the first line's characters, before its Enter
    const cps = (first - 1) / ((taken[first - 1] - taken[0]) / m.fps);
    check(`Type it in: the first line's ${first} characters at POSTCARD_CPS (${POSTCARD_CPS}) a second, within 10%`, POSTCARD_CPS === 25 && Math.abs(cps - 25) <= 2.5, cps.toFixed(2));
    const rows = s.screenText().join('\n');
    check('both lines went in, as typed', LINES.every((l) => rows.includes(l)) && s.arrivedFromLink.typeIn.state === 'done', JSON.stringify(rows.slice(-120)));

    // a key part way through: the rest at once, faster than the pace
    const k = new Emu.Session({ store: Emu.memoryStore(), welcomeMenu: false });
    k.switchMachine('dragon64', undefined, { menu: false });
    k.runFrames(20);
    const km = k.shownMachine;
    k.arrivedFromLink = { kind: 'long', id: null, machine: km.profile.name, program: null, basic: null, typeIn: { lines: 2, source: null, state: 'ready', line: 0 } };
    k.typeIns.begin(km, LINES);
    k.typeIns.play();
    k.runFrames(20);
    const at = km.stubKeysTaken;
    k.typeIns.skip();
    let g = 0;
    for (; g < 1000 && k.arrivedFromLink.typeIn.state !== 'done'; g++) k.runFrames(1);
    const rest = LINES.join('\r').length + 1 - at;
    check('a key part way: the rest goes in, faster than the pace would', k.arrivedFromLink.typeIn.state === 'done' && g < rest / POSTCARD_CPS * km.fps / 1.5, `${rest} keys in ${g} frames`);
    check('... and the screen has both lines', LINES.every((l) => k.screenText().join('\n').includes(l)));
  }

  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
