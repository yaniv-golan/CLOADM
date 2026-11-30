// BASIC commands and a damaged synthetic cassette reach writable error hooks.
const assert = require('node:assert/strict');
const { Basic, Emu } = require('./basic/harness.js');
const { rom } = require('../tools/build-basic.js').buildBasic();
const target = 0x6000;
function machine() {
  const b = new Basic(rom);
  assert.ok(b.waitOk());
  return b;
}
function stopAt(b, slot, op) {
  const to = op === 0x16 ? target - slot - 3 : target;
  b.m.ram.set([op, to >> 8, to & 255], slot);
  b.m.ram.set([0x1A, 0x50, 0x20, 0xFE], target);
}
function trigger(b, text) {
  b.type(text + '\n', 500);
  assert.ok(b.until(() => b.m.cpu.pc === target + 2, { limit: 1600 }), text);
}
for (const slot of [0x18E, 0x191]) {
  for (const op of [0x7E, 0xBD, 0x16]) {
    const b = machine();
    stopAt(b, slot, op);
    trigger(b, 'PRINT 1/0');
    assert.deepEqual([b.m.cpu.a, b.m.cpu.b], [0x81, 3]);
    if (op === 0xBD) assert.equal(b.m.read(b.m.cpu.s) * 256 + b.m.read(b.m.cpu.s + 1), slot + 3);
  }
}
for (const [cmd, code] of [['PRINT 1E99', 0xBD], ['GOTO 54321', 0x27], ['CLEAR 10:A$=STRING$(100,65)', 0x7F]]) {
  const b = machine();
  stopAt(b, 0x18E, 0x7E);
  trigger(b, cmd);
  assert.deepEqual([b.m.cpu.a, b.m.cpu.b], [code, 3], cmd);
}
{
  const b = machine();
  const tape = Uint8Array.from(Emu.buildCas([{ name: 'BAD', type: 'binary', load: 0x6200, exec: 0x6200, data: [4, 5, 6] }]));
  const block = [...Emu.casBlocks(tape)].find(k => k.type === 1);
  tape[block.start + 3] ^= 1;
  assert.equal([...Emu.casBlocks(tape)].filter(k => !k.ok).length, 1);
  b.m.deck.insert(new Emu.Tape(tape, b.m.tickHz, 'test', b.m.profile.tape));
  stopAt(b, 0x18E, 0x16);
  trigger(b, 'CLOADM');
  assert.equal(b.m.cpu.b, 3);
}
{
  const b = machine();
  // A returning first hook changes B. The tail sees that B, and the error
  // formatter uses it as the length of the question mark and error letters.
  b.m.ram.set([0xC6, 2, 0x39], 0x18E);
  b.m.ram.set([0xF7, 0x62, 0], 0x191);
  b.type('PRINT 1/0\n');
  assert.ok(b.waitOk());
  assert.equal(b.m.ram[0x6200], 2);
  assert.ok(b.screen().includes('?/ ERROR'));
}
console.log('11/11 passed');
