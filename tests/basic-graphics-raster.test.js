// Exercise the actual 6809 code. Final pictures alone cannot show write order,
// an extra visit to a pixel or the value of B at the last plot.
const assert = require('node:assert/strict');
const { Emu } = require('./basic/harness.js');
const { MODES } = require('./basic/gfxmodel.js');
const { buildBasic } = require('../tools/build-basic.js');
const image = buildBasic();
const at = Object.fromEntries(image.symbols);
const stack = 0x7000, start = 0x600;
const clip = (a, limit) => Math.max(0, Math.min(limit, a));
function machine(rom) {
  const m = Emu.createMachine('dragon64');
  m.setRoms({ basic: rom, basic64: null });
  m.reset(true);
  const c = m.cpu, r = m.ram;
  const word = (p, n) => { r[p] = n >> 8; r[p + 1] = n; };
  // BFILL consumes the F. Install the RAM character fetcher as cold start does.
  r.set(rom.subarray(at.CGIMAGE - 0x8000, at.CGIMEND - 0x8000), at.ZCHRGET);
  function call(pc, trace, minima) {
    word(stack, 0x400);
    c.s = stack;
    c.dp = 0;
    c.cc = 0x50;
    c.jump(pc);
    for (let i = 0; i < 60000; i++) {
      if (c.pc === 0x400) { assert.equal(c.s, stack + 2); return; }
      if (minima && c.pc === at.LFRECT) minima.push(r[c.s + 3], r[c.s + 7]);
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

// Enter through BFILL so both signed corners go through the real axis setup.
// Clamp each end separately. Even a box wholly past one edge draws on that edge.
function box({ c, r, word, call }, mode, x0, y0, x1, y1) {
  const label = `BF PMODE ${mode} (${x0},${y0})-(${x1},${y1})`;
  const { xh, yh, bpp, bpr } = MODES[mode];
  const colour = bpp === 1 ? 0xff : 0xaa;
  word(at.GMENT, at.GMTAB + 4 * mode);
  word(at.GBEG, start);
  word(at.LASTX, x0);
  word(at.LASTY, y0);
  c.x = x1 & 65535;
  c.y = y1 & 65535;
  word(at.TXTPTR, 0x500);
  r.set([70, 0], 0x500); // F, end of line
  r[at.GCOLB] = colour;
  r.fill(0x35, start, start + 6144);
  const trace = [], minima = [];
  call(at.BFILL, trace, minima);

  const endX = clip(x1, 255), endY = clip(y1, 191);
  const [left, right] = [clip(x0, 255) >> xh, endX >> xh].sort((a, b) => a - b);
  const [top, bottom] = [clip(y0, 191) >> yh, endY >> yh].sort((a, b) => a - b);
  assert.deepEqual(minima, [left, top], label + ' native minima');
  const bytes = new Uint8Array(6144).fill(0x35), expected = [];
  let xor;
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
    const bit = x * bpp, i = y * bpr + (bit >> 3);
    const mask = (bpp === 1 ? 0x80 : 0xc0) >> (bit & 7);
    expected.push([start + i, mask]);
    xor = bytes[i] ^ colour;
    bytes[i] = (bytes[i] & ~mask) | (colour & mask);
  }
  assert.equal(trace.length, expected.length, label + ' plot count');
  for (let i = 0; i < expected.length; i++) assert.deepEqual(trace[i], expected[i], label + ' plot ' + i);
  assert.deepEqual(r.slice(start, start + 6144), bytes, label + ' screen');
  assert.deepEqual([c.x, c.y], [endX, endY], label + ' endpoint');
  assert.deepEqual([...r.slice(at.LASTX, at.LASTY + 2)], [0, endX, 0, endY], label + ' last point');
  assert.equal(c.u, bpp === 1 ? at.PNMONO : at.PRIGHT, label + ' pixel step');

  // The exhausted pixel count is pulled into A. The last step leaves the next
  // address low byte in B on a wrap, the LSRA opcode in mono, else the low
  // byte of the second MUL on PLOTM's new byte and colour XOR.
  const [addr, mask] = expected.at(-1);
  const product = bytes[addr - start] * xor;
  const b = mask & 1 ? (addr + 1) & 255 : bpp === 1 ? 0x44 : ((product >> 8) * (product & 255)) & 255;
  assert.deepEqual([c.a, c.b], [0, b], label + ' return A,B');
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
const boxes = [
  [5, 2, 21, 5], [21, 2, 5, 5], [5, 5, 21, 2], [21, 5, 5, 2], // all four orders
  [-9, -3, 17, 7], [17, 7, -9, -3], [300, 210, 241, 185], // partly clipped
  [-30, 29, -2, 13], [260, 200, 301, 230], // wholly outside, clamped to a column or a point
  [31, 9, 7, 9], [15, 191, 15, 0], [9, 9, 9, 9], [14, 6, 15, 7],
  [0, 0, 255, 0], [255, 191, 0, 191], [-1, 50, 256, 52], // 256 pixels per row in PMODE 4
];
for (let mode = 0; mode < 5; mode++) for (const args of boxes) box(cpu, mode, ...args);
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
assert.throws(() => box(change('line.inc', 'INC     1,S', 'TST     1,S'), 0, ...boxes[0]), /BF .* plot count/);
// For native rows 1 and 2 the countdown gives exactly the same picture in reverse row order.
assert.throws(() => box(change('line.inc', 'LDB     7,S', 'LDB     5,S'), 0, ...boxes[0]), /BF .* plot 0\b/);
assert.throws(() => box(change('line.inc', 'PULS    A\n        INC     7,S',
  'PULS    B\n        INC     7,S'), 0, ...boxes[0]), /BF .* return A,B/);
assert.throws(() => copy(change('getput.inc', 'BC2     LSRB', 'BC2     ASLB'), 12, 3, 6, 17), /bit copy/);
assert.throws(() => corner(change('circle.inc', 'ADDA    #16', 'ADDA    #15'), 0, 255, 256), /circle corner/);
console.log('all line raster, filled box, circle and bit copy tests passed');
