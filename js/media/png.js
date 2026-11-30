/*
 * Indexed-colour PNG files (ISO/IEC 15948, the PNG specification): the program pages' cards (tools/program-cards.js)
 * and a share link's preview picture.
 *
 * encodeIndexedPng writes colour type 3 (a palette) at bit depth 4 when the palette has at most 16 colours, else 8;
 * every row uses filter 2 (Up), so a picture scaled up with repeated rows packs to almost nothing. readPngHeader reads
 * the signature, IHDR and PLTE back, checking every chunk's CRC, for whoever must check a picture before taking it.
 *
 * Browser-free: CompressionStream('deflate') (zlib, RFC 1950) exists in browsers and in Node 18+.
 *
 * rgbaPng, framePng and decodePng are the RGBA PNGs of the emulated picture (the command line's screenshots, the MCP
 * server's local host): synchronous, with the caller's deflate and inflate (cli/cloadm.js binds Node's zlib).
 */
import { frameToRGBA } from '../video/frame.js';

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

export class PngError extends Error {}

const CRC_TABLE = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc(bytes, start, end) {
  let c = 0xFFFFFFFF;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

async function deflate(bytes) {
  const out = new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate')));
  return new Uint8Array(await out.arrayBuffer());
}

// { width, height, pixels: Uint8Array of palette indices, row by row, palette: [[r, g, b], ...] (1 to 256) } -> bytes
export async function encodeIndexedPng({ width, height, pixels, palette }) {
  if (!(width > 0 && height > 0) || pixels.length !== width * height) throw new PngError('picture size does not match its pixels');
  if (!(palette.length >= 1 && palette.length <= 256)) throw new PngError('a palette has 1 to 256 colours');
  const depth = palette.length <= 16 ? 4 : 8;
  const stride = depth === 4 ? (width + 1) >> 1 : width;
  const rows = new Uint8Array((stride + 1) * height);
  let prev = new Uint8Array(stride), line = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    line.fill(0);
    for (let x = 0; x < width; x++) {
      const v = pixels[y * width + x];
      if (v >= palette.length) throw new PngError(`pixel ${x},${y} names colour ${v}; the palette has ${palette.length}`);
      if (depth === 8) line[x] = v; else line[x >> 1] |= x & 1 ? v : v << 4;
    }
    const o = y * (stride + 1);
    rows[o] = 2;   // Up: each byte less the byte above it
    for (let i = 0; i < stride; i++) rows[o + 1 + i] = (line[i] - prev[i]) & 0xFF;
    [prev, line] = [line, prev];
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width); dv.setUint32(4, height);
  ihdr[8] = depth; ihdr[9] = 3; // compression, filter method and interlace: 0
  const plte = new Uint8Array(palette.length * 3);
  palette.forEach(([r, g, b], i) => { plte[i * 3] = r; plte[i * 3 + 1] = g; plte[i * 3 + 2] = b; });
  const chunks = [['IHDR', ihdr], ['PLTE', plte], ['IDAT', await deflate(rows)], ['IEND', new Uint8Array(0)]];
  const size = 8 + chunks.reduce((n, [, d]) => n + 12 + d.length, 0);
  const out = new Uint8Array(size), ov = new DataView(out.buffer);
  out.set(SIGNATURE);
  let o = 8;
  for (const [type, data] of chunks) {
    ov.setUint32(o, data.length);
    for (let i = 0; i < 4; i++) out[o + 4 + i] = type.charCodeAt(i);
    out.set(data, o + 8);
    ov.setUint32(o + 8 + data.length, crc(out, o + 4, o + 8 + data.length));
    o += 12 + data.length;
  }
  return out;
}

// The rows of inflated PNG image data (a filter byte, then `stride` bytes, per row) with their filters undone: yields
// [y, row] in order, `row` a Uint8Array of the row's bytes, valid until the next one (it is reused). The filters work on
// bytes, a pixel's bytes apart (at least 1: samples under 8 bits are packed, high bits first). A filter PNG does not have
// (above 4) is a PngError with `row` and `filter` set, thrown when its row is reached. The caller checks raw's length.
export function* pngRows(raw, width, height, bitsPerPixel) {
  const stride = Math.ceil(width * bitsPerPixel / 8), unit = Math.max(1, bitsPerPixel >> 3);
  let prev = new Uint8Array(stride), line = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const o = y * (stride + 1), f = raw[o];
    if (f > 4) throw Object.assign(new PngError(`row ${y} has a filter PNG does not have (${f})`), { row: y, filter: f });
    for (let i = 0; i < stride; i++) {
      const x = raw[o + 1 + i], a = i >= unit ? line[i - unit] : 0, b = prev[i], c = i >= unit ? prev[i - unit] : 0;
      let p = 0;
      if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      line[i] = (x + p) & 0xFF;
    }
    yield [y, line];
    [prev, line] = [line, prev];
  }
}

// bytes -> { width, height, depth, colourType, compression, filter, interlace, palette: [[r, g, b], ...] or null,
// chunks: [type, ...], idat: [the IDAT chunks' data, in order] }; PngError when they are not a well-formed PNG
// (signature, chunk lengths and CRCs, IHDR first, PLTE before any IDAT, the IDATs together, IEND last)
export function readPngHeader(bytes) {
  if (!bytes || bytes.length < 8 || SIGNATURE.some((v, i) => bytes[i] !== v)) throw new PngError('not a PNG file');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks = [];
  let o = 8, head = null, palette = null;
  const idat = [];
  while (o < bytes.length) {
    if (o + 12 > bytes.length) throw new PngError('a chunk is cut short');
    const len = dv.getUint32(o), end = o + 8 + len;
    if (len > 0x7FFFFFFF || end + 4 > bytes.length) throw new PngError('a chunk is cut short');
    const type = String.fromCharCode(bytes[o + 4], bytes[o + 5], bytes[o + 6], bytes[o + 7]);
    if (!/^[A-Za-z]{4}$/.test(type)) throw new PngError('a chunk has no valid type');
    if (dv.getUint32(end) !== crc(bytes, o + 4, end)) throw new PngError(`the ${type} chunk is damaged (its CRC)`);
    if (!chunks.length && type !== 'IHDR') throw new PngError('the first chunk is not IHDR');
    if (type === 'IHDR') {
      if (len !== 13 || head) throw new PngError('a bad IHDR');
      head = { width: dv.getUint32(o + 8), height: dv.getUint32(o + 12), depth: bytes[o + 16], colourType: bytes[o + 17],
        compression: bytes[o + 18], filter: bytes[o + 19], interlace: bytes[o + 20] };
    }
    if (type === 'PLTE') {
      if (len % 3 || len === 0 || palette || idat.length) throw new PngError('a bad PLTE');
      palette = [];
      for (let i = 0; i < len; i += 3) palette.push([bytes[o + 8 + i], bytes[o + 9 + i], bytes[o + 10 + i]]);
    }
    if (type === 'IDAT') {
      if (idat.length && chunks[chunks.length - 1] !== 'IDAT') throw new PngError('the IDAT chunks are not together');
      idat.push(bytes.subarray(o + 8, end));
    }
    chunks.push(type);
    o = end + 4;
    if (type === 'IEND') break;
  }
  if (chunks[chunks.length - 1] !== 'IEND' || o !== bytes.length) throw new PngError('the file does not end with IEND');
  return Object.assign(head, { palette, chunks, idat });
}

// ---------------- RGBA PNGs of the emulated picture ----------------
// The command line's screenshots and pictures, the MCP server's local host's screenshot and compare_screenshot. The
// deflate and inflate are the caller's (Node's zlib.deflateSync and inflateSync), so these are synchronous; the
// bytes written are the ones Node's zlib makes, every row with filter 0.

const chunkOf = (type, data) => {
  const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc(out, 4, 8 + data.length));
  return out;
};
const joinedBytes = (parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

// (width, height, RGBA bytes, { deflate }) -> an 8-bit RGBA PNG
export function rgbaPng(w, h, rgba, { deflate }) {
  const raw = new Uint8Array((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);   // filter 0 per row
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w); dv.setUint32(4, h); ihdr[8] = 8; ihdr[9] = 6;   // 8 bits, RGBA
  return joinedBytes([Uint8Array.from(SIGNATURE), chunkOf('IHDR', ihdr), chunkOf('IDAT', deflate(raw)), chunkOf('IEND', new Uint8Array(0))]);
}

// a Frame (colour codes + table) as an RGBA PNG; scale: each pixel repeated that many times across and down
export function framePng(frame, { scale = 1, deflate }) {
  const px = frameToRGBA(frame);
  if (scale === 1) return rgbaPng(frame.width, frame.height, new Uint8Array(px.buffer, px.byteOffset, px.byteLength), { deflate });
  const fw = frame.width, w = fw * scale, h = frame.height * scale, out = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) {
    const src = ((y / scale) | 0) * fw;
    for (let x = 0; x < w; x++) out[y * w + x] = px[src + ((x / scale) | 0)];
  }
  return rgbaPng(w, h, new Uint8Array(out.buffer), { deflate });
}

// A PNG file -> { width, height, rgba: Uint8Array of R,G,B,A }: grey or palette at 1, 2, 4 or 8 bits, RGB, grey+alpha
// or RGBA at 8, not interlaced (what a screenshot writes, and what image editors save); anything else is a PngError
// saying why
export function decodePng(bytes, { inflate }) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const bad = (why) => new PngError(why);
  if (b.length < 8 || !SIGNATURE.every((x, i) => b[i] === x)) throw bad('not a PNG file');
  let at = 8, ihdr = null, plte = null, trns = null;
  const idat = [];
  while (at + 12 <= b.length) {
    const len = dv.getUint32(at), type = String.fromCharCode(b[at + 4], b[at + 5], b[at + 6], b[at + 7]);
    if (at + 12 + len > b.length) throw bad('the PNG is cut short');
    const data = b.subarray(at + 8, at + 8 + len);
    if (crc(b, at + 4, at + 8 + len) !== dv.getUint32(at + 8 + len)) throw bad(`the PNG's ${type} chunk is damaged (CRC)`);
    if (type === 'IHDR') ihdr = { w: dv.getUint32(at + 8), h: dv.getUint32(at + 12), depth: data[8], colour: data[9], interlace: data[12] };
    else if (type === 'PLTE') plte = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    at += 12 + len;
  }
  if (!ihdr || !idat.length) throw bad('the PNG has no image');
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ihdr.colour], depth = ihdr.depth;
  const depthOk = depth === 8 || ((ihdr.colour === 0 || ihdr.colour === 3) && [1, 2, 4].includes(depth));
  if (!channels || !depthOk || ihdr.interlace) throw bad(`only non-interlaced PNGs can be compared, grey or palette at 1, 2, 4 or 8 bits and the other colour types at 8 (this one: colour type ${ihdr.colour}, ${depth}-bit${ihdr.interlace ? ', interlaced' : ''})`);
  if (ihdr.colour === 3 && !plte) throw bad('a palette PNG without its palette');
  // filters work on bytes: `unit` bytes a pixel (at least 1); a row of samples under 8 bits is packed, high bits first
  const w = ihdr.w, h = ihdr.h, unit = Math.max(1, channels * depth / 8), stride = Math.ceil(w * channels * depth / 8);
  let raw;
  try { raw = inflate(joinedBytes(idat)); } catch (e) { throw bad(`the PNG's image data cannot be read (${e.message})`); }
  if (raw.length < (stride + 1) * h) throw bad('the PNG\'s image data is short');
  const px = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = y * (stride + 1) + 1, row = y * stride;
    if (f > 4) throw bad(`unknown PNG filter ${f}`);
    for (let x = 0; x < stride; x++) {
      const a = x >= unit ? px[row + x - unit] : 0, up = y ? px[row - stride + x] : 0, c = x >= unit && y ? px[row - stride + x - unit] : 0;
      let pred = 0;
      if (f === 1) pred = a; else if (f === 2) pred = up; else if (f === 3) pred = (a + up) >> 1;
      else if (f === 4) { const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c); pred = pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
      px[row + x] = (raw[line + x] + pred) & 0xFF;
    }
  }
  // samples under 8 bits: each one unpacked to a byte (grey scaled to 0-255, a palette index kept as it is)
  let samples = px;
  if (depth < 8) {
    samples = new Uint8Array(w * h);
    const max = (1 << depth) - 1, scale = ihdr.colour === 0 ? 255 / max : 1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const bit = x * depth, v = (px[y * stride + (bit >> 3)] >> (8 - depth - (bit & 7))) & max;
        samples[y * w + x] = v * scale;
      }
    }
  }
  // a grey PNG's tRNS is one 16-bit grey value (in the PNG's own bit depth) that is transparent
  const clear = ihdr.colour === 0 && trns && trns.length >= 2 ? (trns[0] << 8) | trns[1] : -1;
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const p = samples.subarray(i * channels, (i + 1) * channels), o = i * 4;
    if (ihdr.colour === 0) {
      rgba[o] = rgba[o + 1] = rgba[o + 2] = p[0];
      rgba[o + 3] = clear >= 0 && Math.round(p[0] * ((1 << depth) - 1) / 255) === clear ? 0 : 255;
    }
    else if (ihdr.colour === 2) { rgba[o] = p[0]; rgba[o + 1] = p[1]; rgba[o + 2] = p[2]; rgba[o + 3] = 255; }
    else if (ihdr.colour === 3) {
      if (p[0] * 3 + 2 >= plte.length) throw bad(`palette index ${p[0]} past the PNG's palette`);
      rgba[o] = plte[p[0] * 3]; rgba[o + 1] = plte[p[0] * 3 + 1]; rgba[o + 2] = plte[p[0] * 3 + 2]; rgba[o + 3] = trns && p[0] < trns.length ? trns[p[0]] : 255;
    } else if (ihdr.colour === 4) { rgba[o] = rgba[o + 1] = rgba[o + 2] = p[0]; rgba[o + 3] = p[1]; }
    else rgba.set(p, o);
  }
  return { width: w, height: h, rgba };
}
