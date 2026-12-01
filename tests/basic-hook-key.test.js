// A binary cassette installs its own transfer as the loaded payload. Observe
// the first instruction of the title stub after BASIC closes the cassette.
const assert = require('node:assert/strict');
const { Basic, Emu } = require('./basic/harness.js');
const { rom } = require('../tools/build-basic.js').buildBasic();
const target = 0x6000;
function plant(slot, opcode) {
  const operand = opcode === 0x16 ? target - slot - 3 : target;
  return Uint8Array.of(opcode, operand >> 8, operand & 255);
}
for (const slot of [0x164, 0x167]) {
  for (const opcode of [0x7E, 0xBD, 0x16]) {
    const b = new Basic(rom);
    assert.ok(b.waitOk());
    const m = b.m, r = m.ram;
    r.set([0x1A, 0x50, 0x20, 0xFE], target); // mask interrupts and stop in the stub
    const bytes = Emu.buildCas([{ name: 'HOOK', type: 'binary', load: slot, exec: 0x7123, data: plant(slot, opcode) }]);
    m.deck.insert(new Emu.Tape(bytes, m.tickHz, 'test', m.profile.tape));
    b.type('CLOADM\n', 500);
    assert.ok(b.until(() => m.cpu.pc === target + 2, { limit: 1500 }), slot.toString(16));
    assert.deepEqual([...r.slice(0x9D, 0x9F)], [0x71, 0x23]);
    assert.equal(m.read(0xFF21) & 8, 0);
    assert.equal(m.cpu.a, 0);
    if (opcode === 0xBD) assert.equal(m.read(m.cpu.s) * 256 + m.read(m.cpu.s + 1), slot + 3);
  }
}
// In an ordinary returning hook, change the key and the edit pointer. Check
// that KEYWT passes the first hook's B/X into the next and uses its result.
{
  const b = new Basic(rom);
  assert.ok(b.waitOk());
  const r = b.m.ram;
  r.set([0x86, 65, 0xC6, 0x76, 0x8E, 0x60, 0xFF, 0x39], 0x6100);
  r.set([0xF7, 0x62, 0, 0xBF, 0x62, 1, 0x86, 66, 0x8E, 3, 0, 0x39], 0x6120);
  r.set([0x7E, 0x61, 0], 0x164);
  r.set([0x7E, 0x61, 0x20], 0x167);
  assert.ok(b.until(() => r[0x300] === 66, { limit: 20 }));
  assert.deepEqual([...r.slice(0x6200, 0x6203)], [0x76, 0x60, 0xFF]);
}
for (const opcode of [0x7E, 0xBD, 0x16]) {
  const b = new Basic(rom);
  assert.ok(b.waitOk());
  b.type('PRINT 1');
  b.m.ram.set([0x1A, 0x50, 0x20, 0xFE], target);
  b.m.ram.set(plant(0x182, opcode), 0x182);
  b.type('\n', 50);
  assert.ok(b.until(() => b.m.cpu.pc === target + 2, { limit: 50 }));
  assert.equal(b.m.cpu.b, 7);
}
// A returning line-read hook shortens the command before tokenization.
// Changing A and X must leave the unsigned length in B effective.
for (const spaces of [0, 130]) {
  const b = new Basic(rom);
  assert.ok(b.waitOk());
  const prefix = 'PRINT 63' + ' '.repeat(spaces);
  b.type(prefix + ':PRINT 91');
  b.m.ram.set([0x7E, 0x62, 0], 0x182);
  b.m.ram.set([0x86, 0x81, 0x8E, 0x65, 0, 0xC6, prefix.length, 0x39], 0x6200);
  b.type('\n');
  assert.ok(b.waitOk());
  const output = b.screen().map(line => line.trim());
  assert.ok(output.includes('63'));
  assert.ok(!output.includes('91'));
}
// Both untouched RTS slots must actually execute, alternately, while idle.
{
  const b = new Basic(rom);
  assert.ok(b.waitOk());
  assert.equal(b.m.ram[0x164], 0x39);
  assert.equal(b.m.ram[0x167], 0x39);
  const idle = [];
  b.m.addProbe(pc => { if (pc === 0x164 || pc === 0x167) idle.push(pc); });
  b.run(4);
  assert.ok(idle.length >= 4);
  assert.ok(idle.slice(1).every((pc, i) => pc !== idle[i]));
}
console.log('13/13 passed');
