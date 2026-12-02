// Run: node tests/cli-parity.test.js
//
// What the MCP server could do and the command line could not, now on both, with the same limits (js/debugger.js
// DEBUG_LIMITS), checked side by side on the same program:
//  - the joystick: --hold joy=X,Y / fire (ljoy, lfire) against hold { joystick }: Minesweeper's cursor walks the same;
//    centred and let go after; a machine without a joystick port refuses it;
//  - --find PATTERN[:LO-HI] against find_bytes: the same matches, the same truncation at 64;
//  - --printout [FILE]: what a program printed through the bit-banger, as text (the page's Printer box);
//  - --diff-ram NAME:WITH between two saved copies, as memory_diff's `with`; at most 8 save-ram names;
//  - --watch none removes the watchpoints; at most 16;
//  - --set-registers sets several at once (the former --set-register is gone).
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const Emu = require('./load')();
const T = require('../js/mcp/tools.js'), LT = require('../js/mcp/local-tools.js');

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const J = JSON.stringify;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-cli-parity-'));
const cli = (args) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }); let json = null; try { json = JSON.parse(r.stdout); } catch (e) { /* none */ } return { code: r.status, json, err: r.stderr, out: r.stdout }; };
const step = (r, name, i = 0) => (r.json ? r.json.steps.filter((x) => x.step === name)[i] : undefined);
const host = { roms: () => [], png: () => new Uint8Array(0), program: (f) => new Uint8Array(fs.readFileSync(path.join(ROOT, f))), now: () => 0, date: () => new Date(0), yield: () => new Promise(setImmediate) };
const boot = async (model = 'coco') => { const tb = LT.createLocalToolbox(host); const b = await tb.call('boot', { model, roms: false }); return { tb, id: b.data.machine.machine_id }; };

(async () => {
  // ---------------- the joystick: Minesweeper's cursor ----------------
  {
    const ms = Emu.assemble(fs.readFileSync(path.join(ROOT, 'examples/minesweeper.asm'), 'utf8'), '6809', { include: (f) => fs.readFileSync(path.join(ROOT, 'examples', f), 'utf8') });
    const CURX = ms.symbols.get('CURX');
    const c = cli(['-m', 'coco', '--load', 'examples/minesweeper.json', '--frames', '30', '--type', ' ', '--frames', '10', '--hold', 'joy=0,32:12', '--frames', '30', '--peek', `${CURX}:2`]);
    const held = step(c, 'hold'), pk = step(c, 'peek');
    const { tb, id } = await boot();
    await tb.call('run_frames', { machine_id: id, frames: 2 });
    await tb.call('load', { machine_id: id, path: 'examples/minesweeper.json' });
    await tb.call('run_frames', { machine_id: id, frames: 30 });
    await tb.call('type_text', { machine_id: id, text: ' ' });
    await tb.call('run_frames', { machine_id: id, frames: 10 });
    const mh = await tb.call('hold', { machine_id: id, joystick: { x: 0, y: 32 }, frames: 12 });
    await tb.call('run_frames', { machine_id: id, frames: 30 });
    const mp = await tb.call('peek', { machine_id: id, address: CURX, length: 2 });
    const mcx = mp.ok ? mp.data.machine_output.hex[0] : '';
    check('the joystick: --hold joy=0,32 for 12 frames walks Minesweeper\'s cursor one square left (3 to 2) as hold { joystick } does, and lets go (30 frames later it is still there)', c.code === 0 && held && J(held.joystick) === J({ right: { x: 0, y: 32 } })
      && pk.bytes[0] === 2 && mh.ok && mcx.startsWith(`$${CURX.toString(16).toUpperCase().padStart(4, '0')}: ${pk.bytes[0].toString(16).toUpperCase().padStart(2, '0')}`), J({ cli: pk && pk.bytes, mcp: mcx, err: c.err }));
    const s = new Emu.Session({ welcomeMenu: false });
    s.switchMachine('coco', {}, { menu: false });
    const before = J([s.shownMachine.joy, s.shownMachine.fire]);
    const mc = cli(['-m', 'mc10', '--hold', 'joy=1,2+fire:2']);
    check('a machine without a joystick port refuses it (exit 3, rejected)', mc.code === 3 && mc.json.error.code === 'rejected' && /has no joystick port/.test(mc.json.error.message), mc.code === 3 ? '' : mc.out.slice(-300));
    const both = cli(['-m', 'coco', '--hold', 'ljoy=63,0+lfire+joy=5,6:2']);
    check('ljoy and lfire for the left stick, beside the right one; no keys needed', both.code === 0 && J(step(both, 'hold').joystick) === J({ left: { x: 63, y: 0, fire: true }, right: { x: 5, y: 6 } }) && before.length > 0, both.code ? both.out.slice(-300) : '');
    // through the machine: a program (tests/fixtures/joystick-ports.asm) reads the comparator for each stick's x at the
    // middle and the fire bits, and sets $3102 only when the left stick is high, the right one low and left fire down
    const JP = path.join(__dirname, 'fixtures', 'joystick-ports.asm');
    const ports = cli(['-m', 'coco', '--asm', JP, '--frames', '2', '--hold', 'ljoy=63,0+lfire+joy=5,6:20:until=mem:0x3102=1']);
    const right = cli(['-m', 'coco', '--asm', JP, '--frames', '2', '--hold', 'joy=63,6+fire:20:until=mem:0x3102=1']);
    check('the machine sees each stick on its own port: ljoy and lfire move the left one, joy the right (the program\'s flag set); the right stick alone does not set it',
      ports.code === 0 && right.code === 1, J([ports.code, ports.json && ports.json.error, right.code]));
    const bad = cli(['--hold', 'joy=64,0']);
    check('joy= out of range is a usage error', bad.code === 2 && /joy=X,Y takes X and Y from 0 to 63/.test(bad.json.error.message), bad.code === 2 ? '' : bad.out.slice(-300));
  }

  // ---------------- --find against find_bytes ----------------
  {
    const c = cli(['-m', 'coco', '--load', 'examples/liza.json', '--frames', '5', '--find', 'BD ?? ??:0x3000-0x3FFF', '--find', '00 00', '--find', '?? BD:0x3000-0x3FFF']);
    const f1 = step(c, 'find'), f2 = step(c, 'find', 1), f3 = step(c, 'find', 2);
    const { tb, id } = await boot();
    await tb.call('run_frames', { machine_id: id, frames: 2 });
    await tb.call('load', { machine_id: id, path: 'examples/liza.json' });
    await tb.call('run_frames', { machine_id: id, frames: 5 });
    const m1 = await tb.call('find_bytes', { machine_id: id, pattern: 'BD ?? ??', from: '$3000', to: '$3FFF' });
    const m2 = await tb.call('find_bytes', { machine_id: id, pattern: '0000' });
    const m3 = await tb.call('find_bytes', { machine_id: id, pattern: '??BD', from: 0x3000, to: 0x3FFF });
    check('--find and find_bytes: the same matches (JSR extended in LIZA), the same pattern text', c.code === 0 && f1.matches.length > 0 && J(f1.matches.map((a) => Emu.hex(a))) === J(m1.data.matches) && f1.pattern === m1.data.pattern && f1.truncated === m1.data.truncated,
      J({ cli: f1 && f1.matches.slice(0, 4), mcp: m1.data && m1.data.matches.slice(0, 4) }));
    check('a pattern that starts with ??: the same matches, each one byte before a $BD', f3.matches.length > 0 && J(f3.matches.map((a) => Emu.hex(a))) === J(m3.data.matches) && J(f3.matches) === J(f1.matches.filter((a) => a > 0x3000).map((a) => a - 1)), J({ f3: f3.matches.length, m3: m3.data.matches.length }));
    check('both stop at 64 matches and say so', f2.matches.length === Emu.DEBUG_LIMITS.findMatches && f2.truncated && m2.data.matches.length === 64 && m2.data.truncated);
    // LO is a bound: the JSR matches LIZA has from $3000 up, searched from just past the first, leave the first out
    const all = f1.matches, lo = all[0] + 1, from = cli(['-m', 'coco', '--load', 'examples/liza.json', '--frames', '5', '--find', `BD ?? ??:${lo}-0x3FFF`]);
    const fl = step(from, 'find');
    check('--find from LO: no match below LO, the ones from LO on as the whole search found them', fl && fl.from === lo && fl.matches.every((a) => a >= lo) && J(fl.matches) === J(all.filter((a) => a >= lo)) && fl.matches.length === all.length - 1, J([lo, fl && fl.matches.slice(0, 3)]));
    const bad = cli(['--find', 'XY']);
    check('--find with a pattern that is not hex: usage error, the pattern rules said', bad.code === 2 && /a byte pattern is 1 to 32 bytes in hex, \?\? for any byte/.test(bad.json.error.message), bad.code === 2 ? '' : bad.out.slice(-300));
  }

  // ---------------- --printout ----------------
  {
    const src = path.join(TMP, 'print.asm');
    fs.writeFileSync(src, fs.readFileSync(path.join(__dirname, 'stub-printer.test.js'), 'utf8').match(/const PRINT_OK = `([\s\S]*?)`;/)[1]);
    const c = cli(['-m', 'coco', '--asm', src, '--wait-for', 'mem:0x3100=255', '--printout', '--printout', path.join(TMP, 'out.txt')]);
    const p1 = step(c, 'printout'), p2 = step(c, 'printout', 1);
    check('--printout: what the program printed, as text; with FILE, written there', c.code === 0 && p1.text === 'OK' && p1.lines === 1 && p2.file && fs.readFileSync(path.join(TMP, 'out.txt'), 'utf8') === 'OK', J({ p1, p2, err: c.err }));
    const none = cli(['-m', 'coco', '--printout']);
    check('--printout with nothing printed: empty text, no lines', none.code === 0 && step(none, 'printout').text === '' && step(none, 'printout').lines === 0, none.code ? none.out.slice(-200) : '');
  }

  // ---------------- --diff-ram NAME:WITH, the 8 names ----------------
  {
    const c = cli(['-m', 'coco', '--poke', '0x4000=1', '--save-ram', 'a', '--poke', '0x4000=2,3', '--save-ram', 'b', '--poke', '0x4000=9', '--diff-ram', 'a:b', '--diff-ram', 'a']);
    const ab = step(c, 'diff-ram'), an = step(c, 'diff-ram', 1);
    const { tb, id } = await boot();
    await tb.call('poke', { machine_id: id, address: 0x4000, bytes: [1] });
    await tb.call('memory_diff', { machine_id: id, save: 'a' });
    await tb.call('poke', { machine_id: id, address: 0x4000, bytes: [2, 3] });
    await tb.call('memory_diff', { machine_id: id, save: 'b' });
    const mab = await tb.call('memory_diff', { machine_id: id, against: 'a', with: 'b' });
    check('--diff-ram a:b compares two saved copies as memory_diff\'s with does: the same ranges', c.code === 0 && ab.with === 'b' && ab.changed === 2 && mab.ok && mab.data.changed === ab.changed
      && ab.ranges[0].old === mab.data.ranges[0].old && ab.ranges[0].new === '02 03' && an.with === 'now' && an.ranges[0].new === '09 03', J({ ab, an, mab: mab.data }));
    const nine = cli(['-m', 'coco', ...Array.from({ length: 9 }, (_, i) => ['--save-ram', `r${i}`]).flat()]);
    check('at most 8 save-ram names, as memory_diff (saving over one is fine)', nine.code === 2 && /at most 8 memory copies/.test(nine.json.error.message)
      && cli(['-m', 'coco', '--save-ram', 'x', '--save-ram', 'x']).code === 0, nine.code === 2 ? '' : nine.out.slice(-300));
  }

  // ---------------- --watch none, the 16 ----------------
  {
    const src = path.join(TMP, 'w.asm');
    fs.writeFileSync(src, '        ORG $3000\nLOOP    INC $4000\n        BRA LOOP\n');
    const stops = cli(['-m', 'coco', '--asm', src, '--watch', 'write:0x4000', '--frames', '2']);
    const cleared = cli(['-m', 'coco', '--asm', src, '--watch', 'write:0x4000', '--watch', 'none', '--frames', '2']);
    check('--watch none removes the watchpoints: the write that stopped the run no longer does', stops.code === 0 && step(stops, 'frames').stop && !step(cleared, 'frames').stop && step(cleared, 'watch', 1).watchpoints === 0,
      J([step(stops, 'frames'), step(cleared, 'frames')]).slice(0, 300));
    const many = cli(['-m', 'coco', ...Array.from({ length: 17 }, (_, i) => ['--watch', `write:${0x5000 + i}`]).flat()]);
    check('at most 16 watchpoints, as set_watchpoints', many.code === 2 && /at most 16 watchpoints/.test(many.json.error.message), many.code === 2 ? '' : many.out.slice(-200));
  }

  // ---------------- --set-registers ----------------
  {
    const c = cli(['-m', 'coco', '--set-registers', 'pc=0x3000,a=5,x=$1234', '--registers']);
    const r = step(c, 'registers').registers;
    check('--set-registers sets several at once', c.code === 0 && r.pc === 0x3000 && r.a === 5 && r.x === 0x1234 && J(step(c, 'set-registers').set) === J({ pc: 0x3000, a: 5, x: 0x1234 }), J(r));
    const twice = cli(['--set-registers', 'a=1,a=2']);
    const old = cli(['--set-register', 'a=1']);
    check('a register given twice is a usage error; --set-register is gone', twice.code === 2 && /a is given twice/.test(twice.json.error.message) && old.code === 2, twice.code === 2 ? '' : twice.out.slice(-200));
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  process.exitCode = fail ? 1 : 0;
  console.log(fail ? `\n${fail} FAILED` : '\nall cli-parity checks passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
