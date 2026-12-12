// GET through the real tokenizer, parser and array lookup. The bitwise model
// supplies the result independently of how the 6809 groups the screen bytes.
const assert = require('node:assert/strict');
const { buildBasic } = require('../tools/build-basic.js');
const { Basic } = require('./basic/harness.js');
const { MODES, Picture, getRect } = require('./basic/gfxmodel.js');
const { rom, symbols } = buildBasic();
const at = Object.fromEntries(symbols);
const rects = [
  [0, 0, 255, 0], [255, 191, 0, 190], [0, 191, 255, 0], [255, 8, 0, 15],
  [0, 0, 10, 10], [0, 0, 40, 40], [19, 17, 28, 30], [255, 191, 255, 191],
  [7, 3, 8, 4], [17, 9, 6, 2],
];
for (let i = 0; i < 16; ++i) {
  const end = 32 + (i * 7) % 19;
  rects.push(i & 2 ? [end, 17, i, 13] : [i, 13, end, 16]);
}
let coarseCount = 0, exactCount = 0, wide = 0, rejected = 0;
for (const [mode, d] of MODES.entries()) {
  const basic = new Basic(rom);
  assert.ok(basic.waitOk());
  const { m } = basic, { ram, cpu } = m;
  const word = a => ram[a] * 256 + ram[a + 1];
  assert.ok(['done', 'not-consumed'].includes(basic.type(
    `PMODE ${mode},1:DIM P(2),A(1300),Q(2),S(1),Z(2)\n`)));
  assert.ok(basic.waitOk());
  // P, Q and Z are guards. Leave nonzero data both beyond the last byte
  // and under any unused bits in the last byte of an exact GET.
  const first = word(at.ARYTAB), last = word(at.ARYEND), header = {};
  for (let x = first; x < last; x += word(x + 2)) {
    assert.ok(word(x + 2) >= 7);
    header[String.fromCharCode(ram[x])] = x;
    ram.fill(0xA5, x + 7, x + word(x + 2));
  }
  assert.deepEqual(Object.keys(header), ['P', 'A', 'Q', 'S', 'Z']);
  for (let i = 0x600; i < 0x1E00; i++) ram[i] = (i * 109 ^ i >> 5 ^ mode * 23) & 255;
  const picture = new Picture(ram.slice(0, 0x8000));
  const saved = m.saveState();
  // Use the same direct-mode entry as basic-using-cycles. Stop at READY
  // before another line of input can change the result.
  const run = (r, coarse, fail) => {
    m.loadState(saved);
    const [x, y, u, v] = r, name = fail ? 'S' : 'A';
    const cmd = `GET(${x},${y})-(${u},${v}),${name}${coarse ? '' : ',G'}`;
    const why = `PMODE ${mode} ${cmd}`;
    const expect = ram.slice(first, last);
    const width = (Math.abs((x >> d.xh) - (u >> d.xh)) + 1) * d.bpp;
    const rows = Math.abs((y >> d.yh) - (v >> d.yh)) + 1;
    if (!fail) {
      const a = header.A - first, bytes = getRect(picture, mode, 1, ...r, coarse);
      expect[a + 4] |= 128;
      const tail = (width * rows) & 7;
      if (!coarse && tail) bytes[bytes.length - 1] |= 0xA5 & (255 >> tail);
      expect.set(bytes, a + 7);
      if (coarse) coarseCount++; else exactCount++;
      if (width === 256) wide++;
    } else rejected++;
    ram.set(Buffer.from(cmd + '\0', 'ascii'), at.LINBUF);
    cpu.s = word(at.BASESP);
    cpu.x = at.LINBUF;
    cpu.a = 13;
    cpu.b = cmd.length;
    cpu.cc &= ~1;
    cpu.jump(at.MAINLN);
    let error = '', entered = false;
    for (let i = 0; cpu.pc !== at.READY; ++i) {
      if (i === 2000000) throw Error('no return from ' + why);
      if (cpu.pc === at.GETST) entered = true;
      if (cpu.pc === at.CHROUT) error += String.fromCharCode(cpu.a);
      cpu.step();
    }
    assert.ok(entered, why);
    assert.equal(error.trim(), fail ? '?FC ERROR' : '', why);
    assert.equal(word(at.ARYTAB), first, why);
    assert.equal(word(at.ARYEND), last, why);
    assert.deepEqual(ram.slice(first, last), expect, why + ' arrays and guards');
    assert.deepEqual(ram.slice(0x600, 0x1E00), picture.ram.slice(0x600, 0x1E00), why + ' screen');
  };
  for (const coarse of [true, false]) {
    for (const r of rects) run(r, coarse, false);
    // The small array has ten bytes. Even a single full row exceeds it.
    run([0, 0, 255, 0], coarse, true);
    run([79, 23, 1, 0], coarse, true);
  }
}
assert.deepEqual([coarseCount, exactCount, wide, rejected], [130, 130, 24, 20]);
console.log('130 coarse and 130 exact rectangles including 24 full 256-bit rows, plus 20 size errors');
console.log('all GET matrix checks passed');
