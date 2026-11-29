// V9938 Technical Data Book, part 1 pp.86–98. MAME 0.264 v9938.cpp:1488–1801.
// A line is resolved front-to-back. Colour ownership, eligibility for CC mixing,
// and collision occupancy are separate even for a colour-zero sprite.
import { adjust, G1, MULTI, G2, G3, G4, G5, G6, G7, rgb3 } from './v9958-video.js';

// G7 sprite GRB/RGB values are fixed, independent of the programmable palette (1527–1550).
const fixed = [0o000,0o002,0o300,0o302,0o060,0o062,0o360,0o362,0o742,0o007,0o700,0o707,0o070,0o077,0o770,0o777]
  .map(c => rgb3(c >> 6,(c >> 3) & 7,c & 7));
const SHOW = 128, HIT = 64, BASE = 32, CLOSED = 16;

function mode2Dot(v, x, bits, colour) {
  const buf = v.spriteLine, mix = colour & 64, ink = colour & 15;
  let flags = buf[x];
  if (bits && !(flags & CLOSED)) {
    if (ink || (v.r[8] & 32)) {
      if (mix) flags |= ink;
      else if (flags & BASE) flags |= CLOSED;
      else flags |= BASE | ink;
      flags |= SHOW;
    }
  } else if (!mix && (flags & BASE)) flags |= CLOSED;
  if (bits && !(colour & 96)) {
    if (flags & HIT) v.s[0] |= 32;
    flags |= HIT;
  }
  buf[x] = flags;
}

export function drawSprites(v,row,y) {
  const {mode,r,vram,spriteLine} = v;
  if (r[8] & 2) return;
  const simple = mode === G1 || mode === MULTI || mode === G2;
  if (!simple && mode !== G3 && mode !== G4 && mode !== G5 && mode !== G6 && mode !== G7) return;
  const limit = simple ? 4 : 8, stopY = simple ? 208 : 216;
  const attr = ((r[5] & (simple ? 255 : 252)) << 7) | (r[11] << 15);
  const colours = ((r[5] & 248) << 7) | (r[11] << 15);
  const colourMask = ((r[5] & 3) << 3) | 7;
  const size = r[1] & 2 ? 16 : 8, zoom = 1+(r[1] & 1);
  let visible = 0, index = 0, seenBase = false;
  spriteLine.fill(0);
  for (; index < 32; index++) {
    const a = attr+4*index, rawY = vram[v.physical(a)];
    if (rawY === stopY) break;
    const sy = (rawY-r[23]) & 255;
    const dy = y - (sy+1-(sy > stopY ? 256 : 0));
    if (dy < 0 || dy >= size*zoom) continue;
    if (++visible > limit) {
      if (!(v.s[0] & 64)) v.s[0] = (v.s[0] & 160) | 64 | index;
      break;
    }
    const line = Math.floor(dy / zoom);
    const colourAddr = simple ? a+3 : colours+(index & colourMask)*16+line;
    const colour = vram[v.physical(colourAddr)];
    if (!simple && (colour & 64) && !seenBase) continue;
    seenBase = true;
    const pattern = vram[v.physical(a+2)] & (size === 16 ? 252 : 255);
    const shape = (r[6] << 11)+pattern*8+line;
    const bits = (vram[v.physical(shape)] << 8) | vram[v.physical(shape+16)];
    const start = vram[v.physical(a+1)] - (colour & 128 ? 32 : 0);
    // In MAME's mode 2 an out-of-range X never advances (1760–1786).
    if (!simple && start < 0) continue;
    for (let i = 0; i < size*zoom; i++) {
      const x = start+i;
      if (x < 0 || x > 255) continue;
      const bit = bits & (0x8000 >> Math.floor(i/zoom));
      if (simple) {
        if (!bit || (zoom === 2 && (i & 1) && x === 0)) continue;
        if (spriteLine[x] & HIT) v.s[0] |= 32;
        if (spriteLine[x] & SHOW) continue;
        const c = colour & 15;
        if (c || (r[8] & 32)) spriteLine[x] |= SHOW | HIT | c;
        else spriteLine[x] |= zoom === 2 && (i & 1) ? SHOW : HIT;
      } else mode2Dot(v,x,bit,colour);
    }
  }
  if (!(v.s[0] & 64)) v.s[0] = (v.s[0] & 160) | Math.min(index,31);
  const left = 2*(8+adjust(r[18] & 15));
  for (let x = 0; x < 256; x++) {
    if (!(spriteLine[x] & SHOW)) continue;
    const c = spriteLine[x] & 15, out = left+2*x;
    if (mode === G5) { row[out] = v.pens[c >> 2]; row[out+1] = v.pens[c & 3]; }
    else row[out] = row[out+1] = mode === G7 ? fixed[c] : v.pens[c];
  }
}
