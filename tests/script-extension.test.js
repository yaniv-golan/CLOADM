// .cloadm is a snapshot's name and nothing else; a command-line script of steps is a .cloadmscript file. --script
// refuses a snapshot, whether it is named .cloadm or holds one under another name, with exit 3 (bad-media) and what to
// do instead (--load-snapshot), and runs a .cloadmscript as before. Every .cloadm file in the repository holds a
// snapshot (no script is left under the old name), and the docs' and AGENTS.md's script commands name .cloadmscript.
// Run: node tests/script-extension.test.js
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync, execFileSync } = require('child_process');
const Emu = require('./load')();

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'cli', 'cloadm.js');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-script-ext-'));
const cli = (args) => { const r = spawnSync(process.execPath, [CLI, ...args], { cwd: ROOT, encoding: 'utf8' }); let json = null; try { json = JSON.parse(r.stdout); } catch (e) { /* text */ } return { code: r.status, out: r.stdout, err: r.stderr, json }; };

(async () => {
  const snap = path.join(ROOT, 'tests', 'fixtures', 'dragon32-v042.cloadm');
  // a snapshot named .cloadm
  const a = cli(['--json', '--script', snap]);
  check('--script on a .cloadm snapshot: refused, exit 3, bad-media, saying it is a snapshot, to use --load-snapshot, and that scripts are .cloadmscript',
    a.code === 3 && a.json && a.json.error.code === 'bad-media' && /is a CLOADM snapshot, not a script: open it with --load-snapshot /.test(a.json.error.message) && /\.cloadmscript/.test(a.json.error.message), a.out + a.err);
  // the same snapshot under another name: refused by what it holds
  const renamed = path.join(TMP, 'steps.txt');
  fs.copyFileSync(snap, renamed);
  const b = cli(['--script', renamed]);
  check('--script on a snapshot under another name (gzip): refused by what it holds, exit 3', b.code === 3 && /steps\.txt is a CLOADM snapshot, not a script/.test(b.err), b.err);
  const jsonSnap = path.join(TMP, 'plain.json');
  fs.writeFileSync(jsonSnap, '{"format":"cloadm-state","version":1}');
  const c = cli(['--script', jsonSnap]);
  check('--script on an unpacked snapshot (its JSON): refused too', c.code === 3 && /plain\.json is a CLOADM snapshot/.test(c.err), c.err);
  // a pre-release build's snapshot JSON ("cloadm-snapshot", versions up to 19) is a snapshot too
  const pre = path.join(TMP, 'old-build.json');
  fs.writeFileSync(pre, '{"format":"cloadm-snapshot","version":19}');
  const p2 = cli(['--script', pre]);
  check('--script on a pre-release build\'s snapshot JSON (cloadm-snapshot): refused too, exit 3', p2.code === 3 && /old-build\.json is a CLOADM snapshot/.test(p2.err), p2.err);
  // a text file named .cloadm is refused by its name: the extension is the snapshot's
  const textNamed = path.join(TMP, 'old.cloadm');
  fs.writeFileSync(textNamed, 'machine coco\nframes 1\n');
  const d = cli(['--script', textNamed]);
  check('--script on a script still named .cloadm: refused by its name (no alias for the old name)', d.code === 3 && /old\.cloadm is a CLOADM snapshot, not a script/.test(d.err), d.err);
  // a .cloadmscript runs
  const good = path.join(TMP, 'ok.cloadmscript');
  fs.writeFileSync(good, 'machine coco\nframes 1\ninfo\n');
  const e = cli(['--json', '--script', good]);
  check('--script on a .cloadmscript runs', e.code === 0 && e.json && e.json.ok === true, e.out + e.err);

  // every .cloadm the repository holds is a snapshot (by what it holds): no script is left under the old name
  const files = execFileSync('git', ['ls-files', '*.cloadm', '*.cloadmscript'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  const notSnap = [];
  for (const f of files.filter((x) => x.endsWith('.cloadm'))) if (!(await Emu.holdsSnapshot(new Uint8Array(fs.readFileSync(path.join(ROOT, f)))))) notSnap.push(f);
  check('every committed .cloadm file holds a snapshot', files.some((f) => f.endsWith('.cloadm')) && notSnap.length === 0, notSnap.join(', '));
  check('the starter game\'s play script is examples/starter-game/catch.cloadmscript', files.includes('examples/starter-game/catch.cloadmscript') && !files.includes('examples/starter-game/catch.cloadm'));
  // the commands people copy name .cloadmscript for scripts
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const scriptCmds = ['AGENTS.md', 'docs/automation.md', 'docs/game-development.md', 'docs/development.md', 'README.md']
    .flatMap((f) => read(f).split('\n').filter((l) => /--script\s+\S+/.test(l)).map((l) => [f, /--script\s+(\S+)/.exec(l)[1]]));
  const wrong = scriptCmds.filter(([, arg]) => { const a = arg.replace(/[`'"]/g, ''); return !/\.cloadmscript$/.test(a) && a !== 'FILE'; });
  check('every --script command in the docs and AGENTS.md names a .cloadmscript file', scriptCmds.length >= 4 && wrong.length === 0, JSON.stringify(wrong));
  const help = cli(['--help']).out;
  check('--help says a script is a .cloadmscript', /--script FILE\s+read steps from FILE \(a \.cloadmscript\)/.test(help));

  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(`\n${n - fail}/${n} passed`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL', e.stack); process.exitCode = 1; });
