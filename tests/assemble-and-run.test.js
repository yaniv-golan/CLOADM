// Run: node tests/assemble-and-run.test.js
//
// MCP's assemble_and_run (js/mcp/local-tools.js) is the command line's --asm: the same Session function starts the
// program (Session.runAssembled: on the built-in firmware the machine restarts and runs its first 2 frames, then the
// program is written and jumped to), assembled for the machine's own CPU. So the two give the same machine, byte for
// byte, with no folding of any wait:
//  - framecount.asm: the last 1024 instructions before the program's 6th write of FRAME (a watchpoint), the
//    registers there, the screenshot after 10 more frames, and the frame counts;
//  - crash.asm: the last 1024 instructions before it leaves its own code (pc_outside), where it went, and the frames;
//  - its result is --asm's (exec, symbols, segments, message); a source that does not assemble is refused as
//    assemble_and_load refuses it; the side panel does not list it.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const M = require('../cli/mcp.js'), LT = require('../js/mcp/local-tools.js'), { framePng } = require('../cli/cloadm.js');

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const J = JSON.stringify;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-assemble-run-'));
const at = (f) => path.join(TMP, f);
const cli = (args) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }); let json = null; try { json = JSON.parse(r.stdout); } catch (e) { /* none */ } return { code: r.status, json }; };
const steps = (r, name) => (r.json ? r.json.steps.filter((x) => x.step === name) : []);
const EX = (f) => path.join(ROOT, 'docs', 'examples', f);
// a trace entry, as numbers (MCP gives addresses and registers as hex text, the command line as numbers)
const num = (v) => (typeof v === 'string' && /^\$[0-9A-F]+$/.test(v) ? parseInt(v.slice(1), 16) : v);
const key = (e) => J(Object.fromEntries(Object.entries(e).map(([k, v]) => [k, num(v)])));

(async () => {
  const tb = LT.createLocalToolbox(M.nodeHost({ mediaRoot: TMP, roms: [], png: framePng }));
  let D = null;   // the machine booted last
  const boot = async () => { const b = await tb.call('boot', { model: 'coco', roms: false }); D = { machine_id: b.data.machine.machine_id }; };
  const fresh = async (file) => { await boot(); return tb.call('assemble_and_run', Object.assign({ source: fs.readFileSync(EX(file), 'utf8') }, D)); };

  // ---------------- framecount.asm ----------------
  {
    const c = cli(['-m', 'coco', '--asm', EX('framecount.asm'), '--trace-ring', '1024', '--wait-for', 'mem:0x3100=5', '--watch', 'write:0x3100', '--frames', '10', '--watch', 'none', '--frames', '10', '--screenshot', at('cli.png'), '--registers']);
    const r = await fresh('framecount.asm');
    await tb.call('set_stop_conditions', Object.assign({ trace: 1024 }, D));
    await tb.call('run_frames', Object.assign({ frames: 600, until: { address: '0x3100', value: 5 } }, D));
    await tb.call('set_watchpoints', Object.assign({ watchpoints: [{ start: '0x3100', access: 'write' }] }, D));
    const hit = await tb.call('run_frames', Object.assign({ frames: 10 }, D));
    const tr = await tb.call('trace', Object.assign({ count: 1024 }, D));
    await tb.call('set_watchpoints', Object.assign({ watchpoints: [] }, D));
    await tb.call('run_frames', Object.assign({ frames: 10 }, D));
    const shot = await tb.call('screenshot', D), regs = await tb.call('registers', D), info = { data: (await tb.call('list_machines', {})).data.machines.find((x) => x.machine_id === D.machine_id) };
    const asm = steps(c, 'asm')[0], stop = c.json && c.json.steps.find((x) => x.stop);
    check('assemble_and_run gives --asm\'s result: exec, symbols, segments, message', r.ok && asm && J(r.data) === J({ exec: asm.exec, symbols: asm.symbols, segments: asm.segments, message: asm.message }), J([r.data, asm]));
    check('framecount: the 1024 instructions before the watchpoint are the same, instruction for instruction (address, cycles, registers)',
      c.code === 0 && stop && stop.trace.length === 1024 && tr.ok && tr.data.instructions.length === 1024 && J(stop.trace.map(key)) === J(tr.data.instructions.map(key)),
      J([c.code, stop && stop.trace.length, tr.data && tr.data.instructions.length]));
    check('framecount: stopped at the same instruction, the same write', hit.ok && hit.data.status === 'stopped' && stop.stop.kind === 'watchpoint' && hit.data.stop.value === `$${stop.stop.value.toString(16).toUpperCase().padStart(2, '0')}`, J([hit.data && hit.data.stop, stop && stop.stop]));
    check('framecount: the same picture 10 frames later, byte for byte, and the same registers and frame count', shot.ok && Buffer.compare(Buffer.from(shot.image), fs.readFileSync(at('cli.png'))) === 0
      && J(regs.data.registers || regs.data) === J(steps(c, 'registers')[0].registers) && info.data.frame === c.json.machine.frame, J([info.data && info.data.frame, c.json && c.json.machine.frame]));
  }

  // ---------------- crash.asm ----------------
  {
    const c = cli(['-m', 'coco', '--asm', EX('crash.asm'), '--trace-ring', '1024', '--stop-on', 'pc-outside:0x3000-0x30FF', '--frames', '50']);
    const r = await fresh('crash.asm');
    await tb.call('set_stop_conditions', Object.assign({ trace: 1024, pc_outside: { start: '$3000', end: '$30FF' } }, D));
    const out = await tb.call('run_frames', Object.assign({ frames: 50 }, D));
    const tr = await tb.call('trace', Object.assign({ count: 1024 }, D)), info = { data: (await tb.call('list_machines', {})).data.machines.find((x) => x.machine_id === D.machine_id) };
    const stop = c.json && c.json.steps.find((x) => x.stop);
    check('crash: both leave their code at the same place, from the same instruction', r.ok && out.ok && out.data.status === 'stopped' && stop && out.data.stop.pc === `$${stop.stop.pc.toString(16).toUpperCase().padStart(4, '0')}`, J([out.data && out.data.stop, stop && stop.stop]));
    check('crash: the instructions before it are the same, instruction for instruction', tr.ok && stop.trace.length === tr.data.instructions.length && J(stop.trace.map(key)) === J(tr.data.instructions.map(key)) && info.data.frame === c.json.machine.frame,
      J([stop.trace.length, tr.data && tr.data.instructions.length, info.data && info.data.frame, c.json.machine.frame]));
  }

  // ---------------- the machine's own CPU: a 6309's instructions assemble on a 6309, on both ----------------
  {
    const src = ' ORG $3000\nGO LDQ #$12345678\n STQ $3100\nH BRA H\n END GO\n';
    fs.writeFileSync(at('q.asm'), src);
    const c = cli(['-m', 'coco', '--option', 'cpu=6309', '--asm', at('q.asm'), '--frames', '1', '--peek', '0x3100:4']);
    const b = await tb.call('boot', { model: 'coco', options: { cpu: '6309' }, roms: false }), Q = { machine_id: b.data.machine.machine_id };
    const r = await tb.call('assemble_and_run', Object.assign({ source: src }, Q));
    await tb.call('run_frames', Object.assign({ frames: 1 }, Q));
    const p = await tb.call('peek', Object.assign({ address: '$3100', length: 4 }, Q));
    check('a 6309 machine: --asm and assemble_and_run both assemble LDQ/STQ and run them ($3100 holds 12 34 56 78)', c.code === 0 && J(steps(c, 'peek')[0].bytes) === J([0x12, 0x34, 0x56, 0x78])
      && r.ok && p.ok && J(p.data.machine_output.hex) === J(['$3100: 12 34 56 78']), J([c.json && c.json.error, r.error, p.data]));
  }

  // ---------------- refusals, and the panel ----------------
  {
    await boot();
    const bad = await tb.call('assemble_and_run', Object.assign({ source: ' LDA #\n' }, D)), same = await tb.call('assemble_and_load', Object.assign({ source: ' LDA #\n' }, D));
    check('a source that does not assemble: assemble_and_load\'s refusal, exactly', !bad.ok && bad.error.code === 'assembly-failed' && J(bad.error) === J(same.error), J([bad.error, same.error]));
    const panel = await import(path.join(ROOT, 'connector/build.js'));
    check('the side panel does not list it', !panel.panelTools().some((t) => t.name === 'assemble_and_run'));
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  process.exitCode = fail ? 1 : 0;
  console.log(fail ? `\n${fail} FAILED` : '\nall assemble-and-run checks passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
