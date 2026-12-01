// Run: node tests/snapshot-fuzz.test.js [--all] [--only <source,...>] [--verbose]
//
// A snapshot is untrusted input: a file someone sent, a slot, a share link (#z=, #l=). One changed field must never
// hang the page or throw on every frame afterwards. This suite takes real snapshots (every model on the built-in
// firmware, and our diagnostic firmware mid-activity: the 6551 shifting a byte, a disk transfer, a Multi-Pak, the
// CoCo 3's GIME, the Alpha's AY, the Hi-Res interface), changes ONE field of each to a value it could never hold (a
// huge or negative number, a fraction, NaN, Infinity, a string, null, another type, an empty object or array, the
// key removed) and opens it. Each mutant must either be refused when it is opened (an Error with a message, never a
// hang) or run 3 frames inside the time budget without throwing.
//
// Each mutant runs in a worker thread with a watchdog, so a hang is a FAIL with the field named, not a stuck suite.
// By default every distinct field path of every source is mutated once, the kind of change rotating across fields
// and models (fast enough for tests/all.js); --all tries every kind of change on every distinct path.
const path = require('path');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const BUDGET_MS = 3000;          // a mutant's open + 3 frames; a healthy one takes 5-30 ms
const FRAMES = 3;

// ---------------- the sources: real snapshots ----------------
// [name, () => { snap, roms, session? }]. A session source opens through Session.openSnapshot + runFrames (the page's
// path); a firmware source through restoreSnapshot + runFrame (the machine's), with the firmware's own ROMs.
function sources(Emu) {
  const spec = (family) => require(path.join(__dirname, '../tools/mame-diff', family, 'spec.js'));
  const out = [];
  for (const id of Object.keys(Emu.profiles)) {
    out.push([id, () => {
      const s = new Emu.Session({ store: Emu.memoryStore() });
      s.switchMachine(id, undefined, { menu: false });
      s.runFrames(1);
      const early = s.shownMachine.snapshot();
      s.runFrames(19);
      return { snap: s.shownMachine.snapshot(), session: true, m: s.shownMachine, early };
    }]);
  }
  // (early: a point at the first frame, before the firmware has set anything up, for the cross-load check)
  const frames = (make, n) => () => {
    const m = make();
    m.runFrame();
    const early = m.snapshot();
    for (let f = 1; f < n; f++) m.runFrame();
    return { snap: m.snapshot(), roms: m.roms, m, early };
  };
  const until = (make, cond, limit = 400000) => () => {
    const m = make();
    m.runFrame();
    const early = m.snapshot();
    for (let i = 0; i < limit && !cond(m); i++) m.runCycles(m.cycle + 1);
    if (!cond(m)) throw new Error('the source never reached its moment');
    // back onto the frame grid, so the snapshot is one a person could have taken
    while (m.cycle >= m.frameBase + m.frameCycles) m.frameBase += m.frameCycles;
    return { snap: m.snapshot(), roms: m.roms, m, early };
  };
  out.push(['dragon64 6551 mid-byte', until(() => spec('sam').serial('dragon64').machine(),
    (m) => m.acia.chip.txState === 1 && m.acia.chip.txBits >= 3 && m.acia.chip.rxState === 1)]);
  out.push(['dragon64 disk transfer', frames(() => spec('fdc').trace('dragon64', { controller: 'dragonfdc', regenerate: false }).machine(), 30)]);
  out.push(['coco disk transfer', frames(() => spec('fdc').trace('coco', { controller: 'cocofdc', regenerate: false }).machine(), 30)]);
  out.push(['coco multi-pak', frames(() => spec('cart').trace('coco', { setup: 'multi' }).machine(), 3)]);
  out.push(['coco orch90', frames(() => spec('cart').trace('coco', { setup: 'orch90' }).machine(), 6)]);
  out.push(['coco3 diag', frames(() => spec('coco3').trace('coco3', { regenerate: false }).machine(), 23)]);
  out.push(['coco3 gmc', frames(() => spec('cart').trace('coco3', { setup: 'gmc' }).machine(), 9)]);
  out.push(['dgnalpha AY', frames(() => spec('alpha').sound('dgnalpha').machine(), 60)]);
  out.push(['mc10 diag', frames(() => spec('mc10').trace('mc10', { regenerate: false }).machine(), 31)]);
  out.push(['coco speech/sound pak', frames(sscMachine, 40)]);
  // the SuperSprite FM+ card, mid-note: its chips' next-sample times (fmNext/psgNext) are what audioUntil walks up to
  // the present, so a bad one is the hang case the rotation's 'huge' never reaches in an object field (ssfm.js)
  out.push(['dragon64 ssfm', frames(() => spec('ssfm').trace('dragon64', { multi: true, part: 'B' }).machine(), 60)]);
  // a debugging setup travels in the snapshot: a breakpoint and a watchpoint where the built-in firmware never goes
  out.push(['dragon64 debugger', frames(() => {
    const m = Emu.createMachine('dragon64');
    m.debugger = new Emu.Debugger(m);
    m.debugger.addBreakpoint(0x7F00);
    m.debugger.addWatchpoint(0x7E00, 16);
    return m;
  }, 5)]);
  out.push(['coco hi-res', until(() => spec('sam').hires('coco', { kind: 'tandy' }).machine(),
    (m) => m.hires.jet.armed && m.hires.jet.due > m.cycle)]);
  return out;
}

// a CoCo with the Speech/Sound Pak playing a tone (our own card firmware, tools/mame-diff/ssc/), as tests/state.test.js
function sscMachine() {
  const Emu = require('./load')();
  const { toneFirmware, buildAsm } = require('../tools/mame-diff/ssc/gen-roms.js');
  const { romImage } = require('../tools/mame-diff/lib/firmware.js');
  const m = Emu.createMachine('coco', { mameCompat: true });
  m.setRoms({ bas: romImage(buildAsm({ mux: true }), 0xA000, 0x2000, 0x12), extbas: new Uint8Array(0x2000).fill(0x12) });
  m.insertCartridge(new Emu.SpeechSoundPak({ tms7040Rom: toneFirmware(), sp0256Rom: new Uint8Array(0x800) }));
  m.reset(true);
  return m;
}

// ---------------- the mutations ----------------
const KINDS = {
  huge: 1e15, negative: -1, fraction: 1.5, nan: NaN, infinity: Infinity, string: 'x', null: null, true: true,
  object: {}, array: [], proto: '__proto__', zero: 0, delete: undefined,
};
const KIND_NAMES = Object.keys(KINDS);
// cases run every time whatever the rotation picks: the audit's own (the four that hung and the one that threw), and
// one for each range check the rotation does not reach by itself (a kind 'value:JSON' sets that exact value)
const NAMED = [
  ['dragon64', ['frameBase'], 'huge'], ['coco3', ['frameBase'], 'huge'], ['dragon64 6551 mid-byte', ['acia', 'chip', 'wordlength'], 'negative'],
  ['coco3', ['gime', 'body'], 'null'], ['dragon64', ['cpu', 'pc'], 'string'],
  ['dragon64 6551 mid-byte', ['acia', 'half'], 'value:"1"'],
  ['dragon64 debugger', ['debugger', 'watchpoints', '0', 'size'], 'value:1000000000'], ['dragon64 debugger', ['debugger', 'breakpoints', '0'], 'value:"x"'],
  ['dragon64 6551 mid-byte', ['acia', 'chip', 'divide'], 'value:8'],
  ['mc10', ['cpu', 'totalCycles'], 'huge'], ['dragon64 6551 mid-byte', ['cpu', 'totalCycles'], 'huge'], ['coco speech/sound pak', ['cpu', 'totalCycles'], 'huge'],
  // the SuperSprite card's own times: a next-sample time far in the past is the case that used to hang (audioUntil
  // loops up to the present); a level that is not finite and a screen that is not one of the card's are the other two
  ['dragon64 ssfm', ['cartridge', 'state', 'slots', '3', 'state', 'fmNext'], 'value:"-1e23"'],
  ['dragon64 ssfm', ['cartridge', 'state', 'slots', '3', 'state', 'psgNext'], 'value:"999999999999999999999"'],
  ['dragon64 ssfm', ['cartridge', 'state', 'slots', '3', 'state', 'fmLevel'], 'string'],
  ['dragon64 ssfm', ['cartridge', 'state', 'slots', '3', 'state', 'psgLevel'], 'infinity'],
  ['dragon64 ssfm', ['cartridge', 'state', 'slots', '3', 'state', 'view'], 'value:"bogus"'],
  // the card's own scanline timer, far in the past (the card checks it, ssfm.js checkRestored)
  ['dragon64 ssfm', ['cartridge', 'state', 'slots', '3', 'state', 'clock', 'timers', 'scan', 'expire'], 'value:"1000"'],
];
// the leaves of a snapshot's state: [path (array of keys), collapsed path ('queue.*.at')], one per collapsed path
function leaves(stateObj) {
  const seen = new Map();
  const walk = (o, p, c) => {
    for (const [k, v] of Object.entries(o)) {
      const pp = [...p, k], cc = c + '.' + (Array.isArray(o) ? '*' : k);
      // every field is a leaf (replaced whole) and objects are walked into; typed arrays are leaves only
      if (!seen.has(cc)) seen.set(cc, pp);
      if (v && typeof v === 'object' && !ArrayBuffer.isView(v)) walk(v, pp, cc);
    }
  };
  walk(stateObj, [], '');
  return [...seen.entries()].map(([c, p]) => ({ collapsed: c.slice(1), path: p }));
}
const clone = (Emu, snap) => Emu.state.fromJSON(Emu.state.toJSON(snap));
// A mutant is the snapshot as a file holds it (state.toJSON) with ONE field changed, then opened from that text
// (state.fromJSON). The change is made on the file's own JSON document: the source's text is encoded once (`json`,
// the snapshot through state.toJSON), parsed as plain JSON for each mutant, changed, and written back. A path never
// leads into a typed array or a non-finite number (leaves() stops at them), so replacing a field there gives the very
// text that changing the decoded snapshot and encoding it again (toJSON) gives - the same bytes, without encoding every
// RAM and disk image twice for every mutant (that was most of the suite's time). jsonValue is toJSON's encoding of
// one value: a non-finite number as { $num }, everything else as JSON has it.
const jsonValue = (v) => (typeof v === 'number' && !Number.isFinite(v) ? { $num: String(v) } : v);
function mutate(Emu, json, p, kind) {
  const s = JSON.parse(json);
  let o = s.state;
  for (const k of p.slice(0, -1)) o = o[k];
  const last = p[p.length - 1];
  if (kind === 'delete') { if (Array.isArray(o)) o.splice(Number(last), 1); else delete o[last]; }
  else if (kind.startsWith('value:')) o[last] = JSON.parse(kind.slice(6));
  else o[last] = jsonValue(typeof KINDS[kind] === 'object' && KINDS[kind] !== null ? (Array.isArray(KINDS[kind]) ? [] : {}) : KINDS[kind]);
  // (what a JSON file can carry: non-finite numbers go through $num, as files and links write them)
  return Emu.state.fromJSON(JSON.stringify(s));
}

// ---------------- worker: runs cases, says when each starts and how it ended ----------------
if (!isMainThread) {
  const Emu = require('./load')();
  // the sources were built once, by the main thread, and come here as their snapshot's text (state.toJSON), their
  // ROMs, and how they open (workerData.sources): a worker does not run every source's firmware again
  const base = (name) => workerData.sources[name];
  for (const c of workerData.cases) {
    parentPort.postMessage({ start: c.i });
    const src = base(c.source);
    const snap = mutate(Emu, src.json, c.path, c.kind);
    const t = Date.now();
    let result, detail = '';
    if (src.session) {
      const s = new Emu.Session({ store: Emu.memoryStore() });
      s.switchMachine(snap.machine, undefined, { menu: false });
      let opened = false;
      try { s.openSnapshot(snap); opened = true; } catch (e) { result = e instanceof Error && e.message ? 'refused' : 'bad-refusal'; detail = e.message; }
      if (opened) { try { s.runFrames(FRAMES); result = 'ran'; } catch (e) { result = 'threw'; detail = e.stack.split('\n').slice(0, 3).join(' | '); } }
    } else {
      let m = null;
      try { m = Emu.restoreSnapshot(snap, src.roms); } catch (e) { result = e instanceof Error && e.message ? 'refused' : 'bad-refusal'; detail = e.message; }
      if (m) { try { for (let f = 0; f < FRAMES; f++) m.runFrame(); result = 'ran'; } catch (e) { result = 'threw'; detail = e.stack.split('\n').slice(0, 3).join(' | '); } }
    }
    parentPort.postMessage({ done: c.i, result, detail, ms: Date.now() - t });
  }
  parentPort.postMessage({ finished: true });
  return;
}

// ---------------- main: plan the cases, run them on workers with a watchdog ----------------
const args = process.argv.slice(2);
const ALL = args.includes('--all'), VERBOSE = args.includes('--verbose');
const onlyAt = args.indexOf('--only');
const only = onlyAt >= 0 ? args[onlyAt + 1].split(',') : null;
const Emu = require('./load')();

// A snapshot put back onto the machine that made it, after it has run on (an undo, a restore point: Machine.loadSnapshotState
// on a live machine): the fields hold values of other kinds by then (a timer started, a disk turning), and the point
// must still load, and run on exactly as the same snapshot opened on a fresh machine does.
const crossed = [];
function crossLoad(name, { snap, roms, m, early }) {
  // points at the snapshot's moment, at the first frame, and 10, 25 and 60 frames on; then each is put back onto the machine as it stands,
  // later points onto earlier states and earlier onto later (N onto M both ways), and run 3 frames beside the same
  // point opened on a fresh machine
  const points = [clone(Emu, snap), clone(Emu, early)];
  let problem = null;
  try {
    for (const n of [10, 15, 35]) { for (let f = 0; f < n; f++) m.runFrame(); points.push(clone(Emu, m.snapshot())); }
    if (m.cpu.totalCycles === snap.state.cpu.totalCycles) problem = 'the machine did not run on';
    for (const i of [1, 4, 0, 2, 1, 3, 0]) {
      m.loadSnapshotState(clone(Emu, points[i]));
      const fresh = Emu.restoreSnapshot(clone(Emu, points[i]), roms || m.roms);
      for (let f = 0; f < 3; f++) { m.runFrame(); fresh.runFrame(); }
      if (!problem && (m.cpu.pc !== fresh.cpu.pc || m.cpu.totalCycles !== fresh.cpu.totalCycles)) problem = `point ${i} runs on differently (pc ${m.cpu.pc} vs ${fresh.cpu.pc})`;
      for (let f = 0; f < 7; f++) m.runFrame();   // (on, so the next point goes onto yet another state)
    }
  } catch (e) { problem = `refused: ${e.message}`; }
  crossed.push([name, problem]);
}
// A damaged point put back onto a machine that has run is refused by the fresh twin (Machine.loadSnapshotState), and
// the machine is left exactly as it was: directly, and through the Session's undo (DiskDrives.restorePoint). After a
// good undo, a damaged snapshot opened from outside is still refused: the kind checks are back on.
function livePoints() {
  const bad = [];
  for (const [id, fields] of [['dragon64', [['cpu', 'pc', 'x'], ['cpu', 'a', '1']]], ['coco3', [['cpu', 'pc', 'x'], ['cpu', 'a', '1'], ['gime', 'body', null]]]]) {
    const s = new Emu.Session({ store: Emu.memoryStore() });
    s.switchMachine(id, undefined, { menu: false });
    s.runFrames(10);
    const m = s.shownMachine, point = clone(Emu, m.snapshot());
    s.runFrames(10);
    for (const [part, key, value] of fields) {
      const damaged = clone(Emu, point);
      damaged.state[part][key] = value;
      const before = Emu.state.toJSON(m.snapshot());
      let direct = null, undo = null;
      try { m.loadSnapshotState(clone(Emu, damaged)); } catch (e) { direct = e; }
      const afterDirect = Emu.state.toJSON(m.snapshot());
      try { s.drives.restorePoint(m, clone(Emu, damaged)); } catch (e) { undo = e; }
      const afterUndo = Emu.state.toJSON(m.snapshot());
      const what = `${id} ${part}.${key} = ${JSON.stringify(value)}`;
      if (!direct || !/^snapshot: /.test(direct.message)) bad.push(`${what}: loadSnapshotState ${direct ? direct.message : 'accepted it'}`);
      if (afterDirect !== before) bad.push(`${what}: loadSnapshotState changed the machine`);
      if (!(undo instanceof Emu.SessionError)) bad.push(`${what}: restorePoint ${undo ? undo.message : 'accepted it'}`);
      if (afterUndo !== before) bad.push(`${what}: restorePoint did not leave the machine as it was`);
    }
    // a good undo, then a damaged snapshot opened as a file is: refused
    let e = null;
    try { s.drives.restorePoint(m, clone(Emu, point)); } catch (x) { e = x; }
    if (e) bad.push(`${id}: the good point was refused: ${e.message}`);
    // straight after it, any other load (a component's state read on its own) checks kinds again: nothing left off
    e = null;
    try { Emu.state.load({ n: 1 }, { n: 'x' }, ['n']); } catch (x) { e = x; }
    if (!e) bad.push(`${id}: after an undo, state.load took a string for a number`);
    const damaged = clone(Emu, point);
    damaged.state[id === 'coco3' ? 'gime' : 'sam'][id === 'coco3' ? 'body' : 'reg'] = id === 'coco3' ? null : 'x';
    e = null;
    try { s.openSnapshot(damaged); } catch (x) { e = x; }
    if (!(e instanceof Emu.SessionError)) bad.push(`${id}: after an undo, a damaged snapshot opened from outside was ${e ? e.message : 'accepted'}`);
  }
  return bad;
}
// (the first check on its own: the CoCo 3 point taken before its GIME timer was started, as an undo puts it back)
function gimeTimerPoint() {
  const m = Emu.createMachine('coco3');
  for (let f = 0; f < 5; f++) m.runFrame();
  const point = clone(Emu, m.snapshot()), was = m.gime.timerDue;
  m.write(0xFF95, 0x40); m.write(0xFF94, 0x01);   // the GIME's timer: a value, which starts it
  for (let f = 0; f < 2; f++) m.runFrame();
  const started = m.gime.timerDue;
  try { m.loadSnapshotState(point); } catch (e) { return `refused: ${e.message}`; }
  return was === Infinity && Number.isFinite(started) && m.gime.timerDue === Infinity ? null : `timerDue ${was} -> ${started} -> ${m.gime.timerDue}`;
}

const plan = [];
const srcList = sources(Emu).filter(([name]) => !only || only.includes(name));
const built = {};   // name -> { json, roms, session }: what the workers mutate (built here once, for all of them)
srcList.forEach(([name, make], si) => {
  const b = make(), { snap } = b;
  built[name] = { json: Emu.state.toJSON(snap), roms: b.roms, session: !!b.session };
  crossLoad(name, b);
  leaves(snap.state).forEach((leaf, li) => {
    const kinds = ALL ? KIND_NAMES : [KIND_NAMES[(li * 7 + si * 3) % KIND_NAMES.length]];
    for (const kind of kinds) plan.push({ i: plan.length, source: name, path: leaf.path, collapsed: leaf.collapsed, kind });
  });
  for (const [src, p, kind] of NAMED) if (src === name) plan.push({ i: plan.length, source: name, path: p, collapsed: p.join('.') + ' (a named case)', kind });
});

const WORKERS = Math.max(1, Math.min(4, require('os').cpus().length - 1));
const results = new Array(plan.length);
let fail = 0;
const t0 = Date.now();

function runSlice(cases) {
  return new Promise((resolve) => {
    if (!cases.length) return resolve();
    const w = new Worker(__filename, { workerData: { cases, sources: Object.fromEntries([...new Set(cases.map((c) => c.source))].map((n) => [n, built[n]])) } });
    let current = null, timer = null, done = false;
    const arm = () => { clearTimeout(timer); timer = setTimeout(hung, current == null ? 180000 : BUDGET_MS); };
    const finish = (rest) => { if (done) return; done = true; clearTimeout(timer); resolve(rest.length ? runSlice(rest) : undefined); };
    function hung() {
      if (current == null) { for (const c of cases) results[c.i] = { result: 'worker-error', detail: 'the worker did not start in time' }; w.terminate(); return finish([]); }
      results[current] = { result: 'hang', detail: `no answer in ${BUDGET_MS} ms`, ms: BUDGET_MS };
      w.terminate();
      finish(cases.slice(cases.findIndex((c) => c.i === current) + 1));
    }
    w.on('message', (msg) => {
      if (msg.start != null) { current = msg.start; arm(); }
      else if (msg.done != null) results[msg.done] = msg;
      else if (msg.finished) finish([]);
    });
    w.on('error', (e) => {
      if (current != null && !results[current]) results[current] = { result: 'worker-error', detail: e.message, ms: 0 };
      finish(current == null ? [] : cases.slice(cases.findIndex((c) => c.i === current) + 1));
    });
    arm();
  });
}

(async () => {
  // interleave the cases so each worker gets a share of every source (they differ a lot in cost)
  const slices = Array.from({ length: WORKERS }, (_, k) => plan.filter((c) => c.i % WORKERS === k));
  await Promise.all(slices.map(runSlice));
  const tally = {};
  for (const c of plan) {
    const r = results[c.i] || { result: 'missing', detail: 'never ran' };
    tally[r.result] = (tally[r.result] || 0) + 1;
    const bad = !(r.result === 'refused' || (r.result === 'ran' && r.ms <= BUDGET_MS));
    const line = `${c.source}: state.${c.collapsed} = ${c.kind}: ${r.result}${r.ms != null ? ` (${r.ms} ms)` : ''}${r.detail ? ' - ' + r.detail : ''}`;
    if (bad) { fail++; console.log('FAIL ' + line); } else if (VERBOSE) console.log('ok   ' + line);
  }
  console.log(`snapshot fuzz: ${plan.length} single-field mutants of ${srcList.length} snapshots (${ALL ? 'every kind of change' : 'one change per field'}), ` +
    `${Object.entries(tally).map(([k, v]) => `${v} ${k}`).join(', ')}, in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // the suite must have something to say: real snapshots, and refusals as well as runs
  const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
  // state.load's first line of defence on its own (a component's range checks often refuse the same values later):
  // a value of another kind than the field's power-on value is refused, with the field named, and nothing is loaded
  {
    const refuses = (want, v) => {
      const obj = { f: want, g: 1 };
      try { Emu.state.load(obj, { f: v, g: 2 }, ['f', 'g']); return obj.g === 1 ? 'loaded nothing, no error' : null; }
      catch (e) { return /^snapshot: "f[".[]/.test(e.message) && obj.g === 1 ? 'refused' : `refused badly: ${e.message}`; }
    };
    const cases = [
      ['a number', 5, 'x', 'refused'], ['a number', 5, null, 'refused'], ['a number', 5, NaN, 'refused'], ['a number', 5, Infinity, 'refused'],
      ['a number', 5, true, 'refused'], ['a number', 5, [], 'refused'], ['a boolean', false, 0, 'refused'], ['a string', 'a', 1, 'refused'],
      ['a list', [1, 2], {}, 'refused'], ['a list', [1, 2], 'x', 'refused'], ['a list of numbers', [1, 2], [1, 'x'], 'refused'],
      ['a list of records', [{ a: 1 }], [3], 'refused'], ['a record', { a: 1 }, null, 'refused'], ['a record', { a: 1 }, [], 'refused'],
      ['a record', { a: 1 }, { a: 'x' }, 'refused'], ['a record', { a: 1 }, 'x', 'refused'],
      ['an infinite time', Infinity, 7, null], ['a number', 5, -2.5, null], ['nothing yet', null, { any: 1 }, null], ['a record', { a: 1 }, { b: 2 }, null],
      ['a list', [], ['anything', 1], null],
    ];
    const bad = cases.map(([what, want, v, expect]) => [what, v, refuses(want, v), expect]).filter(([, , got, expect]) => got !== expect);
    check('state.load: a value of another kind than the power-on value is refused before anything is loaded; values of the same kind load',
      !bad.length, bad.map(([what, v, got]) => `${what} <- ${String(v)}: ${got}`).join('; '));
  }
  check('every model is a source', only || Object.keys(Emu.profiles).every((id) => srcList.some(([n]) => n === id)));
  check('a point put back onto its own machine after it has run on loads and runs as on a fresh machine, every source',
    crossed.length === srcList.length && crossed.every(([, p]) => !p), crossed.filter(([, p]) => p).map(([n, p]) => `${n}: ${p}`).join('; '));
  {
    const bad = livePoints();
    check('a damaged point put back onto a machine that has run is refused and leaves it as it was (directly and as an undo); after an undo a damaged file is still refused',
      !bad.length, bad.join('; '));
  }
  {
    const p = gimeTimerPoint();
    check('a CoCo 3 restore point taken before its GIME timer was started goes back onto the machine once it has', !p, p || '');
  }
  const named = plan.filter((c) => /a named case/.test(c.collapsed));
  check('the named cases (the audit\'s, and one per range check the rotation misses) are refused when opened', named.length === NAMED.filter(([src]) => srcList.some(([n]) => n === src)).length && named.every((c) => results[c.i] && results[c.i].result === 'refused'),
    named.map((c) => `${c.source} ${c.collapsed}: ${results[c.i] && results[c.i].result}`).join('; '));
  check('some mutants are refused and some run', !!tally.refused && !!tally.ran, JSON.stringify(tally));
  // A snapshot as written, not changed: one of a machine that has run for a while opens as fast as one that has not.
  // The Speech/Sound Pak's card timer was armed again as it was restored, reckoned from before the CPU's cycle count
  // came back, so it fell due the machine's whole age ago and caught up tick by tick: 500 frames took 5 s to open, 2,000 frames 22 s.
  if (!only || only.includes('coco speech/sound pak')) {
    const timeOpen = (n) => {
      const m = sscMachine();
      for (let f = 0; f < n; f++) m.runFrame();
      const snap = clone(Emu, m.snapshot());
      const t = Date.now();
      const b = Emu.restoreSnapshot(snap, m.roms);
      b.runFrame();
      return { ms: Date.now() - t, same: b.cpu.pc === (m.runFrame(), m.cpu.pc) };
    };
    const young = timeOpen(20), old = timeOpen(500);
    check('a Speech/Sound Pak snapshot of a machine 500 frames old opens and runs a frame about as fast as one 20 frames old',
      old.ms < 1000 && old.ms < young.ms * 10 + 200 && old.same, `${old.ms} ms vs ${young.ms} ms`);
  }
  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})();
