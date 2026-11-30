// Run: node tests/snapshot-save.test.js
//
// One rule for writing a snapshot file (Session.checkSnapshotSave), on the command line's --save-snapshot and the MCP
// server's save_snapshot:
//  - the name ends .cloadm: another is refused, exit 2 bad-argument and bad-argument, the same words (a .cloadm-state
//    name says to rename the file), and nothing is written (the command line refuses it as it reads its arguments);
//  - a file of that name that is there and is no snapshot is not replaced: exit 3 cannot-write and cannot-write, the
//    same words, the file as it was;
//  - a snapshot already there is replaced, on both;
//  - the case rule, one for writing and telling files apart (hasSnapshotName): .cloadm in any letter case.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const Emu = require('./load')();
const M = require('../cli/mcp.js'), LT = require('../js/mcp/local-tools.js');

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const J = JSON.stringify;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-snapsave-'));
const at = (f) => path.join(TMP, f);
const cli = (args) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }); let json = null; try { json = JSON.parse(r.stdout); } catch (e) { /* none */ } return { code: r.status, json }; };

(async () => {
  const tb = LT.createLocalToolbox(M.nodeHost({ mediaRoot: TMP, roms: [] }));
  const D = { machine_id: (await tb.call('boot', { model: 'dragon64', roms: false })).data.machine.machine_id };

  for (const name of ['x.snap', 'old.cloadm-state']) {
    const c = cli(['--save-snapshot', at(name)]), t = await tb.call('save_snapshot', Object.assign({ path: name }, D));
    // (the one sentence, Emu.snapshotNameError, of the path each was given)
    check(`${name}: exit 2 bad-argument and bad-argument, the same words, nothing written`, c.code === 2 && c.json.error.code === 'bad-argument' && !t.ok && t.error.code === 'bad-argument'
      && c.json.error.message === `--save-snapshot: ${Emu.snapshotNameError(at(name)).replace(/^path: /, '')}` && t.error.detail === Emu.snapshotNameError(name)
      && /a snapshot's name ends \.cloadm/.test(t.error.detail) && !fs.existsSync(at(name)), J([c.json && c.json.error, t.error]));
  }
  // refused when the arguments are read: no step runs, so a --wav before it writes nothing either
  const early = cli(['--wav', at('w.wav'), '--frames', '5', '--save-snapshot', at('w.snap')]);
  check('a bad --save-snapshot name is refused before anything runs: no steps, the --wav before it not written', early.code === 2 && early.json.steps.length === 0 && !fs.existsSync(at('w.wav')) && !fs.existsSync(at('w.snap')), J(early.json && [early.json.error, early.json.steps.length]));
  const stale = await tb.call('save_snapshot', Object.assign({ path: 'old.cloadm-state' }, D));
  check('a .cloadm-state name says to rename the file', /rename the file to end \.cloadm/.test(stale.error.detail), stale.error.detail);

  fs.writeFileSync(at('notes.cloadm'), 'my notes\n');
  const c = cli(['--save-snapshot', at('notes.cloadm')]), t = await tb.call('save_snapshot', Object.assign({ path: 'notes.cloadm' }, D));
  check('a file there that is no snapshot: exit 3 cannot-write and cannot-write, the same words, the file as it was', c.code === 3 && c.json.error.code === 'cannot-write' && !t.ok && t.error.code === 'cannot-write'
    && c.json.error.message === `--save-snapshot: ${at('notes.cloadm')} is there and is not a snapshot; it is not replaced` && t.error.detail === 'notes.cloadm is there and is not a snapshot; it is not replaced'
    && fs.readFileSync(at('notes.cloadm'), 'utf8') === 'my notes\n', J([c.json && c.json.error, t.error]));

  const a = cli(['--frames', '3', '--save-snapshot', at('s.cloadm')]), first = fs.readFileSync(at('s.cloadm'));
  const b = cli(['--frames', '9', '--save-snapshot', at('s.cloadm')]), second = fs.readFileSync(at('s.cloadm'));
  const m1 = await tb.call('save_snapshot', Object.assign({ path: 's.cloadm' }, D)), third = fs.readFileSync(at('s.cloadm'));
  check('a snapshot already there is replaced: by --save-snapshot, then by save_snapshot', a.code === 0 && b.code === 0 && m1.ok && !first.equals(second) && !second.equals(third), J([a.json && a.json.error, b.json && b.json.error, m1.error]));

  // ---- the case rule: one for writing and for telling files apart (hasSnapshotName): .cloadm in any letter case ----
  {
    const c = cli(['--frames', '3', '--save-snapshot', at('UP.CLOADM')]);
    const t = await tb.call('save_snapshot', Object.assign({ path: 'Mixed.CLoadM' }, D));
    const back = await tb.call('restore_snapshot', Object.assign({ path: 'UP.CLOADM' }, D));
    const sc = cli(['--script', at('UP.CLOADM')]);
    check('MID.CLOADM is a snapshot\'s name everywhere: --save-snapshot and save_snapshot write it, restore_snapshot opens it, --script refuses it as a snapshot, and the shared sieve calls it one',
      c.code === 0 && fs.existsSync(at('UP.CLOADM')) && t.ok && back.ok && sc.code === 3 && /is a CLOADM snapshot, not a script/.test(sc.json.error.message)
      && Emu.looksLikeSnapshot('MID.CLOADM', new Uint8Array(0)) && Emu.snapshotNameError('MID.CLOADM') === null && Emu.snapshotNameError('mid.cloadmscript') !== null,
      J([c.json && c.json.error, t.error, back.error, sc.json && sc.json.error]));
    fs.writeFileSync(at('notes.txt'), 'x');
    const nt = cli(['--script', at('notes.txt')]);
    check('--script reads a file of another name and no snapshot\'s bytes as a script (looksLikeSnapshot no)', nt.code === 2 && !/snapshot/.test(nt.json.error.message), J(nt.json && nt.json.error));
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  process.exitCode = fail ? 1 : 0;
  console.log(fail ? `\n${fail} FAILED` : '\nall snapshot-save checks passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
