// Run: node tests/mcp-state.test.js
//
// The MCP server's machine state and the edges an audit found:
//  - ROMs from a ZIP: --roms x.zip and add_roms read the ZIP's ROMs (one reader, romFilesFrom); a ROM pack too;
//  - a restored snapshot's watchpoints are the agent's (set_watchpoints [] clears them, run_frames is not stopped for
//    good), its breakpoints are cleared; boot, switch_machine and a restore start without the agent's debugging state;
//    machine_info says what the agent has set;
//  - the agent's own stop: type_text, hold, press_break and run continue from it, as run_frames does; type_text and
//    hold stopped by the agent's watchpoint say status "stopped" with the stop, not time-limit;
//  - one code for a file a tool does not take (bad-media), a missing folder said, an unknown tool named;
//  - add_roms counts only the files that are ROMs; hold's keys and description agree with its code;
//  - memory copies are the Session's: memory_diff and --diff-ram keep them across a restore or --load-snapshot on the
//    same model and config, and drop them on another model or config.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const Emu = require('./load')();
const M = require('../cli/mcp.js'), LT = require('../js/mcp/local-tools.js'), { framePng } = require('../cli/cloadm.js');

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const J = JSON.stringify;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-mcp-state-'));
const at = (f) => path.join(TMP, f);
const cli = (args) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }); let json = null; try { json = JSON.parse(r.stdout); } catch (e) { /* none */ } return { code: r.status, json }; };

// stand-in ROMs: our own bytes under the names and sizes a model's ROMs have (no real ROM anywhere)
const OURS = new Uint8Array(fs.readFileSync(path.join(ROOT, 'examples/liza.bin')));
const standIn = (size, seed) => Uint8Array.from({ length: size }, (_, i) => OURS[(i * 5 + seed) % OURS.length] ^ (i >> 8) & 0xFF);
const cocoRoms = Emu.profiles.coco.roms.filter((r) => r.required).map((r, k) => ({ name: r.files[0], data: standIn(r.size || 0x2000, 7 + k * 13) }));

(async () => {
  const host = M.nodeHost({ mediaRoot: TMP, roms: [], png: framePng });
  const tb = LT.createLocalToolbox(host);
  const boot = async (opts = {}) => { const b = await tb.call('boot', Object.assign({ model: 'coco', roms: false }, opts)); return { machine_id: b.data.machine.machine_id }; };

  // ---------------- ROMs from a ZIP ----------------
  {
    fs.writeFileSync(at('roms.zip'), Emu.writeZip(cocoRoms));
    const c = cli(['-m', 'coco', '--roms', at('roms.zip'), '--info']);
    check('--roms with a ZIP of ROMs: the CoCo boots with them (it read none before)', c.code === 0 && c.json.machine.roms === true, J(c.json && (c.json.error || c.json.machine)));
    const files = Emu.romFilesFrom([{ name: 'roms.zip', bytes: new Uint8Array(fs.readFileSync(at('roms.zip'))) }], Emu.romOwners());
    check('romFilesFrom: the ZIP\'s files, by name and bytes, nothing skipped', files.files.length === cocoRoms.length && files.files[0].name === cocoRoms[0].name && J(Array.from(files.files[0].bytes.slice(0, 8))) === J(Array.from(cocoRoms[0].data.slice(0, 8))) && !files.skipped.length, J(files.skipped));
    const bad = Emu.romFilesFrom([{ name: 'x.zip', bytes: Uint8Array.from([0x50, 0x4B, 0x03, 0x04, 1, 2, 3]) }], Emu.romOwners());
    check('romFilesFrom: a ZIP it cannot read is skipped, saying so', !bad.files.length && bad.skipped.length === 1 && /not a ZIP CLOADM can read/.test(bad.skipped[0].detail), J(bad));
  }

  // ---------------- a restored snapshot's debugging state ----------------
  {
    const D = await boot();
    await tb.call('assemble_and_run', Object.assign({ source: ' ORG $3000\nGO ORCC #$50\nL INC $3100\n BRA L\n END GO\n' }, D));
    await tb.call('set_watchpoints', Object.assign({ watchpoints: [{ start: '$3100', access: 'write' }] }, D));
    const saved = await tb.call('save_snapshot', Object.assign({ path: 'w.cloadm' }, D));
    const restored = await tb.call('restore_snapshot', Object.assign({ path: 'w.cloadm' }, D));
    const hit = await tb.call('run_frames', Object.assign({ frames: 2 }, D));
    const info = await tb.call('machine_info', D);
    const cleared = await tb.call('set_watchpoints', Object.assign({ watchpoints: [] }, D));
    const runs = await tb.call('run_frames', Object.assign({ frames: 2 }, D)), again = await tb.call('run_frames', Object.assign({ frames: 2 }, D));
    check('a restored snapshot\'s watchpoint is the agent\'s: it stops run_frames as "stopped", set_watchpoints [] clears it, and the machine runs on',
      saved.ok && restored.ok && restored.data.debug && restored.data.debug.watchpoints_kept === 1 && hit.ok && hit.data.status === 'stopped' && cleared.ok && runs.ok && again.ok && again.data.frames_run === 2,
      J([restored.data && restored.data.debug, hit.data && hit.data.status, hit.error, runs.error, again.error]));
    check('machine_info says what the agent has set (debug: its watchpoints, stop conditions, its own stop)', info.ok && info.data.debug && info.data.debug.watchpoints.length === 1 && info.data.debug.watchpoints[0].start === '$3100' && info.data.debug.stopped_here === true, J(info.data && info.data.debug));
    // a snapshot with a breakpoint in it (as the page saves one): cleared on restore, said
    const s = new Emu.Session({ welcomeMenu: false });
    s.switchMachine('coco', {}, { menu: false });
    s.runAssembled(Emu.assemble(' ORG $3000\nGO ORCC #$50\nL INC $3100\n BRA L\n END GO\n', '6809'));
    s.debug.addBreakpoint(0x3002);
    fs.writeFileSync(at('bp.cloadm'), (await s.snapshotFile(new Date(0))).bytes);
    const r2 = await tb.call('restore_snapshot', Object.assign({ path: 'bp.cloadm' }, D));
    const run2 = await tb.call('run_frames', Object.assign({ frames: 3 }, D));
    check('a snapshot that holds a breakpoint: cleared on restore (said), so run_frames runs', r2.ok && J(r2.data.debug && r2.data.debug.breakpoints_cleared) === J(['$3002']) && run2.ok && run2.data.frames_run === 3, J([r2.data && r2.data.debug, r2.error, run2.error]));
    const sw = await tb.call('switch_machine', Object.assign({ model: 'dragon64', roms: false }, D)), i2 = await tb.call('machine_info', D), mem = await tb.call('memory_diff', Object.assign({ against: 'x' }, D));
    check('switch_machine starts without the agent\'s debugging state: no debug in machine_info, no memory copies', sw.ok && i2.ok && !i2.data.debug && !mem.ok && /none saved yet/.test(mem.error.detail), J([i2.data && i2.data.debug, mem.error]));
  }

  // ---------------- memory copies are the Session's: kept across a restore on the same model, dropped on another ----------------
  {
    const D = await boot();
    await tb.call('assemble_and_run', Object.assign({ source: ' ORG $3000\nGO ORCC #$50\nL INC $3100\n BRA L\n END GO\n' }, D));
    await tb.call('save_snapshot', Object.assign({ path: 'mem.cloadm' }, D));
    await tb.call('run_frames', Object.assign({ frames: 1 }, D));
    const saved = await tb.call('memory_diff', Object.assign({ save: 'before' }, D));
    const back = await tb.call('restore_snapshot', Object.assign({ path: 'mem.cloadm' }, D));
    const d = await tb.call('memory_diff', Object.assign({ against: 'before' }, D));
    check('memory_diff after restore_snapshot on the same model: the copy saved before the restore is still there and compares (the restored $3100 differs)',
      saved.ok && back.ok && d.ok && d.data.changed >= 1 && d.data.ranges.some((r) => r.start === '$3100'), J(d.ok ? d.data : d.error));
    // a snapshot of another model (a Dragon 64), restored into this machine_id: another machine, so the copies go
    const s = new Emu.Session({ welcomeMenu: false });
    s.switchMachine('dragon64', {}, { menu: false });
    fs.writeFileSync(at('d64.cloadm'), (await s.snapshotFile(new Date(0))).bytes);
    const other = await tb.call('restore_snapshot', Object.assign({ path: 'd64.cloadm' }, D));
    const gone = await tb.call('memory_diff', Object.assign({ against: 'before' }, D));
    check('restore_snapshot of another model drops the memory copies (two different machines are never compared)', other.ok && !gone.ok && /no memory copy "before" \(none saved yet\)/.test(gone.error.detail), J(gone.error));
    // the same model with another config (the 6309): another machine too
    await tb.call('memory_diff', Object.assign({ save: 'd64' }, D));
    const sw = await tb.call('switch_machine', Object.assign({ model: 'dragon64', options: { cpu: '6309' }, roms: false }, D));
    const gone2 = await tb.call('memory_diff', Object.assign({ against: 'd64' }, D));
    check('switch_machine to the same model with another config drops the memory copies', sw.ok && !gone2.ok && /none saved yet/.test(gone2.error.detail), J([sw.error, gone2.error]));
  }

  // ---------------- the Session: kept on the same model and config, dropped on a switch (and not back again) ----------------
  {
    const s = new Emu.Session({ welcomeMenu: false });
    s.switchMachine('dragon64', {}, { menu: false });
    s.saveRam('a');
    const snap = await s.readSnapshot((await s.snapshotFile(new Date(0))).bytes);
    s.openSnapshot(snap);
    let kept = { changed: null };
    try { kept = s.diffRam('a'); } catch (e) { kept = { changed: e.message }; }
    s.switchMachine('coco', {}, { menu: false });
    s.switchMachine('dragon64', {}, { menu: false });
    let err = null;
    try { s.diffRam('a'); } catch (e) { err = e; }
    check('Session.saveRam: kept across openSnapshot on the same model; a switch to another model drops it, even after switching back',
      kept.changed === 0 && err instanceof Emu.MemoryCopyError && /none saved yet/.test(err.message), J([kept.changed, err && err.message]));
    s.saveRam('b');
    s.switchMachine('dragon64', { cpu: '6309' }, { menu: false });
    let err2 = null;
    try { s.diffRam('b'); } catch (e) { err2 = e; }
    check('Session.saveRam: a switch to the same model with another config (the 6309) drops it', err2 instanceof Emu.MemoryCopyError && /none saved yet/.test(err2.message), J(err2 && err2.message));
  }

  // ---------------- the command line: --save-ram, then --load-snapshot, then --diff-ram ----------------
  {
    const made = cli(['-m', 'dragon64', '--frames', '5', '--save-snapshot', at('a.cloadm')]);
    const c = cli(['-m', 'dragon64', '--frames', '5', '--save-ram', 'before', '--load-snapshot', at('a.cloadm'), '--diff-ram', 'before']);
    const st = c.json && (c.json.steps || []).find((x) => x.step === 'diff-ram');
    check('--save-ram before, --load-snapshot (same model), --diff-ram before: compares ("0 byte(s) changed"), not "no memory copy"',
      made.code === 0 && c.code === 0 && st && st.changed === 0, J(c.json && (c.json.error || st)));
    const o = cli(['-m', 'coco', '--frames', '5', '--save-ram', 'before', '--load-snapshot', at('a.cloadm'), '--diff-ram', 'before']);
    check('--load-snapshot of another model drops the copy: --diff-ram says there is none', o.code === 2 && /no memory copy "before"/.test(o.json && o.json.error && o.json.error.message), J([o.code, o.json && o.json.error]));
  }

  // ---------------- the agent's own stop, during typing and holding, and after ----------------
  {
    const D = await boot();
    await tb.call('load', Object.assign({ path: 'examples/liza.json' }, D));
    await tb.call('run_frames', Object.assign({ frames: 60 }, D));
    await tb.call('set_watchpoints', Object.assign({ watchpoints: [{ start: '$0400', end: '$05FF', access: 'write' }] }, D));
    const typed = await tb.call('type_text', Object.assign({ text: 'I AM SAD\n' }, D));
    check('type_text stopped by the agent\'s own watchpoint: status "stopped" with the stop and how far it typed, not time-limit',
      typed.ok && typed.data.status === 'stopped' && typed.data.stop && typed.data.stop.kind === 'watchpoint' && /of \d+ keys/.test(typed.data.typed || ''), J(typed.ok ? typed.data : typed.error));
    const held = await tb.call('hold', Object.assign({ keys: ['A'], frames: 30 }, D));
    check('hold stopped by the agent\'s own watchpoint: status "stopped" with the stop', held.ok && held.data.status === 'stopped' && held.data.stop && held.data.stop.kind === 'watchpoint', J(held.ok ? held.data : held.error));
    await tb.call('set_watchpoints', Object.assign({ watchpoints: [] }, D));
    const brk = await tb.call('press_break', D), more = await tb.call('type_text', Object.assign({ text: 'X' }, D));
    check('after the agent\'s own stop, press_break and type_text continue from it (no machine-stopped), as run_frames does', [brk, more].every((r) => r.ok || r.error.code !== 'machine-stopped'), J([brk.error, more.error]));
    const nine = await tb.call('hold', Object.assign({ keys: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'] }, D));
    check('hold refuses more keys than its schema\'s maxItems (8)', !nine.ok && nine.error.code === 'bad-argument' && /at most 8 key names/.test(nine.error.detail), J(nine.error));
    const desc = tb.tools().find((t) => t.name === 'hold').description;
    check('hold\'s description says the stick is put back as it was (as the code does), not centred', /put the stick back as it was/.test(desc) && !/centre the stick/.test(desc));
  }

  // ---------------- a file a tool does not take; a missing folder; an unknown tool ----------------
  {
    const D = await boot();
    fs.writeFileSync(at('t.txt'), 'hi');
    fs.writeFileSync(at('t.cloadm'), 'hi');   // (restore_snapshot takes only a snapshot's name: one that holds none)
    const codes = {};
    for (const t of ['load', 'insert_disk', 'insert_tape', 'restore_snapshot']) codes[t] = (await tb.call(t, Object.assign({ path: t === 'restore_snapshot' ? 't.cloadm' : 't.txt' }, D))).error;
    check('load, insert_disk, insert_tape and restore_snapshot all answer bad-media for a file they do not take, with one remedy naming what each takes',
      Object.values(codes).every((e) => e && e.code === 'bad-media' && /insert_tape tapes \(\.cas, \.wav\); insert_disk disk images/.test(e.remedy)), J(codes));
    const nf = await tb.call('save_snapshot', Object.assign({ path: 'nofolder/x.cloadm' }, D));
    check('save_snapshot into a folder that is not there says the folder does not exist', !nf.ok && nf.error.code === 'cannot-write' && /the folder nofolder does not exist in the media root/.test(nf.error.detail), J(nf.error));
    const un = await tb.call('no_such_tool', {});
    check('an unknown tool: unknown-tool, naming the tools there are', !un.ok && un.error.code === 'unknown-tool' && /the tools are list_models, list_machines, boot/.test(un.error.detail), J(un.error));
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  process.exitCode = fail ? 1 : 0;
  console.log(fail ? `\n${fail} FAILED` : '\nall mcp-state checks passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
