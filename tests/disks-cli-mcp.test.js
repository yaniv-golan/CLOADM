// Run: node tests/disks-cli-mcp.test.js
//
// The disks on the command line and the MCP server, through the same Session drives (js/drives.js):
//  - insert_disk then a program written and started at once runs (docs/examples/diskread.asm reads the disk), not
//    restarted away by the firmware's start: a machine boot gives has run it (Machine.warmUp);
//  - new_disk / --new-disk give the same empty image (a size given, or the first one offered), save_disk / --save-disk
//    write the disk as it is, byte for byte the same on both;
//  - --disk FILE:wp and insert_disk write_protected, write_protect / --write-protect and its :off, eject_disk / --eject;
//  - refusals: a drive that is empty, a drive past 3, a save_disk path of another kind.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const Emu = require('./load')();
const M = require('../cli/mcp.js'), LT = require('../js/mcp/local-tools.js');

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const J = JSON.stringify;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-disks-'));
const at = (f) => path.join(TMP, f);
const cli = (args) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }); let json = null; try { json = JSON.parse(r.stdout); } catch (e) { /* none */ } return { code: r.status, json }; };
const step = (r, n) => (r.json ? r.json.steps.find((x) => x.step === n) : null);
const same = (a, b) => fs.existsSync(at(a)) && fs.existsSync(at(b)) && Buffer.compare(fs.readFileSync(at(a)), fs.readFileSync(at(b))) === 0;

(async () => {
  const tb = LT.createLocalToolbox(M.nodeHost({ mediaRoot: TMP, roms: [] }));
  const boot = async (model = 'dragon64') => ({ machine_id: (await tb.call('boot', { model, roms: false })).data.machine.machine_id });
  fs.writeFileSync(at('blank.vdk'), Emu.blankDisk('vdk', 40, 1));

  // ---- insert_disk, then a program at once: it runs ----
  {
    const D = await boot();
    const ins = await tb.call('insert_disk', Object.assign({ path: 'blank.vdk' }, D));
    await tb.call('assemble_and_load', Object.assign({ source: fs.readFileSync(path.join(ROOT, 'docs/examples/diskread.asm'), 'utf8') }, D));
    await tb.call('run', Object.assign({ target: '$3000' }, D));
    await tb.call('run_frames', Object.assign({ frames: 1 }, D));
    const pc = (await tb.call('registers', D)).data.registers.pc;
    check('insert_disk, then diskread.asm written and started at once: one frame later it runs ($3000 on), not the firmware\'s start at $B100', ins.ok && pc >= 0x3000 && pc < 0x3100 && pc !== 0xB100, `$${pc.toString(16)}`);
  }

  // ---- new_disk and save_disk, the same image as --new-disk and --save-disk ----
  {
    const c = cli(['-m', 'dragon64', '--new-disk', '1=vdk:40:2', '--save-disk', `1=${at('cli-new.vdk')}`]);
    const D = await boot();
    const n = await tb.call('new_disk', Object.assign({ drive: 1, format: 'vdk', tracks: 40, sides: 2 }, D));
    const sv = await tb.call('save_disk', Object.assign({ drive: 1, path: 'mcp-new.vdk' }, D));
    check('--new-disk 1=vdk:40:2 then --save-disk, and new_disk then save_disk: the same empty 40-track double-sided VDK, byte for byte', c.code === 0 && n.ok && sv.ok && same('cli-new.vdk', 'mcp-new.vdk')
      && Buffer.compare(fs.readFileSync(at('mcp-new.vdk')), Buffer.from(Emu.blankDisk('vdk', 40, 2))) === 0, J([c.json && c.json.error, n.error, sv.error]));
    const c2 = cli(['-m', 'coco', '--new-disk', 'jvc', '--save-disk', at('cli-def.dsk')]);
    const D2 = await boot('coco');
    const n2 = await tb.call('new_disk', D2), s2 = await tb.call('save_disk', Object.assign({ path: 'mcp-def.dsk' }, D2));
    check('a new disk with no size: the first the page offers for the machine (a CoCo: JVC, 35 tracks), the same on both', c2.code === 0 && n2.ok && n2.data.format === 'jvc' && n2.data.tracks === 35 && step(c2, 'new-disk').tracks === 35 && s2.ok && same('cli-def.dsk', 'mcp-def.dsk'), J([n2.data, c2.json && c2.json.error]));
  }

  // ---- write-protected, and taken out ----
  {
    const c = cli(['-m', 'dragon64', '--disk', `${at('blank.vdk')}:wp`, '--write-protect', '0:off', '--write-protect', '0', '--eject', '0', '--save-disk', at('none.vdk')]);
    check('--disk FILE:wp, --write-protect 0:off and 0 (each reporting the drive\'s own state, Drives.isWriteProtected), --eject 0, then --save-disk of the empty drive: exit 3, the drive is empty', c.code === 3 && step(c, 'disk').writeProtected === true
      && J(c.json.steps.filter((x) => x.step === 'write-protect').map((x) => x.writeProtected)) === J([false, true]) && step(c, 'eject').drive === 0 && /Drive 0 is empty/.test(c.json.error.message), J(c.json && (c.json.error || c.json.steps)));
    const D = await boot();
    const ins = await tb.call('insert_disk', Object.assign({ path: 'blank.vdk', write_protected: true }, D));
    const off = await tb.call('write_protect', Object.assign({ on: false }, D)), on = await tb.call('write_protect', D);
    const out = await tb.call('eject_disk', D), none = await tb.call('save_disk', Object.assign({ path: 'none.vdk' }, D)), wpEmpty = await tb.call('write_protect', D);
    check('insert_disk write_protected, write_protect on: false and on, eject_disk; then save_disk and write_protect on the empty drive: rejected, the drive is empty',
      ins.ok && ins.data.write_protected === true && off.ok && off.data.write_protected === false && on.data.write_protected === true && out.ok && !none.ok && none.error.code === 'rejected' && /Drive 0 is empty/.test(none.error.detail)
      && !wpEmpty.ok && wpEmpty.error.code === 'rejected', J([ins.error, none.error, wpEmpty.error]));
    // the drive itself (Session.drives.status), through a toolbox on a Session of the test's own
    const own = new Emu.Session({ welcomeMenu: false });
    own.switchMachine('dragon64', {}, { menu: false });
    const ob = LT.createLocalToolbox(M.nodeHost({ mediaRoot: TMP, roms: [] }), { session: own }), O = { machine_id: 'm1' };
    const wp = () => { const d = own.drives.status().drives.find((x) => x.drive === 0); return d ? d.writeProtected : null; };
    await ob.call('insert_disk', Object.assign({ path: 'blank.vdk', write_protected: true }, O));
    const w1 = wp();
    await ob.call('write_protect', Object.assign({ on: false }, O));
    const w2 = wp();
    await ob.call('write_protect', O);
    const w3 = wp();
    await ob.call('eject_disk', O);
    check('the drive itself: write-protected as inserted, writable after on: false, protected again, empty after eject_disk', w1 === true && w2 === false && w3 === true && wp() === null, J([w1, w2, w3, wp()]));
    const far = await tb.call('eject_disk', Object.assign({ drive: 4 }, D)), kind = await tb.call('save_disk', Object.assign({ path: 'x.png' }, D)), farCli = cli(['--eject', '4']);
    check('a drive past 3, and a save_disk path that is no disk image: bad-argument; --eject 4: exit 2', !far.ok && far.error.code === 'bad-argument' && !kind.ok && kind.error.code === 'bad-argument' && farCli.code === 2, J([far.error, kind.error]));
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  process.exitCode = fail ? 1 : 0;
  console.log(fail ? `\n${fail} FAILED` : '\nall disks-cli-mcp checks passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
