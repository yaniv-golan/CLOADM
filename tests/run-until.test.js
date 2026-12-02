// Run: node tests/run-until.test.js
//
// Session.runUntil: the one loop that runs the machine until a condition holds, behind the command line's --wait-for
// and --hold until= (cli/cloadm.js) and the MCP server's run_frames and hold (js/mcp/tools.js). Driven here directly:
//  - every reason it ends with: 'met' (a memory byte, the program counter through a breakpoint of its own, any
//    object with holds()), 'budget' (the frames ran first; none: the whole budget), 'stopped' (a stop that is not
//    the run's own: the machine stays stopped there), a stopped() hook's own reason or going on, and interrupt()'s;
//  - the budget counts from the run's start, never from power-on (a wait after a long run still gets all of it: a
//    budget counted from power-on had run out there, and a crash that happened in time read as "not reproducible");
//  - its own breakpoint is removed after (one the Debugger already had stays), also when the run throws;
//  - partial (the command line's waits on any condition but pc) counts the frame a stop ended part way;
//  - the command line and the MCP server stop on the same condition at the same frame;
//  - the MCP server's hooks: its wall-time limit (exactly wallMs frames on a clock that ticks once a check, "time
//    limit") and the progress values it reports;
// and the mutants that must fail it: a budget counted from power-on, and each caller running a loop of its own
// instead of Session.runUntil (a copy that behaves the same: only the route shows it).
// The guest is docs/examples/framecount.asm: its byte $3100 counts video fields, so when a condition holds is known.
const fs = require('fs'), os = require('os'), path = require('path'), url = require('url'), { spawnSync } = require('child_process');
const Emu = require('./load')();
const M = require('../cli/mcp.js'), LT = require('../js/mcp/local-tools.js');
const { mutantCli, mutantModule } = require('./mutant-copy.js');

const ROOT = path.join(__dirname, '..');
let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const J = JSON.stringify;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-run-until-'));
const GUEST = path.join(ROOT, 'docs', 'examples', 'framecount.asm'), SOURCE = fs.readFileSync(GUEST, 'utf8');
const ASM = Emu.assemble(SOURCE, '6809');
if (!ASM.ok) throw new Error('framecount.asm does not assemble');
const FRAME = 0x3100, NOKEY = ASM.symbols.get('NOKEY');

// a Session (of the given class: the real one or a mutant's) running framecount.asm, `after` frames from its start
const booted = (Session, after = 0) => {
  const s = new Session({ welcomeMenu: false });
  s.switchMachine('dragon64', {}, { menu: false });
  s.runAssembled(ASM);
  if (after) s.runFrames(after);
  return s;
};
const mem = (s, value) => { const c = Emu.resolveCondition(Emu.conditionFromObject({ address: FRAME, value }), s.labels); return Object.assign(c, { holds: Emu.conditionTest(s, c) }); };
const pc = (s, address) => { const c = Emu.resolveCondition(Emu.conditionFromObject({ pc: address }), s.labels); return Object.assign(c, { holds: Emu.conditionTest(s, c) }); };

// The budget's origin, on a Session class: a wait after 150 frames, with 100 to go, meets where the counter says;
// one that cannot hold runs exactly its own frames -> the failures (none: right)
async function budgetChecks(Session) {
  const bad = [];
  const s = booted(Session, 150), m = s.shownMachine, from = m.frameCount, at = s.readByte(FRAME);
  const r = await s.runUntil(mem(s, (at + 50) & 0xFF), { frames: 100 });
  if (!(r.reason === 'met' && r.frames === m.frameCount - from && r.frames >= 49 && r.frames <= 51 && s.readByte(FRAME) === ((at + 50) & 0xFF))) bad.push(`met 50 ticks on, after 150 frames: ${J([r, from, m.frameCount])}`);
  const f2 = m.frameCount, r2 = await s.runUntil(mem(s, (s.readByte(FRAME) + 100) & 0xFF), { frames: 25 });
  if (!(r2.reason === 'budget' && r2.frames === 25 && m.frameCount === f2 + 25)) bad.push(`budget of 25 after ${f2} frames: ${J(r2)}`);
  const f3 = m.frameCount, r3 = await s.runUntil(null, { frames: 7 });
  if (!(r3.reason === 'budget' && r3.frames === 7 && m.frameCount === f3 + 7)) bad.push(`no condition, 7 frames: ${J(r3)}`);
  return bad;
}

(async () => {
  // ---- met, budget, and the budget's origin ----
  {
    const bad = await budgetChecks(Emu.Session);
    check('met and budget: a wait after 150 frames meets where the counter says, a budget of 25 runs exactly 25 from the wait\'s start, no condition runs the whole budget', !bad.length, bad.join('\n'));
    const s = booted(Emu.Session, 3);
    const r = await s.runUntil(mem(s, s.readByte(FRAME)), { frames: 10 });
    check('a condition that holds already: met after 0 frames', r.reason === 'met' && r.frames === 0, J(r));
    let k = 0;
    const r2 = await s.runUntil({ holds: () => k === 4 }, { frames: 10, frame: async (i) => { if (i !== k) throw new Error(`frame(${i}) after ${k}`); k++; return s.runFrames(1) === 1; } });
    check('any object with holds(); frame(n) runs each frame, told how many ran before it', r2.reason === 'met' && r2.frames === 4 && k === 4, J([r2, k]));
  }

  // ---- pc: its own breakpoint ----
  {
    const s = booted(Emu.Session, 5), d = s.debug;
    const r = await s.runUntil(pc(s, NOKEY), { frames: 10 });
    check('pc: met at the instruction, its own breakpoint resumed and removed', r.reason === 'met' && s.shownMachine.cpu.pc === NOKEY && !d.stopped && !d.breakpoints().includes(NOKEY), J([r, d.breakpoints(), d.stopped]));
    const s2 = booted(Emu.Session, 5), d2 = s2.debug;
    d2.addBreakpoint(NOKEY);
    const r2 = await s2.runUntil(pc(s2, NOKEY), { frames: 10 });
    check('pc: a breakpoint the Debugger already had there stays after', r2.reason === 'met' && d2.breakpoints().includes(NOKEY) && !d2.stopped, J([r2, d2.breakpoints()]));
    const s3 = booted(Emu.Session, 5), d3 = s3.debug;
    let thrown = null;
    try { await s3.runUntil(pc(s3, 0x0000), { frames: 10, interrupt: (i) => { if (i === 2) throw new Error('cancelled'); } }); } catch (e) { thrown = e; }
    check('pc: a run that throws (a cancelled call) still removes its own breakpoint', thrown && thrown.message === 'cancelled' && !d3.breakpoints().includes(0x0000), J(d3.breakpoints()));
    const r4 = await booted(Emu.Session, 5).runUntil(pc(s, 0x0000), { frames: 6 });
    check('pc: an address never reached runs out its budget', r4.reason === 'budget' && r4.frames === 6, J(r4));
  }

  // ---- stopped: a stop that is not the run's own ----
  {
    const stoppedRun = async (opts = () => ({})) => {
      const s = booted(Emu.Session, 5), d = s.debug;
      d.addBreakpoint(NOKEY);   // the person's: hit once a field, before the counter can reach its value
      const f = s.shownMachine.frameCount, r = await s.runUntil(mem(s, (s.readByte(FRAME) + 100) & 0xFF), Object.assign({ frames: 50 }, opts(d)));
      return { r, s, d, ran: s.shownMachine.frameCount - f };
    };
    const a = await stoppedRun();
    check('stopped: someone else\'s breakpoint ends the run, the machine stays stopped there, the frame it stopped in is not counted', a.r.reason === 'stopped' && a.d.stopped && a.s.shownMachine.cpu.pc === NOKEY && a.r.frames === a.ran && a.d.breakpoints().includes(NOKEY), J([a.r, a.ran]));
    const b = await stoppedRun(() => ({ partial: true }));
    check('partial: the frame the stop ended part way counts', b.r.reason === 'stopped' && b.r.frames === a.r.frames + 1 && b.d.stopped, J([a.r, b.r]));
    const again = await b.s.runUntil(mem(b.s, 0), { frames: 50, partial: true });
    check('partial: stopped at the start, the run ends there with no frame run', again.reason === 'stopped' && again.frames === 0, J(again));
    const c = await stoppedRun(() => ({ stopped: () => 'mine' }));
    check('stopped(): its reason ends the run', c.r.reason === 'mine' && c.d.stopped, J(c.r));
    let resumed = 0;
    const e = await stoppedRun((d) => ({ frames: 150, stopped: () => { resumed++; d.removeBreakpoint(NOKEY); d.resume(); return null; } }));
    check('stopped(): nothing goes on running (the run then meets its condition)', e.r.reason === 'met' && resumed === 1, J([e.r, resumed]));
    let thrown = null;
    try { await stoppedRun(() => ({ stopped: () => { throw new Error('machine-stopped'); } })); } catch (x) { thrown = x; }
    check('stopped(): it may throw (the MCP server\'s machine-stopped)', thrown && thrown.message === 'machine-stopped');
  }
  // ---- interrupt ----
  {
    const s = booted(Emu.Session, 5);
    const r = await s.runUntil(mem(s, (s.readByte(FRAME) + 100) & 0xFF), { frames: 50, interrupt: (i) => (i === 3 ? 'wall' : null) });
    check('interrupt(): its reason ends the run before the next frame', r.reason === 'wall' && r.frames === 3, J(r));
  }

  // ---- the command line and the MCP server: the same condition, the same frame ----
  {
    const cli = (file, args, pre = null) => {
      const r = spawnSync(process.execPath, [...(pre ? ['-r', pre] : []), file, '--json', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 });
      let json = null; try { json = JSON.parse(r.stdout); } catch (e) { /* none */ }
      return { code: r.status, json, calls: (/runUntil calls: (\d+)/.exec(r.stderr) || [])[1] };
    };
    const step = (r, name) => (r.json && r.json.steps ? r.json.steps.find((x) => x.step === name) : null);
    const mcp = async (create, waits) => {
      const tb = create(M.nodeHost({ mediaRoot: TMP, roms: [] }));
      const id = { machine_id: (await tb.call('boot', { model: 'dragon64', roms: false })).data.machine.machine_id };
      await tb.call('assemble_and_load', Object.assign({ source: SOURCE }, id));
      await tb.call('run', Object.assign({ target: '$3000' }, id));
      await tb.call('run_frames', Object.assign({ frames: 150 }, id));
      const out = [];
      for (const until of waits) out.push(await tb.call('run_frames', Object.assign({ frames: 100, until }, id)));
      return out;
    };
    const CLI = path.join(ROOT, 'cli', 'cloadm.js');
    const args = ['-m', 'dragon64', '--asm', GUEST, '--frames', '150', '--timeout', '2', '--wait-for', 'mem:0x3100=200', '--wait-for', 'pc:NOKEY'];
    const c = cli(CLI, args), w = c.json && c.json.steps.filter((x) => x.step === 'wait-for');
    const [mm, mp] = await mcp(LT.createLocalToolbox, [{ address: '$3100', value: 200 }, { pc: 'NOKEY' }]);
    check('the CLI and the MCP server stop on the same condition at the same frame (mem:0x3100=200 after 150 frames, then pc:NOKEY)',
      c.code === 0 && w && w.length === 2 && mm.ok && mp.ok && mm.data.status === 'met' && mp.data.status === 'met'
      && w[0].frames === mm.data.frames_run && w[1].frames === mp.data.frames_run && c.json.machine.pc === mp.data.machine.pc,
      J([w, mm.data && [mm.data.frames_run, mm.data.machine.frame], mp.data && [mp.data.frames_run, mp.data.machine.frame, mp.data.machine.pc], c.json && c.json.machine]));

    // the route: both callers go through Session.runUntil (a spy on its prototype; the CLI's through a preload)
    const SESSION = path.join(ROOT, 'js', 'session.js');
    const PRE = path.join(TMP, 'spy.js');
    fs.writeFileSync(PRE, `const { Session } = require(${J(SESSION)}); const f = Session.prototype.runUntil; let k = 0;
Session.prototype.runUntil = function (...a) { k++; return f.apply(this, a); };
process.on('exit', () => process.stderr.write('runUntil calls: ' + k + '\\n'));\n`);
    const { Session } = await import(url.pathToFileURL(SESSION).href);
    const real = Session.prototype.runUntil;
    let calls = 0;
    Session.prototype.runUntil = function (...a) { calls++; return real.apply(this, a); };
    const routeCli = (file) => cli(file, ['-m', 'dragon64', '--asm', GUEST, '--frames', '5', '--wait-for', 'mem:0x3100=10', '--hold', 'SPACE:until=mem:0x3100=20'], PRE);
    const rc = routeCli(CLI);
    check('the CLI\'s --wait-for and --hold until= go through Session.runUntil', rc.code === 0 && +rc.calls === 2, J([rc.code, rc.calls]));
    const routeMcp = async (create) => {
      calls = 0;
      const tb = create(M.nodeHost({ mediaRoot: TMP, roms: [] }));
      const id = { machine_id: (await tb.call('boot', { model: 'dragon64', roms: false })).data.machine.machine_id };
      await tb.call('assemble_and_load', Object.assign({ source: SOURCE }, id));
      await tb.call('run', Object.assign({ target: '$3000' }, id));
      const a = calls, r = await tb.call('run_frames', Object.assign({ frames: 30, until: { address: '$3100', value: 10 } }, id));
      const b = calls, h = await tb.call('hold', Object.assign({ keys: ['SPACE'], until: { address: '$3100', value: 20 } }, id));
      return { ok: r.ok && h.ok && r.data.status === 'met' && h.data.status === 'met', run: b - a, hold: calls - b };
    };
    const rm = await routeMcp(LT.createLocalToolbox);
    check('the MCP server\'s run_frames and hold go through Session.runUntil', rm.ok && rm.run >= 1 && rm.hold >= 1, J(rm));

    // ---- the mutants ----
    // a budget counted from power-on
    const SM = mutantModule(TMP, 'js/session.js', 'let n = 0;   // the frames THIS run has run', 'let n = this.shownMachine.frameCount;   // mutant');
    check('mutant (the budget from power-on) is in Session.runUntil\'s source', !!SM);
    if (SM) {
      const MS = (await import(url.pathToFileURL(SM).href)).Session;
      check('mutant: a budget counted from power-on fails the budget checks', (await budgetChecks(MS)).length > 0);
    }
    // each caller with a loop of its own: Session.runUntil's own code, copied into the caller (it behaves the same)
    const copy = `(async function ${real.toString().replace(/^async runUntil/, 'ownLoop')})`;
    const CM = mutantCli(TMP, 'await s.runUntil(c, {', `await ${copy}.call(s, c, {`);
    check('mutant (the CLI with its own loop) is in the CLI\'s source', !!CM);
    if (CM) {
      const r = routeCli(CM);
      check('mutant: the CLI\'s own loop runs as before, and the route check catches it', r.code === 0 && +r.calls === 0, J([r.code, r.calls]));
    }
    const TM = mutantModule(TMP, 'js/mcp/tools.js', 'return s.runUntil(cond, {', `return ${copy}.call(s, cond, {`);
    check('mutant (the MCP server with its own loop) is in its source', !!TM);
    if (TM) {
      const { createToolbox } = await import(url.pathToFileURL(TM).href);
      const r = await routeMcp((h) => createToolbox(h));
      check('mutant: the MCP server\'s own loop runs as before, and the route check catches it', r.ok && r.run === 0 && r.hold === 0, J(r));
    }
    Session.prototype.runUntil = real;
  }

  // ---- the MCP server's hooks, pinned: the wall-time limit and the progress it reports ----
  // A host whose clock ticks once a read (nodeHost's now) and a wallMs of 37: every read of the clock is one frame's
  // check, so the limit ends a run after exactly 37 frames, "time limit"; progress every 50 frames, of the budget.
  {
    const SRC_TOOLS = path.join(ROOT, 'js', 'mcp', 'tools.js');
    const mcpHooks = async (createToolbox) => {
      const out = {};
      const machine = async (opts, host = {}) => {
        const tb = createToolbox(M.nodeHost(Object.assign({ mediaRoot: TMP, roms: [] }, host)), opts);
        const id = { machine_id: (await tb.call('boot', { model: 'dragon64', roms: false })).data.machine.machine_id };
        await tb.call('assemble_and_load', Object.assign({ source: SOURCE }, id));
        await tb.call('run', Object.assign({ target: '$3000' }, id));
        return { tb, id };
      };
      let tick = 0;
      const w = await machine({ wallMs: 37 }, { now: () => tick++ });
      const res = (r) => (r.ok ? [r.data.status, r.data.frames_run, r.data.stopped_by] : [r.error.code]);
      out.mem = res(await w.tb.call('run_frames', Object.assign({ frames: 400, until: { address: '$3100', value: 255 } }, w.id)));
      out.pc = res(await w.tb.call('run_frames', Object.assign({ frames: 400, until: { pc: '$0000' } }, w.id)));
      out.hold = res(await w.tb.call('hold', Object.assign({ keys: ['SPACE'], frames: 400, until: { pc: '$0000' } }, w.id)));
      tick = 0;
      const p100 = [], w2 = await machine({ wallMs: 100 }, { now: () => tick++ });
      out.p100 = [res(await w2.tb.call('run_frames', Object.assign({ frames: 400, until: { pc: '$0000' } }, w2.id), { progress: (a, b) => p100.push([a, b]) })), p100];
      const p160 = [], w3 = await machine({});
      out.p160 = [res(await w3.tb.call('run_frames', Object.assign({ frames: 160 }, w3.id), { progress: (a, b) => p160.push([a, b]) })), p160];
      return out;
    };
    const pinned = (o) => J(o.mem) === J(['not-yet', 37, 'time limit']) && J(o.pc) === J(['not-yet', 37, 'time limit']) && J(o.hold) === J(['not-yet', 37, 'time limit'])
      && J(o.p100) === J([['not-yet', 100, 'time limit'], [[50, 400], [100, 400]]]) && J(o.p160) === J([['done', 160, undefined], [[50, 160], [100, 160], [150, 160]]]);
    const { createToolbox } = await import(url.pathToFileURL(SRC_TOOLS).href);
    const o = await mcpHooks(createToolbox);
    check('MCP wall-time limit: run_frames (mem and pc) and hold stop after exactly 37 frames with stopped_by "time limit"; progress is [[50,400],[100,400]] for a 400-frame run stopped at 100, [[50,160],[100,160],[150,160]] for 160', pinned(o), J(o));
    // the reviewer's mutants: M5, the wall ending the run as 'budget' (stopped_by gone); M3, progress counted before the frame
    const M5 = mutantModule(TMP, 'js/mcp/tools.js', "if (host.now() - t0 > wallMs) return 'wall';", "if (host.now() - t0 > wallMs) return 'budget';");
    const M3 = mutantModule(TMP, 'js/mcp/tools.js', 'if (ran && progress && (n + 1) % 50 === 0) progress(n + 1, frames);', 'if (ran && progress && n % 50 === 0) progress(n, frames);');
    check('mutants M3 and M5 are in js/mcp/tools.js', !!M5 && !!M3);
    for (const [name, file] of [['M5 (the wall returns budget)', M5], ['M3 (progress before the frame)', M3]]) {
      if (!file) continue;
      const mo = await mcpHooks((await import(url.pathToFileURL(file).href)).createToolbox);
      check(`mutant ${name}: the pinned values fail`, !pinned(mo), J(mo));
    }
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fail ? `${fail} FAILED` : `${n}/${n} runUntil checks passed`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL', e.stack); process.exitCode = 1; });
