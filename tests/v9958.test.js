// Yamaha V9938 Technical Data Book, part 1 pp. 1–10 (ports), 11–53 (layout diagrams),
// pp. 146–148 (line counts and palette); V9958 §5.1.1 and §5.1.4 (scroll and colour).
// All fixtures use CPU ports; expected colours are literal little-endian RGBA words.
const assert = require('node:assert/strict');
const reg = (v, n, byte) => { v.write(1, byte); v.write(1, 0x80 | n); };
function address(v, a, write) {
  reg(v, 14, a >> 14);
  v.write(1, a);
  v.write(1, ((a >> 8) & 63) | (write ? 64 : 0));
}
function put(v, a, ...bytes) { address(v, a, true); for (const b of bytes) v.write(0, b); }
function get(v, a) { address(v, a, false); return v.read(0); }
function status(v, n) { reg(v, 15, n); return v.read(1); }
const line = 1368, black = 0xff000000, white = 0xffffffff, red = 0xff0000ff;
const modes = { T1:[0,16], T2:[4,16], MC:[0,8], G1:[0,0], G2:[2,0], G3:[4,0],
  G4:[6,0], G5:[8,0], G6:[10,0], G7:[14,0] };
function screen(v, name) {
  const [r0,r1] = modes[name];
  reg(v, 0, r0); reg(v, 1, r1 | 64); reg(v, 8, 2);
  reg(v, 7, 0xf1); reg(v, 16, 2); v.write(2, 0x70); v.write(2, 0); // palette 2 = pure red
}
const pixel = (v, x, y = 26, field = 0) => v.getFrame().data[(2 * (y - 5) + field) * 544 + x];

async function main() {
  const { V9958 } = await import('../js/chips/v9958.js');
  const { state } = await import('../js/util.js');
  for (const [name,[r0,r1]] of Object.entries(modes)) {
    const v = new V9958(); screen(v, name);
    put(v, 0x3fff, 0x41, 0x42);
    assert.equal(get(v, r0 & 12 ? 0x4000 : 0), 0x42, name + ' address carry');
    put(v, 0x10001, 0xa5, 0x72);
    assert.equal(get(v, 0x10001), 0xa5); assert.equal(v.read(0), 0x72);
    reg(v, 0, 0); reg(v, 1, 64);
    assert.equal(get(v, ['G6','G7'].includes(name) ? 0x18000 : 0x10001), 0xa5, name + ' physical bank');

    reg(v, 0, r0); reg(v, 1, r1 | 64); reg(v, 2, 0); reg(v, 3, 0x80); reg(v, 4, 8);
    // In text modes the active area starts 16 output pixels farther right.
    let at = 16, expected;
    if (name === 'T1' || name === 'T2') {
      put(v, 0, 1); put(v, 0x4008, 0x80); at = 32;
      expected = name === 'T1' ? [white,white,black] : [white,black];
    } else if (name === 'MC') {
      put(v, 0, 1); put(v, 0x4008, 0x2f); expected = [...Array(8).fill(red),white];
    } else if (['G1','G2','G3'].includes(name)) {
      put(v, 0, 1); put(v, 0x4008, 0x80); put(v, name === 'G1' ? 0x2000 : 0x2008, 0x2f);
      expected = [red,red,white];
    } else if (name === 'G5') {
      put(v, 0, 0x9b); expected = [red,black,red,0xff6dff6d];
    } else if (name === 'G7') {
      put(v, 0, 0x1c, 0xff); expected = [red,red,white,white];
    } else {
      put(v, 0, 0x2f, 0xf2); expected = name === 'G4' ? [red,red,white,white] : [red,white,white,red];
    }
    v.step(27 * line);
    assert.deepEqual(expected.map((_,i) => pixel(v, at+i)), expected, name + ' first pattern');
  }

  const v = new V9958(); screen(v, 'G7'); reg(v, 25, 8);
  // k=-2 (low 6, high 7), j=+3 (low 3, high 0), Y=10 gives RGB (13,8,11).
  put(v, 0, 86,87,83,80); v.step(27*line);
  assert.equal(pixel(v,16), 0xff5a426b);
  reg(v,25,24); put(v, 256, 0x28,0,0,0); v.step(line);
  assert.equal(pixel(v,16,27), red, 'YAE selects programmable palette');
  const p = new V9958(); reg(p,17,7); p.write(3, 0x32); p.write(3, 0x20);
  assert.equal(p.r[7],0x32); assert.equal(p.r[8],0x20); assert.equal(p.r[17],9);
  reg(p,17,0x87); p.write(3,0x16); p.write(3,0x27); assert.equal(p.r[7],0x27);
  reg(p,17,17); p.write(3,0xab); assert.equal(p.r[17],18);
  p.write(1,0xaa); p.read(1); reg(p,7,0x12); assert.equal(p.r[7],0x12);
  reg(p,45,64); put(p,0,0xab); assert.equal(get(p,0),255); reg(p,45,0); assert.equal(get(p,0),0);
  assert.equal(p.read(2),255); assert.equal(p.read(3),255); assert.equal(status(p,14),255);

  const edges = [], t = new V9958({onInt: x => edges.push(x)});
  reg(t,19,1); reg(t,0,16); reg(t,1,32); t.step(28*line-1); assert.equal(t.irq,false);
  t.step(1); assert.equal(t.irq,true); assert.equal(status(t,0)&128,0); assert.equal(t.irq,true);
  assert.equal(status(t,1),5); assert.equal(t.irq,false);
  t.step((218-27)*line); assert.equal(t.irq,true); assert.equal(status(t,2)&64,64);
  assert.equal(status(t,0)&128,128); assert.equal(t.irq,false); assert.ok(edges.includes(true));
  reg(t,9,0x82); t.step((262-219)*line); assert.equal(t.fieldLines,313);
  t.step(43*line); assert.equal(status(t,2)&64,64); t.step(line); assert.equal(status(t,2)&64,0);

  const b = new V9958(); screen(b,'G4'); reg(b,2,31); reg(b,25,3); reg(b,26,31); reg(b,27,3);
  put(b,124,0xff,0xff,0xff,0xff); put(b,0x8000,0x2f); b.step(27*line);
  assert.equal(pixel(b,30),black); assert.equal(pixel(b,32),white); assert.equal(pixel(b,38),red,'scroll crosses A15 at x=11');
  reg(b,18,1); put(b,0x8080,0xf2); b.step(line); assert.equal(pixel(b,36,27),white);
  assert.equal(pixel(b,38),red,'completed row survives register changes');

  // V9958 §5.1.4 saturation and truncation: Y=31, J=-32, K=31 gives (0,31,31).
  const c = new V9958(); screen(c,'G7'); reg(c,25,8);
  put(c,0,255,251,248,252); c.step(27*line);
  assert.equal(pixel(c,16),0xffffff00);
  // R#9 EO selects a graphics page, IL selects the destination field. They are independent.
  const f = new V9958(); screen(f,'G4'); reg(f,2,63); reg(f,9,12);
  put(f,0,0x2f); put(f,0x8000,0xf2); f.step(27*line);
  assert.equal(pixel(f,16),red); assert.equal(pixel(f,16,26,1),black);
  f.step(262*line); assert.equal(pixel(f,16,26,1),white); assert.equal(pixel(f,16),red);
  // R#23 and R#18 vertical adjust latch at different times. A 212-line PAL body begins at 43.
  const h = new V9958(); screen(h,'G4'); reg(h,2,31); reg(h,9,130); reg(h,18,0xf0);
  h.step(262*line); put(h,0,0x2f); put(h,256,0xf2); h.step(45*line);
  assert.equal(pixel(h,16,43),black); assert.equal(pixel(h,16,44),red);
  reg(h,23,1); h.step(line); assert.equal(pixel(h,16,45),white);
  // V9938 pp. 15–19: the attribute bit selects R#12 during the blink phase.
  const z = new V9958(); screen(z,'T2'); reg(z,3,0x80); reg(z,4,8); reg(z,12,0x21);
  put(z,0,1,1); put(z,0x4008,128); put(z,0x2000,0x80); reg(z,13,0x11);
  z.step(27*line); assert.equal(pixel(z,32),white);
  z.step(262*line); assert.equal(pixel(z,32),red); assert.equal(pixel(z,38),white);
  z.step(10*262*line); assert.equal(pixel(z,32),white);
  // Only the last column is lit. This distinguishes the 80-column stride from a 40-column loop.
  put(z,79,1); z.step(262*line); assert.equal(pixel(z,32+79*6),white,'80th glyph');
  const hr = new V9958({randomBit:() => 1}); assert.equal(status(hr,2)&32,32);
  hr.randomBit = () => 0; assert.equal(status(hr,2)&32,0);
  // G5 border is alternating two-bit colours. In G6/7 R#2.6 selects repeated samples.
  const g = new V9958(); screen(g,'G5'); reg(g,7,0x09); g.step(27*line);
  assert.deepEqual([pixel(g,0),pixel(g,1),pixel(g,16),pixel(g,17)],[red,black,red,black]);
  for (const name of ['G6','G7']) {
    const stripe = new V9958(); screen(stripe,name); reg(stripe,2,64);
    put(stripe,1,name === 'G6' ? 0x2f : 0x1c); put(stripe,name === 'G6' ? 9 : 3,0xff);
    stripe.step(27*line);
    assert.equal(pixel(stripe,16),red); assert.equal(pixel(stripe,30),red); assert.equal(pixel(stripe,32),white);
  }

  for (const name of ['G2','G3']) {
    const u = new V9958(); screen(u,name); reg(u,2,4); reg(u,3,0xff); reg(u,4,7);
    reg(u,23,64); reg(u,25,3); reg(u,26,31); reg(u,27,2);
    put(u,0x111f,1); put(u,0x9100,2);
    put(u,0x2808,0x2f); put(u,0x2810,0xf2);
    // Separate the pattern and colour tables. The 64-line band supplies code bit 8.
    reg(u,4,11); put(u,0x4808,0xff); put(u,0x4810,0xff);
    u.step(27*line); assert.equal(pixel(u,30),black); assert.equal(pixel(u,32),red);
    assert.equal(pixel(u,36),white,name+' scrolled name crosses the page');
  }
  const latch = new V9958(); screen(latch,'G4'); reg(latch,16,15);
  latch.write(2,0x73); latch.write(2,0x04); assert.equal(latch.r[16],0);
  latch.write(2,0x70); reg(latch,15,2); latch.write(2,0x01); latch.write(2,7);
  assert.equal(latch.palette[0],0xff24ff00,'R#15 change cancels palette half-write');
  reg(latch,17,63); latch.write(3,0xff); assert.equal(latch.r[17],0);
  const q = new V9958(); reg(q,0,32); q.step(219*line); assert.equal(q.irq,false);
  reg(q,1,32); assert.equal(q.irq,true); assert.equal(status(q,0)&128,128);
  const a = new V9958(); screen(a,'G4'); put(a,0,0x2f); a.step(27*line+47);
  a.write(2,0x70); a.write(1,0x39); const copy = new V9958();
  copy.loadState(state.fromJSON(state.toJSON(a.saveState())));
  for (const chip of [a,copy]) {
    chip.write(2,7); chip.write(1,0x87); chip.step(2*line-47); status(chip,2);
  }
  assert.deepEqual(copy.getFrame(),a.getFrame());
  assert.deepEqual(copy.saveState(),a.saveState());
  console.log('all V9958 checks passed');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
