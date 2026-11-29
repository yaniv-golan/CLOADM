/*
 * The picture on the screen as text, for a coding agent that cannot look at a PNG, or needs exact pixel positions: one
 * character per pixel of the screen's own mode (or per block of them, a stated downsample), a legend of the colours,
 * and rulers. It is read from the FRAME, the same picture a screenshot's PNG is made of (machine.render()), never
 * re-derived from video memory, so it shows what a person sees: artifact colours, a mid-frame mode or palette change,
 * a border colour.
 *
 * What a "pixel" is comes from the video chip's mode, which says how many frame pixels make one of the mode's pixels:
 *  * the MC6847 VDG (Dragons, CoCo 1/2, MC-10): the frame's active area is 256x192 (Frame.active); a graphics mode's
 *    pixels are MC6847.graphicsMode()'s grid (PMODE 4: 256x192 of 1x1, PMODE 3: 128x192 of 2x1, CG1: 64x64 of 4x3);
 *    a text or semigraphics screen is shown dot by dot, 256x192 (32x16 cells of 8x12 dots);
 *  * the CoCo 3's GIME, from its own geometry (js/chips/gime.js recordBody): the body starts at frame row
 *    topBorder - 1 - pad and is 512 frame pixels wide from x 64, or 640 from x 0 in the wide modes; a graphics mode's
 *    pixels are its bytes per row x pixels per byte, each `lines per row` scanlines tall; a text mode is shown dot by
 *    dot (8 dots a character); compatibility mode (the GIME emulating the VDG) as the VDG's modes, at 512 wide.
 * The grid is CHECKED against the frame: every one of the mode's pixels must be one colour in the frame. When one is
 * not (the mode or the colours changed part way through one of its pixels), the
 * picture is shown at the frame's own pixels instead, and the result says why. Anything else (the Dragon 64 Plus's
 * 80-column board) is shown as the whole frame, a frame pixel a character.
 *
 * Colours are told apart by what is seen (their RGBA), not by palette slot: two slots holding the same colour look
 * alike and are one legend entry. The most common colour in what is shown is '.' (of two as common, the darker), the
 * others a letter from their name where it is free (G green, Y yellow, B blue, R red, F buff, C cyan, M magenta, O
 * orange, K black, W white...). In a downsampled block the colour shown is the one rarest in what is shown (of two as
 * rare, the one later in the legend), so a line one pixel wide is not lost in its background.
 */
import { MC6847 } from './chips/mc6847.js';
import { GIME } from './chips/gime.js';

// the widest picture shown a pixel a character: a wider one is shown in blocks of 2x2, 4x4 or 8x8 pixels
export const PIXELS_COLS_MAX = 160;
export const PIXELS_SCALES = Object.freeze([1, 2, 4, 8]);
// the PMODE that selects a VDG graphics mode, by the data sheet's name (BASIC's PMODE 0-4)
const PMODE = { RG2: 0, CG3: 1, RG3: 2, CG6: 3, RG6: 4 };
// the GIME's lines a row ($FF98 bits 0-2) and bytes a row ($FF99 bits 2-4), as js/chips/gime.js draws them
const GIME_LPR = [1, 1, 2, 8, 9, 10, 11, 0x10000];
const HRES_BYTES = [16, 20, 32, 40, 64, 80, 128, 160];

export class PixelsError extends Error {}

// ---------------- the colours' names ----------------
const hex6 = (v) => `#${[v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF].map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join('')}`;
const light = (v) => (v & 0xFF) + ((v >>> 8) & 0xFF) + ((v >>> 16) & 0xFF);
const rgbOf = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
// [name, #RRGGBB, the legend letter it asks for]: the VDG's own colours (js/chips/mc6847.js TABLE) by the data
// sheet's names, then plain names for the rest (the GIME's 64 colours, artifact colours)
const NAMED = [
  ['green', '#30D200', 'G'], ['yellow', '#C1E500', 'Y'], ['blue', '#4C3AB4', 'B'], ['red', '#9A3236', 'R'],
  ['buff', '#BFC8AD', 'F'], ['cyan', '#41AF71', 'C'], ['magenta', '#C84EF0', 'M'], ['orange', '#D47F00', 'O'],
  ['black', '#0A0A0A', 'K'], ['dark green', '#003A00', 'g'], ['dark orange', '#6B2700', 'o'], ['bright orange', '#FFB700', 'Q'],
  ['black', '#000000', 'K'], ['white', '#FFFFFF', 'W'], ['light grey', '#AAAAAA', 'L'], ['grey', '#808080', 'N'],
  ['dark grey', '#555555', 'D'], ['red', '#FF0000', 'R'], ['dark red', '#AA0000', 'r'], ['green', '#00FF00', 'G'],
  ['dark green', '#00AA00', 'g'], ['blue', '#0000FF', 'B'], ['dark blue', '#0000AA', 'b'], ['yellow', '#FFFF00', 'Y'],
  ['cyan', '#00FFFF', 'C'], ['dark cyan', '#00AAAA', 'c'], ['magenta', '#FF00FF', 'M'], ['purple', '#AA00AA', 'P'],
  ['orange', '#FF8000', 'O'], ['brown', '#AA5500', 'n'], ['pink', '#FF55FF', 'p'], ['light blue', '#5555FF', 'l'],
].map(([name, h, ch]) => ({ name, rgb: rgbOf(h), ch }));
function colourName(v) {
  const r = v & 0xFF, g = (v >>> 8) & 0xFF, b = (v >>> 16) & 0xFF;
  let best = null, dist = Infinity;
  for (const n of NAMED) {
    const d = (n.rgb[0] - r) ** 2 + (n.rgb[1] - g) ** 2 + (n.rgb[2] - b) ** 2;
    if (d < dist) { dist = d; best = n; }
  }
  return { name: dist === 0 ? best.name : `like ${best.name}`, ch: best.ch };
}
// the legend's characters after a colour's own letter is taken: none of them is '.', a space or a ruler's digit
const SPARE = 'ASTUVXZHIJEabdefhijkmqstuvwxyz#@%*+=~$&?!<>^'.split('');

// ---------------- the mode's geometry ----------------
const vdgGraphicsName = (mode) => {
  const g = MC6847.graphicsMode((mode >> 4) & 7), pm = PMODE[g.name];
  return { g, name: `${g.name} ${g.width}x${g.height} ${g.colours}-colour${pm != null ? ` (PMODE ${pm})` : ''}, CSS ${mode & 0x08 ? 1 : 0}` };
};
// the runs of equal mode bytes down the VDG's 192 lines, as text ("lines 0-95 text, 96-191 RG6 ...")
function vdgRuns(modes) {
  const out = [];
  for (let a = 0; a < modes.length;) {
    let b = a;
    while (b + 1 < modes.length && modes[b + 1] === modes[a]) b++;
    const m = modes[a];
    out.push(`${a}-${b} ${m & 0x80 ? vdgGraphicsName(m).g.name : 'text'}`);
    a = b + 1;
  }
  return out.join(', ');
}
// -> { mode, area: { x, y, width, height } in frame pixels, grid: { width, height } | null (the mode's pixels), dots:
// { width, height } (the finest grid: what is shown when the mode's does not fit the frame), note? }
function geometry(m, frame) {
  const whole = { mode: 'the whole frame (no picture area known for this screen)', area: { x: 0, y: 0, width: frame.width, height: frame.height }, grid: null, dots: { width: frame.width, height: frame.height } };
  // (the frame may be a copy, the last whole frame of a machine stopped inside the next: told by its size)
  if (m.view === 'plus') return whole;   // the Dragon 64 Plus's 80-column board
  const gime = m.gime;
  if (gime && gime.regs) return (frame.width === GIME.WIDTH && frame.height === GIME.HEIGHT && gimeGeometry(gime)) || whole;
  const vdg = m.vdg;
  if (vdg && vdg.firstMode && vdg.frame.active && frame.width === vdg.frame.width && frame.height === vdg.frame.height) {
    const area = { ...vdg.frame.active }, dots = { width: 256, height: 192 };
    const modes = vdg.firstMode, first = modes[0];
    if (modes.some((v) => v !== first)) return { mode: `MC6847, the mode changes down the screen (lines ${vdgRuns(modes)})`, area, grid: null, dots };
    if (first & 0x80) { const { g, name } = vdgGraphicsName(first); return { mode: `MC6847 graphics, ${name}`, area, grid: { width: g.width, height: g.height }, dots }; }
    return { mode: 'MC6847 text and semigraphics (32x16 cells of 8x12 dots)', area, grid: dots, dots };
  }
  return whole;
}
function gimeGeometry(g) {
  const H = GIME.HEIGHT;
  const lines = Math.max(0, Math.min(g.topBorder + g.body, g.untilRetrace, H + 1 + g.pad) - g.topBorder);
  const y = g.topBorder - 1 - g.pad, height = Math.min(lines, H - y);
  if (!(height > 0) || y < 0) return null;
  const r = g.regs, rowsOf = (lpr) => Math.ceil(height / lpr);
  if (g.legacy) {
    const area = { x: 64, y, width: 512, height }, dots = { width: 256, height };
    const m = g.ff22;
    if (!(m & 0x80)) return { mode: `GIME compatibility mode: MC6847 text and semigraphics (32 columns, ${height} lines)`, area, grid: dots, dots };
    const gm = (m >> 4) & 7, scale = gm === 0 ? 8 : (gm === 1 || gm === 3 || gm === 5) ? 4 : gm === 7 ? 2 : 4;
    const v = g.sam & 7, lpr = v === 0 ? 12 : v === 2 ? 3 : (v === 4 || v === 3) ? 2 : 1;
    const { name } = vdgGraphicsName(m);
    return { mode: `GIME compatibility mode: MC6847 graphics, ${name}`, area, grid: { width: 512 / scale, height: rowsOf(lpr) }, dots: { width: 512, height } };
  }
  const wide = !!(r[9] & 0x04), area = { x: wide ? 0 : 64, y, width: wide ? 640 : 512, height };
  const dots = { width: area.width, height };
  if (r[8] & 0x80) {
    const bytes = HRES_BYTES[(r[9] >> 2) & 7], cres = r[9] & 3;
    let bpp = cres === 0 ? 1 : cres === 1 ? 2 : 4;
    while (bytes * (8 / bpp) > area.width) bpp *= 2;
    const width = bytes * 8 / bpp, lpr = GIME_LPR[r[8] & 7], rows = rowsOf(lpr);
    return { mode: `GIME graphics, ${width}x${rows}, ${1 << Math.min(bpp, 4)} colours (${bytes} bytes a row, ${lpr} line${lpr === 1 ? '' : 's'} a row)`, area, grid: { width, height: rows }, dots };
  }
  const t = g.textScreen(), n = t.cols;   // the GIME's own walk of its text screen: the columns it draws
  return { mode: `GIME text, ${n} columns${t.attr ? ' with attributes' : ''} (${n * 8}x${height} dots)`, area, grid: { width: n * 8, height }, dots };
}

// When the picture shows composite colours rather than the mode's own: a note saying so, else null. What a person sees
// is what is shown (that is the point), but then a colour is not a pixel's value: an NTSC artifact colour comes from
// a pixel and its neighbours (js/chips/artifacter.js), a PAL blend from two lines, and the CoCo 3's composite monitor
// shows its 64 colours in other hues than their RGB names say. The frame says which pixels have them: the VDG draws
// artifact colours as codes 12-39 and PAL blends as 40-55 (js/chips/mc6847.js MIX, PAL_CODE), the GIME its artifact
// mixes from 64 (js/chips/gime.js mixCodes).
const BITS = 'to know which pixels are set, read video memory (peek)';
function compositeNote(m, frame, area) {
  const g = m.gime, vdg = !g && m.vdg && m.vdg.firstMode;
  if (!(g && g.regs) && !vdg) return null;
  let artifact = 0, blend = 0;
  const d = frame.data, W = frame.width;
  for (let y = area.y; y < area.y + area.height; y++) {
    for (let x = area.x; x < area.x + area.width; x++) {
      const c = d[y * W + x];
      if (g ? c >= 64 : c >= 12 && c < 40) artifact++; else if (!g && c >= 40 && c < 56) blend++;
    }
  }
  const notes = [];
  if (g && g.monitor === 'composite') notes.push('the CoCo 3 is on its composite monitor, so the palette\'s colours show in a composite monitor\'s hues and a colour\'s name is the hue seen, not the palette value\'s RGB name');
  if (artifact) notes.push(`NTSC artifact colours are on: ${artifact} frame pixels show them, so the 256x192 two-colour mode's 2 colours show as a composite monitor shows them; a set pixel colours its neighbours, and a colour is not one pixel's value`);
  if (blend) notes.push(`PAL colour blending is on: ${blend} frame pixels show two different colours one above the other as one blended colour`);
  return notes.length ? `composite colours: ${notes.join('; ')}; ${BITS}` : null;
}

// does every one of the grid's pixels cover frame pixels of one colour? (the colour as seen: the table's RGBA)
function fits(frame, area, grid) {
  if (!grid || area.width % grid.width) return false;
  const pw = area.width / grid.width, ph = Math.ceil(area.height / grid.height);
  if (ph * (grid.height - 1) >= area.height) return false;
  const d = frame.data, t = frame.table, W = frame.width;
  for (let gy = 0; gy < grid.height; gy++) {
    const y0 = area.y + gy * ph, y1 = Math.min(area.y + area.height, y0 + ph);
    for (let gx = 0; gx < grid.width; gx++) {
      const x0 = area.x + gx * pw, c = t[d[y0 * W + x0]];
      for (let y = y0; y < y1; y++) for (let x = x0; x < x0 + pw; x++) if (t[d[y * W + x]] !== c) return false;
    }
  }
  return true;
}

// ---------------- the picture ----------------
// The picture of `frame` (what machine `m` shows; machine.render(), or the last whole frame) as text.
//   region: { x, y, width, height } in the picture's pixels, shown a pixel a character (unless scale says otherwise)
//   scale: 1, 2, 4 or 8 pixels a character across and down; by default 1 for a region, and for the whole picture the
//     least that makes it at most PIXELS_COLS_MAX characters wide
// -> { mode, frame: { width, height }, picture: { x, y, width, height, pixelWidth, pixelHeight } (where the picture
//    is in the frame, and its size in its own pixels), region, scale, colours: [{ char, rgb, name, pixels }], rows,
//    text, note? }. A bad region or scale throws PixelsError.
export function screenPixels(m, frame, { region = null, scale = null } = {}) {
  const geo = geometry(m, frame), area = geo.area;
  let grid = geo.grid, note = null;
  if (!fits(frame, area, grid)) {
    if (grid) note = `the picture's ${grid.width}x${grid.height} pixels are not each one colour in the frame (the mode or the colours changed part way through one of its pixels), so it is shown at the frame's own resolution`;
    grid = fits(frame, area, geo.dots) ? geo.dots : { width: area.width, height: area.height };
  }
  const pw = area.width / grid.width, ph = Math.ceil(area.height / grid.height);
  const reg = region ? checkedRegion(region, grid) : { x: 0, y: 0, width: grid.width, height: grid.height };
  if (scale != null && !PIXELS_SCALES.includes(scale)) throw new PixelsError(`scale is ${PIXELS_SCALES.join(', ')}, not ${JSON.stringify(scale)}`);
  const s = scale != null ? scale : region ? 1 : PIXELS_SCALES.find((k) => Math.ceil(reg.width / k) <= PIXELS_COLS_MAX) || 8;
  // the region's pixels as RGBA, and how many of each colour
  const d = frame.data, t = frame.table, W = frame.width, px = new Uint32Array(reg.width * reg.height), count = new Map();
  for (let y = 0; y < reg.height; y++) {
    for (let x = 0; x < reg.width; x++) {
      const v = t[d[(area.y + (reg.y + y) * ph) * W + area.x + (reg.x + x) * pw]];
      px[y * reg.width + x] = v;
      count.set(v, (count.get(v) || 0) + 1);
    }
  }
  // the legend: the most common colour '.', then by how common (of two as common, the darker first: the lower sum of
  // red, green and blue), each its own letter where free
  const order = [...count.keys()].sort((a, b) => count.get(b) - count.get(a) || light(a) - light(b) || a - b);
  const used = new Set(), char = new Map(), colours = [];
  order.forEach((v, i) => {
    const n = colourName(v);
    const c = i === 0 ? '.' : !used.has(n.ch) ? n.ch : SPARE.find((k) => !used.has(k)) || '?';
    used.add(c); char.set(v, c);
    colours.push({ char: c, rgb: hex6(v), name: n.name, pixels: count.get(v) });
  });
  // the rows: a pixel a character, or a block's rarest colour (in what is shown), so a line one pixel wide stays
  const rank = new Map(order.map((v, i) => [v, i]));
  const rows = [];
  for (let y = 0; y < reg.height; y += s) {
    let line = '';
    for (let x = 0; x < reg.width; x += s) {
      let pick = px[y * reg.width + x];
      if (s > 1) {
        for (let yy = y; yy < Math.min(y + s, reg.height); yy++) {
          for (let xx = x; xx < Math.min(x + s, reg.width); xx++) {
            const v = px[yy * reg.width + xx];
            if (count.get(v) < count.get(pick) || (count.get(v) === count.get(pick) && rank.get(v) > rank.get(pick))) pick = v;
          }
        }
      }
      line += char.get(pick);
    }
    rows.push(line);
  }
  const out = {
    mode: geo.mode, frame: { width: frame.width, height: frame.height },
    picture: { x: area.x, y: area.y, width: grid.width, height: grid.height, pixelWidth: pw, pixelHeight: ph },
    region: reg, scale: s, colours, rows,
  };
  const composite = compositeNote(m, frame, area), notes = [note, composite].filter(Boolean);
  if (notes.length) out.note = notes.join('. ');
  out.text = pixelsText(out);
  return out;
}
function checkedRegion(r, grid) {
  const v = [r.x, r.y, r.width, r.height];
  if (!v.every((n) => Number.isInteger(n) && n >= 0)) throw new PixelsError(`a region is x, y, width and height, whole numbers, not ${JSON.stringify(r)}`);
  if (!r.width || !r.height) throw new PixelsError('a region needs a width and a height of at least 1');
  if (r.x + r.width > grid.width || r.y + r.height > grid.height) throw new PixelsError(`the region ${r.x},${r.y} ${r.width}x${r.height} runs past the picture, which is ${grid.width}x${grid.height} pixels`);
  return { x: r.x, y: r.y, width: r.width, height: r.height };
}

// The result as text: a header (the mode, the sizes, what one character is, the legend), a ruler of x every 8
// characters, and each row with its y.
export function pixelsText(p) {
  const { region: r, scale: s, picture: pic } = p;
  const lastY = r.y + (p.rows.length - 1) * s, lw = Math.max(3, String(lastY).length), pad = ' '.repeat(lw + 1);
  const head = [
    `screen: ${p.mode}`,
    `picture: ${pic.width}x${pic.height} pixels, each ${pic.pixelWidth}x${pic.pixelHeight} frame pixels, at (${pic.x},${pic.y}) in the ${p.frame.width}x${p.frame.height} frame`,
    `shown: ${r.x === 0 && r.y === 0 && r.width === pic.width && r.height === pic.height ? 'the whole picture' : `x ${r.x}-${r.x + r.width - 1}, y ${r.y}-${r.y + r.height - 1}`}, ${s === 1 ? 'one character a pixel' : `one character a ${s}x${s} block of pixels (downsampled ${s}x${s}): each shows the colour in its block that is rarest in what is shown, so a line one pixel wide stays visible, but a hole (one pixel of the common colour missing from a line) does not: check lines with a region, a pixel a character`}`,
    `position: the character in column c of row y is pixel (${r.x === 0 ? '' : `${r.x} + `}c${s === 1 ? '' : ` x ${s}`}, y); the ruler gives x every 8 columns`,
    `colours: ${p.colours.map((c) => `${c.char} ${c.rgb} ${c.name} (${c.pixels})`).join(', ')}`,
  ];
  if (p.note) head.push(`note: ${p.note}`);
  let labels = '', ticks = '';
  const n = p.rows.length ? p.rows[0].length : 0;
  for (let c = 0; c < n; c++) {
    if (c % 8 === 0) { const l = String(r.x + c * s); labels = labels.padEnd(c) + l; }
    ticks += c % 8 === 0 ? '|' : '.';
  }
  return [...head, pad + labels, pad + ticks, ...p.rows.map((row, i) => `${String(r.y + i * s).padStart(lw)} ${row}`)].join('\n');
}
