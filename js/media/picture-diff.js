/*
 * A frame against a reference picture, pixel for pixel (all four bytes of each, RGBA): the command line's
 * --expect-screenshot and the MCP server's compare_screenshot.
 *   pictureDiff(got, ref, { diff }) -> { differing, first: { x, y, expected, actual } | null, diff: RGBA | null }
 * got, ref: { width, height, rgba } of the same size. diff: also make a picture of the differences (each differing
 * pixel pure red, the rest the frame at a third of its brightness). Colours are "#RRGGBBAA".
 *   pictureCompare(frame, ref, { tolerance, diff }) -> the comparison both front ends report: { matches, differing,
 *   tolerance, width, height, first?, diff? (RGBA) }, or for a reference of another size { matches: false, width,
 *   height, tolerance, reference: { width, height }, note } (nothing to count)
 */
import { frameToRGBA } from '../video/frame.js';

export const TOLERANCE_MAX = 1 << 24;   // pixels a comparison may allow to differ (more than any frame has)
const hex2 = (b) => b.toString(16).toUpperCase().padStart(2, '0');
const colour = (b, o) => `#${hex2(b[o])}${hex2(b[o + 1])}${hex2(b[o + 2])}${hex2(b[o + 3])}`;

export function pictureCompare(frame, ref, { tolerance = 0, diff = false } = {}) {
  const width = frame.width, height = frame.height;
  if (ref.width !== width || ref.height !== height) {
    return { matches: false, width, height, tolerance, reference: { width: ref.width, height: ref.height }, note: `the frame is ${width}x${height}, the reference is ${ref.width}x${ref.height}` };
  }
  const p = frameToRGBA(frame), r = pictureDiff({ width, height, rgba: new Uint8Array(p.buffer, p.byteOffset, p.byteLength) }, ref, { diff });
  return Object.assign({ matches: r.differing <= tolerance, differing: r.differing, tolerance, width, height }, r.first ? { first: r.first } : {}, r.diff ? { diff: r.diff } : {});
}

export function pictureDiff(got, ref, { diff = false } = {}) {
  const w = got.width, h = got.height, a = got.rgba, b = ref.rgba;
  if (ref.width !== w || ref.height !== h) throw new Error(`pictureDiff: ${w}x${h} against ${ref.width}x${ref.height}`);
  const out = diff ? new Uint8Array(w * h * 4) : null;
  let differing = 0, first = null;
  for (let i = 0, o = 0; i < w * h; i++, o += 4) {
    const same = a[o] === b[o] && a[o + 1] === b[o + 1] && a[o + 2] === b[o + 2] && a[o + 3] === b[o + 3];
    if (!same) {
      differing++;
      if (!first) first = { x: i % w, y: Math.floor(i / w), expected: colour(b, o), actual: colour(a, o) };
    }
    if (out) {
      if (same) { out[o] = a[o] / 3; out[o + 1] = a[o + 1] / 3; out[o + 2] = a[o + 2] / 3; } else out[o] = 255;
      out[o + 3] = 255;
    }
  }
  return { differing, first, diff: out };
}
