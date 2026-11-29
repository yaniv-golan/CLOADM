// Run: node tests/asm-start.test.js
//
// The same program started the command line's way and the MCP server's way (framecount.asm on a CoCo, built-in
// firmware):
//   CLI: --asm, the page's assembler-panel Run (Session.runAssembled: on the built-in firmware the machine restarts,
//        runs 2 frames, then the program is written and jumped to);
//   MCP: assemble_and_load then run "$3000", Claude's write-then-jump into the machine as its frames left it.
// At the jump the two machines are the same machine: the PIAs, the SAM, the VDG, every CPU register and all of RAM,
// at the same frame and the same cycle of it (only the scheduler's event numbering differs). That needs the MCP boot
// to leave a machine on the built-in firmware as --asm finds one: the firmware's start run (Machine.warmUp), its
// PIAs set up. Before, boot gave a machine that had run no frame: PIA0's control registers at 0 select the direction
// registers, so the program's LDA $FF02 never cleared the field-sync flag and its wait spun differently. From the
// jump the program does the same work: over 6 fields FRAME ($3100) counts the same fields, and the instruction trace
// is the same, instruction for instruction.
const fs = require('fs'), path = require('path');
const Emu = require('./load')();
const LT = require('../js/mcp/local-tools.js');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const J = JSON.stringify;
const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'docs', 'examples', 'framecount.asm'), 'utf8');
const FIELDS = 6;
const NUMBERING = ['queue', 'seq'];   // the scheduler's event numbers (--asm's restart schedules one more): not the machine

// the machine's state at its jump into the program (its snapshot, to run from; its state, to compare)
const atJump = (m, into) => { const j = m.jump.bind(m); m.jump = (a) => { j(a); into.snap = m.snapshot(); into.state = JSON.parse(J(m.saveState())); m.jump = j; }; };

// the instructions from the jump for FIELDS fields, on a fresh machine restored to it: each one's PC and cycle
function run(snap) {
  const s = new Emu.Session({ welcomeMenu: false });
  s.switchMachine('coco', {}, { menu: false });
  const m = s.shownMachine;
  m.restore(snap);
  const d = s.debug, end = m.frameCount + FIELDS, pcs = [], frames = [];
  let seen = m.frameCount;
  for (let i = 0; m.frameCount < end && i < 400000; i++) {
    pcs.push(m.cpu.pc, m.cycle - m.frameBase);
    d.step({ before: i > 0 });
    if (m.frameCount !== seen) { seen = m.frameCount; frames.push(s.readByte(0x3100)); }
  }
  d.resume();
  return { pcs, frames };
}

(async () => {
  // ---- the command line's way ----
  const cli = {};
  {
    const s = new Emu.Session({ welcomeMenu: false });
    s.switchMachine('coco', {}, { menu: false });
    atJump(s.shownMachine, cli);
    s.runAssembled(Emu.assemble(SOURCE, '6809'));
  }
  // ---- the MCP server's way (the toolbox on a Session of the test's own, so the jump can be seen) ----
  const mcp = {};
  {
    const own = new Emu.Session({ welcomeMenu: false });
    own.switchMachine('dragon32', {}, { menu: false });
    own.fastTape = false;
    const host = { roms: () => [], png: () => new Uint8Array(0), program: () => new Uint8Array(0), now: () => 0, date: () => new Date(0), yield: () => new Promise(setImmediate) };
    const tb = LT.createLocalToolbox(host, { session: own });
    const b = await tb.call('boot', { model: 'coco', roms: false });
    atJump(own.shownMachine, mcp);
    const a = await tb.call('assemble_and_load', { machine_id: 'm1', source: SOURCE });
    const r = await tb.call('run', { machine_id: 'm1', target: '$3000' });
    check('MCP: boot, assemble_and_load and run "$3000" all succeed', b.ok && a.ok && r.ok, J([b.error, a.error, r.error]));
  }
  check('both paths jumped to the program', !!cli.state && !!mcp.state && cli.state.cpu.pc === 0x3000 && mcp.state.cpu.pc === 0x3000);

  // ---- the same machine at the jump ----
  const what = (st) => { const o = Object.assign({}, st); for (const k of NUMBERING) delete o[k]; return o; };
  const parts = Object.keys(what(cli.state)), differ = parts.filter((k) => J(what(cli.state)[k]) !== J(what(mcp.state)[k]));
  check('at the jump the machines are the same (PIAs, SAM, VDG, CPU registers, memory, the frame and its cycle)', !differ.length && ['pia0', 'pia1', 'sam', 'vdg', 'cpu', 'memory', 'cycle', 'frameCount'].every((k) => parts.includes(k)), J({ differ }));
  check('the PIAs set up by the firmware on both: PIA0\'s data registers selected (control bit 2 set)', (cli.state.pia0.a.cr & 4) && (cli.state.pia0.b.cr & 4) && J(cli.state.pia0) === J(mcp.state.pia0) && J(cli.state.pia1) === J(mcp.state.pia1), J([cli.state.pia0, mcp.state.pia0]));

  // ---- the same work from there ----
  const c = run(cli.snap), m = run(mcp.snap);
  check(`over ${FIELDS} fields FRAME counts the same fields on both`, c.frames.length === FIELDS && J(c.frames) === J(m.frames), J([c.frames, m.frames]));
  check(`over ${FIELDS} fields the instruction trace is the same: every PC at the same cycle of its field`, c.pcs.length > 1000 && J(c.pcs) === J(m.pcs), J([c.pcs.length, m.pcs.length]));

  // the comparison can tell: the same machine a field later does not give the same trace
  {
    const s = new Emu.Session({ welcomeMenu: false });
    s.switchMachine('coco', {}, { menu: false });
    s.shownMachine.restore(mcp.snap);
    s.shownMachine.runFrame();
    check('the same machine a field later does not give the same trace', J(run(s.shownMachine.snapshot()).pcs) !== J(c.pcs));
  }
  // ...and one instruction changed after the wait loop (INC FRAME made three NOPs, the same three bytes) does not either
  {
    const s = new Emu.Session({ welcomeMenu: false });
    s.switchMachine('coco', {}, { menu: false });
    s.shownMachine.restore(mcp.snap);
    const at = Emu.assemble(SOURCE, '6809').symbols.get('WAITFS') + 3;   // WAITFS: LDA $FF03 (3 bytes), BPL (2), then INC FRAME
    check('the instruction after the wait loop is INC FRAME (extended)', s.readByte(at + 2) === 0x7C);
    for (let i = 0; i < 3; i++) s.shownMachine.poke(at + 2 + i, 0x12);   // INC $3100 (7C 31 00) -> NOP NOP NOP
    const bent = run(s.shownMachine.snapshot());
    check('one instruction changed after the wait loop: the trace and the frames differ', J(bent.pcs) !== J(c.pcs) && J(bent.frames) !== J(c.frames), J(bent.frames));
  }

  process.exitCode = fail ? 1 : 0;
  console.log(fail ? `\n${fail} FAILED` : '\nall asm-start checks passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
