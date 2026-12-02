// Run: node tests/program-index.test.js
//
// The program cards (examples/**/*.json: link cards with a catalog) and the programs index written from them
// (js/program-index.js, by tools/program-index.js). Every program CLOADM brings is loaded BY PATH, through its card
// (Session.runProgram); the index only lists them. Checked here:
//  * the committed index is exactly what the tool writes from the cards (a card added, removed or changed without
//    running the tool fails here), and every .json under examples/ is a card in it; the service worker keeps them;
//  * each card loads (cardFromJson, as a link: its files resolved and checked) on every model it has a build for, and
//    is refused, naming the model, on every model it has none for;
//  * each card RUNS through Session.runProgram on every model it has a build for (its own screen afterwards), and on a
//    model it has none for it is refused before any file but the card is read;
//  * precedence: explicit arguments > the card > detection (Session.programSetup, over mergeSetup);
//  * the frozen names: each id a link, a snapshot, the welcome firmware or a program page uses is one card's;
//  * error cases: a missing card, a path the index lacks, a card that is not JSON, a card naming a missing file, too
//    little RAM, a card that types into BASIC; and a sidecar (game.bin beside game.json) on the command line.
const fs = require('fs'), path = require('path'), os = require('os');
const { spawnSync } = require('child_process');
const Emu = require('./load')();
const L = require('../js/media/link.js');
const tool = require('../tools/program-index.js');

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const J = JSON.stringify;
// a value's JSON with every object's keys sorted (the same setup, whatever order its layers gave the keys in)
const C = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((y) => [y, x[y]])) : x));
const readRoot = (f) => new Uint8Array(fs.readFileSync(path.join(ROOT, f)));
const rejects = async (p) => { try { await p; return null; } catch (e) { return e; } };
const throws = (fn) => { try { fn(); return null; } catch (e) { return e; } };
const fresh = (id, config = {}) => { const s = new Emu.Session({ welcomeMenu: false }); s.switchMachine(id, config, { menu: false }); return s; };
const screen = (s) => s.screenText().join('\n');

(async () => {
  // ---- the index is the cards' ----
  check('js/program-index.js is what tools/program-index.js writes from the cards', fs.readFileSync(path.join(ROOT, tool.OUT), 'utf8') === await tool.build(), 'run node tools/program-index.js');
  const cards = tool.cardPaths();
  check('every .json under examples/ is a card in the index, in the cards\' order (the Programs list\'s: the welcome menu, LIZA, the colour demo, the games, WYRMFIRE; then a card with no order)', J(cards) === J([...Emu.PROGRAM_INDEX.map((e) => e.path)].sort())
    && J(Emu.PROGRAM_INDEX.map((e) => e.id)) === J(['welcome', 'liza', 'demo', '2048', 'minesweeper', 'wyrmfire', null]), J(Emu.PROGRAM_INDEX.map((e) => e.id)));
  check('the programs CLOADM brings: the welcome menu, LIZA, the colour demo, 2048, Minesweeper, WYRMFIRE and the starter game',
    J(Emu.PROGRAM_INDEX.map((e) => e.path).sort()) === J(['examples/2048.json', 'examples/demo.json', 'examples/liza.json', 'examples/minesweeper.json', 'examples/starter-game/catch.json', 'examples/welcome.json', 'examples/wyrmfire/wyrmfire.json']));
  {
    // a card added and the index not written again: the check above fails (the tool, on a copy of the tree with one more card)
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-index-'));
    fs.cpSync(path.join(ROOT, 'examples'), path.join(tmp, 'examples'), { recursive: true, filter: (f) => !/\.(vdk|dsk)$/.test(f) || /wyrmfire/.test(f) });
    const extra = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples/demo.json'), 'utf8'));
    extra.about.title = 'Another demo'; delete extra.catalog.id;
    fs.writeFileSync(path.join(tmp, 'examples/another.json'), JSON.stringify(extra));
    const other = await tool.build(tmp);
    check('a card added without writing the index again: the index the tool writes differs from the committed one (so the first check fails)', other !== fs.readFileSync(path.join(ROOT, tool.OUT), 'utf8') && other.includes('"path":"examples/another.json"'));
    fs.writeFileSync(path.join(tmp, 'examples/broken.json'), '{ "v": 1, "catalog": { "menu": "yes" } }');
    check('a card the Session would refuse never reaches the index: the tool refuses it, naming why', /catalog\.menu is not true or false/.test(((await rejects(tool.build(tmp))) || {}).message || ''));
    fs.rmSync(path.join(tmp, 'examples/broken.json'));
    const dup = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples/2048.json'), 'utf8'));
    fs.writeFileSync(path.join(tmp, 'examples/dup.json'), JSON.stringify(dup));
    check('two cards with one id are refused, naming both', /two cards have the id "2048": examples\/2048\.json and examples\/dup\.json/.test(((await rejects(tool.build(tmp))) || {}).message || ''));
    fs.rmSync(path.join(tmp, 'examples/dup.json'));
    // a need that is not a RAM option of a model it runs on (24K on a 4/16/32/64K CoCo): the one-click switch would
    // set an option the model lacks, so the tool refuses the card, naming the model and its options
    const odd = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples/2048.json'), 'utf8'));
    odd.catalog.needs.ram = 24; delete odd.catalog.id; odd.about.title = 'Odd';
    fs.writeFileSync(path.join(tmp, 'examples/odd.json'), JSON.stringify(odd));
    check('a card needing 24K RAM is refused by the tool: not a RAM option of the CoCo 1/2', /examples\/odd\.json: it needs 24K RAM, which is not a RAM option of the CoCo 1\/2 \(4K, 16K, 32K, 64K\)/.test(((await rejects(tool.build(tmp))) || {}).message || ''), ((await rejects(tool.build(tmp))) || {}).message);
    odd.catalog.needs.ram = 1024;
    fs.writeFileSync(path.join(tmp, 'examples/odd.json'), JSON.stringify(odd));
    check('... and one needing more than a model it runs on has is refused too', /examples\/odd\.json: it needs 1024K RAM, more than the/.test(((await rejects(tool.build(tmp))) || {}).message || ''), ((await rejects(tool.build(tmp))) || {}).message);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  {
    const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    check('the service worker keeps every card, every file each names, and the index (offline, as the page reads them)', [tool.OUT, ...Emu.PROGRAM_INDEX.flatMap((e) => [e.path, ...e.builds.flatMap((b) => b.files.map((f) => `${e.dir}/${f.name}`))])].every((f) => sw.includes(`'${f}'`)));
  }

  // ---- the frozen names: one card each ----
  {
    const ids = new Set([...L.LINK_START_PROGRAMS, ...L.LINK_MOMENT_PROGRAMS, ...Emu.WELCOME.events.filter((e) => !['roms', 'claude', 'carryon'].includes(e)), ...Emu.PROGRAM_PAGES.map((p) => p.id)]);
    check('every frozen id (a link\'s start.program and moment.program, the welcome menu\'s programs, a program page) is exactly one card\'s catalog.id',
      [...ids].every((id) => Emu.PROGRAM_INDEX.filter((e) => e.id === id).length === 1), [...ids].join());
    check('... LIZA\'s runs liza, the games run game, the welcome menu runs welcome, WYRMFIRE runs wyrmfire, the demo runs demo',
      Emu.programById('liza').runs === 'liza' && Emu.programById('2048').runs === 'game' && Emu.programById('minesweeper').runs === 'game' && Emu.programById('welcome').runs === 'welcome'
      && Emu.programById('wyrmfire').runs === 'wyrmfire' && Emu.programById('demo').runs === 'demo');
    check('the program flags: built-in firmware (never needs BASIC) and not shareable as a file, for each program CLOADM brings but the starter game (shareable: an example to copy)',
      Emu.PROGRAM_INDEX.every((e) => e.firmware === 'builtin') && Emu.PROGRAM_INDEX.every((e) => e.shareable === (e.path === 'examples/starter-game/catch.json')));
  }

  // ---- each card: on every model, loaded as a link and run by path ----
  const models = Object.keys(Emu.profiles);
  for (const e of Emu.PROGRAM_INDEX) {
    const text = fs.readFileSync(path.join(ROOT, e.path), 'utf8');
    const resolve = (n) => readRoot(`${e.dir}/${n}`);
    const ran = [], refused = [];
    for (const id of models) {
      const p = Emu.profiles[id];
      for (const cpu of p.options.cpu.values) {
        const m = { id, config: { cpu } };
        const build = Emu.programBuild(e, m);
        if (build) {
          const r = await rejects(L.cardFromJson(text, resolve, { machine: id, config: { cpu } }).then((x) => {
            if (x.link.machine !== id || x.link.firmware !== 'builtin' || x.link.open.start.files[0].put !== 'memory') throw new Error(`a link for the wrong model or put: ${J(x.link.open.start.files[0].put)}`);
          }));
          if (r) refused.push(`${id}/${cpu}: cardFromJson ${r.message}`);
          else ran.push(`${id}/${cpu}`);
        } else {
          const err = await rejects(L.cardFromJson(text, resolve, { machine: id, config: { cpu } }));
          const fixed = e.builds.find((b) => b.machine);
          // a card of one machine is concrete: as a link it names its own machine, whatever the machine in use
          if (!fixed && !(err && err.reason === 'invalid' && err.message.includes(p.name))) refused.push(`${id}/${cpu}: not refused naming the model (${err && err.message})`);
        }
      }
    }
    check(`${e.path}: its card loads as a link on every model and CPU it has a build for, and is refused naming the model elsewhere`, ran.length > 0 && !refused.length, refused.join('; ') || `${ran.length} model/CPU pairs`);
  }

  // run by path: each program on each model its card has a build for (64K where there is the option, else the most),
  // its screen afterwards; elsewhere refused before any file but the card is read
  const RUNS = {
    'examples/welcome.json': (s) => /PRESS 1 TO/.test(screen(s)),
    'examples/liza.json': (s) => /I AM LIZA/.test(screen(s)),
    'examples/demo.json': (s) => s.shownMachine.cpu.pc >= 0x3000 && s.lastRun.path === 'examples/demo.json',
    // (a game waits for its first key in the built-in firmware's keyboard routine: what runs is checked by its record)
    'examples/2048.json': (s) => s.lastRun.path === 'examples/2048.json' && s.lastLoaded.name === '2048.bin' && s.programStart.id === '2048',
    'examples/minesweeper.json': (s) => s.lastRun.path === 'examples/minesweeper.json' && s.lastLoaded.name === 'minesweeper.bin' && s.programStart.id === 'minesweeper',
    'examples/starter-game/catch.json': (s) => s.shownMachine.cpu.pc >= 0x0E00 && s.lastLoaded.name === 'catch.bin',
    'examples/wyrmfire/wyrmfire.json': (s) => s.wyrmfireOn() && s.shownMachine.id === 'dragon64',
  };
  for (const e of Emu.PROGRAM_INDEX) {
    const ok = [], bad = [];
    for (const id of models) {
      const p = Emu.profiles[id], ram = Math.max(...p.options.ram.values);
      const s = fresh(id, { ram });
      const read = [];
      const reader = (f) => { read.push(f); return readRoot(f); };
      const build = Emu.programBuild(e, s.personMachine);
      const fixed = e.builds.find((b) => b.machine);
      if (build || fixed) {
        let err = null;
        try { s.runProgram(e.path, reader); s.runFrames(e.runs === 'liza' || e.runs === 'welcome' ? 80 : 20); } catch (x) { err = x; }
        if (err || !RUNS[e.path](s)) bad.push(`${id}: ${err ? err.message : 'not running'}`); else ok.push(id);
      } else {
        const err = throws(() => s.runProgram(e.path, reader));
        if (!(err instanceof Emu.SessionError) || err.message !== `${e.title} has no version for the ${p.name}.` || J(read) !== J([e.path])) bad.push(`${id}: ${err && err.message} ${J(read)}`);
      }
    }
    check(`${e.path}: Session.runProgram runs it by path on ${ok.length} models, and refuses it (reading only the card) on the others`, ok.length > 0 && !bad.length, bad.join('; ') || ok.join(' '));
  }

  // ---- precedence: explicit > the card > detection ----
  {
    const s = fresh('coco');
    const wyrm = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples/wyrmfire/wyrmfire.json'), 'utf8'));
    const liza = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples/liza.json'), 'utf8'));
    check('precedence: a card of one machine over what is detected (the CoCo in use): its machine and config', C(s.programSetup({}, wyrm)) === C({ machine: 'dragon64', config: { ram: 64, cpu: '6809' } }), C(s.programSetup({}, wyrm)));
    check('precedence: explicit over the card: the machine asked for, and only the options asked for (the card\'s are for its own machine)', C(s.programSetup({ machine: 'coco3', config: { cpu: '6309' } }, wyrm)) === C({ machine: 'coco3', config: { cpu: '6309' } }), C(s.programSetup({ machine: 'coco3', config: { cpu: '6309' } }, wyrm)));
    check('precedence: explicit options on the card\'s own machine are merged over the card\'s, key by key', C(s.programSetup({ machine: 'dragon64', config: { cpu: '6309' } }, wyrm)) === C({ machine: 'dragon64', config: { ram: 64, cpu: '6309' } }));
    check('precedence: a card with variants names no machine: the detected one stays, and explicit still wins', C(s.programSetup({}, liza)) === C({ machine: 'coco', config: {} }) && C(s.programSetup({ machine: 'mc10' }, liza)) === C({ machine: 'mc10', config: {} }));
    check('precedence: detection when neither says (a layer below the card: its machine and config fill only what the others leave)', C(s.programSetup({}, {}, { machine: 'alice', config: { ram: 20 } })) === C({ machine: 'alice', config: { ram: 20 } })
      && C(s.programSetup({}, wyrm, { machine: 'alice', config: { ram: 20 } })) === C({ machine: 'dragon64', config: { ram: 64, cpu: '6809' } }));
    const run = fresh('coco');
    run.runProgram('examples/wyrmfire/wyrmfire.json', readRoot);
    check('a card of one machine run on another: it switches to its own (card > what is in use)', run.shownMachine.id === 'dragon64' && run.wyrmfireOn());
    const told = fresh('coco');
    const err = throws(() => told.runProgram('examples/wyrmfire/wyrmfire.json', readRoot, { explicit: { machine: 'coco3' } }));
    check('... and explicitly on another: the machine asked for, and the program says where it runs (explicit > card)', told.shownMachine.id === 'coco3' && err instanceof Emu.SessionError && err.message === 'WYRMFIRE runs on the Dragon 64.', err && err.message);
  }

  // ---- error cases ----
  {
    const s = fresh('dragon64');
    const e1 = throws(() => s.runProgram('examples/nope.json', readRoot));
    check('a missing card: a SessionError naming the path', e1 instanceof Emu.SessionError && e1.message === 'There is no program card at examples/nope.json.', e1 && e1.message);
    const e2 = throws(() => s.checkProgram('examples/nope.json'));
    check('a path the programs index lacks (the page\'s check before it fetches): refused, naming it', e2 instanceof Emu.SessionError && /examples\/nope\.json among the programs CLOADM brings/.test(e2.message), e2 && e2.message);
    const e3 = throws(() => s.runProgram('x.json', () => '{ nope'));
    check('a card that is not JSON', e3 instanceof Emu.SessionError && e3.message === 'x.json is not a program card: it is not JSON.', e3 && e3.message);
    // a card of the person's own: the demo's, without the flags that are CLOADM's own programs' alone (id, runs)
    const card = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples/demo.json'), 'utf8'));
    delete card.catalog.id; delete card.catalog.runs;
    const e4 = throws(() => s.runProgram('x.json', (f) => (f === 'x.json' ? JSON.stringify(card) : (() => { throw new Error('ENOENT'); })())));
    check('a card naming a file that is not there: refused (not a half-started program)', !!e4, e4 && e4.message);
    for (const bad of ['../2048.bin', '/etc/passwd', 'sub/demo.bin', '..\\demo.bin', 'C:demo.bin', '..']) {
      const c = JSON.parse(JSON.stringify(card)); c.variants[0].open.start.files[0].data = bad;
      const read = [];
      const e = throws(() => s.runProgram('mine/x.json', (f) => { read.push(f); return f === 'mine/x.json' ? JSON.stringify(c) : readRoot('examples/demo.bin'); }));
      check(`a card naming a file outside its folder (${bad}) is refused, saying so, and nothing but the card is read`, e instanceof Emu.SessionError
        && e.message === `mine/x.json names ${JSON.stringify(bad)}: a card's files are in its own folder, named without a path.` && J(read) === J(['mine/x.json']), e && e.message);
    }
    const typed = JSON.parse(JSON.stringify(card)); typed.firmware = 'roms'; typed.variants[0].open.start.steps = ['RUN'];
    const e5 = throws(() => s.runProgram('x.json', () => JSON.stringify(typed)));
    check('a card that types into BASIC is a link\'s to open (its Run types), not run here', e5 instanceof Emu.SessionError && /open it as a share link/.test(e5.message), e5 && e5.message);
    const small = fresh('coco', { ram: 16 });
    const read = [];
    const e6 = throws(() => small.runProgram('examples/2048.json', (f) => { read.push(f); return readRoot(f); }));
    check('too little RAM (the card\'s needs): refused, saying what to switch to, having read only the card', e6 instanceof Emu.SessionError
      && e6.message === '2048 needs 32K RAM or more; this CoCo 1/2 has 16K. Switch the RAM option to 32K or 64K to run it.' && J(read) === J(['examples/2048.json']), e6 && e6.message);
    const mc = fresh('mc10', { ram: 4 });
    check('a 6803 variant\'s own needs (LIZA\'s 20K): programNeeds says it, switchForProgram fits it, then it runs', J(mc.programNeeds('examples/liza.json')) === J({ ram: 20, have: 4 })
      && mc.switchForProgram('examples/liza.json') === 20 && mc.programNeeds('examples/liza.json') === null && /liza6803-mc10/.test(mc.runProgram('examples/liza.json', readRoot)));
  }

  // ---- a malformed card: a clear one-line refusal from the Session (the CLI's --load and MCP load say it), never an
  // internal error, and nothing switched or read but the card ----
  {
    const base = { v: 1, machine: 'dragon64', firmware: 'builtin', open: { start: { program: null, files: [{ name: 'a.bin', type: 'bin', data: 'a.bin', put: 'memory' }], dos: null, cart: null, steps: [], type: null, build: null } } };
    const variantOf = (st) => ({ v: 1, firmware: 'builtin', variants: [{ when: { cpus: ['6809'] }, open: { start: st } }] });
    const startOf = (f) => { const c = JSON.parse(JSON.stringify(base)); f(c.open.start); return c; };
    const cases = [
      ['the review\'s card: a start with files alone', { v: 1, machine: 'dragon64', firmware: 'builtin', open: { start: { files: [] } } }, /its start lacks program/],
      ['no steps', startOf((st) => { delete st.steps; }), /its start lacks steps/],
      ['no files', startOf((st) => { delete st.files; }), /its start lacks files/],
      ['steps not a list', startOf((st) => { st.steps = 'RUN'; }), /its start's steps is not a list of commands/],
      ['files not a list', startOf((st) => { st.files = 'a.bin'; }), /its start's files is not a list/],
      ['a file that is not an object', startOf((st) => { st.files = [7]; }), /its start's file 1 is not an object/],
      ['a file of a type links lack', startOf((st) => { st.files[0].type = 'exe'; }), /its start's file 1's type is not one of/],
      ['a file put where its type does not go', startOf((st) => { st.files[0].put = 'drive'; }), /its start's file 1 goes in the memory/],
      ['type a string', startOf((st) => { st.type = 'RUN'; }), /its start's type is not null or an object/],
      ['no open', { v: 1, machine: 'dragon64', firmware: 'builtin' }, /it has no open/],
      ['a machine CLOADM lacks', Object.assign({}, base, { machine: 'zx81' }), /its machine is not one CLOADM has/],
      ['a variant\'s start without steps', variantOf((() => { const st = JSON.parse(JSON.stringify(base.open.start)); delete st.steps; return st; })()), /variant 1's start lacks steps/],
    ];
    for (const [what, c, re] of cases) {
      const s = fresh('coco'), read = [];
      const e = throws(() => s.runProgram('bad/x.json', (f) => { read.push(f); return JSON.stringify(c); }));
      check(`a malformed card (${what}): one SessionError line naming the card and why, nothing read but the card, nothing switched`, e instanceof Emu.SessionError && /^bad\/x\.json: This is not a link card: /.test(e.message)
        && re.test(e.message) && !e.message.includes('\n') && J(read) === J(['bad/x.json']) && s.shownMachine.id === 'coco', e && `${e.constructor.name}: ${e.message}`);
    }
    // the same card on the command line and through the MCP server: exit 3 / a tool error, the same words, never "internal"
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-badcard-'));
    fs.writeFileSync(path.join(tmp, 'bad.json'), JSON.stringify(cases[0][1]));
    fs.writeFileSync(path.join(tmp, 'nosteps.json'), JSON.stringify(cases[1][1]));
    const T = await import(require('url').pathToFileURL(path.join(ROOT, 'js/mcp/local-tools.js')).href);
    const { nodeHost } = require('../cli/mcp.js');
    for (const f of ['bad.json', 'nosteps.json']) {
      const r = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', '--load', f], { encoding: 'utf8', cwd: tmp });
      const j = JSON.parse(r.stdout || '{}');
      const tb = T.createLocalToolbox(nodeHost({ mediaRoot: tmp, png: () => new Uint8Array(0) }));
      await tb.call('boot', { model: 'dragon64', roms: false });
      const m = await tb.call('load', { machine_id: 'm1', path: f });
      check(`${f}: the command line refuses it (exit 3, rejected) and the MCP load tool does too (rejected), in the same words, no internal error`, r.status === 3 && j.error && j.error.code === 'rejected'
        && !m.ok && m.error.code === 'rejected' && j.error.message === `--load: ${m.error.detail}` && /This is not a link card/.test(m.error.detail), J([j.error, m.error]));
    }
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // ---- catalog.id and catalog.runs are CLOADM's own programs' alone ----
  {
    const s = fresh('dragon64');
    const own = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples/demo.json'), 'utf8'));
    own.catalog.id = '2048'; own.catalog.runs = 'game';
    const read = [];
    const reader = (f) => { read.push(f); return f.endsWith('.json') ? JSON.stringify(own) : readRoot('examples/demo.bin'); };
    const e = throws(() => s.runProgram('mine/x.json', reader));
    check('a card of the person\'s claiming a bundled id and runs (2048, game): refused, saying they are CLOADM\'s own programs\' alone; nothing read but the card',
      e instanceof Emu.SessionError && e.message === 'mine/x.json: catalog.id and catalog.runs are for the programs CLOADM brings; a card of your own leaves them out.' && J(read) === J(['mine/x.json']), e && e.message);
    for (const k of ['id', 'runs']) {
      const one = JSON.parse(JSON.stringify(own)); delete one.catalog[k === 'id' ? 'runs' : 'id'];
      const e1 = throws(() => s.runProgram('mine/x.json', (f) => (f.endsWith('.json') ? JSON.stringify(one) : readRoot('examples/demo.bin'))));
      check(`... catalog.${k} alone is refused too`, e1 instanceof Emu.SessionError && e1.message.startsWith(`mine/x.json: catalog.${k} is for the programs CLOADM brings`), e1 && e1.message);
    }
    check('... so no moment of it is taken for 2048: the machine records no bundled program', s.momentProgram() === null && s.programControls === null && s.lastRun === null);
    // and without the flags it runs as the person's own program: no id, no game handling, not a moment of 2048
    delete own.catalog.id; delete own.catalog.runs;
    s.runProgram('mine/x.json', (f) => (f.endsWith('.json') ? JSON.stringify(own) : readRoot('examples/demo.bin')));
    check('... without them it runs as the person\'s own program (no bundled id, no game header handling)', s.momentProgram() === null && s.menuWatch === null && s.lastLoaded.name === 'demo.bin');
  }

  // ---- the frozen moment ids: only LIZA and the games are a moment's program ----
  {
    check('momentProgramId: liza, 2048 and minesweeper come through; the other cards\' ids (wyrmfire, demo, welcome) and unknown ones do not',
      ['liza', '2048', 'minesweeper'].every((id) => Emu.Session.momentProgramId(id) === id) && ['wyrmfire', 'demo', 'welcome', 'catch', 'tetris', null, 7].every((id) => Emu.Session.momentProgramId(id) === null));
    const src = fresh('dragon64');
    src.runProgram('examples/liza.json', readRoot); src.runFrames(30);
    const snap = await src.readSnapshot((await src.snapshotFile()).bytes);
    for (const id of ['wyrmfire', 'demo', 'welcome']) {
      const dst = fresh('dragon64');
      dst.openSnapshot(Object.assign({}, snap, { program: id }));
      check(`a snapshot whose program is "${id}" opens as a plain moment: no program to start over`, dst.momentProgram() === null, String(dst.momentProgram()));
      const link = Object.assign({ v: 1, firmware: 'builtin' }, L.momentOpening(snap, 'liza'));
      check(`(the same moment with program "liza" makes a link: the refusal below is the program's)`, (await L.decodeLink(await L.encodeLink(link))).open.moment.program === 'liza');
      link.open.moment.program = id;
      const err = await rejects(L.encodeLink(link));
      check(`a link whose moment's program is "${id}" is refused (the link format's own list)`, err instanceof L.LinkError, err && err.message);
    }
  }

  // ---- the MCP server's host reads CLOADM's own files under examples/ only ----
  {
    const { nodeHost } = require('../cli/mcp.js');
    const h = nodeHost({ png: () => new Uint8Array(0) });
    check('host.program reads a bundled card and its files', h.program('examples/liza.json').length > 0 && h.program('examples/wyrmfire/wyrmfire.bin').length > 0);
    for (const p of ['js/session.js', 'examples/../js/session.js', '../CLOADM/js/session.js', '/etc/passwd', 'examplesX/x.json', 'examples']) {
      const e = throws(() => h.program(p));
      check(`host.program refuses ${p} (outside examples/)`, !!e && /is not one of the files of the programs CLOADM brings/.test(e.message), e && e.message);
    }
  }

  // ---- the command line: a sidecar, and a card of the person's own ----
  {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-sidecar-'));
    fs.copyFileSync(path.join(ROOT, 'examples/2048.bin'), path.join(tmp, 'game.bin'));
    const own = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples/2048.json'), 'utf8'));
    own.variants[0].open.start.files[0] = { name: 'game.bin', type: 'bin', data: 'game.bin', put: 'memory' };
    delete own.catalog.id; delete own.catalog.runs; delete own.catalog.controls;
    fs.writeFileSync(path.join(tmp, 'game.json'), JSON.stringify(own));
    const cli = (args) => spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', ...args], { encoding: 'utf8', cwd: tmp });
    const r = cli(['-m', 'coco', '--load', 'game.bin', '--frames', '20']);
    const j = r.stdout ? JSON.parse(r.stdout) : {};
    check('--load game.bin with game.json beside it: the card runs it (its catalog: needs 32K, built-in firmware)', r.status === 0 && j.steps[0].program === 'game.json' && /game\.bin/.test(j.steps[0].message), r.stderr || (j.steps && j.steps[0].message));
    const small = cli(['-m', 'coco', '-o', 'ram=16', '--load', 'game.bin']);
    check('... and the card\'s needs refuse a 16K CoCo (the sidecar is read: the bare file would have loaded)', small.status === 3 && /needs 32K RAM or more/.test(small.stdout), small.status);
    fs.rmSync(path.join(tmp, 'game.json'));
    const bare = cli(['-m', 'coco', '-o', 'ram=16', '--load', 'game.bin']);
    check('... without the card the file loads as a file (no sidecar, no card)', bare.status === 0 && !('program' in JSON.parse(bare.stdout).steps[0]), bare.status);
    const away = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', '-m', 'dragon64', '--load', 'examples/liza.json', '--frames', '80', '--screen'], { encoding: 'utf8', cwd: tmp });
    check('a bundled program by its card\'s path from another folder: CLOADM\'s own card is read, and nothing is said', away.status === 0 && /I AM LIZA/.test(away.stdout) && !away.stderr, away.stderr);
    const abs = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', '-m', 'dragon64', '--load', path.join(ROOT, 'examples/demo.bin')], { encoding: 'utf8', cwd: tmp });
    check('CLOADM\'s own program named by where it is (the demo\'s .bin, by an absolute path): its card, as CLOADM\'s own (its id and runs count)', abs.status === 0 && JSON.parse(abs.stdout).steps[0].program === 'examples/demo.json', abs.stdout.slice(0, 300));
    // a folder with its own examples/liza.json: CLOADM's card is still the one read (documented: "from any folder"), and a
    // one-line note says so
    fs.mkdirSync(path.join(tmp, 'examples'));
    fs.writeFileSync(path.join(tmp, 'examples/liza.json'), '{}');
    const NOTE = 'examples/liza.json is one of the programs CLOADM brings: its own card is loaded, not the file of that name in this folder (load ./examples/liza.json for yours)';
    const shadow = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '-m', 'dragon64', '--load', 'examples/liza.json', '--frames', '80', '--screen'], { encoding: 'utf8', cwd: tmp });
    const notes = shadow.stderr.split('\n').filter(Boolean);
    check('... a local examples/liza.json beside it: CLOADM\'s card still runs, and one note line says so', shadow.status === 0 && /I AM LIZA/.test(shadow.stdout) && notes.length === 1 && notes[0] === `cloadm: ${NOTE}`, shadow.stderr);
    const shadowJ = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', '-m', 'dragon64', '--load', 'examples/liza.json'], { encoding: 'utf8', cwd: tmp });
    check('... with --json the note is the step\'s (nothing on stderr)', shadowJ.status === 0 && JSON.parse(shadowJ.stdout).steps[0].note === NOTE && !shadowJ.stderr, shadowJ.stderr);
    const mine = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', '-m', 'dragon64', '--load', './examples/liza.json'], { encoding: 'utf8', cwd: tmp });
    check('... and ./examples/liza.json is the folder\'s own file (here not a card: refused as one)', mine.status === 3 && /examples\/liza\.json: This is not a link card/.test(JSON.parse(mine.stdout).error.message), mine.stdout.slice(0, 300));
    // ./examples/liza.json as a working card of the folder's own: that card runs (its own file), not CLOADM's LIZA
    const local = JSON.parse(fs.readFileSync(path.join(ROOT, 'examples/demo.json'), 'utf8'));
    delete local.catalog.id; delete local.catalog.runs;
    local.variants[0].open.start.files[0] = { name: 'mine.bin', type: 'bin', data: 'mine.bin', put: 'memory' };
    fs.writeFileSync(path.join(tmp, 'examples/liza.json'), JSON.stringify(local));
    fs.copyFileSync(path.join(ROOT, 'examples/demo.bin'), path.join(tmp, 'examples/mine.bin'));
    const ownLocal = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', '-m', 'dragon64', '--load', './examples/liza.json', '--frames', '20'], { encoding: 'utf8', cwd: tmp });
    const ol = JSON.parse(ownLocal.stdout || '{}');
    check('... ./examples/liza.json, a card of the folder\'s own: that card runs (its mine.bin), not CLOADM\'s LIZA, and no note', ownLocal.status === 0 && ol.steps[0].program === './examples/liza.json'
      && /^mine\.bin loaded/.test(ol.steps[0].message) && !('note' in ol.steps[0]), ownLocal.stdout.slice(0, 300));
    // no note where nothing is shadowed: a bundled binary by its absolute path (its card beside it), and the index path
    // run inside CLOADM's own folder (the file there IS CLOADM's card)
    const binAbs = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '-m', 'dragon64', '--load', path.join(ROOT, 'examples/liza.bin'), '--frames', '80', '--screen'], { encoding: 'utf8', cwd: tmp });
    check('no note for a bundled binary named by its absolute path (nothing in the folder is shadowed)', binAbs.status === 0 && /I AM LIZA/.test(binAbs.stdout) && !binAbs.stderr, binAbs.stderr);
    const inRoot = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', '-m', 'dragon64', '--load', 'examples/liza.json'], { encoding: 'utf8', cwd: ROOT });
    check('no note for examples/liza.json run in CLOADM\'s own folder (the file there is CLOADM\'s card)', inRoot.status === 0 && !('note' in JSON.parse(inRoot.stdout).steps[0]), inRoot.stdout.slice(0, 300));
    // a symbolic link to CLOADM's card, or to its examples/ folder, is CLOADM's own card; a copy elsewhere is a card of yours
    fs.symlinkSync(path.join(ROOT, 'examples/demo.json'), path.join(tmp, 'demo-link.json'));
    fs.symlinkSync(path.join(ROOT, 'examples'), path.join(tmp, 'ex'));
    for (const f of ['demo-link.json', 'ex/2048.json']) {
      const r = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', '-m', 'dragon64', '--load', f], { encoding: 'utf8', cwd: tmp });
      check(`a symbolic link to CLOADM's own card (${f}): its card, as CLOADM's own`, r.status === 0 && JSON.parse(r.stdout).steps[0].program === (f === 'ex/2048.json' ? 'examples/2048.json' : 'examples/demo.json'), r.stdout.slice(0, 300));
    }
    fs.mkdirSync(path.join(tmp, 'copy'));
    for (const f of ['demo.json', 'demo.bin']) fs.copyFileSync(path.join(ROOT, 'examples', f), path.join(tmp, 'copy', f));
    const copy = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', '-m', 'dragon64', '--load', 'copy/demo.json'], { encoding: 'utf8', cwd: tmp });
    check('... a copy of it elsewhere is a card of yours: its catalog.id and runs are refused', copy.status === 3 && /copy\/demo\.json: catalog\.id and catalog\.runs are for the programs CLOADM brings/.test(JSON.parse(copy.stdout).error.message), copy.stdout.slice(0, 300));
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL the suite threw:', e.stack); process.exitCode = 1; });
