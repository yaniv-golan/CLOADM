// Messages say only what is true where they are read. The page keeps opened files in "your Library"; the command
// line and the MCP server have no Library the person sees, so a disk that is stored but cannot go in a drive is not
// said to be "saved to your Library" there (Session's `library` option: the page's words by default, null for the
// command line and the MCP tools). A snapshot from a newer CLOADM says how to get one wherever it is read (the page,
// the command line or the plugin), not only "reload the page". The MCP server's instructions name every CPU the
// assembler takes (6809, 6309, 6803).
// Run: node tests/host-words.test.js
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const Emu = require('./load')();

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-host-words-'));

(async () => {
  // a DMK whose first ID address mark pointer points at no ID mark: it is stored, then refused by the drive
  const bad = Emu.blankDisk('dmk', 40, 2);
  bad[16] = 0xFF; bad[17] = 0xBF;
  const file = path.join(TMP, 'idam.dmk');
  fs.writeFileSync(file, bad);
  const r = spawnSync(process.execPath, [path.join(ROOT, 'cli', 'cloadm.js'), '--load', file], { cwd: ROOT, encoding: 'utf8' });
  check('the command line: a disk that cannot go in the drive says so, with no Library it does not have',
    r.status !== 0 && /idam\.dmk was not put in drive 0: .*IDAM pointer/.test(r.stderr) && !/Library/.test(r.stderr), r.stderr);
  // the page's Session (the default words): the same disk names the Library it was saved to
  {
    const s = new Emu.Session({ welcomeMenu: false });
    s.switchMachine('dragon64');
    let msg = '';
    try { await s.drives.importImage('idam.dmk', new Uint8Array(bad), 0); } catch (e) { msg = e.message; }
    check('the page\'s Session: the same disk says it was saved to your Library but not put in drive 0', /^idam\.dmk was saved to your Library but not put in drive 0: /.test(msg), msg);
  }
  {
    const s = new Emu.Session({ welcomeMenu: false, library: null });
    s.switchMachine('dragon64');
    let msg = '';
    try { await s.drives.importImage('idam.dmk', new Uint8Array(bad), 0); } catch (e) { msg = e.message; }
    check('a Session with no Library (library: null): "was not put in drive 0", no Library named', /^idam\.dmk was not put in drive 0: /.test(msg) && !/Library/.test(msg), msg);
  }
  // the MCP tools' Session has no Library either (js/mcp/tools.js passes library: null): insert_disk (the local
  // server's, js/mcp/local-tools.js) says the same
  {
    const { createLocalToolbox } = await import('../js/mcp/local-tools.js');
    const host = { roms: () => [], readMedia: (p) => ({ name: p, bytes: new Uint8Array(bad) }) };
    const box = createLocalToolbox(host);
    const booted = await box.call('boot', { model: 'dragon64' });
    const id = booted.ok && booted.data.machine.machine_id;
    const r2 = await box.call('insert_disk', { machine_id: id, path: 'idam.dmk' });
    const detail = r2.ok ? '(inserted)' : `${r2.error.code}: ${r2.error.detail}`;
    check('the MCP tools: insert_disk of the same disk says "was not put in drive 0", with no Library named', !r2.ok && /idam\.dmk was not put in drive 0: /.test(r2.error.detail) && !/Library/.test(detail), detail);
  }
  // a NitrOS-9 boot of a stored image that fails (here: not a CoCo 3) says where the image is, by the Session's words
  for (const [opts, want, what] of [[{}, /^n9\.dsk was saved to your Library but not booted: NitrOS-9 boots here on the CoCo 3/, 'the page\'s Session: "saved to your Library but not booted"'],
    [{ library: null }, /^n9\.dsk was not booted: NitrOS-9 boots here on the CoCo 3/, 'a Session with no Library: "was not booted", no Library named']]) {
    const s = new Emu.Session(Object.assign({ welcomeMenu: false }, opts));
    s.switchMachine('dragon64');
    let msg = '';
    try { await s.bootSaved('n9.dsk', 'disk'); } catch (e) { msg = e.message; }
    check(`bootSaved: ${what}`, want.test(msg) && (opts.library !== null || !/Library/.test(msg)), msg);
  }
  // a snapshot of a newer format, read from the command line: how to get a newer CLOADM, for every host
  {
    const raw = JSON.parse(new TextDecoder().decode(require('zlib').gunzipSync(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'dragon32-v042.cloadm')))));
    raw.version = Emu.SNAPSHOT_VERSION + 1;
    const newer = path.join(TMP, 'newer.cloadm');
    fs.writeFileSync(newer, require('zlib').gzipSync(Buffer.from(JSON.stringify(raw))));
    const c = spawnSync(process.execPath, [path.join(ROOT, 'cli', 'cloadm.js'), '--load-snapshot', newer], { cwd: ROOT, encoding: 'utf8' });
    check('a newer snapshot on the command line: "this CLOADM reads", and how to update on the page, the command line or the plugin',
      c.status !== 0 && /this CLOADM reads version \d+\)\. Open it with a newer CLOADM: reload the page, or update the command-line tool or plugin\./.test(c.stderr) && !/this page reads/.test(c.stderr), c.stderr);
  }
  // the MCP server's instructions: every CPU the assembler takes
  {
    const { instructions } = require('../cli/mcp.js');
    const text = instructions({ has: () => true });
    check('the MCP server\'s instructions name 6809, 6309 and 6803 for assemble_and_load', /6809, 6309 or 6803 assembler with assemble_and_load/.test(text), (text.match(/[^.]*assemble_and_load[^.]*/) || [''])[0]);
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(`\n${n - fail}/${n} passed`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL', e.stack); process.exitCode = 1; });
