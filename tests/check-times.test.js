// Run: node tests/check-times.test.js
//
// tools/check-times.js times each check of a suite. Two things must hold: it works when the suite DEFINES `check`
// and when it IMPORTS it (the state suites import it from state-common.js), and it leaves no copy behind.
//
// It is exercised on tiny fixture suites under tests/fixture-check-times (a few milliseconds each), never on a real suite:
// a test that spent 20 s proving a timing tool reports timings would be its own problem.
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log('ok   ', name, detail); };

// The tool makes its work copy under os.tmpdir(), and this suite requires it to clean that copy up. Counting every
// `cloadm-check-times-*` entry in the SHARED tmpdir was wrong: a concurrent run of this suite or of the tool leaves
// such an entry there for a moment, and the check flipped red although this run had cleaned up after itself
// (measured: planting a `cloadm-check-times-foreignRACE` directory while the tool ran gave "1 left").
// So every child gets a tmpdir OF ITS OWN, and the check counts that directory alone. Chosen over counting our own
// directory by name in the shared tmpdir: the requirement is "the tool left nothing behind", and a private tmpdir
// makes that a statement about one empty directory rather than about a name no other process happens to hold - it
// stays true whatever else is running, and whatever a future tool leaves under the same prefix.
const ownTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-check-times-run-'));
const leftovers = () => fs.readdirSync(ownTmp).filter((d) => d.startsWith('cloadm-check-times-'));

const runs = [];   // every run's report, so the work dir it used can be required below
const run = (suite) => {
  const r = cp.spawnSync(process.execPath, [path.join('tools', 'check-times.js'), '--times', suite], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20, env: { ...process.env, TMPDIR: ownTmp } });
  let json = null;
  try { json = JSON.parse((r.stdout || '').trim()); } catch (e) { /* not JSON */ }
  const out = { code: r.status, json, err: (r.stderr || '').trim(), work: json && json.work };
  runs.push(out);
  return out;
};

// a suite that defines its own check
{
  const r = run('tests/fixture-check-times-defines.test.js');
  check('a suite that DEFINES check is timed', r.code === 0 && r.json && r.json.checks.length === 3, r.code === 0 ? JSON.stringify(r.json && r.json.checks.map((c) => c.name)) : r.err);
  check('its checks are named, with a ms and a share each', !!(r.json && r.json.checks.every((c) => typeof c.name === 'string' && c.ms >= 0 && c.share >= 0 && c.share <= 1)));
  check('the shares add up to 1 (every millisecond is charged to a check)', !!(r.json && Math.abs(r.json.checks.reduce((a, c) => a + c.share, 0) - 1) < 1e-9),
    r.json && String(r.json.checks.reduce((a, c) => a + c.share, 0)));
}
// a suite that IMPORTS check from a shared module: the shape the state suites use
{
  const r = run('tests/fixture-check-times-imports.test.js');
  check('a suite that IMPORTS check is timed too (the state suites import it)', r.code === 0 && r.json && r.json.checks.length === 2,
    r.code === 0 ? JSON.stringify(r.json && r.json.checks.map((c) => c.name)) : r.err);
}
// a suite with neither shape is refused rather than silently reported as 0 checks
{
  const r = run('tests/fixture-check-times-nocheck.test.js');
  check('a suite with no check() shape is refused (exit 2), not reported as 0 checks', r.code === 2 && /not found/.test(r.err), `exit ${r.code} ${r.err.split('\n')[0]}`);
}
// no copy left behind
//
// The whole file runs inside a try/finally so ownTmp is removed on every way out, a throw in any check included: it
// is this RUN's private temp directory, and leaving it behind would be the very thing being tested for.
try {
check('no copy is left in the temp directory after any of those runs', leftovers().length === 0, `${leftovers().length} left: ${leftovers().join(', ')}`);
// And the no-leftover check must not be vacuous: the tool has to have used ownTmp at all. tools/check-times.js
// reports `work`, the directory it made its copy in, so this is the tool's own answer rather than an inference: every
// run must have worked inside ownTmp. If the tool stopped honouring TMPDIR, every copy would go to the shared tmpdir,
// ownTmp would be empty for the wrong reason, and "nothing left in ownTmp" would be true and meaningless.
{
  // The refused fixture (a suite with no check() shape) exits 2 BEFORE it makes a copy, so it has no work dir by
  // design; every run that produced a timing has one. Both halves are required, so an exit-0 run that quietly lost
  // its work dir cannot hide behind the refusal.
  const ok = runs.filter((r) => r.code === 0), refused = runs.filter((r) => r.code !== 0);
  check('every run that timed a suite worked in this run\'s private tmpdir (an empty ownTmp is not evidence otherwise)',
    ok.length > 0 && ok.every((r) => typeof r.work === 'string' && r.work.startsWith(ownTmp + path.sep)),
    `${ok.filter((r) => r.work).length} of ${ok.length} timed runs reported a work dir; ${JSON.stringify(ok.map((r) => r.work).slice(0, 2))}`);
  check('...and the run that refused a suite with no check() reported no work dir (it never made a copy)',
    refused.length > 0 && refused.every((r) => r.code === 2 && !r.work), JSON.stringify(refused.map((r) => ({ code: r.code, work: r.work }))));

  // And a direct check of the mechanism the rest rests on: the tool's copy goes where TMPDIR says. The tool is run
  // against a tiny repo of our own (it copies whatever --repo names), with TMPDIR pointed at a second private
  // directory that no other process knows about - so if the copy lands anywhere else, it lands somewhere no run of
  // this suite could explain. This is what a tool that started ignoring TMPDIR (or a spawn that stopped passing it)
  // would fail; reported `work` is the tool's own answer, not the parent's guess.
  const otherTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-check-times-elsewhere-'));
  try {
    const tiny = path.join(otherTmp, 'tiny-repo');
    fs.mkdirSync(path.join(tiny, 'tests'), { recursive: true });
    fs.writeFileSync(path.join(tiny, 'tests', 'tiny.test.js'),
      "const check = (name, cond, detail = '') => { if (!cond) process.exitCode = 1; };\ncheck('tiny', true);\n");
    const p = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'check-times.js'), '--times', 'tests/tiny.test.js', '--repo', tiny],
      { cwd: ROOT, encoding: 'utf8', maxBuffer: 8 << 20, env: { ...process.env, TMPDIR: otherTmp } });
    let said = null; try { said = JSON.parse((p.stdout || '').trim()); } catch (e) { /* not JSON */ }
    check('the tool makes its copy in the TMPDIR it is given (the mechanism every check here rests on)',
      p.status === 0 && !!said && typeof said.work === 'string' && said.work.startsWith(otherTmp + path.sep),
      `work ${said && said.work}; TMPDIR ${otherTmp}; exit ${p.status}`);
    check('...and the copy it made there is gone when it returns',
      fs.readdirSync(otherTmp).filter((d) => d.startsWith('cloadm-check-times-')).length === 0,
      fs.readdirSync(otherTmp).join(', '));
  } finally {
    try { fs.rmSync(otherTmp, { recursive: true, force: true }); } catch (e) { /* best effort */ }
  }
}
// And the check itself must be able to fail: a copy planted in THIS RUN's tmpdir is what "left behind" looks like,
// and the predicate has to see it. Judged by the same expression the check above uses, so this measures that the
// expression is a real one rather than that the empty directory is empty.
{
  const planted = path.join(ownTmp, 'cloadm-check-times-planted');
  fs.mkdirSync(planted);
  check('...and that check can fail: a copy planted in this run\'s tmpdir is counted',
    leftovers().length === 1 && leftovers()[0] === 'cloadm-check-times-planted', leftovers().join(', '));
  fs.rmSync(planted, { recursive: true, force: true });
}
} finally {
  try { fs.rmSync(ownTmp, { recursive: true, force: true }); } catch (e) { /* best effort */ }
}

console.log(fail ? `\n${fail} FAILED` : '\nall check-times checks passed');
process.exitCode = fail ? 1 : 0;
