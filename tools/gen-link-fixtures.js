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
  // The version 6 moment's bytes are the COMMITTED fixture's, carried through the generator unchanged: a later build
  // cannot write a version 6 file any more (its saveState is version 7), so the file is read from tests/fixtures/links
  // and written back as it was when regenerating into another folder. link-freeze pins those bytes by hash; a fixture
  // whose bytes changed here would fail it. (tools/gen-link-fixtures.js never regenerates an existing fixture, so this
  // is only ever read when the folder is new.)
  const v6File = path.join(__dirname, '../tests/fixtures/links/z1-v6-moment.json');
  if (!fs.existsSync(v6File)) throw new Error(`z1-v6-moment.json must exist in ${path.dirname(v6File)}: its bytes are the version 6 fixture's, and this build cannot write a version 6 file`);
  const V6_Z = JSON.parse(fs.readFileSync(v6File, 'utf8')).z;
  // The version 7 moment's bytes are pinned the same way, for the same reason: once a later build's saveState moves to
  // version 8, it can no longer write a version 7 file, so the fixture must not come from the CURRENT build's
  // `file.moment` (which would then be version 8 and would stop being a version 7 file at all). It is read from
  // tests/fixtures/links and carried through unchanged; link-freeze pins those bytes by hash. (As with v6, this is
  // only ever read when the folder is new -- an existing fixture is never regenerated.)
  const v7File = path.join(__dirname, '../tests/fixtures/links/z1-v7-moment.json');
  if (!fs.existsSync(v7File)) throw new Error(`z1-v7-moment.json must exist in ${path.dirname(v7File)}: its bytes are the version 7 fixture's, and a later build cannot write a version 7 file`);
  const V7_Z = JSON.parse(fs.readFileSync(v7File, 'utf8')).z;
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
  // the Dragon 32 moment as 0.4.2 took it, before that model offered the ssc option: the config left OUT of the
  // snapshot (as an older build wrote it), so the file has no ssc key and opening it reads the power-on default.
  // The bytes are the committed fixture's; a build that regenerated them differently would fail link-freeze.
  const dragon32 = new Emu.Session({ store: Emu.memoryStore() });
  dragon32.switchMachine('dragon32', undefined, { menu: false });
  dragon32.inject(FILL, 0x7000);
  dragon32.runFrames(5);
  const d32snap = dragon32.shownMachine.snapshot();
  const d32config = Object.assign({}, d32snap.config);
  delete d32config.ssc;   // the key 0.4.2 did not write
  const d32meta = { name: 'Dragon 32', taken: '2026-11-27T00:00:00Z', program: null };
  const d32link = await Emu.encodeLongLink(Object.assign({}, d32snap, { config: d32config }), d32meta);
  // the Dynacom MX-1600, the same fill, its config without ssc (that clone gained the option on the stage)
  const mx = new Emu.Session({ store: Emu.memoryStore() });
  mx.switchMachine('mx1600', undefined, { menu: false });
  mx.inject(FILL, 0x7000);
  mx.runFrames(5);
  const mxSnap = mx.shownMachine.snapshot();
  const mxConfig = Object.assign({}, mxSnap.config);
  delete mxConfig.ssc;
  const mxLink = await Emu.encodeLongLink(Object.assign({}, mxSnap, { config: mxConfig }), { name: 'Dynacom MX-1600', taken: '2026-11-27T00:00:00Z', program: null });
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
    // 0.4.2: a Dragon 32 moment before that model offered ssc (its config carries no ssc key)
    'z1-dragon32-v042-before-ssc.json': { what: 'a long link (#z=) holding a Dragon 32 moment taken on 0.4.2, before the model offered ssc', format: { linkByte0: Emu.LONG_LINK_VERSION, snapshotVersion: d32snap.version }, machine: 'dragon32', z: b64(d32link) },
    // 0.4.2: the same for the Dynacom MX-1600, a clone that gained ssc on the stage
    'z1-mx1600-v042-before-ssc.json': { what: 'a long link (#z=) holding a Dynacom MX-1600 moment taken on 0.4.2, before the model offered ssc', format: { linkByte0: Emu.LONG_LINK_VERSION, snapshotVersion: mxSnap.version }, machine: 'mx1600', z: b64(mxLink) },
    // 0.4.3: a moment in snapshot version 6, the first layout with the DAC's held level (`dacLevel`): a version 6 file
    // must keep opening, as versions 1 to 5 do (the earlier moment fixtures carry version 4 and a file without the key,
    // and the tape fix's version 5 carries the tape layout 3). The version and the bytes are FIXED here, not taken
    // from `file.moment` (which is the current build's, now version 7): a fixture regenerated for a later version
    // would stop being a version 6 file at all.
    'z1-v6-moment.json': { what: 'a long link (#z=) holding a moment in snapshot version 6', format: { linkByte0: Emu.LONG_LINK_VERSION, snapshotVersion: 6 }, machine: 'dragon64', z: V6_Z },
    // 0.4.3: a moment in snapshot version 7, the first layout with each PIA's C2 output latch (`outC2`): a version 7
    // file opens with its latches, and a version 1 to 6 file derives them from its control bytes (tests/state.test.js).
    // The version and the bytes are FIXED here, as v6's are, not taken from `file.moment` (the current build's, which
    // moves to the next version after this one).
    'z1-v7-moment.json': { what: 'a long link (#z=) holding a moment in snapshot version 7', format: { linkByte0: Emu.LONG_LINK_VERSION, snapshotVersion: 7 }, machine: 'dragon64', z: V7_Z },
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
