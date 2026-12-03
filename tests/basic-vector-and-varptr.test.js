// CPU interrupts enter through the cold-installed RAM JMPs and return to RAM.
const assert = require('node:assert/strict');
const { Basic, Emu } = require('./basic/harness.js');
const { rom, symbols } = require('../tools/build-basic.js').buildBasic();
function boot() {
  const b = new Basic(rom);
  assert.ok(b.waitOk());
  return b;
}
for (const kind of ['firq', 'nmi']) {
  const b = boot(), m = b.m, c = m.cpu;
  m.ram.set([0x20, 0xFE], 0x7000);
  Object.assign(c, { a: 0x4C, b: 0xAD, x: 0x1234, y: 0xABCD, u: 0x5678, s: 0x7100, cc: 0x11 });
  c.jump(0x7000);
  const slot = kind === 'firq' ? 0x010F : 0x0109;
  let visits = 0, reads = 0;
  m.addProbe(pc => { if (pc === slot) visits++; });
  m.busTaps.addReadTap({ start: 0xFF22, end: 0xFF22 }, () => { reads++; });
  if (kind === 'firq') {
    m.write(0xFF23, 7); // CB1 rising, IRQ enabled, peripheral data selected
    m.pia1.setC1('b', false);
    m.pia1.setC1('b', true);
    assert.ok(m.pia1.irqB());
  } else c.nmi();
  m.runFrame();
  assert.equal(visits, 1);
  assert.equal(reads, kind === 'firq' ? 1 : 0);
  assert.equal(m.pia1.irqB(), false);
  assert.deepEqual([c.pc, c.s, c.a, c.b, c.x, c.y, c.u, c.cc & 0x7F],
    [0x7000, 0x7100, 0x4C, 0xAD, 0x1234, 0xABCD, 0x5678, 0x11]);
}
// RPAREN is a replaceable RAM entry. A wrapper can consume ')' correctly
// and return a different X. VARPTR must still produce the variable address.
for (const hook of [false, true]) {
  const b = boot();
  if (hook) {
    const s = symbols;
    const code = Emu.assemble(' ORG $7000\n JSR ' + s.get('RPAREN') +
      '\n PSHS CC\n LDX #$6000\n PULS CC,PC', '6809');
    assert.ok(code.ok);
    b.m.ram.set(code.segments[0].data, 0x7000);
    b.m.ram.set([0x7E, 0x70, 0], s.get('ZRPAREN'));
  }
  // These exactly representable MBF powers have exponent bytes 129 and 130.
  for (const [line, value] of [['A=1:PRINT PEEK(VARPTR(A))', ' 129'],
    ['DIM V(2):V(1)=2:PRINT PEEK(VARPTR(V(1)))', ' 130']]) {
    b.type(line + '\n');
    assert.ok(b.waitOk());
    assert.ok(b.screen().includes(value), b.screen().join('\n'));
  }
}
console.log('4/4 passed');
