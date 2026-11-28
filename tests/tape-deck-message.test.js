// Run: node tests/tape-deck-message.test.js
//
// A tape put in the deck while BASIC is at its prompt says which command loads it, from the tape's first namefile
// (Session.insertTape), and whether the page's toast offers Load (Session.tapeLoadOffered: the Load button opens the
// tape as Open… does). Machine code: CLOADM; BASIC, tokenised or ASCII: CLOAD; a data file: a program reads it, no
// Load; a tape whose first file cannot be read: the old "Type CLOAD or CLOADM", no Load. Without ROMs (or before
// BASIC's OK) the deck says there is no BASIC, and offers no Load (tests/tape-no-basic.test.js has that message).
// The tapes are built by our own writer (buildCas, casToWav); the ROMs are our stand-in (tests/fixtures/reset-firmware).
const Emu = require('./load')();
const { build } = require('./fixtures/reset-firmware');
const { basic } = build(Emu);

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const frames = (s, n) => { for (let i = 0; i < n; i++) s.shownMachine.runFrame(); };
const session = (roms) => {
  const s = new Emu.Session({ store: Emu.memoryStore() });
  s.switchMachine('dragon32');
  if (roms) s.addRoms([{ name: 'd32.rom', bytes: basic }]);
  frames(s, 2);
  return s;
};

const code = (name) => ({ name, type: 'binary', load: 0x3000, exec: 0x3000, data: [0x20, 0xFE] });
const tok = (name) => ({ name, type: 'basic', data: [0x1E, 0x07, 0x00, 0x0A, 0x87, 0x00, 0x00, 0x00] });   // (bytes only: nothing runs them)
const ascii = (name) => ({ name, type: 'basic', ascii: true, data: [...Buffer.from('10 PRINT "HI"\r')] });
const data = (name) => ({ name, type: 'data', data: [...Buffer.from('42\r')] });
const tape = (...files) => Emu.buildCas(files);
const NO_BASIC = (n) => `${n} is in the deck. There's no BASIC to type CLOAD into.`;

const s = session(true);
check('(set-up) our stand-in BASIC is at OK with ROMs: BASIC is running', s.basicRunning === true && s.personMachine.hasRom);
const cases = [
  ['machine code (ESCAPE, an autorun game\'s type): CLOADM, and Load', 'escape.cas', tape(code('ESCAPE')), 'ESCAPE is a machine-code tape: type CLOADM.', true],
  ['tokenised BASIC: CLOAD, and Load', 'hello.cas', tape(tok('HELLO')), 'HELLO is a BASIC program: type CLOAD.', true],
  ['ASCII BASIC: CLOAD too (BASIC tokenises it), and Load', 'list.cas', tape(ascii('LISTING')), 'LISTING is a BASIC program: type CLOAD.', true],
  ['a data file: a program reads it, no Load', 'scores.cas', tape(data('SCORES')), 'SCORES is a data file, which a program reads (OPEN "I",#-1).', false],
  ['a name with a space inside it is kept as the machine shows it, its padding trimmed', 'mg.cas', tape(code('MY GAME')), 'MY GAME is a machine-code tape: type CLOADM.', true],
  ['no name, machine code: "This tape"', 'x.cas', tape(code('')), 'This tape holds machine code: type CLOADM.', true],
  ['no name, BASIC: "This tape"', 'y.cas', tape(tok('')), 'This tape holds a BASIC program: type CLOAD.', true],
  ['no name, data: "This tape"', 'z.cas', tape(data('')), 'This tape holds a data file, which a program reads (OPEN "I",#-1).', false],
  ['the FIRST file decides: a data file before a program is a data tape', 'two.cas', tape(data('LEVELS'), code('GAME')), 'LEVELS is a data file, which a program reads (OPEN "I",#-1).', false],
  ['... and a loader before its data is a machine-code tape', 'ld.cas', tape(code('LOADER'), data('LEVELS')), 'LOADER is a machine-code tape: type CLOADM.', true],
  ['garbage (no block in it): today\'s text, no Load', 'junk.cas', new Uint8Array(300).fill(0x55), 'Tape junk.cas inserted. Type CLOAD or CLOADM.', false],
  ['random bytes: today\'s text, no Load', 'noise.cas', Uint8Array.from({ length: 500 }, (_, i) => (i * 37 + 11) & 0xFF), 'Tape noise.cas inserted. Type CLOAD or CLOADM.', false],
];
for (const [what, file, bytes, want, load] of cases) {
  const msg = s.insertTape(file, bytes);
  check(`${what}: "${want}"`, msg === want, msg);
  check(`${what}: Load ${load ? 'offered' : 'not offered'}`, s.tapeLoadOffered === load, String(s.tapeLoadOffered));
}
{
  // a WAV recording of the machine-code tape: decoded first (3 blocks: the namefile, one data block, the end block)
  const wav = Emu.casToWav(tape(code('ESCAPE')));
  const msg = s.insertTape('escape.wav', wav);
  check('a WAV recording: its decoded first file names CLOADM, with the decode note', msg === 'ESCAPE is a machine-code tape (decoded from the recording: 3 blocks): type CLOADM.', msg);
  check('... and Load is offered', s.tapeLoadOffered === true);
}
{
  s.insertTape('escape.cas', tape(code('ESCAPE')));
  s.ejectTape();
  check('the tape ejected: no Load (nothing in the deck)', s.tapeLoadOffered === false);
}
{
  const n = session(false);
  check('(set-up) no ROMs: no BASIC running', n.basicRunning === false && !n.personMachine.hasRom);
  for (const [file, bytes] of [['escape.cas', tape(code('ESCAPE'))], ['hello.cas', tape(tok('HELLO'))]]) {
    const msg = n.insertTape(file, bytes);
    check(`no ROMs, ${file}: the no-BASIC guidance stays`, msg === NO_BASIC(file), msg);
    check(`no ROMs, ${file}: no Load (the page offers Load it now instead)`, n.tapeLoadOffered === false);
  }
}
{
  const b = new Emu.Session({ store: Emu.memoryStore() });
  b.switchMachine('dragon32');
  b.addRoms([{ name: 'd32.rom', bytes: basic }]);
  const msg = b.insertTape('escape.cas', tape(code('ESCAPE')));
  check('ROMs in, OK not printed yet: the no-BASIC guidance and no Load', msg === NO_BASIC('escape.cas') && b.tapeLoadOffered === false, msg);
  frames(b, 2);
  check('... once OK shows, the same tape in the deck offers Load', b.basicRunning && b.tapeLoadOffered === true);
}

console.log(fail ? `\n${fail} FAILED` : '\nall passed');
process.exitCode = fail ? 1 : 0;
