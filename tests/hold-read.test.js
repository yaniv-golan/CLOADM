// Whether held keys landed: the CLI's --hold and the MCP tool hold report `seen`, the keyboard scans that saw
// each key while it was held (the CPU's reads of the keyboard rows with the key's column driven low: Machine.scanKeys
// counts them per column), and `read`, true when every key was seen. The guest, docs/examples/framecount.asm, reads
// the matrix once a video field with only SPACE's column (7) driven low, so by construction SPACE held for N fields
// is seen N times and A (column 1) never. A mutant of the one hold (Session.holdKeys) that counts every keyboard read,
// whatever its column, must fail, through the CLI and through the MCP tool.
// Run: node tests/hold-read.test.js
const fs = require('fs'), os = require('os'), path = require('path'), url = require('url');
const { spawnSync } = require('child_process');
const Emu = require('./load')();
const { mutantCli, mutantModule } = require('./mutant-copy.js');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-holdread-'));
const SESSION_MUTANT = mutantModule(TMP, 'js/session.js', 'const scans = () => keys.map((k) => m.colScans[m.keyPos[k][1]]), was = scans();', 'const scans = () => keys.map(() => m.keyScans), was = scans();');
const GUEST = path.join(ROOT, 'docs', 'examples', 'framecount.asm');
const run = (cli, args, json = true) => {
  const r = spawnSync(process.execPath, [cli, ...(json ? ['--json'] : []), ...args], { encoding: 'utf8' });
  let o = null; if (json) { try { o = JSON.parse(r.stdout); } catch (e) { o = { unparsable: r.stdout + r.stderr }; } }
  return { code: r.status, json: o, err: r.stderr };
};
function cliChecks(cli) {
  const bad = [];
  const r = run(cli, ['--asm', GUEST, '--frames', '8', '--hold', 'SPACE:5', '--hold', 'A:5', '--hold', 'SPACE+A:3', '--hold', 'SPACE:until=mem:0x3101=30']);
  const h = (r.json.steps || []).filter((s) => s.step === 'hold');
  const want = [[{ SPACE: 5 }, true], [{ A: 0 }, false], [{ SPACE: 3, A: 0 }, false]];
  want.forEach(([seen, read], i) => { if (!h[i] || JSON.stringify(h[i].seen) !== JSON.stringify(seen) || h[i].read !== read) bad.push(`hold ${i}: ${JSON.stringify(h[i])}`); });
  if (!(h[3] && h[3].met && h[3].read && h[3].seen.SPACE === h[3].frames)) bad.push(`hold until: ${JSON.stringify(h[3])}`);
  return bad;
}
const cli = path.join(ROOT, 'cli', 'cloadm.js');
const real = cliChecks(cli);
check('--hold: seen counts the scans of each key\'s column while held (SPACE 5 of 5, A 0), read is whether every key was seen; hold until= too', !real.length, real.join('\n'));
{
  const r = run(cli, ['--asm', GUEST, '--frames', '3', '--hold', 'A:4', '--hold', 'SPACE:2'], false);
  const lines = r.err.split('\n').filter((l) => /no keyboard scan saw/.test(l));
  check('without --json, a key no scan saw is said on stderr, once, naming it; a key that was seen says nothing', r.code === 0 && lines.length === 1 && lines[0] === 'cloadm: --hold: no keyboard scan saw A while it was held: the program did not read that key', r.err);
  // the hold is the Session's (Session.holdKeys), the MCP server's too: its mutant, called by a copy of the CLI
  const mutant = SESSION_MUTANT && mutantCli(TMP, 'await this.s.holdKeys(', `await (await import(${JSON.stringify(url.pathToFileURL(SESSION_MUTANT).href)})).Session.prototype.holdKeys.call(this.s, `);
  check('mutant (every keyboard read counted, whatever its column) is in Session.holdKeys, and the CLI holds through it', !!mutant);
  if (mutant) check('mutant: the CLI\'s hold counting every keyboard read fails these checks', cliChecks(mutant).length > 0);
}
// ---------------- MCP hold ----------------
async function mcpChecks(sessionFile) {
  const T = await import(url.pathToFileURL(path.join(ROOT, 'js', 'mcp', 'tools.js')).href), bad = [];
  const own = new Emu.Session({ welcomeMenu: false });
  // (a mutant Session's hold, on this Session: the one the tools call)
  if (sessionFile) own.holdKeys = (await import(url.pathToFileURL(sessionFile).href)).Session.prototype.holdKeys;
  own.switchMachine('dragon64', {}, { menu: false });
  own.runAssembled(Emu.assemble(fs.readFileSync(GUEST, 'utf8'), '6809'));
  own.runFrames(8);
  const tb = T.createToolbox({ roms: () => [], png: () => new Uint8Array(0), program: () => null, now: () => 0, date: () => new Date(0), yield: () => new Promise(setImmediate) }, { session: own });
  const a = await tb.call('hold', { machine_id: 'm1', keys: ['SPACE'], frames: 5 });
  const b = await tb.call('hold', { machine_id: 'm1', keys: ['A', 'SPACE'], frames: 3 });
  const c = await tb.call('hold', { machine_id: 'm1', joystick: { x: 10 }, frames: 1 });
  if (!(a.ok && JSON.stringify(a.data.seen) === '{"SPACE":5}' && a.data.read === true)) bad.push(`SPACE: ${JSON.stringify(a.data || a.error)}`);
  if (!(b.ok && JSON.stringify(b.data.seen) === '{"A":0,"SPACE":3}' && b.data.read === false)) bad.push(`A+SPACE: ${JSON.stringify(b.data || b.error)}`);
  if (!(c.ok && !('seen' in c.data) && !('read' in c.data))) bad.push(`joystick only: ${JSON.stringify(c.data || c.error)}`);
  return bad;
}
(async () => {
  const bad = await mcpChecks(null);
  check('MCP hold: seen per key (SPACE 5, A 0) and read; a joystick-only press has neither', !bad.length, bad.join('\n'));
  if (SESSION_MUTANT) check('mutant: the MCP server\'s hold counting every keyboard read fails', (await mcpChecks(SESSION_MUTANT)).length > 0);
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fail ? `${fail} FAILED` : `${n}/${n} hold-read checks passed`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log(`FAIL ${e.stack}`); process.exitCode = 1; });
