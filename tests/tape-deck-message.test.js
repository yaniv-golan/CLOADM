// Run: node tests/tape-deck-message.test.js
//
// A tape put in the deck says which command loads it, from the tape's first namefile (Session.insertTape), and what
// the page offers for it (Session.tapeOffer: 'load', the Load button that opens the tape as Open… does; 'roms', Add
// ROMs…; null). With BASIC at its prompt: machine code names CLOADM, BASIC (tokenised or ASCII) CLOAD, both with Load; a
// data file is in the deck for the program that reads it, no Load; a tape whose first file cannot be read keeps the old
// "Type CLOAD or CLOADM", no Load. Without BASIC (no ROMs, or before BASIC's OK): machine code has no CLOADM to type
// and offers Load; a BASIC tape with no ROMs needs them (Add ROMs…, no Load). Also Session.tapeSays, the deck's words.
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
const NO_CLOADM = (n) => `${n} is in the deck. Without BASIC there's no CLOADM to type.`;

const s = session(true);
check('(set-up) our stand-in BASIC is at OK with ROMs: BASIC is running', s.basicRunning === true && s.personMachine.hasRom);
const cases = [
  ['machine code (ESCAPE, an autorun game\'s type): CLOADM, and Load', 'escape.cas', tape(code('ESCAPE')), 'ESCAPE is a machine-code tape: type CLOADM.', 'load'],
  ['tokenised BASIC: CLOAD, and Load', 'hello.cas', tape(tok('HELLO')), 'HELLO is a BASIC tape: type CLOAD.', 'load'],
  ['ASCII BASIC: CLOAD too (BASIC tokenises it), and Load', 'list.cas', tape(ascii('LISTING')), 'LISTING is a BASIC tape: type CLOAD.', 'load'],
  ['a data file: a program reads it, no Load', 'scores.cas', tape(data('SCORES')), "SCORES is a data file. It's in the deck for the program that reads it.", null],
  ['a name with a space inside it is kept as the machine shows it, its padding trimmed', 'mg.cas', tape(code('MY GAME')), 'MY GAME is a machine-code tape: type CLOADM.', 'load'],
  ['no name, machine code: "This tape"', 'x.cas', tape(code('')), 'This tape holds machine code: type CLOADM.', 'load'],
  ['no name, BASIC: "This tape"', 'y.cas', tape(tok('')), 'This tape holds a BASIC program: type CLOAD.', 'load'],
  ['no name, data: "This tape"', 'z.cas', tape(data('')), "This tape holds a data file. It's in the deck for the program that reads it.", null],
  ['the FIRST file decides: a data file before a program is a data tape', 'two.cas', tape(data('LEVELS'), code('GAME')), "LEVELS is a data file. It's in the deck for the program that reads it.", null],
  ['... and a loader before its data is a machine-code tape', 'ld.cas', tape(code('LOADER'), data('LEVELS')), 'LOADER is a machine-code tape: type CLOADM.', 'load'],
  ['garbage (no block in it): today\'s text, no Load', 'junk.cas', new Uint8Array(300).fill(0x55), 'Tape junk.cas inserted. Type CLOAD or CLOADM.', null],
  ['random bytes: today\'s text, no Load', 'noise.cas', Uint8Array.from({ length: 500 }, (_, i) => (i * 37 + 11) & 0xFF), 'Tape noise.cas inserted. Type CLOAD or CLOADM.', null],
];
for (const [what, file, bytes, want, offer] of cases) {
  const msg = s.insertTape(file, bytes);
  check(`${what}: "${want}"`, msg === want, msg);
  check(`${what}: the offer is ${offer}`, s.tapeOffer === offer, String(s.tapeOffer));
}
{
  // a WAV recording of the machine-code tape: decoded first (3 blocks: the namefile, one data block, the end block)
  const wav = Emu.casToWav(tape(code('ESCAPE')));
  const msg = s.insertTape('escape.wav', wav);
  check('a WAV recording: its decoded first file names CLOADM, with the decode note', msg === 'ESCAPE is a machine-code tape (decoded from the recording: 3 blocks): type CLOADM.', msg);
  check('... and Load is offered', s.tapeOffer === 'load');
}
{
  s.insertTape('escape.cas', tape(code('ESCAPE')));
  s.ejectTape();
  check('the tape ejected: no Load (nothing in the deck)', s.tapeOffer === null);
}
{
  const n = session(false);
  check('(set-up) no ROMs: no BASIC running', n.basicRunning === false && !n.personMachine.hasRom);
  const cases = [
    ['machine code: no CLOADM to type, and Load', 'escape.cas', tape(code('ESCAPE')), NO_CLOADM('ESCAPE'), 'load'],
    ['machine code, no name: "This tape"', 'x.cas', tape(code('')), "This tape is in the deck. Without BASIC there's no CLOADM to type.", 'load'],
    ['BASIC: it needs the machine\'s ROMs, and no Load (Add ROMs…)', 'hello.cas', tape(tok('HELLO')), 'HELLO is a BASIC tape, and BASIC needs the Dragon 32 ROMs.', 'roms'],
    ['BASIC, no name', 'y.cas', tape(tok('')), 'This tape holds a BASIC program, and BASIC needs the Dragon 32 ROMs.', 'roms'],
    ['a data file: the same as with BASIC', 'scores.cas', tape(data('SCORES')), "SCORES is a data file. It's in the deck for the program that reads it.", null],
    ['garbage: the old no-BASIC text', 'junk.cas', new Uint8Array(300).fill(0x55), "junk.cas is in the deck. There's no BASIC to type CLOAD into.", null],
  ];
  for (const [what, file, bytes, want, offer] of cases) {
    const msg = n.insertTape(file, bytes);
    check(`no ROMs, ${what}: "${want}"`, msg === want, msg);
    check(`no ROMs, ${what}: the offer is ${offer}`, n.tapeOffer === offer, String(n.tapeOffer));
  }
  const c = new Emu.Session({ store: Emu.memoryStore() });
  c.switchMachine('coco');
  frames(c, 2);
  const cm = c.insertTape('hello.cas', tape(tok('HELLO')));
  check('no ROMs on another machine: its own name, "the CoCo 1/2 ROMs"', /^HELLO is a BASIC tape, and BASIC needs the .+ ROMs\.$/.test(cm) && cm.includes(c.personMachine.profile.name) && !cm.includes('Dragon'), cm);
}
{
  const b = new Emu.Session({ store: Emu.memoryStore() });
  b.switchMachine('dragon32');
  b.addRoms([{ name: 'd32.rom', bytes: basic }]);
  const msg = b.insertTape('escape.cas', tape(code('ESCAPE')));
  check('ROMs in, OK not printed yet: no CLOADM to type yet, and Load (a load restarts it)', msg === NO_CLOADM('ESCAPE') && b.tapeOffer === 'load', msg);
  const hm = b.insertTape('hello.cas', tape(tok('HELLO')));
  check('... and a BASIC tape there: "HELLO is a BASIC tape." (the page adds ": press Load to run it through BASIC."), and Load', hm === 'HELLO is a BASIC tape.' && b.tapeOffer === 'load', hm);
  b.insertTape('escape.cas', tape(code('ESCAPE')));
  frames(b, 2);
  check('... once OK shows, the same tape in the deck offers Load', b.basicRunning && b.tapeOffer === 'load');
}

// ---- ROMs stored, the machine running without them by choice (the welcome menu): a BASIC tape is loadable ----
{
  const w = session(true);
  w.runWithoutRoms({ menu: false });
  frames(w, 2);
  check('(set-up) running without ROMs by choice, the ROMs stored', !w.basicRunning && w.personMachine.useStub && w.storedRomsWaiting(w.personMachine));
  const hm = w.insertTape('hello.cas', tape(tok('HELLO')));
  check('ROMs stored, no BASIC running: "HELLO is a BASIC tape." with Load (never "Without BASIC…")', hm === 'HELLO is a BASIC tape.' && w.tapeOffer === 'load', hm);
  const um = w.insertTape('y.cas', tape(tok('')));
  check('... unnamed: "This tape holds a BASIC program."', um === 'This tape holds a BASIC program.' && w.tapeOffer === 'load', um);
  const cm = w.insertTape('escape.cas', tape(code('ESCAPE')));
  check('... machine code keeps "Without BASIC there\'s no CLOADM to type."', cm === NO_CLOADM('ESCAPE'), cm);
}

// ---- the deck's words (Session.tapeSays): one vocabulary, no percentages or addresses ----
{
  const st = (o) => Object.assign({ block: 0, blocks: 3, progress: 0, motor: false, error: null, started: null }, o);
  const says = [
    [null, 'Empty'], [st({}), 'In the deck'], [st({ motor: true, block: 2, progress: 0.5 }), 'Loading · block 2 of 3'],
    [st({ motor: true, block: 0, progress: 0.01 }), 'Loading · block 1 of 3'], [st({ started: 0x3000, block: 2, progress: 0.7 }), 'Loaded and started'],
    [st({ block: 3, progress: 1 }), 'At the end · block 3 of 3'], [st({ error: 2, block: 2, progress: 0.5 }), 'Read error at block 2'],
    [st({ block: 2, progress: 0.5 }), 'In the deck · block 2 of 3'],
  ];
  for (const [status, want] of says) check(`tapeSays: "${want}"`, Emu.tapeSays(status) === want, Emu.tapeSays(status));
  // a link's tape waiting for Run (Session.tapeHeld): the held machine's motor is on, but nothing plays before Run
  const held = Emu.tapeSays({ blocks: 3, motor: true, block: 0, progress: 0 }, { held: true });
  check('tapeSays held: "Waiting for Run · 3 blocks" (not "Loading", though the motor is on)', held === 'Waiting for Run · 3 blocks', held);
  const one = Emu.tapeSays({ blocks: 1, motor: true, block: 0, progress: 0 }, { held: true });
  check('tapeSays held, one block: "Waiting for Run · 1 block"', one === 'Waiting for Run · 1 block', one);
  const short = Emu.tapeSays({ blocks: 3, motor: true, block: 0, progress: 0 }, { held: true, short: true });
  check('tapeSays held, short (a compact tape bar): "Waiting for Run"', short === 'Waiting for Run', short);
  check('tapeSays short leaves the other words whole', Emu.tapeSays({ blocks: 3, motor: true, block: 2, progress: 0.5 }, { short: true }) === 'Loading · block 2 of 3');
  // paused (the page's Pause, or stopped in the Debugger) with the motor on mid-tape: "Paused", not "Loading"
  const ps = Emu.tapeSays({ blocks: 26, motor: true, block: 1, progress: 0.02, error: null, started: null }, { paused: true });
  check('tapeSays paused, the motor on: "Paused · block 1 of 26"', ps === 'Paused · block 1 of 26', ps);
  const perr = Emu.tapeSays({ blocks: 3, motor: true, block: 2, progress: 0.5, error: 2, started: null }, { paused: true });
  check('tapeSays paused with a read error: "Read error at block 2" (the error, not "Paused")', perr === 'Read error at block 2', perr);
  check('tapeSays paused, the motor off or at the end: unchanged', Emu.tapeSays({ blocks: 3, motor: false, block: 2, progress: 0.5 }, { paused: true }) === 'In the deck · block 2 of 3'
    && Emu.tapeSays({ blocks: 3, motor: true, block: 3, progress: 1 }, { paused: true }) === 'At the end · block 3 of 3');
  const free = Emu.tapeSays({ blocks: 3, motor: true, block: 0, progress: 0 });
  check('tapeSays without held: unchanged ("Loading · block 1 of 3")', free === 'Loading · block 1 of 3' && Emu.tapeSays({ blocks: 3, motor: true, block: 0, progress: 0 }, { held: false }) === free, free);
  // and from a real deck: a machine-code tape loaded fast (no ROMs) is "Loaded and started", its toast the C4 sentence
  const n = session(false);
  const msg = n.load('escape.cas', tape(code('ESCAPE')));
  check('a fast load: "ESCAPE loaded and started. $3000–$3001, started at $3000" (the name on the tape)', msg === 'ESCAPE loaded and started. $3000–$3001, started at $3000', msg);
  check('... and the deck says "Loaded and started"', Emu.tapeSays(n.tapeStatus()) === 'Loaded and started', Emu.tapeSays(n.tapeStatus()));
  const un = n.load('anon.cas', tape(code('')));
  check('an unnamed tape\'s load says its file name', un === 'anon.cas loaded and started. $3000–$3001, started at $3000', un);
  check('the deck as a file to load: its name and bytes; a WAV-decoded tape under .cas', n.deckTapeFile().name === 'anon.cas'
    && (n.insertTape('e.wav', Emu.casToWav(tape(code('E')))), n.deckTapeFile().name === 'e.cas' && n.deckTapeFile().bytes === n.personMachine.deck.tape.bytes));
}

// ---- a load that would switch the machine off and on with a BASIC program in memory (Session.tapeLoadLoses) ----
{
  const r = session(true), m = r.personMachine, start = 0x2401;
  const casCode = tape(code('ESCAPE'));
  check('no BASIC program in memory: a tape loads without asking', r.tapeLoadLoses('escape.cas', casCode) === null);
  r.fastCas = true;
  check('... nor a BASIC tape loaded into memory directly', r.tapeLoadLoses('hello.cas', tape(tok('HELLO'))) === null);
  r.fastCas = false;
  const p = Emu.buildProgram(Emu.parseProgram('10 PRINT "KEEP"', Emu.DIALECTS.dragon), start), end = start + p.length;
  p.forEach((v, i) => m.poke(start + i, v));
  m.ram[0x19] = start >> 8; m.ram[0x1A] = start & 0xFF; m.ram[0x1B] = end >> 8; m.ram[0x1C] = end & 0xFF;
  check('(set-up) a BASIC program in memory', !!r.basicProgramBytes());
  const J = (x) => JSON.stringify(x);
  check('a BASIC program in memory: a tape that loads through BASIC would lose it (a restart), named as the tape names itself', J(r.tapeLoadLoses('escape.cas', casCode)) === J({ name: 'ESCAPE', file: 'escape.cas', restart: true, lines: 1 }), J(r.tapeLoadLoses('escape.cas', casCode)));
  check('... a data tape loads nothing, so it does not', r.tapeLoadLoses('scores.cas', tape(data('SCORES'))) === null);
  check('... a binary that is not a tape does not either', r.tapeLoadLoses('x.bin', Uint8Array.from([0x55, 0x02, 0x30, 0x00, 0x00, 0x02, 0x30, 0x00, 0xAA, 0x20, 0xFE])) === null);
  r.fastCas = true;
  check('... with tapes loaded into memory directly, a machine-code tape keeps it (no switch off and on)', r.tapeLoadLoses('escape.cas', casCode) === null);
  check('... but a BASIC tape loaded directly replaces it: no restart, its line count', J(r.tapeLoadLoses('hello.cas', tape(tok('HELLO')))) === J({ name: 'HELLO', file: 'hello.cas', restart: false, lines: 1 }), J(r.tapeLoadLoses('hello.cas', tape(tok('HELLO')))));
  check('... unnamed: no name on the tape', r.tapeLoadLoses('y.cas', tape(tok(''))).name === null);
  check('... but an ASCII BASIC tape still goes through BASIC', r.tapeLoadLoses('list.cas', tape(ascii('LISTING'))).restart === true);
}

console.log(fail ? `\n${fail} FAILED` : '\nall passed');
process.exitCode = fail ? 1 : 0;
