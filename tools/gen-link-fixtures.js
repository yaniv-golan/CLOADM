#!/usr/bin/env node
// The golden share links of the 0.4.3 link format (tests/fixtures/links/l6v1-*.json and sealed2-*.json), generated
// ONCE per format version and committed; tests/link-freeze.test.js opens each, checks what comes back, and fails if
// a fixture's bytes change. Never regenerate an existing fixture: a format that changes (a new header v, a new byte 0,
// a new sealed version) gets NEW fixtures beside the old ones, which must still open (AGENTS.md, "Formats are frozen").
// No ROMs: the programs are our own, and run on the built-in firmware or our stand-in BASIC (tests/fixtures/basic-standin.js).
//   node tools/gen-link-fixtures.js [DIR]      writes the fixtures that are not there yet, and says which exist
// DIR is the committed fixtures' folder by default. tests/link-freeze.test.js passes a temporary copy instead: a
// test run must never be able to touch the tracked fixtures, whatever state the overwrite guard is in.
// Each file is JSON: { what, format, machine, ... } with the link's bytes in base64url (a long link's fragment after
// #z=) or a short link's sealed object and its key (base64url), as the store would serve it.
// (The formats before 0.4.3 were retired before 0.4.3 was released; tests/fixtures/old-links/ keeps one link of each,
// which a page only recognises, to say so. This tool never wrote them in their place.)
const fs = require('fs'), path = require('path');
const Emu = require('../tests/load')();
const L = require('../js/media/link.js');

const DIR = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, '../tests/fixtures/links');
const enc = (t) => new TextEncoder().encode(t);
// the fill: our own 14-byte program, position-independent, filling the text screen ($0400-$05FF) with "A"
// (LDX #$0400 / LDA #$41 / STA ,X+ / CMPX #$0600 / BNE back to the STA / BRA *)
const FILL = Uint8Array.from([0x8E, 0x04, 0x00, 0x86, 0x41, 0xA7, 0x80, 0x8C, 0x06, 0x00, 0x26, 0xF9, 0x20, 0xFE]);
// a BASIC program in a Dragon's BASIC (load_basic's form), and where it is from
const LISTING = '10 REM GOLDEN\n20 FOR I=1 TO 3:PRINT "Hi";I:NEXT\n30 GOTO 20';
const CREDIT = 'Dragon User, June 1983, p. 34';
// three lines typed to LIZA, as READLN keeps them
const POSTCARD = ['I MISS MY DRAGON', 'BECAUSE IT WAS MAGIC', 'YOU ARE A COMPUTER'];
// the fill as assembly, 9 lines
const SOURCE = '        ORG     $7000\nSTART   LDX     #$0400\n        LDA     #$41\nLOOP    STA     ,X+\n        CMPX    #$0600\n        BNE     LOOP\nDONE    BRA     DONE\n        END     START\n';
const D64 = { cpu: '6809', ram: 64, ssc: 'none' };
const COCO = { cpu: '6809', ram: 64 };
const link = (machine, config, firmware, start, extra = {}) => Object.assign({ v: 1, machine, config, firmware }, extra, { open: L.startOpening(start) });

async function main() {
  // the moment: the fill run on a Dragon 64's built-in firmware until it sits in its last loop
  const s = new Emu.Session({ store: Emu.memoryStore() });
  s.switchMachine('dragon64', undefined, { menu: false });
  s.inject([{ addr: 0x7000, data: FILL }], 0x7000);
  s.runFrames(5);
  const shared = await s.shareFile(new Date('2026-11-29T00:00:00Z'));
  const moment = Object.assign({ v: 1, firmware: 'builtin' }, L.momentOpening(shared.moment.snap, null));
  const built = Emu.assemble(SOURCE, '6809');
  const links = {
    moment,
    basic: link('dragon64', D64, 'roms', { files: [{ name: 'GOLDEN.BAS', type: 'bas', data: enc(LISTING), put: 'program' }], steps: ['RUN'] }, { about: { credit: CREDIT } }),
    typein: link('dragon64', D64, 'roms', { type: { lines: LISTING.split('\n'), into: 'basic' } }, { about: { credit: CREDIT } }),
    postcard: link('dragon64', D64, 'builtin', { program: 'liza', type: { lines: POSTCARD, into: 'liza' } }),
    source: link('dragon64', D64, 'builtin', { files: [{ name: 'fill.asm', type: 'asm', data: enc(SOURCE), put: 'assembler' }], build: { crc: Emu.sourceCrc(built.segments, built.exec) } }),
    // a tape of our own (one machine-code file, FILL, load and exec $7000) for the Dragon 64's built-in firmware, which
    // has no BASIC to type steps into: Run starts it
    tape: link('dragon64', D64, 'builtin', {
      files: [{ name: 'FILL.CAS', type: 'cas', data: Emu.buildCas([{ name: 'FILL', type: 'binary', load: 0x7000, exec: 0x7000, data: FILL }], { family: 'dragon' }), put: 'deck' }],
    }, { about: { title: 'Fill', notes: 'It fills the screen with A, then waits.' }, hints: { input: { stick: 'right' } } }),
    // an RS-DOS disk of our own holding one ASCII BASIC program, HELLO.BAS, on a CoCo's own ROMs with Disk BASIC
    disk: link('coco', COCO, 'roms', {
      files: [{ name: 'HELLO.DSK', type: 'dsk', data: Emu.rsDosDisk([{ name: 'HELLO', ext: 'BAS', type: 'basic', ascii: true, data: enc('10 PRINT "HELLO"\r') }]), put: 'drive', drive: 0 }],
      dos: 'rsdos', steps: ['RUN"HELLO"'],
    }),
    // a Program Pak of our own: the fill, at the cartridge's $C000, on a CoCo's built-in firmware
    cart: link('coco', COCO, 'builtin', { files: [{ name: 'FILL.ROM', type: 'rom', data: FILL, put: 'cart' }], cart: { board: 'auto' } }),
  };
  const b64 = (u8) => Buffer.from(u8).toString('base64url');
  const fixtures = {};
  const long = async (name, what) => {
    const bytes = await L.encodeLink(links[name]);
    fixtures[`l6v1-${name}.json`] = { what, format: { linkFormat: L.LINK_FORMAT, v: L.LINK_V, label: L.labelOf(links[name]) }, machine: links[name].machine, z: b64(bytes) };
  };
  const sealed = async (name, what) => {
    const out = await L.sealedLink(links[name]);
    fixtures[`sealed2-${name}.json`] = { what, format: { sealedVersion: Emu.LINK_SEALED_VERSION, label: out.label, linkFormat: L.LINK_FORMAT, v: L.LINK_V }, machine: links[name].machine, sealed: b64(out.sealed), key: out.key };
  };
  await long('moment', 'a long link (#z=) holding a moment: the fill on a Dragon 64, built-in firmware');
  await sealed('moment', 'a short link\'s sealed object holding the same moment');
  await long('basic', 'a long link holding a 3-line BASIC program for a Dragon 64, its credit set; Run types RUN');
  await long('typein', 'a long link holding the same program as a type-in');
  await long('postcard', 'a long link holding a LIZA postcard of three lines');
  await sealed('postcard', 'a short link\'s sealed object holding the same postcard');
  await long('source', 'a long link holding the fill as 9 lines of assembly, with its crc');
  await long('tape', 'a long link holding FILL.CAS for a Dragon 64 (built-in firmware: no steps, Run starts it); stick right; a title and notes');
  await sealed('tape', 'a short link\'s sealed object holding the same tape');
  await long('disk', 'a long link holding an RS-DOS disk (HELLO.BAS) for a 64K CoCo on its own ROMs: dos rsdos, RUN"HELLO"');
  await long('cart', 'a long link holding a Program Pak (the fill) for a 64K CoCo, built-in firmware, board auto');
  fs.mkdirSync(DIR, { recursive: true });
  for (const [name, value] of Object.entries(fixtures)) {
    const f = path.join(DIR, name);
    if (fs.existsSync(f)) { console.log(`${name}: exists, kept (a fixture is never regenerated)`); continue; }
    fs.writeFileSync(f, JSON.stringify(value, null, 1) + '\n');
    console.log(`${name}: written`);
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
