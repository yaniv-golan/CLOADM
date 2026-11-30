// Run: node tests/loadfile-parity.test.js
//
// One reading of a file a front end is given (Session.loadFile, Session.insertTape strict, the drives): the command
// line's --load, --cart, --tape and --disk and the MCP server's load, insert_tape and insert_disk refuse a file of a
// kind they do not take the same way: bad-media (exit 3 on the command line), the same words.
//  - a file of no format: --load and load;
//  - a file that is no tape: --tape and insert_tape (the page's own insertTape still puts it in the deck);
//  - a file that is no disk image: --disk and insert_disk;
//  - a file that is no cartridge: --cart;
//  - run given for a file that is no BASIC listing: load's bad-argument (not-a-listing);
//  - a program: loadFile gives its kind and no listing (a listing's text needs BASIC ROMs, which tests never have).
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const Emu = require('./load')();
const M = require('../cli/mcp.js'), LT = require('../js/mcp/local-tools.js');

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const J = JSON.stringify;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-loadfile-'));
const at = (f) => path.join(TMP, f);
const cli = (args) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }); let json = null; try { json = JSON.parse(r.stdout); } catch (e) { /* none */ } return { code: r.status, json }; };
// the words after the file's name (the command line names the step, the MCP server the file)
const words = (t) => String(t).replace(/^.*?junk\.\w+: /, '');

(async () => {
  fs.writeFileSync(at('junk.xyz'), Buffer.from('this is no program at all'));
  fs.writeFileSync(at('junk.cas'), Buffer.from('this is no tape at all'));
  fs.writeFileSync(at('junk.vdk'), Buffer.from('this is no disk at all'));
  fs.writeFileSync(at('hello.bas'), '10 PRINT "HELLO"\n');
  fs.writeFileSync(at('prog.bin'), Emu.toBinary(Emu.assemble(' ORG $3000\nS BRA S\n END S\n', '6809'), { format: 'decb' }));
  const tb = LT.createLocalToolbox(M.nodeHost({ mediaRoot: TMP, roms: [] }));
  const D = { machine_id: (await tb.call('boot', { model: 'dragon64', roms: false })).data.machine.machine_id };
  const same = (name, c, t, re) => check(`${name}: exit 3 bad-media and bad-media, the same words`, c.code === 3 && c.json.error.code === 'bad-media' && !t.ok && t.error.code === 'bad-media'
    && re.test(c.json.error.message) && words(c.json.error.message) === words(t.error.detail), J([c.json && c.json.error, t.error]));

  same('a file of no format: --load and load', cli(['--load', at('junk.xyz')]), await tb.call('load', Object.assign({ path: 'junk.xyz' }, D)), /not a file load takes \(25 bytes of no format it knows\)/);
  same('a file that is no tape: --tape and insert_tape', cli(['--tape', at('junk.cas')]), await tb.call('insert_tape', Object.assign({ path: 'junk.cas' }, D)), /not a tape \(\.cas or a \.wav recording\); it reads as raw/);
  same('a file that is no disk image: --disk and insert_disk', cli(['--disk', at('junk.vdk')]), await tb.call('insert_disk', Object.assign({ path: 'junk.vdk' }, D)), /not a disk image CLOADM can read/);
  const cart = cli(['--cart', at('hello.bas')]);
  check('a file that is no cartridge: --cart exit 3 bad-media, saying what it reads as', cart.code === 3 && cart.json.error.code === 'bad-media' && /hello\.bas: not a cartridge ROM image \(it reads as basictext\)/.test(cart.json.error.message), J(cart.json && cart.json.error));

  const run = await tb.call('load', Object.assign({ path: 'prog.bin', run: false }, D));
  check('run given for a file that is no BASIC listing: bad-argument', !run.ok && run.error.code === 'bad-argument' && /goes with a BASIC listing/.test(run.error.detail), J(run.error));
  {
    const s = new Emu.Session({ welcomeMenu: false });
    s.switchMachine('dragon64', {}, { menu: false });
    const r = await s.loadFile('prog.bin', fs.readFileSync(at('prog.bin')));
    const page = s.insertTape('junk.cas', fs.readFileSync(at('junk.cas')));
    check('a program: loadFile gives its kind, no listing, and starts it; the page\'s insertTape (not strict) still takes a file that is no tape', r.kind === 'binary' && r.listing === null && s.shownMachine.cpu.pc >= 0x3000 && /junk\.cas/.test(page), J([r.kind, r.listing, page]));
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  process.exitCode = fail ? 1 : 0;
  console.log(fail ? `\n${fail} FAILED` : '\nall loadfile-parity checks passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
