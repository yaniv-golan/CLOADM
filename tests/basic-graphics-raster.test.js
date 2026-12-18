// Exercise BITCPY on the 6809, including source and destination alignment.
const assert = require('node:assert/strict');
const { Emu } = require('./basic/harness.js');
const { buildBasic } = require('../tools/build-basic.js');
const image = buildBasic();
const at = Object.fromEntries(image.symbols);
const stack = 0x7000;
function machine(rom) {
  const m = Emu.createMachine('dragon64');
  m.setRoms({ basic: rom, basic64: null });
  m.reset(true);
  const c = m.cpu, r = m.ram;
  const word = (p, n) => { r[p] = n >> 8; r[p + 1] = n; };
  function call(pc) {
    word(stack, 0x400);
    c.s = stack;
    c.dp = 0;
    c.cc = 0x50;
    c.jump(pc);
    for (let i = 0; i < 60000; i++) {
      if (c.pc === 0x400) { assert.equal(c.s, stack + 2); return; }
      c.step();
    }
    assert.fail('did not return');
  }
  return { c, r, word, call };
}

// Independent bit oracle, including a partly used byte at each end.
function copy({ c, r, call }, op, s, d, n) {
  c.x = 0x2100; c.u = 0x2200; c.y = n;
  r[at.GPLUT] = op;
  r[at.SMASK] = 128 >> s;
  r[at.DMASK] = 128 >> d;
  const expected = new Uint8Array(36);
  for (let i = 0; i < 36; i++) {
    r[c.x + i] = i * 73 + 0x5c;
    expected[i] = r[c.u + i] = i * 13 + 0x36;
  }
  for (let i = 0; i < n; i++) {
    const src = (r[c.x + ((s + i) >> 3)] >> (7 - ((s + i) & 7))) & 1;
    const offset = (d + i) >> 3, bit = 128 >> ((d + i) & 7);
    const dst = Number(!!(expected[offset] & bit));
    if ((op >> (2 * src + dst)) & 1) expected[offset] |= bit;
    else expected[offset] &= ~bit;
  }
  call(at.BITCPY);
  assert.deepEqual(r.slice(0x2200, 0x2200 + expected.length), expected, 'bit copy');
  assert.equal(c.x, 0x2100 + ((n + s) >> 3));
  assert.equal(c.u, 0x2200 + ((n + d) >> 3));
  assert.equal(r[at.SMASK], 128 >> ((s + n) & 7));
  assert.equal(r[at.DMASK], 128 >> ((d + n) & 7));
}
const cpu = machine(image.rom);
for (let op = 0; op < 16; op++) for (let s = 0; s < 8; s++) for (let d = 0; d < 8; d++)
  copy(cpu, op, s, d, s === d ? 256 : 13);

// Same-width substitutions keep every entry address fixed.
function change(file, from, to) {
  const b = buildBasic({ checks: 'production', edit(f, text) {
    if (file !== f) return text;
    assert.ok(text.includes(from));
    return text.replace(from, to);
  } });
  assert.notDeepEqual(b.rom, image.rom);
  return machine(b.rom);
}
assert.throws(() => copy(change('getput.inc', 'BC2     LSRB', 'BC2     ASLB'), 12, 3, 6, 17), /bit copy/);
console.log('all bit copy tests passed');
