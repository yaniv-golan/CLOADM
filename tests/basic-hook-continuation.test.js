// A binary title can install its own continuation hook. CLOAD of a text
// program also completes through the same slot after its motor stops.
const assert = require('node:assert/strict');
const { Basic, Emu } = require('./basic/harness.js');
const { rom } = require('../tools/build-basic.js').buildBasic();
const slot = 0x1A3, target = 0x6000;
for (const type of ['binary', 'text']) {
  for (const op of [0x7E, 0xBD, 0x16]) {
    const b = new Basic(rom), m = b.m;
    assert.ok(b.waitOk());
    const addr = op === 0x16 ? target - slot - 3 : target;
    const patch = Uint8Array.of(op, addr >> 8, addr & 255);
    m.ram.set([0x1A, 0x50, 0x20, 0xFE], target);
    const binary = type === 'binary';
    const file = binary ? { name: 'CONT', type: 'binary', load: slot, exec: 0x7013, data: patch }
      : { name: 'LINES', type: 'basic', ascii: true, data: Buffer.from('10 PRINT 73\r') };
    m.deck.insert(new Emu.Tape(Emu.buildCas([file]), m.tickHz, 'test', m.profile.tape));
    if (!binary) {
      m.busTaps.addWriteTap({ start: 0xFF21, end: 0xFF21 }, (_, v) => {
        if (v & 8) m.ram.set(patch, slot);
      });
    }
    b.type((binary ? 'CLOADM' : 'CLOAD') + '\n', 500);
    assert.ok(b.until(() => m.cpu.pc === target + 2, { limit: 1500 }));
    assert.equal(m.read(0xFF21) & 8, 0);
    if (binary) assert.deepEqual([...m.ram.slice(0x9D, 0x9F)], [0x70, 0x13]);
    else assert.deepEqual([...m.ram.slice(0x1E03, 0x1E05)], [0, 10]);
  }
}
console.log('6/6 passed');
