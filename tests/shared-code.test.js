// Code that existed in more than one place, now in one: each shared piece is tested here on values derived by hand,
// and each former copy is shown to use it (so no copy can drift back in).
// Run: node tests/shared-code.test.js
const fs = require('fs'), path = require('path');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const J = JSON.stringify;
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

(async () => {
  // ---------------- PNG rows: js/media/png.js pngRows ----------------
  {
    const { pngRows, PngError } = await import('../js/media/png.js');
    const rowsOf = (raw, w, h, bpp) => { const out = []; for (const [y, r] of pngRows(Uint8Array.from(raw), w, h, bpp)) out.push([y, [...r]]); return out; };
    // 3 pixels of 8 bits, one row per filter: Sub [10,5,5] -> 10,15,20; Up [1,1,1] -> 11,16,21; Average [0,0,0] ->
    // (0+11)>>1=5, (5+16)>>1=10, (10+21)>>1=15; Paeth [0,0,0] over 5,10,15 -> each pixel's p = a+b-c is nearest b
    const raw = [1, 10, 5, 5, 2, 1, 1, 1, 3, 0, 0, 0, 4, 0, 0, 0, 0, 7, 7, 7];
    check('pngRows: Sub, Up, Average, Paeth and None undone (values worked by hand)',
      J(rowsOf(raw, 3, 5, 8)) === J([[0, [10, 15, 20]], [1, [11, 16, 21]], [2, [5, 10, 15]], [3, [5, 10, 15]], [4, [7, 7, 7]]]), J(rowsOf(raw, 3, 5, 8)));
    // RGB: Sub takes the byte one pixel (3 bytes) back: 1,2,3 then 4+1, 5+2, 6+3
    check('pngRows: a filter works a pixel\'s bytes apart (RGB, 24 bits)', J(rowsOf([1, 1, 2, 3, 4, 5, 6], 2, 1, 24)) === J([[0, [1, 2, 3, 5, 7, 9]]]));
    // 2-bit samples: 5 pixels pack into 2 bytes, and Sub works on whole bytes (unit 1)
    check('pngRows: packed samples under 8 bits: the stride is rounded up, the filters work byte by byte', J(rowsOf([1, 0x1B, 0x01], 5, 1, 2)) === J([[0, [0x1B, 0x1C]]]));
    // Paeth's tie order (PNG spec 9.4: a, then b, then c, each on <=): row 1's second pixel has a = 0, b = 3, c = 1, so
    // pa = |b - c| = 2, pb = |a - c| = 1, pc = |a + b - 2c| = 1: pb ties pc and b (3) wins, not c (1). Its first pixel:
    // a = 0, b = 1, c = 0, so pb = 0 and b (1) is taken: 255 + 1 = 0.
    check('pngRows: Paeth ties go to b before c (a, b, c = 0, 3, 1 predicts 3), as the PNG spec orders them',
      J(rowsOf([0, 1, 3, 4, 255, 0], 2, 2, 8)) === J([[0, [1, 3]], [1, [0, 3]]]), J(rowsOf([0, 1, 3, 4, 255, 0], 2, 2, 8)));
    // a filter of 5 in row 1: row 0 is given first, then the error, with its row and filter
    const seen = [];
    let err = null;
    try { for (const [y] of pngRows(Uint8Array.from([0, 9, 5, 9]), 1, 2, 8)) seen.push(y); } catch (e) { err = e; }
    check('pngRows: a filter above 4 is a PngError naming its row and filter, thrown when that row is reached',
      J(seen) === J([0]) && err instanceof PngError && err.row === 1 && err.filter === 5, J({ seen, err: err && err.message }));
  }

  // ---------------- the GIME's geometry: js/chips/gime.js ----------------
  {
    const gime = await import('../js/chips/gime.js');
    // the CoCo 3 Service Manual's $FF98 LPR (1, 1, 2, 8, 9, 10, 11, endless) and $FF99 HRES bytes a row
    check('gime.js exports the GIME\'s lines a row and bytes a row, frozen', J(gime.GIME_LPR) === J([1, 1, 2, 8, 9, 10, 11, 0x10000])
      && J(gime.HRES_BYTES) === J([16, 20, 32, 40, 64, 80, 128, 160]) && Object.isFrozen(gime.GIME_LPR) && Object.isFrozen(gime.HRES_BYTES));
    const sp = read('js/screen-pixels.js');
    check('js/screen-pixels.js imports them and keeps no copy', /import \{ GIME, GIME_LPR, HRES_BYTES \} from '\.\/chips\/gime\.js'/.test(sp) && !/const (GIME_LPR|HRES_BYTES) =/.test(sp));
  }

  // ---------------- the directory media stores: js/host/media-store-directory.js ----------------
  {
    const { DirectoryMediaStore } = await import('../js/host/media-store-directory.js');
    const { FsaMediaStore } = await import('../js/host/media-store-fsa.js');
    const { OpfsMediaStore } = await import('../js/host/media-store-opfs.js');
    const err = (name) => Object.assign(new Error(name), { name });
    // a directory of two files, one of which is gone by the time it is read; and a directory that refuses permission
    const file = (bytes, gone = false) => ({ kind: 'file', getFile: async () => { if (gone) throw err('NotFoundError'); return { size: bytes, lastModified: 1 }; } });
    const dir = (entries) => ({ kind: 'directory', async* entries() { yield* Object.entries(entries); },
      getDirectoryHandle: async (n) => { if (entries[n] && entries[n].kind === 'directory') return entries[n]; throw err('NotFoundError'); },
      getFileHandle: async (n) => { if (entries[n]) return entries[n]; throw err('NotFoundError'); } });
    const flaky = () => dir({ 'STAYS.BIN': file(3), 'GONE.BIN': file(5, true) });
    const refusing = { kind: 'directory', getDirectoryHandle: async () => { throw err('NotAllowedError'); }, getFileHandle: async () => { throw err('NotAllowedError'); }, async* entries() { throw err('NotAllowedError'); } };
    const opfs = (root) => { const s = new OpfsMediaStore({ root }); s.caseInsensitive = false; s._case = async () => false; return s; };
    const fsa = (root) => { const s = new FsaMediaStore(root); s._case = async () => false; return s; };
    check('both directory stores are DirectoryMediaStores, and neither keeps its own listing, stat, read, rename or remove',
      new FsaMediaStore(flaky()) instanceof DirectoryMediaStore && opfs(flaky()) instanceof DirectoryMediaStore
      && ['_listing', 'stat', 'read', 'write', 'rename', 'remove', 'clear'].every((m) => !Object.hasOwn(FsaMediaStore.prototype, m) && !Object.hasOwn(OpfsMediaStore.prototype, m)));
    let listed;
    try { listed = (await opfs(flaky()).list('')).map((f) => f.name); } catch (e) { listed = [`threw ${e.code}: ${e.message}`]; }
    let fsaList = null;
    try { await fsa(flaky()).list(''); } catch (e) { fsaList = e; }
    check('OPFS leaves out a file that vanished during the listing; the folder store fails the listing (io), as each did before',
      J(listed) === J(['STAYS.BIN']) && fsaList && fsaList.code === 'io', J({ listed, fsa: fsaList && [fsaList.code, fsaList.message] }));
    const codes = [];
    for (const s of [fsa(refusing), opfs(refusing)]) { try { await s.read('a/B.BIN'); codes.push('read'); } catch (e) { codes.push(e.code); } }
    check('a refused permission is "unsupported" for the folder the user picked, "io" for the page\'s own storage', J(codes) === J(['unsupported', 'io']), J(codes));
  }

  // ---------------- small helpers: el (js/ui/page.js), schema and int (js/claude/readtools.js) ----------------
  {
    const uiFiles = fs.readdirSync(path.join(ROOT, 'js', 'ui')).filter((f) => f.endsWith('.js')).map((f) => `js/ui/${f}`);
    const elCopies = uiFiles.filter((f) => /const el = \(tag, text, cls\) =>/.test(read(f)));
    check('one el(tag, text, cls), in js/ui/page.js, and no copy in another js/ui module', J(elCopies) === J(['js/ui/page.js']) && /^export const el = /m.test(read('js/ui/page.js')), J(elCopies));
    const { schema, int } = await import('../js/claude/readtools.js');
    check('schema and int: an object schema of the properties, an integer from min to max', J(schema({ a: int('d', 1, 9) }, ['a'])) === J({ type: 'object', properties: { a: { type: 'integer', minimum: 1, maximum: 9, description: 'd' } }, required: ['a'] }));
    check('js/claude/chat.js takes schema and int from readtools.js, with no copy', /schema, int \} from '\.\/readtools\.js'/.test(read('js/claude/chat.js')) && !/const (schema|int) = /.test(read('js/claude/chat.js')));
  }

  // ---------------- an on-screen key's touch: js/ui/touch-layout.js armedKey ----------------
  {
    const both = ['js/ui/touch-keys.js', 'connector/view/touch.js'];
    const own = both.filter((f) => /Math\.hypot\(e\.clientX - armed\.x/.test(read(f)) || /let armed = null/.test(read(f)));
    check('the page\'s on-screen keys and the connector\'s view arm, commit and cancel a key through armedKey, with no copy of their own',
      own.length === 0 && both.every((f) => /armedKey\(b, \{/.test(read(f))) && /^export function armedKey\(/m.test(read('js/ui/touch-layout.js')), own.join(', '));
  }

  // ---------------- a WAV opened is decoded once: Session.identify ----------------
  {
    const Emu = await import('../js/emu.js');
    const { Session } = await import('../js/session.js');
    const cas = Emu.buildCas([{ name: 'PROG', type: 'binary', load: 0x3000, exec: 0x3000, data: new Uint8Array(300).fill(0x12) }], { family: 'coco' });
    const wav = Emu.casToWav(cas, { family: 'coco' });
    const s = new Session({ welcomeMenu: false });
    s.switchMachine('coco');
    // every decode is a new answer remembered: count them
    let decodes = 0, kept = null;
    Object.defineProperty(s, 'lastIdentified', { get: () => kept, set: (v) => { if (v && (!kept || v.d !== kept.d)) decodes++; kept = v; } });
    const b = wav.slice();
    s.inspect('prog.wav', b); s.unopenable('prog.wav', b); s.tapeLoadLoses('prog.wav', b);
    let loaded = null;
    try { s.load('prog.wav', b); loaded = true; } catch (e) { loaded = e.message; }
    check('the page\'s path for one WAV (inspect, unopenable, tapeLoadLoses, load) decodes it once', decodes === 1 && loaded === true, J({ decodes, loaded }));
    s.load('prog.wav', wav.slice());
    check('...and another file (new bytes) is decoded afresh', decodes === 2, J({ decodes }));
    // the memo is keyed by the name as well: the same bytes under another name (another extension decides another
    // format) are identified afresh
    const w = wav.slice(), one = s.identify('a.wav', w), same = s.identify('a.wav', w), other = s.identify('b.raw', w);
    check('the memo is keyed by name and bytes: the same bytes under another name are identified again', one === same && other !== one, J({ same: one === same, other: other === one }));
    const cas1 = s.identify('t.cas', cas), cas2 = s.identify('t.cas', cas);
    check('a .CAS (no WAV) is not kept: each identify answers anew', cas1 !== cas2 && cas1.kind === 'cas' && kept === null, J({ same: cas1 === cas2 }));
    // the rom panel asks each file of a drop its kind once
    check('js/ui/rom-panel.js asks a dropped file\'s kind once (kindOf), not once per question', /const romShaped = \(f\) => \/\\\.rom\$\/i\.test\(f\.name\) && kindOf\(f\) === 'cart'/.test(read('js/ui/rom-panel.js'))
      && (read('js/ui/rom-panel.js').match(/detectMedia\(f\.name, f\.bytes\)/g) || []).length === 1);
  }

  // ---------------- the clock option is a factory, refused at construction otherwise ----------------
  {
    const { Session } = await import('../js/session.js');
    const made = (clock) => { try { new Session({ welcomeMenu: false, clock }); return 'built'; } catch (e) { return `${e.constructor.name}: ${e.message}`; } };
    const notFactory = made(() => new Date()), notFn = made(new Date()), returnsNull = made(() => null), fine = made(() => () => new Date());
    check('clock: a clock passed itself (() => new Date()) is refused when the Session is built, saying it gave a Date and how to pass one',
      /^TypeError: Session: clock is a factory, \(session\) => clock\(\), that gives the clock; this one gave Date \(for a fixed time pass \(session\) => \(\) => new Date/.test(notFactory), notFactory);
    check('...a non-function and a factory that gives null are refused too; a factory that gives a clock is taken',
      /^TypeError: Session: clock is \(session\) => clock\(\), or null/.test(notFn) && /^TypeError: .*this one gave null/.test(returnsNull) && fine === 'built', J({ notFn, returnsNull, fine }));
  }

  // ---------------- DriveWire's TIME without the wall clock: Session's clock, emulatedClock ----------------
  {
    const { spawnSync } = require('child_process');
    // the same script under two time zones: the answer is SOURCE_DATE_EPOCH plus the frames run, in UTC
    const script = `
      const { Session, emulatedClock } = await import(${J(path.join(ROOT, 'js', 'session.js'))});
      // through the constructor option, as the command line and the MCP server are to pass it
      const s = new Session({ welcomeMenu: false, clock: (session) => emulatedClock(session, 1767225600) });   // 2026-01-01 00:00:00 UTC
      s.switchMachine('coco');
      const time = async (srv) => { srv.receive(0x23); while (srv.busy) await srv.busy; return srv.output.splice(0); };
      // the Session's own server (built in its constructor) and one built later both answer by the clock
      const at0 = await time(s.drivewire), built = await time(s.newDriveWireServer());
      s.runFrames(Math.ceil(s.personMachine.fps * 125));   // 125 emulated seconds (the frame that reaches them): 2 minutes 5 seconds
      const later = await time(s.drivewire);
      const bad = ['soon', -1, 1.5, NaN].map((e) => { try { emulatedClock(s, e); return 'taken'; } catch (err) { return err.constructor.name; } });
      const page = await time(new Session({ welcomeMenu: false }).newDriveWireServer());
      console.log(JSON.stringify({ at0, built, later, pageYear: page[0], bad, fromEnv: emulatedClock(s, '1767225600')()?.getFullYear() }));`;
    const run = (tz) => { const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: ROOT, encoding: 'utf8', env: Object.assign({}, process.env, { TZ: tz }) }); try { return JSON.parse(r.stdout); } catch (e) { return { err: r.stderr }; } };
    const utc = run('UTC'), ny = run('America/New_York');
    check('emulatedClock: TIME answers SOURCE_DATE_EPOCH plus the emulated time (2026-01-01 00:00:00, then 00:02:05 after 125 seconds of frames)',
      J(utc.at0) === J([126, 1, 1, 0, 0, 0]) && J(utc.built) === J(utc.at0) && J(utc.later) === J([126, 1, 1, 0, 2, 5]), J(utc));
    check('...a clock given to the constructor reaches the Session\'s own DriveWire server (built in the constructor) as well as later ones',
      J(utc.at0) === J([126, 1, 1, 0, 0, 0]) && J(utc.built) === J([126, 1, 1, 0, 0, 0]), J(utc));
    check('...an epoch that is not whole seconds of 0 or more is a RangeError (no NaN date); SOURCE_DATE_EPOCH\'s digits are taken',
      J(utc.bad) === J(['RangeError', 'RangeError', 'RangeError', 'RangeError']) && utc.fromEnv === 2026, J(utc));
    check('...in UTC, the same under another time zone (America/New_York)', J(ny.at0) === J(utc.at0) && J(ny.later) === J(utc.later), J(ny));
    check('...and a Session without a clock (the page) answers the host\'s own time', utc.pageYear === new Date().getFullYear() - 1900, J(utc.pageYear));
  }

  console.log(`\n${n - fail}/${n} passed`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL', e.stack); process.exitCode = 1; });
