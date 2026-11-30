// Run: node tests/link-grammar.test.js
//
// The step grammar of the 0.4.3 link (js/media/link.js checkLinkStep; docs/automation.md, "Link format (0.4.3)"): the
// commands a link may type on Run, and nothing else. Every allowed form is accepted with what it needs (a DOS, RS-DOS,
// DragonDOS, the CoCo 3); every refused verb, a program line, lower case, control codes, a step over 64 characters
// and a seventh step make the link damaged; a type-in's lines must be numbered program lines. The expected answers
// are written out here, never produced by the code under test.
const Emu = require('./load')();
const L = require('../js/media/link.js');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const step = (s) => { try { return L.checkLinkStep(s); } catch (e) { return e; } };

// ---- every allowed form, with what it needs ----
const ALLOWED = [
  ['CLOAD', null], ['CLOAD"GAME"', null], ['CLOADM', null], ['CLOADM"ZAXXON"', null], ['EXEC', null], ['EXEC 49152', null], ['EXEC &HBF49', null],
  ['EXEC 65535', null], ['EXEC &HFFFF', null], ['RUN', null], ['RUN"HELLO"', 'dos'], ['RUN"HELLO.BAS"', 'dos'], ['RUN"A"', 'dos'], ['RUN"ABCDEFGH.BAS"', 'dos'],
  ['RUN"DIR/A_B-1"', 'dos'], ['LOADM"GAME"', 'rsdos'], ['LOADM"GAME":EXEC', 'rsdos'], ['LOAD"MENU.BAS"', 'dragondos'],
  ['DIR', 'dos'], ['DRIVE 0', 'dos'], ['DRIVE 3', 'dos'], ['DOS', 'rsdos'], ['BOOT', 'dragondos'],
  ['PCLEAR 1', 'dragoncoco'], ['PCLEAR 8', 'dragoncoco'], ['CLEAR 200', null], ['CLEAR 200,&H7FFF', null], ['CLEAR 1000,32767', null],
  ['WIDTH 32', 'coco3'], ['WIDTH 40', 'coco3'], ['WIDTH 80', 'coco3'],
];
for (const [s, needs] of ALLOWED) {
  const r = step(s);
  check(`allowed: ${s} (needs ${needs || 'nothing'})`, !(r instanceof Error) && r.needs === needs, r instanceof Error ? r.message : JSON.stringify(r));
}

// ---- refused: every verb the design lists, and the near misses ----
const REFUSED = [
  'CSAVE', 'CSAVE"X"', 'CSAVEM"X",1,2,3', 'SAVE"X"', 'SAVEM"X",1,2,3', 'KILL"X"', 'RENAME"A"TO"B"', 'DSKINI0', 'DSKINI 0', 'BACKUP 0 TO 1', 'COPY"A"TO"B"',
  'WRITE#1,A', 'PRINT#-1,A', 'DSKO$0,1,1,A$,B$', 'OPEN"O",#1,"X"', 'CLOSE', 'NEW', 'POKE 65497,0', 'POKE&HFFD9,0',
  // a program line, in any shape
  '10 PRINT"HI"', '10', ' 10 RUN', '63999 END',
  // lower case, control codes, characters outside ASCII
  'cload', 'Run', 'RUN"hello"', 'CLOAD\r', 'RUN\n', 'EXEC\t', 'CLOAD"É"',
  // near misses of allowed forms
  'CLOAD ', ' CLOAD', 'CLOAD "X"', 'CLOAD"X', 'RUN"X":RUN', 'RUN:RUN', 'EXEC  49152', 'EXEC 65536', 'EXEC &H10000', 'EXEC &HBF49X', 'EXEC -1', 'EXEC 0x7000',
  'RUN"ABCDEFGHIJKLM"', 'RUN""', 'RUN"A B"', 'RUN"A,B"', 'RUN"A:B"', 'DRIVE 4', 'DRIVE1', 'PCLEAR 0', 'PCLEAR 9', 'WIDTH 64', 'CLEAR', 'CLEAR 70000', 'CLEAR 200,',
  'LOADM"X":EXEC 1', 'LOAD"X",R', 'DOS 1', 'BOOT 0', 'DIR 0', 'LIST', 'CONT', 'GOTO 10', 'MOTORON', 'AUDIOON', 'SOUND 1,1', 'PLAY"C"',
  '', 'X'.repeat(65), `RUN"${'A'.repeat(12)}"${' '.repeat(50)}`,
];
for (const s of REFUSED) {
  const r = step(s);
  check(`refused: ${JSON.stringify(s)}`, r instanceof L.LinkError && r.reason === 'invalid', r instanceof Error ? r.message : JSON.stringify(r));
}
check('refused: a step that isn\'t a string', [null, 1, ['RUN'], { s: 'RUN' }].every((v) => step(v) instanceof L.LinkError));
check('a step of exactly 64 characters is measured, one of 65 is refused for its length', /at most 64/.test(step('A'.repeat(65)).message) && L.LINK_STEP_MAX === 64);
check('a program line is refused as one', /program line/.test(step('10 PRINT"HI"').message));
check('lower case is refused as such', /upper case/.test(step('run').message));

// ---- in a link: the count, the DOS each step needs, and the type-in's lines ----
(async () => {
  const cas = Emu.buildCas([{ name: 'FILL', type: 'binary', load: 0x7000, exec: 0x7000, data: Uint8Array.of(0x20, 0xFE) }], { family: 'dragon' });
  const disk = (lineage) => (lineage === 'coco' ? Emu.rsDosDisk : Emu.dragonDosDisk)([{ name: 'HELLO', ext: 'BAS', type: 'basic', ascii: true, data: new TextEncoder().encode('10 PRINT"HI"\r') }]);
  const link = (machine, start, firmware = 'roms') => ({ v: 1, machine, config: {}, firmware, open: L.startOpening(start) });
  const makes = async (l) => { try { return await L.encodeLink(l); } catch (e) { return e; } };
  const tape = (steps) => link('dragon64', { files: [{ name: 'FILL.CAS', type: 'cas', data: cas, put: 'deck' }], steps });
  check('6 steps: made', (await makes(tape(['PCLEAR 1', 'CLEAR 200', 'CLOADM', 'EXEC', 'CLOAD', 'RUN']))) instanceof Uint8Array);
  const seven = await makes(tape(['CLOAD', 'RUN', 'CLOAD', 'RUN', 'CLOAD', 'RUN', 'CLOAD']));
  check('7 steps: refused', seven instanceof L.LinkError && /at most 6/.test(seven.detail), seven.detail);
  const killer = await makes(tape(['CLOADM', 'KILL"X"']));
  check('a link with KILL among its steps: refused', killer instanceof L.LinkError && killer.reason === 'invalid', killer.detail);
  const onDisk = (machine, dos, steps) => link(machine, { files: [{ name: 'HELLO.DSK', type: 'dsk', data: disk(Emu.profiles[machine].lineage), put: 'drive', drive: 0 }], dos, steps });
  for (const [what, l, ok] of [
    ['LOADM on RS-DOS', onDisk('coco', 'rsdos', ['LOADM"HELLO":EXEC']), true], ['DOS on RS-DOS', onDisk('coco', 'rsdos', ['DOS']), true],
    ['LOAD on DragonDOS', onDisk('dragon64', 'dragondos', ['LOAD"HELLO.BAS"']), true], ['BOOT on Delta DOS', onDisk('dragon64', 'deltados', ['BOOT']), true],
    ['DIR and DRIVE 1 on DragonDOS', onDisk('dragon64', 'dragondos', ['DRIVE 1', 'DIR']), true],
    ['LOADM on DragonDOS', onDisk('dragon64', 'dragondos', ['LOADM"HELLO"']), false], ['BOOT on RS-DOS', onDisk('coco', 'rsdos', ['BOOT']), false],
    ['DOS on DragonDOS', onDisk('dragon64', 'dragondos', ['DOS']), false], ['DIR without a DOS', tape(['DIR']), false],
    ['WIDTH 80 on a CoCo 3', onDisk('coco3', 'rsdos', ['WIDTH 80', 'RUN"HELLO"']), true], ['WIDTH 80 on a CoCo 2', onDisk('coco', 'rsdos', ['WIDTH 80']), false],
    ['RUN"HELLO" with a DOS', onDisk('dragon64', 'dragondos', ['RUN"HELLO"']), true], ['RUN"HELLO" from a tape, without a DOS', tape(['CLOAD', 'RUN"HELLO"']), false],
    ['PCLEAR 4 on a Dragon 64', tape(['PCLEAR 4', 'CLOADM', 'EXEC']), true], ['PCLEAR 4 on a CoCo', link('coco', { files: [{ name: 'FILL.CAS', type: 'cas', data: cas, put: 'deck' }], steps: ['PCLEAR 4'] }), true],
    ['PCLEAR on an MC-10 (its BASIC has none)', link('mc10', { files: [{ name: 'P.BIN', type: 'bin', data: Uint8Array.of(0x55, 2, 0x50, 0, 0, 1, 0x50, 0, 0xAA, 0x39), put: 'memory' }], steps: ['PCLEAR 4'] }), false],
    ['PCLEAR on an Alice', link('alice', { files: [{ name: 'P.BIN', type: 'bin', data: Uint8Array.of(0x55, 2, 0x50, 0, 0, 1, 0x50, 0, 0xAA, 0x39), put: 'memory' }], steps: ['PCLEAR 4'] }), false]]) {
    const r = await makes(l);
    check(`${what}: ${ok ? 'made' : 'refused'}`, ok ? r instanceof Uint8Array : r instanceof L.LinkError, r instanceof Error ? r.detail : '');
  }
  // a type-in's lines are numbered program lines: it can't type a command
  const typeIn = (lines) => link('dragon64', { type: { lines, into: 'basic' } });
  check('a type-in of numbered lines: made', (await makes(typeIn(['10 PRINT"HI"', '20 GOTO 10', '63999 END']))) instanceof Uint8Array);
  for (const lines of [['10 PRINT"HI"', 'RUN'], ['PRINT"HI"'], ['10PRINT"HI"'], ['64000 END'], ['10 A\tB'], ['10 ' + 'X'.repeat(253)], []]) {
    const r = await makes(typeIn(lines));
    check(`a type-in with ${JSON.stringify(lines).slice(0, 40)}: refused`, r instanceof L.LinkError, r instanceof Error ? r.detail : '');
  }
  check('isTypeInLine, as worked out by hand', L.isTypeInLine('0 REM') && L.isTypeInLine('10 ') && !L.isTypeInLine('RUN') && !L.isTypeInLine(' 10 X') && !L.isTypeInLine('10'));
  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL the suite threw:', e.stack); process.exitCode = 1; });
