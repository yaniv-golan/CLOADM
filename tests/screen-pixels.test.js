// The picture on the screen as text (js/screen-pixels.js; the CLI's --screen-gfx, the MCP tool screen_pixels).
// Firmware written here draws known shapes (a line, a box, single pixels, every colour of the mode) in each kind of
// video mode: the VDG's PMODE 4, PMODE 3 and CG1, its text screen with semigraphics-4 blocks (Dragon 64 and MC-10), the
// CoCo 3's GIME native graphics (320x192 at 4 colours, 640x192 at 2) and its 40-column text with attributes, and the
// CoCo 3's compatibility-mode PMODE 4. The expected pictures are built here from the shapes' coordinates and the
// modes' documented layouts (the VDG's colour sets from the MC6847 data sheet, the GIME's 6-bit RGB colours), never
// by running the renderer; the downsampled views are built from the same pictures by the rule the renderer states
// (each block shows its rarest colour). Then the renderer's own mutants (an off-by-one column, a swapped colour, the
// wrong mode width, the wrong downsample rule, a region off by a row) must each turn a case red.
// Run: node tests/screen-pixels.test.js
const fs = require('fs'), os = require('os'), path = require('path'), url = require('url');
const { spawnSync } = require('child_process');
const Emu = require('./load')();

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-pixels-'));

// ---------------- the firmware ----------------
// Dragon 64 / CoCo: the SAM's display at $0600 (F = 3) and its V mode; the VDG's mode byte on PIA1 port B
const samSetup = (v) => [
  '        STA     $FFC7', '        STA     $FFC9', '        STA     $FFCA', '        STA     $FFCC', '        STA     $FFCE', '        STA     $FFD0', '        STA     $FFD2',
  `        STA     $FFC${v & 1 ? 1 : 0}`, `        STA     $FFC${v & 2 ? 3 : 2}`, `        STA     $FFC${v & 4 ? 5 : 4}`,
].join('\n');
const vdgProgram = ({ sam, mode, fill = 0, bytes }) => `        ORG     $3000
START   ORCC    #$50
        LDX     #$0600
        LDA     #${fill}
CLR     STA     ,X+
        CMPX    #$0600+6144
        BNE     CLR
        STA     $FFDA
        STA     $FFDD
${samSetup(sam)}
        LDA     $FF22
        ANDA    #$07
        ORA     #${mode}
        STA     $FF22
${bytes.map(([a, v]) => `        LDA     #${v}\n        STA     $${a.toString(16)}`).join('\n')}
HANG    BRA     HANG
        END     START
`;

// ---------------- the expected pictures ----------------
// a picture: { width, height, px: Array of colour names } with helpers to set pixels
const picture = (width, height, bg) => ({ width, height, px: new Array(width * height).fill(bg) });
const set = (p, x, y, c) => { p.px[y * p.width + x] = c; };
// The rows a renderer should show for picture p, a region of it and a block size, by the rules the renderer states:
// the legend is the colours by how many pixels have them, the most first (of two as common, the darker: the lower sum
// of red, green and blue); the first is '.', the others their letter (`letters`: colour -> character); a block shows the
// colour in it that is rarest over the region (of two as rare, the later in the legend).
const lightOf = (hex) => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16);
function expectedRows(p, letters, rgb, { x: rx = 0, y: ry = 0, width = p.width, height = p.height } = {}, s = 1) {
  const count = new Map();
  for (let y = ry; y < ry + height; y++) for (let x = rx; x < rx + width; x++) { const c = p.px[y * p.width + x]; count.set(c, (count.get(c) || 0) + 1); }
  const order = [...count.keys()].sort((a, b) => count.get(b) - count.get(a) || lightOf(rgb[a]) - lightOf(rgb[b]));
  const chars = Object.fromEntries(order.map((c, i) => [c, i ? letters[c] : '.'])), rank = new Map(order.map((c, i) => [c, i]));
  const rows = [];
  for (let y = ry; y < ry + height; y += s) {
    let line = '';
    for (let x = rx; x < rx + width; x += s) {
      let best = null;
      for (let yy = y; yy < Math.min(y + s, ry + height); yy++) {
        for (let xx = x; xx < Math.min(x + s, rx + width); xx++) { const c = p.px[yy * p.width + xx]; if (best === null || count.get(c) < count.get(best) || (count.get(c) === count.get(best) && rank.get(c) > rank.get(best))) best = c; }
      }
      line += chars[best];
    }
    rows.push(line);
  }
  return { rows, legend: order.map((c) => ({ char: chars[c], rgb: rgb[c], pixels: count.get(c) })) };
}

// ---------------- the cases ----------------
// each: { name, machine, cpu, source, frames, setup(m)?, pic (the expected picture), chars, rgb: colour -> #RRGGBB,
//   mode (a regular expression the header's mode must match), size: [w, h, pw, ph], views: [{ region?, scale?, s }] }
const cases = [];

// PMODE 4 (RG6 256x192, two colours; CSS 0: black and green). Bytes are 8 pixels, the leftmost in bit 7.
{
  const p = picture(256, 192, 'black'), bytes = new Map();
  const lit = (x, y) => { set(p, x, y, 'green'); const a = 0x0600 + y * 32 + (x >> 3); bytes.set(a, (bytes.get(a) || 0) | (0x80 >> (x & 7))); };
  for (let x = 8; x <= 23; x++) lit(x, 10);                         // a line on row 10, x 8-23
  for (let x = 40; x <= 47; x++) { lit(x, 100); lit(x, 107); }       // a box, x 40-47, y 100-107
  for (let y = 101; y <= 106; y++) { lit(40, y); lit(47, y); }
  for (let y = 120; y <= 139; y++) lit(130, y);                     // a vertical line, x 130
  lit(0, 0); lit(100, 50); lit(255, 191); lit(101, 51);             // single pixels (101,51: a diagonal pair)
  cases.push({
    name: 'Dragon 64 PMODE 4', machine: 'dragon64', cpu: '6809', source: vdgProgram({ sam: 6, mode: 0xF0, bytes: [...bytes] }), frames: 15,
    pic: p, chars: { black: 'K', green: 'G' }, rgb: { black: '#0A0A0A', green: '#30D200' }, mode: /^MC6847 graphics, RG6 256x192 2-colour \(PMODE 4\), CSS 0$/, size: [256, 192, 1, 1],
    views: [{ s: 2 }, { region: { x: 0, y: 0, width: 256, height: 192 }, s: 1 }, { region: { x: 36, y: 96, width: 16, height: 16 }, s: 1 }, { region: { x: 96, y: 48, width: 8, height: 8 }, s: 1 }, { region: { x: 0, y: 0, width: 64, height: 32 }, scale: 4, s: 4 }],
  });
}
// PMODE 3 (CG6 128x192, four colours; CSS 0: green, yellow, blue, red for 00 01 10 11). Bytes are 4 pixels, 2 bits each.
{
  const p = picture(128, 192, 'green'), bytes = new Map(), code = { green: 0, yellow: 1, blue: 2, red: 3 };
  const put = (x, y, c) => { set(p, x, y, c); const a = 0x0600 + y * 32 + (x >> 2), sh = 6 - 2 * (x & 3); bytes.set(a, ((bytes.get(a) || 0) & ~(3 << sh)) | (code[c] << sh)); };
  for (let x = 4; x <= 11; x++) put(x, 20, 'blue');                 // a blue line on row 20
  for (let y = 30; y <= 37; y++) for (let x = 60; x <= 63; x++) if (y === 30 || y === 37 || x === 60 || x === 63) put(x, y, 'red');   // a red box
  put(0, 0, 'yellow'); put(127, 191, 'red'); put(64, 100, 'yellow'); put(65, 100, 'blue');
  cases.push({
    name: 'Dragon 64 PMODE 3', machine: 'dragon64', cpu: '6809', source: vdgProgram({ sam: 6, mode: 0xE0, bytes: [...bytes] }), frames: 15,
    pic: p, chars: { green: 'G', yellow: 'Y', blue: 'B', red: 'R' }, rgb: { green: '#30D200', yellow: '#C1E500', blue: '#4C3AB4', red: '#9A3236' }, mode: /^MC6847 graphics, CG6 128x192 4-colour \(PMODE 3\), CSS 0$/, size: [128, 192, 2, 1],
    // (64,100) yellow and (65,100) blue, one pixel each, in one 2x2 block: equally rare, so the later in the legend
    // (yellow: the lighter of the two) is shown
    views: [{ s: 1 }, { region: { x: 56, y: 28, width: 12, height: 12 }, s: 1 }, { region: { x: 64, y: 100, width: 2, height: 2 }, scale: 2, s: 2 }],
  });
}
// CG1 (64x64, four colours, each pixel 4x3 frame pixels): the SAM in G1C (V = 1); bytes are 4 pixels, 16 a row
{
  const p = picture(64, 64, 'green'), bytes = new Map(), code = { green: 0, yellow: 1, blue: 2, red: 3 };
  const put = (x, y, c) => { set(p, x, y, c); const a = 0x0600 + y * 16 + (x >> 2), sh = 6 - 2 * (x & 3); bytes.set(a, ((bytes.get(a) || 0) & ~(3 << sh)) | (code[c] << sh)); };
  put(10, 5, 'red'); put(63, 63, 'yellow'); for (let x = 20; x <= 27; x++) put(x, 40, 'blue');
  cases.push({
    name: 'Dragon 64 CG1', machine: 'dragon64', cpu: '6809', source: vdgProgram({ sam: 1, mode: 0x80, bytes: [...bytes] }), frames: 15,
    pic: p, chars: { green: 'G', yellow: 'Y', blue: 'B', red: 'R' }, rgb: { green: '#30D200', yellow: '#C1E500', blue: '#4C3AB4', red: '#9A3236' }, mode: /^MC6847 graphics, CG1 64x64 4-colour, CSS 0$/, size: [64, 64, 4, 3],
    views: [{ s: 1 }],
  });
}
// The VDG's text screen with semigraphics-4 blocks (bit 7 set; bits 6-4 the colour, bits 3-0 the quadrants top-left,
// top-right, bottom-left, bottom-right; an unlit quadrant is black): 32x16 cells of 8x12 dots, 4x6 a quadrant
const SG4 = ['green', 'yellow', 'blue', 'red', 'buff', 'cyan', 'magenta', 'orange'];
function sg4Picture(cells) {
  const p = picture(256, 192, 'black');
  for (const [col, row, v] of cells) {
    for (let q = 0; q < 4; q++) {
      if (!(v & (8 >> q))) continue;
      const x0 = col * 8 + (q & 1) * 4, y0 = row * 12 + (q >> 1) * 6;
      for (let y = y0; y < y0 + 6; y++) for (let x = x0; x < x0 + 4; x++) set(p, x, y, SG4[(v >> 4) & 7]);
    }
  }
  return p;
}
{
  const cells = [[0, 0, 0x8F], [1, 0, 0x9A], [31, 15, 0xB1], [10, 7, 0xC6]];
  cases.push({
    name: 'Dragon 64 text with semigraphics-4', machine: 'dragon64', cpu: '6809', frames: 15,
    source: `        ORG     $3000
START   ORCC    #$50
        LDX     #$0400
        LDA     #$80
CLR     STA     ,X+
        CMPX    #$0600
        BNE     CLR
        LDA     $FF22
        ANDA    #$07
        STA     $FF22
${cells.map(([c, r, v]) => `        LDA     #${v}\n        STA     $${(0x400 + r * 32 + c).toString(16)}`).join('\n')}
HANG    BRA     HANG
        END     START
`,
    pic: sg4Picture(cells), chars: { black: 'K', green: 'G', yellow: 'Y', red: 'R', buff: 'F' }, rgb: { black: '#0A0A0A', green: '#30D200', yellow: '#C1E500', red: '#9A3236', buff: '#BFC8AD' },
    mode: /^MC6847 text and semigraphics/, size: [256, 192, 1, 1],
    views: [{ s: 2 }, { region: { x: 0, y: 0, width: 16, height: 12 }, s: 1 }, { region: { x: 248, y: 180, width: 8, height: 12 }, s: 1 }, { region: { x: 80, y: 84, width: 8, height: 12 }, s: 1 }],
  });
  const mc = [[0, 0, 0x8F], [5, 3, 0xA9], [31, 15, 0xF2]];
  cases.push({
    name: 'MC-10 text with semigraphics-4', machine: 'mc10', cpu: '6803', frames: 15,
    source: `        ORG     $5000
START   SEI
        LDX     #$4000
        LDAA    #$80
CLR     STAA    0,X
        INX
        CPX     #$4200
        BNE     CLR
${mc.map(([c, r, v]) => `        LDAA    #${v}\n        STAA    $${(0x4000 + r * 32 + c).toString(16)}`).join('\n')}
HANG    BRA     HANG
        END     START
`,
    pic: sg4Picture(mc), chars: { black: 'K', green: 'G', blue: 'B', orange: 'O' }, rgb: { black: '#0A0A0A', green: '#30D200', blue: '#4C3AB4', orange: '#D47F00' },
    mode: /^MC6847 text and semigraphics/, size: [256, 192, 1, 1],
    views: [{ s: 2 }, { region: { x: 40, y: 36, width: 8, height: 12 }, s: 1 }, { region: { x: 248, y: 180, width: 8, height: 12 }, s: 1 }],
  });
}
// The CoCo 3's GIME, native mode ($FF90 = $4E: COCO clear, the MMU on as the firmware has it). CPU $4000 is physical
// $74000 (the firmware's MMU), so the video start ($FF9D:$FF9E, x 8) is $E800:$00. Palette in RGB: bits R1 G1 B1 R0 G0 B0.
const GIME_RGB = (c) => `#${[[5, 2], [4, 1], [3, 0]].map(([h, l]) => ((((c >> h) & 1) * 2 + ((c >> l) & 1)) * 0x55).toString(16).toUpperCase().padStart(2, '0')).join('')}`;
const gimeProgram = ({ ff98, ff99, palette, bytes, count }) => `        ORG     $3000
START   ORCC    #$50
        LDX     #$4000
        CLRA
CLR     STA     ,X+
        CMPX    #$4000+${count}
        BNE     CLR
${palette.map((v, i) => `        LDA     #${v}\n        STA     $FFB${i.toString(16)}`).join('\n')}
${bytes.map(([a, v]) => `        LDA     #${v}\n        STA     $${a.toString(16)}`).join('\n')}
        LDA     #$E8
        STA     $FF9D
        CLR     $FF9E
        CLR     $FF9F
        CLR     $FF9C
        LDA     #${ff98}
        STA     $FF98
        LDA     #${ff99}
        STA     $FF99
        LDA     #$4E
        STA     $FF90
HANG    BRA     HANG
        END     START
`;
{
  // 320x192, four colours: 80 bytes a row, 4 pixels a byte ($FF99 = $15: 80 bytes, CRES 1; $FF98 = $80, a line a row)
  const pal = [0x00, 0x24, 0x12, 0x09], names = ['black', 'red', 'green', 'blue'];
  const p = picture(320, 192, 'black'), bytes = new Map();
  const put = (x, y, c) => { set(p, x, y, names[c]); const a = 0x4000 + y * 80 + (x >> 2), sh = 6 - 2 * (x & 3); bytes.set(a, ((bytes.get(a) || 0) & ~(3 << sh)) | (c << sh)); };
  for (let x = 100; x <= 219; x++) put(x, 50, 1);                  // a red line, x 100-219
  for (let y = 60; y <= 69; y++) for (let x = 0; x <= 9; x++) if (y === 60 || y === 69 || x === 0 || x === 9) put(x, y, 2);   // a green box
  put(319, 191, 3); put(161, 3, 3);
  cases.push({
    name: 'CoCo 3 GIME 320x192 4 colours', machine: 'coco3', cpu: '6809', frames: 15, rgbMonitor: true,
    source: gimeProgram({ ff98: 0x80, ff99: 0x15, palette: pal, bytes: [...bytes], count: 80 * 192 }),
    pic: p, chars: { black: 'K', red: 'R', green: 'G', blue: 'B' }, rgb: Object.fromEntries(names.map((nm, i) => [nm, GIME_RGB(pal[i])])),
    mode: /^GIME graphics, 320x192, 4 colours/, size: [320, 192, 2, 1],
    views: [{ s: 2 }, { region: { x: 0, y: 58, width: 12, height: 14 }, s: 1 }, { region: { x: 312, y: 184, width: 8, height: 8 }, s: 1 }, { region: { x: 160, y: 0, width: 4, height: 4 }, s: 1 }],
  });
}
{
  // 640x192, two colours: 80 bytes a row, 8 pixels a byte ($FF99 = $14: 80 bytes, CRES 0)
  const pal = [0x00, 0x3F], names = ['black', 'white'];
  const p = picture(640, 192, 'black'), bytes = new Map();
  const put = (x, y) => { set(p, x, y, 'white'); const a = 0x4000 + y * 80 + (x >> 3); bytes.set(a, (bytes.get(a) || 0) | (0x80 >> (x & 7))); };
  for (let y = 0; y < 192; y++) put(333, y);                        // a vertical line, x 333
  put(0, 0); put(639, 100);
  cases.push({
    name: 'CoCo 3 GIME 640x192 2 colours', machine: 'coco3', cpu: '6809', frames: 15, rgbMonitor: true,
    source: gimeProgram({ ff98: 0x80, ff99: 0x14, palette: pal, bytes: [...bytes], count: 80 * 192 }),
    pic: p, chars: { black: 'K', white: 'W' }, rgb: { black: '#000000', white: '#FFFFFF' },
    mode: /^GIME graphics, 640x192, 2 colours/, size: [640, 192, 1, 1],
    views: [{ s: 4 }, { region: { x: 328, y: 10, width: 10, height: 2 }, s: 1 }],
  });
}
{
  // 40 columns with attributes ($FF99 = $05; $FF98 = $03: 8 lines a row): spaces, so a cell shows its background
  // (palette 0-7, attribute bits 2-0), but an underlined one (bit 6) shows its foreground (palette 8 + bits 5-3) on
  // row 7 of the cell (js/chips/gime.js drawText: the underline row for 8 lines a row)
  const pal = [0x00, 0x00, 0x24, 0x12, 0, 0, 0, 0, 0, 0x3F], names = { 0: 'black', 2: 'red', 3: 'green', 9: 'white' };
  const p = picture(320, 192, 'black'), bytes = [];
  for (let i = 0; i < 40 * 24; i++) bytes.push([0x4000 + i * 2, 0x20]);
  const cell = (col, row, attr) => {
    bytes.push([0x4000 + (row * 40 + col) * 2 + 1, attr]);
    for (let y = row * 8; y < row * 8 + 8; y++) for (let x = col * 8; x < col * 8 + 8; x++) set(p, x, y, names[attr & 0x40 && y === row * 8 + 7 ? 8 + ((attr >> 3) & 7) : attr & 7]);
  };
  cell(0, 0, 0x02); cell(1, 0, 0x48); cell(39, 23, 0x03); cell(20, 12, 0x4A);
  const prog = gimeProgram({ ff98: 0x03, ff99: 0x05, palette: pal, bytes: [], count: 0 }).replace('LDX     #$4000\n        CLRA\nCLR     STA     ,X+\n        CMPX    #$4000+0\n        BNE     CLR',
    `LDX     #$4000\n        LDD     #$2000\nCLR     STD     ,X++\n        CMPX    #$4000+${40 * 24 * 2}\n        BNE     CLR\n${bytes.slice(40 * 24).map(([a, v]) => `        LDA     #${v}\n        STA     $${a.toString(16)}`).join('\n')}`);
  cases.push({
    name: 'CoCo 3 GIME 40-column text with attributes', machine: 'coco3', cpu: '6809', frames: 15, rgbMonitor: true, source: prog,
    pic: p, chars: { black: 'K', red: 'R', green: 'G', white: 'W' }, rgb: { black: '#000000', red: GIME_RGB(0x24), green: GIME_RGB(0x12), white: '#FFFFFF' },
    mode: /^GIME text, 40 columns with attributes \(320x192 dots\)$/, size: [320, 192, 2, 1],
    views: [{ region: { x: 0, y: 0, width: 16, height: 8 }, s: 1 }, { region: { x: 156, y: 92, width: 16, height: 12 }, s: 1 }, { s: 2 }],
  });
}
{
  // the CoCo 3 in compatibility mode: PMODE 4 as on the CoCo 2, each pixel two frame pixels wide (512 across)
  const p = picture(256, 192, 'black'), bytes = new Map();
  const lit = (x, y) => { set(p, x, y, 'white'); const a = 0x0600 + y * 32 + (x >> 3); bytes.set(a, (bytes.get(a) || 0) | (0x80 >> (x & 7))); };
  for (let x = 16; x <= 31; x++) lit(x, 1);
  lit(200, 150); lit(255, 191);
  cases.push({
    name: 'CoCo 3 compatibility PMODE 4', machine: 'coco3', cpu: '6809', frames: 15, rgbMonitor: true,
    source: vdgProgram({ sam: 6, mode: 0xF8, bytes: [...bytes] }),   // CSS 1: black and white (buff)
    pic: p, chars: { black: 'K', white: 'W' }, rgb: { black: '#000000', white: '#FFFFFF' },
    mode: /^GIME compatibility mode: MC6847 graphics, RG6 256x192 2-colour \(PMODE 4\), CSS 1$/, size: [256, 192, 2, 1],
    views: [{ region: { x: 8, y: 0, width: 32, height: 3 }, s: 1 }, { region: { x: 196, y: 148, width: 8, height: 4 }, s: 1 }, { s: 2 }],
  });
}

// ---------------- running them ----------------
function machineFor(c) {
  const s = new Emu.Session({ welcomeMenu: false });
  s.fastTape = false; s.turbo = false;
  s.switchMachine(c.machine, {}, { menu: false });
  if (c.rgbMonitor) s.shownMachine.setComposite(0);   // the RGB monitor, no artifact colours: the GIME's colours as coded
  const res = Emu.assemble(c.source, c.cpu);
  if (!res.ok) throw new Error(`${c.name}: ${res.errors.map((e) => `${e.line}: ${e.message}`).join('; ')}`);
  s.runAssembled(res);
  s.runFrames(c.frames);
  return s.shownMachine;
}
const machines = cases.map(machineFor);

// one case through a renderer -> the list of what is wrong (empty: right)
function wrongs(render, c, m) {
  const out = [];
  for (const v of c.views) {
    try { viewWrongs(render, c, m, v, out); } catch (e) { out.push(`${c.name} ${JSON.stringify(v)}: ${e.message}`); }
  }
  return out;
}
function viewWrongs(render, c, m, v, out) {
  {
    let r;
    try { r = render(m, m.render(), { region: v.region || null, scale: v.scale == null ? null : v.scale }); } catch (e) { out.push(`${JSON.stringify(v)}: threw ${e.message}`); return; }
    const want = expectedRows(c.pic, c.chars, c.rgb, v.region, v.s);
    const where = `${c.name} ${v.region ? `region ${v.region.x},${v.region.y} ${v.region.width}x${v.region.height}` : 'whole'}${v.s > 1 ? ` in ${v.s}x${v.s} blocks` : ''}`;
    if (!c.mode.test(r.mode)) out.push(`${where}: mode "${r.mode}"`);
    if (r.note) out.push(`${where}: note "${r.note}"`);
    const [w, h, pw, ph] = c.size, pic = r.picture;
    if (pic.width !== w || pic.height !== h || pic.pixelWidth !== pw || pic.pixelHeight !== ph) out.push(`${where}: picture ${JSON.stringify(pic)}`);
    if (r.scale !== v.s) out.push(`${where}: scale ${r.scale}`);
    // the legend: the most common colour '.', each colour with its RGB and its count of pixels in the region
    const got = r.colours.map((k) => `${k.char}=${k.rgb}:${k.pixels}`).join(' '), exp = want.legend.map((k) => `${k.char}=${k.rgb}:${k.pixels}`).join(' ');
    if (got !== exp) out.push(`${where}: colours ${got}, not ${exp}`);
    if (r.colours[0].char !== '.') out.push(`${where}: the most common colour is not "."`);
    const bad = want.rows.findIndex((row, i) => r.rows[i] !== row);
    if (r.rows.length !== want.rows.length || bad >= 0) out.push(`${where}: row ${bad} is\n  ${r.rows[bad]}\nnot\n  ${want.rows[bad]} (${r.rows.length} rows, ${want.rows.length} expected)`);
    // the text: the header, the ruler (x every 8 columns), then each row with its y
    const lines = r.text.split('\n');
    const y0 = v.region ? v.region.y : 0;
    const body = lines.slice(lines.length - want.rows.length);
    if (!body.every((l, i) => l === `${String(y0 + i * v.s).padStart(Math.max(3, String(y0 + (want.rows.length - 1) * v.s).length))} ${want.rows[i]}`)) out.push(`${where}: the text's rows are not y and the row`);
    const ruler = lines[lines.length - want.rows.length - 2], x0 = v.region ? v.region.x : 0;
    const marks = [...ruler.matchAll(/\d+/g)].map((k) => [k.index, +k[0]]), pad = /^\s*\d+ /.exec(body[0])[0].length;
    if (!marks.length || !marks.every(([at, val]) => (at - pad) % 8 === 0 && val === x0 + (at - pad) * v.s)) out.push(`${where}: the ruler ${ruler}`);
    if (!/^screen: /.test(lines[0]) || !lines.some((l) => l.startsWith('colours: '))) out.push(`${where}: the header`);
  }
}
cases.forEach((c, i) => {
  const w = wrongs(Emu.screenPixels, c, machines[i]);
  check(`${c.name}: the picture as text is the drawn one (${c.views.map((v) => (v.region ? `region ${v.region.width}x${v.region.height}` : 'whole') + (v.s > 1 ? ` ${v.s}x${v.s}` : '')).join(', ')})`, !w.length, `\n${w.join('\n')}`);
});

// a region or block size it cannot show is an error, said plainly
{
  const m = machines[0], bad = (o) => { try { Emu.screenPixels(m, m.render(), o); return null; } catch (e) { return e instanceof Emu.PixelsError ? e.message : `not a PixelsError: ${e.message}`; } };
  check('a region past the picture is refused, naming the picture\'s size', /runs past the picture, which is 256x192 pixels/.test(bad({ region: { x: 250, y: 0, width: 8, height: 1 } })));
  check('a region without a width is refused', /width and a height/.test(bad({ region: { x: 0, y: 0, width: 0, height: 1 } })));
  check('a block size other than 1, 2, 4 or 8 is refused', /scale is 1, 2, 4, 8, not 3/.test(bad({ scale: 3 })));
}
// A mode whose pixels are not each one colour in the frame (here a VDG in CG1, whose 4x3 pixels a hand-made frame
// splits) is shown at the frame's own 256x192, and a note says why; a mode that changes down the screen is shown so
// too, its runs of lines named
{
  const frame = new Emu.Frame(320, 240, 4 / 3, { x: 32, y: 24, width: 256, height: 192 });
  frame.table[0] = 0xFF000000; frame.table[1] = 0xFFFFFFFF;
  frame.data[25 * 320 + 33] = 1;                                     // one frame pixel inside CG1's first pixel (4x3)
  const fake = (modes) => ({ vdg: { firstMode: modes, frame } });
  const r = Emu.screenPixels(fake(new Uint8Array(192).fill(0x80)), frame);
  check('a mode whose pixels are not one colour in the frame (CG1, one of its 4x3 pixels split) is shown at the frame\'s 256x192, with a note',
    r.picture.width === 256 && r.picture.height === 192 && /not each one colour in the frame/.test(r.note || '') && r.text.includes('\nnote: ') && r.rows[0][0] !== '.' && r.rows[0][1] === '.', JSON.stringify([r.picture, r.note]));
  const mixed = new Uint8Array(192).fill(0xF0); mixed.fill(0x80, 96);
  const r2 = Emu.screenPixels(fake(mixed), frame);
  check('a mode that changes down the screen: the runs of lines named, shown at 256x192', /the mode changes down the screen \(lines 0-95 RG6, 96-191 CG1\)/.test(r2.mode) && r2.picture.width === 256 && r2.picture.height === 192, r2.mode);
  const plus = Emu.screenPixels({ view: 'plus' }, frame);
  check('a screen with no known picture area (the Dragon 64 Plus\'s 80 columns) is the whole frame, a frame pixel a character', /the whole frame/.test(plus.mode) && plus.picture.width === 320 && plus.picture.height === 240 && plus.picture.x === 0);
}

// Composite colours: on an NTSC CoCo with artifact colours on (its default), PMODE 4's two colours show as more; the
// CoCo 3's composite monitor (its default) shows the palette in other hues. Both say so in a note, and the colours
// are what the frame shows; the RGB cases above (artifacts off) have no note.
{
  const c = cases[0], s = new Emu.Session({ welcomeMenu: false });
  s.switchMachine('coco', {}, { menu: false });
  s.runAssembled(Emu.assemble(c.source, '6809'));
  s.runFrames(15);
  const m = s.shownMachine, r = Emu.screenPixels(m, m.render(), { region: { x: 0, y: 0, width: 256, height: 192 } });
  check('an NTSC CoCo with artifact colours on: the note says so (frame pixels with artifact colours, read video memory for the bits), and the legend has more than the mode\'s 2 colours',
    /^composite colours: NTSC artifact colours are on: \d+ frame pixels show them.*read video memory \(peek\)$/.test(r.note || '') && r.colours.length > 2 && r.text.includes('\nnote: composite colours'), `${r.note} ${r.colours.length}`);
  s.shownMachine.setComposite(0); s.runFrames(2);
  const off = Emu.screenPixels(m, m.render());
  check('the same with artifact colours off: no note, the mode\'s 2 colours', !off.note && off.colours.length === 2, `${off.note} ${off.colours.length}`);
  const g = cases.find((k) => k.name === 'CoCo 3 GIME 320x192 4 colours'), s3 = new Emu.Session({ welcomeMenu: false });
  s3.switchMachine('coco3', {}, { menu: false });
  s3.runAssembled(Emu.assemble(g.source, '6809'));
  s3.runFrames(15);
  const r3 = Emu.screenPixels(s3.shownMachine, s3.shownMachine.render());
  check('the CoCo 3 on its composite monitor: the note says the colours are the composite monitor\'s hues', /composite monitor/.test(r3.note || '') && r3.picture.width === 320, r3.note);
}

// ---------------- the command line and the MCP tool give the same ----------------
{
  const c = cases[0], src = path.join(TMP, 'pmode4.asm');
  fs.writeFileSync(src, c.source);
  const run = spawnSync(process.execPath, [path.join(ROOT, 'cli', 'cloadm.js'), '--json', '--asm', src, '--frames', '15', '--screen-gfx', '36,96,16,16', '--screen-gfx', '/2', '--screen-gfx', '0,0,999,1'], { encoding: 'utf8' });
  const j = JSON.parse(run.stdout), [a, b] = j.steps.filter((s) => s.step === 'screen-gfx');
  check('--screen-gfx X,Y,W,H: the region a pixel a character, as the renderer gives it', !!a && JSON.stringify(a.rows) === JSON.stringify(expectedRows(c.pic, c.chars, c.rgb, { x: 36, y: 96, width: 16, height: 16 }).rows) && a.scale === 1, JSON.stringify(a && a.rows));
  check('--screen-gfx /2: the whole picture in 2x2 blocks', !!b && JSON.stringify(b.rows) === JSON.stringify(expectedRows(c.pic, c.chars, c.rgb, undefined, 2).rows) && b.scale === 2);
  check('--screen-gfx with a region past the picture: exit 2, bad-argument, naming the step', run.status === 2 && j.error.code === 'bad-argument' && /^--screen-gfx: the region 0,0 999x1 runs past the picture/.test(j.error.message), j.error && j.error.message);
  const human = spawnSync(process.execPath, [path.join(ROOT, 'cli', 'cloadm.js'), '--asm', src, '--frames', '15', '--screen-gfx', '96,48,8,4'], { encoding: 'utf8' });
  check('--screen-gfx prints the text: header, ruler, rows with their y', human.status === 0 && /^screen: MC6847 graphics, RG6 256x192/.test(human.stdout) && human.stdout.trimEnd().endsWith(' 50 ....G...\n 51 .....G..'.split('\n').map((l) => l).join('\n').replace(/^ /, ' ')) , human.stdout);
  const usage = spawnSync(process.execPath, [path.join(ROOT, 'cli', 'cloadm.js'), '--screen-gfx', '1,2,3', '--json'], { encoding: 'utf8' });
  check('--screen-gfx with a malformed region: exit 2 before anything runs', usage.status === 2 && /screen-gfx is \[X,Y,WIDTH,HEIGHT\]\[\/N\]/.test(JSON.parse(usage.stdout).error.message));
}
(async () => {
  const LT = await import(url.pathToFileURL(path.join(ROOT, 'js', 'mcp', 'local-tools.js')).href);
  const own = new Emu.Session({ welcomeMenu: false }), c = cases[0];
  own.switchMachine('dragon64', {}, { menu: false });
  own.runAssembled(Emu.assemble(c.source, '6809'));
  own.runFrames(15);
  const host = { roms: () => [], png: () => new Uint8Array(0), program: () => null, now: () => 0, date: () => new Date(0), yield: () => new Promise(setImmediate) };
  const tb = LT.createLocalToolbox(host, { session: own }), id = 'm1';
  const r = await tb.call('screen_pixels', { machine_id: id, rows: true, region: { x: 36, y: 96, width: 16, height: 16 } });
  const plain = await tb.call('screen_pixels', { machine_id: id, region: { x: 36, y: 96, width: 16, height: 16 } });
  check('MCP screen_pixels by default: the picture once, as text, no rows', plain.ok && !('rows' in plain.data) && typeof plain.data.text === 'string' && plain.data.text.length > 0, JSON.stringify(Object.keys(plain.data || {})));
  check('MCP screen_pixels: the region as the renderer gives it, mid_frame false', r.ok && JSON.stringify(r.data.rows) === JSON.stringify(expectedRows(c.pic, c.chars, c.rgb, { x: 36, y: 96, width: 16, height: 16 }).rows) && r.data.mid_frame === false && typeof r.data.text === 'string', JSON.stringify(r).slice(0, 300));
  const bad = await tb.call('screen_pixels', { machine_id: id, rows: true, region: { x: 0, y: 0, width: 300, height: 1 } });
  check('MCP screen_pixels: a region past the picture is bad-argument', !bad.ok && bad.error.code === 'bad-argument' && /runs past the picture/.test(bad.error.detail), JSON.stringify(bad));
  for (const [what, args, want] of [['scale 3', { scale: 3 }, /scale is 1, 2, 4, 8, not 3/], ['scale "2"', { scale: '2' }, /scale is 1, 2, 4, 8, not "2"/],
    ['a region as an array', { region: [0, 0, 8, 8] }, /region is \{ x, y, width, height \}/], ['a region with an extra key', { region: { x: 0, y: 0, width: 8, height: 8, z: 1 } }, /region is \{ x, y, width, height \}/],
    ['a negative x', { region: { x: -1, y: 0, width: 8, height: 8 } }, /whole numbers/]]) {
    const e = await tb.call('screen_pixels', Object.assign({ machine_id: id }, args));
    check(`MCP screen_pixels refuses ${what}: bad-argument, the detail quoting it`, !e.ok && e.error.code === 'bad-argument' && want.test(e.error.detail), JSON.stringify(e.error));
  }
  const scale = await tb.call('screen_pixels', { machine_id: id, rows: true, scale: 4 });
  check('MCP screen_pixels: scale 4 gives 64x48 characters', scale.ok && scale.data.rows.length === 48 && scale.data.rows[0].length === 64);
  // stopped inside a frame (step), it reads the last whole frame, as screenshot does
  await tb.call('step', { machine_id: id, count: 3 });
  const mid = await tb.call('screen_pixels', { machine_id: id, rows: true, region: { x: 36, y: 96, width: 16, height: 16 } });
  check('MCP screen_pixels inside a frame: mid_frame true, the last whole frame\'s picture', mid.ok && mid.data.mid_frame === true && JSON.stringify(mid.data.rows) === JSON.stringify(r.data.rows), JSON.stringify(mid).slice(0, 200));

  // ---------------- mutants of the renderer: each must turn a case red ----------------
  const SRC = fs.readFileSync(path.join(ROOT, 'js', 'screen-pixels.js'), 'utf8');
  const mutants = [
    ['an off-by-one column', 'area.x + (reg.x + x) * pw]]', 'area.x + (reg.x + x + 1) * pw]]'],
    ['a swapped colour (red and blue channels)', "[v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF].map", "[(v >>> 16) & 0xFF, (v >>> 8) & 0xFF, v & 0xFF].map"],
    ['a swapped colour (the legend letters of yellow and blue)', "['yellow', '#C1E500', 'Y'], ['blue', '#4C3AB4', 'B']", "['yellow', '#C1E500', 'B'], ['blue', '#4C3AB4', 'Y']"],
    ['the wrong mode width (the VDG\'s)', 'grid: { width: g.width, height: g.height }', 'grid: { width: g.width * 2, height: g.height }'],
    ['the wrong mode width (the GIME\'s)', 'const width = bytes * 8 / bpp,', 'const width = bytes * 4 / bpp,'],
    ['a block shows its commonest colour', 'if (count.get(v) < count.get(pick)', 'if (count.get(v) > count.get(pick)'],
    ['a region off by a row', 'area.y + (reg.y + y) * ph', 'area.y + (reg.y + y + 1) * ph'],
    ['a tie between two equally rare colours goes the other way', '(count.get(v) === count.get(pick) && rank.get(v) > rank.get(pick))', '(count.get(v) === count.get(pick) && rank.get(v) < rank.get(pick))'],
    ['the ruler counts columns, not x', 'const l = String(r.x + c * s);', 'const l = String(r.x + c);'],
  ];
  for (const [what, from, to] of mutants) {
    if (!SRC.includes(from)) { check(`mutant "${what}": its text is in the renderer`, false); continue; }
    const file = path.join(TMP, `mutant-${mutants.findIndex((k) => k[0] === what)}.mjs`);
    fs.writeFileSync(file, SRC.replace(from, to).replace(/from '\.\/([^']+)'/g, (_, f) => `from '${url.pathToFileURL(path.join(ROOT, 'js', f)).href}'`));
    const mod = await import(url.pathToFileURL(file).href);
    const red = cases.filter((c, i) => wrongs(mod.screenPixels, c, machines[i]).length).map((c) => c.name);
    check(`mutant "${what}": a case turns red (${red.length ? red.join(', ') : 'none'})`, red.length > 0);
  }
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fail ? `${fail} FAILED` : `${n}/${n} screen-pixels checks passed`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log(`FAIL ${e.stack}`); process.exitCode = 1; });
