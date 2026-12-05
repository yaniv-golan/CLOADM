// Package 16, item 5. The guest can read the DDR by clearing CRB bit 2.
// Drive CART at the machine boundary and observe the PIA flag and the CPU line.
const assert = require('node:assert/strict');
const { Basic } = require('./basic/harness.js');
const { buildBasic } = require('../tools/build-basic.js');

function observe(rom) {
  const b = new Basic(rom);
  assert.ok(b.waitOk(), 'cold boot reached OK');
  const m = b.m;
  const control = m.read(0xFF23) & 0x3F;
  m.write(0xFF23, control & ~4);
  const direction = m.read(0xFF22);
  m.write(0xFF23, control);

  const pins = m.read(0xFF22);
  m.write(0xFF22, pins & ~2);
  const low = m.soundLevel;
  m.write(0xFF22, pins | 2);
  const pb1Step = m.soundLevel - low;

  const status = () => [!!(m.read(0xFF23) & 0x80), m.cpu.firqLine];
  m.setLine('test-cart', 'cart', false);
  m.read(0xFF22);                    // clear any pending edge
  m.setLine('test-cart', 'cart', true);
  const rising = status();
  m.read(0xFF22);                    // acknowledge while CART is still high
  const acknowledged = status();
  m.setLine('test-cart', 'cart', true);
  const held = status();
  m.setLine('test-cart', 'cart', false);
  const falling = status();
  return { control, direction, pb1Step, rising, acknowledged, held, falling };
}

const observed = observe(buildBasic().rom);
assert.equal(observed.direction, 0xF8, 'only PB3–PB7 are outputs after cold start');
assert.equal(observed.pb1Step, 0, 'POKE to PB1 leaves the speaker level alone');
assert.equal(observed.control, 0x37, 'cold PIA1 CRB');
assert.deepEqual(observed.rising, [true, true], 'CART rising sets IRQB1 and asserts FIRQ');
for (const event of ['acknowledged', 'held', 'falling']) {
  assert.deepEqual(observed[event], [false, false], event);
}

// Retain each failure independently. With CB1 disabled the flag still latches,
// which makes checking only the flag insufficient to detect the enable mutant.
function changed(oldPair, newPair) {
  const rom = buildBasic({ edit: (file, src) => {
    if (file !== 'gfx.inc') return src;
    assert.ok(src.includes(oldPair), 'mutant site exists: ' + oldPair);
    return src.replace(oldPair, newPair);
  } }).rom;
  return observe(rom);
}
const drivePB1 = changed('$22,$F8', '$22,$FE');
assert.equal(drivePB1.direction, 0xFE);
assert.ok(drivePB1.pb1Step > 0, 'driving PB1 changes the sound');
const wrongEdge = changed('$23,$37', '$23,$35');
assert.deepEqual(wrongEdge.rising, [false, false]);
assert.deepEqual(wrongEdge.falling, [true, true]);
const disabled = changed('$23,$37', '$23,$36');
assert.deepEqual(disabled.rising, [true, false]);

console.log('all cold PIA1 checks passed');
