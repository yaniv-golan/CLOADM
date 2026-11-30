// $0197 is reached by a real statement and after loading a BASIC program.
// An installed binary hook survives CLOADM and can intercept the next command.
const assert = require('node:assert/strict');
const { Basic, Emu } = require('./basic/harness.js');
const { rom } = require('../tools/build-basic.js').buildBasic();
const slot = 0x197, target = 0x6100;
const operations = [0x7E, 0xBD, 0x16];
function machine() {
  const b = new Basic(rom);
  assert.ok(b.waitOk());
  b.m.ram.set([0x1A, 0x50, 0x20, 0xFE], target);
  return b;
}
function transfer(op) {
  const addr = op === 0x16 ? target - slot - 3 : target;
  return Uint8Array.of(op, addr >> 8, addr & 255);
}
function reached(b, op) {
  assert.ok(b.until(() => b.m.cpu.pc === target + 2, { limit: 1500 }));
  if (op === 0xBD) {
    assert.equal(b.m.read(b.m.cpu.s) * 256 + b.m.read(b.m.cpu.s + 1), slot + 3);
  }
}
for (const op of operations) {
  for (const type of ['text', 'binary']) {
    const b = machine(), m = b.m, patch = transfer(op);
    const binary = type === 'binary';
    const file = binary
      ? { name: 'HOOK', type: 'binary', load: slot, exec: target, data: patch }
      : { name: 'LINES', type: 'basic', ascii: true, data: Buffer.from('10 PRINT 73\r') };
    m.deck.insert(new Emu.Tape(Emu.buildCas([file]), m.tickHz, 'test', m.profile.tape));
    if (!binary) {
      m.busTaps.addWriteTap({ start: 0xFF21, end: 0xFF21 }, (_, v) => {
        if (v & 8) m.ram.set(patch, slot);
      });
    }
    b.type((binary ? 'CLOADM' : 'CLOAD') + '\n', 500);
    if (binary) {
      assert.ok(b.waitOk({ limit: 1500 }));
      assert.deepEqual(m.ram.slice(slot, slot + 3), patch);
      b.run(10);
      b.type('PRINT 1\n');
    }
    reached(b, op);
    assert.equal(m.read(0xFF21) & 8, 0);
    if (!binary) assert.deepEqual([...m.ram.slice(0x1E03, 0x1E05)], [0, 10]);
  }
  const b = machine();
  b.m.ram.set(transfer(op), slot);
  b.m.reset(false);
  reached(b, op);
}
for (const cmd of ['PRINT 4', 'INPUT A', 'RUN', 'CSAVE "X"']) {
  const b = machine();
  b.type(cmd);
  b.m.ram.set(transfer(0x7E), slot);
  b.type('\n');
  reached(b, 0x7E);
}
console.log('13/13 passed');
