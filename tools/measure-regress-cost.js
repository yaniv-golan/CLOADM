// Measure what each regress case really costs, so tests/regress-shards.js's constants come from a measurement and can
// be re-measured when a machine differs a lot. Not a test: a tool, run by hand.
//
//   node tools/measure-regress-cost.js
//
// It runs every case on its own (regress.test.js --only) and fits its CPU time (the process's user and system time,
// not the wall clock, which stretches with whatever else the machine runs) against the recorded workload (instructions
// for a trace, frames for a video run), with node startup taken out. Prints the fit the shard constants use, and the
// slowest cases.
//
// The suite is copied ONCE to the system temp directory (every case then runs against that copy) and removed
// afterwards: in a `finally`, so a throw or an early return still removes it, and again from the 'exit' listener. A
// SIGKILL cannot be handled by any process and will leave the copy behind; SIGINT, SIGTERM and SIGHUP are handled and
// remove it. No process.exit() anywhere in this file (tests/exitcode.test.js has the reason: Node 25.2.1 deadlocks in
// it under load); a signal handler re-sends its signal instead.
//
// The copy is the TRACKED tree only (`git ls-files`): tarring the repository root would take .git and every other
// worktree with it, which in the main checkout is 592 MB and about 26 s for the 7.7 MB of files this needs. A tree
// with no .git - one unpacked from a zip - has no tracked list to ask for, so there the copy is a tar of the tree with
// .git, .claude and node_modules excluded: the same files, the same 7.7 MB.
//
//   --limit N   measure only the first N cases (a quick check that the tool still runs; the full run is minutes)
//   --only RE   measure only the cases whose name matches RE (as regress.test.js's own --only does; a /.../ form is a
//               regex, plain words are a substring). The fit needs cases whose cost differs a lot: a handful of the
//               FIRST cases are nearly identical in cost, so their times carry no signal. Pick cases SPREAD in cost
//               from both kinds instead (tests/measure-regress-cost.test.js picks them from the recorded workloads).
//   --repeat N  time every case N times and keep its FASTEST run (default 1). Load on the machine only ever ADDS time,
//               so the minimum is the run least touched by it; the N passes are interleaved (every case once, then
//               every case again), so a burst of load lands on different cases in different passes instead of on all
//               N runs of one case. The empty run subtracted as the start-up cost is timed the same way.
// The fit itself is the median of pairwise slopes (Theil-Sen), which shrugs off noisy points, and each
// fit prints its NOISE: the share of pairwise slopes that disagree with the median by more than half
// its magnitude. A machine whose noise is past half says so in its own words ('the machine looks
// noisy') - the fit is a measurement, and a measurement that cannot trust its machine must not
// pretend it can; it is still printed (with the noise), for the person to judge.
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');

// A ROBUST fit: the median of the pairwise slopes (Theil-Sen), not least squares. Least squares
// lets one badly-noisy point drag the slope anywhere - on a loaded machine a single case that ran
// while something else did too can make it negative. The median of C(n,2) pairwise slopes is
// immune to anything short of half the points being wrong. The intercept is the median of what
// the points say it should be (a slope through each point's y - slope*x), so one noisy point
// cannot drag that either. `noise` is the share of pairwise slopes that disagree with the median
// by more than half its magnitude - printed with the fit, so a machine too noisy to trust says so
// in numbers rather than by a negative slope. Module scope (exported for the suite's hand-built
// points), because it needs nothing of main()'s locals.
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const fit = (pts) => {
  const slopes = [];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    // every pair whose x differ, whichever comes first: a pair's slope is the same either way round, so the fit
    // does not depend on the order of the points (it once kept only the pairs whose LATER point had the larger x, so
    // points in descending order gave no slope at all, and in the hashes file's order only some of the pairs)
    const dx = pts[j].x - pts[i].x;
    if (dx !== 0) slopes.push((pts[j].y - pts[i].y) / dx);
  }
  if (!slopes.length) return { slope: NaN, intercept: NaN, noise: NaN };
  const slope = median(slopes);
  const intercept = median(pts.map((p) => p.y - slope * p.x));
  const noise = slopes.filter((s) => Math.abs(s - slope) > Math.abs(slope) / 2).length / slopes.length;
  return { slope, intercept, noise };
};

// the fits, printed - one line each, and the machine too noisy to trust named in its own words (a
// measurement that cannot trust its machine says so; it never passes silently). A function, so the
// suite can drive the print path itself on hand-built fits.
function reportFits(trace, traceN, video, videoN) {
  console.log(`trace: ${(trace.slope * 1e6).toFixed(2)} us per instruction   (n=${traceN}, noise ${(trace.noise * 100).toFixed(0)}%)  -> TRACE_S = ${trace.slope.toExponential(2)}`);
  console.log(`video: ${(video.slope * 1e3).toFixed(3)} ms per frame        (n=${videoN}, noise ${(video.noise * 100).toFixed(0)}%)  -> FRAME_S = ${video.slope.toExponential(2)}`);
  if (trace.noise > 0.5 || video.noise > 0.5) console.log('the machine looks noisy: more than half the pairwise slopes disagree with the median - the fit is a guess');
}

// the CPU seconds of a shell's children, from bash's `times` (its second line: user and system, as "1m2.345s 0m0.067s");
// NaN when there is no such line. A function of its own so the suite can check it on hand-made lines.
function childCpuSeconds(text) {
  const lines = String(text).trim().split('\n'), m = /^(\d+)m([\d.]+)s (\d+)m([\d.]+)s$/.exec((lines[lines.length - 1] || '').trim());
  return m && lines.length >= 2 ? Number(m[1]) * 60 + Number(m[2]) + Number(m[3]) * 60 + Number(m[4]) : NaN;
}

// The timings: every case, then the empty run (name null: the start-up cost subtracted from each), REPEAT passes of
// that, interleaved, keeping the fastest run of each. `time(name)` runs one and returns its seconds. A function of its
// own so the suite can drive it with a hand-made clock (which runs it sees, in what order, and which it keeps).
function measure(names, repeat, time) {
  const out = {};
  let startup = Infinity;
  for (let pass = 0; pass < repeat; pass++) {
    for (const n of names) { const s = time(n); out[n] = { s: out[n] ? Math.min(out[n].s, s) : s }; }
    startup = Math.min(startup, time(null));
  }
  return { out, startup };
}

function main() {
  // this file lives in tools/, so the repository is one level up: the hashes are tests/regress-hashes.json
  const REPO = path.join(__dirname, '..');
  const li = process.argv.indexOf('--limit');
  const limit = li > 0 ? Number(process.argv[li + 1]) : 0;
  if (li > 0 && !Number.isInteger(limit)) { console.error('--limit needs a whole number of cases'); process.exitCode = 2; return; }
  const hashes = JSON.parse(fs.readFileSync(path.join(REPO, 'tests', 'regress-hashes.json'), 'utf8'));
  const oi = process.argv.indexOf('--only');
  let names = Object.keys(hashes);
  if (oi > 0) {
    const arg = process.argv[oi + 1];
    if (!arg) { console.error('--only needs a pattern'); process.exitCode = 2; return; }
    let re;
    try { re = /^\/.*\/$/.test(arg) ? new RegExp(arg.slice(1, -1)) : new RegExp(arg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); }
    catch (e) { console.error(`--only: ${e.message}`); process.exitCode = 2; return; }
    names = names.filter((n) => re.test(n));
    if (!names.length) { console.error(`--only: no case name matches ${arg}`); process.exitCode = 2; return; }
  }
  names = names.slice(0, limit > 0 ? limit : undefined);
  const ri = process.argv.indexOf('--repeat');
  const repeat = ri > 0 ? Number(process.argv[ri + 1]) : 1;
  if (!Number.isInteger(repeat) || repeat < 1) { console.error('--repeat needs a whole number of runs, 1 or more'); process.exitCode = 2; return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-regress-cost-'));
  let done = false;
  const cleanup = () => { if (done) return; done = true; try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* best effort */ } };
  process.on('exit', cleanup);
  // a signal removes the copy, takes ITSELF OFF, and re-sends the same signal so the default disposition ends the
  // process - NOT process.exit(), which tests/exitcode.test.js forbids here and in every suite (Node 25.2.1 deadlocks
  // in it under load). SIGKILL cannot be handled at all; the prefix names such a leftover so it can be swept.
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.once(sig, () => { cleanup(); process.kill(process.pid, sig); });
  }
  try {
    const cmd = fs.existsSync(path.join(REPO, '.git'))
      ? `cd ${JSON.stringify(REPO)} && git ls-files -z | tar --null -T - -cf - 2>/dev/null | tar -xf - -C ${JSON.stringify(dir)}`
      : `cd ${JSON.stringify(REPO)} && tar -cf - --exclude=./.git --exclude=./.claude --exclude=./node_modules . 2>/dev/null | tar -xf - -C ${JSON.stringify(dir)}`;
    cp.execFileSync('bash', ['-c', cmd]);
    // A case's cost is the CPU time its process spends (user + system, as bash's `times` gives it for the shell's
    // children), not the wall clock: on a busy machine the wall clock of the same work stretches with whatever else
    // runs, while its CPU time stays the work's own. (Each case is one process: its emulation runs on one thread, and
    // Node's garbage collector and helper threads count too, a share that stays the same from case to case and goes
    // into the slope with the work.) `times` writes the locale's decimal point ("0m0,002s" under de_DE), so the shell
    // runs in the C locale, where it is a point.
    const time = (args) => {
      let out = '';
      try { out = cp.execFileSync('bash', ['-c', '"$0" "$@" >/dev/null 2>&1; times', process.execPath, ...args], { cwd: dir, encoding: 'utf8', maxBuffer: 8 << 20, env: { ...process.env, LC_ALL: 'C' } }); }
      catch (e) { out = e.stdout || ''; }   // (bash itself failed: no times line, and the case reads as NaN below)
      return childCpuSeconds(out);
    };
    console.log(`measuring ${names.length} cases, one process each${repeat > 1 ? `, the fastest of ${repeat} interleaved runs` : ''}...`);
    const { out, startup } = measure(names, repeat, (n) => time([path.join('tests', 'regress.test.js'), '--only',
      n === null ? '/^__none_matches_this__$/' : `/${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$/`]));
    for (const n of names) Object.assign(out[n], { instructions: hashes[n].instructions, frames: hashes[n].frames });
    // a timing that could not be read (no `times` line, or one in another form) is a failed measurement, not a point
    const unread = [...names.filter((n) => !Number.isFinite(out[n].s)), ...(Number.isFinite(startup) ? [] : ['the empty run (start-up)'])];
    if (unread.length) {
      console.error(`could not read the CPU time of ${unread.length} run${unread.length === 1 ? '' : 's'} (bash's times): ${unread.slice(0, 5).join(', ')}${unread.length > 5 ? ', ...' : ''}`);
      process.exitCode = 1;
      return;
    }

    const tr = Object.entries(out).filter(([, v]) => v.instructions != null).map(([, v]) => ({ x: v.instructions, y: v.s - startup }));
    const fr = Object.entries(out).filter(([, v]) => v.frames != null).map(([, v]) => ({ x: v.frames, y: v.s - startup }));
    const ft = fit(tr), ff = fit(fr);
    // work: the directory the copy was made in. A caller can then REQUIRE that the tool used the temp directory it
    // was given (TMPDIR) instead of assuming it: a tool that stopped honouring TMPDIR would leave no copy there, and
    // a check on that directory would pass for the wrong reason.
    console.log(`\nwork: ${dir}`);
    console.log(`\nstartup (s), subtracted: ${startup.toFixed(2)}`);
    reportFits(ft, tr.length, ff, fr.length);
    // every point the fits used, to the tenth of a millisecond: the case's fastest run less the start-up. A caller
    // that measures two trees can then interleave single-case runs of both and take each case's fastest point
    // (tests/measure-regress-cost.test.js, its delay mutant), instead of trusting two fits made minutes apart.
    console.log('\npoints (s, start-up subtracted):');
    for (const [n, v] of Object.entries(out)) console.log(`  point ${(v.s - startup).toFixed(4)} ${n}`);
    console.log('\nslowest cases:');
    for (const [n, v] of Object.entries(out).sort((a, b) => b[1].s - a[1].s).slice(0, 12)) console.log(`  ${v.s.toFixed(1).padStart(6)} s  ${n}`);
  } finally {
    cleanup();
  }
}

// the fit, exported for its own test (tests/measure-regress-cost.test.js drives it on hand-built
// points): a require of this file must NOT run the measurement, so main() stays behind require.main.
module.exports = { fit, median, reportFits, measure, childCpuSeconds };
if (require.main === module) main();
