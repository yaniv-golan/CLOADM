// The suite does not depend on the person's own CLOADM settings. The command line's server (--mcp, --serve) reads
// ~/.config/cloadm/config.json and the ROMs stored beside it, so a suite that starts one must give it a HOME of its own
// (tests/home.js isolateHome, or HOME in the env it spawns with); otherwise a config that names a ROM file that is gone
// fails the suite on that person's machine and nowhere else. Checked two ways:
//  * every suite that starts a server isolates HOME (read from the files, so a new one cannot forget);
//  * with HOME at a broken config, a bare server does fail (the hazard is real), and the suites that had no HOME of
//    their own (success-paths, cli-help) still pass.
// Run: node tests/user-config.test.js
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..');

// ---- every suite that starts a server gives it a HOME of its own ----
const suites = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js'));
const servers = suites.filter((f) => /['"]--(mcp|serve)['"]/.test(fs.readFileSync(path.join(__dirname, f), 'utf8')));
const bare = servers.filter((f) => { const s = fs.readFileSync(path.join(__dirname, f), 'utf8'); return !/isolateHome\(/.test(s) && !/\bHOME\s*[:=]/.test(s); });
check(`every suite that starts --mcp or --serve isolates HOME (${servers.length} suites)`, servers.length >= 8 && bare.length === 0, bare.join(', '));

// ---- a broken user config: real for a bare server, harmless to the suites ----
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-broken-home-'));
try {
  fs.mkdirSync(path.join(home, '.config', 'cloadm'), { recursive: true });
  fs.writeFileSync(path.join(home, '.config', 'cloadm', 'config.json'), JSON.stringify({ roms: [path.join(home, 'gone', 'roms.zip')] }));
  const env = Object.assign({}, process.env, { HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'AppData'), XDG_CONFIG_HOME: path.join(home, '.config') });
  const srv = spawnSync(process.execPath, [path.join(ROOT, 'cli', 'cloadm.js'), '--serve'], { cwd: ROOT, env, input: '', encoding: 'utf8', timeout: 60000 });
  check('a server started under that HOME reads the broken config and fails on the missing ROM file (the hazard is real)',
    srv.status !== 0 && /roms\.zip/.test(srv.stderr), `exit ${srv.status}: ${srv.stderr.slice(0, 200)}`);
  for (const suite of ['success-paths.test.js', 'cli-help.test.js']) {
    const r = spawnSync(process.execPath, [path.join(__dirname, suite)], { cwd: ROOT, env, encoding: 'utf8', timeout: 200000, maxBuffer: 64 << 20 });
    check(`${suite} passes with HOME at a broken CLOADM config`, r.status === 0, `exit ${r.status}: ${(r.stdout.match(/^FAIL .*/gm) || []).slice(0, 3).join(' | ')}`);
  }
} finally { fs.rmSync(home, { recursive: true, force: true }); }

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
