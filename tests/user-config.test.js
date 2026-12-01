// The suite does not depend on the person's own CLOADM settings. The command line's server (--mcp, --serve) reads
// ~/.config/cloadm/config.json and the ROMs stored beside it, so a suite that starts one must give it a HOME of its own
// (tests/home.js isolateHome, or HOME in the env it spawns with); otherwise a config that names a ROM file that is gone
// fails the suite on that person's machine and nowhere else. Checked two ways:
//  * every file under tests/ that starts a server isolates HOME (read from the files, so a new suite, helper or runner
//    cannot forget);
//  * with HOME at a broken config (a ROM file gone, or not JSON), a bare server does fail (the hazard is real), and
//    every suite that starts a server still passes under it.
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
// reads it whatever flags it is given, EVERY suite the scan above found starting a server still passes (taken from the
// scan, so a new one is run here too); under the missing ROM file, success-paths (its server reads the config's ROMs).
const serverSuites = servers.map((f) => path.relative(__dirname, f)).filter((f) => f.endsWith('.test.js') && f !== path.basename(__filename));
check(`the suites that start a server, run below under a broken config (${serverSuites.join(', ')})`,
  serverSuites.length >= 8 && ['success-paths.test.js', 'typed-listing.test.js', 'mcp.test.js'].every((s) => serverSuites.includes(s)));
const CONFIGS = [
  { name: 'a config naming a ROM file that is gone', body: (h) => JSON.stringify({ roms: [path.join(h, 'gone', 'roms.zip')] }), says: /roms\.zip/, suites: ['success-paths.test.js'] },
  { name: 'a config.json that is not JSON', body: () => '{ "roms": [ not json', says: /config\.json/, suites: serverSuites },
];
for (const c of CONFIGS) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-broken-home-'));
  try {
    fs.mkdirSync(path.join(home, '.config', 'cloadm'), { recursive: true });
    fs.writeFileSync(path.join(home, '.config', 'cloadm', 'config.json'), c.body(home));
    const env = Object.assign({}, process.env, { HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'AppData'), XDG_CONFIG_HOME: path.join(home, '.config') });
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
