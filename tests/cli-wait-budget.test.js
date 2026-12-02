// --wait-for's frame budget (cli/cloadm.js waitFor, through Session.runUntil; tests/run-until.test.js drives that directly): the timeout counts from the start of THAT wait, never
// from power-on, so a wait after a long run still gets its whole timeout (a budget counted from power-on had already
// run out there, and a crash that happened in time read as "not reproducible"). The guest is docs/examples/framecount.asm,
// whose byte $3100 counts video fields, so when a condition can hold is known by construction. Its result gives the
// wait's own `frames` and `from` (the machine frame it started at), and a time-out says both. A mutant CLI whose budget
// counts machine frames since power-on must fail.
// Run: node tests/cli-wait-budget.test.js
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-wait-'));
const GUEST = path.join(ROOT, 'docs', 'examples', 'framecount.asm');
const { mutantCli } = require('./mutant-copy.js');
const run = (cli, args) => {
  const r = spawnSync(process.execPath, [cli, '--json', ...args], { encoding: 'utf8' });
  let json = null; try { json = JSON.parse(r.stdout); } catch (e) { json = { unparsable: r.stdout + r.stderr }; }
  return { code: r.status, json };
};
function checks(cli, tag) {
  const bad = [];
  // the counter reaches 200 about 200 frames after power-on; the wait starts at frame 150-odd with a 100-frame budget
  const a = run(cli, ['--asm', GUEST, '--frames', '150', '--timeout', '2', '--wait-for', 'mem:0x3100=200']);
  const w = a.json.steps && a.json.steps.find((s) => s.step === 'wait-for');
  if (!(a.code === 0 && w && w.met && w.frames > 0 && w.frames <= 100 && w.from >= 150 && w.from + w.frames === a.json.machine.frame)) bad.push(`mem wait after 150 frames: ${JSON.stringify([a.code, w, a.json.error && a.json.error.message])}`);
  // a wait after the counter wrapped (its value is reached again), and hold's until=, under the same rule
  const b = run(cli, ['--asm', GUEST, '--frames', '300', '--timeout', '1', '--wait-for', 'mem:0x3100=50']);   // wraps: 300 frames is past 256
  const wb = b.json.steps && b.json.steps.find((s) => s.step === 'wait-for');
  if (!(b.code === 0 && wb && wb.met && wb.frames <= 50)) bad.push(`wait after the counter wrapped: ${JSON.stringify([b.code, wb, b.json.error && b.json.error.message])}`);
  const c = run(cli, ['--asm', GUEST, '--frames', '150', '--timeout', '2', '--hold', 'SPACE:until=mem:0x3101=200']);
  const h = c.json.steps && c.json.steps.find((s) => s.step === 'hold');
  if (!(c.code === 0 && h && h.met && h.frames <= 100)) bad.push(`hold until after 150 frames: ${JSON.stringify([c.code, h, c.json.error && c.json.error.message])}`);
  // a wait that cannot hold in its budget times out after exactly its own frames, and says from where
  const d = run(cli, ['--asm', GUEST, '--frames', '150', '--timeout', '0.5', '--wait-for', 'mem:0x3100=250']);
  const m = d.json.error && /timed out after 0\.5 s: (\d+) frames from the wait's start at machine frame (\d+)/.exec(d.json.error.message);
  if (!(d.code === 1 && m && +m[1] === 25 && +m[2] + 25 === d.json.machine.frame)) bad.push(`time-out: ${JSON.stringify([d.code, d.json.error && d.json.error.message, d.json.machine])}`);
  return bad;
}
const real = checks(path.join(ROOT, 'cli', 'cloadm.js'));
check('a wait after a long run gets its whole timeout (mem:, a counter that wrapped, hold until=); its result gives its own frames and the frame it started at; a time-out runs exactly its frames and says so', !real.length, real.join('\n'));
const mutant = mutantCli(TMP, 'await s.runUntil(c, { frames: limit,', 'await s.runUntil(c, { frames: limit - this.m.frameCount,');
check('the mutant (the budget counted from power-on) is in the CLI\'s source', !!mutant);
if (mutant) check('mutant: a budget counted from power-on fails these checks', checks(mutant).length > 0);
fs.rmSync(TMP, { recursive: true, force: true });
console.log(fail ? `${fail} FAILED` : `${n}/${n} wait-budget checks passed`);
process.exitCode = fail ? 1 : 0;
