/*
 * The share link (0.4.3): ONE format for everything a CLOADM link carries, a moment or a program from the start, long
 * (in the page's fragment, #z=) or short (sealed, js/media/link-crypto.js sealLink). Browser-free.
 *
 * Every share link the page, the command line and the MCP server make or read is one of these (js/link-tools.js); the formats before
 * 0.4.3 (byte 0 = 1-5, sealed version 1) were retired before 0.4.3 was released and are only recognised, to say so.
 * docs/automation.md, "Link format (0.4.3)" and "Share links".
 *
 * The link's bytes:
 *   byte 0     LINK_FORMAT (6): this container. 1-5 were the links before 0.4.3 (recognised only to say so: LINK_OLD_TEXT);
 *              7-31 are kept for later containers (a page says "made by a newer CLOADM"); anything else is damaged
 *   bytes 1-4  u32 LE, the packed length P (the bytes after byte 8), at most LINK_MAX
 *   bytes 5-8  u32 LE, the CRC-32 (ISO-HDLC, js/util.js crc32) of those P bytes
 *              Both are checked BEFORE anything is inflated. A link with fewer bytes than 9 + P was CUT SHORT (an app
 *              in between truncated it: iOS cuts a URL opened from another app to 2,047 characters, with no error):
 *              it is refused as LinkError 'truncated', LINK_CUT_TEXT, naming how many characters arrived and (once
 *              bytes 1-4 are there) how many were sent. A link that arrives as text goes through decodeLinkText
 *              More bytes than that, or a CRC that doesn't match, is a corrupted link: 'damaged'
 *   bytes 9…   deflate-raw (RFC 1951) of the container, unpacking to at most UNPACK_MAX (counted while it inflates, so
 *              a small link can't make the page allocate gigabytes):
 *     u32 LE   H, the header's length (at most HEADER_MAX)
 *     H bytes  the header: UTF-8 JSON (below)
 *     blobs    byte strings, end to end; header.blobs gives their lengths, which add up to exactly the rest
 *
 * The header, version v = LINK_V (1). STRICT: an unknown key, a missing one, a wrong type or a value outside its list
 * is a damaged link, so a page never half-applies one; a v above the page's is "made by a newer CLOADM". Any addition
 * therefore raises v (with its reader beside the old ones).
 *   { v, machine,                        a profile id (js/machines/profiles.js)
 *     config,                            the model's own options, each with one of its values (never mameCompat);
 *                                        an option left out is the model's default
 *     firmware,                          'roms' (the model's own, the recipient's) | 'builtin' (CLOADM's own firmware);
 *                                        'cloadm' is reserved for CLOADM's own BASIC and read as "newer"
 *     about?: { title?, description?, credit?, notes? }   printable ASCII ($20-$7E), at most 60 / 280 / 80 / 280
 *                                        characters: what it is called, what it is, where it is from, what to expect
 *     hints?: { display?: { view?, phase? }, input?: { stick?, fire?, keys? }, fastLoad? }
 *                                        view 'crt' | 'sharp', phase 1 | 2, stick 'right' | 'left', fire boolean,
 *                                        keys 'positional' | 'translated', fastLoad boolean; for the visit only
 *     open: { start: … } | { moment: … },
 *     blobs: [ length, … ] }
 *   start: { program, files, dos, cart, steps, type, build }   (every key, null or [] when unused)
 *     program  null | 'liza' (a program the page bundles: never a URL)
 *     files    0 to LINK_FILES_MAX of { name, type, data: {"$b": i}, put, drive? }
 *              type cas | bin | vdk | dsk | ccc | rom | bas | asm, and where it goes (LINK_PUT_FOR): a tape in the deck, a
 *              disk in drive 0-3 (drive given only then), a cartridge in the port, a binary in memory, a BASIC
 *              listing as the program, a source in the Assembler
 *     dos      null | 'dragondos' | 'deltados' | 'rsdos'
 *     cart     null | { board: 'auto' | 'pak' | 'banked' | 'gmc' | 'orch90' }: exactly when a cartridge file is there.
 *              Never beside a DOS in v1: the DOS's controller is in the cartridge port, and both at once need a
 *              Multi-Pak, which a later v adds
 *     steps    0 to LINK_STEPS_MAX commands from the step grammar (checkLinkStep), TYPED INTO BASIC on Run: so only
 *              with firmware 'roms'. On 'builtin' (no BASIC to type into) there are none: Run starts the placed
 *              program itself (a binary or a tape's at its start address, a cartridge from its port: "Run starts it")
 *     type     null | { lines, into: 'basic' | 'liza' }: a type-in (numbered program lines) or a LIZA postcard
 *     build    null | { crc }: the asm file builds to this sourceCrc, or is not run
 *   moment: { snapshot, program }
 *     snapshot { format, version, machine, config, roms, state, share? } (js/machines/machine.js snapshot()), its byte
 *              arrays as {"$b": i, "as": "Uint16Array"} ("as" left out for a Uint8Array) and non-finite numbers as
 *              {"$num": "Infinity"}, the only two markers, allowed only inside it; its picture (state.frame) null
 *     program  null | the bundled program it is a moment of: LINK_MOMENT_PROGRAMS
 * The combination rules are in checkStart. Every blob is used exactly once.
 *
 * In memory (encodeLink's argument, decodeLink's result) a link is the header without `blobs`, with each {"$b"} in
 * place as the bytes themselves (a Uint8Array, or the snapshot's typed array).
 *
 * The link card (cardFromLink / linkFromCard) is the readable form: card.json is the header without `blobs`, each
 * file's data replaced by its file name and the moment's snapshot by "moment.cloadm" (a snapshot file,
 * js/media/snapshot.js), next to those files.
 */
import { SNAPSHOT_FORMAT, SNAPSHOT_OLDEST, SNAPSHOT_VERSION } from '../machines/machine.js';
import { profiles } from '../machines/profiles.js';
import { encodeSnapshot, decodeSnapshot } from './snapshot.js';
import { sealLink, openLink, SEAL_OVERHEAD } from './link-crypto.js';
import { crc32, fromBase64Url } from '../util.js';
import { diskProgramOf } from './dos.js';

export const LINK_FORMAT = 6;
export const LINK_V = 1;
export const LINK_MAX = 512 * 1024;              // packed bytes after byte 0: about 700,000 characters of link
export const UNPACK_MAX = 8 * 1024 * 1024;       // what a container may unpack to
export const HEADER_MAX = 16 * 1024;
export const LINK_SEALED_MAX = 64 * 1024;             // a short link's sealed object (shortlink/worker.js MAX_SEALED)
export const LINK_HEAD = 9;                      // byte 0, the packed length, the CRC-32
export const LINK_SHORT_MAX = LINK_SEALED_MAX - SEAL_OVERHEAD - LINK_HEAD;   // packed bytes, so that the sealed object fits
export const LINK_FILES_MAX = 6, LINK_STEPS_MAX = 6, LINK_STEP_MAX = 64;
export const LINK_TITLE_MAX = 60, LINK_DESCRIPTION_MAX = 280, LINK_CREDIT_MAX = 80, LINK_NOTES_MAX = 280;
export const LINK_LISTING_MAX = 65536, LINK_SOURCE_MAX = 65536;      // a BASIC listing's characters, a source's bytes of UTF-8
export const LINK_POSTCARD_MAX = 20;                  // a postcard's lines (each isPostcardLine)
export const LINK_FILE_NAME_MAX = 64;
export const LINK_FILE_TYPES = Object.freeze(['cas', 'bin', 'vdk', 'dsk', 'ccc', 'rom', 'bas', 'asm']);
export const LINK_PUT_FOR = Object.freeze({ cas: 'deck', bin: 'memory', vdk: 'drive', dsk: 'drive', ccc: 'cart', rom: 'cart', bas: 'program', asm: 'assembler' });
// the largest file of each type: a disk is at most 80 tracks, two sides (737,280 bytes) and its image's header
export const LINK_TYPE_MAX = Object.freeze({ cas: 1024 * 1024, bin: 0x20000, vdk: 737280 + 256, dsk: 737280 + 256, ccc: 0x20000, rom: 0x20000, bas: LINK_LISTING_MAX, asm: LINK_SOURCE_MAX });
export const LINK_DOSES = Object.freeze({ dragondos: 'dragon', deltados: 'dragon', rsdos: 'coco' });
export const LINK_CART_BOARDS = Object.freeze(['auto', 'pak', 'banked', 'gmc', 'orch90']);
export const LINK_START_PROGRAMS = Object.freeze(['liza']);
// the bundled programs a moment may be of (Session.momentProgramId: LIZA and the games, the cards whose catalog.id these
// are; tests/link-format.test.js checks the two agree)
export const LINK_MOMENT_PROGRAMS = Object.freeze(['liza', '2048', 'minesweeper']);
// the short link's label (js/media/link-crypto.js): what the server's preview names, and what the page checks
// against the content (labelOf)
export const LINK_LABEL = Object.freeze({ moment: 1, basic: 2, postcard: 3, source: 4, files: 5 });
const TYPED_NAMES = new Set(['Uint8Array', 'Int8Array', 'Uint16Array', 'Int16Array', 'Uint32Array', 'Int32Array', 'Float32Array', 'Float64Array']);

export const LINK_OLD_TEXT = 'This link was made by an older CLOADM, before 0.4.3, and doesn\'t open any more. Ask the sender for a new one.';
export const LINK_DAMAGED_TEXT = 'This link is damaged: it was changed on the way.';
// a long link that arrived shorter than it was sent (in characters of its #z= text: base64url, 4 per 3 bytes)
export const linkChars = (bytes) => Math.ceil(bytes * 4 / 3);
// the length from which a long link is at risk of being cut on the way (iOS cuts a URL opened from another app to 2,047
// characters, without a word): a long link over it is warned of (js/share-text.js longWarning)
export const LINK_CUT_RISK = 2000;
export const LINK_CUT_TEXT = (got, of) => `This link was cut short (got ${got}${of ? ` of ${of}` : ''} characters). Links this long can be shortened by the app they were sent through: ask the sender for a short link.`;
const crcOf = (bytes) => parseInt(crc32(bytes), 16) >>> 0;
// host-neutral words, so that a refusal reads right wherever a link is read (today only the page reads one)
export const LINK_UPDATE_HINT = 'reload the page, or update the command-line tool or plugin';
const newerText = (what) => `This link was made by a newer CLOADM (${what}): ${LINK_UPDATE_HINT}.`;

// reason: 'damaged' | 'truncated' (cut short on the way) | 'newer' | 'old' (made before 0.4.3) | 'big' (too long to
// make) | 'invalid' (not a link to make);
// detail: which rule refused it (for tests and the CLI; the message is for people)
export class LinkError extends Error {
  constructor(message, reason, detail = '') { super(message); this.reason = reason; this.detail = detail; }
}
// a rule a header breaks, raised while checking and turned into a LinkError by the caller
class Bad extends Error {}
class Newer extends Error {}
const bad = (detail) => { throw new Bad(detail); };

// ---------------- the step grammar ----------------
// The commands a link may type on Run (docs/automation.md, "Link format (0.4.3)"). Each is one of these, exactly as
// written (upper case, no spaces but the one shown, nothing after):
//   CLOAD  CLOAD"NAME"  CLOADM  CLOADM"NAME"  EXEC  EXEC addr  RUN  RUN"NAME" (with a DOS)
//   LOADM"NAME"  LOADM"NAME":EXEC  (RS-DOS)    LOAD"NAME"  (DragonDOS or Delta DOS)
//   DIR  DRIVE n (0-3)  DOS (RS-DOS)  BOOT (DragonDOS or Delta DOS)
//   PCLEAR n (1-8; Dragon and CoCo)  CLEAR n  CLEAR n,addr  WIDTH 32|40|80 (CoCo 3)
// NAME is 1 to 12 of A-Z 0-9 . / _ -; a number is decimal or &H hex, at most 65535. Everything else is refused
// (CSAVE, KILL, POKE, a program line, lower case, control codes, …): a link can't type them.
const NAME = '([A-Z0-9./_-]{1,12})';
const NUM = '(\\d{1,5}|&H[0-9A-F]{1,4})';
const num = (t) => (t.startsWith('&H') ? parseInt(t.slice(2), 16) : Number(t));
const STEP_FORMS = [
  [/^CLOAD$/, null], [new RegExp(`^CLOAD"${NAME}"$`), null], [/^CLOADM$/, null], [new RegExp(`^CLOADM"${NAME}"$`), null],
  [/^EXEC$/, null], [new RegExp(`^EXEC ${NUM}$`), null, (m) => num(m[1]) <= 0xFFFF],
  [/^RUN$/, null], [new RegExp(`^RUN"${NAME}"$`), 'dos'],
  [new RegExp(`^LOADM"${NAME}"$`), 'rsdos'], [new RegExp(`^LOADM"${NAME}":EXEC$`), 'rsdos'], [new RegExp(`^LOAD"${NAME}"$`), 'dragondos'],
  [/^DIR$/, 'dos'], [/^DRIVE ([0-3])$/, 'dos'], [/^DOS$/, 'rsdos'], [/^BOOT$/, 'dragondos'],
  [/^PCLEAR ([1-8])$/, 'dragoncoco'], [new RegExp(`^CLEAR ${NUM}$`), null, (m) => num(m[1]) <= 0xFFFF],
  [new RegExp(`^CLEAR ${NUM},${NUM}$`), null, (m) => num(m[1]) <= 0xFFFF && num(m[2]) <= 0xFFFF], [/^WIDTH (32|40|80)$/, 'coco3'],
];
// step -> { needs: null | 'dos' (any DOS) | 'rsdos' | 'dragondos' (DragonDOS or Delta DOS) | 'coco3' | 'dragoncoco' (a
// Dragon's or a CoCo's BASIC, not the MC-10's) }, or a LinkError
// ('invalid') saying why it is refused
export function checkLinkStep(step) {
  const no = (why) => { throw new LinkError(`A link can't type ${JSON.stringify(step)}: ${why}.`, 'invalid', why); };
  if (typeof step !== 'string' || !step.length) no('a step is a command');
  if (step.length > LINK_STEP_MAX) no(`a step is at most ${LINK_STEP_MAX} characters`);
  if (/[^\x20-\x7E]/.test(step)) no('it holds a control code or a character outside printable ASCII');
  if (/[a-z]/.test(step)) no('a step is in upper case');
  if (/^\s*\d/.test(step)) no('a step is never a program line');
  for (const [re, needs, ok] of STEP_FORMS) {
    const m = re.exec(step);
    if (m && (!ok || ok(m))) return { needs };
  }
  no('it is not one of the commands a link may type');
}

// a LIZA postcard's line, as LIZA's READLN keeps one: printable, its lower case made upper (so none of $61-$7A), at
// most LINK_POSTCARD_LINE_MAX characters (examples/liza.asm MAXIN)
export const LINK_POSTCARD_LINE_MAX = 60;
export const isPostcardLine = (line) => typeof line === 'string' && line.length <= LINK_POSTCARD_LINE_MAX && /^[\x20-\x60\x7B-\x7E]*$/.test(line);
// what a source builds to, as a source link's build.crc: the CRC-32 (js/util.js crc32) of, for each segment in order,
// its address and its length (16 bits each, big-endian) then its bytes; last the start address (16 bits, big-endian)
// and a 1, or FF FF 0 for a program with none
export function sourceCrc(segments, exec) {
  const parts = [];
  for (const sg of segments) {
    const n = sg.data.length;
    parts.push(sg.addr >> 8 & 0xFF, sg.addr & 0xFF, n >> 8 & 0xFF, n & 0xFF, ...sg.data);
  }
  const has = Number.isInteger(exec);
  parts.push(has ? exec >> 8 & 0xFF : 0xFF, has ? exec & 0xFF : 0xFF, has ? 1 : 0);
  return parseInt(crc32(Uint8Array.from(parts)), 16);
}
// where a program is from, as about.credit: 1 to LINK_CREDIT_MAX printable characters
export const isLinkCredit = (v) => typeof v === 'string' && v.length >= 1 && v.length <= LINK_CREDIT_MAX && /^[\x20-\x7E]+$/.test(v);

// a type-in's line: a BASIC program line, "NUMBER TEXT" (0-63999), printable ASCII: it can't be a command
const PROGRAM_LINE = /^(\d{1,5}) [\x20-\x7E]*$/;
export const isTypeInLine = (line) => typeof line === 'string' && line.length <= 255 && PROGRAM_LINE.test(line) && Number(PROGRAM_LINE.exec(line)[1]) <= 63999;
// a BASIC listing's line (a bas file, loaded as load_basic loads it, never typed): numbered the same way, any length
export const isListingLine = (line) => typeof line === 'string' && PROGRAM_LINE.test(line) && Number(PROGRAM_LINE.exec(line)[1]) <= 63999;

// ---------------- checking a header ----------------
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && !ArrayBuffer.isView(v);
function keys(o, what, required, optional = []) {
  if (!isObj(o)) bad(`${what} is not an object`);
  for (const k of Object.keys(o)) if (!required.includes(k) && !optional.includes(k)) bad(`${what} has a key it doesn't take: ${k}`);
  for (const k of required) if (!Object.hasOwn(o, k)) bad(`${what} lacks ${k}`);
}
const oneOf = (v, list, what) => { if (!list.includes(v)) bad(`${what} is not one of ${list.join(', ')}`); };
const text = (v, max, what) => { if (typeof v !== 'string' || !v.length || v.length > max || /[^\x20-\x7E]/.test(v)) bad(`${what} is 1 to ${max} printable characters`); };
const fileName = (n) => typeof n === 'string' && n.length >= 1 && n.length <= LINK_FILE_NAME_MAX && !/[/\\\x00-\x1F\x7F]/.test(n) && n !== '.' && n !== '..';

// a blob reference {"$b": i} (as: allowed "as" key) -> i, after checking it is one and that i is used once
function blobRef(v, ctx, what, typed = false) {
  if (!isObj(v) || !Object.hasOwn(v, '$b')) bad(`${what} is not a blob`);
  keys(v, what, ['$b'], typed ? ['as'] : []);
  const i = v.$b;
  if (!Number.isInteger(i) || i < 0 || i >= ctx.blobs.length) bad(`${what} names no blob`);
  if (ctx.used[i]) bad(`blob ${i} is used twice`);
  ctx.used[i] = true;
  if (Object.hasOwn(v, 'as')) {
    if (!TYPED_NAMES.has(v.as) || v.as === 'Uint8Array') bad(`${what} has a typed-array kind it doesn't take`);
    if (ctx.blobs[i] % globalThis[v.as].BYTES_PER_ELEMENT) bad(`${what} is not a whole number of ${v.as} elements`);
  }
  return i;
}

// the header -> nothing, or Bad / Newer. ctx: { blobs, used, bytes?: (i) -> the blob, when they are there to check }
function checkHeader(h, ctx) {
  if (!isObj(h)) bad('the header is not an object');
  if (typeof h.v === 'number' && Number.isInteger(h.v) && h.v > LINK_V) throw new Newer(`header version ${h.v}; this version reads ${LINK_V}`);
  keys(h, 'the header', ['v', 'machine', 'config', 'firmware', 'open', 'blobs'], ['about', 'hints']);
  if (h.v !== LINK_V) bad('the header version is not one CLOADM wrote');
  const p = typeof h.machine === 'string' && Object.hasOwn(profiles, h.machine) ? profiles[h.machine] : null;
  if (!p) bad('the machine is not one CLOADM has');
  if (!isObj(h.config)) bad('the config is not an object');
  for (const [k, v] of Object.entries(h.config)) {
    // (hires names a device in a joystick port, not the model: a link never sets it, as Session.SHARE_LOCAL; a
    // moment keeps its own inside the snapshot)
    if (k === 'hires') bad('the config names the joystick-port device (hires), which a link never sets');
    if (!Object.hasOwn(p.options, k)) bad(`the config has an option the ${p.name} doesn't: ${k}`);
    if (!p.options[k].values.includes(v)) bad(`the config's ${k} is not one of its values`);
  }
  if (h.firmware === 'cloadm') throw new Newer('it runs on CLOADM\'s own BASIC, which this version doesn\'t have yet');
  oneOf(h.firmware, ['roms', 'builtin'], 'the firmware');
  if (!Array.isArray(h.blobs) || h.blobs.some((n) => !Number.isInteger(n) || n < 0 || n > UNPACK_MAX)) bad('the blobs are not a list of lengths');
  if (Object.hasOwn(h, 'about')) {
    keys(h.about, 'about', [], ['title', 'description', 'credit', 'notes']);
    if (!Object.keys(h.about).length) bad('about is empty');
    if (Object.hasOwn(h.about, 'title')) text(h.about.title, LINK_TITLE_MAX, 'the title');
    if (Object.hasOwn(h.about, 'credit')) text(h.about.credit, LINK_CREDIT_MAX, 'the credit');
    if (Object.hasOwn(h.about, 'description')) text(h.about.description, LINK_DESCRIPTION_MAX, 'the description');
    if (Object.hasOwn(h.about, 'notes')) text(h.about.notes, LINK_NOTES_MAX, 'the notes');
  }
  if (Object.hasOwn(h, 'hints')) checkHints(h.hints, p);
  keys(h.open, 'open', [], ['start', 'moment']);
  const which = Object.keys(h.open);
  if (which.length !== 1) bad('open is not exactly one of start and moment');
  if (which[0] === 'start') checkStart(h, p, ctx);
  else checkMoment(h, p, ctx);
  const unused = ctx.used.findIndex((u) => !u);
  if (unused >= 0) bad(`blob ${unused} is not used`);
}

function checkHints(hints, p) {
  keys(hints, 'hints', [], ['display', 'input', 'fastLoad']);
  if (!Object.keys(hints).length) bad('hints is empty');
  if (Object.hasOwn(hints, 'display')) {
    keys(hints.display, 'the display hint', [], ['view', 'phase']);
    if (!Object.keys(hints.display).length) bad('the display hint is empty');
    if (Object.hasOwn(hints.display, 'view')) oneOf(hints.display.view, ['crt', 'sharp'], 'the view');
    if (Object.hasOwn(hints.display, 'phase')) oneOf(hints.display.phase, [1, 2], 'the phase');
  }
  if (Object.hasOwn(hints, 'input')) {
    keys(hints.input, 'the input hint', [], ['stick', 'fire', 'keys']);
    if (!Object.keys(hints.input).length) bad('the input hint is empty');
    if ((Object.hasOwn(hints.input, 'stick') || Object.hasOwn(hints.input, 'fire')) && p.joystick === false) bad(`the ${p.name} has no joystick port`);
    if (Object.hasOwn(hints.input, 'stick')) oneOf(hints.input.stick, ['right', 'left'], 'the stick');
    if (Object.hasOwn(hints.input, 'fire') && typeof hints.input.fire !== 'boolean') bad('fire is not true or false');
    if (Object.hasOwn(hints.input, 'keys')) oneOf(hints.input.keys, ['positional', 'translated'], 'the keys');
  }
  if (Object.hasOwn(hints, 'fastLoad') && typeof hints.fastLoad !== 'boolean') bad('fastLoad is not true or false');
}

const utf8 = new TextDecoder('utf-8', { fatal: true });
// a file's bytes, where they are there to check (decoding, and encoding: both pass ctx.bytes)
function checkFileBytes(f, b) {
  if (!b.length) bad(`${f.name} is empty`);
  if (b.length > LINK_TYPE_MAX[f.type]) bad(`${f.name} is larger than a ${f.type} file can be`);
  if (f.type === 'bas') {
    const t = new TextDecoder('latin1').decode(b);
    if (/[^\x20-\x7E\n]/.test(t) || !t.split('\n').every(isListingLine)) bad(`${f.name} is not a BASIC listing (numbered lines of printable ASCII)`);
  }
  if (f.type === 'asm') { try { utf8.decode(b); } catch (e) { bad(`${f.name} is not UTF-8 text`); } }
}

function checkStart(h, p, ctx) {
  const s = h.open.start;
  keys(s, 'start', ['program', 'files', 'dos', 'cart', 'steps', 'type', 'build']);
  if (s.program !== null) oneOf(s.program, LINK_START_PROGRAMS, 'the program');
  if (!Array.isArray(s.files) || s.files.length > LINK_FILES_MAX) bad(`files is a list of at most ${LINK_FILES_MAX}`);
  const names = new Set(), places = new Set();
  for (const f of s.files) {
    keys(f, 'a file', ['name', 'type', 'data', 'put'], ['drive']);
    if (!fileName(f.name)) bad('a file\'s name is 1 to 64 characters, no / \\ or control codes');
    if (names.has(f.name.toUpperCase())) bad(`two files are named ${f.name}`);
    names.add(f.name.toUpperCase());
    oneOf(f.type, LINK_FILE_TYPES, `${f.name}'s type`);
    if (f.put !== LINK_PUT_FOR[f.type]) bad(`a ${f.type} file goes in the ${LINK_PUT_FOR[f.type]}, not the ${f.put}`);
    if (f.put === 'drive' ? !Number.isInteger(f.drive) || f.drive < 0 || f.drive > 3 : Object.hasOwn(f, 'drive')) bad(`${f.name}'s drive is 0 to 3, given only for a disk`);
    const place = f.put === 'drive' ? `drive ${f.drive}` : f.put;
    if (places.has(place)) bad(`two files go in the ${place}`);
    places.add(place);
    const i = blobRef(f.data, ctx, `${f.name}'s data`);
    if (ctx.bytes) checkFileBytes(f, ctx.bytes(i));
  }
  // a binary goes straight into memory, a source into the Assembler and a BASIC listing into BASIC on any model
  // (CLOADM's own programs run so on the MC-10 too, and its BASIC takes a listing); tapes, disks and cartridges are
  // Dragon and CoCo media
  if (s.files.some((f) => !['bin', 'asm', 'bas'].includes(f.type)) && !['dragon', 'coco'].includes(p.lineage)) bad(`the ${p.name} doesn't take Dragon or CoCo media`);
  if (s.dos !== null) {
    oneOf(s.dos, Object.keys(LINK_DOSES), 'the DOS');
    if (LINK_DOSES[s.dos] !== p.lineage) bad(`${s.dos} is not a DOS for the ${p.name}`);
    if (h.firmware !== 'roms') bad('a DOS runs on the model\'s own ROMs');
  }
  const cartFile = s.files.some((f) => f.put === 'cart');
  if (s.cart !== null) {
    keys(s.cart, 'cart', ['board']);
    oneOf(s.cart.board, LINK_CART_BOARDS, 'the cartridge board');
  }
  if ((s.cart !== null) !== cartFile) bad('cart is given exactly when a cartridge file is');
  if (cartFile && s.dos !== null) bad('a cartridge and a DOS at once need a Multi-Pak, which this version of links doesn\'t have');
  if (!Array.isArray(s.steps) || s.steps.length > LINK_STEPS_MAX) bad(`steps is a list of at most ${LINK_STEPS_MAX}`);
  if (s.steps.length && h.firmware !== 'roms') bad('steps are typed into BASIC: on the built-in firmware Run starts the program itself');
  for (const step of s.steps) {
    let r;
    try { r = checkLinkStep(step); } catch (e) { bad(e.detail || 'a step is refused'); }
    if (r.needs === 'dos' && s.dos === null) bad(`${step} needs a DOS`);
    if (r.needs === 'rsdos' && s.dos !== 'rsdos') bad(`${step} is RS-DOS's`);
    if (r.needs === 'dragondos' && !['dragondos', 'deltados'].includes(s.dos)) bad(`${step} is DragonDOS's`);
    if (r.needs === 'coco3' && p.family !== 'coco3') bad(`${step} is the CoCo 3's`);
    if (r.needs === 'dragoncoco' && !['dragon', 'coco'].includes(p.lineage)) bad(`${step} is the Dragon's and the CoCo's BASIC`);
  }
  if (s.type !== null) {
    keys(s.type, 'type', ['lines', 'into']);
    oneOf(s.type.into, ['basic', 'liza'], 'what the lines are typed into');
    const lines = s.type.lines;
    if (!Array.isArray(lines) || !lines.length) bad('type has no lines');
    if (s.type.into === 'basic') {
      if (!lines.every(isTypeInLine)) bad('a type-in\'s lines are numbered program lines');
      if (lines.join('\n').length > LINK_LISTING_MAX) bad('the type-in is longer than a listing can be');
      if (h.firmware !== 'roms') bad('a type-in is typed into the model\'s own BASIC');
    } else {
      if (lines.length > LINK_POSTCARD_MAX || !lines.every(isPostcardLine)) bad(`a postcard is 1 to ${LINK_POSTCARD_MAX} of LIZA's lines`);
      if (s.program !== 'liza') bad('lines typed into LIZA need program: liza');
    }
    if (s.steps.length) bad('steps and type are not both given');
  }
  if (s.build !== null) {
    keys(s.build, 'build', ['crc']);
    if (!Number.isInteger(s.build.crc) || s.build.crc < 0 || s.build.crc > 0xFFFFFFFF) bad('the crc is an unsigned 32-bit number');
  }
  const asm = s.files.filter((f) => f.type === 'asm').length;
  if ((s.build !== null) !== (asm === 1) || asm > 1) bad('build is given exactly when there is one asm file');
  if (s.files.some((f) => f.put === 'program') && h.firmware !== 'roms') bad('a BASIC program runs on the model\'s own ROMs');
  if (s.program === 'liza' && (s.files.length || s.steps.length || h.firmware !== 'builtin')) bad('LIZA runs alone, on the built-in firmware');
  if (s.program === null && !s.files.length && s.type === null) bad('start opens nothing');
  if (h.firmware === 'builtin' && s.program === null && s.build === null && ctx.bytes) {
    const at = builtinStartOf(s, p, (f) => ctx.bytes(f.data.$b));
    if (at && at.from === 'drive' && at.exec === null) bad(at.why ? `${at.name} starts no program on the built-in firmware: ${at.why}` : `${at.name} holds no machine-code program with a start address, which the built-in firmware needs to start it (it has no DOS)`);
  }
}

// What Run starts on the built-in firmware, which has no BASIC and no DOS: the cartridge, else the binary in memory,
// else the tape's file, else the disk in the lowest drive, whose first machine-code file with a start address it loads
// as its DOS would (js/media/dos.js diskProgram: today's rule). (start, profile, bytesOf(file)) -> { from: 'cart' |
// 'memory' | 'deck' | 'drive', name, drive?, exec?: the disk program's start, null when it has none, why?: when its
// program is a binary cut short (diskProgramOf) } or null (nothing)
function builtinStartOf(s, p, bytesOf) {
  for (const from of ['cart', 'memory', 'deck']) {
    const f = s.files.find((x) => x.put === from);
    if (f) return { from, name: f.name };
  }
  const disks = s.files.filter((f) => f.put === 'drive').sort((a, b) => a.drive - b.drive);
  if (!disks.length) return null;
  const f = disks[0];
  let prog = null, why = null;
  try { ({ program: prog, why } = diskProgramOf(bytesOf(f), f.name, p.lineage)); } catch (e) { prog = null; }
  return Object.assign({ from: 'drive', name: f.name, drive: f.drive, exec: prog ? prog.exec : null }, why ? { why } : {});
}
// a link (in memory) on the built-in firmware -> what its Run starts (builtinStartOf), or null when it is on the
// model's ROMs, a moment, LIZA or a source (their Run is their own)
export function builtinRunStart(link) {
  if (link.firmware !== 'builtin' || !link.open.start) return null;
  const s = link.open.start;
  if (s.program !== null || s.build !== null) return null;
  return builtinStartOf(s, profiles[link.machine], (f) => f.data);
}

const sameConfig = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => Object.hasOwn(b, k) && b[k] === v);
// a moment's header config: its snapshot's, without mameCompat and hires (which stay in the snapshot)
const momentConfig = (config) => Object.fromEntries(Object.entries(config).filter(([k]) => k !== 'mameCompat' && k !== 'hires'));

function checkMoment(h, p, ctx) {
  const m = h.open.moment;
  keys(m, 'moment', ['snapshot', 'program']);
  if (m.program !== null) oneOf(m.program, LINK_MOMENT_PROGRAMS, 'the moment\'s program');
  const s = m.snapshot;
  keys(s, 'the snapshot', ['format', 'version', 'machine', 'config', 'roms', 'state'], ['share']);
  if (s.format !== SNAPSHOT_FORMAT) bad('the snapshot is not a CLOADM snapshot');
  if (!Number.isInteger(s.version)) bad('the snapshot has no version');
  if (s.version > SNAPSHOT_VERSION) throw new Newer(`snapshot version ${s.version}; this version reads ${SNAPSHOT_VERSION}`);
  if (s.version < SNAPSHOT_OLDEST) bad('the snapshot\'s version is not one CLOADM wrote');
  if (s.machine !== h.machine) bad('the snapshot is of another machine');
  if (!isObj(s.config) || s.config.mameCompat) bad('the snapshot\'s config is not one a link carries');
  for (const [k, v] of Object.entries(s.config)) {
    if (k === 'mameCompat') continue;
    if (!Object.hasOwn(p.options, k) || !p.options[k].values.includes(v)) bad(`the snapshot's config has ${k} as the ${p.name} doesn't`);
  }
  if (!sameConfig(h.config, momentConfig(s.config))) bad('the config is not the snapshot\'s');
  if (!isObj(s.roms) || Object.values(s.roms).some((v) => typeof v !== 'string')) bad('the snapshot\'s ROMs are not CRCs');
  // the firmware is the model's own exactly when the snapshot names a ROM in every required socket (Machine.hasRom)
  const onRoms = p.roms.filter((r) => r.required).every((r) => Object.hasOwn(s.roms, r.id));
  if ((h.firmware === 'roms') !== onRoms) bad(`the firmware is ${h.firmware}, but the snapshot ${onRoms ? 'ran on the model\'s ROMs' : 'didn\'t run on the model\'s ROMs'}`);
  if (!isObj(s.state)) bad('the snapshot has no state');
  if (Object.hasOwn(s, 'share') && !isObj(s.share)) bad('the snapshot\'s share is not an object');
  // the markers, wherever they are inside it
  const walk = (v, where) => {
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${where}[${i}]`)); return; }
    if (!isObj(v)) return;
    if (Object.hasOwn(v, '$b')) { blobRef(v, ctx, where, true); return; }
    if (Object.hasOwn(v, '$num')) {
      keys(v, where, ['$num']);
      oneOf(v.$num, ['Infinity', '-Infinity', 'NaN'], `${where}'s number`);
      return;
    }
    for (const [k, x] of Object.entries(v)) walk(x, `${where}.${k}`);
  };
  walk(s.state, 'state');
  if (s.share) walk(s.share, 'share');
  walk(s.roms, 'roms');
}

// ---------------- the bytes ----------------
async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
// inflate, stopping as soon as more than max bytes come out -> bytes, or null when there are more
async function inflateAtMost(bytes, max) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > max) { await reader.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const v of parts) { out.set(v, o); o += v.length; }
  return out;
}

// link (in memory) -> { header, blobs }: each byte array taken out as a blob, in the order met
function toHeader(link) {
  const blobs = [];
  const take = (v, typed) => {
    const bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice();
    blobs.push(bytes);
    const name = v.constructor.name;
    return typed && name !== 'Uint8Array' ? { $b: blobs.length - 1, as: name } : { $b: blobs.length - 1 };
  };
  // the snapshot's insides: typed arrays and non-finite numbers become markers
  const deep = (v) => {
    if (ArrayBuffer.isView(v)) return take(v, true);
    if (typeof v === 'number' && !Number.isFinite(v)) return { $num: String(v) };
    if (Array.isArray(v)) return v.map(deep);
    if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x)]));
    return v;
  };
  if (!isObj(link)) throw new LinkError('Not a link to make.', 'invalid', 'the link is not an object');
  const h = Object.assign({}, link);
  if (Object.hasOwn(h, 'blobs')) throw new LinkError('Not a link to make.', 'invalid', 'a link in memory has no blobs key');
  if (isObj(h.open) && isObj(h.open.start)) {
    const s = h.open.start;
    h.open = { start: Object.assign({}, s, { files: Array.isArray(s.files) ? s.files.map((f) => (isObj(f) && ArrayBuffer.isView(f.data) ? Object.assign({}, f, { data: take(f.data, false) }) : f)) : s.files }) };
  } else if (isObj(h.open) && isObj(h.open.moment) && isObj(h.open.moment.snapshot)) {
    const s = h.open.moment.snapshot, snap = {};
    for (const [k, v] of Object.entries(s)) snap[k] = ['state', 'share', 'roms'].includes(k) ? deep(v) : v;
    h.open = { moment: Object.assign({}, h.open.moment, { snapshot: snap }) };
  }
  h.blobs = blobs.map((b) => b.length);
  return { header: h, blobs };
}

// header (checked) + the blobs -> the link in memory
function fromHeader(header, blobAt) {
  const typed = (v) => {
    const b = blobAt(v.$b);
    if (!v.as) return b;
    const T = globalThis[v.as];
    return new T(b.buffer, b.byteOffset, b.length / T.BYTES_PER_ELEMENT);
  };
  const deep = (v) => {
    if (Array.isArray(v)) return v.map(deep);
    if (!isObj(v)) return v;
    if (Object.hasOwn(v, '$b')) return typed(v);
    if (Object.hasOwn(v, '$num')) return Number(v.$num);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x)]));
  };
  const link = Object.assign({}, header);
  delete link.blobs;
  if (header.open.start) {
    link.open = { start: Object.assign({}, header.open.start, { files: header.open.start.files.map((f) => Object.assign({}, f, { data: blobAt(f.data.$b) })) }) };
  } else {
    const s = header.open.moment.snapshot, snap = {};
    for (const [k, v] of Object.entries(s)) snap[k] = ['state', 'share', 'roms'].includes(k) ? deep(v) : v;
    link.open = { moment: Object.assign({}, header.open.moment, { snapshot: snap }) };
  }
  return link;
}

// the header checked as a decoder checks it -> nothing; Bad / Newer as LinkErrors in `making` or reading terms
function checked(header, blobs, making) {
  try { checkHeader(header, { blobs: header.blobs, used: header.blobs.map(() => false), bytes: (i) => blobs[i] }); }
  catch (e) {
    if (e instanceof Bad) throw new LinkError(making ? `Can't make this link: ${e.message}.` : LINK_DAMAGED_TEXT, making ? 'invalid' : 'damaged', e.message);
    if (e instanceof Newer) throw new LinkError(making ? `Can't make this link: ${e.message}.` : newerText(e.message), making ? 'invalid' : 'newer', e.message);
    throw e;
  }
}

// link (in memory) -> { header, blobs }, after checking it is one a page would open (LinkError 'invalid' when not):
// everything encodeLink checks but the sizes it packs to
export function checkLink(link) {
  const { header, blobs } = toHeader(link);
  checked(header, blobs, true);
  return { header, blobs };
}

// link (in memory) -> the link's bytes; LinkError 'invalid' when it is not one a page would open, 'big' when its
// packed bytes are over LINK_MAX
export async function encodeLink(link) {
  const { header, blobs } = checkLink(link);
  const json = new TextEncoder().encode(JSON.stringify(header));
  if (json.length > HEADER_MAX) throw new LinkError(`Can't make this link: its header is over ${HEADER_MAX / 1024} KB.`, 'big', 'header');
  const total = 4 + json.length + blobs.reduce((n, b) => n + b.length, 0);
  if (total > UNPACK_MAX) throw new LinkError(`Can't make this link: it holds over ${UNPACK_MAX >> 20} MB.`, 'big', 'unpacked');
  const box = new Uint8Array(total);
  new DataView(box.buffer).setUint32(0, json.length, true);
  box.set(json, 4);
  let o = 4 + json.length;
  for (const b of blobs) { box.set(b, o); o += b.length; }
  const packed = await pipe(box, new CompressionStream('deflate-raw'));
  if (packed.length > LINK_MAX) throw Object.assign(new LinkError(`This link would be over ${LINK_MAX / 1024} KB packed: too long to share.`, 'big', 'packed'), { packed: packed.length });
  const out = new Uint8Array(LINK_HEAD + packed.length);
  out[0] = LINK_FORMAT;
  const dv = new DataView(out.buffer);
  dv.setUint32(1, packed.length, true);
  dv.setUint32(5, crcOf(packed), true);
  out.set(packed, LINK_HEAD);
  return out;
}

// what byte 0 says -> nothing for this container; LinkError for the rest (a page recognises 1-5 only to say so)
export function linkFormatOf(bytes) {
  if (!bytes || !bytes.length) throw new LinkError(LINK_DAMAGED_TEXT, 'damaged', 'empty');
  const b = bytes[0];
  if (b >= 1 && b <= 5) throw new LinkError(LINK_OLD_TEXT, 'old', `byte 0 = ${b}`);
  if (b > LINK_FORMAT && b < 32) throw new LinkError(newerText(`link format ${b}; this version reads ${LINK_FORMAT}`), 'newer', `byte 0 = ${b}`);
  if (b !== LINK_FORMAT) throw new LinkError(LINK_DAMAGED_TEXT, 'damaged', `byte 0 = ${b}`);
}

// the link's bytes -> the packed container, after its length and CRC-32 are checked; LinkError 'truncated' (it arrived
// shorter than it was sent: LINK_CUT_TEXT) or 'damaged'
// received: how many characters of #z= text arrived (decodeLinkText gives it), else worked out from the bytes
export function linkPayload(bytes, { received = null } = {}) {
  linkFormatOf(bytes);
  const damaged = (detail) => new LinkError(LINK_DAMAGED_TEXT, 'damaged', detail);
  const got = received !== null ? received : linkChars(bytes.length);
  // from byte 5 on the length is there, so how much was sent can be said
  if (bytes.length < 5) throw new LinkError(LINK_CUT_TEXT(got, null), 'truncated', `${bytes.length} bytes, no length yet`);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const P = dv.getUint32(1, true);
  if (P > LINK_MAX) throw damaged('longer than a link can be');
  const have = bytes.length - LINK_HEAD;
  if (have < P) throw new LinkError(LINK_CUT_TEXT(got, linkChars(LINK_HEAD + P)), 'truncated', `${Math.max(have, 0)} of ${P} packed bytes`);
  if (have > P) throw damaged('longer than its length says');
  const packed = bytes.subarray(LINK_HEAD);
  if (crcOf(packed) !== dv.getUint32(5, true)) throw damaged('its CRC-32 doesn\'t match: corrupted');
  return packed;
}

// the link's #z= text (base64url) -> the link in memory: THE way in for a link that arrived as text (a page's fragment,
// a CLI argument), so a cut is reported in the characters that arrived. A cut can leave one character over a whole
// group of four (base64url never ends so): it is dropped before decoding, and still counted. LinkError as decodeLink.
export async function decodeLinkText(z) {
  if (typeof z !== 'string' || !/^[A-Za-z0-9_-]*$/.test(z)) throw new LinkError(LINK_DAMAGED_TEXT, 'damaged', 'not base64url');
  const whole = z.length % 4 === 1 ? z.slice(0, -1) : z;
  if (!whole.length && z.length) throw new LinkError(LINK_CUT_TEXT(z.length, null), 'truncated', 'not one byte yet');
  return decodeLink(fromBase64Url(whole), { received: z.length });
}

// the link's bytes -> the link in memory; LinkError: 'old', 'newer', 'truncated' or 'damaged'. received: as linkPayload
export async function decodeLink(bytes, { received = null } = {}) {
  const packed = linkPayload(bytes, { received });
  const damaged = (detail) => new LinkError(LINK_DAMAGED_TEXT, 'damaged', detail);
  let box;
  try { box = await inflateAtMost(packed, UNPACK_MAX); } catch (e) { throw damaged('not deflate-raw'); }
  if (!box) throw damaged(`unpacks to over ${UNPACK_MAX >> 20} MB`);
  if (box.length < 4) throw damaged('no header');
  const H = new DataView(box.buffer, box.byteOffset, box.byteLength).getUint32(0, true);
  if (H > HEADER_MAX) throw damaged('the header is over its limit');
  if (4 + H > box.length) throw damaged('the header is cut short');
  let header;
  try { header = JSON.parse(utf8.decode(box.subarray(4, 4 + H))); } catch (e) { throw damaged('the header is not UTF-8 JSON'); }
  if (!isObj(header)) throw damaged('the header is not an object');
  if (typeof header.v === 'number' && Number.isInteger(header.v) && header.v > LINK_V) throw new LinkError(newerText(`header version ${header.v}; this version reads ${LINK_V}`), 'newer', 'v');
  if (!Array.isArray(header.blobs) || header.blobs.some((n) => !Number.isInteger(n) || n < 0)) throw damaged('the blobs are not a list of lengths');
  const sum = header.blobs.reduce((n, b) => n + b, 0);
  if (sum !== box.length - 4 - H) throw damaged('the blobs don\'t add up to the rest');
  const at = [];
  let o = 4 + H;
  for (const n of header.blobs) { at.push(box.slice(o, o + n)); o += n; }
  checked(header, at, false);
  return fromHeader(header, (i) => at[i]);
}

// ---------------- the openings ----------------
// a moment opening from a machine's snapshot (Machine.snapshot(), or a shared one: Session.shareFile) and the bundled
// program it is of -> { machine, config, open: { moment } } to which a link adds firmware, about and hints. The
// picture (state.frame) is left out: the machine draws it again on its next frame (Machine.loadState clears it).
export function momentOpening(snap, program = null) {
  const { format, version, machine, config, roms, state, share } = snap;
  const snapshot = Object.assign({ format, version, machine, config, roms, state: Object.assign({}, state, { frame: null }) }, share ? { share } : {});
  return { machine, config: momentConfig(config), open: { moment: { snapshot, program } } };
}
// a start opening with every key, from the ones given
export const startOpening = (s = {}) => ({ start: Object.assign({ program: null, files: [], dos: null, cart: null, steps: [], type: null, build: null }, s) });

// the short link's label for a link (in memory): what it opens, as the server's preview names it
export function labelOf(link) {
  if (link.open.moment) return LINK_LABEL.moment;
  const s = link.open.start;
  if (s.program === 'liza') return LINK_LABEL.postcard;
  if (s.build) return LINK_LABEL.source;
  if (s.files.some((f) => f.put === 'program') || (s.type && s.type.into === 'basic')) return LINK_LABEL.basic;
  return LINK_LABEL.files;
}

// ---------------- short links ----------------
// link (in memory) -> { key, sealed, label }: its bytes sealed (js/media/link-crypto.js sealLink); LinkError 'big' when
// the sealed object would be over LINK_SEALED_MAX
export async function sealedLink(link) {
  const bytes = await encodeLink(link);
  if (bytes.length - LINK_HEAD > LINK_SHORT_MAX) throw new LinkError(`This link is over ${Math.floor(LINK_SHORT_MAX / 1024)} KB packed: too long for a short link. The long link still works.`, 'big', 'short');
  const label = labelOf(link);
  return Object.assign(await sealLink(bytes, label), { label });
}
// (sealed object, key) -> { link, label, bytes }; LinkError 'old' (sealed version 1), 'newer', or 'damaged' (also when
// the label doesn't agree with what the link opens)
export async function openSealedLink(sealed, key) {
  let got;
  try { got = await openLink(sealed, key); } catch (e) { throw new LinkError(e.message, e.reason || 'damaged', e.message); }
  const link = await decodeLink(got.bytes);
  if (labelOf(link) !== got.label) throw new LinkError(LINK_DAMAGED_TEXT, 'damaged', `the label (${got.label}) is not what the link opens (${labelOf(link)})`);
  return { link, label: got.label, bytes: got.bytes };
}

// ---------------- the link card ----------------
export const LINK_CARD_JSON = 'card.json';
export const LINK_CARD_MOMENT = 'moment.cloadm';
const cardError = (detail) => new LinkError(`This is not a link card: ${detail}.`, 'invalid', detail);

// link (in memory) -> { card, files: Map(name -> bytes) }: card.json's object and the files beside it
export async function cardFromLink(link) {
  const card = Object.assign({}, link), files = new Map();
  if (link.open.start) {
    card.open = { start: Object.assign({}, link.open.start, {
      files: link.open.start.files.map((f) => { files.set(f.name, f.data); return Object.assign({}, f, { data: f.name }); }),
    }) };
  } else {
    const snap = link.open.moment.snapshot;
    files.set(LINK_CARD_MOMENT, await encodeSnapshot(snap, { name: profiles[snap.machine].name, taken: null }));
    card.open = { moment: Object.assign({}, link.open.moment, { snapshot: LINK_CARD_MOMENT }) };
  }
  return { card, files };
}

// { card, files: Map(name -> bytes) } -> the link in memory; LinkError 'invalid' when a file is missing or left over,
// or the card is not a link (encodeLink checks the rest)
export async function linkFromCard({ card, files }) {
  if (!isObj(card) || !isObj(card.open)) throw cardError('card.json has no open');
  const left = new Set(files.keys()), link = Object.assign({}, card);
  const file = (name) => {
    if (typeof name !== 'string' || !files.has(name)) throw cardError(`it names ${JSON.stringify(name)}, which is not beside it`);
    left.delete(name);
    return files.get(name);
  };
  if (isObj(card.open.start)) {
    const s = card.open.start;
    if (!Array.isArray(s.files)) throw cardError('its files are not a list');
    link.open = { start: Object.assign({}, s, { files: s.files.map((f) => (isObj(f) ? Object.assign({}, f, { data: file(f.data) }) : f)) }) };
  } else if (isObj(card.open.moment)) {
    if (card.open.moment.snapshot !== LINK_CARD_MOMENT) throw cardError(`a moment's snapshot is ${LINK_CARD_MOMENT}`);
    let snap;
    try { snap = await decodeSnapshot(file(LINK_CARD_MOMENT)); } catch (e) { throw cardError(`${LINK_CARD_MOMENT}: ${e.message}`); }
    const { format, version, machine, config, roms, state, share } = snap;
    link.open = { moment: Object.assign({}, card.open.moment, { snapshot: Object.assign({ format, version, machine, config, roms, state }, share ? { share } : {}) }) };
  } else throw cardError('open is neither start nor moment');
  if (left.size) throw cardError(`${[...left].join(', ')} ${left.size > 1 ? 'are' : 'is'} beside it but not named in it`);
  return link;
}

// ---------------- program cards: a program's own .json ----------------
// A program is described by a link card on disk (docs/automation.md, "Link format (0.4.3)"), used three ways: as a
// SIDECAR (loading demo.bin finds demo.json beside it: sidecarPath), as a DESCRIPTOR (loading liza.json picks the file
// for the machine in use), and packed into a share link. Precedence: explicit arguments > the .json > detection
// (mergeSetup). A program card is a link card with two more keys, neither of which a link ever carries:
//   catalog?: { menu?, shareable?, id?, runs?, needs?, controls? }   what CLOADM's own lists and the Session read; never
//              in a link:
//     menu       boolean: shown in the Programs list (and the programs index, js/program-index.js, marks it so)
//     line       the Programs list's one line under its title: 1 to 34 printable characters
//     order      0 to 999: its place in the Programs list (lower first; a card without one comes after, by title)
//     shareable  boolean: may be shared as a file link (false: the program is CLOADM's own, never "your file")
//     id         the name the frozen formats and the welcome firmware use for it (CATALOG_ID: a link's start.program and
//                moment.program, LINK_START_PROGRAMS / LINK_MOMENT_PROGRAMS; a snapshot's program; the welcome menu's
//                events, Session WELCOME.events; a program page, js/program-pages.js); one card per id
//     runs       how the Session starts it, for a program that needs more than its file loaded (CATALOG_RUNS): 'welcome'
//                (the start menu), 'liza' (LIZA: its postcards and BYE), 'game' (the games' shared header,
//                examples/games.inc: BREAK goes back to the menu), 'demo' (the colour demo: a key once it draws goes
//                back to the menu), 'wyrmfire' (its engine and level disk). Left out: the file is loaded and started,
//                nothing more
//     needs      { ram }: the least RAM option, in K, it runs with (a variant's own needs take its place)
//     controls   { input: 'keyboard' | 'arrows', extra: [key], joystick, big?, thumb?, groups? }: what it is played
//                with, for the page's touch panel (Session.programControls)
//   variants?: [ { when, config?, firmware?, hints?, needs?, open: { start } } ]   in place of machine, config and open:
//              one program built for several machines. when: { machines?, lineages?, cpus? } (lists; each one given
//              must hold the machine in use, at least one given); the first variant that matches is used, and the link
//              it makes is that variant on that machine (a link is concrete; a card on disk may offer several).
//              firmware is the variant's, else the card's; hints are the card's with the variant's over them; config
//              is what the link made of it carries, not a condition (needs is).
// "Needs BASIC" is firmware 'roms'; a program on 'builtin' has no steps: Run starts it, and never needs BASIC.
export const PROGRAM_CARD_EXT = '.json';
const CPUS = ['6809', '6309', '6803'];
const LINEAGES = ['dragon', 'coco', 'mc10'];
export const CATALOG_RUNS = Object.freeze(['welcome', 'liza', 'game', 'demo', 'wyrmfire']);
export const CATALOG_ID = /^[a-z0-9][a-z0-9-]{0,31}$/;
const CONTROL_INPUTS = ['keyboard', 'arrows'];

// a program file's path -> its sidecar's ('games/demo.bin' -> 'games/demo.json'; a name without an extension gains one)
export function sidecarPath(file) {
  const slash = Math.max(file.lastIndexOf('/'), file.lastIndexOf('\\')), dot = file.lastIndexOf('.');
  return (dot > slash + 1 ? file.slice(0, dot) : file) + PROGRAM_CARD_EXT;
}

// layers, highest precedence first (explicit arguments, the .json, detection) -> one setup: a plain object's keys
// merged layer by layer (config.ram from one layer, config.cpu from another), anything else (a list, a string, bytes)
// taken whole from the first layer that gives it. A key left out or undefined is not given; null is given (it clears).
export function mergeSetup(...layers) {
  const plain = (v) => isObj(v) && Object.getPrototypeOf(v) === Object.prototype;
  const given = layers.filter((l) => l !== undefined && l !== null);
  if (!given.length) return undefined;
  if (!plain(given[0])) return given[0];
  const out = {};
  for (const k of new Set(given.filter(plain).flatMap((l) => Object.keys(l)))) {
    const vals = [];
    for (const l of given) {
      if (!plain(l)) break;   // a whole value in a higher layer hides the lower ones
      if (l[k] !== undefined) vals.push(l[k]);
    }
    if (!vals.length) continue;
    if (!plain(vals[0])) { out[k] = vals[0]; continue; }
    // an object merged with the objects below it, down to the first layer that gives a whole value (which, being
    // lower, neither replaces it nor is merged)
    const run = [];
    for (const v of vals) { if (!plain(v)) break; run.push(v); }
    out[k] = mergeSetup(...run);
  }
  return out;
}

// a merged setup without the keys a null cleared (and an object left empty by them) -> it, or undefined
function withoutNulls(v) {
  if (!isObj(v)) return v === null ? undefined : v;
  const out = {};
  for (const [k, x] of Object.entries(v)) { const y = withoutNulls(x); if (y !== undefined) out[k] = y; }
  return Object.keys(out).length ? out : undefined;
}
// does a variant's `when` hold the machine in use (a profile id) with this CPU
export const variantMatches = (when, machine, cpu) => (!when.machines || when.machines.includes(machine)) && (!when.lineages || when.lineages.includes(profiles[machine].lineage))
  && (!when.cpus || when.cpus.includes(cpu));
const checkNeeds = (n, what) => {
  keys(n, what, ['ram']);
  if (!Number.isInteger(n.ram) || n.ram < 1 || n.ram > 1024) bad(`${what}.ram is a RAM size in K`);
};
const keyName = (k) => typeof k === 'string' && /^[A-Z0-9]{1,5}$/.test(k);
const keyLabels = (l, what) => { if (!Array.isArray(l) || !l.length || !l.every((x) => Array.isArray(x) && x.length === 2 && keyName(x[0]) && typeof x[1] === 'string' && x[1].length >= 1 && x[1].length <= 8)) bad(`${what} is a list of [key, label]`); };
function checkControls(c) {
  keys(c, 'catalog.controls', ['input', 'extra', 'joystick'], ['big', 'thumb', 'groups']);
  oneOf(c.input, CONTROL_INPUTS, 'catalog.controls.input');
  if (!Array.isArray(c.extra) || !c.extra.every(keyName)) bad('catalog.controls.extra is a list of key names');
  if (typeof c.joystick !== 'boolean') bad('catalog.controls.joystick is not true or false');
  if (Object.hasOwn(c, 'thumb') && typeof c.thumb !== 'boolean') bad('catalog.controls.thumb is not true or false');
  if (Object.hasOwn(c, 'big')) keyLabels(c.big, 'catalog.controls.big');
  if (Object.hasOwn(c, 'groups')) {
    if (!Array.isArray(c.groups) || !c.groups.length) bad('catalog.controls.groups is a list of [caption, keys]');
    c.groups.forEach((g, i) => {
      if (!Array.isArray(g) || g.length !== 2 || typeof g[0] !== 'string' || !g[0].length || g[0].length > 12) bad(`catalog.controls.groups ${i + 1} is [caption, keys]`);
      keyLabels(g[1], `catalog.controls.groups ${i + 1}'s keys`);
    });
  }
}
function checkCatalog(c) {
  keys(c, 'catalog', [], ['menu', 'shareable', 'id', 'line', 'order', 'runs', 'needs', 'controls']);
  if (Object.hasOwn(c, 'order') && (!Number.isInteger(c.order) || c.order < 0 || c.order > 999)) bad('catalog.order is a whole number from 0 to 999');
  if (Object.hasOwn(c, 'line')) text(c.line, 34, 'catalog.line');
  for (const k of ['menu', 'shareable']) if (Object.hasOwn(c, k) && typeof c[k] !== 'boolean') bad(`catalog.${k} is not true or false`);
  if (Object.hasOwn(c, 'id') && (typeof c.id !== 'string' || !CATALOG_ID.test(c.id))) bad('catalog.id is a short lower-case name');
  if (Object.hasOwn(c, 'runs')) oneOf(c.runs, CATALOG_RUNS, 'catalog.runs');
  if (Object.hasOwn(c, 'needs')) checkNeeds(c.needs, 'catalog.needs');
  if (Object.hasOwn(c, 'controls')) checkControls(c.controls);
}
function checkVariant(v, i) {
  const what = `variant ${i + 1}`;
  keys(v, what, ['when', 'open'], ['config', 'firmware', 'hints', 'needs']);
  if (Object.hasOwn(v, 'needs')) checkNeeds(v.needs, `${what}'s needs`);
  keys(v.when, `${what}'s when`, [], ['machines', 'lineages', 'cpus']);
  if (!Object.keys(v.when).length) bad(`${what}'s when is empty`);
  const list = (k, ok) => {
    if (!Object.hasOwn(v.when, k)) return;
    if (!Array.isArray(v.when[k]) || !v.when[k].length || !v.when[k].every(ok)) bad(`${what}'s when.${k} is not a list of ${k}`);
  };
  list('machines', (m) => typeof m === 'string' && Object.hasOwn(profiles, m));
  list('lineages', (l) => LINEAGES.includes(l));
  list('cpus', (c) => CPUS.includes(c));
  keys(v.open, `${what}'s open`, ['start']);
  checkCardStart(v.open.start, `${what}'s start`);
}
// a card's start, its shape alone (its files are names in its folder, not yet bytes; checkLink checks the rest once they
// are read): every key a link's start has, each of its type, so nothing reading it later meets a missing list
function checkCardStart(st, what) {
  keys(st, what, ['program', 'files', 'dos', 'cart', 'steps', 'type', 'build']);
  if (!Array.isArray(st.files) || st.files.length > LINK_FILES_MAX) bad(`${what}'s files is not a list of at most ${LINK_FILES_MAX} files`);
  st.files.forEach((f, i) => {
    const fw = `${what}'s file ${i + 1}`;
    keys(f, fw, ['name', 'type', 'data', 'put'], ['drive']);
    if (!fileName(f.name)) bad(`${fw}'s name is not a file name`);
    oneOf(f.type, LINK_FILE_TYPES, `${fw}'s type`);
    if (f.put !== LINK_PUT_FOR[f.type]) bad(`${fw} goes in the ${LINK_PUT_FOR[f.type]}`);
    if (typeof f.data !== 'string' || !f.data) bad(`${fw}'s data is not the name of a file beside the card`);
  });
  if (!Array.isArray(st.steps) || !st.steps.every((x) => typeof x === 'string')) bad(`${what}'s steps is not a list of commands`);
  for (const k of ['program', 'dos']) if (st[k] !== null && typeof st[k] !== 'string') bad(`${what}'s ${k} is not null or a name`);
  for (const k of ['cart', 'type', 'build']) if (st[k] !== null && !isObj(st[k])) bad(`${what}'s ${k} is not null or an object`);
}

// The card's own part, without its files (synchronous: the Session starts a program with it, js/session.js runProgram):
// (the .json: text or its parsed value, { machine, config }: the machine in use and its options, for a card with
// variants) -> { card, catalog, variant, needs }: card is the concrete card.json (one variant, no catalog), catalog the
// card's ({} when it has none), variant the index used (null without variants), needs the variant's needs, else the
// catalog's, else null. LinkError as cardFromJson's.
export function cardVariant(json, { machine = null, config = {} } = {}) {
  let card = json;
  if (typeof json === 'string') { try { card = JSON.parse(json); } catch (e) { throw cardError('it is not JSON'); } }
  if (!isObj(card)) throw cardError('it is not an object');
  if (typeof card.v === 'number' && Number.isInteger(card.v) && card.v > LINK_V) throw new LinkError(newerText(`program card version ${card.v}; this version reads ${LINK_V}`), 'newer', 'v');
  let concrete, catalog = {}, variant = null, needs = null;
  try {
    if (Object.hasOwn(card, 'catalog')) {
      checkCatalog(card.catalog);
      catalog = Object.assign({}, card.catalog);
    }
    const rest = Object.fromEntries(Object.entries(card).filter(([k]) => k !== 'catalog'));
    if (Object.hasOwn(card, 'variants')) {
      keys(rest, 'the program card', ['v', 'variants'], ['about', 'hints', 'firmware']);
      if (!Array.isArray(card.variants) || !card.variants.length) bad('variants is not a list of variants');
      card.variants.forEach(checkVariant);
      if (typeof machine !== 'string' || !Object.hasOwn(profiles, machine)) bad('a card with variants needs the machine in use');
      const p = profiles[machine], cpu = isObj(config) && config.cpu !== undefined ? config.cpu : p.options.cpu.default;
      if (!p.options.cpu.values.includes(cpu)) throw new LinkError(`The ${p.name} has no ${cpu} (it takes ${p.options.cpu.values.join(' or ')}).`, 'invalid', 'cpu');
      variant = card.variants.findIndex((v) => variantMatches(v.when, machine, cpu));
      if (variant < 0) throw new LinkError(`This program has no version for the ${p.name}${p.options.cpu.values.length > 1 ? ` with the ${cpu}` : ''}.`, 'invalid', 'no variant matches');
      const v = card.variants[variant];
      if (v.needs) needs = Object.assign({}, v.needs);
      // (a variant's null clears the card's key: no null reaches the link)
      const hints = withoutNulls(mergeSetup(v.hints, card.hints));
      // the link carries the CPU the variant was chosen for, unless it is the model's default
      if (isObj(v.config) && v.config.cpu !== undefined && v.config.cpu !== cpu) bad(`variant ${variant + 1}'s config names another CPU than the one it was chosen for`);
      const vconfig = Object.assign({}, v.config || {});
      delete vconfig.cpu;
      if (cpu !== p.options.cpu.default) vconfig.cpu = cpu;
      concrete = Object.assign({ v: card.v, machine, config: vconfig, firmware: v.firmware !== undefined ? v.firmware : card.firmware },
        card.about ? { about: card.about } : {}, hints ? { hints } : {}, { open: v.open });
    } else {
      // a card of one machine: its machine and its opening, as a link's (the start's shape here; the rest once its files are read)
      if (typeof rest.machine !== 'string' || !Object.hasOwn(profiles, rest.machine)) bad('its machine is not one CLOADM has');
      if (!isObj(rest.open)) bad('it has no open');
      if (Object.hasOwn(rest.open, 'start')) { keys(rest.open, 'open', ['start']); checkCardStart(rest.open.start, 'its start'); }
      else keys(rest.open, 'open', ['moment']);
      concrete = rest;
    }
  } catch (e) { if (e instanceof Bad) throw cardError(e.message); throw e; }
  if (!needs && catalog.needs) needs = Object.assign({}, catalog.needs);
  return { card: concrete, catalog, variant, needs };
}

// (the .json: text or its parsed value, resolve(name) -> the bytes of a file it names (or a promise of them), { machine,
// config }: the machine in use and its options, for a card with variants) -> { link, card, catalog, variant, needs }:
// link is the concrete link (checked as a page would open it), and the rest cardVariant's. LinkError: 'invalid' for a
// card that is not one, or has no variant for the machine; 'newer' for a card of a newer CLOADM.
export async function cardFromJson(json, resolve, opts = {}) {
  const { card: concrete, catalog, variant, needs } = cardVariant(json, opts);
  // the files it names, through the resolver
  const files = new Map();
  const names = concrete.open && isObj(concrete.open.start) && Array.isArray(concrete.open.start.files) ? concrete.open.start.files.map((f) => f && f.data)
    : concrete.open && isObj(concrete.open.moment) ? [concrete.open.moment.snapshot] : [];
  for (const n of names) {
    if (typeof n !== 'string' || files.has(n)) continue;
    let bytes;
    try { bytes = await resolve(n); } catch (e) { bytes = null; }
    if (!(bytes instanceof Uint8Array)) throw cardError(`it names ${JSON.stringify(n)}, which isn't there`);
    files.set(n, bytes);
  }
  const link = await linkFromCard({ card: concrete, files });
  checkLink(link);
  return { link, card: concrete, catalog, variant, needs };
}
