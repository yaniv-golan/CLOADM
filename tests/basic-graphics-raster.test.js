// Exercise the actual 6809 code. Final pictures alone cannot show write order,
// an extra visit to a pixel or the value of B at the last plot.
const assert = require('node:assert/strict');
const { Emu } = require('./basic/harness.js');
const { buildBasic } = require('../tools/build-basic.js');
const image = buildBasic();
const at = Object.fromEntries(image.symbols);
const stack = 0x7000, start = 0x600;
function machine(rom) {
  const m = Emu.createMachine('dragon64');
  m.setRoms({ basic: rom, basic64: null });
  m.reset(true);
  const c = m.cpu, r = m.ram;
  const word = (p, n) => { r[p] = n >> 8; r[p + 1] = n; };
  function call(pc, trace) {
    word(stack, 0x400);
    c.s = stack;
    c.dp = 0;
    c.cc = 0x50;
    c.jump(pc);
    for (let i = 0; i < 60000; i++) {
      if (c.pc === 0x400) { assert.equal(c.s, stack + 2); return; }
      if (trace && c.pc === at.PLOTM) trace.push([c.x, c.a]);
      c.step();
    }
    assert.fail('did not return');
  }
  return { c, r, word, call };
}

// Use integer interpolation in the direction of increasing major coordinate.
// Reverse the list, including tied pixels, when drawing in the other direction.
function line({ c, r, word, call }, mode, x0, y0, x1, y1) {
  const clip = (a, limit) => Math.max(0, Math.min(limit, a));
  word(at.GMENT, at.GMTAB + 4 * mode);
  word(at.GBEG, start);
  word(at.LASTX, x0);
  word(at.LASTY, y0);
  c.x = x1 & 65535;
  c.y = y1 & 65535;
  r[at.GCOLB] = 0xaa;
  r.fill(0x35, start, start + 6144);
  const trace = [];
  call(at.LINETO, trace);
  assert.equal(c.x, clip(x1, 255));
  assert.equal(c.y, clip(y1, 191));
  assert.deepEqual([...r.slice(at.LASTX, at.LASTX + 4)], [0, c.x, 0, c.y]);
  const point = (x, y) => [clip(x, 255) >> (mode < 4), clip(y, 191) >> (mode < 2)];
  let a = point(x0, y0), b = point(x1, y1);
  const dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]);
  const major = dx >= dy ? 0 : 1, n = Math.max(dx, dy), backwards = a[major] > b[major];
  if (backwards) [a, b] = [b, a];
  const bits = mode % 2 ? 2 : 1, stride = mode < 4 ? 16 * bits : 32;
  const expected = [];
  for (let i = 0; i <= n; i++) {
    const [x, y] = a.map((v, k) => v + Math.sign(b[k] - v) *
      Math.floor((2 * i * Math.abs(b[k] - v) + n) / (2 * (n || 1))));
    expected.push([start + y * stride + (x * bits >> 3), (bits === 2 ? 192 : 128) >> (x * bits & 7)]);
  }
  if (backwards) expected.reverse();
  assert.deepEqual(trace, expected, 'pixel trace');
  assert.equal(c.u, stack - 13 + (major === 0 ? 4 : 0), 'minor record');
  const bytes = new Uint8Array(6144).fill(0x35);
  let last;
  for (const [addr, mask] of expected) {
    last = bytes[addr - start] ^ 0xaa;
    bytes[addr - start] ^= last & mask;
  }
  assert.equal(c.b, last, 'final plot');
  assert.deepEqual(r.slice(start, start + 6144), bytes, 'screen');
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
const edges = [[0, 0, 255, 0], [255, 191, 0, 191], [7, 0, 7, 191], [8, 191, 8, 0],
  [9, 9, 9, 9], [7, 1, 8, 1], [255, 191, 256, 192], [-32, -1, 300, 250]];
for (let i = 0; i < 16; i++) edges.push([i, 5, 37, 5], [38, 12, i, 12], [7, 19, 39, i], [i, 29, 0, 1]);
for (let mode = 0; mode < 5; mode++) for (const args of edges) line(cpu, mode, ...args);
for (let op = 0; op < 16; op++) for (let s = 0; s < 8; s++) for (let d = 0; d < 8; d++)
  copy(cpu, op, s, d, s === d ? 256 : 13);

// The quadrant, sign and fixed-point products can be checked without drawing.
// Use the mathematical sine sampled at 1/64 turns, truncated independently.
function corner({ c, r, word, call }, j, radius, height) {
  r[at.TMPCNT] = j;
  r[at.TMPPT2] = radius;
  word(at.GXY, 128); word(at.GXY + 2, 96);
  word(at.TMPPTR, height); word(at.GMENT, at.GMTAB + 16);
  call(at.CPOINT);
  const offset = (i, h) => {
    const s = Math.sin((i % 64) * Math.PI / 32);
    const magnitude = Math.floor(radius * Math.floor(Math.abs(s) * 65536) / 65536);
    return Math.sign(s) * Math.floor(magnitude * h / 256);
  };
  assert.deepEqual([c.x, c.y], [(128 + offset(j + 16, 256)) & 65535,
    (96 + offset(j, height)) & 65535], 'circle corner');
}
for (let j = 0; j < 256; j++) for (const h of [0, 127, 256, 513, 65535]) corner(cpu, j, 255, h);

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
assert.throws(() => line(change('line.inc', 'LFLEFT  ASLA', 'LFLEFT  LSRA'), 4, 23, 1, 0, 1), /pixel trace/);
assert.throws(() => line(change('line.inc', 'LFV     LDB     #32', 'LFV     LDB     #31'), 4, 8, 2, 8, 9), /pixel trace/);
assert.throws(() => copy(change('getput.inc', 'BC2     LSRB', 'BC2     ASLB'), 12, 3, 6, 17), /bit copy/);
assert.throws(() => corner(change('circle.inc', 'ADDA    #16', 'ADDA    #15'), 0, 255, 256), /circle corner/);
console.log('all line raster, circle and bit copy tests passed');
