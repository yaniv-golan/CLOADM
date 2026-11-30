/*
 * "Share your program file" (the Share screen's More ways to share, js/ui/share.js; the arrival card, js/ui/arrival.js):
 * the tape, disk, binary or cartridge image the person loaded from their own device, shared as the file itself, in a
 * LONG link only (js/media/link.js, a start opening with the one file: the short link's label 5, which the page doesn't
 * offer in 0.4.3). The file lives in the link's fragment, which browsers never send to a server: nothing is uploaded.
 *  - the sender: offered only when the machine on screen's last load came from a file on the person's device (a tape,
 *    a disk, a binary or a cartridge image, on a Dragon or a CoCo) and that file is still in its drive or port, or
 *    known (a tape or a binary: its bytes are kept). The link holds the file, its name and kind, the machine and its
 *    options, the BASIC it ran on ('builtin': CLOADM's built-in firmware; 'microsoft': the machine's own ROMs, which
 *    the recipient adds), and whether it starts when opened: on the built-in firmware it always does; on the model's
 *    ROMs the link's steps say so (startSteps: what BASIC would be typed to start it). A link over FILE_POST_MAX packed
 *    is never offered (too long for most posts).
 *  - the recipient: a fresh machine of the sender's model and options, on the same BASIC, the file placed from the
 *    link's bytes (in the deck, in its drive, in memory or in the cartridge port) and NOTHING started (the consent
 *    rule: Session.runLink). Run starts it: on the built-in firmware what builtinRunStart (js/media/link.js) names;
 *    on the model's ROMs the link's steps, typed into BASIC. A disk is mounted from memory (Drives.mountTransient),
 *    never written to the Library. Start from the beginning opens it again from the link's bytes; never a bare power
 *    cycle. The files for a real machine (.CAS, .WAV, .VDK, .DSK, .ROM) are made here from the link's bytes.
 * Browser-free: the page hands in nothing; downloads are { name, bytes, type } for it to save.
 */
import { SessionError } from './errors.js';
import { profiles } from './machines/profiles.js';
import { detectMedia } from './media/detect.js';
import { formats } from './media/formats.js';
import { buildCas, casToWav } from './media/cassette.js';
import { diskSectors, toVdk, toJvc, dragonDosDisk, rsDosDisk, readDragonDos, readRsDos, dosName, DosError, diskProgram, dragonBootable } from './media/dos.js';
import { encodeLink, startOpening, checkLinkStep, builtinRunStart, linkChars, LinkError, LINK_PUT_FOR, LINK_HEAD, LINK_CUT_RISK } from './media/link.js';
import { buildUrl } from './config.js';
import { toBase64Url } from './util.js';

// the most a program file's link packs to before the sheet says to share the file itself: about 87,000 characters,
// too long for most posts already (the format takes more: js/media/link.js LINK_MAX)
export const FILE_POST_MAX = 65536;
// what each file type is, as the person reads it
export const FILE_KINDS = Object.freeze({ cas: 'tape', bin: 'program', vdk: 'disk', dsk: 'disk', ccc: 'cartridge', rom: 'cartridge' });
const A_KIND = { tape: 'a tape', disk: 'a disk', program: 'a program', cartridge: 'a cartridge' };
const hex4 = (v) => v.toString(16).toUpperCase().padStart(4, '0');
// a size as the file line says it
export const fileSize = (n) => (n < 1024 ? `${n} bytes` : `${(Math.round(n / 102.4) / 10).toString()} KB`);

export const FILE_TEXT = Object.freeze({
  entry: 'Share your program file…',
  title: 'Share your program file',
  rights: 'Only share programs you have the right to share: your own, or ones whose author lets them be passed on.',
  rightsCartridge: 'Only share cartridges you have the right to share: your own, or ones whose author lets them be passed on. Never a commercial cartridge.',
  autorun: 'Start it when they press Run',
  copy: 'Copy program link',
  line: (name, kind, size, machine) => `${name} · ${kind} · ${size} · ${machine}`,
  note: (n) => `The file goes inside the link. Nothing is uploaded: this is a long link (${n} characters), and that's the only kind for files.${n > LINK_CUT_RISK ? ` Some apps cut links over ${LINK_CUT_RISK.toLocaleString('en-US')} characters, so send it where links arrive whole (email, a forum post).` : ''}`,
  tooBig: (n) => `This file makes a link of ${n} characters, too long for most posts. Share the file itself instead.`,
  running: (name, kind) => `Someone sent you ${name} (${A_KIND[kind]}). It's running.`,
  // placed, waiting for Run: where it is, and what Run does (starts it on the built-in firmware; types the steps)
  ready: (name, kind, where, steps) => `Someone sent you ${name} (${A_KIND[kind]}). ${where}. ${steps.length ? `Run will type: ${steps.join(', then ')}.` : 'Run starts it.'}`,
  tape: (name) => `Someone sent you ${name} (a tape). It's in the deck: type CLOADM.`,
  // the first drive, by its DOS's number: DragonDOS counts drives from 1, RS-DOS (the CoCos) from 0
  disk: (name, family) => `Someone sent you ${name} (a disk). It's in drive ${family === 'coco' ? 0 : 1}: type DIR.`,
  program: (name, at) => `Someone sent you ${name} (a program). It's loaded at $${hex4(at)}: type EXEC.`,
  needsRoms: (machine) => `This program runs on Microsoft BASIC, so it needs the ${machine} ROMs.`,
  // a disk that waits for DIR on a machine with no disk ROM here: the same pattern, the disk ROM named
  // dos: the DOS a disk runs on ("DragonDOS", "Disk BASIC (RS-DOS)"); rom: its ROM's name ("DragonDOS", "Disk BASIC")
  needsDos: (dos, rom) => `This disk runs on ${dos}, so it needs the ${rom} ROM.`,
  // the machine's BASIC ROMs and the disk ROM both missing: the card names both, never half of what is missing
  needsBoth: (dos, machine, rom) => `This disk runs on ${dos}, so it needs the ${machine} ROMs and the ${rom} ROM.`,
  addRoms: 'Add ROMs…',
  real: (family) => (family === 'coco' ? 'Got a real CoCo?' : 'Got a real Dragon?'),
});
// the card's text for an arrival's `file` (arrivedFromLink.file)
export function fileArrivalText(f) {
  if (f.state === 'needs-roms') return FILE_TEXT.needsRoms(f.machineName);
  if (f.state === 'needs-dos') return FILE_TEXT.needsDos(f.dos, f.dosRom);
  if (f.state === 'needs-both') return FILE_TEXT.needsBoth(f.dos, f.machineName, f.dosRom);
  if (f.state === 'running') return FILE_TEXT.running(f.name, f.kind);
  if (f.state === 'ready') return FILE_TEXT.ready(f.name, f.kind, placeOf(f), f.steps);
  if (f.kind === 'tape') return FILE_TEXT.tape(f.name);
  if (f.kind === 'disk') return FILE_TEXT.disk(f.name, f.family);
  return FILE_TEXT.program(f.name, f.at);
}

// where a placed file is, as the card says it (a drive by its DOS's number: DragonDOS counts from 1, RS-DOS from 0)
function placeOf(f) {
  if (f.kind === 'tape') return "It's in the deck";
  if (f.kind === 'disk') return `It's in drive ${(f.drive || 0) + (f.family === 'coco' ? 0 : 1)}`;
  if (f.kind === 'cartridge') return "It's in the cartridge port";
  return `It's loaded at $${hex4(f.at)}`;
}
// the file type of a file the person loaded, or null when it is not one a program file link holds
export function fileTypeOf(name, bytes) {
  const media = detectMedia(name, bytes), ext = (/\.([^.]+)$/.exec(name) || [])[1]?.toLowerCase() || '';
  if (media.kind === 'cas' && media.family !== 'mc10' && formats.identify(name, bytes).kind === 'cas' && ext !== 'wav') return 'cas';
  if (media.kind === 'binary') return 'bin';
  if (media.kind === 'cart') return ext === 'ccc' ? 'ccc' : 'rom';
  if (media.kind === 'disk') {
    try { diskSectors(bytes, name); } catch (e) { return null; }
    return media.diskFormat === 'vdk' ? 'vdk' : 'dsk';
  }
  return null;
}
const FAMILIES = ['dragon', 'coco'];

export class FileShares {
  constructor(session) {
    this.s = session;
    this.loaded = new WeakMap();   // machine -> { name, bytes, type, stored? }: the file the person last loaded on it
  }

  // ---------------- the sender ----------------
  // A file the person loaded on m from their own device (Session.load, Drives.importImage): remembered as m's last
  // load, for "Share your program file". One of the project's own programs, or a file of a type a link doesn't hold,
  // clears it (the last load is then not one to share). stored: a disk's name in the Library (its drive holds that).
  noteLoad(m, name, bytes, { ours = false, stored = null } = {}) {
    const type = ours ? null : fileTypeOf(name, bytes);
    if (!type) { this.loaded.delete(m); return; }
    this.loaded.set(m, { name, bytes: bytes.slice(), type, stored });
  }
  // the file the machine on screen can share -> { name, bytes, type, kind, size, machineName, alwaysStarts } or null:
  // its last load, from the person's device, on a Dragon or a CoCo, never NitrOS-9, and still in its drive or port (a
  // disk, a cartridge) or known (a tape, a binary). alwaysStarts: a cartridge, and anything on the built-in firmware,
  // which has no BASIC to type CLOADM, EXEC or DIR into, always starts when its link opens (the sheet has no switch);
  // so on the built-in firmware a disk is offered only when it holds a program to start (diskProgram)
  shareable(m = this.s.shownMachine) {
    const rec = m && this.loaded.get(m);
    if (!rec || !FAMILIES.includes(m.profile.lineage) || this.s.nitros9On(m) || this.s.chatMachines) return null;
    const kind = FILE_KINDS[rec.type];
    if (kind === 'disk' && !this.s.drives.status().drives.some((d) => d.name === rec.stored)) return null;
    if (kind === 'cartridge' && !(m.cartPort && this.s.cartFiles.get(m.cartPort) === rec.name)) return null;
    if (kind === 'disk' && !m.hasRom && !diskProgram(rec.bytes, rec.name, m.profile.lineage)) return null;
    return { name: rec.name, bytes: rec.bytes, type: rec.type, kind, size: fileSize(rec.bytes.length), machineName: m.profile.name.replace(/^Tandy /, ''),
      alwaysStarts: kind === 'cartridge' || !m.hasRom };
  }
  // what the link holds: { machine, config, basic, name, type, autorun, bytes }; SessionError when there is no file to share
  card({ autorun = true } = {}, m = this.s.shownMachine) {
    const f = this.shareable(m);
    if (!f) throw new SessionError('There is no program file of yours on this machine to share.');
    return { machine: m.id, config: this.s.shareConfig(m), basic: m.hasRom ? 'microsoft' : 'builtin', name: f.name, type: f.type,
      autorun: f.alwaysStarts ? true : !!autorun, bytes: f.bytes };
  }
  // What BASIC would be typed to start the card's file on the model's ROMs, as link steps (js/media/link.js
  // checkLinkStep), or null when none can be written: a tape by its first file's type (CLOAD, RUN for BASIC; CLOADM, EXEC
  // for machine code), a binary EXEC (the open sets $9D-$9E), a disk its first program's load and EXEC (RS-DOS
  // LOADM"NAME":EXEC, DragonDOS LOAD"NAME.BIN" then EXEC), or BOOT alone for a DragonDOS disk whose boot sector (track
  // 0 sector 3) starts "OS" (dragonBootable); DragonDOS runs nothing at power-up, so the step is always written; a
  // cartridge starts itself.
  startSteps(card) {
    const kind = FILE_KINDS[card.type];
    let steps = null;
    if (kind === 'tape') {
      const t = formats.identify(card.name, card.bytes), f = t.kind === 'cas' && t.files[0];
      steps = !f ? null : f.fileType === 0 ? ['CLOAD', 'RUN'] : f.fileType === 2 ? ['CLOADM', 'EXEC'] : null;
    } else if (kind === 'program') steps = ['EXEC'];
    else if (kind === 'disk' && profiles[card.machine].lineage === 'dragon' && dragonBootable(card.bytes, card.name)) steps = ['BOOT'];
    else if (kind === 'disk') {
      const p = diskProgram(card.bytes, card.name, profiles[card.machine].lineage);
      if (p) steps = profiles[card.machine].lineage === 'coco' ? [`LOADM"${p.ext && p.ext !== 'BIN' ? `${p.name}/${p.ext}` : p.name}":EXEC`] : [`LOAD"${p.name}.${p.ext || 'BIN'}"`, 'EXEC'];
    }
    if (!steps) return null;
    try { steps.forEach(checkLinkStep); } catch (e) { if (e instanceof LinkError) return null; throw e; }
    return steps;
  }
  // the card as a link (in memory): its one file in its place, on the built-in firmware or the model's ROMs, which
  // carry the DOS a disk runs on and, when it starts, its steps
  linkOf(card) {
    const kind = FILE_KINDS[card.type], roms = card.basic === 'microsoft', lineage = profiles[card.machine].lineage;
    const file = Object.assign({ name: card.name, type: card.type, data: card.bytes, put: LINK_PUT_FOR[card.type] }, kind === 'disk' ? { drive: 0 } : {});
    return { v: 1, machine: card.machine, config: card.config, firmware: roms ? 'roms' : 'builtin', open: startOpening({
      files: [file], dos: roms && kind === 'disk' ? (lineage === 'coco' ? 'rsdos' : 'dragondos') : null, cart: kind === 'cartridge' ? { board: 'auto' } : null,
      steps: roms && card.autorun && kind !== 'cartridge' ? this.startSteps(card) || [] : [],
    }) };
  }
  // the long link: the machine's address with the file in the fragment (#z=; nothing is uploaded) -> { url, chars,
  // tooBig: over FILE_POST_MAX packed, when no link is given (url '') }
  async link(base, card) {
    const head = `${buildUrl(base, { machine: card.machine, config: card.config }).split('#')[0]}#z=`;
    let bytes;
    try { bytes = await encodeLink(this.linkOf(card)); }
    catch (e) {
      if (e instanceof LinkError && e.reason === 'big') return { url: '', chars: head.length + linkChars(LINK_HEAD + e.packed), tooBig: true };
      throw e instanceof LinkError ? new SessionError(e.message) : e;
    }
    const url = head + toBase64Url(bytes), tooBig = bytes.length - LINK_HEAD > FILE_POST_MAX;
    return { url: tooBig ? '' : url, chars: url.length, tooBig };
  }

  // ---------------- reading one ----------------
  // the machine and its options must be ones this CLOADM has (the program link's rule, Session.checkedProgram)
  checked(card) {
    if (!card || !Object.hasOwn(profiles, card.machine)) throw new SessionError('This program file is for a machine this CLOADM doesn\'t have.');
    this.s.checkedProgram({ machine: card.machine, config: card.config, text: '' });
    return card;
  }
  // a link (js/media/link.js, labelled program files) -> the card the recipient opens: its one file, started when the
  // link is for the built-in firmware, holds a cartridge, or has steps
  // (item by item as the link says them: its steps, the DOS, where the file goes and which drive)
  fromLink(link) {
    const st = link.open.start, f = st.files[0];
    if (st.files.length > 1) throw new SessionError('This link holds more than one program file, which this version of CLOADM doesn\'t open yet.');
    if (!f || !FILE_KINDS[f.type]) throw new SessionError(`This link holds ${f ? f.name : 'no file'}, a file this version of CLOADM doesn't open from a program file link yet.`);
    return this.checked({ machine: link.machine, config: link.config, basic: link.firmware === 'roms' ? 'microsoft' : 'builtin', name: f.name, type: f.type,
      autorun: link.firmware === 'builtin' || FILE_KINDS[f.type] === 'cartridge' || st.steps.length > 0, bytes: f.data,
      steps: st.steps.slice(), dos: st.dos, put: f.put, drive: f.put === 'drive' ? f.drive : null });
  }

  // ---------------- the recipient ----------------
  // Would opening it need ROMs this browser doesn't have? (basic 'microsoft' and the model's BASIC ROMs not stored)
  needsRoms(card) { return card.basic === 'microsoft' && !this.s.machineRoms(card.machine).bootable; }
  // A program file arrives (or starts again: Start from the beginning): a fresh machine of the sender's model and options,
  // on the sender's BASIC (the built-in firmware, or this browser's ROMs for 'microsoft'), the file loaded from the
  // link's bytes and started as the link says. -> arrivedFromLink's `file`: { name, type, kind, family, machineName,
  // state: 'left' (the person switched machine while a disk's open waited on the store: no arrival, nothing shown) |
  // 'running' | 'waiting' (in the deck, the first drive or memory, typed for) | 'needs-roms', at (a waiting binary's
  // load address) | 'needs-dos' (a disk to DIR, on a machine with no disk ROM here: dos and dosRom name it) | 'needs-both'
  // (that, and the machine's BASIC ROMs missing too). Without the ROMs it
  // waits, running without them, until they are added (call it again). A link for the built-in firmware always starts
  // (it has no BASIC to type into), whatever its autorun says: a hand-made link may say false.
  async open(link0, link = { kind: 'long' }) {
    this.checked(link0);
    const card = Object.assign({}, link0, { autorun: link0.autorun || link0.basic === 'builtin' || FILE_KINDS[link0.type] === 'cartridge' });
    const s = this.s, id = card.machine, p = profiles[id], kind = FILE_KINDS[card.type], gen = ++this.#gen;
    // what Run types on the model's ROMs: the link's steps (a card of the sender's own, not yet a link, works them out)
    const steps = card.basic !== 'microsoft' || kind === 'cartridge' ? [] : card.steps ? card.steps.slice() : card.autorun ? this.startSteps(card) || [] : [];
    const config = Object.keys(card.config).length ? Object.assign(s.savedConfig(id), card.config) : undefined;
    const roms = card.basic === 'microsoft' && !this.needsRoms(card);
    if (roms) s.stubChosen.delete(id); else s.stubChosen.add(id);
    const m = s.switchMachine(id, config, { menu: false });
    if (!roms && m.hasRom) s.runWithoutRoms({ menu: false });
    const drive = kind === 'disk' ? (Number.isInteger(card.drive) ? card.drive : 0) : null;
    const info = { name: card.name, type: card.type, kind, family: p.lineage, machineName: p.name.replace(/^Tandy /, ''), state: 'waiting', at: null, drive, steps, basic: card.basic };
    // An open that a later one replaced, or whose machine the person left, while it ran (the events it emits -- 'disks'
    // as the disk goes in, 'roms' -- can start another open, or a switch): it ends as 'left', and decides nothing
    const superseded = () => gen !== this.#gen || s.personMachine !== m;
    const arrived = () => {
      if (superseded()) { info.state = 'left'; return info; }
      // (run: waiting while Run has something to do -- nothing of the link's runs before it, Session.runLink)
      s.arrivedFromLink = { kind: link && link.kind === 'short' ? 'short' : 'long', id: null, machine: m.profile.name, program: null, file: info,
        run: info.state === 'ready' ? 'waiting' : 'done' };
      this.#placed = { info, card, machine: m };
      s.emit('arrival');
      return info;
    };
    // the disk ROM a disk on Microsoft BASIC needs (its DOS reads it), when none is stored for this machine
    const dosMissing = kind === 'disk' && card.basic === 'microsoft' && !this.diskRomReady();
    if (dosMissing) Object.assign(info, this.dosNames());
    if (card.basic === 'microsoft' && !roms) { info.state = dosMissing ? 'needs-both' : 'needs-roms'; return arrived(); }
    if (m.hasRom) {
      m.ensureBooted();
      for (let i = 0; i < 5 * m.fps && s._bootStatusOf(m).state !== 'ok' && m.runFrame(); i++);
    }
    const bytes = card.bytes.slice();
    try {
      // placed, nothing started: a disk mounted from memory (never the Library), a cartridge in its port (held, with the
      // machine, until Run), a tape in the deck, a binary in memory
      if (kind === 'disk') {
        s.drives.mountTransient(drive, card.name, bytes);
        if (superseded()) return arrived();
        const st = s.drives.status();
        if (card.basic === 'microsoft' && st.dos && st.dos.bare) { Object.assign(info, { state: 'needs-dos' }, this.dosNames()); return arrived(); }
      } else if (kind === 'cartridge') this.loadAs(card, bytes);
      else if (kind === 'tape') s.insertTape(card.name, bytes);
      else {
        const d = formats.identify(card.name, bytes);
        if (d.kind !== 'binary' || d.basic) throw new SessionError('it is not a machine-code binary');
        s.inject(d.segments, null, m);
        info.at = d.segments[0].addr;
        // BASIC's EXEC with no address runs from the last one CLOADM or LOADM set ($9D-$9E in Color BASIC and the
        // Dragon's: [CBU p.A1]): set it, so EXEC alone starts the program
        if (m.hasRom && d.exec != null) { m.poke(0x9D, d.exec >> 8); m.poke(0x9E, d.exec & 0xFF); }
      }
    } catch (e) {
      throw e instanceof SessionError ? new SessionError(`${card.name} couldn't be opened here: ${e.message}`) : e;
    }
    // Run has something to do: start it (the built-in firmware, a cartridge), or type the link's steps
    if (card.basic === 'builtin' || kind === 'cartridge' || steps.length) info.state = 'ready';
    return arrived();
  }
  #placed = null;
  #gen = 0;
  // Run (Session.runLink) for the program file that arrived: on the built-in firmware, which has no BASIC, what
  // builtinRunStart (js/media/link.js) says Run starts -- the rule lives there, and this follows it; on the model's
  // ROMs the link's steps typed into BASIC, each with its Enter. -> its arrival info, now 'running'
  run(info) {
    const pl = this.#placed;
    if (!pl || pl.info !== info) return info;
    const s = this.s, { card, machine: m } = pl, bytes = card.bytes.slice();
    if (info.steps.length) s.queueText(info.steps.map((x) => `${x}\n`).join(''), m);
    else if (card.basic === 'builtin') {
      const at = builtinRunStart(this.linkOf(card));
      if (at && at.from === 'memory') { const d = formats.identify(card.name, bytes); s.inject(d.segments, d.exec, m); }
      else if (at && at.from === 'deck') this.loadAs(card, bytes);
      else if (at && at.from === 'drive') { const prog = diskProgram(bytes, card.name, info.family); if (prog) s.inject(prog.segments, prog.exec, m); }
      // ('cart': it is in the port, and starts as the held machine runs on)
    }
    info.state = 'running';
    return info;
  }
  // Skip: everything stays placed and nothing is typed; the card says what to type
  skip(info) { if (this.#placed && this.#placed.info === info) info.state = 'waiting'; }
  // the file loaded as a dropped one is (Session.load), on the link's BASIC: on the built-in firmware a tape goes
  // straight into memory (the fast load), never through ROMs this browser happens to have stored for the model
  loadAs(card, bytes) {
    const s = this.s, fast = s.fastCas;
    if (card.basic === 'builtin') s.fastCas = true;
    try { s.load(card.name, bytes, { remember: false }); } finally { s.fastCas = fast; }
  }
  // is a disk ROM stored for the machine on screen (or its disk controller built in)?
  diskRomReady() { return this.s.drives.dosChoices().some((c) => c.ready); }
  // the DOS the machine's disks run on, and its ROM's name: { dos: 'DragonDOS' | 'Disk BASIC (RS-DOS)', dosRom:
  // 'DragonDOS' | 'Disk BASIC' } (the disk cartridge's name, js/roms.js, without " cartridge" and, for the ROM, the
  // DOS's own name in brackets)
  dosNames() {
    const c = this.s.drives.bareChoice(), dos = (c ? c.name : 'a disk ROM').replace(/ cartridge$/, '');
    return { dos, dosRom: dos.replace(/ \([^)]*\)$/, '') };
  }
  // ---------------- the files for a real machine ----------------
  // the buttons the card offers for this link (its type and the model's family): ['.CAS', '.WAV'] and so on
  downloads(card) {
    const family = profiles[card.machine] ? profiles[card.machine].lineage : null;
    if (!FAMILIES.includes(family)) return [];
    const kind = FILE_KINDS[card.type];
    if (kind === 'tape') return ['.CAS', '.WAV'];
    if (kind === 'disk') return ['.VDK', '.DSK'];
    if (kind === 'cartridge') return ['.ROM'];
    return family === 'coco' ? ['.CAS', '.WAV', '.DSK'] : ['.CAS', '.WAV', '.VDK'];
  }
  // the program in a binary, for a tape and a disk: its bytes from the lowest address to the end of the highest
  // segment (gaps zero), its load and start addresses, whether it is a tokenised BASIC program, and its bytes in the
  // family's binary file format (as they are, when they already are one)
  binary(card, family) {
    const d = formats.identify(card.name, card.bytes);
    if (d.kind !== 'binary') throw new SessionError(`${card.name} is not a binary this CLOADM reads.`);
    const segs = d.segments.filter((g) => g.data.length), lo = Math.min(...segs.map((g) => g.addr)), hi = Math.max(...segs.map((g) => g.addr + g.data.length));
    const data = new Uint8Array(hi - lo);
    for (const g of segs) data.set(g.data, g.addr - lo);
    const exec = d.exec != null ? d.exec : lo;
    // (a BASIC program: DragonDOS's file is the binary header with type 1; RS-DOS's is $FF, the length, then the program)
    const dragon = card.bytes[0] === 0x55, file = family === 'coco'
      ? (d.basic ? Uint8Array.from([0xFF, data.length >> 8, data.length & 0xFF, ...data]) : !dragon ? card.bytes : formats.writeDecb([{ addr: lo, data }], exec))
      : (dragon ? card.bytes : formats.writeDragonDos([{ addr: lo, data }], exec, { type: d.basic ? 1 : 2 }));
    return { data, load: lo, exec, basic: !!d.basic, file };
  }
  // ext (one of downloads(card)) -> { name: the link's name with that extension, bytes, type }; made here from the
  // link's bytes
  download(card, ext) {
    const family = profiles[card.machine].lineage, kind = FILE_KINDS[card.type];
    if (!this.downloads(card).includes(ext)) throw new SessionError(`No ${ext} for this file.`);
    const base = card.name.replace(/\.[^.]*$/, '') || 'PROGRAM', out = (bytes, type = 'application/octet-stream') => ({ name: `${base}${ext}`, bytes, type });
    try {
      if (kind === 'cartridge') return out(card.bytes.slice());
      if (kind === 'disk') {
        const { raw, tracks, heads } = diskSectors(card.bytes, card.name);
        return out(ext === '.VDK' ? toVdk(raw, tracks, heads) : toJvc(raw, tracks, heads));
      }
      const tape = () => {
        if (kind === 'tape') return card.bytes.slice();
        const b = this.binary(card, family);
        return buildCas([b.basic ? { name: dosName(card.name), type: 'basic', data: b.data } : { name: dosName(card.name), type: 'binary', load: b.load, exec: b.exec, data: b.data }], { family });
      };
      if (ext === '.CAS') return out(tape());
      if (ext === '.WAV') return out(casToWav(tape(), { family, gaps: 'player' }), 'audio/wav');
      const b = this.binary(card, family), name = dosName(card.name);
      if (ext === '.VDK') return out(toVdk(dragonDosDisk([{ name, ext: b.basic ? 'BAS' : 'BIN', data: b.file }]), 40, 1));
      return out(toJvc(rsDosDisk([{ name, ext: b.basic ? 'BAS' : 'BIN', type: b.basic ? 'basic' : 'binary', ascii: false, data: b.file }]), 35, 1));
    } catch (e) { throw e instanceof SessionError ? e : new SessionError(`${base}${ext} couldn't be made: ${e.message}`); }
  }
}
