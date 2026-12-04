// The suite does not depend on the person's own CLOADM settings. The command line's server (--mcp, --serve) reads
// ~/.config/cloadm/config.json and the ROMs stored beside it, so a suite that starts one must give it a HOME of its own
// (tests/home.js isolateHome, or HOME in the env it spawns with); otherwise a config that names a ROM file that is gone
// fails the suite on that person's machine and nowhere else. Checked two ways:
//  * every file under tests/ that starts a server isolates HOME (read from the files, so a new suite, helper or runner
//    cannot forget);
//  * with HOME at a broken config (a ROM file gone, or not JSON), a bare server does fail (the hazard is real), and
//    every suite that starts a server still passes under it: the gate runs each one under the config that is not JSON
//    (tests/all.js, checked here with a scratch copy of the runner), and success-paths runs here under the other.
// Run: node tests/user-config.test.js
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..');
const J = JSON.stringify;

// ---- every file under tests/ that starts a server gives it a HOME of its own ----
// A file starts one if it names --mcp or --serve (a suite, a helper a suite requires, or a runner). It is isolated
// when it calls isolateHome() (the whole process and all it starts), or when it spawns the server and every spawn that
// names --mcp or --serve (or, when the arguments are built elsewhere, every spawn) is given an env whose own definition sets HOME: an `env:` written in the call, or a name (env, ENV) whose
// definitions all set HOME, directly or through another such name. A HOME written anywhere else in the file does
// not count. (skill-evals/run.js starts no server itself: `claude` starts it from the MCP config the runner writes,
// so that config's server entry is what must carry HOME.)
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'fixtures' ? [] : walk(path.join(dir, e.name))) : e.name.endsWith('.js') ? [path.join(dir, e.name)] : []));
const balanced = (src, open) => {   // the text from src[open] (a "(" or "{") to its match
  const close = { '(': ')', '{': '}', '[': ']' }[src[open]];
  let depth = 0, q = null;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === src[open]) depth++; else if (c === close && --depth === 0) return src.slice(open, i + 1);
  }
  return src.slice(open);
};
const definitions = (src, name) => [...src.matchAll(new RegExp(`\\b${name}\\s*=(?!=)\\s*`, 'g'))].map((m) => {
  const at = m.index + m[0].length;
  return /[({[]/.test(src[at]) ? balanced(src, at) : (src.slice(at).match(/^[\w.$]+(\([^)]*\))?/) || [''])[0];
}).map((d) => (/^Object\.assign$/.test(d) ? '' : d));
const setsHome = (src, expr, depth = 0) => {
  if (/[{,]\s*HOME\s*[:,}]/.test(expr)) return true;   // { HOME: h } or the shorthand { HOME, ... }
  if (depth > 3) return false;
  const names = [...new Set((expr.match(/\b[A-Za-z_$][\w$]*\b/g) || []).filter((w) => !/^(Object|assign|process|env|const|let)$/.test(w) || w === 'env'))];
  return names.some((nm) => { const defs = definitions(src, nm).filter(Boolean); return defs.length > 0 && defs.every((d) => setsHome(src, d, depth + 1)); });
};
const spawns = (src) => [...src.matchAll(/\b(?:spawn|spawnSync|execFile|execFileSync|fork)\(/g)].map((m) => balanced(src, m.index + m[0].length - 1));
const envOf = (call) => {
  const m = /\benv\s*:\s*/.exec(call);
  if (m) { const at = m.index + m[0].length; return /[({[]/.test(call[at]) ? balanced(call, at) : (call.slice(at).match(/^[\w.$]+(\([^)]*\))?/) || [''])[0]; }
  return /[{,]\s*env\s*[,}]/.test(call) ? 'env' : null;
};
const isolated = (file, src) => {
  if (/\bisolateHome\(/.test(src)) return true;
  if (path.basename(file) === 'run.js' && path.basename(path.dirname(file)) === 'skill-evals') return /cloadm: \{ command: process\.execPath, args: serverArgs, env: \{[^}]*\bHOME:/.test(src);
  // the spawns that name the flag start a server; when none does (the arguments are built elsewhere), every spawn counts
  const all = spawns(src), named = all.filter((c) => /['"]--(mcp|serve)['"]/.test(c)), calls = named.length ? named : all;
  return calls.length > 0 && calls.every((c) => { const e = envOf(c); return e !== null && setsHome(src, e); });
};
const files = walk(__dirname);
const servers = files.filter((f) => /['"]--(mcp|serve)['"]/.test(fs.readFileSync(f, 'utf8')));
const bare = servers.filter((f) => !isolated(f, fs.readFileSync(f, 'utf8'))).map((f) => path.relative(__dirname, f));
check(`every file under tests/ that starts --mcp or --serve isolates HOME (${servers.length} files, ${files.length} scanned)`, servers.length >= 10 && bare.length === 0, bare.join(', '));
// the scan itself, on hand-made files: a helper that starts a server with process.env, or with a HOME set elsewhere
// in the file, is not isolated; one that passes HOME in its spawn's env, or calls isolateHome, is
const scan = (src) => isolated('x.js', src);
const verdicts = {
  plainEnv: scan("const p = spawn(process.execPath, [CLI, '--mcp'], { env: process.env });"),
  noEnv: scan("const p = spawn(process.execPath, [CLI, '--serve']);"),
  homeElsewhere: scan("const opts = { HOME: '/x' };\nconst p = spawn(process.execPath, [CLI, '--mcp'], { env: process.env });"),
  homeInCall: scan("const p = spawn(process.execPath, [CLI, '--mcp'], { env: Object.assign({}, process.env, { HOME: h }) });"),
  homeByName: scan("const ENV = Object.assign({}, process.env, { HOME: h });\nconst p = spawn(process.execPath, [CLI, '--mcp'], { env: ENV });"),
  isolate: scan("require('./home.js').isolateHome('x');\nrun(['--serve']);"),
  inProcessOnly: scan("cli.main(['--serve']);"),
  oneOfTwo: scan("const a = spawn(process.execPath, [CLI, '--mcp'], { env: Object.assign({}, process.env, { HOME: h }) });\nconst b = spawn(process.execPath, [CLI, '--serve'], { env: process.env });"),
  indirect: scan("const args = [CLI, '--mcp'];\nexecFileSync('openssl', ['x']);\nconst p = spawn(process.execPath, args, { env: Object.assign({}, process.env, { HOME: h }) });"),
  shorthand: scan("const ENV = Object.assign({}, process.env, { HOME, APPDATA: a });\nconst p = spawn(process.execPath, [CLI, '--mcp'], { env: ENV });"),
};
check('the scan: process.env, no env, or a HOME set elsewhere are not isolation; HOME in the spawn\'s env (inline, shorthand or by name) or isolateHome() are; a server started in-process with neither, or one spawn of two left bare, is not',
  J(verdicts) === J({ plainEnv: false, noEnv: false, homeElsewhere: false, homeInCall: true, homeByName: true, isolate: true, inProcessOnly: false, oneOfTwo: false, indirect: false, shorthand: true }), J(verdicts));

// ---- a broken user config: real for a bare server, harmless to the suites ----
// Two ways a person's config breaks a server: it names a ROM file that is gone, or it is not JSON. For each, a bare
// server under that HOME fails (the hazard is real). Under the config that is not JSON, which fails every server that
// reads it whatever flags it is given, EVERY suite the scan above found starting a server must still pass: the gate
// runs each of them under such a HOME (tests/all.js, BROKEN_HOME_SUITES), so their own run in the gate is that proof
// and they are not run a second time here. What is checked here is that the gate really does it: a scratch copy of
// the runner, given stand-ins with those suites' names, must start every one of them under a HOME whose config.json
// is not JSON, and an ordinary suite under the HOME it was given. Under the missing ROM file, success-paths (its server
// reads the config's ROMs) runs here.
const serverSuites = servers.map((f) => path.relative(__dirname, f)).filter((f) => f.endsWith('.test.js') && f !== path.basename(__filename));
check(`the suites that start a server, run by the gate under a broken config (${serverSuites.join(', ')})`,
  serverSuites.length >= 8 && ['success-paths.test.js', 'typed-listing.test.js', 'mcp.test.js'].every((s) => serverSuites.includes(s)));
const homeEnv = (home) => Object.assign({}, process.env, { HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'AppData'), XDG_CONFIG_HOME: path.join(home, '.config') });
const configIn = (home) => path.join(home, '.config', 'cloadm', 'config.json');
// what the gate gives each server suite: the stand-ins report their HOME and its config, then the runner is gone
const gate = (() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-user-config-gate-')), t = path.join(dir, 'tests'), reports = path.join(dir, 'reports');
  fs.mkdirSync(t); fs.mkdirSync(reports);
  try {
    for (const f of ['all.js', 'no-exit.js', 'suite-verdict.js']) fs.copyFileSync(path.join(__dirname, f), path.join(t, f));
    const standIn = 'const fs = require(\'fs\'), path = require(\'path\');\n'
      + 'const read = (p) => { try { return fs.readFileSync(p, \'utf8\'); } catch (e) { return null; } };\n'
      + 'const e = process.env, cfg = (h) => path.join(h || \'\', \'.config\', \'cloadm\', \'config.json\');\n'
      + 'fs.writeFileSync(path.join(e.CLOADM_USER_CONFIG_REPORTS, path.basename(__filename) + \'.json\'), JSON.stringify({ home: e.HOME, userprofile: e.USERPROFILE,'
      + ' xdg: e.XDG_CONFIG_HOME, appdata: e.APPDATA, config: read(cfg(e.HOME)), xdgConfig: read(path.join(e.XDG_CONFIG_HOME || \'\', \'cloadm\', \'config.json\')),'
      + ' compileCache: e.NODE_COMPILE_CACHE || null }));\n'
      + 'console.log(\'all \' + \'passed\');\n';
    const control = 'zz-ordinary.test.js', names = [...serverSuites, control];
    for (const f of names) fs.writeFileSync(path.join(t, f), standIn);
    const ownHome = fs.mkdtempSync(path.join(dir, 'home-'));
    // The runner sweeps (and makes its cache in) its os.tmpdir(), which follows TMPDIR (TMP and TEMP on Windows). The
    // runs below get a temporary directory of their own, so the directories planted here are seen by the runner under
    // test only: any other tests/all.js starting meanwhile on this machine (allsummary.test.js starts several) sweeps
    // the real one, and would otherwise remove the caller's directory below, named like a dead runner's, first.
    const tmp = fs.mkdtempSync(path.join(dir, 'tmp-'));
    const tmpEnv = (env) => Object.assign(env, { TMPDIR: tmp, TMP: tmp, TEMP: tmp });
    // a compile cache a killed runner left behind (its pid is gone) and one of a runner still alive (this process):
    // the runner sweeps the first at startup and keeps the second
    const deadPid = spawnSync(process.execPath, ['-e', '']).pid;
    const staleCache = path.join(tmp, `cloadm-compile-cache-${deadPid}-stale${Date.now().toString(36)}`);
    const liveCache = path.join(tmp, `cloadm-compile-cache-${process.pid}-live${Date.now().toString(36)}`);
    const callerCache = path.join(tmp, `cloadm-compile-cache-${deadPid}-caller${Date.now().toString(36)}`);
    // and near-miss names, all with that dead pid, that are not a runner's cache and so must survive the sweep: another
    // prefix, a suffix after the stamp, a stamp that is not base 36 lower case
    // (each differs from a runner's name in that one way only, so each guards one part of the pattern)
    const stamp = Date.now().toString(36);
    const nearMisses = [`x-cloadm-compile-cache-${deadPid}-a${stamp}`, `cloadm-compile-cache-${deadPid}-a${stamp}.keep`, `cloadm-compile-cache-${deadPid}-A${stamp.toUpperCase()}`]
      .map((n) => path.join(tmp, n));
    for (const d of [staleCache, liveCache, ...nearMisses]) { fs.mkdirSync(d); fs.writeFileSync(path.join(d, 'entry'), 'x'); }
    let r, sweep;
    try {
      r = spawnSync(process.execPath, [path.join(t, 'all.js'), '--only', names.join(',')], { cwd: dir, encoding: 'utf8', timeout: 120000,
        // (no NODE_COMPILE_CACHE of the caller's: the runner makes its own, which is checked below as well)
        env: tmpEnv(Object.assign(homeEnv(ownHome), { CLOADM_USER_CONFIG_REPORTS: reports, NODE_COMPILE_CACHE: '' })) });
      sweep = { deadPid, staleGone: !fs.existsSync(staleCache), liveKept: fs.existsSync(path.join(liveCache, 'entry')),
        nearMissesGone: nearMisses.filter((d) => !fs.existsSync(path.join(d, 'entry'))).map((d) => path.basename(d)) };
      // then a directory the caller set, named like a dead runner's (made only now, as the run above would sweep it): it is
      // the caller's, so it is kept. (It sits in the runs' own temporary directory, so no other runner can sweep it.)
      fs.mkdirSync(callerCache); fs.writeFileSync(path.join(callerCache, 'entry'), 'x');
      const callerReports = path.join(dir, 'caller-reports');
      fs.mkdirSync(callerReports);
      const rc = spawnSync(process.execPath, [path.join(t, 'all.js'), '--only', control], { cwd: dir, encoding: 'utf8', timeout: 120000,
        env: tmpEnv(Object.assign(homeEnv(ownHome), { CLOADM_USER_CONFIG_REPORTS: callerReports, NODE_COMPILE_CACHE: callerCache })) });
      sweep.callerRun = rc.status;
      sweep.callerKept = fs.existsSync(path.join(callerCache, 'entry'));
    } finally { for (const d of [staleCache, liveCache, callerCache, ...nearMisses]) fs.rmSync(d, { recursive: true, force: true }); }
    const got = Object.fromEntries(names.map((f) => { try { return [f, JSON.parse(fs.readFileSync(path.join(reports, f + '.json'), 'utf8'))]; } catch (e) { return [f, null]; } }));
    return { r, got, control, ownHome, sweep, tmp };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})();
{
  const { r, got, control, ownHome, sweep, tmp } = gate;
  check('the gate (a scratch copy of tests/all.js) ran the stand-ins and passed', r.status === 0 && serverSuites.every((f) => got[f]), `exit ${r.status}: ${(r.stdout + r.stderr).split('\n').slice(-4).join(' | ')}`);
  const bad = serverSuites.filter((f) => { const g = got[f]; return !g || g.home === ownHome || g.config === null || g.xdgConfig !== g.config || g.userprofile !== g.home
    || g.xdg !== path.join(g.home, '.config') || g.appdata !== path.join(g.home, 'AppData'); });
  check('the gate starts every suite that starts a server under a HOME of its own (HOME, USERPROFILE, XDG_CONFIG_HOME, APPDATA) with a config.json there',
    bad.length === 0, bad.map((f) => `${f}: ${JSON.stringify(got[f])}`).join('; '));
  const configs = [...new Set(serverSuites.map((f) => got[f] && got[f].config))];
  let parses = true;
  try { JSON.parse(configs[0]); } catch (e) { parses = false; }
  check('...and that config.json is not JSON (one config for all of them)', configs.length === 1 && typeof configs[0] === 'string' && !parses, JSON.stringify(configs));
  check('...while an ordinary suite gets the HOME it was given (the broken one is for the server suites)', !!got[control] && got[control].home === ownHome && got[control].config === null, JSON.stringify(got[control]));
  check('...and the runner removes that HOME when it is done', serverSuites.every((f) => !got[f] || !fs.existsSync(got[f].home)), serverSuites.map((f) => got[f] && got[f].home).filter((h) => h && fs.existsSync(h)).join(', '));
  // the runner's other directory of its own: Node's compile cache (tests/all.js, NODE_COMPILE_CACHE), one for every suite
  // of the run, in the temporary directory, removed with the run
  const caches = [...new Set(Object.values(got).map((g) => g && g.compileCache))];
  check('the runner gives every suite one compile cache of its own, in the temporary directory, and removes it when it is done',
    caches.length === 1 && typeof caches[0] === 'string' && path.dirname(caches[0]) === tmp && !fs.existsSync(caches[0]), JSON.stringify(caches));
  // ...whose name carries the runner's pid, so a later run can tell a killed runner's cache from a live one's
  check('...named for the runner\'s pid (cloadm-compile-cache-<pid>-...)', caches.length === 1 && typeof caches[0] === 'string' && /^cloadm-compile-cache-\d+-[0-9a-z]+$/.test(path.basename(caches[0])), JSON.stringify(caches));
  check('the runner sweeps a compile cache left by a runner that is gone (a SIGKILL never reaches its exit handler)', sweep.staleGone, JSON.stringify(sweep));
  check('...and keeps one whose runner is still alive', sweep.liveKept, JSON.stringify(sweep));
  check('...and only names that are exactly a runner\'s (cloadm-compile-cache-<pid>-<base 36>): near misses with a dead pid survive', sweep.nearMissesGone.length === 0, JSON.stringify(sweep));
  check('...and a NODE_COMPILE_CACHE the caller set, whatever its name', sweep.callerRun === 0 && sweep.callerKept, JSON.stringify(sweep));
}
const CONFIGS = [
  { name: 'a config naming a ROM file that is gone', body: (h) => JSON.stringify({ roms: [path.join(h, 'gone', 'roms.zip')] }), says: /roms\.zip/, suites: ['success-paths.test.js'] },
  // the very config the gate gives the server suites, so the hazard shown here is the one their pass in the gate rules out
  { name: 'a config.json that is not JSON (the one the gate gives the server suites)', body: () => (gate.got[serverSuites[0]] || {}).config || '{ "roms": [ not json', says: /config\.json/, suites: [] },
];
for (const c of CONFIGS) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-broken-home-'));
  try {
    fs.mkdirSync(path.join(home, '.config', 'cloadm'), { recursive: true });
    fs.writeFileSync(configIn(home), c.body(home));
    const env = homeEnv(home);
    const srv = spawnSync(process.execPath, [path.join(ROOT, 'cli', 'cloadm.js'), '--serve'], { cwd: ROOT, env, input: '', encoding: 'utf8', timeout: 60000 });
    check(`${c.name}: a server started under that HOME reads it and fails, naming it (the hazard is real)`,
      srv.status !== 0 && c.says.test(srv.stderr), `exit ${srv.status}: ${srv.stderr.slice(0, 200)}`);
    for (const suite of c.suites) {
      const r = spawnSync(process.execPath, [path.join(__dirname, suite)], { cwd: ROOT, env, encoding: 'utf8', timeout: 300000, maxBuffer: 64 << 20 });
      // exit 0 and its own last line saying so: a suite that stopped early (a server that died, nothing left pending) has not passed
      const said = /^(all(?: [\w-]+)* passed|(\d+)\/\2(?: [\w-]+)* passed)\s*$/m.test(r.stdout);   // "all passed", "202/202 MCP checks passed"
      check(`${c.name}: ${suite} still passes`, r.status === 0 && said, `exit ${r.status}${said ? '' : ', no pass line'}: ${(r.stdout.match(/^FAIL .*/gm) || []).slice(0, 3).join(' | ')}`);
    }
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
}

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
