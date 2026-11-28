#!/usr/bin/env node
// The golden share links (tests/fixtures/links/), generated ONCE per format version and committed; tests/link-freeze
// .test.js opens each and checks what comes back, and fails if a fixture's bytes change. Never regenerate an existing
// fixture: a format that changes gets a NEW fixture beside the old ones (the old must still open: AGENTS.md, "Formats
// are frozen"). No ROMs: the moments run on the built-in firmware, the program is plain text.
//   node tools/gen-link-fixtures.js [DIR]      writes the fixtures that are not there yet, and says which exist
// DIR is the committed fixtures' folder by default. tests/link-freeze.test.js passes a temporary copy instead: a test
// run must never be able to touch the tracked fixtures, whatever state the overwrite guard is in.
// Each file is JSON: { what, format, machine, ... } with the link's bytes in base64url (a long link's fragment after
// #z=) or a short link's sealed object and its key (base64url), as the store would serve it.
const fs = require('fs'), path = require('path');
const Emu = require('../tests/load')();

const DIR = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, '../tests/fixtures/links');
const BASE = 'https://cloadm.dev/play/';
// the moment: our own 14-byte program on the Dragon 64's built-in firmware, filling the text screen with "A"
// (LDX #$0400 / LDA #$41 / STA ,X+ / CMPX #$0600 / BNE back to the STA / BRA *), run until it sits in its last loop
const FILL = [{ addr: 0x7000, data: Uint8Array.from([0x8E, 0x04, 0x00, 0x86, 0x41, 0xA7, 0x80, 0x8C, 0x06, 0x00, 0x26, 0xF9, 0x20, 0xFE]) }];
// the program: plain text in a Dragon's BASIC (load_basic's form)
const PROGRAM = '10 REM GOLDEN\n20 FOR I=1 TO 3:PRINT "Hi";I:NEXT\n30 GOTO 20';
// the LIZA postcard (0.4): three lines typed to LIZA on a Dragon 64, as READLN keeps them
const POSTCARD = { machine: 'dragon64', lines: ['I MISS MY DRAGON', 'BECAUSE IT WAS MAGIC', 'YOU ARE A COMPUTER'] };
// a program's source (0.4): the same fill as the moment's, as assembly, and the crc of what it builds to
const SOURCE = '        ORG     $7000\nSTART   LDX     #$0400\n        LDA     #$41\nLOOP    STA     ,X+\n        CMPX    #$0600\n        BNE     LOOP\nDONE    BRA     DONE\n        END     START\n';

// a type-in (0.4.3): the program, with where it is from, opened as a type-in (the program link's format version 2)
const TYPE_IN_SOURCE = 'Dragon User, June 1983, p. 34';
// a program file (0.4.3): the moment's fill as a tape of our own (one machine-code file, FILL, at $7000), for the
// Dragon 64's built-in firmware, started when the link opens
const FILE_CAS = () => Emu.buildCas([{ name: 'FILL', type: 'binary', load: 0x7000, exec: 0x7000, data: FILL[0].data }], { family: 'dragon' });

async function main() {
  const s = new Emu.Session({ store: Emu.memoryStore() });
  s.switchMachine('dragon64', undefined, { menu: false });
  s.inject(FILL, 0x7000);
  s.runFrames(5);
  const file = await s.shareFile(new Date('2026-11-25T00:00:00Z'));
  const long = await Emu.encodeLongLink(file.moment.snap, file.moment.meta);
  const program = await Emu.encodeProgramLink({ machine: 'dragon64', config: { cpu: '6809', ram: 64, ssc: 'none' }, text: PROGRAM });
  const sealedMoment = await Emu.sealMoment(file.bytes, Emu.SEALED_KIND.moment);
  const sealedProgram = await Emu.sealMoment(program, Emu.SEALED_KIND.program);
  const programV2 = await Emu.encodeProgramLink({ machine: 'dragon64', config: { cpu: '6809', ram: 64, ssc: 'none' }, text: PROGRAM, source: TYPE_IN_SOURCE, typeIn: true });
  const sealedProgramV2 = await Emu.sealMoment(programV2, Emu.SEALED_KIND.program);
  const postcard = await Emu.encodePostcardLink(POSTCARD);
  const sealedPostcard = await Emu.sealMoment(postcard, Emu.SEALED_KIND.postcard);
  const built = Emu.assemble(SOURCE, '6809');
  const source = await Emu.encodeSourceLink({ machine: 'dragon64', config: { cpu: '6809', ram: 64, ssc: 'none' }, name: 'fill.asm', source: SOURCE, crc: Emu.sourceCrc(built.segments, built.exec) });
  const sealedSource = await Emu.sealMoment(source, Emu.SEALED_KIND.source);
  const programFile = await Emu.encodeFileLink({ machine: 'dragon64', config: { cpu: '6809', ram: 64, ssc: 'none' }, basic: 'builtin', name: 'FILL.CAS', type: 'cas', autorun: true, bytes: FILE_CAS() });
  const b64 = (u8) => Buffer.from(u8).toString('base64url');
  const fixtures = {
    'z1-moment.json': { what: 'a long link (#z=) holding a moment', format: { linkByte0: Emu.LONG_LINK_VERSION, snapshotVersion: file.moment.snap.version }, machine: 'dragon64', z: b64(long) },
    'z2-program.json': { what: 'a long link (#z=) holding a BASIC program', format: { linkByte0: Emu.PROGRAM_LINK_VERSION, programFormat: 1 }, machine: 'dragon64', z: b64(program) },
    'sealed1-moment.json': { what: 'a short link\'s sealed object holding a moment (.cloadm)', format: { sealedVersion: Emu.SEALED_VERSION, kind: Emu.SEALED_KIND.moment, snapshotVersion: file.moment.snap.version },
      machine: 'dragon64', sealed: b64(sealedMoment.sealed), key: sealedMoment.key },
    'sealed1-program.json': { what: 'a short link\'s sealed object holding a BASIC program', format: { sealedVersion: Emu.SEALED_VERSION, kind: Emu.SEALED_KIND.program, programFormat: 1 },
      machine: 'dragon64', sealed: b64(sealedProgram.sealed), key: sealedProgram.key },
    'z3-postcard.json': { what: 'a long link (#z=) holding a LIZA postcard', format: { linkByte0: Emu.POSTCARD_LINK_VERSION, postcardFormat: 1 }, machine: 'dragon64', z: b64(postcard) },
    'sealed1-postcard.json': { what: 'a short link\'s sealed object holding a LIZA postcard', format: { sealedVersion: Emu.SEALED_VERSION, kind: Emu.SEALED_KIND.postcard, postcardFormat: 1 },
      machine: 'dragon64', sealed: b64(sealedPostcard.sealed), key: sealedPostcard.key },
    'z4-source.json': { what: 'a long link (#z=) holding a program\'s source', format: { linkByte0: Emu.SOURCE_LINK_VERSION, sourceFormat: 1 }, machine: 'dragon64', z: b64(source) },
    'sealed1-source.json': { what: 'a short link\'s sealed object holding a program\'s source', format: { sealedVersion: Emu.SEALED_VERSION, kind: Emu.SEALED_KIND.source, sourceFormat: 1 },
      machine: 'dragon64', sealed: b64(sealedSource.sealed), key: sealedSource.key },
    'z2-program-v2.json': { what: 'a long link (#z=) holding a BASIC program with its source, as a type-in (program format 2)', format: { linkByte0: Emu.PROGRAM_LINK_VERSION, programFormat: 2 }, machine: 'dragon64', z: b64(programV2) },
    'sealed1-program-v2.json': { what: 'a short link\'s sealed object holding a BASIC program with its source, as a type-in (program format 2)', format: { sealedVersion: Emu.SEALED_VERSION, kind: Emu.SEALED_KIND.program, programFormat: 2 },
      machine: 'dragon64', sealed: b64(sealedProgramV2.sealed), key: sealedProgramV2.key },
    // (never sealed: a program file is a long link only)
    'z5-file.json': { what: 'a long link (#z=) holding a program file (a tape)', format: { linkByte0: Emu.FILE_LINK_VERSION, fileFormat: 1 }, machine: 'dragon64', z: b64(programFile) },
  };
  fs.mkdirSync(DIR, { recursive: true });
  for (const [name, value] of Object.entries(fixtures)) {
    const f = path.join(DIR, name);
    if (fs.existsSync(f)) { console.log(`${name}: exists, kept (a fixture is never regenerated)`); continue; }
    fs.writeFileSync(f, JSON.stringify(value, null, 1) + '\n');
    console.log(`${name}: written`);
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
