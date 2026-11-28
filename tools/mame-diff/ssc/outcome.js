// The Speech/Sound Pak's outcome comparison (case c): what the card's two output devices are
// told to do, in order.
//
// Why not an instruction lockstep. In this case the 6809's wait is unbounded and the PIC does answer, so the
// two CPUs genuinely overlap. MAME interleaves them on its scheduler (60 Hz quantum, and the $FF7E write's
// zero-delay synchronize can also cut the 6809's slice), so the number of poll reads between a command and its
// service differs between the emulators by construction, and an instruction-for-instruction comparison would
// fail for a reason that means nothing here.
//
// So the oracle is the outcome, which does not depend on the interleaving: the ordered sequence of SP0256
// allophone loads and AY-3-8913 address/data writes (value and order), the firmware's final work RAM, and that
// our run reaches HALT with no time-out. The sequence is recorded on our side through writes.js, which decodes
// the same port C rules MAME's coco_ssc.cpp uses, and pinned as a hash in tests/regress.test.js so a change to
// the card's behaviour cannot pass unnoticed.
//
// Both sides ARE compared: tools/mame-diff/ssc/compare.js runs the same firmware on MAME 0.264, taps the PIC's
// peripheral writes there, and checks the two sequences and the work RAM row for row. Measured: 107 of 107
// device-write rows identical, work RAM identical, HALT on both sides.
const path = require('path');
const Emu = require(path.join(__dirname, '../../..', 'tests/load.js'))();
const spec = require('./spec.js');
const { recordCardWrites, formatWrites } = require('./writes.js');

// run the INT3 case on our emulator to HALT, return the observed outcome. `onMachine` is handed the machine
// before it runs, so a caller that also wants the instruction trace (the regress gate) records that trace and
// this outcome from ONE run rather than two.
function runInt3({ profileId = 'coco', maxSteps = 4000000, onMachine = null } = {}) {
  const t = spec.trace(profileId, 'int3');
  const m = t.machine();
  const rec = recordCardWrites(m.cartPort);
  if (onMachine) onMachine(m, t);
  let steps = 0;
  while (m.cpu.pc !== t.haltPc && steps < maxSteps) { m.runCycles(m.cycle + 1e-9); steps++; }
  rec.uninstall();
  const lines = formatWrites(rec.log);
  return {
    halted: m.cpu.pc === t.haltPc,
    steps,
    haltPc: t.haltPc,
    timeouts: m.read(0x0410),
    lines,
    // the firmware's own work area, the same bytes the masked case pins
    ram: [0x0400, 0x0401, 0x0402, 0x0403, 0x0404, 0x0405].map((a) => m.read(a)),
  };
}

if (require.main === module) {
  const r = runInt3();
  console.log(`[coco ssc int3] HALT ${r.halted ? 'reached' : 'NOT reached'} at pc $${r.haltPc.toString(16).toUpperCase()}` +
    ` after ${r.steps} instructions`);
  console.log(`  device writes: ${r.lines.length} commands, ${r.lines.reduce((n, l) => n + l.split(' ').length - 1, 0)} entries`);
  console.log(`  final work RAM $0400-$0405: ${r.ram.map((v) => v.toString(16).toUpperCase().padStart(2, '0')).join(' ')}`);
  console.log('  sequence:');
  for (const l of r.lines) console.log('    ' + l);
  // Exit code: 0 only if the case did what it must. NOTE the wait in this build is unbounded and has no
  // time-out path at all (gen-roms.js substitutes `INC TIMEOUTS` out), so $0410 cannot become non-zero and is
  // NOT checked here - a check that cannot fail is not evidence (AGENTS.md hard rule 3). What actually proves
  // every command was serviced is that the firmware REACHED HALT: with no give-up path, a command the card did
  // not answer would leave the 6809 polling forever, so reaching HALT means all 37 were answered.
  const ok = r.halted && r.lines.length === 37;
  if (!ok) console.log(`FAIL: halted=${r.halted} commands=${r.lines.length}`);
  process.exitCode = ok ? 0 : 1;
}

module.exports = { runInt3 };

// WHICH MODELS THE INTERRUPT CASE HAS BEEN RUN ON, and why the rest have not. This is the source of truth for
// that comparison: tools/mame-diff/ssc/compare.js runs one model per invocation, so nothing in the code records
// which ones were actually done, and a model can be offered the Pak on its masked lockstep alone. tests/regress.test.js
// builds a `trace <id> ssc int3` case per model listed here, and tests/ssc-board.test.js checks that every model
// offering the Pak is either here or in INT3_NOT_RUN with a reason, and that no such key exists for a model in
// neither. A model moves out of INT3_NOT_RUN only by its compare.js run passing (AGENTS 4.4); never by recording
// a key without it.
// `key` is the regress key's name; it differs from the model id only for the CoCo 3, whose outcome comparison
// does not match MAME at $0405 (the stubbed sound-activity circuit) and whose key says so.
const INT3_RUN = [
  { id: 'coco', key: 'trace coco ssc int3' },
  { id: 'coco2b', key: 'trace coco2b ssc int3' },
  { id: 'coco3', key: 'trace coco3 ssc int3 (our side; MAME differs at $0405)' },
  { id: 'dragon64', key: 'trace dragon64 ssc int3' },
  { id: 'dragon200e', key: 'trace dragon200e ssc int3' },
  { id: 'd64plus', key: 'trace d64plus ssc int3' },
];
// Models offered the Pak whose interrupt case (compare.js) has NOT been run, each with the reason. They are not in
// the gate: their masked key is what their offer rests on.
const INT3_NOT_RUN = [
  { id: 'dragon32', why: 'offered on its masked lockstep alone; its compare.js run has not been made' },
  { id: 'dragon200', why: 'offered on its masked lockstep alone; its compare.js run has not been made' },
  { id: 'tanodr64', why: 'offered on its masked lockstep alone; its compare.js run has not been made' },
  { id: 'mx1600', why: 'offered on its masked lockstep alone; its compare.js run has not been made' },
  { id: 'lzcolor64', why: 'offered on its masked lockstep alone; its compare.js run has not been made' },
  { id: 'cd6809', why: 'offered on its masked lockstep alone; its compare.js run has not been made' },
  { id: 'cp400', why: 'offered on its masked lockstep alone; its compare.js run has not been made' },
  { id: 'coco3p', why: 'offered on its masked lockstep alone; its compare.js run has not been made' },
];
module.exports = { runInt3, INT3_RUN, INT3_NOT_RUN };
