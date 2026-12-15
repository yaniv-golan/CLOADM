// The cold FIRQ vector still points at BASIC's FIRQSV. Drive CART while RAM
// code is running, without reprogramming the PIA or forcing the CPU line.
const assert = require('node:assert/strict');
const { Basic } = require('./basic/harness.js');
const { rom, symbols } = require('../tools/build-basic.js').buildBasic();
const basic = new Basic(rom);
assert.ok(basic.waitOk(), 'cold-start prompt');
const { m } = basic, { cpu } = m;
const loop = 0x425C, stack = 0x7F2F, handler = symbols.get('FIRQSV');
assert.equal(m.read(0xFF23) & 0x3F, 0x37, 'cold CRB enables rising-edge CB1');
assert.equal(m.pia1.b.c1, false, 'CART starts low');
assert.equal(cpu.firqLine, false, 'no pending FIRQ');
m.ram.set([0x20, 0xFE], loop); // BRA * preserves the interrupted state
const a = 0x5A, cc = 0x35; // mask field IRQs, leave F and E clear for the short frame
Object.assign(cpu, { a, b: 0xC3, cc, s: stack });
cpu.jump(loop);

let visits = 0, entries = 0, reads = 0, returns = 0;
const removeRead = m.busTaps.addReadTap({ start: 0xFF22, end: 0xFF22 }, () => {
  assert.equal(entries - returns, 1, 'only FIRQSV reads PIA1 port B');
  reads++;
});
const removeProbe = m.addProbe(pc => {
  if (!cpu.willExecute()) return;
  if (pc === loop && ++visits === 3) {
    m.setLine('test-cart', 'cart', true); // hold high for the rest of the frame
    assert.ok(m.pia1.b.irq1 && cpu.firqLine, 'CART edge raised FIRQ');
  } else if (pc === handler) {
    entries++;
    assert.equal(entries, 1, 'one FIRQSV entry for one CART edge');
    assert.equal(cpu.s, stack - 3, 'short FIRQ frame');
    assert.equal(m.ram[stack - 2] * 256 + m.ram[stack - 1], loop, 'stacked return PC');
  } else if (entries > returns && (pc === loop || cpu.s > stack - 3)) {
    // Once the short frame has been popped, even partly, check the very next PC.
    assert.equal(pc, loop, 'resume at the interrupted instruction');
    assert.deepEqual([cpu.a, cpu.cc, cpu.s], [a, cc, stack], 'A, CC and S on return from FIRQSV');
    assert.equal(reads, 1, 'one $FF22 read before return');
    assert.equal(m.pia1.b.irq1, false, 'CB1 acknowledged');
    assert.equal(cpu.firqLine, false, 'FIRQ released');
    returns++;
  }
});
try {
  assert.equal(m.runFrame(), true);
} finally {
  removeProbe();
  removeRead();
}
assert.deepEqual([entries, reads, returns], [1, 1, 1], 'one FIRQSV entry, acknowledgement and return');
console.log('all cold FIRQ checks passed');
