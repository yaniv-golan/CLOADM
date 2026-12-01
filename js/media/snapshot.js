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
import { state, readAtMost } from '../util.js';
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
// ONE rule for a snapshot file's name, for writing one and for telling files apart alike: it ends .cloadm
// (SNAPSHOT_EXT) in any letter case (MID.CLOADM is one), as file systems that ignore case would have it
export const hasSnapshotName = (name) => String(name).toLowerCase().endsWith(SNAPSHOT_EXT);
// a name that is no snapshot's -> what to say (a name ending .cloadm-state, from before 0.4.3, is told to rename the
// file: its contents are the same), or null for a snapshot's name. Session.checkSnapshotSave, the command line's
// --save-snapshot and the MCP server's save_snapshot and restore_snapshot say it.
export const snapshotNameError = (path) => (hasSnapshotName(path) ? null : `path: a snapshot's name ends ${SNAPSHOT_EXT}, not ${JSON.stringify(path)}`
  + (/\.cloadm-state$/i.test(path) ? `: rename the file to end ${SNAPSHOT_EXT} (a .cloadm-state file's contents are unchanged)` : ''));
// may these bytes be a snapshot file? (cheap, a first sieve: holdsSnapshot looks inside, decodeSnapshot decides)
export const looksLikeSnapshot = (name, bytes) => hasSnapshotName(name) || snapshotContent(bytes) !== null;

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
const gunzipAtMost = (bytes, max, format = 'gzip') => readAtMost(new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format)), max);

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
