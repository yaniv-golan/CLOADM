/*
 * Snapshot files: a machine's snapshot (Machine.snapshot(), js/machines/machine.js) as
 * a file the user keeps, and back.
 *
 * The file is gzip-compressed UTF-8 JSON (RFC 1952, through the platform's CompressionStream; memory is
 * mostly zeroes and repeats, so a 64K machine's file is a few tens of kilobytes):
 *   { format: 'cloadm-state', version, machine, name, taken, config, roms: { socket: crc32 }, state }
 * `name` (the model's name) and `taken` (ISO 8601 time) are for people; everything else is the snapshot.
 * Byte arrays in `state` are base64 (state.toJSON in js/util.js). The machine's ROMs are never in a snapshot, only
 * their CRCs: whoever opens it needs the same ROMs, or none if it was taken on the stub firmware. A shared snapshot
 * (Session.shareFile) also has `share`: the cartridge and DOS images it names, and references in place of every
 * copy of ROM code in its memory (js/media/romrefs.js); a snapshot you keep has neither.
 * Uncompressed JSON is read too (a file someone unpacked to look inside). Files from pre-release builds, whose
 * format identifier was 'cloadm-snapshot' and whose layout differs, are recognised and refused with a message saying so.
 *
 * Browser-free: CompressionStream exists in browsers and in Node 18+.
 */
import { state, crc32 } from '../util.js';
import { SNAPSHOT_FORMAT, SNAPSHOT_OLDEST, SNAPSHOT_VERSION } from '../machines/machine.js';
import { profiles } from '../machines/profiles.js';

export const SNAPSHOT_EXT = '.cloadm';

export class SnapshotError extends Error {}

// the most a snapshot unpacks to: the largest machine's is about 1 MB of JSON (a CoCo 3 with 512K), disks a few
// MB more. Counted while it is decompressed, so a small file can't make the page allocate gigabytes.
export const SNAPSHOT_MAX_BYTES = 64 << 20;

const isGzip = (b) => b.length >= 2 && b[0] === 0x1F && b[1] === 0x8B;
const startsWith = (b, head) => b.length >= head.length && head.every((v, i) => b[i] === v);
const JSON_START = new TextEncoder().encode(`{"format":"${SNAPSHOT_FORMAT}"`);
const isJson = (b) => startsWith(b, JSON_START);
// what pre-release builds wrote (another layout, versions up to 19): recognised only to refuse it clearly
export const PRERELEASE_SNAPSHOT_FORMAT = 'cloadm-snapshot';
const PRERELEASE_START = new TextEncoder().encode(`{"format":"${PRERELEASE_SNAPSHOT_FORMAT}"`);
const isPrerelease = (b) => startsWith(b, PRERELEASE_START);

async function pipe(bytes, stream) {
  const out = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

// what a snapshot file's first bytes say it is, at once and without unpacking: 'json' (a snapshot's JSON), 'prerelease'
// (a pre-release build's), 'gzip' (packed: a snapshot, or any other gzip file, which holdsSnapshot tells apart) or null
export const snapshotContent = (bytes) => (isJson(bytes) ? 'json' : isPrerelease(bytes) ? 'prerelease' : isGzip(bytes) ? 'gzip' : null);
// may these bytes be a snapshot file? (cheap, a first sieve: holdsSnapshot looks inside, decodeSnapshot decides)
export const looksLikeSnapshot = (name, bytes) => name.toLowerCase().endsWith(SNAPSHOT_EXT) || snapshotContent(bytes) !== null;

// do these bytes hold a snapshot, by what they hold rather than their name? A snapshot's JSON (or a pre-release one),
// or gzip whose first unpacked bytes are that JSON's start. Only the start is unpacked. Any other gzip file (a .gz
// of something else) is not one, and nor is a file merely NAMED .cloadm (a script of steps is .cloadmscript).
export async function holdsSnapshot(bytes) {
  if (isJson(bytes) || isPrerelease(bytes)) return true;
  if (!isGzip(bytes)) return false;
  let head = new Uint8Array(0);
  try {
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    while (head.length < PRERELEASE_START.length) {
      const { done, value } = await reader.read();
      if (done) break;
      const both = new Uint8Array(head.length + value.length); both.set(head); both.set(value, head.length); head = both;
    }
    await reader.cancel();
  } catch (e) { /* damaged gzip: judged by what came out before the damage */ }
  return isJson(head) || isPrerelease(head);
}
// what the page says of a file named .cloadm that holds no snapshot
export const NOT_A_SNAPSHOT_TEXT = 'This file is named as a CLOADM snapshot (.cloadm) but does not hold one. (A command-line script of steps is a .cloadmscript file.)';

// snapshot (from Machine.snapshot()) -> file bytes; meta: { name, taken } for people reading the file, and program:
// the bundled program it is a moment of ('liza', '2048', 'minesweeper'; Session.momentProgram), written only when set
export async function encodeSnapshot(snap, { name, taken, program = null }) {
  const { format, version, machine, config, roms, state: s, share } = snap;
  const text = state.toJSON(Object.assign({ format, version, machine, name, taken }, program ? { program } : {}, { config, roms, state: s }, share ? { share } : {}));
  return pipe(new TextEncoder().encode(text), new CompressionStream('gzip'));
}

// gunzip (or another DecompressionStream format), stopping as soon as more than max bytes come out -> bytes, or null
// when there are more
async function gunzipAtMost(bytes, max, format = 'gzip') {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format)).getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > max) { await reader.cancel(); return null; }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const v of parts) { out.set(v, o); o += v.length; }
  return out;
}

// file bytes -> snapshot, with what is wrong in words a user can act on (SnapshotError); maxBytes: the most it
// may unpack to (SNAPSHOT_MAX_BYTES)
export async function decodeSnapshot(bytes, { maxBytes = SNAPSHOT_MAX_BYTES } = {}) {
  const limit = maxBytes >= 1048576 ? `${Math.round(maxBytes / 1048576)} MB` : `${maxBytes} bytes`;
  const tooBig = () => new SnapshotError(`This file unpacks to more than ${limit}, far more than any CLOADM snapshot: it is not one.`);
  let raw = bytes;
  if (isGzip(bytes)) {
    try { raw = await gunzipAtMost(bytes, maxBytes); }
    catch (e) { throw new SnapshotError('This file is compressed but damaged, or not a CLOADM snapshot.'); }
    if (!raw) throw tooBig();
  } else if (bytes.length > maxBytes) throw tooBig();
  if (isPrerelease(raw)) throw new SnapshotError('This snapshot was saved by a pre-release build of CLOADM, whose snapshots this version does not read.');
  if (!isJson(raw)) throw new SnapshotError('This file is not a CLOADM snapshot.');
  let snap;
  try { snap = state.fromJSON(new TextDecoder().decode(raw)); }
  catch (e) { throw new SnapshotError('This CLOADM snapshot is damaged (it ends early or was edited).'); }
  return checked(snap);
}

// what every snapshot read (a file or a link) must be, in words a user can act on -> snap
function checked(snap) {
  if (!snap || typeof snap !== 'object') throw new SnapshotError('This CLOADM snapshot is incomplete.');
  if (typeof snap.version !== 'number') throw new SnapshotError('This CLOADM snapshot has no format version.');
  if (snap.version > SNAPSHOT_VERSION) throw new SnapshotError(`This snapshot was saved by a newer CLOADM (format version ${snap.version}; this CLOADM reads version ${SNAPSHOT_VERSION}). Open it with a newer CLOADM: reload the page, or update the command-line tool or plugin.`);
  // (SNAPSHOT_OLDEST never rises: js/machines/machine.js. This is for a file damaged into a version below 1.)
  if (snap.version < SNAPSHOT_OLDEST) throw new SnapshotError(`This snapshot was saved by an older CLOADM (format version ${snap.version}), which this version no longer reads.`);
  if (!profiles[snap.machine]) throw new SnapshotError(`This snapshot is of a machine this CLOADM doesn't have (${snap.machine}).`);
  if (!snap.config || typeof snap.config !== 'object' || !snap.roms || typeof snap.roms !== 'object' || !snap.state || typeof snap.state !== 'object') {
    throw new SnapshotError('This CLOADM snapshot is incomplete.');
  }
  return snap;
}

// ---------------- the long link (#z=) ----------------
// FROZEN since 0.3.0 (AGENTS.md, "Formats are frozen"; docs/automation.md, "Share links"): byte 0 says what the link
// holds and in which layout. 1 = a moment (this layout), 2 = a BASIC program (PROGRAM_LINK_VERSION, below), 3 = a LIZA
// postcard (POSTCARD_LINK_VERSION), 4 = a program's source (SOURCE_LINK_VERSION), 5 = a program file (FILE_LINK_VERSION;
// long links only, never sealed), 6 to 31 reserved for later layouts,
// which a page refuses as "made by a newer CLOADM". A decoder for a byte 0 that was ever
// written is never dropped; a changed layout takes a new byte 0, with its own decoder beside the old one.
// The moment a long link carries (Session.snapshotLink writes '#z=' + base64url of these bytes):
//   byte 0      the link format's version, LONG_LINK_VERSION (1); 2 is the BASIC program link (PROGRAM_LINK_VERSION, below),
//               3 the LIZA postcard, 4 a program's source, 5 a program file; 6 to 31 are kept for later versions, which a page says are newer
//   bytes 1...  deflate-raw (RFC 1951, no header or checksum) of the container:
//     u32 little-endian J, the length of the skeleton
//     J bytes     the skeleton: UTF-8 JSON of the snapshot { format, version, machine, name, taken, program?, config, roms,
//                 state, share? } as encodeSnapshot writes it, except that each typed array is { "$bin": its type, "o": offset,
//                 "n": byte length } (non-finite numbers stay { "$num": "Infinity" }, as in files)
//     the rest    the typed arrays' bytes, each at its offset from the end of the skeleton, in the byte order of the
//                 platform (little-endian, as files' base64 is)
// The rendered picture (state.frame) is left out (null): it is about half of what is left after compression, and the
// machine draws it again on the next frame (Machine.loadState clears it). Saved files keep it. A link is about half
// the length of the older form (base64url of the gzip file) that pre-release builds wrote, which pages no longer read.
export const LONG_LINK_VERSION = 1;
const TYPED_NAMES = new Set(['Uint8Array', 'Int8Array', 'Uint16Array', 'Int16Array', 'Uint32Array', 'Int32Array', 'Float32Array', 'Float64Array']);

// snapshot (as for encodeSnapshot) -> the link's bytes
export async function encodeLongLink(snap, { name, taken, program = null }) {
  const { format, version, machine, config, roms, state: s, share } = snap;
  const value = Object.assign({ format, version, machine, name, taken }, program ? { program } : {}, { config, roms, state: Object.assign({}, s, { frame: null }) }, share ? { share } : {});
  const parts = [];
  let at = 0;
  const skeleton = new TextEncoder().encode(JSON.stringify(value, function (k, v) {
    const raw = this[k];
    if (ArrayBuffer.isView(raw)) {
      const bytes = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
      parts.push(bytes);
      const mark = { $bin: raw.constructor.name, o: at, n: bytes.length };
      at += bytes.length;
      return mark;
    }
    if (typeof raw === 'number' && !Number.isFinite(raw)) return { $num: String(raw) };
    return v;
  }));
  const box = new Uint8Array(4 + skeleton.length + at);
  new DataView(box.buffer).setUint32(0, skeleton.length, true);
  box.set(skeleton, 4);
  let o = 4 + skeleton.length;
  for (const p of parts) { box.set(p, o); o += p.length; }
  const packed = await pipe(box, new CompressionStream('deflate-raw'));
  const out = new Uint8Array(1 + packed.length);
  out[0] = LONG_LINK_VERSION;
  out.set(packed, 1);
  return out;
}

// the link's bytes -> snapshot (its state.frame null: Machine.loadState clears the picture), SnapshotError when they
// are not one this page reads; maxBytes: the most the container may unpack to
export async function decodeLongLink(bytes, { maxBytes = SNAPSHOT_MAX_BYTES } = {}) {
  const damaged = () => new SnapshotError('This link\'s snapshot is damaged: it was cut short or changed on the way.');
  if (!bytes || bytes.length < 2) throw damaged();
  // a version byte a little past ours is a newer CLOADM's; anything else is not a link this page wrote
  if (bytes[0] === PROGRAM_LINK_VERSION) throw new SnapshotError('This link holds a BASIC program, not a moment.');
  if (bytes[0] === POSTCARD_LINK_VERSION) throw new SnapshotError('This link holds a postcard from LIZA, not a moment.');
  if (bytes[0] === SOURCE_LINK_VERSION) throw new SnapshotError('This link holds a program\'s source, not a moment.');
  if (bytes[0] === FILE_LINK_VERSION) throw new SnapshotError('This link holds a program file, not a moment.');
  if (bytes[0] > LONG_LINK_VERSION && bytes[0] < 32) throw new SnapshotError(`This link was made by a newer CLOADM (link format ${bytes[0]}; this page reads ${LONG_LINK_VERSION}). Reload the page to update it.`);
  if (bytes[0] !== LONG_LINK_VERSION) throw damaged();
  let box;
  try { box = await gunzipAtMost(bytes.subarray(1), maxBytes, 'deflate-raw'); } catch (e) { throw damaged(); }
  if (!box) throw new SnapshotError('This link\'s snapshot unpacks to far more than any CLOADM snapshot: it is not one.');
  if (box.length < 4) throw damaged();
  const j = new DataView(box.buffer, box.byteOffset, box.byteLength).getUint32(0, true);
  if (4 + j > box.length) throw damaged();
  const base = 4 + j, end = box.length;
  let snap;
  try {
    snap = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(box.subarray(4, base)), (k, v) => {
      if (v && typeof v === 'object' && typeof v.$bin === 'string') {
        if (!TYPED_NAMES.has(v.$bin) || !Number.isInteger(v.o) || !Number.isInteger(v.n) || v.o < 0 || v.n < 0 || base + v.o + v.n > end) throw new Error('bad array');
        const T = globalThis[v.$bin];
        if (v.n % T.BYTES_PER_ELEMENT) throw new Error('bad array');
        const copy = box.slice(base + v.o, base + v.o + v.n);
        return new T(copy.buffer, 0, v.n / T.BYTES_PER_ELEMENT);
      }
      if (v && typeof v === 'object' && typeof v.$num === 'string') return Number(v.$num);
      return v;
    });
  } catch (e) { throw damaged(); }
  if (!snap || snap.format !== SNAPSHOT_FORMAT) throw damaged();
  return checked(snap);
}

// ---------------- the BASIC program link (#z=, and a short link's sealed bytes) ----------------
// "Share your program" (js/ui/share.js): only the program's text, as LIST shows it, and the machine to run it on. No
// memory, no picture, no ROM byte. The same bytes travel in a long link (Session.programLink writes '#z=' + their
// base64url) and, sealed, in a short link (Session.programShortLink; its moment is these bytes, not a .cloadm file):
//   byte 0      PROGRAM_LINK_VERSION (2): the payload kind and its version, in the long link's version byte, so a page
//               that reads only moments (byte 0 = 1) says the link is from a newer CLOADM rather than misreading it
//   bytes 1...  deflate-raw (RFC 1951) of UTF-8 JSON { format: 'cloadm-basic', version: 1, machine, config, text }
//               machine: a profile id (js/machines/profiles.js); config: its options, as a share link's (Session
//               .shareUrl); text: the program, one "NUMBER TEXT" line per program line, joined with "\n", only
//               characters $20-$7E (js/media/basic.js parseProgram takes it as it is)
//               version 2 (0.4.3) is version 1 with two optional keys: source, where the program is from (1 to
//               PROGRAM_SOURCE_MAX characters, only $20-$7E: isProgramSource), and typeIn (a boolean: true opens it as a
//               type-in, typed in line by line: js/typein-share.js). A link is written as version 2 only when it has either;
//               a plain one stays version 1, which every page reads (a page that reads only 1 says a 2 is newer)
// A later change to the JSON raises its version (a page refuses a version it doesn't know, saying it is newer); a
// change to the bytes around it takes a new byte 0.
export const PROGRAM_LINK_VERSION = 2;
export const PROGRAM_FORMAT = 'cloadm-basic';
export const PROGRAM_FORMAT_VERSION = 2;
export const PROGRAM_TEXT_MAX = 65536;   // characters (js/claude/basicload.js BASIC_PROGRAM_TEXT_MAX: load_basic's limit)
export const PROGRAM_SOURCE_MAX = 80;    // characters of a program's source ("Where it's from")
// where a program is from, as a link may carry it: 1 to PROGRAM_SOURCE_MAX characters, each $20-$7E
// what an API caller is told about a source over the limit (the Share screen's field never lets one through: maxlength)
export const sourceTooLong = (n) => `The source is too long: at most ${PROGRAM_SOURCE_MAX} characters (this one has ${n}).`;
export const isProgramSource = (v) => typeof v === 'string' && v.length >= 1 && v.length <= PROGRAM_SOURCE_MAX && /^[\x20-\x7E]+$/.test(v);

// { machine, config, text, source?, typeIn? } -> the link's bytes: version 1 when it has neither source nor typeIn,
// version 2 (with them) otherwise
export async function encodeProgramLink({ machine, config = {}, text, source = null, typeIn = false }) {
  if (source != null && typeof source === 'string' && source.length > PROGRAM_SOURCE_MAX) throw new SnapshotError(sourceTooLong(source.length));
  if (source != null && !isProgramSource(source)) throw new SnapshotError('The source can only use plain letters, digits and punctuation.');
  const extra = Object.assign({}, source != null ? { source } : {}, typeIn ? { typeIn: true } : {});
  const json = JSON.stringify(Object.assign({ format: PROGRAM_FORMAT, version: Object.keys(extra).length ? 2 : 1, machine, config, text }, extra));
  const packed = await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw'));
  const out = new Uint8Array(1 + packed.length);
  out[0] = PROGRAM_LINK_VERSION;
  out.set(packed, 1);
  return out;
}
// is this the BASIC program link's payload (byte 0)?
export const isProgramLink = (bytes) => !!bytes && bytes.length > 1 && bytes[0] === PROGRAM_LINK_VERSION;
// the link's bytes -> { machine, config, text, source (null when none), typeIn }; SnapshotError when they are not one
// this page reads
export async function decodeProgramLink(bytes) {
  const damaged = () => new SnapshotError('This link\'s program is damaged: it was cut short or changed on the way.');
  if (!isProgramLink(bytes)) throw damaged();
  let box, v;
  // (a program's text is at most PROGRAM_TEXT_MAX characters: its JSON a little more)
  try { box = await gunzipAtMost(bytes.subarray(1), PROGRAM_TEXT_MAX * 2 + 4096, 'deflate-raw'); } catch (e) { throw damaged(); }
  if (!box) throw damaged();
  try { v = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(box)); } catch (e) { throw damaged(); }
  if (!v || v.format !== PROGRAM_FORMAT || typeof v.version !== 'number') throw damaged();
  if (v.version > PROGRAM_FORMAT_VERSION) throw new SnapshotError(`This program link was made by a newer CLOADM (program format ${v.version}; this page reads ${PROGRAM_FORMAT_VERSION}). Reload the page to update it.`);
  if (!(v.version === 1 || v.version === 2) || typeof v.machine !== 'string' || typeof v.text !== 'string' || !v.config || typeof v.config !== 'object' || Array.isArray(v.config)
    || v.text.length > PROGRAM_TEXT_MAX || /[^\x20-\x7E\n]/.test(v.text)) throw damaged();
  // version 1 has neither key; version 2 has either or both, each as written (a 2 with neither is not one we write)
  const hasSource = Object.hasOwn(v, 'source'), hasTypeIn = Object.hasOwn(v, 'typeIn');
  if (v.version === 1 && (hasSource || hasTypeIn)) throw damaged();
  if (v.version === 2 && (!(hasSource || hasTypeIn) || (hasSource && !isProgramSource(v.source)) || (hasTypeIn && typeof v.typeIn !== 'boolean'))) throw damaged();
  return { machine: v.machine, config: v.config, text: v.text, source: hasSource ? v.source : null, typeIn: v.typeIn === true };
}

// the payload links share one shape: byte 0 (the kind, in the long link's version byte), then deflate-raw of UTF-8 JSON
async function encodeJsonLink(byte0, value) {
  const packed = await pipe(new TextEncoder().encode(JSON.stringify(value)), new CompressionStream('deflate-raw'));
  const out = new Uint8Array(1 + packed.length);
  out[0] = byte0;
  out.set(packed, 1);
  return out;
}
// bytes -> the JSON value, or null when they don't unpack to JSON of at most max bytes
async function decodeJsonLink(bytes, max) {
  let box;
  try { box = await gunzipAtMost(bytes.subarray(1), max, 'deflate-raw'); } catch (e) { return null; }
  if (!box) return null;
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(box)); } catch (e) { return null; }
}

// ---------------- the LIZA postcard (#z=, and a short link's sealed bytes) ----------------
// "Send it as a postcard" (js/ui/share.js): a chat with LIZA as the lines the person typed, and nothing else. LIZA is
// deterministic (its rotation of replies is in its own RAM, which a fresh start resets), so whoever opens it starts LIZA
// afresh and types the same lines: they see the same answers. No memory, no picture, no ROM byte.
//   byte 0      POSTCARD_LINK_VERSION (3)
//   bytes 1...  deflate-raw (RFC 1951) of UTF-8 JSON { format: 'cloadm-liza', version: 1, machine, lines }
//               machine: a profile id; lines: 1 to POSTCARD_LINES strings, each as LIZA's READLN keeps a line (upper
//               case: $20-$60 and $7B-$7E, at most POSTCARD_LINE_MAX characters; isPostcardLine)
export const POSTCARD_LINK_VERSION = 3;
export const POSTCARD_FORMAT = 'cloadm-liza';
export const POSTCARD_FORMAT_VERSION = 1;
export const POSTCARD_LINES = 20;
export const POSTCARD_LINE_MAX = 60;   // examples/liza.asm MAXIN
// a line as READLN keeps it: printable, its lower case made upper (so none of $61-$7A), MAXIN at most
export const isPostcardLine = (line) => typeof line === 'string' && line.length <= POSTCARD_LINE_MAX && /^[\x20-\x60\x7B-\x7E]*$/.test(line);
export const isPostcardLink = (bytes) => !!bytes && bytes.length > 1 && bytes[0] === POSTCARD_LINK_VERSION;
// { machine, lines } -> the link's bytes
export async function encodePostcardLink({ machine, lines }) {
  if (!Array.isArray(lines) || !lines.length || lines.length > POSTCARD_LINES || !lines.every(isPostcardLine)) throw new SnapshotError('A postcard holds 1 to 20 of LIZA\'s lines.');
  return encodeJsonLink(POSTCARD_LINK_VERSION, { format: POSTCARD_FORMAT, version: POSTCARD_FORMAT_VERSION, machine, lines });
}
// the link's bytes -> { machine, lines }; SnapshotError when they are not one this page reads
export async function decodePostcardLink(bytes) {
  const damaged = () => new SnapshotError('This postcard is damaged: it was cut short or changed on the way.');
  if (!isPostcardLink(bytes)) throw damaged();
  const v = await decodeJsonLink(bytes, 16384);
  if (!v || v.format !== POSTCARD_FORMAT || typeof v.version !== 'number') throw damaged();
  if (v.version > POSTCARD_FORMAT_VERSION) throw new SnapshotError(`This postcard was made by a newer CLOADM (postcard format ${v.version}; this page reads ${POSTCARD_FORMAT_VERSION}). Reload the page to update it.`);
  if (v.version !== POSTCARD_FORMAT_VERSION || typeof v.machine !== 'string' || !Array.isArray(v.lines) || !v.lines.length || v.lines.length > POSTCARD_LINES
    || !v.lines.every(isPostcardLine)) throw damaged();
  return { machine: v.machine, lines: v.lines.slice() };
}

// ---------------- a program's source (#z=, and a short link's sealed bytes) ----------------
// "Share your program and its source" (the Assembler's Share…): the assembly source and the machine to build it on.
// NO built program travels: whoever opens it assembles the source themselves, and `crc` says what it must build to
// (sourceCrc of the segments and the start address); a source that builds to anything else is not run.
//   byte 0      SOURCE_LINK_VERSION (4)
//   bytes 1...  deflate-raw (RFC 1951) of UTF-8 JSON { format: 'cloadm-asm', version: 1, machine, config, name, source, crc }
//               machine: a profile id; config: its options, as a share link's; name: the source's file name (1 to 64
//               characters, no / or \); source: the text, at most SOURCE_LINK_MAX bytes of UTF-8; crc: sourceCrc, an
//               unsigned 32-bit number
export const SOURCE_LINK_VERSION = 4;
export const SOURCE_FORMAT = 'cloadm-asm';
export const SOURCE_FORMAT_VERSION = 1;
export const SOURCE_LINK_MAX = 65536;   // bytes of UTF-8
export const SOURCE_NAME_MAX = 64;
// The CRC-32 (js/util.js crc32) of what a source builds to: for each segment in order its address and its length
// (16 bits each, big-endian) then its bytes; last the start address (16 bits, big-endian) and a 1, or FF FF 0 for a
// program with none.
export function sourceCrc(segments, exec) {
  const parts = [];
  for (const sg of segments) {
    const n = sg.data.length;
    parts.push(sg.addr >> 8 & 0xFF, sg.addr & 0xFF, n >> 8 & 0xFF, n & 0xFF, ...sg.data);
  }
  const has = Number.isInteger(exec);
  parts.push(has ? exec >> 8 & 0xFF : 0xFF, has ? exec & 0xFF : 0xFF, has ? 1 : 0);
  return parseInt(crc32(Uint8Array.from(parts)), 16);   // (crc32 gives 8 hex digits)
}
export const isSourceLink = (bytes) => !!bytes && bytes.length > 1 && bytes[0] === SOURCE_LINK_VERSION;
const sourceName = (n) => typeof n === 'string' && n.length >= 1 && n.length <= SOURCE_NAME_MAX && !/[/\\\x00-\x1F]/.test(n);
const utf8Length = (t) => new TextEncoder().encode(t).length;
// { machine, config, name, source, crc } -> the link's bytes
export async function encodeSourceLink({ machine, config = {}, name, source, crc }) {
  if (typeof source !== 'string' || utf8Length(source) > SOURCE_LINK_MAX) throw new SnapshotError(`A source to share is at most ${SOURCE_LINK_MAX / 1024} KB.`);
  if (!sourceName(name) || !Number.isInteger(crc) || crc < 0 || crc > 0xFFFFFFFF) throw new SnapshotError('A source to share needs its name and what it builds to.');
  return encodeJsonLink(SOURCE_LINK_VERSION, { format: SOURCE_FORMAT, version: SOURCE_FORMAT_VERSION, machine, config, name, source, crc });
}
// the link's bytes -> { machine, config, name, source, crc }; SnapshotError when they are not one this page reads
export async function decodeSourceLink(bytes) {
  const damaged = () => new SnapshotError('This link\'s source is damaged: it was cut short or changed on the way.');
  if (!isSourceLink(bytes)) throw damaged();
  const v = await decodeJsonLink(bytes, SOURCE_LINK_MAX * 2 + 4096);
  if (!v || v.format !== SOURCE_FORMAT || typeof v.version !== 'number') throw damaged();
  if (v.version > SOURCE_FORMAT_VERSION) throw new SnapshotError(`This source link was made by a newer CLOADM (source format ${v.version}; this page reads ${SOURCE_FORMAT_VERSION}). Reload the page to update it.`);
  if (v.version !== SOURCE_FORMAT_VERSION || typeof v.machine !== 'string' || !v.config || typeof v.config !== 'object' || Array.isArray(v.config) || !sourceName(v.name)
    || typeof v.source !== 'string' || utf8Length(v.source) > SOURCE_LINK_MAX || !Number.isInteger(v.crc) || v.crc < 0 || v.crc > 0xFFFFFFFF) throw damaged();
  return { machine: v.machine, config: v.config, name: v.name, source: v.source, crc: v.crc };
}

// ---------------- a program file (#z= only: never a short link) ----------------
// "Share your program file" (js/ui/share.js; js/file-share.js): the tape, disk, binary or cartridge image the person
// loaded from their own device, the file itself, and the machine and BASIC to open it on. Only ever a LONG link: the
// file lives in the link's fragment, which browsers never send to a server, and it is never sealed or uploaded
// (js/media/link-crypto.js SEALED_KIND has no 5, and sealMoment refuses it).
//   byte 0      FILE_LINK_VERSION (5)
//   bytes 1...  deflate-raw (RFC 1951) of the container, at most FILE_LINK_MAX bytes (a larger one is never written):
//     u32 little-endian J, the length of the header
//     J bytes     the header: UTF-8 JSON { format: 'cloadm-file', version: 1, machine, config, basic, name, type, autorun }
//                 machine: a profile id; config: its options, as a share link's; basic: what the file runs on, 'builtin'
//                 (CLOADM's built-in firmware, no ROMs), 'microsoft' (the machine's own BASIC: the recipient's ROMs) or
//                 'cloadm' (RESERVED for CLOADM's own clean-room BASIC, which a later version adds: this page writes
//                 only the first two, and says a link naming 'cloadm' needs a newer CLOADM); name: the file's name (1 to
//                 64 characters, no / or \ or control characters); type: 'cas' | 'bin' | 'vdk' | 'dsk' | 'ccc' | 'rom';
//                 autorun: whether it starts when the link opens
//     the rest    the file's bytes, exactly as they were loaded (at least one)
// Version 1 readers ignore header keys they don't know (decodeFileLink reads only the ones above). A change that older
// pages must not silently ignore raises `version` (a page refuses a version it doesn't know, saying it is newer); a
// change to the bytes around it takes a new byte 0.
export const FILE_LINK_VERSION = 5;
export const FILE_FORMAT = 'cloadm-file';
export const FILE_FORMAT_VERSION = 1;
export const FILE_LINK_MAX = 65536;            // bytes of packed payload (after byte 0): about 87,000 link characters
export const FILE_UNPACK_MAX = 2 * 1024 * 1024; // what a container may unpack to (the largest disk image is 737,280 bytes)
export const FILE_TYPES = Object.freeze(['cas', 'bin', 'vdk', 'dsk', 'ccc', 'rom']);
export const FILE_BASICS = Object.freeze(['builtin', 'microsoft', 'cloadm']);   // 'cloadm' reserved: read as "newer"
export const FILE_BASICS_WRITTEN = Object.freeze(['builtin', 'microsoft']);
export const FILE_NAME_MAX = 64;
export const FILE_DAMAGED = 'This link\'s program file is damaged: it was cut short or changed on the way.';
export const isFileLink = (bytes) => !!bytes && bytes.length > 1 && bytes[0] === FILE_LINK_VERSION;
const fileName = (n) => typeof n === 'string' && n.length >= 1 && n.length <= FILE_NAME_MAX && !/[/\\\x00-\x1F\x7F]/.test(n);
// the header's fields as this page writes them: SnapshotError when one is not
function checkedFileHeader({ machine, config = {}, basic, name, type, autorun }) {
  if (typeof machine !== 'string' || !config || typeof config !== 'object' || Array.isArray(config) || !FILE_BASICS_WRITTEN.includes(basic)
    || !fileName(name) || !FILE_TYPES.includes(type) || typeof autorun !== 'boolean') throw new SnapshotError('A program file to share needs its machine, BASIC, name, type and whether it starts.');
  return { format: FILE_FORMAT, version: FILE_FORMAT_VERSION, machine, config, basic, name, type, autorun };
}
// { machine, config, basic, name, type, autorun, bytes } -> the link's bytes, whatever their size (the Share sheet says how
// long a link it would make); encodeFileLink is the one that refuses one over FILE_LINK_MAX
export async function packFileLink(file) {
  const header = new TextEncoder().encode(JSON.stringify(checkedFileHeader(file)));
  const data = file.bytes;
  if (!(data instanceof Uint8Array) || !data.length) throw new SnapshotError('A program file to share needs its bytes.');
  const box = new Uint8Array(4 + header.length + data.length);
  new DataView(box.buffer).setUint32(0, header.length, true);
  box.set(header, 4);
  box.set(data, 4 + header.length);
  const packed = await pipe(box, new CompressionStream('deflate-raw'));
  const out = new Uint8Array(1 + packed.length);
  out[0] = FILE_LINK_VERSION;
  out.set(packed, 1);
  return out;
}
// is a link of these bytes over the cap?
export const fileLinkTooBig = (bytes) => bytes.length - 1 > FILE_LINK_MAX;
// { machine, config, basic, name, type, autorun, bytes } -> the link's bytes; SnapshotError when they are over the cap
export async function encodeFileLink(file) {
  const out = await packFileLink(file);
  if (fileLinkTooBig(out)) throw new SnapshotError(`This file makes a link over ${FILE_LINK_MAX / 1024} KB packed: share the file itself instead.`);
  return out;
}
// the link's bytes -> { machine, config, basic, name, type, autorun, bytes }; SnapshotError when they are not one this
// page reads: FILE_DAMAGED, or "made by a newer CLOADM" (a header version past ours, or a BASIC this page doesn't have)
export async function decodeFileLink(bytes) {
  const damaged = () => new SnapshotError(FILE_DAMAGED);
  if (!isFileLink(bytes) || fileLinkTooBig(bytes)) throw damaged();
  let box;
  try { box = await gunzipAtMost(bytes.subarray(1), FILE_UNPACK_MAX, 'deflate-raw'); } catch (e) { throw damaged(); }
  if (!box || box.length < 4) throw damaged();
  const j = new DataView(box.buffer, box.byteOffset, box.byteLength).getUint32(0, true);
  if (4 + j >= box.length) throw damaged();   // (at least one byte of file after the header)
  let v;
  try { v = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(box.subarray(4, 4 + j))); } catch (e) { throw damaged(); }
  if (!v || typeof v !== 'object' || v.format !== FILE_FORMAT || typeof v.version !== 'number') throw damaged();
  if (v.version > FILE_FORMAT_VERSION) throw new SnapshotError(`This program file link was made by a newer CLOADM (file format ${v.version}; this page reads ${FILE_FORMAT_VERSION}). Reload the page to update it.`);
  if (v.version !== FILE_FORMAT_VERSION) throw damaged();
  if (v.basic === 'cloadm') throw new SnapshotError('This program file link needs a newer CLOADM: it runs on CLOADM\'s own BASIC, which this page doesn\'t have yet. Reload the page to update it.');
  if (typeof v.machine !== 'string' || !v.config || typeof v.config !== 'object' || Array.isArray(v.config) || !FILE_BASICS_WRITTEN.includes(v.basic)
    || !fileName(v.name) || !FILE_TYPES.includes(v.type) || typeof v.autorun !== 'boolean') throw damaged();
  return { machine: v.machine, config: v.config, basic: v.basic, name: v.name, type: v.type, autorun: v.autorun, bytes: box.slice(4 + j) };
}
