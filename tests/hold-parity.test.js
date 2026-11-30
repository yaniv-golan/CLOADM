// Run: node tests/hold-parity.test.js
//
// One hold for the command line's --hold and the MCP server's hold (checkedHold, Session.holdKeys):
//  - the same default, 2 frames (HOLD_FRAMES_DEFAULT): docs/examples/framecount.asm, which reads SPACE once a field,
//    sees it twice from --hold SPACE and from hold { keys: ["SPACE"] };
//  - the same refusals: a key the keyboard does not have, more than 8 keys, a joystick on the MC-10;
//  - a stick given is put back as it was, a stick not given is left as it is (the left stick's own position stays
//    through a hold of the right one, and the other way round), the keys let go;
//  - a call that continues from the agent's own stop says so: run_frames and hold give `resumed`, the stop they
//    continued from; a call with no stop of the agent's to continue from has none.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const Emu = require('./load')();
const M = require('../cli/mcp.js'), LT = require('../js/mcp/local-tools.js');

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const J = JSON.stringify;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-hold-'));
const GUEST = path.join(ROOT, 'docs', 'examples', 'framecount.asm');
const cli = (args) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }); let json = null; try { json = JSON.parse(r.stdout); } catch (e) { /* none */ } return { code: r.status, json }; };
const step = (r, n) => (r.json && r.json.steps ? r.json.steps.find((x) => x.step === n) : null);

(async () => {
  const tb = LT.createLocalToolbox(M.nodeHost({ mediaRoot: TMP, roms: [] }));
  const boot = async (model = 'dragon64') => ({ machine_id: (await tb.call('boot', { model, roms: false })).data.machine.machine_id });

  // ---- the default ----
  {
    const c = cli(['--asm', GUEST, '--frames', '8', '--hold', 'SPACE']);
    const D = await boot();
    await tb.call('assemble_and_run', Object.assign({ source: fs.readFileSync(GUEST, 'utf8') }, D));
    await tb.call('run_frames', Object.assign({ frames: 8 }, D));
    const h = await tb.call('hold', Object.assign({ keys: ['SPACE'] }, D));
    check('the default hold is 2 frames on both: --hold SPACE and hold ["SPACE"] run 2 frames, and the program sees SPACE twice',
      Emu.HOLD_FRAMES_DEFAULT === 2 && c.code === 0 && step(c, 'hold').frames === 2 && step(c, 'hold').seen.SPACE === 2 && h.ok && h.data.frames_run === 2 && h.data.seen.SPACE === 2,
      J([step(c, 'hold'), h.data || h.error]));
  }

  // ---- the same refusals ----
  {
    const D = await boot(), MC = await boot('mc10');
    const nine = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];
    const [k1, k2] = [cli(['--hold', 'NOPE']), await tb.call('hold', Object.assign({ keys: ['NOPE'] }, D))];
    check('a key the keyboard has not: exit 2 untypable, bad-argument, the same words', k1.code === 2 && k1.json.error.code === 'untypable' && !k2.ok && k2.error.code === 'bad-argument'
      && /keyboard has no NOPE key/.test(k1.json.error.message) && /keyboard has no NOPE key/.test(k2.error.detail), J([k1.json && k1.json.error, k2.error]));
    const [n1, n2] = [cli(['--hold', nine.join('+')]), await tb.call('hold', Object.assign({ keys: nine }, D))];
    check('9 keys at once: refused on both (at most 8)', n1.code === 2 && /at most 8/.test(n1.json.error.message) && !n2.ok && n2.error.code === 'bad-argument', J([n1.json && n1.json.error, n2.error]));
    const [j1, j2] = [cli(['-m', 'mc10', '--hold', 'joy=10,10']), await tb.call('hold', Object.assign({ joystick: { x: 10 } }, MC))];
    check('a joystick on the MC-10: rejected on both', j1.code === 3 && j1.json.error.code === 'rejected' && !j2.ok && j2.error.code === 'rejected' && /no joystick port/.test(j1.json.error.message) && /no joystick port/.test(j2.error.detail), J([j1.json && j1.json.error, j2.error]));
  }

  // ---- the sticks, on the Session itself ----
  {
    const own = new Emu.Session({ welcomeMenu: false });
    own.switchMachine('dragon64', {}, { menu: false });
    const m = own.personMachine, ob = LT.createLocalToolbox(M.nodeHost({ mediaRoot: TMP, roms: [] }), { session: own }), O = { machine_id: 'm1' };
    m.joy[0] = [7, 8]; m.joy[1] = [5, 6]; m.fire[1] = true;
    await ob.call('hold', Object.assign({ joystick: { x: 63, fire: true }, frames: 1 }, O));
    const a = J([m.joy[0], m.fire[0], m.joy[1], m.fire[1]]);
    let during = null;
    const h = await own.holdKeys({ keys: ['A'], joystick: { left: { y: 0 } } }, () => { during = J([m.joy[0], m.joy[1], m.keyCols.some((c) => c)]); return 'ran'; }, m);
    const b = J([m.joy[0], m.fire[0], m.joy[1], m.fire[1], m.keyCols.some((c) => c)]);
    check('a stick given is put back as it was and a stick not given left as it is: the right stick held, the left one\'s (5,6) and fire stay; the left held, the right one\'s (7,8) stays',
      a === J([[7, 8], false, [5, 6], true]) && during === J([[7, 8], [5, 0], true]) && b === J([[7, 8], false, [5, 6], true, false]) && h.result === 'ran', J([a, during, b]));
    let threw = null;
    try { await own.holdKeys({ keys: ['A'], joystick: { right: { x: 1 } } }, () => { throw new Error('boom'); }, m); } catch (e) { threw = e.message; }
    check('a run that throws: the keys let go and the stick put back all the same', threw === 'boom' && J(m.joy[0]) === J([7, 8]) && !m.keyCols.some((c) => c), J([threw, m.joy[0]]));
  }

  // ---- resumed ----
  {
    const D = await boot();
    await tb.call('assemble_and_run', Object.assign({ source: fs.readFileSync(GUEST, 'utf8') }, D));
    await tb.call('set_watchpoints', Object.assign({ watchpoints: [{ start: '$3100', access: 'write' }] }, D));
    const s1 = await tb.call('run_frames', Object.assign({ frames: 5 }, D));
    const s2 = await tb.call('run_frames', Object.assign({ frames: 5 }, D));
    const h = await tb.call('hold', Object.assign({ keys: ['SPACE'] }, D));
    await tb.call('set_watchpoints', Object.assign({ watchpoints: [] }, D));
    const after = await tb.call('run_frames', Object.assign({ frames: 1 }, D));   // (continues from hold's stop)
    const plain = await tb.call('run_frames', Object.assign({ frames: 1 }, D));
    check('run_frames after the agent\'s own stop says it resumed, from that stop; so does hold after the next one',
      s1.data.status === 'stopped' && !('resumed' in s1.data) && s2.data.status === 'stopped' && J(s2.data.resumed) === J(s1.data.stop) && h.ok && h.data.status === 'stopped' && J(h.data.resumed) === J(s2.data.stop),
      J([s1.data.stop, s2.data.resumed, h.data && h.data.resumed]));
    const fresh = await tb.call('run_frames', Object.assign({ frames: 1 }, await boot()));
    check('a call continuing from no stop of the agent\'s: no resumed (the first run after the watchpoints are cleared still continues from the last stop)', J(after.data.resumed) === J(h.data.stop) && !('resumed' in plain.data) && !('resumed' in fresh.data), J([plain.data.resumed, fresh.data.resumed]));
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  process.exitCode = fail ? 1 : 0;
  console.log(fail ? `\n${fail} FAILED` : '\nall hold-parity checks passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
