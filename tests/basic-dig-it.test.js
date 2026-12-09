// Dig-It calls both addresses with an extended JSR. Pin down its title beep and joystick scan separately.
const assert = require('node:assert/strict');
const { buildBasic } = require('../tools/build-basic.js');
const { Basic } = require('./basic/harness.js');
const { rom, symbols } = buildBasic();
const BEEP = 0xBD41, JOY = 0xBD52, STACK = 0x7000, CALL = 0x6000;
const IO = { start: 0xFF00, end: 0xFFDF }, RAM = { start: 0, end: 0x7FFF };

function boot(image) {
  const b = new Basic(image);
  assert.ok(b.waitOk(), 'cold-start prompt');
  return b.m;
}

// Trace only the callee. Include every access to a device and every RAM write, even if RAM's value is unchanged.
function call(m, target, field = false) {
  const c = m.cpu, io = [], ram = [];
  Object.assign(c, { a: 0x76, b: 0xE5, x: 0x1357, y: 0x2468, u: 0x7531, s: STACK, dp: 0, cc: field ? 0x40 : 0x50 });
  m.ram.set([0xBD, target >> 8, target & 255], CALL);
  c.jump(CALL);
  assert.equal(c.step(), 8, 'extended JSR');
  assert.equal(c.pc, target);
  if (field) { m.pia0.setC1('b', true); m.pia0.setC1('b', false); }
  let cycles = 0, minS = c.s;
  const taps = [
    m.busTaps.addReadTap(IO, (a, v) => io.push(['read', a, v])),
    m.busTaps.addWriteTap(IO, (a, v) => io.push(['write', a, v])),
    m.busTaps.addWriteTap(RAM, (a, v) => ram.push([a, v])),
  ];
  try {
    while (c.pc !== CALL + 3 && cycles < 11000) {
      cycles += c.step();
      minS = Math.min(minS, c.s);
    }
  } finally { taps.forEach(remove => remove()); }
  assert.equal(c.pc, CALL + 3, 'returns to Dig-It');
  assert.equal(c.s, STACK, 'restores caller stack');
  return { cycles, io, ram, minS, regs: [c.a, c.b, c.x, c.y, c.u, c.dp, c.cc] };
}

function seedControl(m, side, value) {
  m.write(side === 'a' ? 0xFF01 : 0xFF03, value);
  // Flag bits 7 and 6 are read-only in the control register.
  m.pia0[side].irq1 = Boolean(value & 128);
  m.pia0[side].irq2 = Boolean(value & 64);
  m.pia0.notifyIrq();
}

function beep(image, count = 0x10000) {
  const m = boot(image);
  // Start with Dig-It's $B4/$35 and cover every combination, including the two read-only IRQ flags.
  for (let i = 0; i < count; i++) {
    const a = (i >> 8) ^ 0xB4, b = (i & 255) ^ 0x35;
    seedControl(m, 'a', a);
    seedControl(m, 'b', b);
    const got = call(m, BEEP);
    assert.deepEqual(got.io, [
      ['read', 0xFF01, a], ['write', 0xFF01, a & 0xB7],
      ['read', 0xFF03, b], ['write', 0xFF03, b & 0xF7],
    ], 'ordered PIA masks');
    // U is scratch for this external entry. The preserved game registers are B, X and Y.
    assert.deepEqual(got.regs.slice(0, 4), [b & 0xF7, 0xE5, 0x1357, 0x2468], 'A, B, X and Y');
    assert.equal(got.regs[5], 0, 'caller direct page');
    assert.ok(got.ram.every(([addr]) => addr >= got.minS && addr < STACK - 2), 'writes only its own stack frame');
    assert.equal(got.cycles, 56, '56 E cycles from beep entry');
  }
}

// An independent oracle for JOYIN's successive approximations. On each axis the DAC tries bits 5
// through 0, retaining each trial bit when the comparator reads high. The DAC uses data bits 7..2.
function joystickIO(axes, field) {
  const trace = field ? [['read', 0xFF03, 0xB5], ['read', 0xFF02, 0]] : [];
  trace.push(['read', 0xFF23, 0x37], ['write', 0xFF23, 0x34]);
  axes.forEach((axis, i) => {
    trace.push(['write', 0xFF01, i & 1 ? 0x3C : 0x34], ['write', 0xFF03, i & 2 ? 0x3D : 0x35]);
    let result = 0;
    for (let bit = 32; bit; bit >>= 1) {
      const trial = result | bit;
      trace.push(['write', 0xFF20, trial << 2], ['read', 0xFF00, axis >= trial ? 0xFF : 0x7F]);
      if (axis >= trial) result = trial;
    }
  });
  trace.push(['write', 0xFF01, 0x34], ['write', 0xFF03, 0x35], ['write', 0xFF23, 0x37]);
  return trace;
}

function joystick(image) {
  const m = boot(image);
  // Dig-It's RAM vectors. Counting one real field on the last sample distinguishes an interrupt
  // from a slower scan at the ends of travel. Start TIMER one tick before a low-byte rollover.
  m.ram.set([0x7E, 0x9D, 0x3D, 0x7E, 0xB4, 0x69], 0x10C);
  m.ram.set([0x24, 0xFF], 0x112);
  m.read(0xFF02);
  const samples = [
    [[3, 17, 40, 61], 9280, false], [[48, 21, 5, 57], 1220, false],
    [[0, 63, 63, 0], 1220, false], [[63, 0, 0, 63], 1320, true],
  ];
  for (const [i, [axes, cycles, field]] of samples.entries()) {
    [m.joy[0][0], m.joy[0][1], m.joy[1][0], m.joy[1][1]] = axes;
    const got = call(m, JOY, field);
    const axisWrites = axes.map((v, n) => [0x15A + n, v]);
    assert.deepEqual(got.ram.filter(([a]) => a >= 0x15A && a <= 0x15D), axisWrites, 'four ordered axis writes');
    const extra = field ? [[0x112, 0x25], [0x113, 0]] : i === 0 ? [[symbols.get('JYSEEN'), 1]] : [];
    assert.deepEqual(got.ram.filter(([a]) => a < got.minS || a >= STACK), [...extra, ...axisWrites],
      'only the first-call flag, interrupt timer and axis results outside the stack');
    assert.deepEqual([...m.ram.slice(0x15A, 0x15E)], axes);
    assert.deepEqual(got.io, joystickIO(axes, field), 'ordered device reads and writes, six DAC trials per axis');
    assert.deepEqual(got.regs, [0x37, 0x35, 0x15E, 0x2468, 0xFF01, 0, field ? 0xC0 : 0x50], 'native JOYIN registers');
    assert.equal(got.cycles, cycles, 'cycles from joystick entry');
  }
}

// Compile each single-operand mutation with the production layout checks: require the ABI
// assertion itself to reject the mutant. Dig-It's recorded controls alone accept the wrong mask.
function soundMutant(pattern, replacement) {
  return buildBasic({ checks: 'production', edit(file, source) {
    if (file !== 'sound.inc') return source;
    const changed = source.replace(pattern, replacement);
    assert.notEqual(changed, source, 'located the sound operand to mutate');
    return changed;
  } }).rom;
}

beep(rom);
const wrongMask = soundMutant(/(DIGBEEP[\s\S]*?LDA\s+)#\$B7\b/, '$1#$BF');
beep(wrongMask, 1);
assert.throws(() => beep(wrongMask), /ordered PIA masks/);
console.log('Dig-It $BD41: 65,536 control pairs, 56 E cycles, wrong mask rejected');
joystick(rom);
const fiveBits = soundMutant(/(JYLOW[ \t]+EORB[^\n]*\n\s*LSRA\s*\n\s*CMPA\s+)#2\b/, '$1#4');
assert.throws(() => joystick(fiveBits), /four ordered axis writes/);
console.log('Dig-It $BD52: 9280 / 1220 / 1220 / 1320 E cycles, five-bit scan rejected');
console.log('all Dig-It entry checks passed');
