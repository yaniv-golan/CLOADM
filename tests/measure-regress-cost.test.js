// Run: node tests/measure-regress-cost.test.js
//
// tools/measure-regress-cost.js is the tool tests/regress-shards.js cites for its constants. It lives in tools/ and
// reads tests/regress-hashes.json, so a wrong ROOT makes it die at once with ENOENT - which is exactly what happened
// when it moved and the constant still said __dirname. This runs it and requires it to produce a USEABLE fit, so a
// moved path cannot silently break it again.
//
// A fit is useable only if it HAS points and a positive slope. That is not a detail: with `--limit 2` every trace case
// is the same size, and the fit printed `trace: NaN (n=2)` and `video: NaN (n=0)` - the old check passed on those,
// because it only looked for the words "per instruction" and "per frame". So the cases are CHOSEN here from the
// recorded workloads, SPREAD in cost (six per kind, the heaviest to the lightest), which gives the fit signal at many
// scales. The fit itself is now the median of pairwise slopes (Theil-Sen): one noisy case can no longer drag the
// slope negative, the way least squares let it on a loaded machine (the old check went red on exactly that, on a
// run that raced another worker's browser check). The tool prints each fit's NOISE share and names a machine too
// noisy to trust in its own words - a measurement that cannot trust its machine says so, it never passes silently.
// Each case is timed twice, interleaved, and its fastest run kept (--repeat 2): one pass still went red under load
// ("video slope -2.527"). A fit that is not useable on a machine the tool itself measured as noisy (past half) is a SKIP
// line naming that noise, never a pass; on a quiet machine it is a failure (verdict(), below, with its own cases).
// It is still not a test of the CONSTANTS (those are per-machine); it is a test that the tool reports a real
// measurement rather than an undefined one.
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log('ok   ', name, detail); };

// The tool makes its work copy under os.tmpdir(), and the check at the end requires it to clean the copy up. Counting
// that copy in the SHARED tmpdir was wrong: a concurrent run of this suite, or of the tool itself, leaves a
// `cloadm-regress-cost-*` entry there for a moment and the check flipped red although this run had cleaned up after
// itself (measured: planting a `cloadm-regress-cost-foreignRACE` directory while the tool ran gave "1 left").
// So the child gets a tmpdir OF ITS OWN, and the check counts that directory alone. Chosen over counting our own
// directory in the shared tmpdir by its name: the requirement here is "the tool left nothing behind", and a private
// tmpdir makes that a statement about one empty directory rather than about a name no other process happens to hold -
// it stays true whatever else is running, and whatever a future tool leaves under the same prefix.
// ownTmp is made INSIDE a parent of its own, and the parent is what makes the next check evidence: the tool reports
// where it worked (its `work` field), so a run that stopped honouring TMPDIR would report a directory outside
// parentTmp, and an empty ownTmp would no longer pass quietly for the wrong reason.
const parentTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-regress-cost-parent-'));
const ownTmp = fs.mkdtempSync(path.join(parentTmp, 'cloadm-regress-cost-run-'));
const leftovers = () => fs.readdirSync(ownTmp).filter((d) => d.startsWith('cloadm-regress-cost-'));

// the cases are CHOSEN from tests/regress-hashes.json by their recorded workloads, SPREAD in cost: six
// traces (9.4M instructions down to a few hundred) and six videos (2200 frames down to 80), so the fit has
// signal at many scales - a handful of near-identical costs carries none, and that is how the old fit went
// negative under load. The names are not typed by hand: the suite picks them from the hashes file the tool
// reads, so a renamed case can never silently drop out of the sample (a chosen name that is gone fails the
// run, and the run's own 'measuring N cases' line is asserted to name every one of them).
const hashes = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'regress-hashes.json'), 'utf8'));
const byCost = (kind, ranks) => {
  const all = Object.entries(hashes).filter(([, v]) => v[kind] != null).sort((a, b) => b[1][kind] - a[1][kind]);
  return ranks.map((r) => { const e = all[r < 0 ? all.length + r : r]; if (!e) throw new Error(`no case at rank ${r} of ${all.length}`); return e[0]; });
};
const chosen = [...byCost('instructions', [0, 3, 8, 20, 60, -1]), ...byCost('frames', [0, 1, 3, 10, 20, -1])];
const only = `/${chosen.map((n) => '^' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$').join('|')}/`;   // anchored: 'video coco3' must not also match 'video coco3 ...'
// --repeat 2: every case timed twice, interleaved, its fastest run kept (load only ever adds time, so the minimum is the
// run it touched least). One pass was what went red under load ("video slope -2.527"): a single slow run per case, on a
// machine running other suites alongside, was all the fit had.
const REPEAT = 2;
const r = cp.spawnSync(process.execPath, [path.join('tools', 'measure-regress-cost.js'), '--only', only, '--repeat', String(REPEAT)], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20, env: { ...process.env, TMPDIR: ownTmp } });
const out = (r.stdout || '') + (r.stderr || '');
check('a moved ROOT would crash it at once (this is the regression that happened)', r.status === 0 && !/ENOENT/.test(out),
  (out.split('\n').find((l) => /ENOENT|Error/.test(l)) || out.split('\n')[0] || '').slice(0, 160));

// BOTH fits, parsed rather than pattern-matched: a number, a count, a noise share, and a slope in the
// shape the tool prints
const fitOf = (label, text = out) => {
  const m = new RegExp(`${label}:\\s*(-?[\\d.]+(?:e[-+]?\\d+)?|NaN)\\s*(?:us per instruction|ms per frame)\\s*\\(n=(\\d+), noise (\\d+)%\\)`).exec(text);
  return m ? { slope: Number(m[1]), n: Number(m[2]), noise: Number(m[3]) / 100 } : null;
};
// THE requirement, in ONE place: a fit is useable only if it has at least two points and a finite, positive slope.
// The real run and the mutant below are both judged by this function, deliberately - if the mutant were judged by its
// own copy of the rule, disabling this one would leave that copy passing and the guard's removal would go unnoticed.
const useable = (f) => f !== null && f.n >= 2 && Number.isFinite(f.slope) && f.slope > 0;
const tf = fitOf('trace'), vf = fitOf('video');
check('it reaches a trace fit (it read tests/regress-hashes.json and ran the cases)', tf !== null, (out.match(/trace:.*/) || [''])[0].slice(0, 120));
check('it reaches a video fit', vf !== null, (out.match(/video:.*/) || [''])[0].slice(0, 120));
// The verdict on a measured fit, in ONE place: 'ok' when it is useable; 'skip' ONLY when it is not and the tool itself
// measured its machine as too noisy to trust (noise past half: more than half the pairwise slopes disagree with the
// median, the tool's own 'the machine looks noisy' line); 'fail' for anything else. So a busy machine says SKIP, with
// the noise it measured, instead of going red on a slope its own numbers call a guess - while a tool that reports
// nothing (NaN, n=0), the wrong number of cases, or a slope that is negative on a QUIET machine still fails.
// The limit of that rule: noise past half is ALSO what a broken tool with no signal in its timings produces, on any
// machine, so the SKIP cannot tell a busy machine from a broken measurement. The backstop is the delay-injection mutant
// below (a 2 ms/frame delay must raise the video slope by at least 1 ms against a clean run measured back to back): it
// is what fails a measurement that has lost its signal, and it must NEVER be given a SKIP path of its own.
const verdict = (f, count) => {
  if (f === null || f.n !== count || !Number.isFinite(f.noise)) return 'fail';
  if (useable(f)) return 'ok';
  return f.noise > 0.5 ? 'skip' : 'fail';
};
for (const [label, f, count] of [['trace', tf, 6], ['video', vf, 6]]) {
  if (!f) continue;
  check(`the ${label} fit measured every chosen case (the sample cannot shrink silently)`, f.n === count, `n=${f.n} of ${count}`);
  const v = verdict(f, count);
  if (v === 'skip') console.log(`SKIP the ${label} fit is a finite, positive slope: the machine was too busy to measure (${label} slope ${f.slope}, noise ${Math.round(f.noise * 100)}% of its pairwise slopes disagree with the median, past half) - nothing was concluded from it`);
  else check(`the ${label} fit is a finite, positive slope (not NaN, not a negative from noise)`, v === 'ok', `${label} slope ${f.slope}, noise ${f.noise}`);
}
check('both fits are useable, or SKIP-ped above for a machine the tool measured as noisy (the requirement the mutant below leans on)',
  verdict(tf, 6) !== 'fail' && verdict(vf, 6) !== 'fail', `trace ${JSON.stringify(tf)} video ${JSON.stringify(vf)}`);
// the verdict itself, on hand-built fits: a busy machine's negative slope is a SKIP, a quiet machine's is a FAIL, and
// a fit with nothing in it is a FAIL however noisy it says it was
check('verdict: a positive slope is ok', verdict({ slope: 1.3, n: 6, noise: 0.1 }, 6) === 'ok');
check('verdict: a negative slope on a machine measured as noisy (past half) is a SKIP, not a pass',
  verdict({ slope: -2.527, n: 6, noise: 0.6 }, 6) === 'skip');
check('verdict: a negative slope on a QUIET machine is a FAIL (the tool is wrong, not the machine)',
  verdict({ slope: -2.527, n: 6, noise: 0.3 }, 6) === 'fail' && verdict({ slope: -2.527, n: 6, noise: 0.5 }, 6) === 'fail');
check('verdict: no points, too few, or no noise share is a FAIL, never a SKIP',
  verdict({ slope: NaN, n: 0, noise: NaN }, 6) === 'fail' && verdict({ slope: -1, n: 5, noise: 0.9 }, 6) === 'fail' && verdict(null, 6) === 'fail');
// the fit itself, on HAND-BUILT points (the exported fit, the same code the run uses): a clean line
// has noise 0, and a scattered set - half its pairwise slopes pulled every which way by a machine
// that lies - is past half, which is exactly what makes the tool print its noisy-machine line. A
// fit whose noise was a constant 0 would make that line unreachable and this whole guarantee dead.
{
  const { fit } = require(path.join('..', 'tools', 'measure-regress-cost.js'));
  const line = fit([{ x: 1, y: 2 }, { x: 2, y: 4 }, { x: 4, y: 8 }, { x: 8, y: 16 }]);
  check('the fit on a clean line: the exact slope, noise 0 (nothing disagrees with the median)',
    line.slope === 2 && line.noise === 0, JSON.stringify(line));
  const wild = fit([{ x: 1, y: 10 }, { x: 2, y: 1 }, { x: 4, y: 40 }, { x: 8, y: 2 }, { x: 16, y: 80 }, { x: 32, y: 3 }]);
  check('the fit on a scattered set: noise past half (the machine that cannot be trusted, named)',
    wild.noise > 0.5, JSON.stringify(wild));
  // the fit does not depend on the order of its points: every pair whose x differ counts, whichever comes first
  const pts = [{ x: 1, y: 2 }, { x: 8, y: 17 }, { x: 2, y: 4.5 }, { x: 4, y: 8 }, { x: 16, y: 31 }];
  const fwd = fit(pts), rev = fit(pts.slice().reverse()), desc = fit(pts.slice().sort((a, b) => b.x - a.x));
  check('the fit does not depend on the order of the points (ascending, reversed, descending: one slope, every pair)',
    Number.isFinite(fwd.slope) && fwd.slope === rev.slope && fwd.slope === desc.slope && fwd.noise === desc.noise, JSON.stringify([fwd, rev, desc]));
  const odd = fit([{ x: 1, y: 1 }]);
  check('the fit with no pair: NaN, not a made-up slope', Number.isNaN(odd.slope) && Number.isNaN(odd.noise), JSON.stringify(odd));
  // the TIMINGS (--repeat), on a hand-made clock: a burst of load that slows case a and the empty run in the first
  // pass, and another that slows case b in the second. Every case and the empty run must be run once per pass, the passes interleaved
  // (a, b, empty, a, b, empty - not a, a, b, b), and the fastest run of each kept: the burst is gone from all of them.
  {
    const { measure } = require(path.join('..', 'tools', 'measure-regress-cost.js'));
    const clean = { a: 3, b: 7, null: 1 }, seen = [];
    let pass = 0;
    const clock = (n) => { seen.push(n); const k = String(n); const t = clean[k] + (pass === 0 ? (k === 'b' ? 0 : 5) : (k === 'b' ? 9 : 0)); if (n === null) pass++; return t; };
    const m = measure(['a', 'b'], 2, clock);
    check('--repeat: every case and the empty run once per pass, the passes interleaved', JSON.stringify(seen) === JSON.stringify(['a', 'b', null, 'a', 'b', null]), JSON.stringify(seen));
    check('--repeat: the fastest run of each is kept (a burst in either pass is gone from all of them)',
      m.out.a.s === 3 && m.out.b.s === 7 && m.startup === 1, JSON.stringify(m));
    seen.length = 0; pass = 0;
    const one = measure(['a', 'b'], 1, clock);
    check('--repeat 1 (the default): one run each, as it was', JSON.stringify(seen) === JSON.stringify(['a', 'b', null]) && one.out.a.s === 8 && one.out.b.s === 7 && one.startup === 6, JSON.stringify(one));
  }
  // the CPU seconds of a case, from bash's `times` (children's user + system on its second line), on hand-made lines
  {
    const { childCpuSeconds } = require(path.join('..', 'tools', 'measure-regress-cost.js'));
    const got = [childCpuSeconds('0m0.002s 0m0.000s\n0m2.129s 0m0.016s\n'), childCpuSeconds('0m0.001s 0m0.000s\n1m3.500s 0m0.250s'), childCpuSeconds('0m0.001s 0m0.000s'), childCpuSeconds('')];
    check('childCpuSeconds: the children\'s user + system time from bash\'s times (2.145, 63.75), NaN with no second line or none at all',
      Math.abs(got[0] - 2.145) < 1e-9 && Math.abs(got[1] - 63.75) < 1e-9 && Number.isNaN(got[2]) && Number.isNaN(got[3]), JSON.stringify(got));
    // a comma locale's line ("0m2,129s"): not a time this reads (the tool runs bash in the C locale)
    const comma = childCpuSeconds('0m0,002s 0m0,000s\n0m2,129s 0m0,016s\n');
    check('childCpuSeconds: a line with a decimal comma (a de_DE shell) is NaN, never a wrong number', Number.isNaN(comma), String(comma));
  }
  // the PRINT path: the report of a noisy fit names the machine in its own words, and a clean fit's
  // report says nothing of the kind. (The noise share is tested above; this is the LINE the person
  // reads - deleting it must go red, not silently lose the guarantee.) The reports are captured with
  // the log replaced, then asserted with it restored - a check() must never run inside the capture,
  // or its own FAIL would be swallowed by it.
  const { reportFits } = require(path.join('..', 'tools', 'measure-regress-cost.js'));
  const said = [];
  const log = console.log; console.log = (...a) => said.push(a.join(' '));
  let noisySaid = '', cleanSaid = '';
  try {
    reportFits(wild, 6, wild, 6);
    noisySaid = said.join('\n');
    said.length = 0;
    reportFits(line, 3, line, 3);
    cleanSaid = said.join('\n');
  } finally { console.log = log; }
  check('the report of a noisy fit names the machine in its own words ("the machine looks noisy")',
    /the machine looks noisy/.test(noisySaid), noisySaid.split('\n')[2] || '');
  check('the report of a clean fit says no such thing (the line is the noisy machine\'s alone)',
    !/the machine looks noisy/.test(cleanSaid), (cleanSaid.match(/noise \d+%/g) || []).join(' '));
}
// the noise is REPORTED, never hidden: whatever the fits measured, the tool said its noise share. A
// machine too noisy to trust is the tool's own warning line (below), not a silently-passing green:
// the check requires the print, so a quiet machine and a loud one both pass - the loud one by saying so.
check('every fit reports its noise share (the measurement says how much to trust it)',
  !!tf && !!vf && Number.isFinite(tf.noise) && Number.isFinite(vf.noise), `trace noise ${tf && tf.noise} video noise ${vf && vf.noise}`);
check('it names its noisy machine in its own words when the fit cannot be trusted (never a silent pass)',
  (tf.noise <= 0.5 && vf.noise <= 0.5) || /the machine looks noisy/.test(out), `trace ${tf.noise} video ${vf.noise}`);
check(`it names how many cases it measured (every chosen one: ${chosen.length}), each the fastest of ${REPEAT} runs`, new RegExp(`^measuring ${chosen.length} cases, one process each, the fastest of ${REPEAT} interleaved runs\\.\\.\\.`).test(out), (out.split('\n')[0] || '').slice(0, 80));
// The temp directories are removed on every way out, a throw in any check included: they are this RUN's private
// directories, and leaving them behind would be the very thing being tested for. ownTmp lives inside parentTmp,
// so removing the parent removes both. Nothing defined inside this block is used after it.
try {
check('no copy is left in the temp directory', leftovers().length === 0, `${leftovers().length} left: ${leftovers().join(', ')}`);
// An empty ownTmp is not evidence on its own: the run must have worked inside it. The tool reports the directory it
// made its copy in ("work:"), so this is the tool's own answer rather than the parent's guess - a tool that stopped
// honouring TMPDIR would report a directory outside parentTmp and the check above would pass for the wrong reason.
{
  const saidWork = (out.match(/^work: (.+)$/m) || [])[1] || '';
  check('the run worked in this run\'s private tmpdir (an empty ownTmp is not evidence otherwise)',
    saidWork.startsWith(parentTmp + path.sep), `work ${saidWork || '(none reported)'}; ownTmp under ${parentTmp}`);
}
// And the check itself must be able to fail: a copy planted in THIS RUN's tmpdir is what "left behind" looks like,
// and the predicate has to see it. Judged by the same expression the check above uses, so this measures that the
// expression is a real one rather than that the empty directory is empty. (Without it, a check that could never
// go red - because the child got a private directory and nothing was ever counted - would pass just as quietly.)
{
  const planted = path.join(ownTmp, 'cloadm-regress-cost-planted');
  fs.mkdirSync(planted);
  try {
    check('...and that check can fail: a copy planted in this run\'s tmpdir is counted',
      leftovers().length === 1 && leftovers()[0] === 'cloadm-regress-cost-planted', leftovers().join(', '));
  } finally {
    fs.rmSync(planted, { recursive: true, force: true });
  }
}

// F2's mutant, as a DELTA rather than an assertion about this file: the tool is run again from a copy in which the
// workload numbers it fits against are gone (every recorded value dropped before the names are chosen), which is the
// shape of the original `--limit 2` bug - points that do not exist. THE REAL REQUIREMENTS ARE APPLIED TO THAT RUN too:
// the mutant is red exactly when the same predicate that guards the real run rejects it, which is what makes this a
// measurement of the guard rather than a restatement of the bug. (NaN === 0 is false, so a looser test here would pass
// whether or not the guard works.)
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-regress-cost-mutant-'));
  try {
    const cmd = fs.existsSync(path.join(ROOT, '.git'))
      ? `cd ${JSON.stringify(ROOT)} && git ls-files -z | tar --null -T - -cf - 2>/dev/null | tar -xf - -C ${JSON.stringify(dir)}`
      : `cd ${JSON.stringify(ROOT)} && tar -cf - --exclude=./.git --exclude=./.claude --exclude=./node_modules . 2>/dev/null | tar -xf - -C ${JSON.stringify(dir)}`;
    cp.execFileSync('bash', ['-c', cmd]);
    const hpath = path.join(dir, 'tests', 'regress-hashes.json');
    const h = JSON.parse(fs.readFileSync(hpath, 'utf8'));
    for (const k of Object.keys(h)) { delete h[k].instructions; delete h[k].frames; }
    fs.writeFileSync(hpath, JSON.stringify(h));
    // the cheapest case of each kind is enough to show it (both fits empty), and keeps the suite inside its timeout
    const cheap = `/${[byCost('instructions', [-1])[0], byCost('frames', [-1])[0]].map((n) => '^' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$').join('|')}/`;
    const m = cp.spawnSync(process.execPath, [path.join('tools', 'measure-regress-cost.js'), '--only', cheap], { cwd: dir, encoding: 'utf8', maxBuffer: 64 << 20 });
    const mo = (m.stdout || '') + (m.stderr || '');
    // the SAME predicate the real run is held to, on the mutant's own numbers
    const mt = useable(fitOf('trace', mo)), mv = useable(fitOf('video', mo));
    const mtv = verdict(fitOf('trace', mo), 6), mvv = verdict(fitOf('video', mo), 6);
    check('MUTANT (no recorded workload): the real requirement rejects it, and the verdict FAILS it (never a SKIP), so it is not vacuous',
      !mt && !mv && mtv === 'fail' && mvv === 'fail', `trace useable=${mt} video useable=${mv}; ${(mo.match(/trace:.*/) || [''])[0].slice(0, 80)}`);
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* best effort */ }
  }
}

// The tool reads CPU times as bash's `times` writes them, and a shell in a comma locale (de_DE) writes "0m2,129s". The
// tool runs bash in the C locale, and a time it cannot read fails the run (exit 1, the runs named) instead of becoming
// a point. A real de_DE shell cannot be had everywhere (a machine without that locale prints a point anyway), so a
// stand-in bash on the PATH writes the commas itself unless it is run in the C locale, or always (COMMA_ALWAYS).
{
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-regress-cost-bash-'));
  try {
    const real = cp.execFileSync('bash', ['-c', 'command -v bash'], { encoding: 'utf8' }).trim();
    fs.writeFileSync(path.join(bin, 'bash'), `#!/bin/sh
case "$2" in
  *'; times') if [ "$LC_ALL" = C ] && [ -z "$COMMA_ALWAYS" ]; then exec ${real} "$@"; else ${real} "$@" | sed 's/\\./,/g'; fi ;;
  *) exec ${real} "$@" ;;
esac
`, { mode: 0o755 });
    const cheap = Object.entries(hashes).filter(([, v]) => v.frames != null).sort((a, b) => a[1].frames - b[1].frames)[0][0];
    const sel = `/^${cheap.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$/`;
    const tool = (env) => cp.spawnSync(process.execPath, [path.join('tools', 'measure-regress-cost.js'), '--only', sel], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20,
      env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, LC_ALL: 'de_DE.UTF-8', LANG: 'de_DE.UTF-8', ...env } });
    const de = tool({}), point = /^ {2}point (-?[\d.]+) /m.exec(de.stdout || '');
    check('a comma-locale shell (de_DE, a stand-in bash): the tool runs its shell in the C locale and measures (exit 0, a point)',
      de.status === 0 && point && Number.isFinite(Number(point[1])), `exit ${de.status}; ${(de.stdout + de.stderr).slice(-300)}`);
    const bad = tool({ COMMA_ALWAYS: '1' });
    check('...and a time it cannot read fails the run: exit 1, naming the runs, and no fit printed',
      bad.status === 1 && /could not read the CPU time of \d+ runs? \(bash's times\)/.test(bad.stderr) && !/^video: /m.test(bad.stdout), `exit ${bad.status}; ${(bad.stdout + bad.stderr).slice(-300)}`);
  } finally { fs.rmSync(bin, { recursive: true, force: true }); }
}

// The cost-regression mutant: the tool is run again from a copy whose regress.test.js carries an
// injected per-frame delay in videoHash - the shape of a real regression in the measured path (a
// slower build, a bad hot loop). The delayed run's video slope must be far above the clean run's
// (the delay is a constant per frame, so it lands exactly where the fit looks), and the SAME
// judgement is applied from BOTH sides: the delayed slope must exceed the clean one by at least the
// delay itself (2 ms a frame on a ~0.6 ms clean slope is a multiple), and the noise shares must stay
// honest (the delay makes the fit MORE consistent, not less - a mutant that only made noise would
// not be a cost regression). This is the guard the whole suite exists for: a measurement that cannot
// detect a slower machine is decoration.
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-regress-cost-mutant-'));
  try {
    const cmd = fs.existsSync(path.join(ROOT, '.git'))
      ? `cd ${JSON.stringify(ROOT)} && git ls-files -z | tar --null -T - -cf - 2>/dev/null | tar -xf - -C ${JSON.stringify(dir)}`
      : `cd ${JSON.stringify(ROOT)} && tar -cf - --exclude=./.git --exclude=./.claude --exclude=./node_modules . 2>/dev/null | tar -xf - -C ${JSON.stringify(dir)}`;
    cp.execFileSync('bash', ['-c', cmd]);
    const rpath = path.join(dir, 'tests', 'regress.test.js');
    const r = fs.readFileSync(rpath, 'utf8');
    const needle = '    const px = Emu.frameToRGBA(m.render());\n    for (let i = 0; i < px.length; i++) h = fnv(h, px[i]);';
    // the delay itself is a page so the 0-ms mutant (below) is the same code path with the delay off
    // (the delay spends CPU, as a slower build would: the tool measures CPU time, which a sleep does not use)
    const patched = needle + '\n    { const t0 = process.cpuUsage(), us = Number(process.env.DELAY_MS || 0) * 1000; while (us > 0) { const u = process.cpuUsage(t0); if (u.user + u.system >= us) break; } }   // MUTANT: DELAY_MS ms of CPU a frame, from the env';
    if (!r.includes(needle)) throw new Error('the injection point moved: videoHash no longer matches');
    fs.writeFileSync(rpath, r.replace(needle, patched));
    // WHY THE TOOL TIMES CPU, AND WHY THE LEGS ARE INTERLEAVED. The legs used to be timed by the wall clock, and on a
    // busy machine the same work stretches with whatever else runs: CI and a loaded laptop turned this red, first with
    // three legs in a row (run 46321418611), then with the mirrored six (run 46344360605: the two zero legs, side by side,
    // both caught in one burst, "clean 1.617 vs zero 2.659"). Beside a bursty CPU hog pinned to the same two cores, 20
    // runs: the mirrored order gave 4 false alarms, a nine-leg Latin square still 1 (zero 1.50 ms a frame above clean).
    // So the tool now times each case by its process's CPU time (bash's `times`), which load hardly moves, and the delay
    // is CPU spent (a spin), not a sleep. The legs stay interleaved and mirrored (clean, delayed, zero, zero, delayed,
    // clean), each case at its fastest point over a tree's two legs. Same mutant size (2 ms a frame), same bar (1 ms).
    // Under the same hog, 20 runs: none missed, no false alarm (the results are in the commit that made this change).
    // The cases: three video cases (videoHash is where the delay is) spread in cost, 1500, 680 and 100 frames, chosen
    // from the hashes by rank like the main run's. Smaller than the main run's heaviest (2200) so that six legs cost
    // what three used to: a delayed leg adds 2 ms for each of its frames on top of the work.
    const videoCases = Object.entries(hashes).filter(([nm, v]) => v.frames != null && /^video /.test(nm)).sort((a, b) => b[1].frames - a[1].frames).map(([nm]) => nm);
    const legCases = [videoCases[3], videoCases[10], videoCases[videoCases.length - 1]];
    const videoOnly = `/${legCases.map((nm) => '^' + nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$').join('|')}/`;
    const run = (env, sel) => {
      const m = cp.spawnSync(process.execPath, [path.join('tools', 'measure-regress-cost.js'), '--only', sel || only], { cwd: dir, encoding: 'utf8', maxBuffer: 64 << 20, env: { ...process.env, ...env } });
      return (m.stdout || '') + (m.stderr || '');
    };
    const pointsOf = (text) => Object.fromEntries([...text.matchAll(/^ {2}point (-?[\d.]+) (.+)$/gm)].map((m) => [m[2], Number(m[1])]));
    const { fit } = require(path.join('..', 'tools', 'measure-regress-cost.js'));
    const LEG_ORDER = ['clean', 'delayed', 'zero', 'zero', 'delayed', 'clean'];
    const legs = { clean: [], delayed: [], zero: [] };
    let firstDelayed = null;
    for (const tree of LEG_ORDER) {
      const o = run({ DELAY_MS: tree === 'delayed' ? '2' : '0' }, videoOnly);
      if (tree === 'delayed' && firstDelayed === null) firstDelayed = o;
      legs[tree].push(pointsOf(o));
    }
    // a tree's fit: each case at its fastest point over the tree's legs (a case missing from a leg makes it NaN, so
    // a leg that measured nothing cannot pass as a fast one)
    const treeFit = (tree) => fit(legCases.map((nm) => ({ x: hashes[nm].frames, y: Math.min(...legs[tree].map((l) => (nm in l ? l[nm] : NaN))) })).filter((p) => Number.isFinite(p.y)));
    const cf2 = treeFit('clean'), dv = treeFit('delayed'), zv = treeFit('zero');
    // (the points are seconds, x frames: the slopes are seconds a frame, and the bar is 1 ms = 1e-3 s a frame)
    const BAR = 1e-3;
    const detected = Number.isFinite(dv.slope) && Number.isFinite(cf2.slope) && dv.slope > cf2.slope + BAR;
    check('MUTANT (a per-frame delay injected into the measured path): the measurement detects the slower machine',
      detected, `clean video slope ${(cf2.slope * 1e3).toFixed(3)} ms/frame (noise ${Math.round(cf2.noise * 100)}%), delayed ${(dv.slope * 1e3).toFixed(3)} (noise ${Math.round(dv.noise * 100)}%), margin ${((dv.slope - cf2.slope) * 1e3).toFixed(3)}; each case the fastest of 2 interleaved legs`);
    // the 0-ms mutant: the same injection with the delay off must NOT be reported as a regression -
    // the clean and zero trees, interleaved, agree within the bar. (This is the false-positive guard: the detection
    // must see the delay, not the load.)
    const falseAlarm = Number.isFinite(zv.slope) && Number.isFinite(cf2.slope) && zv.slope > cf2.slope + BAR;
    check('MUTANT (the injection present but the delay 0 ms): NOT reported as a regression (the two clean interleaved trees agree)',
      Number.isFinite(zv.slope) && !falseAlarm, `clean ${(cf2.slope * 1e3).toFixed(3)} vs zero ${(zv.slope * 1e3).toFixed(3)} ms/frame`);
    // and the legs measured video alone - three video cases, none of the trace ones (the delay is
    // inside videoHash, so the trace fit is untouched BY CONSTRUCTION; the tool still prints a
    // trace line, the NaN of an empty fit), every one of them in every leg
    check('MUTANT (a per-frame delay injected into the measured path): the legs measured video alone (the delay is in the video path, nothing else), every case in every leg',
      /^measuring 3 cases, one process each\.\.\./.test(firstDelayed) && Object.values(legs).every((ls) => ls.length === 2 && ls.every((l) => legCases.every((nm) => Number.isFinite(l[nm])))),
      `${(firstDelayed.split('\n')[0] || '').slice(0, 80)}; cases ${legCases.join(', ')}`);
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* best effort */ }
  }
}

} finally {
  try { fs.rmSync(parentTmp, { recursive: true, force: true }); } catch (e) { /* best effort */ }
}

console.log(fail ? `\n${fail} FAILED` : '\nall measure-regress-cost checks passed');
process.exitCode = fail ? 1 : 0;
