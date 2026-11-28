// Yamaha V9958 scanline generator. References are to MAME 0.264, src/devices/video/v9938.cpp.
// The mode numbers are the combined R#0/R#1 bits (1803–1880). One row has 544 RGB samples.
import { rgb } from '../video/frame.js';

const [G1, MULTI, TEXT1, G2, G3, TEXT2, G4, G5, G6, G7] = [0,1,2,4,8,10,12,16,20,28];
export { G1, MULTI, TEXT1, G2, G3, TEXT2, G4, G5, G6, G7 };
export const bankAddress = a => ((a & 1) << 16) | (a >>> 1);
export const adjust = n => n & 8 ? 16 - n : -n;
const expand3 = n => (n << 5) | (n << 2) | (n >> 1);
export const rgb3 = (r,g,b) => rgb(expand3(r),expand3(g),expand3(b));
const direct = Uint32Array.from({length:256}, (_,c) =>
  rgb3((c >> 2) & 7, c >> 5, [0,2,4,7][c & 3]));
// Part 1 p.148, reset palette in RGB octal digits; 717–756.
export const initialPalette = [0o000,0o000,0o161,0o373,0o117,0o237,0o511,0o267,
  0o711,0o733,0o661,0o664,0o141,0o625,0o555,0o777].map(c => rgb3(c >> 6,(c >> 3) & 7,c & 7));

// V9958 §5.1.4 pp.8–10; 357–378, 1373–1438. Cache RGB once for all instances.
const gun5 = n => { n = Math.max(0, Math.min(31, n)); return (n << 3) | (n >> 2); };
const yjk = Uint32Array.from({length:1 << 17}, (_,i) => {
  const y = i & 31, j = ((i >> 5) + 32 & 63) - 32, k = ((i >> 11) + 32 & 63) - 32;
  return rgb(gun5(y+j),gun5(y+k),gun5((5*y-2*j-k) >> 2));
});

function textLine(v, row, left, y) { // 951–1053
  const {r, vram, pens} = v, wide = v.mode === TEXT2, cols = wide ? 80 : 40;
  const names = (wide ? r[2] & 124 : r[2]) << 10;
  const mask = wide ? ((r[2] & 3) << 10) | 1023 : 1023;
  const colours = (r[10] << 14) + ((r[3] & 248) << 6);
  const colourMask = ((r[3] & 7) << 6) | 63;
  let out = left + 16;
  for (let x = 0; x < cols; x++) {
    const name = Math.trunc(y / 8) * cols + x;
    // Text 1 loads the row's first address before its 10-bit increment wraps (951–982).
    const offset = !wide && x === 0 ? name : name & mask;
    const ch = vram[names + offset] ?? 0;
    const bits = vram[(r[4] << 11) + ch*8 + ((y+r[23]) & 7)];
    const blink = wide && v.blink && (vram[colours + ((name >> 3) & colourMask)] & (128 >> (name & 7)));
    const c = r[blink ? 12 : 7];
    for (let bit = 128; bit >= 4; bit >>= 1) {
      const pen = pens[(bits & bit) ? c >> 4 : c & 15];
      row[out++] = pen;
      if (!wide) row[out++] = pen;
    }
  }
}

function tileLine(v, row, left, y) { // 1055–1198
  const {r,vram,pens,mode} = v, paged = mode === G2 || mode === G3;
  const sy = (y + (paged ? r[23] : -r[23])) & 255;
  const names = (r[2] << 10) + (sy >> 3)*32;
  const patterns = (paged ? r[4] & 60 : r[4]) << 11;
  const colours = (r[10] << 14) + ((paged ? r[3] & 128 : r[3]) << 6);
  const fine = paged ? r[27] : 0, coarse = paged ? r[26] : 0;
  const start = paged && (r[25] & 2) ? 8 : fine;
  const doublePage = paged && (r[25] & 1);
  for (let x = start; x < 256;) {
    const sx = x - fine, col = coarse + (sx >> 3);
    const page = doublePage && (col & 32) ? 0x8000 : 0;
    const ch = vram[(names ^ page) + (col & 31)];
    const index = ch + ((sy & 192) << 2);
    const pc = paged ? index & (((r[4] & 3) << 8) | 255) : ch;
    const pattern = vram[patterns + pc*8 + (mode === MULTI ? (sy >> 2) & 7 : sy & 7)];
    const colour = mode === MULTI ? pattern : vram[colours + (paged
      ? (index & (((r[3] & 127) << 3) | 7))*8 + (sy & 7) : ch >> 3)];
    const end = Math.min(256, x + 8 - (sx & 7));
    for (; x < end; x++) {
      const bit = (x-fine) & 7;
      const fg = mode === MULTI ? bit < 4 : pattern & (128 >> bit);
      const pen = pens[fg ? colour >> 4 : colour & 15];
      row[left+x*2] = row[left+x*2+1] = pen;
    }
  }
}

function bitmapLine(v, row, left, y) { // 1200–1471
  const {r,vram,pens,mode} = v;
  const sy = (y+r[23]) & ((r[2] << 3) | 7) & 255;
  const second = (r[2] & 32) && !v.blink && (!(r[9] & 4) || (v.s[2] & 2));
  if (mode === G4 || mode === G5) {
    let base = ((r[2] & 64) << 10) + sy*128;
    if (mode === G4) {
      const two = r[25] & 1;
      if (!two && second) base += 32768;
      const fine = r[27], coarse = r[26]*8;
      for (let x = r[25] & 2 ? 8 : fine; x < 256; x++) {
        const sx = coarse + x - fine;
        const a = (base ^ (two && (sx & 256) ? 32768 : 0)) + ((sx & 255) >> 1);
        const c = vram[a], pen = pens[sx & 1 ? c & 15 : c >> 4];
        row[left+2*x] = row[left+2*x+1] = pen;
      }
    } else {
      if (second) base += 32768;
      for (let x = 0; x < 512; x++) {
        let c = (vram[base+(x >> 2)] >> (6-2*(x & 3))) & 3;
        if (!c && !(r[8] & 32)) c = (r[7] >> (x & 1 ? 0 : 2)) & 3;
        row[left+x] = pens[c];
      }
    }
    return;
  }
  const base = (sy << 8) + (second ? 65536 : 0);
  if (mode === G7 && (v.colourMode & 8)) {
    for (let x = 0; x < 256; x += 4) {
      const a = bankAddress(base+x);
      const k = (vram[a] & 7) | ((vram[a+65536] & 7) << 3);
      const j = (vram[a+1] & 7) | ((vram[a+65537] & 7) << 3);
      for (let i = 0; i < 4; i++) {
        const b = vram[bankAddress(base+x+i)];
        const pen = (v.colourMode & 16) && (b & 8) ? pens[b >> 4] : yjk[(k << 11) | (j << 5) | (b >> 3)];
        row[left+2*(x+i)] = row[left+2*(x+i)+1] = pen;
      }
    }
  } else {
    for (let x = 0; x < 256; x++) {
      let offset = x;
      if (r[2] & 64) offset = mode === G6 ? (x & ~7)+1 : ((x >> 3)*2)+1;
      const b = vram[bankAddress(base+offset)];
      if (mode === G6) {
        row[left+x*2] = pens[b >> 4]; row[left+x*2+1] = pens[b & 15];
      } else {
        const pen = direct[b || (r[8] & 32 ? 0 : r[7])];
        row[left+x*2] = row[left+x*2+1] = pen;
      }
    }
  }
}

export function drawBackground(v, row, y, active) { // 913–950, 1473–1486, 1938–1958
  const {r,mode,pens} = v, left = 2*(8 + adjust(r[18] & 15));
  pens[0] = v.palette[0];
  if (mode === G5) {
    const a = pens[(r[7] >> 2) & 3], b = pens[r[7] & 3];
    for (let x = 0; x < row.length; x += 2) { row[x] = a; row[x+1] = b; }
  } else {
    if (!(r[8] & 32)) pens[0] = pens[r[7] & 15];
    row.fill(mode === G7 ? direct[r[7]] : pens[r[7] & 15]);
  }
  if (!active) return;
  switch (mode) {
    case TEXT1: case TEXT2: textLine(v,row,left,y); break;
    case MULTI: case G1: case G2: case G3: tileLine(v,row,left,y); break;
    case G4: case G5: case G6: case G7: bitmapLine(v,row,left,y); break;
    default: row.fill(pens[r[7] >> 4],left,left+512);
  }
}
