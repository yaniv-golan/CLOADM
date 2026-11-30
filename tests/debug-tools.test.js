// Run: node tests/debug-tools.test.js
//
// The debugging tools for agents: watchpoints, the stop conditions (pc-outside, s-below, illegal-opcode), the
// instruction trace ring, hold-until and the memory diff, in the debugger core (js/debugger.js) and through the
// command line (cli/cloadm.js --watch, --stop-on, --trace-ring, --hold KEYS:until=, --save-ram/--diff-ram). The MCP
// side is in tests/mcp.test.js.
//
// The oracle is the machine's own free run, not the debugger: firmware written here (no ROMs) fills a range, jumps out
// of its code and back, recurses until its stack runs low and then reaches an undefined opcode. A second machine runs
// the same firmware with no debugger, its CPU's trace hook logging every instruction; each stop must come at exactly
// the instruction the free run says (its index in the free run, its address, the registers), the trace ring must be
// the free run's last instructions in order, and a run with conditions set that never fire must leave the instruction
// trace identical to the free run's. memoryDiff is checked on hand-built images whose ranges are worked out by hand.
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const Emu = require('./load')();

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re ? re.test(e.message) : true; } };
const h = (v) => '$' + (v & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');

// FILL writes $2A to $4000-$400F, OUTJ jumps to OUTSIDE ($5000, outside the code) which returns, REC recurses 199
// times (each BSR pushes 2 bytes from S=$7F00), and ILL is an undefined 6809 opcode ($01: NEG direct to the 6809
// core, FCB to the disassembler). Interrupts are off, so nothing but the program runs.
const FIRMWARE = `
        ORG     $3000
START   ORCC    #$50
        LDS     #$7F00
        LDX     #$4000
        LDA     #$2A
FILL    STA     ,X+
        CMPX    #$4010
        BNE     FILL
OUTJ    JSR     OUTSIDE
BACK    LDB     #200
        BSR     REC
ILL     FCB     $01,$80
HALT    BRA     HALT
REC     DECB
        BEQ     RECX
RECB    BSR     REC
RECX    RTS
        ORG     $5000
OUTSIDE RTS
        END     START
`;
const FW = Emu.assemble(FIRMWARE, '6809');
if (!FW.ok) throw new Error('test firmware does not assemble: ' + JSON.stringify(FW.errors));
const sym = (name) => FW.symbols.get(name);
const running = () => { const m = Emu.createMachine('dragon64'); m.injectAndRun(FW.segments, FW.exec); return m; };

// The free run: every instruction until the PC reaches HALT, as the CPU's trace hook sees it before it runs
// (its address, registers, the machine cycle), with the S after it (the next entry's S)
const FREE = (() => {
  const m = running(), log = [];
  m.cpu.trace = (c) => log.push({ pc: c.pc, a: c.a, b: c.b, x: c.x, s: c.s, cc: c.cc, cycles: c.totalCycles });
  for (let f = 0; f < 50 && !log.some((e) => e.pc === sym('HALT')); f++) m.runFrame();
  m.cpu.trace = null;
  return log.slice(0, log.findIndex((e) => e.pc === sym('HALT')) + 1);
})();
check('the free run reaches HALT', FREE.length > 400 && FREE[FREE.length - 1].pc === sym('HALT'), String(FREE.length));

// a debugged machine run frame by frame through its debugger until it stops (or `frames` pass)
function untilStop(d, frames = 50) { for (let f = 0; f < frames; f++) { if (d.runFrame() === false) return true; } return false; }

// ---- 1. a watchpoint stops after the instruction that wrote, at exactly that instruction ----
{
  const m = running(), d = new Emu.Debugger(m);
  d.addWatchpoint(0x4008, 8, { read: false, write: true });
  const stopped = untilStop(d);
  // the oracle: the free run's STA ,X+ with X = $4008 (index i: the stop comes after it, so i + 1 instructions ran)
  const i = FREE.findIndex((e) => e.pc === sym('FILL') && e.x === 0x4008);
  const r = d.stopReason;
  check('watch write $4008-$400F: stops at the write to $4008', stopped && r.kind === 'watchpoint' && r.access === 'write' && r.address === 0x4008 && r.value === 0x2A,
    JSON.stringify(r));
  check('...by the instruction the free run made that write with (STA ,X+ at FILL), after it ran', r.instruction === sym('FILL') && d.steps === i + 1 && m.cpu.pc === FREE[i + 1].pc,
    `instruction ${h(r.instruction)} steps ${d.steps} vs ${i + 1}`);
  d.resume();
  untilStop(d);
  check('continuing stops at the next write in the range ($4009)', d.stopReason.address === 0x4009 && d.steps === FREE.findIndex((e) => e.pc === sym('FILL') && e.x === 0x4009) + 1,
    JSON.stringify(d.stopReason));
  // the byte just past the range, and the byte just before it, are never written by the firmware's fill
  const edge = (start, size) => { const mm = running(), dd = new Emu.Debugger(mm); dd.addWatchpoint(start, size, { read: false, write: true }); return untilStop(dd, 12) ? dd.stopReason : null; };
  const past = edge(0x4010, 1), last = edge(0x400F, 1), first = edge(0x3FFF, 2);
  check('a watch on $4010 (one past the fill) never stops', past === null, JSON.stringify(past));
  check('a watch on $400F alone stops at the fill\'s last write, X=$400F', last && last.address === 0x400F && last.instruction === sym('FILL'), JSON.stringify(last));
  check('a watch on $3FFF-$4000 stops at the fill\'s first write ($4000), not before', first && first.address === 0x4000, JSON.stringify(first));
  // one byte, $4007: the fill writes $4008 next, which must not stop it again
  {
    const mm = running(), dd = new Emu.Debugger(mm);
    dd.addWatchpoint(0x4007, 1, { read: false, write: true });
    const hit = untilStop(dd, 12) ? dd.stopReason.address : null;
    dd.resume();
    const again = untilStop(dd, 12);
    check('a one-byte watch on $4007 stops at $4007 once; the write to $4008 after it does not stop', hit === 0x4007 && !again, `${hit} ${again} ${JSON.stringify(dd.stopReason)}`);
  }
}

// ---- 2. pc-outside stops before the first instruction outside the range, after one inside ----
{
  const run = (lo, hi) => { const m = running(), d = new Emu.Debugger(m); d.setConditions({ pcOutside: { start: lo, end: hi } }); return { m, d, stopped: untilStop(d) }; };
  // the code's own range, HI the last byte of the code: the JSR to $5000 leaves it
  const lastCode = sym('RECX');
  const a = run(0x3000, lastCode);
  const j = FREE.findIndex((e) => e.pc === sym('OUTSIDE'));
  check('pc-outside $3000-RECX: stops before OUTSIDE runs, from the JSR at OUTJ', a.stopped && a.d.stopReason.kind === 'pc-outside' && a.m.cpu.pc === sym('OUTSIDE')
    && a.d.stopReason.from === sym('OUTJ') && a.d.steps === j && FREE[j - 1].pc === sym('OUTJ'), JSON.stringify(a.d.stopReason));
  // HI exactly the JSR: running the JSR itself is inside (both ends are included)
  const b = run(0x3000, sym('OUTJ'));
  check('pc-outside $3000-OUTJ (HI is the JSR): the JSR is inside, the stop is at OUTSIDE', b.stopped && b.m.cpu.pc === sym('OUTSIDE') && b.d.stopReason.from === sym('OUTJ'),
    `${h(b.m.cpu.pc)} ${JSON.stringify(b.d.stopReason)}`);
  // LO exactly OUTSIDE (a one-instruction routine): entering it is no stop, its RTS leaving it is, at BACK
  const c = run(sym('OUTSIDE'), sym('OUTSIDE'));
  check('pc-outside OUTSIDE-OUTSIDE (LO is the RTS): the RTS leaving stops at BACK', c.stopped && c.m.cpu.pc === sym('BACK') && c.d.stopReason.from === sym('OUTSIDE')
    && c.d.steps === j + 1, `${h(c.m.cpu.pc)} ${JSON.stringify(c.d.stopReason)}`);
  // a stop there does not stop again on continuing: the PC has to come back in and leave once more
  a.d.resume();
  const again = untilStop(a.d);
  check('continuing: no stop again (the RTS comes back in and the program stays inside to HALT)', !again && a.m.cpu.pc === sym('HALT'),
    `${again} ${h(a.m.cpu.pc)}`);
  check('a range that ends before it starts is refused', throws(() => a.d.setConditions({ pcOutside: { start: 0x3100, end: 0x3000 } }), /ends before/));
}

// ---- 3. s-below stops after the instruction that takes S below the address ----
{
  const m = running(), d = new Emu.Debugger(m);
  d.setConditions({ sBelow: 0x7E00 });
  const stopped = untilStop(d);
  // the oracle: the first free-run instruction after which S is below $7E00 (the S the next instruction starts with).
  // By hand: S starts at $7F00 and each BSR pushes 2, so the 129th BSR takes it to $7DFE.
  const k = FREE.findIndex((e, i) => i + 1 < FREE.length && e.s >= 0x7E00 && FREE[i + 1].s < 0x7E00);
  const r = d.stopReason;
  check('s-below $7E00: stops after the BSR that took S to $7DFE', stopped && r.kind === 's-below' && r.s === 0x7DFE && m.cpu.s === 0x7DFE && r.limit === 0x7E00, JSON.stringify(r));
  check('...the instruction the free run says (RECB, the recursive BSR), after it ran', r.instruction === sym('RECB') && FREE[k].pc === sym('RECB') && d.steps === k + 1 && m.cpu.pc === sym('REC'),
    `instruction ${h(r.instruction)} steps ${d.steps} vs ${k + 1}`);
  d.resume();
  check('continuing: no stop again (S goes deeper, then back up to $7F00, and never drops below the limit again)', !untilStop(d, 3) && m.cpu.s === 0x7F00, JSON.stringify(d.stopReason));
}

// ---- 4. illegal-opcode stops before the undefined opcode runs ----
{
  const m = running(), d = new Emu.Debugger(m, { traceSize: 64 });
  d.setConditions({ illegalOpcode: true });
  const stopped = untilStop(d);
  const k = FREE.findIndex((e) => e.pc === sym('ILL'));
  check('illegal-opcode: stops at ILL before it runs, after every instruction before it', stopped && d.stopReason.kind === 'illegal-opcode' && m.cpu.pc === sym('ILL') && d.steps === k
    && d.stopReason.bytes[0] === 0x01, `${JSON.stringify(d.stopReason)} steps ${d.steps} vs ${k}`);
  // ---- 5. the trace ring: the free run's last instructions, oldest first ----
  const tail = d.traceTail(6), want = FREE.slice(k - 6, k);
  check('traceTail(6): the six instructions before the stop, in the free run\'s order, registers and all',
    tail.length === 6 && tail.every((e, i) => e.pc === want[i].pc && e.a === want[i].a && e.b === want[i].b && e.x === want[i].x && e.s === want[i].s && e.cc === want[i].cc),
    JSON.stringify(tail.map((e) => h(e.pc))) + ' vs ' + JSON.stringify(want.map((e) => h(e.pc))));
  check('...the last entry is the RTS that came back to ILL, with its bytes and text', tail[5].pc === sym('RECX') && tail[5].text === 'RTS' && tail[5].bytes === '39' && tail[5].cycles === 5,
    JSON.stringify(tail[5]));
  check('traceTail(n) with n past what is kept gives what is kept', d.traceTail(1000).length === 64);
  // step({ before: true }) checks the conditions before running: at ILL it stops, running nothing; a plain step runs it
  {
    const mm = running(), dd = new Emu.Debugger(mm);
    dd.setConditions({ illegalOpcode: true });
    let i = 0;
    while (mm.cpu.pc !== sym('ILL') && i++ < 2000) dd.step();
    const c0 = dd.step({ before: true });
    check('step({ before: true }) at an undefined opcode: stops before it, nothing run (0 cycles, ranLast false)', c0 === 0 && dd.stopped && dd.stopReason.kind === 'illegal-opcode'
      && mm.cpu.pc === sym('ILL') && dd.ranLast === false, `${c0} ${JSON.stringify(dd.stopReason)}`);
  }
  // stepping on from the stop runs the undefined opcode as one instruction, as the free run did
  const c = d.step();
  check('a step from the stop runs it: the PC where the free run went next', m.cpu.pc === FREE[k + 1].pc && c === FREE[k + 1].cycles - FREE[k].cycles, `${h(m.cpu.pc)} ${c}`);
  // the check reads the machine's own CPU's table: $00 is undefined on the 6803, $87 (STA #) on the 6309, which has $01
  check('the 6803 and 6309 tables mark their own undefined opcodes', Emu.disassemble('6803', 0, { peek: () => 0x00 }).illegal
    && Emu.disassemble('6309', 0, { peek: (a) => [0x87, 0][a] }).illegal && !Emu.disassemble('6309', 0, { peek: (a) => [0x01, 0, 0][a] }).illegal);
}

// ---- 6. with conditions and watchpoints set that never fire, the trace is the free run's ----
{
  const m = running(), d = new Emu.Debugger(m, { traceSize: 64 });
  d.addWatchpoint(0x6000, 16, { read: true, write: true });
  d.setConditions({ pcOutside: { start: 0x3000, end: 0x5FFF }, sBelow: 0x1000 });
  d.tracing = true;
  const log = [];
  m.cpu.trace = (c) => log.push({ pc: c.pc, s: c.s, cycles: c.totalCycles });
  for (let f = 0; f < 50 && !log.some((e) => e.pc === sym('ILL')); f++) d.runFrame();
  m.cpu.trace = null;
  const k = FREE.findIndex((e) => e.pc === sym('ILL'));
  check('armed with conditions that never fire: every instruction and cycle count as the free run\'s', !d.stopped && log.length > k
    && log.slice(0, k + 1).every((e, i) => e.pc === FREE[i].pc && e.s === FREE[i].s && e.cycles === FREE[i].cycles), `${log.length} ${d.stopped}`);
  check('tracing alone arms the debugger (the frame loop runs it), and nothing set leaves it unarmed', (() => {
    const dd = new Emu.Debugger(running());
    const was = dd.armed; dd.tracing = true; const now = dd.armed; dd.tracing = false;
    dd.setConditions({ sBelow: 0x100 }); const s = dd.armed; dd.setConditions({ sBelow: null });
    return !was && now && s && !dd.armed;
  })());
  // single step with conditions set is still one traced instruction
  const a = running(), b = running(), da = new Emu.Debugger(a);
  da.setConditions({ pcOutside: { start: 0x3000, end: 0x30FF }, illegalOpcode: true, sBelow: 0x100 });
  let same = true;
  for (let i = 0; i < 60; i++) { const ca = da.step(), cb = b.cpu.step(); if (ca !== cb || a.cpu.pc !== b.cpu.pc || a.cpu.s !== b.cpu.s) { same = false; break; } }
  check('single steps with every condition set equal the free run\'s instructions, one each', same && da.steps === 60);
  check('bad conditions are refused', throws(() => da.setConditions({ sBelow: 0x10000 }), /s-below/) && throws(() => da.setConditions({ pcOutside: { start: 1 } }), /pc-outside/));
}

// ---- 7. memoryDiff on hand-built images ----
{
  const a = new Uint8Array(0x10000), b = new Uint8Array(0x10000);
  b[0x10] = 1; b[0x11] = 2; b[0x12] = 3;            // $0010-$0012: 3 bytes
  for (let i = 0; i < 40; i++) { a[0x2000 + i] = i; b[0x2000 + i] = i + 0x80; }   // $2000-$2027: 40 bytes, a long run
  a[0xFFFE] = 0x55; b[0xFFFE] = 0x56; b[0xFFFF] = 0xAA;   // $FFFE-$FFFF: the very last bytes
  const r = Emu.memoryDiff(a, b, { ranges: 64, bytes: 16 });
  check('memoryDiff: 3 ranges, 45 bytes changed', r.count === 3 && r.changed === 45 && r.more === 0 && r.ranges.length === 3, JSON.stringify(r));
  const [x, y, z] = r.ranges;
  check('...the first range, exactly', x.start === 0x10 && x.end === 0x12 && x.length === 3 && x.old === '00 00 00' && x.new === '01 02 03', JSON.stringify(x));
  check('...a run over 16 bytes shows its first and last 8', y.start === 0x2000 && y.end === 0x2027 && y.length === 40
    && y.old === '00 01 02 03 04 05 06 07 … 20 21 22 23 24 25 26 27' && y.new === '80 81 82 83 84 85 86 87 … A0 A1 A2 A3 A4 A5 A6 A7', JSON.stringify(y));
  check('...the range at the end of memory includes $FFFF', z.start === 0xFFFE && z.end === 0xFFFF && z.length === 2 && z.old === '55 00' && z.new === '56 AA', JSON.stringify(z));
  const one = Emu.memoryDiff(Uint8Array.of(1, 2, 3, 4), Uint8Array.of(1, 2, 3, 5), { base: 0x100 });
  check('memoryDiff: a change in the last byte of a small image, with a base', one.count === 1 && one.ranges[0].start === 0x103 && one.ranges[0].end === 0x103 && one.ranges[0].new === '05', JSON.stringify(one));
  const many = Emu.memoryDiff(new Uint8Array(100), Uint8Array.from({ length: 100 }, (_, i) => i % 2), { ranges: 10 });
  check('memoryDiff: at most `ranges` listed, the rest counted', many.count === 50 && many.ranges.length === 10 && many.more === 40 && many.ranges[9].start === 19, JSON.stringify(many).slice(0, 200));
  check('memoryDiff: nothing changed', Emu.memoryDiff(a, a).count === 0 && Emu.memoryDiff(a, a).ranges.length === 0);
  check('memoryDiff: images of two sizes are refused', throws(() => Emu.memoryDiff(new Uint8Array(2), new Uint8Array(3)), /size/));
}

// ---- 8. the command line ----
const ROOT = path.join(__dirname, '..'), CLI = path.join(ROOT, 'cli', 'cloadm.js');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-dbgtools-'));
const tmp = (name) => path.join(TMP, name);
function cli(args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
  let json = null;
  if (args.includes('--json')) { try { json = JSON.parse(r.stdout); } catch (e) { json = { unparsable: r.stdout }; } }
  return { code: r.status, out: r.stdout, err: r.stderr, json };
}
const stepsOf = (json, name) => json.steps.filter((s) => s.step === name);
fs.writeFileSync(tmp('fw.asm'), FIRMWARE);
{
  const r = cli(['--asm', tmp('fw.asm'), '--watch', 'write:$4008-$400F', '--frames', '20', '--frames', '20', '--registers', '--json']);
  const [f1, f2] = stepsOf(r.json, 'frames');
  check('--watch write:$4008-$400F: the run stops at the write to $4008 by FILL, exit 0', r.code === 0 && f1.stop && f1.stop.kind === 'watchpoint' && f1.stop.address === 0x4008
    && f1.stop.instruction === sym('FILL') && f1.stop.value === 0x2A && f1.stop.pc === sym('FILL') + 2 && f1.frames < 20, JSON.stringify(f1));
  check('...a later --frames continues from the stop, to the next write ($4009)', f2.stop && f2.stop.address === 0x4009, JSON.stringify(f2));
  check('...and the registers are the machine at the stop (X past $4009)', stepsOf(r.json, 'registers')[0].registers.x === 0x400A, JSON.stringify(stepsOf(r.json, 'registers')[0]));
  const t = cli(['--asm', tmp('fw.asm'), '--watch', 'write:$4008', '--frames', '20']);
  check('human output: one line with the access, the value and the instruction', t.code === 0 && t.out.includes(`stopped: write of $4008 (value $2A) by the instruction at ${h(sym('FILL'))}; PC ${h(sym('FILL') + 2)}`), t.out + t.err);
  const none = cli(['--asm', tmp('fw.asm'), '--watch', 'write:$4010-$4020', '--frames', '5', '--json']);
  check('a watch the firmware never writes: no stop', none.code === 0 && !stepsOf(none.json, 'frames')[0].stop, JSON.stringify(stepsOf(none.json, 'frames')[0]));
  const rd = cli(['--asm', tmp('fw.asm'), '--watch', 'read:$7EFE-$7EFF', '--frames', '5', '--json']);
  const rs = rd.json && stepsOf(rd.json, 'frames')[0].stop;
  check('--watch read: the first read of the stack top is OUTSIDE\'s RTS (the JSR pushed BACK there)', rd.code === 0 && rs && rs.kind === 'watchpoint' && rs.access === 'read'
    && rs.instruction === sym('OUTSIDE') && rs.address === 0x7EFE && rs.value === sym('BACK') >> 8, JSON.stringify(rs));
}
{
  const r = cli(['--asm', tmp('fw.asm'), '--trace-ring', '4', '--stop-on', 'pc-outside:$3000-$30FF', '--frames', '20', '--json']);
  const f = stepsOf(r.json, 'frames')[0];
  const j = FREE.findIndex((e) => e.pc === sym('OUTSIDE'));
  check('--stop-on pc-outside: the run stops before OUTSIDE, from OUTJ', r.code === 0 && f.stop && f.stop.kind === 'pc-outside' && f.stop.pc === sym('OUTSIDE') && f.stop.from === sym('OUTJ'), JSON.stringify(f.stop));
  check('--trace-ring 4: the stop carries the free run\'s last 4 instructions, oldest first', f.trace && f.trace.length === 4 && f.trace.every((e, i) => e.pc === FREE[j - 4 + i].pc && e.x === FREE[j - 4 + i].x)
    && /^JSR >?OUTSIDE$/.test(f.trace[3].text), JSON.stringify(f.trace));
  const s = cli(['--asm', tmp('fw.asm'), '--trace-ring', '2', '--stop-on', 's-below:$7E00', '--frames', '20']);
  check('--stop-on s-below, human output: the stop and the two instructions before it', s.code === 0 && new RegExp(`S went below \\$7E00 \\(to \\$7DFE\\) by the instruction at ${h(sym('RECB')).replace('$', '\\$')}`).test(s.out)
    && /the last 2 instruction\(s\):/.test(s.out) && /BSR/.test(s.out), s.out + s.err);
  const i = cli(['--asm', tmp('fw.asm'), '--stop-on', 'illegal-opcode', '--frames', '20', '--disasm', '--json']);
  const fi = stepsOf(i.json, 'frames')[0];
  check('--stop-on illegal-opcode: stops at ILL, and --disasm after shows it as FCB', i.code === 0 && fi.stop.kind === 'illegal-opcode' && fi.stop.pc === sym('ILL')
    && /^FCB/.test(stepsOf(i.json, 'disasm')[0].instructions[0].text), JSON.stringify(fi.stop));
  // a failed run gives the ring with its error: a wait-for that cannot hold
  const w = cli(['--asm', tmp('fw.asm'), '--trace-ring', '3', '--timeout', '0.1', '--wait-for', 'mem:$4000=1', '--json']);
  check('a failed run (wait-for timed out) gives the last 3 instructions with its error', w.code === 1 && w.json.error.code === 'timeout' && w.json.error.trace.length === 3
    && w.json.error.trace.every((e) => e.pc === sym('HALT')), JSON.stringify(w.json.error && w.json.error.trace));
  const wf = cli(['--asm', tmp('fw.asm'), '--watch', 'write:$4002', '--wait-for', 'mem:$4000=1', '--registers', '--json']);
  const ws = wf.json && stepsOf(wf.json, 'wait-for')[0];
  check('a stop ends a --wait-for there, at once (no frames counted to the timeout): met false, the stop in its result, exit 0, and the next step reads the machine at the stop', wf.code === 0 && ws && ws.met === false && ws.frames <= 1
    && ws.stop.address === 0x4002 && stepsOf(wf.json, 'registers')[0].registers.x === 0x4003, JSON.stringify(wf.json && (wf.json.error || ws)));
  // --step honours the stop conditions before each instruction after the first: the JSR out of the code, an undefined opcode
  const sp = cli(['--asm', tmp('fw.asm'), '--stop-on', 'pc-outside:0x3000-0x30FF', '--step', '200', '--json']);
  const spr = sp.json && stepsOf(sp.json, 'step')[0];
  check('--step with pc-outside: stops before OUTSIDE, having run exactly the instructions before it (the JSR last)', sp.code === 0 && spr.stop && spr.stop.kind === 'pc-outside'
    && spr.stop.from === sym('OUTJ') && spr.registers.pc === sym('OUTSIDE') && spr.instructions === FREE.findIndex((e) => e.pc === sym('OUTSIDE')), JSON.stringify(spr));
  const si = cli(['--asm', tmp('fw.asm'), '--stop-on', 'illegal-opcode', '--step', '2000', '--json']);
  const sir = si.json && stepsOf(si.json, 'step')[0];
  check('--step with illegal-opcode: stops at ILL before it runs', si.code === 0 && sir.stop && sir.stop.kind === 'illegal-opcode' && sir.registers.pc === sym('ILL')
    && sir.instructions === FREE.findIndex((e) => e.pc === sym('ILL')), JSON.stringify(sir));
  const st = cli(['--asm', tmp('fw.asm'), '--watch', 'write:$4003', '--step', '100', '--json']);
  const sr = stepsOf(st.json, 'step')[0];
  check('--step N stops at a watch hit, after the instruction, counting it', st.code === 0 && sr.stop && sr.stop.address === 0x4003
    && sr.instructions === FREE.findIndex((e) => e.pc === sym('FILL') && e.x === 0x4003) + 1, JSON.stringify(sr));
  const bad = [['--watch', 'write:$4010-$4000'], ['--watch', 'poke:$4000'], ['--stop-on', 'pc-outside:$3000'], ['--stop-on', 'sp-below:1'], ['--trace-ring', '2000'], ['--diff-ram', 'nope'], ['--save-ram', 'a b']];
  check('bad watch, stop-on, trace-ring and RAM names are exit 2, bad-argument', bad.every((a) => { const x = cli(['--asm', tmp('fw.asm'), ...a, '--json']); return x.code === 2 && x.json.error.code === 'bad-argument'; }));
}
{
  // --save-ram / --diff-ram: the fill and the stack the recursion wrote
  const r = cli(['--asm', tmp('fw.asm'), '--save-ram', 'before', '--frames', '5', '--diff-ram', 'before', '--json']);
  const d = r.json && stepsOf(r.json, 'diff-ram')[0];
  const fill = d && d.ranges.find((g) => g.start === 0x4000);
  check('--diff-ram: the fill is one range $4000-$400F, 16 bytes of $2A', r.code === 0 && fill && fill.end === 0x400F && fill.length === 16 && fill.new === Array(16).fill('2A').join(' '), JSON.stringify(fill));
  // the deepest push is at $7D72 (S=$7D72 after the 199th BSR); return addresses below the first call's
  const stack = d && d.ranges.find((g) => g.start <= 0x7D72 && g.end >= 0x7EFD);
  check('...and the stack the recursion wrote is listed, its long run summarised', !!stack && / … /.test(stack.new), JSON.stringify(d && d.ranges.map((g) => [h(g.start), h(g.end)])));
  const t = cli(['--asm', tmp('fw.asm'), '--save-ram', 'a', '--frames', '5', '--diff-ram', 'a']);
  check('--diff-ram human output: a count line and one line per range', t.code === 0 && /byte\(s\) changed since save-ram a, in \d+ range\(s\)/.test(t.out) && /\$4000-\$400F \(16\): .* -> 2A 2A/.test(t.out), t.out + t.err);
}
{
  // --hold KEYS:until=COND: the frame-counting key program from the --hold test (cli-screenshot.test.js)
  const HOLD = `
        ORG     $3000
START   ORCC    #$50
        LDA     #$34
        STA     $FF03
        CLR     HELD
LOOP    LDA     $FF02
WFS     LDA     $FF03
        BPL     WFS
        LDA     #%10111111
        STA     $FF02
        LDA     $FF00
        BITA    #%00100000
        BNE     LOOP
        INC     HELD
        BRA     LOOP
HELD    FCB     0
        END     START
`;
  fs.writeFileSync(tmp('hold.asm'), HOLD);
  const held = Emu.assemble(HOLD, '6809').symbols.get('HELD');
  const r = cli(['--asm', tmp('hold.asm'), '--frames', '3', '--hold', `RIGHT:until=mem:${held}=5`, '--frames', '4', '--peek', String(held), '--json']);
  const hs = r.json && stepsOf(r.json, 'hold')[0];
  check('--hold RIGHT:until=mem:HELD=5: held until the program counted 5, then let go', r.code === 0 && hs.met === true && hs.frames === 5 && stepsOf(r.json, 'peek')[0].bytes[0] === 5,
    JSON.stringify(hs) + ' ' + JSON.stringify(r.json && r.json.error));
  const c = cli(['--asm', tmp('hold.asm'), '--frames', '3', '--hold', `LEFT:20:until=mem:${held}=5`, '--json']);
  check('--hold LEFT:20:until=... (a key the program ignores): exit 1, timeout after the 20-frame cap', c.code === 1 && c.json.error.code === 'timeout' && /20 frames/.test(c.json.error.message), JSON.stringify(c.json.error));
  const p = cli(['--asm', tmp('hold.asm'), '--hold', 'RIGHT:until=pc:LOOP', '--json']);
  check('--hold until=pc:LABEL: met at the instruction', p.code === 0 && stepsOf(p.json, 'hold')[0].met === true && p.json.machine.pc === Emu.assemble(HOLD, '6809').symbols.get('LOOP'), JSON.stringify(p.json.error || stepsOf(p.json, 'hold')[0]));
  const bad = cli(['--asm', tmp('hold.asm'), '--hold', 'RIGHT:until=nothing', '--json']);
  check('--hold with a bad condition: exit 2', bad.code === 2 && bad.json.error.code === 'bad-argument');
}
{
  // --type on a program that reads the keyboard matrix itself (no POLCAT): the keys are never taken, and the error says
  // to hold the key instead, with the key the text started with
  fs.writeFileSync(tmp('matrix.asm'), ' ORG $3000\nSTART ORCC #$50\nLOOP LDA #$FE\n STA $FF02\n LDA $FF00\n BRA LOOP\n END START\n');
  const e = cli(['--asm', tmp('matrix.asm'), '--timeout', '0.3', '--type', '{ENTER}', '--json']);
  check('--type a game never takes: keys-not-taken, suggesting --hold ENTER:10', e.code === 1 && e.json.error.code === 'keys-not-taken'
    && e.json.error.message.endsWith('the program may read the keyboard directly, as games do: hold the key instead, e.g. --hold ENTER:10'), JSON.stringify(e.json.error && e.json.error.message));
  const sp = cli(['--asm', tmp('matrix.asm'), '--timeout', '0.3', '--type', 'go\n', '--json']);
  check('...naming the first key typed (g -> --hold G:10)', sp.code === 1 && /--hold G:10$/.test(sp.json.error.message), sp.json.error && sp.json.error.message);
}
{
  // the same picture as the last --screen or --screenshot, frames later: a note (unchanged), not a failure. ANIM changes
  // a character on the screen every field; HALTED writes it once and stops.
  const ANIM = ' ORG $3000\nSTART ORCC #$50\n LDA #$34\n STA $FF03\nLOOP LDA $FF02\nWFS LDA $FF03\n BPL WFS\n INC $0400\n BRA LOOP\n END START\n';
  fs.writeFileSync(tmp('anim.asm'), ANIM);
  fs.writeFileSync(tmp('halted.asm'), ' ORG $3000\nSTART ORCC #$50\n INC $0400\nH BRA H\n END START\n');
  const run = (f) => cli(['--asm', tmp(f), '--frames', '5', '--screenshot', tmp('a.png'), '--frames', '20', '--screenshot', tmp('b.png'), '--frames', '7', '--screen', '--screen', '--json']);
  const an = run('anim.asm'), ha = run('halted.asm');
  const shots = (r) => [...stepsOf(r.json, 'screenshot'), ...stepsOf(r.json, 'screen')];
  check('an animating program: no screenshot or screen says unchanged (nor does a screen right after another, with no frame between)',
    an.code === 0 && shots(an).slice(0, 3).every((x) => !x.unchanged) && !shots(an)[3].unchanged, JSON.stringify(shots(an).map((x) => x.unchanged)));
  check('a halted program: the second screenshot is unchanged for 20 frames, the screen after for 7 more', ha.code === 0 && !shots(ha)[0].unchanged
    && !!shots(ha)[1].unchanged && !!shots(ha)[2].unchanged && shots(ha)[1].unchanged.frames === 20 && shots(ha)[2].unchanged.frames === 7 && shots(ha)[2].unchanged.since_frame === shots(ha)[1].unchanged.since_frame + 20, JSON.stringify(shots(ha).map((x) => x.unchanged)));
  const t = cli(['--asm', tmp('halted.asm'), '--frames', '5', '--screenshot', tmp('a.png'), '--frames', '30', '--screenshot', tmp('b.png')]);
  check('human output: the note on stderr, exit 0', t.code === 0 && /--screenshot: the picture is the same as at the last screen or screenshot, 30 frame\(s\) ago .*the program may be stuck/.test(t.err), t.err);
}
{
  // An address a shell stripped: "$4D24" unquoted is the variable $4 then D24. Every address option says so, exactly; bare
  // hex digits with a letter get the same; a name is a label ("no label" when none is loaded); decimal digits are decimal.
  const SAID = (t) => `"${t}" is hex with no prefix: write $${t} or 0x${t} (bare digits are decimal). In a shell, quote the $ ('$${t}'): unquoted, the shell takes it and the digit after it, so check the address is whole.`;
  // in a script nothing shell-parses the line: there it is plain hex with no prefix, with the forms to use
  fs.writeFileSync(tmp('bare.cloadmscript'), `asm ${tmp('fw.asm')}\npeek D24\n`);
  fs.writeFileSync(tmp('barepc.cloadmscript'), `asm ${tmp('fw.asm')}\nwait-for pc:D24\n`);
  const sc = cli(['--script', tmp('bare.cloadmscript'), '--json']), scp = cli(['--script', tmp('barepc.cloadmscript'), '--json']);
  check('in a script, bare hex says so, with no shell in it: "D24" is hex with no prefix: write $D24 or 0xD24 (bare digits are decimal). (peek and wait-for pc:)',
    sc.code === 2 && sc.json.error.message === `${tmp('bare.cloadmscript')}:2: "D24" is hex with no prefix: write $D24 or 0xD24 (bare digits are decimal).`
    && scp.code === 2 && scp.json.error.message === `${tmp('barepc.cloadmscript')}:2: wait-for pc:D24: "D24" is hex with no prefix: write $D24 or 0xD24 (bare digits are decimal).`, JSON.stringify([sc.json.error, scp.json.error]));
  const refusals = [['--watch', 'write:D24'], ['--peek', 'D24'], ['--poke', 'D24=1'], ['--wait-for', 'mem:D24=1'], ['--stop-on', 's-below:D24'],
    ['--stop-on', 'pc-outside:3000-D24'], ['--expect-mem', 'D24=1'], ['--disasm', 'D24:2']].map((a) => cli(['--asm', tmp('fw.asm'), ...a, '--json']));
  check('a stripped address (D24) in watch, peek, poke, wait-for mem:, stop-on, expect-mem and disasm: exit 2, the shell message exactly',
    refusals.every((r) => r.code === 2 && r.json.error.code === 'bad-argument' && r.json.error.message.endsWith(SAID('D24'))), JSON.stringify(refusals.map((r) => r.json.error && r.json.error.message)));
  const pc = cli(['--asm', tmp('fw.asm'), '--wait-for', 'pc:D24', '--json']);
  check('wait-for pc:D24 (no such label, hex digits): the shell message, not "no label"', pc.code === 2 && pc.json.error.message.endsWith(SAID('D24')), pc.json.error && pc.json.error.message);
  const lbl = cli(['--asm', tmp('fw.asm'), '--wait-for', 'pc:NOPE', '--json']);
  check('...while a label that is not hex keeps "no label"', lbl.code === 2 && /no label NOPE/.test(lbl.json.error.message), lbl.json.error && lbl.json.error.message);
  const bare = cli(['--asm', tmp('fw.asm'), '--peek', '4D19', '--json']), other = cli(['--asm', tmp('fw.asm'), '--peek', 'zz', '--json']), dec = cli(['--asm', tmp('fw.asm'), '--peek', '1234', '--json']);
  check('bare hex 4D19 stays refused (with the same advice); other bad input keeps the plain message; decimal still reads as decimal',
    bare.code === 2 && bare.json.error.message.endsWith(SAID('4D19')) && other.code === 2 && /address: no label zz \(10 are loaded; --asm and --symbols give them\)$/.test(other.json.error.message)
    && dec.code === 0 && stepsOf(dec.json, 'peek')[0].address === 1234, JSON.stringify([bare.json.error, other.json.error]));
  // the real thing: a shell given $4D24 unquoted, and the two forms the message offers
  const sh = spawnSync('sh', ['-c', `"${process.execPath}" "${CLI}" --asm "${tmp('fw.asm')}" --peek $4D24 --json`], { cwd: ROOT, encoding: 'utf8' });
  check('through sh, an unquoted --peek $4D24 arrives as D24 and is refused with the message', sh.status === 2 && JSON.parse(sh.stdout).error.message.endsWith(SAID('D24')), sh.stdout.slice(0, 300));
  const ok = cli(['--asm', tmp('fw.asm'), '--peek', '0x4D24', '--peek', '$4D24', '--json']);
  check('0x4D24 and a quoted $4D24 both read $4D24', ok.code === 0 && stepsOf(ok.json, 'peek').every((x) => x.address === 0x4D24), JSON.stringify(ok.json.error));
  // the examples a reader copies use 0x: --describe's, and the command lines in the guides
  const desc = JSON.parse(cli(['--describe']).out), dollar = /\$[0-9A-Fa-f]{2,4}\b/;
  check('--describe and --help: no example or help text shows a $hex address', desc.steps.every((x) => !dollar.test(x.example) && !dollar.test(x.help)) && !/(^|[^'])\$[0-9A-F]{4}/m.test(cli(['--help']).out.split('Addresses and values')[0]),
    desc.steps.filter((x) => dollar.test(x.example) || dollar.test(x.help)).map((x) => x.name).join());
  const cmdLines = ['docs/automation.md', 'docs/game-development.md'].flatMap((f) => fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').map((l) => [f, l]))
    .filter(([, l]) => /node cli\/cloadm\.js|^\s+--[a-z]/.test(l) && dollar.test(l));
  check('docs/automation.md and docs/game-development.md: no command line shows a $hex address', !cmdLines.length, cmdLines.map(([f, l]) => `${f}: ${l.trim().slice(0, 80)}`).join(' | '));
}
fs.rmSync(TMP, { recursive: true, force: true });

console.log(`\n${n - fail}/${n} debug-tools checks passed`);
process.exitCode = fail ? 1 : 0;
