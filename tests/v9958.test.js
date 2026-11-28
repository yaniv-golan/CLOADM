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

function sprites(V9958) {
  function fixture(mode, flags, list, options = 0) {
    const v = new V9958(); screen(v,mode); reg(v,1,64 | options); reg(v,8,0);
    reg(v,5,0x27); reg(v,6,8); reg(v,7,1);
    const simple = mode === 'G1'; const attr = simple ? 0x1380 : 0x1200;
    for (let i = 0; i < list.length; ++i) {
      const [x,colour] = list[i]; put(v,attr+i*4,255,x,0,colour);
      if (!simple) put(v,0x1000+16*i,colour,colour);
    }
    put(v,attr+list.length*4,simple ? 208 : 216);
    put(v,0x4000,flags); v.step(27*line);
    return v;
  }
  for (const [name,limit] of [['G1',4],['G4',8],['G6',8],['G7',8]]) {
    const list = Array.from({length:limit+1},(_,i) => [i*8,2]); list[1][0] = 0;
    const v = fixture(name,0x80,list);
    assert.equal(status(v,0)&127,0x60+limit,name+' overflow number and collision');
    assert.equal(status(v,0)&127,limit,name+' status acknowledge');
    assert.equal(pixel(v,16),name === 'G7' ? 0xff00006d : red,name+' sprite colour');
    assert.equal(pixel(v,16+16*limit),name === 'G7' ? 0xff490000 : black,'overflow sprite absent');
    assert.deepEqual([3,4,5,6].map(i => status(v,i)),[0,254,0,252]);
  }
  let v = fixture('G4',0x80,[[32,0x82],[0,0x4d]]); // EC puts first at x=0, CC ORs colours
  assert.equal(pixel(v,16),white); assert.equal(status(v,0)&32,0);
  v = fixture('G4',0x80,[[0,0x4f],[0,2],[0,0x21]]);
  assert.equal(pixel(v,16),red); assert.equal(status(v,0)&32,0,'IC suppresses collision');
  v = fixture('G4',0x80,[[0,0],[0,2]]); assert.equal(status(v,0)&32,32);
  v = fixture('G4',0x80,[[0,2]],3);
  assert.deepEqual([16,17,18,19,20].map(x => pixel(v,x)),[red,red,red,red,black]);
  put(v,0x4010,0x80); v.step(line);
  assert.equal(pixel(v,48,27),red,'right half of magnified 16-dot pattern');
  v = fixture('G4',0xff,[[31,0x82]]); assert.equal(pixel(v,16),black,'mode 2 negative EC');
  v = fixture('G1',0xff,[[31,0x82]]); assert.equal(pixel(v,16),red,'mode 1 clips negative EC');
  v = fixture('G4',0xff,[[0,2],[0,1],[0,0x4d]]); assert.equal(pixel(v,16),red,'intervening base closes CC');
  v = fixture('G4',0xff,[[0,2]]); put(v,0x4001,0x80); put(v,0x1001,15);
  v.step(line); assert.equal(pixel(v,16,27),white,'colour changes on second sprite row');
  const split = fixture('G5',0x80,[[0,0x09]]);
  assert.deepEqual([pixel(split,16),pixel(split,17)],[red,black]);
  // MAME 0.264 v9938.cpp `sprite_mode1`: a transparent (colour 0) sprite's first dot of a
  // magnified pair carries only the hit marker (0x40), but its second dot carries only the
  // visible bit (0x80) — `col[x+1] |= 0x80`. So over a lit background the pair leaves the
  // background's first output column alone and blanks the second: at R#18 adjust 0, cell 8
  // is output pixels 32/33 and cell 9 is 34/35, and background tile 0 is drawn white.
  const zoomed = new V9958();
  reg(zoomed,0,0); reg(zoomed,1,64|1); reg(zoomed,8,0);
  reg(zoomed,7,0xf1); reg(zoomed,16,2); zoomed.write(2,0x70); zoomed.write(2,0);
  reg(zoomed,2,8); reg(zoomed,4,16); reg(zoomed,10,0);
  reg(zoomed,5,0x27); reg(zoomed,6,8); reg(zoomed,7,1);
  for (let i = 0; i < 32; i++) put(zoomed,0x2000+i,0);
  put(zoomed,0x0000,0xf2); put(zoomed,0x8000,0xff); put(zoomed,0x4000,0xff);
  put(zoomed,0x1380,255,8,0,0); put(zoomed,0x1384,208);
  zoomed.step(27*line);
  assert.deepEqual([32,33,34,35].map(x => pixel(zoomed,x)),[white,white,black,black],
    'mode 1 zoomed transparent second dot hides, first does not');
  // MAME `sprite_mode2`: the scan loop's `if (p >= 31) break` leaves `p` at 31 without
  // masking it, so 32 attribute entries with none in range on this line (raw Y 100, well
  // above the line) and no terminator write S#0's low five bits as 31 and leave the
  // collision and 5th-sprite bits clear.
  const full = new V9958(); reg(full,0,6); reg(full,1,64); reg(full,8,0); reg(full,7,0xf1);
  reg(full,16,2); full.write(2,0x70); full.write(2,0);
  reg(full,5,0x27); reg(full,6,8); reg(full,7,1);
  for (let i = 0; i < 32; i++) put(full,0x1200+i*4,100,i*8,0,2);
  full.step(27*line);
  assert.equal(status(full,0)&127,31,'full 32-sprite line: low five bits are 31, nothing else');
}
function commands(V9958, state) {
  function word(v, n, x) { reg(v,n,x); reg(v,n+1,x >> 8); }
  function start(v, op, {sx=0,sy=0,dx=0,dy=0,nx=1,ny=1,c=0,arg=0}={}) {
    [sx,sy,dx,dy,nx,ny].forEach((x,i) => word(v,32+2*i,x));
    reg(v,45,arg); reg(v,44,c); reg(v,46,op);
  }
  // Isolate timing from the host CPU. After one idle line 13662 credits are available.
  // G4, NX=256: each completed HMMV unit writes one byte (two pixels). Test all six
  // distinct costs in the 0.264 table, including a PAL register write before field wrap.
  for (const [pal,display,disabled,bytes] of [[0,0,0,31],[0,64,0,24],[0,64,2,25],
      [2,0,2,37],[2,64,0,31],[2,64,2,31]]) {
    const timed = new V9958(); reg(timed,0,6); reg(timed,1,display); reg(timed,8,disabled);
    reg(timed,9,pal); timed.step(line); start(timed,0xc0,{nx:256,c:0xb3});
    assert.equal(get(timed,bytes-1),0xb3); assert.equal(get(timed,bytes),0,'command timing select');
    reg(timed,46,0);
  }
  const v = new V9958(); screen(v,'G4'); v.step(line);
  put(v,0,0xa5);
  for (const [op,expected] of [[0,3],[1,2],[2,11],[3,9],[4,12],[5,10],[8,3],[9,2],[10,11],[11,9],[12,12]]) {
    put(v,0,0xa5); start(v,0x50+op,{c:3}); assert.equal(get(v,0),16*expected+5,'PSET op '+op);
    if (op & 8) { start(v,0x50+op,{c:0}); assert.equal(get(v,0),16*expected+5,'transparent zero'); }
  }
  start(v,0x40,{sx:1}); assert.equal(status(v,7),5,'POINT');
  put(v,0,0x12,0x34); start(v,0x60,{c:3}); v.step(line);
  assert.equal(status(v,2)&17,16); assert.equal(status(v,8),2); assert.equal(status(v,9),254);
  start(v,0x60,{sx:0,c:1,arg:2}); v.step(line); assert.equal(status(v,8),1);
  start(v,0x60,{sx:255,c:14}); v.step(line); assert.equal(status(v,2)&17,0);
  assert.equal(status(v,8),0); assert.equal(status(v,9),255);
  // MAME `lmcm_engine` stores SY as the row of the last byte read: the rectangle's terminal
  // row, not the row past it. Four rows from SY=0 leave R#34/35 at 3, while LMMM advances to 4.
  const lm = new V9958(); screen(lm,'G4'); lm.step(line);
  put(lm,0,0x10); put(lm,128,0x11); put(lm,256,0x12); put(lm,384,0x13);
  start(lm,0xa0,{sx:0,sy:0,nx:1,ny:4});
  // LMCM is a hand-transfer command: each S#7 read releases one byte.
  for (let n = 0; n < 20 && (status(lm,2) & 1); n++) { status(lm,7); lm.step(line); }
  assert.deepEqual([lm.r[34],lm.r[35]],[3,0],'LMCM keeps the terminal source row');
  // MAME `srch_engine` looks in the bank R#45's MXD bit selects (bit 5, the destination bank).
  // A byte only in the command expansion bank is found with MXD=1; the same colour in the
  // plain bank is missed.
  const found = new V9958(); screen(found,'G4'); found.step(line);
  put(found,0,0x12); start(found,0x50,{dx:0,c:14,arg:32});
  start(found,0x60,{sx:0,c:14,arg:32}); found.step(line);
  assert.equal(status(found,2)&16,16,'SRCH finds the expansion bank with MXD set');
  assert.deepEqual([status(found,8),status(found,9)],[0,254]);
  const missed = new V9958(); screen(missed,'G4'); missed.step(line);
  put(missed,0,14); start(missed,0x60,{sx:0,c:14,arg:32}); missed.step(line);
  assert.equal(status(missed,2)&16,0,'SRCH ignores the plain bank when MXD is set');
  // MAME `ymmm_engine` reads NX nowhere: it copies from DX to the row edge whatever NX says,
  // and its source X is the destination X. Two rows from (0,0) fill the whole destination row.
  for (const nx of [1,7]) {
    const ymm = new V9958(); screen(ymm,'G4'); ymm.step(line);
    put(ymm,0,0x11,0x22,0x33,0x44,0x55);
    start(ymm,0xe0,{sx:0,sy:0,dx:0,dy:8,nx,ny:2});
    for (let n = 0; n < 200 && (status(ymm,2) & 1); n++) ymm.step(line);
    assert.deepEqual([0,1,2,3,4,5].map(c => get(ymm,(8<<7)+c)),[0x11,0x22,0x33,0x44,0x55,0],
      'YMMM moves the whole row with NX='+nx);
    assert.equal(ymm.r[42],0,'YMMM completes both rows');
  }
  start(v,0x70,{dx:10,dy:4,nx:4,ny:2,c:15}); v.step(line);
  // (10,4),(11,5),(12,5),(13,6),(14,6)
  assert.deepEqual([517,645,646,774,775].map(a => get(v,a)),[0xf0,15,0xf0,15,0xf0]);
  start(v,0x80,{dx:3,dy:8,nx:3,ny:2,c:9}); v.step(line);
  assert.deepEqual([1025,1026,1153,1154].map(a => get(v,a)),[9,0x99,9,0x99]);
  put(v,0,0x12,0x34); start(v,0x90,{dx:1,dy:10,nx:3}); v.step(line);
  assert.deepEqual([get(v,1280),get(v,1281)],[1,0x23]);
  start(v,0xc0,{dx:2,dy:12,nx:4,ny:2,c:0xab}); v.step(line);
  assert.deepEqual([1536,1537,1538,1665,1666].map(a => get(v,a)),[0,0xab,0xab,0xab,0xab]);
  start(v,0xd0,{sx:2,sy:12,dx:4,dy:14,nx:4}); v.step(line);
  assert.deepEqual([1793,1794,1795].map(a => get(v,a)),[0,0xab,0xab]);
  put(v,126,0xdc,0xef); start(v,0xe0,{sx:0,dx:252,dy:16,nx:0}); v.step(line);
  assert.deepEqual([2173,2174,2175].map(a => get(v,a)),[0,0xdc,0xef]);
  start(v,0xb0,{dx:1,dy:18,nx:2,c:13}); assert.equal(status(v,2)&129,129);
  v.step(line); assert.equal(get(v,2305),0); reg(v,44,10); assert.equal(status(v,2)&129,128);
  assert.deepEqual([get(v,2304),get(v,2305)],[13,0xa0]);
  start(v,0xf0,{dy:20,nx:4,c:0xb1}); reg(v,44,0x7e); v.step(line);
  assert.deepEqual([get(v,2560),get(v,2561)],[0xb1,0x7e]);
  start(v,0xa0,{nx:3}); v.step(line);
  assert.equal(status(v,2)&129,129); assert.equal(status(v,7),1);
  assert.equal(status(v,7),2); assert.equal(status(v,2)&129,128); assert.equal(status(v,7),3);
  // The oracle's extra command bank aliases two neighbouring interleaved bytes. CPU
  // expansion access reads FF; commands see their own bank, separately from board VRAM.
  start(v,0x50,{dx:0,c:14,arg:32}); start(v,0x40,{arg:16});
  assert.equal(status(v,7),14); assert.equal(get(v,0),0x12);
  const extra = new V9958(); extra.loadState(state.fromJSON(state.toJSON(v.saveState())));
  start(extra,0x40,{arg:16}); assert.equal(status(extra,7),14);
  extra.loadState(new V9958().saveState()); assert.equal(extra.commandExpansion,null);
  // Zero width runs to the edge; copy clipping is independently checked at the source.
  start(v,0xc0,{dx:252,dy:36,nx:0,ny:1,c:0xf6}); v.step(line);
  assert.deepEqual([4733,4734,4735,4736].map(a => get(v,a)),[0,0xf6,0xf6,0]);
  put(v,127,0xb3); start(v,0xd0,{sx:254,dy:38,nx:8}); v.step(line);
  assert.deepEqual([4864,4865].map(a => get(v,a)),[0xb3,0]);
  start(v,0x80,{dx:0,dy:0,nx:1,ny:3,c:13,arg:8}); v.step(line);
  assert.deepEqual([v.r[38],v.r[39],v.r[42]],[255,3,2],'stop on negative Y');
  // Reversed HMMM copies overlapping bytes in traversal order.
  put(v,0,0x12,0x34,0x56,0); start(v,0xd0,{sx:4,dx:6,nx:6,arg:4}); v.step(line);
  assert.deepEqual([0,1,2,3].map(a => get(v,a)),[0x12,0x12,0x34,0x56]);

  for (const [name,dx,addr,byte] of [['G4',1,0,3],['G5',2,0,12],['G6',2,1,48],['G7',1,1,3]]) {
    const chip = new V9958(); screen(chip,name); start(chip,0x50,{dx,c:3});
    assert.equal(get(chip,addr),byte,name+' command addressing');
  }
  // Blank NTSC, sprites disabled: cost 439. At cold start credit=1; first attempted byte
  // leaves -438. After one line 13224 credits allow exactly 30 bytes before another debit stalls it.
  const t = new V9958(); reg(t,0,6); reg(t,8,2);
  start(t,0xc0,{nx:256,ny:4,c:0x6a}); assert.equal(get(t,0),0);
  t.step(line-1); assert.equal(get(t,0),0); t.step(1);
  assert.equal(get(t,29),0x6a); assert.equal(get(t,30),0); assert.equal(status(t,2)&1,1);
  const resume = new V9958(); resume.loadState(state.fromJSON(state.toJSON(t.saveState())));
  for (const chip of [t,resume]) chip.step(18*line);
  assert.deepEqual(t.saveState(),resume.saveState()); assert.equal(get(t,511),0x6a);
  assert.equal(status(t,2)&1,0);
  start(t,0xc0,{nx:0,ny:0,c:0xcd}); reg(t,46,0); assert.equal(status(t,2)&1,0,'STOP');
  start(t,0xc0,{nx:0,ny:0,c:0xee}); reg(t,0,14); assert.equal(status(t,2)&1,0,'mode switch abort');
}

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
  // Compare the raw bytes: assert.deepEqual on a 253,504-element frame prints a diff of
  // every element and takes seconds to fail, which the mutation tool's per-run timeout
  // turned into a false "timeout" for the mutant this check exists to kill.
  const frameBytes = chip => Buffer.from(chip.getFrame().data.buffer,
    chip.getFrame().data.byteOffset, chip.getFrame().data.byteLength);
  assert.equal(Buffer.compare(frameBytes(copy),frameBytes(a)),0,'restored frame');
  assert.deepEqual(copy.saveState(),a.saveState());
  sprites(V9958); commands(V9958,state);
  console.log('all V9958 checks passed');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
