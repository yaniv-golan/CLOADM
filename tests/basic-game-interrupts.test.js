// Run: node tests/basic-game-interrupts.test.js
// Black-box game contracts, package 16. Both tape games install the same
// vector bytes. Dig-It stores each operand from its observed RAM call site.
const assert = require('node:assert/strict');
const { buildBasic } = require('../tools/build-basic.js');
const { Basic, Emu } = require('./basic/harness.js');
const { rom, symbols } = buildBasic();
const IRQ = 0x9D3D, FIRQ = 0xB469;

function machine(image, title) {
  const b = new Basic(image);
  assert.ok(b.waitOk({ limit: 600 }), 'cold-start prompt');
  const m = b.m;
  const cpu = m.cpu;
  if (title === 'Dig-It') {
    m.ram.set([0x8E, 0x9D, 0x3D, 0xBF, 0x01, 0x0D,
      0x8E, 0xB4, 0x69, 0xBF, 0x01, 0x10], 0x265E);
    cpu.cc |= 0x50;
    cpu.jump(0x265E);
    for (const at of [0x265E, 0x2661, 0x2664, 0x2667]) {
      assert.equal(cpu.pc, at);
      cpu.step();
    }
  } else {
    // The published trace identifies six bytes in the first block at $0100.
    // Source all other vector bytes from the stand-in's own cold start.
    const vectors = m.ram.slice(0x0100, 0x0112);
    vectors.set([0x7E, 0x9D, 0x3D, 0x7E, 0xB4, 0x69], 0x0C);
    const name = title === 'Gridrunner' ? 'GRID' : 'FISH';
    const tape = Emu.buildCas([{ name, type: 'binary', load: 0x0100, exec: 0x425C, data: vectors }]);
    m.deck.insert(new Emu.Tape(tape, m.tickHz, name, m.profile.tape));
    assert.equal(b.type(`CLOADM "${name}"\n`), 'done');
    assert.ok(b.waitOk({ limit: 1200 }), 'loaded the vector block');
  }
  assert.deepEqual([...m.ram.slice(0x10C, 0x112)], [0x7E, 0x9D, 0x3D, 0x7E, 0xB4, 0x69]);
  return m;
}

function take(m, fast, x, startTimer, field = true) {
  const cpu = m.cpu;
  const entry = fast ? FIRQ : IRQ;
  const regs = ['cc', 'a', 'b', 'dp', 'x', 'y', 'u', 's', 'pc'];
  Object.assign(cpu, { a: 1, b: 0xB4, dp: 0, x, y: 0x4297, u: 0xFF80, s: 0x7F2F, cc: fast ? 0x20 : 0xA0 });
  cpu.jump(0x425C);
  const before = regs.map(r => cpu[r]);
  m.ram[0x112] = startTimer >> 8;
  m.ram[0x113] = startTimer & 255;
  // Clear a pending field, then create a fresh falling edge at PIA0 CB1.
  m.read(0xFF02);
  if (fast) cpu.firqLine = true;
  else if (!field) cpu.irqLine = true; // unrelated IRQ source: PIA0 has no pending field
  else { m.pia0.setC1('b', true); m.pia0.setC1('b', false); }
  const vectorCycles = cpu.step();
  assert.equal(cpu.pc, fast ? 0x010F : 0x010C, 'hardware vector');
  if (fast) cpu.firqLine = false;
  else if (!field) cpu.irqLine = false;
  const jumpCycles = cpu.step();
  assert.equal(cpu.pc, entry, 'planted operand');
  const reads = [], ioWrites = [], ramWrites = [];
  const taps = [
    m.busTaps.addReadTap({ start: 0xFF00, end: 0xFFDF }, a => reads.push(a)),
    m.busTaps.addWriteTap({ start: 0xFF00, end: 0xFFDF }, (a, v) => ioWrites.push([a, v])),
    m.busTaps.addWriteTap({ start: 0, end: 0x7FFF }, (a, v) => ramWrites.push([a, v])),
  ];
  let cycles = 0;
  try {
    for (let step = 0; step < 32 && cpu.pc !== 0x425C; step++) cycles += cpu.step();
  } finally { taps.forEach(remove => remove()); }
  assert.deepEqual(regs.map(r => cpu[r]), before, 'RTI must restore all registers and the interrupted PC');
  if (fast) {
    assert.equal(cycles, 6, 'short FIRQ frame');
    assert.deepEqual([reads, ioWrites, ramWrites], [[], [], []]);
  } else if (!field) {
    assert.deepEqual(reads, [0xFF03], 'nonfield IRQ reads only the control register');
    assert.deepEqual([ioWrites, ramWrites], [[], []], 'nonfield IRQ writes nothing');
    assert.equal(cycles, 23, 'nonfield IRQ return');
  } else {
    assert.deepEqual(reads, [0xFF03, 0xFF02], 'field acknowledgement reads');
    assert.deepEqual(ioWrites, [], 'no device writes');
    assert.deepEqual(ramWrites, [[0x112, ((startTimer + 1) >> 8) & 255], [0x113, (startTimer + 1) & 255]], 'only TIMER is written');
    assert.equal(m.pia0.b.irq1, false, 'acknowledged field');
    assert.equal(cycles, 77, 'field routine cycles');
    assert.equal(vectorCycles + jumpCycles + cycles, 100, 'hardware dispatch plus game field service');
  }
}

assert.equal(symbols.get('GAMEIRQ'), IRQ);
assert.equal(symbols.get('GAMEFIR'), FIRQ);
for (const title of ['Dig-It', 'Fishy Business', 'Gridrunner']) {
  const m = machine(rom, title);
  take(m, false, 0x0111, 0x0130);
  take(m, false, 0x008D, 0x0131);
  take(m, false, 0x0320, 0xFFFF);
  // A controlled FIRQ tests the required RTI path. No FIRQ occurred in the games' reference traces.
  take(m, true, 0x0111, 0x0132);
  take(m, false, 0x0320, 0x0132, false);
  console.log(title + ': three 77-cycle field returns, 23-cycle nonfield return, FIRQ RTI');
}

for (const [label, edit, fast, wanted, field = true] of [
  ['missing field acknowledgement', { at: symbols.get('GIACK') + 2, value: 0x03 }, false, /acknowledgement reads/],
  ['missing nonfield guard', { at: IRQ + 3, value: 0x21 }, false, /nonfield IRQ reads/, false],
  ['missing FIRQ RTI', { at: FIRQ, value: 0x39 }, true, /RTI must restore/],
]) {
  const altered = Uint8Array.from(rom);
  altered[edit.at - 0x8000] = edit.value;
  const m = machine(altered, 'Dig-It');
  assert.throws(() => take(m, fast, 0x0111, 0x0130, field), wanted, label);
  console.log('Rejected mutant: ' + label);
}

// An FS IRQ from the running VDG/PIA, once in each real video field.
// Enable both interrupt inputs in the stand-in so an unexpected FIRQ is observable.
function periodicFields(m, title) {
  const loop = 0x425C, stack = 0x7F2F, seed = 0xFFFC;
  m.ram.set([0x20, 0xFE], loop); // BRA * leaves the interrupted registers and stack untouched
  m.ram[0x112] = seed >> 8;
  m.ram[0x113] = seed & 255;
  m.read(0xFF02); // clear a pending field left by boot
  const cpu = m.cpu;
  Object.assign(cpu, { a: 1, b: 0xB4, dp: 0, x: 0x0111, y: 0x4297, u: 0xFF80, s: stack, cc: 0xA0 });
  cpu.jump(loop);
  let irqs = 0, firqs = 0, returns = 0, active = false;
  m.pcWatch = pc => {
    if (pc === IRQ) {
      irqs++;
      assert.equal(cpu.s, stack - 12, 'hardware IRQ stack depth');
      assert.equal(m.ram[stack - 2] * 256 + m.ram[stack - 1], loop, 'stacked RAM return address');
      active = true;
    } else if (pc === FIRQ) {
      firqs++;
    } else if (active && pc === loop && cpu.willExecute()) {
      returns++;
      active = false;
      assert.deepEqual([cpu.s, cpu.cc, cpu.a, cpu.b, cpu.dp, cpu.x, cpu.y, cpu.u],
        [stack, 0xA0, 1, 0xB4, 0, 0x0111, 0x4297, 0xFF80], 'registers restored at interrupted instruction');
    }
  };
  try {
    for (let field = 1; field <= 8; field++) {
      assert.equal(m.runFrame(), true);
      assert.equal(irqs, field, title + ': exactly one IRQ per field');
      assert.equal(firqs, 0, title + ': no spontaneous FIRQ');
      assert.equal(returns, field, title + ': each IRQ returned to the loop');
      assert.equal((m.ram[0x112] << 8) | m.ram[0x113], (seed + field) & 0xFFFF,
        title + ': one timer increment per field, including rollover');
    }
  } finally {
    m.pcWatch = null;
  }
}
for (const title of ['Dig-It', 'Fishy Business', 'Gridrunner']) {
  periodicFields(machine(rom, title), title);
  console.log(title + ': 8 scheduled fields, 8 restored IRQ returns, timer +8, zero FIRQ');
}
{
  let changed = false;
  // Changing the immediate preserves instruction length. Keep the game vectors and release layout.
  const wrong = buildBasic({ checks: 'production', edit(file, text) {
    if (file !== 'd64basic.asm') return text;
    return text.replace(/(LDD\s+TIMER\s*\n\s*ADDD\s+)#1/, (_, prefix) => {
      changed = true;
      return prefix + '#2';
    });
  } });
  assert.ok(changed, 'located the game timer increment');
  assert.throws(() => periodicFields(machine(wrong.rom, 'Dig-It'), 'Dig-It'), /one timer increment per field/);
  console.log('Rejected mutant: double timer increment across real fields');
}

console.log('all planted interrupt checks passed');
