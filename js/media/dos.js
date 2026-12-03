/*
 * Disk file systems for the downloads a program file link offers (js/file-share.js, "Got a real Dragon?"): a program put
 * on a fresh disk as DragonDOS (the Dragons) or RS-DOS (Disk Extended Color BASIC, the CoCos) writes it, the readers
 * that take the files back off, and a disk's sectors as a VDK or a JVC (.DSK) image. Pure functions, bytes in and out.
 *
 * DragonDOS (Dragon Data's DragonDOS; source: the DragonDOS 1.2 disassembly at github.com/prime6809/DragonDOS,
 * dosdefs.asm and ddos12.asm, line numbers as given below; docs/verification.md, "Share your program file"):
 *  - 40 tracks of 18 sectors of 256 bytes on one side; a logical sector number (LSN) is track * 18 + sector - 1.
 *  - The directory is track 20 (DirPrimary $14), with a copy on track 16 (DirBackup $10). Sectors 1 and 2 hold the
 *    sector bitmap ("Bitmap uses bytes $00..$FB on first sector"): one bit per LSN, byte LSN / 8, bit LSN & 7 with LSN
 *    & 7 = 0 the $01 bit (DeleteExtent starts its mask at "LDA #$01" and shifts it left; DOSGetFree shifts right with
 *    LSRA; GetBit, ddos12.asm L2975-2988), a 1 bit a free sector ("LDA #$FF ; mark a group of 8 sectors at once"
 *    frees them; DOSGetFree counts set bits). A fresh disk (BuildBAM, ddos12.asm L1051-1106) has every sector free
 *    but the two directory tracks, 16 and 20, which are marked used (dosdefs.asm L382-384: their bitmap offsets).
 *    Sector 1's bytes $FC-$FF: the tracks (DirTracks, 40 = FmtDefTracks $28), sectors per track (DirSecPerTrk,
 *    18 on one side) and their complements.
 *  - Sectors 3 to 18 hold the directory ("Process 16 sectors starting at sector 3"), 10 entries of 25 bytes a sector
 *    (DirEntryLen $19, DirEntPerSec $0A). An entry: byte 0 its attributes (AttrDeleted $80, AttrContinued $20,
 *    AttrEndOfDir $08, AttrWriteProt $02, AttrIsCont $01; a freshly formatted entry is AttrAtFormat = $89), bytes 1-8
 *    the name and 9-11 the extension, zero padded, bytes 12-23 four allocation blocks of 3 bytes (the LSN, high byte
 *    first, as ddos12.asm L2054-2057, L2614-2616 and L2710 read and write it with LDD/STD, then the count of sectors), byte 24 the bytes in the last sector (256 = 0), or with
 *    AttrContinued the number of the entry that continues it. A continuation entry (AttrIsCont) holds seven blocks at
 *    bytes 1-21.
 *  - A binary file is the DragonDOS binary as js/media/formats.js writeDragonDos writes it ($55 type load length exec
 *    $AA, then the bytes): the file on the disk is those bytes as they are.
 * RS-DOS (MAME's src/lib/formats/fs_coco_rsdos.cpp, the reader and writer it compares CoCo disks with):
 *  - 35 tracks of 18 sectors of 256 bytes, in granules of 9 sectors, two a track; track 17 holds no granules, so
 *    granule g is on track g / 2 (+ 1 from granule 34 on), sectors (g % 2) * 9 + 1 to + 9: 68 granules.
 *  - Track 17: sector 2 the granule table (one byte a granule: $FF free, below $44 the next granule, $C0 + n the last,
 *    n of its sectors used), sectors 3 to 18 the directory, 8 entries of 32 bytes a sector: bytes 0-7 the name and 8-10
 *    the extension, space padded, 11 the file type (0 BASIC, 1 data, 2 machine code, 3 text), 12 the ASCII flag ($00
 *    binary, $FF ASCII), 13 the first granule, 14-15 the bytes in the last sector (high byte first; a full sector is
 *    256, and a reader takes 0 as 256 too), the rest 0. A first byte of $00 is a deleted entry, $FF the end of the directory. A blank disk is $FF
 *    throughout (MAME's format()).
 *  - A machine-code file is the DECB binary (writeDecb's, LOADM's), as it is.
 * The images: a VDK is a 12-byte header ("dk", its size, the version and source bytes, tracks, sides, flags and a 0)
 * then the sectors, track by track and side by side; a JVC .DSK is the sectors with no header for one side and
 * [18, 2] for two (js/media/disk.js blankDisk and saveDisk write the same).
 */
import { diskGeometry, detectDiskFormat } from './disk.js';
import { formats } from './formats.js';

export class DosError extends Error {}

const SECTOR = 256, SPT = 18;

// ---------------- the images ----------------
// a VDK or JVC image -> { raw: its sectors (track by track, side by side), tracks, heads }; DosError when it is not one
// of 18 sectors of 256 bytes from sector 1 (a DMK, an OS-9 disk of its own geometry, a JVC with sector attributes)
export function diskSectors(bytes, name = '') {
  const format = detectDiskFormat(bytes, name);
  if (format !== 'vdk' && format !== 'jvc') throw new DosError('not a VDK or JVC disk image');
  let g;
  try { g = diskGeometry(bytes, format); } catch (e) { throw new DosError(e.message); }
  if (g.os9 || g.sectors !== SPT || g.sectorSize !== SECTOR || g.firstSector !== 1) throw new DosError('not a disk of 18 sectors of 256 bytes a track');
  const size = g.tracks * g.heads * SPT * SECTOR;
  return { raw: bytes.slice(g.headerSize, g.headerSize + size), tracks: g.tracks, heads: g.heads };
}
const checkRaw = (raw, tracks, heads) => {
  if (!Number.isInteger(tracks) || tracks < 1 || tracks > 82 || (heads !== 1 && heads !== 2) || raw.length !== tracks * heads * SPT * SECTOR) throw new DosError('the sectors do not fill the disk');
};
export function toVdk(raw, tracks, heads) {
  checkRaw(raw, tracks, heads);
  const out = new Uint8Array(12 + raw.length);
  out.set([0x64, 0x6b, 12, 0, 0x10, 0x10, 0x4d, 0x01, tracks, heads, 0, 0]);
  out.set(raw, 12);
  return out;
}
export function toJvc(raw, tracks, heads) {
  checkRaw(raw, tracks, heads);
  const header = heads === 2 ? [SPT, 2] : [];
  const out = new Uint8Array(header.length + raw.length);
  out.set(header);
  out.set(raw, header.length);
  return out;
}

// a file's name on a disk: upper case, letters and digits, at most 8 ("my game.bin" -> MYGAME), PROGRAM when none is left
export const dosName = (name) => String(name || '').replace(/\.[A-Za-z0-9]{1,4}$/, '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'PROGRAM';
const checkFile = (f) => {
  if (!/^[A-Z0-9]{1,8}$/.test(f.name) || !/^[A-Z0-9]{0,3}$/.test(f.ext || '')) throw new DosError(`a disk file's name is 1 to 8 letters or digits and its extension up to 3, not ${f.name}.${f.ext}`);
  if (!(f.data instanceof Uint8Array) || !f.data.length) throw new DosError(`${f.name}: a file of no bytes`);
};
const ascii = (s, n, pad) => { const out = new Array(n).fill(pad); for (let i = 0; i < s.length && i < n; i++) out[i] = s.charCodeAt(i); return out; };
const unpad = (bytes, pad) => String.fromCharCode(...bytes).replace(new RegExp(`${pad === 0 ? '\\0' : ' '}+$`), '');

// ---------------- DragonDOS ----------------
const DD_TRACKS = 40, DD_DIR = 20, DD_BACKUP = 16, DD_ENTRY = 25, DD_PER_SECTOR = 10, DD_FORMAT_ATTR = 0x89;
const ddSector = (raw, lsn) => raw.subarray(lsn * SECTOR, (lsn + 1) * SECTOR);
// files: [{ name, ext, data }] -> the sectors of a fresh 40-track single-sided DragonDOS disk holding them (DosError when
// they do not fit). Files are put in runs of sectors from track 21 on, then from track 0, as a run of at most 255.
export function dragonDosDisk(files) {
  const total = DD_TRACKS * SPT, raw = new Uint8Array(total * SECTOR);
  const used = new Uint8Array(total);
  for (const t of [DD_DIR, DD_BACKUP]) for (let s = 0; s < SPT; s++) used[t * SPT + s] = 1;
  const order = [...Array(total - (DD_DIR + 1) * SPT).keys()].map((i) => i + (DD_DIR + 1) * SPT).concat([...Array(DD_DIR * SPT).keys()]);
  const entries = [];
  for (const f of files) {
    checkFile(f);
    const n = Math.ceil(f.data.length / SECTOR), lsns = order.filter((l) => !used[l]).slice(0, n);
    if (lsns.length < n) throw new DosError(`${f.name}: the disk is full`);
    const blocks = [];
    for (const l of lsns) {
      used[l] = 1;
      const b = blocks[blocks.length - 1];
      if (b && b.lsn + b.count === l && b.count < 255) b.count++; else blocks.push({ lsn: l, count: 1 });
    }
    lsns.forEach((l, i) => raw.set(f.data.subarray(i * SECTOR, (i + 1) * SECTOR), l * SECTOR));
    // the file's entry and its continuations: four blocks in the first, seven in each continuation
    const chunks = [blocks.slice(0, 4)];
    for (let i = 4; i < blocks.length; i += 7) chunks.push(blocks.slice(i, i + 7));
    const first = entries.length;
    chunks.forEach((c, k) => {
      const e = new Array(DD_ENTRY).fill(0), last = k === chunks.length - 1;
      e[0] = (k ? 0x01 : 0) | (last ? 0 : 0x20);
      if (!k) { e.splice(1, 8, ...ascii(f.name, 8, 0)); e.splice(9, 3, ...ascii(f.ext || '', 3, 0)); }
      c.forEach((b, i) => { const at = (k ? 1 : 12) + i * 3; e[at] = b.lsn >> 8; e[at + 1] = b.lsn & 0xFF; e[at + 2] = b.count; });
      e[24] = last ? f.data.length % SECTOR : first + k + 1;
      entries.push(e);
    });
  }
  if (entries.length > 16 * DD_PER_SECTOR) throw new DosError('the directory is full');
  const dir = new Uint8Array(SPT * SECTOR);
  // the bitmap: a 1 for every free sector of the disk, the directory tracks used
  for (let l = 0; l < total; l++) if (!used[l]) dir[l >> 3] |= 1 << (l & 7);
  dir.set([DD_TRACKS, SPT, ~DD_TRACKS & 0xFF, ~SPT & 0xFF], 0xFC);
  for (let i = 0; i < 16 * DD_PER_SECTOR; i++) {
    const at = 2 * SECTOR + Math.floor(i / DD_PER_SECTOR) * SECTOR + (i % DD_PER_SECTOR) * DD_ENTRY;
    if (i < entries.length) dir.set(entries[i], at); else dir[at] = DD_FORMAT_ATTR;
  }
  raw.set(dir, DD_DIR * SPT * SECTOR);
  raw.set(dir, DD_BACKUP * SPT * SECTOR);
  return raw;
}
// the sectors of a DragonDOS disk -> [{ name, ext, data, sectors }] (sectors: the file's LSNs, in order), its files in
// directory order; DosError when the directory track is not DragonDOS's or an entry points off the disk
export function readDragonDos(raw) {
  const dir = raw.subarray(DD_DIR * SPT * SECTOR, (DD_DIR + 1) * SPT * SECTOR);
  if (dir.length < SPT * SECTOR) throw new DosError('no DragonDOS directory track');
  const tracks = dir[0xFC], spt = dir[0xFD];
  if (dir[0xFE] !== (~tracks & 0xFF) || dir[0xFF] !== (~spt & 0xFF) || (spt !== 18 && spt !== 36)) throw new DosError('no DragonDOS directory track');
  const total = raw.length / SECTOR;
  const entry = (i) => dir.subarray(2 * SECTOR + Math.floor(i / DD_PER_SECTOR) * SECTOR + (i % DD_PER_SECTOR) * DD_ENTRY).subarray(0, DD_ENTRY);
  const out = [];
  for (let i = 0; i < 16 * DD_PER_SECTOR; i++) {
    const e = entry(i);
    if (e[0] & 0x08) break;
    if (e[0] & 0x81) continue;   // deleted, or a continuation (read with its file)
    const blocks = [];
    let cur = e, k = 0, last = 0;
    for (let hops = 0; ; hops++) {
      const n = k ? 7 : 4, at = k ? 1 : 12;
      for (let b = 0; b < n; b++) { const lsn = (cur[at + b * 3] << 8) | cur[at + b * 3 + 1], count = cur[at + b * 3 + 2]; if (count) blocks.push({ lsn, count }); }
      if (!(cur[0] & 0x20)) { last = cur[24]; break; }
      if (cur[24] >= 16 * DD_PER_SECTOR || hops > 160) throw new DosError('a directory entry continues off the directory');
      cur = entry(cur[24]); k++;
      if (!(cur[0] & 0x01)) throw new DosError('a directory entry continues into one that is not a continuation');
    }
    const sectors = [];
    for (const b of blocks) for (let j = 0; j < b.count; j++) { if (b.lsn + j >= total) throw new DosError('a file runs off the disk'); sectors.push(b.lsn + j); }
    if (!sectors.length) continue;
    const size = (sectors.length - 1) * SECTOR + (last || SECTOR), data = new Uint8Array(size);
    sectors.forEach((l, j) => data.set(ddSector(raw, l).subarray(0, Math.min(SECTOR, size - j * SECTOR)), j * SECTOR));
    out.push({ name: unpad(e.subarray(1, 9), 0), ext: unpad(e.subarray(9, 12), 0), data, sectors });
  }
  return out;
}

// ---------------- RS-DOS ----------------
const RS_TRACKS = 35, RS_DIR = 17, RS_GRANULES = 68, RS_GRAN = 9, RS_ENTRY = 32;
// Disk BASIC's directory is sectors 3 to 11 (72 entries): the writer stays inside it. The reader looks through sectors 3
// to 18 as MAME's does (it stops at the first $FF entry, which a Disk BASIC disk has by sector 11).
export const RS_DIR_ENTRIES = 72;
const granuleAt = (g) => ((Math.floor(g / 2) + (g >= 34 ? 1 : 0)) * SPT + (g % 2) * RS_GRAN) * SECTOR;
const RS_TYPES = { basic: 0, data: 1, binary: 2, text: 3 };
// files: [{ name, ext, type: 'basic' | 'data' | 'binary' | 'text', ascii, data }] -> the sectors of a fresh 35-track
// RS-DOS disk holding them (DosError when they do not fit), each in granules from the first free one
export function rsDosDisk(files) {
  const raw = new Uint8Array(RS_TRACKS * SPT * SECTOR).fill(0xFF);
  const fat = new Uint8Array(RS_GRANULES).fill(0xFF);
  const dirAt = (RS_DIR * SPT + 2) * SECTOR;
  if (files.length > RS_DIR_ENTRIES) throw new DosError('the directory is full');
  files.forEach((f, k) => {
    checkFile(f);
    if (!(f.type in RS_TYPES)) throw new DosError(`${f.name}: a file type is basic, data, binary or text`);
    const n = Math.ceil(f.data.length / (RS_GRAN * SECTOR)), grans = [];
    for (let g = 0; g < RS_GRANULES && grans.length < n; g++) if (fat[g] === 0xFF) grans.push(g);
    if (grans.length < n) throw new DosError(`${f.name}: the disk is full`);
    grans.forEach((g, i) => {
      const part = f.data.subarray(i * RS_GRAN * SECTOR, (i + 1) * RS_GRAN * SECTOR);
      raw.set(part, granuleAt(g));
      fat[g] = i < grans.length - 1 ? grans[i + 1] : 0xC0 + Math.ceil(part.length / SECTOR);
    });
    const lastBytes = f.data.length % SECTOR || SECTOR;
    const e = [...ascii(f.name, 8, 0x20), ...ascii(f.ext || '', 3, 0x20), RS_TYPES[f.type], f.ascii ? 0xFF : 0x00, grans[0], lastBytes >> 8, lastBytes & 0xFF, ...new Array(16).fill(0)];
    raw.set(e, dirAt + k * RS_ENTRY);
  });
  raw.set(fat, (RS_DIR * SPT + 1) * SECTOR);
  return raw;
}
// the sectors of an RS-DOS disk -> [{ name, ext, type, ascii, data }], in directory order; DosError when an entry's
// granules are not a chain on the disk
export function readRsDos(raw) {
  if (raw.length < RS_TRACKS * SPT * SECTOR) throw new DosError('not an RS-DOS disk: too few tracks');
  const fat = raw.subarray((RS_DIR * SPT + 1) * SECTOR, (RS_DIR * SPT + 1) * SECTOR + RS_GRANULES);
  const types = Object.keys(RS_TYPES), out = [];
  for (let i = 0; i < 16 * 8; i++) {
    const e = raw.subarray((RS_DIR * SPT + 2) * SECTOR + i * RS_ENTRY, (RS_DIR * SPT + 2) * SECTOR + (i + 1) * RS_ENTRY);
    if (e[0] === 0xFF) break;
    if (e[0] === 0x00) continue;
    const parts = [];
    let g = e[13];
    for (let hops = 0; ; hops++) {
      if (g >= RS_GRANULES || hops >= RS_GRANULES) throw new DosError('a file\'s granules run off the disk');
      const next = fat[g];
      if (next >= 0xC0 && next <= 0xC9) {
        // as MAME reads them: $C0 (no sectors) counts as one ($C1, max(v, $C1)), and 0 bytes in the last sector as 256
        const sectors = Math.max(next - 0xC0, 1), lastBytes = ((e[14] << 8) | e[15]) || SECTOR;
        if (lastBytes > SECTOR) throw new DosError('a file\'s last granule is damaged');
        parts.push(raw.subarray(granuleAt(g), granuleAt(g) + (sectors - 1) * SECTOR + lastBytes));
        break;
      }
      if (next >= RS_GRANULES) throw new DosError('a file\'s granules are not a chain');
      parts.push(raw.subarray(granuleAt(g), granuleAt(g) + RS_GRAN * SECTOR));
      g = next;
    }
    const data = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) { data.set(p, o); o += p.length; }
    out.push({ name: unpad(e.subarray(0, 8), 0x20), ext: unpad(e.subarray(8, 11), 0x20), type: types[e[11]] || 'data', ascii: e[12] === 0xFF, data });
  }
  return out;
}

// Does DragonDOS BOOT this disk? BOOT reads track 0 sector 3 (the boot sector) and runs it only when it starts with
// "OS", exactly those two bytes ($4F $53; DragonDOS 1.2, BOOT: the boot sector's signature). The ONE home of this
// rule. -> boolean; false for a disk that isn't 18 sectors of 256
export function dragonBootable(bytes, name) {
  let raw;
  try { ({ raw } = diskSectors(bytes, name)); } catch (e) { if (e instanceof DosError) return false; throw e; }
  return raw.length >= 3 * SECTOR && raw[2 * SECTOR] === 0x4F && raw[2 * SECTOR + 1] === 0x53;
}
// The program a disk starts with on the built-in firmware (and when a program file's link starts it): the first
// machine-code file in its directory (DragonDOS: any binary; RS-DOS: a file of type 2) that has a start address, read
// off the disk here as its DOS would load it, so no DOS ROM is needed. A heuristic: a disk whose loader is not its first
// binary starts the wrong one. -> { segments, exec, name, ext } (the file's directory name) or null.
// A DragonDOS binary shorter than its header says (formats.identify's error) ends the search: it is the program the
// rule picks, and it can't load, so no other file is started in its place. That is a DiskProgramError naming the file
// and how many bytes it lacks, for the caller to say why the disk starts nothing.
export class DiskProgramError extends DosError {}
export function diskProgram(bytes, name, family) {
  let files = [];
  try {
    const { raw } = diskSectors(bytes, name);
    files = family === 'coco' ? readRsDos(raw).filter((f) => f.type === 'binary') : readDragonDos(raw);
  } catch (e) { if (!(e instanceof DosError)) throw e; }
  for (const f of files) {
    const d = formats.identify(`${f.name}.BIN`, f.data);
    if (d.kind === 'binary' && !d.basic && d.exec != null) return { segments: d.segments, exec: d.exec, name: f.name, ext: f.ext || '' };
    if (family !== 'coco' && d.error && !d.basic) throw new DiskProgramError(`${f.ext ? `${f.name}.${f.ext}` : f.name} is ${d.error}`);
  }
  return null;
}
// diskProgram, with why there is none -> { program: diskProgram's answer, why: the DiskProgramError's message or null }
export function diskProgramOf(bytes, name, family) {
  try { return { program: diskProgram(bytes, name, family), why: null }; } catch (e) {
    if (!(e instanceof DiskProgramError)) throw e;
    return { program: null, why: e.message };
  }
}
