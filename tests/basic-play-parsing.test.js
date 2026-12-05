// The PLAY parser's bb16 contract. The recordings include key entry before the
// sound. Compare the individual notes, so an error after a partial tune fails.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { buildBasic } = require('../tools/build-basic.js');
const { Emu, runCase } = require('./basic/harness.js');
const cases = path.join(__dirname, 'basic/cases');
const records = fs.readFileSync(path.join(__dirname, 'basic/bb/bb16-real.jsonl'), 'utf8')
  .trim().split('\n').map(line => JSON.parse(line));
const { rom, symbols } = buildBasic();
const field = 312 * 57;
// Durations of the surviving 4816babe tones. Missing notes after an old
// parser error have no floor, and rejected accidentals produce silence.
const floors = {
  'play-octave-operators': {
    'absolute': [127982, 141003, 136395, 144831, 140894],
    'relative': [131004, 145273, 142237],
    'half-only': [130323],
    'bare-up': [127982],
    'bare-down': [140268],
  },
  'play-tempo-halves': {
    'absolute': [273512, 142405, 284579],
    'relative': [279702],
    'half-only': [132558],
  },
  'play-invalid-domain': {
    'recovery': [137508],
  },
  'play-dotted-default': {
    'plain': [273073, 286827],
    'dotted': [421527, 426493],
    'twice': [485926, 500480],
  },
  'play-substring-terminator': {
    'terminated': [130174, 140825, 144216],
  },
};
let checks = 0;
const failures = [];
function check(label, fn) {
  checks++;
  try { fn(); } catch (err) { failures.push(label + ' ' + err.message); }
}
for (const name of ['play-octave-operators', 'play-tempo-halves', 'play-invalid-domain',
  'play-dotted-default', 'play-substring-terminator']) {
  const ref = records.find(r => r.case === name);
  const got = runCase(rom, fs.readFileSync(path.join(cases, name + '.bas'), 'utf8'));
  check(name + ' transcript', () => assert.deepEqual(got.transcript, ref.transcript));
  check(name + ' probes', () => assert.deepEqual(got.sounds.map(s => s.name), ref.sounds.map(s => s.name)));
  for (const [i, want] of ref.sounds.entries()) {
    const sound = got.sounds[i];
    check(name + '/' + want.name, () => {
      assert.deepEqual(sound.end, want.end);
      assert.deepEqual(sound.tones.map(t => t.period), want.tones.map(t => t.period));
      for (const [j, note] of want.tones.entries()) {
        const actual = sound.tones[j];
        const baseLength = floors[name][want.name]?.[j];
        if (baseLength !== undefined) assert.ok(actual.length >= baseLength,
          'note ' + (j + 1) + ' is shorter than 4816babe: ' + actual.length + ' < ' + baseLength);
        if (!note.length) assert.equal(actual.length, 0);
        else assert.ok(Math.abs(actual.length - note.length) <= field,
          'note ' + (j + 1) + ' measured ' + actual.length + ' cycles, recorded ' + note.length);
      }
    });
  }
}
// Uninterrupted setup E cycles from the package 12b image. A one-field
// request and both saturation paths also exercise the original speed floor.
const m = Emu.createMachine('dragon64');
m.setRoms({ basic: rom, basic64: null });
m.reset(true);
// Measure only the invalid accidental's recovery, from PYBAD to the common
// error path. At O3 the wait adds 800 E cycles to the 29-cycle edge path.
for (const [octave, expected] of [[1, 29], [2, 429], [3, 829], [4, 1229], [5, 29]]) {
  check('invalid accidental recovery at O' + octave, () => {
    const cpu = m.cpu;
    cpu.dp = 0;
    cpu.cc = 0x50;
    m.ram[symbols.get('PLOCT')] = octave;
    cpu.jump(symbols.get('PYBAD'));
    let cycles = 0;
    while (cpu.pc !== symbols.get('PFC') && cycles < 2000) cycles += cpu.step();
    assert.equal(cpu.pc, symbols.get('PFC'));
    assert.equal(cycles, expected);
  });
}
for (const [length, tempo, fields, floor] of [[255,255,1,134], [4,4,32,344],
  [1,2,255,1912], [1,1,255,3659]]) {
  check('double-dot setup L' + length + ' T' + tempo, () => {
    const cpu = m.cpu;
    cpu.s = 0x7000;
    m.ram.set([0x70, 0x80], cpu.s);
    cpu.cc = 0x50;
    cpu.dp = 0;
    cpu.b = length;
    cpu.a = 2;
    m.ram[symbols.get('PLTMP')] = tempo;
    cpu.jump(symbols.get('PLDUR'));
    let cycles = 0;
    while (cpu.pc !== 0x7080 && cycles < 10000) cycles += cpu.step();
    assert.equal(cpu.pc, 0x7080);
    assert.equal(cpu.x, fields);
    assert.ok(cycles >= floor, cycles + ' < ' + floor);
  });
}
for (const msg of failures) console.log('FAIL ' + msg);
const passed = checks - failures.length;
console.log(`\n${passed}/${checks} passed`);
process.exitCode = failures.length ? 1 : 0;
