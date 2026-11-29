// Run: node tests/typein-share.test.js
//
// Type-ins (0.4.3; js/typein-share.js, js/media/snapshot.js program link format version 2, js/ui/arrival.js):
//  1. the format: version 2 adds `source` (1-80 characters, $20-$7E) and `typeIn` (a boolean); a plain program is
//     still written as version 1; version 2 round-trips through the long link and the short link (whose sealed format
//     is unchanged: version 1, kind 2); a source over 80 characters or with a character outside $20-$7E, a version 1
//     with either key, a version 2 with neither, a typeIn that is not a boolean: damaged;
//  2. a page that reads only version 1 (the released 0.4.2's decoder, taken from its git tag) refuses a version 2 as
//     "made by a newer CLOADM";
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
// the payload's JSON, unpacked by hand (deflate-raw after byte 0)
const unpack = async (bytes) => JSON.parse(new TextDecoder().decode(new Uint8Array(await new Response(new Blob([bytes.subarray(1)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())));
const pack = async (v) => { const p = new Uint8Array(await new Response(new Blob([new TextEncoder().encode(JSON.stringify(v))]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); const o = new Uint8Array(p.length + 1); o[0] = 2; o.set(p, 1); return o; };
// a Session on the stand-in BASIC (for the machines given), the machine on screen another one
function standinSession(ids = ['dragon64'], { scan = true } = {}) {
  const s = new Emu.Session({ store: Emu.memoryStore() });
  for (const id of ids) for (const [k, v] of Object.entries(build(Emu, id, { scan }))) s.roms.put(id, k, v, `${k}.rom`);
  s.switchMachine('mc10', undefined, { menu: false });
  return s;
}

(async () => {
  // ---- 1. the format ----
  {
    const plain = await Emu.encodeProgramLink({ machine: 'dragon64', config: {}, text: TEXT });
    check('a plain program (no source, not a type-in) is written as version 1, with neither key',
      JSON.stringify(await unpack(plain)) === JSON.stringify({ format: 'cloadm-basic', version: 1, machine: 'dragon64', config: {}, text: TEXT }));
    const v2 = await Emu.encodeProgramLink({ machine: 'dragon64', config: {}, text: TEXT, source: SOURCE, typeIn: true });
    check('with a source and as a type-in: version 2, byte 0 still 2', v2[0] === 2 && JSON.stringify(await unpack(v2)) === JSON.stringify({ format: 'cloadm-basic', version: 2, machine: 'dragon64', config: {}, text: TEXT, source: SOURCE, typeIn: true }));
    const onlySource = await unpack(await Emu.encodeProgramLink({ machine: 'dragon64', config: {}, text: TEXT, source: SOURCE }));
    check('a source alone: version 2 with the source and no typeIn key', onlySource.version === 2 && onlySource.source === SOURCE && !('typeIn' in onlySource), JSON.stringify(onlySource));
    const onlyTypeIn = await unpack(await Emu.encodeProgramLink({ machine: 'dragon64', config: {}, text: TEXT, typeIn: true }));
    check('a type-in alone: version 2 with typeIn and no source key', onlyTypeIn.version === 2 && onlyTypeIn.typeIn === true && !('source' in onlyTypeIn), JSON.stringify(onlyTypeIn));
    const back = await Emu.decodeProgramLink(v2);
    check('version 2 round-trips', back.machine === 'dragon64' && back.text === TEXT && back.source === SOURCE && back.typeIn === true, JSON.stringify(back));
    const back1 = await Emu.decodeProgramLink(plain);
    check('version 1 reads with no source and not a type-in', back1.source === null && back1.typeIn === false && back1.text === TEXT, JSON.stringify(back1));
    const edge = '~ !"#$%&\'()*+,-./0123456789:;<=>?@AZ[\\]^_`az{|}'.padEnd(80, 'x');
    check('(the edge source is 80 characters, $20 to $7E)', edge.length === 80);
    const e80 = await Emu.decodeProgramLink(await Emu.encodeProgramLink({ machine: 'dragon64', config: {}, text: TEXT, source: edge }));
    check('80 characters of $20-$7E round-trip as they are', e80.source === edge);
    const tooLong = await rejects(Emu.encodeProgramLink({ machine: 'dragon64', config: {}, text: TEXT, source: 'x'.repeat(81) }));
    check('the encoder refuses a source of 81 characters: "The source is too long: at most 80 characters (this one has 81)."', tooLong instanceof Emu.SnapshotError && tooLong.message === 'The source is too long: at most 80 characters (this one has 81).', tooLong && tooLong.message);
    const ctl = await rejects(Emu.encodeProgramLink({ machine: 'dragon64', config: {}, text: TEXT, source: 'a\tb' }));
    check('... and one with a control character: "The source can only use plain letters, digits and punctuation."', ctl instanceof Emu.SnapshotError && ctl.message === 'The source can only use plain letters, digits and punctuation.', ctl && ctl.message);
    const s = new Emu.Session({ store: Emu.memoryStore() });
    const read = (bytes) => rejects(s.readProgramLink(`#z=${Buffer.from(bytes).toString('base64url')}`));
    const damaged = (e) => e instanceof Emu.SessionError && /program is damaged/.test(e.message);
    const v = (extra, version = 2) => pack(Object.assign({ format: 'cloadm-basic', version, machine: 'dragon64', config: {}, text: TEXT }, extra));
    check('a source of 81 characters: damaged', damaged(await read(await v({ source: 'x'.repeat(81) }))));
    check('a source with a control character (a tab): damaged', damaged(await read(await v({ source: 'a\tb' }))));
    check('a source with a newline: damaged', damaged(await read(await v({ source: 'a\nb' }))));
    check('a source with $7F: damaged', damaged(await read(await v({ source: 'a\x7Fb' }))));
    check('a source past $7E (é): damaged', damaged(await read(await v({ source: 'café' }))));
    check('an empty source: damaged', damaged(await read(await v({ source: '' }))));
    check('a source that is not a string: damaged', damaged(await read(await v({ source: 42 }))));
    check('a typeIn that is not a boolean: damaged', damaged(await read(await v({ typeIn: 'yes' }))));
    check('a version 2 with neither key: damaged (a plain one is written as version 1)', damaged(await read(await v({}))));
    check('a version 1 with a source: damaged', damaged(await read(await v({ source: SOURCE }, 1))));
    check('a version 1 with typeIn: damaged', damaged(await read(await v({ typeIn: true }, 1))));
    const newer = await read(await v({}, 3));
    check('a version 3 is a newer CLOADM\'s', newer instanceof Emu.SessionError && /newer CLOADM \(program format 3; this page reads 2\)/.test(newer.message), newer && newer.message);
    const html = '<script>alert(1)</script>';
    const h = await Emu.decodeProgramLink(await Emu.encodeProgramLink({ machine: 'dragon64', config: {}, text: TEXT, source: html }));
    check('a source that looks like markup is plain $20-$7E text: it round-trips as those characters', h.source === html);
  }

  // ---- 2. a page that reads only version 1 refuses version 2 as newer ----
  {
    // the released 0.4.2 page's js/media/snapshot.js, its imports pointed at this tree's modules (which it shares)
    let old = null;
    try { old = cp.execFileSync('git', ['show', 'refs/tags/v0.4.2:js/media/snapshot.js'], { cwd: path.join(__dirname, '..'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { old = null; }
    if (old === null) console.log('SKIP the 0.4.2 decoder: tag v0.4.2 was not found here (git fetch --tags)');
    else {
      const js = (f) => pathToFileURL(path.join(__dirname, '../js', f)).href;
      const src = old.replace("from '../util.js'", `from '${js('util.js')}'`).replace("from '../machines/machine.js'", `from '${js('machines/machine.js')}'`).replace("from '../machines/profiles.js'", `from '${js('machines/profiles.js')}'`);
      check('(the 0.4.2 decoder reads program format 1 only)', /export const PROGRAM_FORMAT_VERSION = 1;/.test(src) && !/from '\.\.?\//.test(src));
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-v1page-'));
      try {
        fs.writeFileSync(path.join(tmp, 'snapshot.mjs'), src);
        const v1page = await import(pathToFileURL(path.join(tmp, 'snapshot.mjs')).href);
        const plain = await v1page.decodeProgramLink(await Emu.encodeProgramLink({ machine: 'dragon64', config: {}, text: TEXT }));
        check('0.4.2 still opens what this page writes for a plain program (version 1)', plain.text === TEXT);
        for (const [what, extra] of [['a source', { source: SOURCE }], ['a type-in', { typeIn: true }], ['both', { source: SOURCE, typeIn: true }]]) {
          const e = await rejects(v1page.decodeProgramLink(await Emu.encodeProgramLink(Object.assign({ machine: 'dragon64', config: {}, text: TEXT }, extra))));
          check(`0.4.2 refuses ${what} (version 2) as made by a newer CLOADM`, e && /made by a newer CLOADM \(program format 2; this page reads 1\)/.test(e.message), e && e.message);
        }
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
    const plainJson = await unpack(Buffer.from(plainUrl.split('#z=')[1], 'base64url'));
    check('no source and not a type-in: the long link is version 1, as before', plainJson.version === 1 && !('source' in plainJson) && !('typeIn' in plainJson));
    check('an empty field and the switch off: still version 1', (await unpack(Buffer.from((await s.programLink(BASE, prog, { source: '  ', typeIn: false })).split('#z=')[1], 'base64url'))).version === 1);
    const url = await s.programLink(BASE, prog, { source: ` ${SOURCE} `, typeIn: true });
    const opened = await standinSession().readProgramLink(url.slice(url.indexOf('#')));
    check('the long link carries the source (trimmed) and the type-in', opened.source === SOURCE && opened.typeIn === true && opened.text === TEXT, JSON.stringify(opened));
    const bad = await rejects(s.programLink(BASE, prog, { source: 'café', typeIn: true }));
    check('a source with é: no link, the field\'s message', bad instanceof Emu.SessionError && bad.message === 'Use plain letters, digits and punctuation.', bad && bad.message);
    const store = new Emu.MemoryShortLinkStore();
    const short = await s.programShortLink(store, prog, { source: SOURCE, typeIn: true });
    const kept = store.links.get(short.id);
    check('the short link\'s sealed object: version 1, kind 2 (unchanged), the source never in the clear', kept.sealed[0] === 1 && kept.sealed[1] === 2 && !Buffer.from(kept.sealed).toString('latin1').includes('Dragon User'));
    const got = await standinSession().readShortLink(`#l=${short.id}.${short.url.split('#')[1]}`, store);
    check('the short link opens with the source and the type-in', got.program && got.program.source === SOURCE && got.program.typeIn === true && got.program.text === TEXT, JSON.stringify(got.program));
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
