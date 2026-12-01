// V9938 Technical Data Book, part 1 pp.54–84. Command timing is MAME 0.264's
// per-line credit model (v9938.cpp:2153–2230,2382–2385,3089–3101), not bus-slot timing.
import { G4,G5,G6,G7,bankAddress } from './v9958-video.js';

const POINT=4, PSET=5, SRCH=6, LINE=7, LMMV=8, LMMM=9, LMCM=10, LMMC=11,
  HMMV=12, HMMM=13, YMMM=14, HMMC=15;
// the highest command code a $F0-$FF command word can name (startCommand: code = value >> 4; 0 stops the engine)
export const MAX_COMMAND = HMMC;
// Columns: display off, display on, display on with sprites off. NTSC followed by PAL.
const costs = {
  [SRCH]: [818,1025,830,696,854,684], [LINE]: [1063,1259,1161,904,1026,953],
  [LMMV]: [873,1135,1056,732,909,854], [LMMM]: [1160,1599,1172,964,1257,977],
  [HMMV]: [439,549,531,366,439,427], [HMMM]: [818,1111,854,684,879,708],
  [YMMM]: [586,952,610,488,720,500],
};
const pack = (r,n) => r[n] | (r[n+1] << 8);
function result(r,n,value) { r[n] = value; r[n+1] = (value >> 8) & 3; }
function address(c,x,y,extra) { // 2122–2128, 2234–2299
  const col = (x & (c.width-1)) >> c.packShift;
  if (extra) return ((y & 511) << 7) + (c.banked ? col >> 1 : col);
  return c.banked ? bankAddress(((y & 511) << 8)+col) : ((y & 1023) << 7)+col;
}
function bank(v,extra) {
  // v9938.cpp:91–95 maps a third 64K region even on this 128K card. Only commands
  // can reach it (the CPU expansion-port check at 419–431, 547–555 rejects it).
  if (!extra) return v.vram;
  if (!v.commandExpansion) v.commandExpansion = new Uint8Array(65536);
  return v.commandExpansion;
}
const shift = (c,x) => ((~x) & ((1 << c.packShift)-1))*c.bits;
function point(v,c,x,y,extra) {
  return (bank(v,extra)[address(c,x,y,extra)] >> shift(c,x)) & c.mask;
}
function plot(v,c,x,y,src) { // pp.56,81–82; 2305–2379
  const op = c.op;
  if ((op & 8) && !src) return;
  const memory = bank(v,c.destExtra), a = address(c,x,y,c.destExtra), n = shift(c,x);
  const old = memory[a], dst = (old >> n) & c.mask;
  let val;
  switch (op & 7) {
    case 0: val=src; break;
    case 1: val=dst & src; break;
    case 2: val=dst | src; break;
    case 3: val=dst ^ src; break;
    case 4: val=c.mask ^ src; break;
    default: return;
  }
  memory[a] = (old & ~(c.mask << n)) | (val << n);
}

export function stopCommand(v) {
  v.command = null;
  v.s[2] &= ~1;
}

export function startCommand(v,value) { // 2961–3084
  const mode = v.mode, r = v.r, code = value >> 4;
  if (mode !== G4 && mode !== G5 && mode !== G6 && mode !== G7) return;
  const packShift = mode === G5 ? 2 : mode === G7 ? 0 : 1;
  const bits = 8 >> packShift, mask = (1 << bits)-1;
  if (code && code < HMMV) v.s[7] = r[44] &= mask;
  if (code === 0) { stopCommand(v); return; }
  if (code < POINT) return;
  const byte = code >= HMMV, stride = byte ? 1 << packShift : 1;
  const c = {
    code, op:value & 15, packShift, bits, mask, banked:mode === G6 || mode === G7,
    width:mode === G5 || mode === G6 ? 512 : 256,
    sx:pack(r,32) & 511, sy:pack(r,34) & 1023, dx:pack(r,36) & 511, dy:pack(r,38) & 1023,
    nx:Math.floor((pack(r,40) & 1023)/stride), ny:pack(r,42) & 1023, colour:r[44],
    stepX:r[45] & 4 ? -stride : stride, stepY:r[45] & 8 ? -1 : 1,
    sourceExtra:!!(r[45] & 16), destExtra:!!(r[45] & 32), unequal:!!(r[45] & 2),
  };
  if (code === POINT || code === PSET) {
    stopCommand(v);
    if (code === POINT) v.s[7] = r[44] = point(v,c,c.sx,c.sy,c.sourceExtra);
    else plot(v,c,c.dx,c.dy,c.colour);
    return;
  }
  c.xRead=c.sx; c.xWrite=c.dx; c.remaining=c.nx;
  c.lineError=(c.nx-1) >> 1; c.lineSteps=0;
  v.command = c;
  v.s[2] |= 1;
  runCommand(v);
}

// Complete one rectangle step. The span ends at either X boundary. Height zero
// counts down modulo 1024. MAME retains the terminal source row for an LMCM read.
function advanceRect(v,c) { // 2153–2191,2521–2901
  const code = c.code, writes = code !== LMCM;
  const reads = code === LMMM || code === LMCM || code === HMMM || code === YMMM;
  const sharedX = code === YMMM;
  let end = !sharedX && --c.remaining === 0;
  if (!end && reads && !sharedX) {
    c.xRead += c.stepX;
    end = !!(c.xRead & c.width);
  }
  if (!end && writes) {
    c.xWrite += c.stepX;
    end = !!(c.xWrite & c.width);
  }
  if (!end) return;
  c.ny--;
  const last = (c.ny & 1023) === 0;
  if (!last || c.ny === 0) {
    if (reads && !(last && code === LMCM)) c.sy += c.stepY;
    if (writes) c.dy += c.stepY;
  }
  if (last || (reads && c.sy === -1) || (writes && c.dy === -1)) {
    if (reads) result(v.r,34,c.sy);
    if (writes) result(v.r,38,c.dy);
    result(v.r,42,c.ny);
    stopCommand(v);
  } else {
    c.xRead=c.sx; c.xWrite=c.dx; c.remaining=c.nx;
  }
}

function doStep(v,c) {
  switch (c.code) {
    case SRCH: { // 2390–2430, the oracle reads the bank selected by MXD for SRCH
      const equal = point(v,c,c.xRead,c.sy,c.destExtra) === c.colour;
      if (equal !== c.unequal) v.s[2] |= 16;
      else {
        c.xRead += c.stepX;
        if (!(c.xRead & c.width)) return;
        v.s[2] &= ~16;
      }
      v.s[8]=c.xRead; v.s[9]=254 | (c.xRead >> 8);
      stopCommand(v);
      return;
    }
    case LINE: { // 2435–2515; both endpoints are drawn
      plot(v,c,c.xWrite,c.dy,c.colour);
      const yMajor = v.r[45] & 1;
      if (yMajor) c.dy += c.stepY; else c.xWrite += c.stepX;
      c.lineError -= c.ny;
      if (c.lineError < 0) {
        c.lineError += c.nx;
        if (yMajor) c.xWrite += c.stepX; else c.dy += c.stepY;
      }
      c.lineError &= 1023;
      if (c.lineSteps++ === c.nx || (c.xWrite & c.width)) { result(v.r,38,c.dy); stopCommand(v); }
      return;
    }
    case LMMV: plot(v,c,c.xWrite,c.dy,c.colour); break;
    case LMMM: plot(v,c,c.xWrite,c.dy,point(v,c,c.xRead,c.sy,c.sourceExtra)); break;
    case LMCM: v.s[7] = v.r[44] = point(v,c,c.xRead,c.sy,c.sourceExtra); break;
    case LMMC: v.s[7] = v.r[44] &= c.mask; plot(v,c,c.xWrite,c.dy,v.r[44]); break;
    default: {
      let byte = c.code === HMMC ? v.r[44] : c.colour;
      if (c.code === HMMM || c.code === YMMM) {
        const shared = c.code === YMMM, extra = shared ? c.destExtra : c.sourceExtra;
        byte = bank(v,extra)[address(c,shared ? c.xWrite : c.xRead,c.sy,extra)];
      }
      bank(v,c.destExtra)[address(c,c.xWrite,c.dy,c.destExtra)] = byte;
    }
  }
  advanceRect(v,c);
}

export function runCommand(v) {
  const c = v.command;
  if (!c || v.credit <= 0) return;
  const hand = c.code === LMCM || c.code === LMMC || c.code === HMMC;
  const timing = hand ? (c.code === HMMC ? HMMV : LMMV) : c.code;
  const column = (v.r[9] & 2 ? 3 : 0) + (v.r[1] & 64 ? (v.r[8] & 2 ? 2 : 1) : 0);
  const cost = costs[timing][column];
  if (hand) {
    if (!(v.s[2] & 128)) {
      doStep(v,c); v.credit -= cost; v.s[2] |= 128;
    }
  } else {
    while (v.command) {
      v.credit -= cost;
      if (v.credit <= 0) break;
      doStep(v,c);
    }
  }
}
export function tickCommand(v) {
  v.credit = 13662 + Math.min(0,v.credit);
  runCommand(v);
}
