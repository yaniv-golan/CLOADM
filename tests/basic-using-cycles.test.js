// Direct-mode E cycles, from the first PRUSNG or FIN instruction up to (excluding) READY.
// node tests/basic-using-cycles.test.js [--csv | --mutant]
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { buildBasic } = require('../tools/build-basic.js');
const { Emu } = require('./basic/harness.js');

// From the listing of our own p11 firmware, 1571e2b5280d53c2256a56e95760b6f6eb842067.
// Keep its image and its symbol addresses together so this test works in a source archive.
const p11 = {
  rom: fs.readFileSync(path.join(__dirname, 'fixtures/basic-p11/cloadm-basic-d64.rom')),
  symbols: new Map(Object.entries({
    MAINLN: 0x8512, LINBUF: 0x02DD, LINMAX: 250, BASESP: 0x0094, READY: 0x84F4,
    PRUSNG: 0xAA71, FIN: 0xB843, CHROUT: 0x8171, VARTAB: 0x001B, ARYTAB: 0x001D,
  })),
};
assert.equal(crypto.createHash('sha256').update(p11.rom).digest('hex'),
  'b1af072dbfa020c1bdd1b9ab6df7bae869b6ea5988e167329ec6e663f1804e3c');

function directRunner({ rom, symbols }) {
  const m = Emu.createMachine('dragon64');
  const cpu = m.cpu, ram = m.ram, at = Object.fromEntries(symbols);
  const word = (addr) => ram[addr] * 256 + ram[addr + 1];
  m.setRoms({ basic: rom, basic64: null });
  m.reset(true);
  for (let i = 0; i < 20; i++) m.runFrame();
  m.write(0xFF03, m.read(0xFF03) & ~1); // PIA0 CB1: mask the field IRQ at its source.
  m.read(0xFF02);
  assert.equal(m.read(0xFF03) & 1, 0);
  const prompt = m.saveState();
  return (command) => {
    m.loadState(prompt);
    // Supply LINEIN's documented ENTER return at MAINLN. The real tokenizer, statement
    // dispatcher, evaluator, formatter and error paths all execute on the 6809.
    assert.ok(command.length <= at.LINMAX);
    ram.set(Buffer.from(command + '\0', 'ascii'), at.LINBUF);
    cpu.s = word(at.BASESP);
    cpu.x = at.LINBUF;
    cpu.a = 13;
    cpu.b = command.length;
    cpu.cc &= ~1;
    cpu.jump(at.MAINLN);
    const assignment = command.startsWith('X=');
    const entry = assignment ? at.FIN : at.PRUSNG;
    let entered = false, cycles = 0, output = '';
    for (let i = 0; i < 500000; i++) {
      if (cpu.pc === at.READY) {
        assert.ok(entered, 'returned without reaching the measured entry: ' + command);
        // X is the only variable in assignment cases. Compare its name, type and stored MBF bytes.
        const variable = assignment ? Buffer.from(ram.subarray(word(at.VARTAB), word(at.ARYTAB))).toString('hex') : '';
        if (assignment) assert.equal(variable.length, 14, 'missing X: ' + command);
        return { cycles, output, variable };
      }
      if (cpu.pc === entry) entered = true;
      if (entered && cpu.irqLine) throw new Error('IRQ in measured window: ' + command);
      if (entered && cpu.pc === at.CHROUT) output += String.fromCharCode(cpu.a);
      const cost = cpu.step();
      if (entered) cycles += cost;
    }
    throw new Error('direct line did not return to READY: ' + command);
  };
}

function corpus() {
  const commands = new Set();
  const using = (fmt, values) => commands.add('PRINT USING "' + fmt + '";' + values);
  for (const fmt of ['!', '%  %', '%', '%%', '&', '\\  \\', 'AB!CD', '!AB!', '!!', 'A!B%  %C', '.X!*$']) {
    for (const values of ['"HELLO"', '""', '"X";"Y"', '"X";', '"X",', '1']) using(fmt, values);
  }
  for (const fmt of ['#', '-###', '+###', '###-', '###+', '+###-', '###.', '.##', '###.##',
    '##,###.##', '$$##.##', '**##.##', '**$##.##-', '#.##^^^^', '+.##^^^^', '###^^^^-',
    '###########^^^^', '##########.##^^^^', '#.#################', '#.##################']) {
    for (const n of ['0', '-0', '1', '-1', '.00001', '-12.345', '999999999', '1E20']) using(fmt, n);
  }
  for (const [fmt, values] of [
    ['#AB#', '1;2;3'], ['AB $$##.##', '12.345;65535;-0'], ['#.##-', '-.01,.01,0'],
    ['#.', '1;2;3;4;5'], ['+##.-', '-1;-2;-3'], ['##', '"X"'], ['#', '65535'],
    ['#', '1/0'], ['!', '"X";2'], ['!', ''], ['#', '1:PRINT 33'],
    ['.*$'.repeat(35), '1'], ['.!*X$X'.repeat(12) + '!', '"X";"Y"'],
  ]) using(fmt, values);
  for (const text of ['PRINT USING 1', 'PRINT USING "X"', 'PRINT USING "";1',
    'PRINT USING CHR$(0)+"!";"X"', 'CLEAR 1200:PRINT USING STRING$(254,"A")+"!";"X"',
    'CLEAR 1200:PRINT USING STRING$(253,"A")+".#";.1']) commands.add(text);
  for (const n of ['0', '-0', '1', '+1', '12.345', '65535', '65536', '16777216', '00000000000000',
    '12345678901234', '99999999999999', '.00000000000001', '1E-32', '1E38', '2147483648']) commands.add('X=' + n);
  // Prefixes straddle both words of the old overflow preflight. Full decimal and fractional cases
  // exercise digits that fit, the first discarded bits and the digits after overflow.
  for (const prefix of [0x1998FFFF, 0x19990000, 0x19999998, 0x19999999, 0x1999999A, 0x199A0000, 0xFFFFFFFF]) {
    for (const digit of [0, 5, 6, 9]) {
      commands.add('X=' + prefix + digit);
      commands.add('X=' + prefix + digit + '.125E-3');
    }
  }
  return [...commands];
}

function dropScanWait() {
  const needle = /(USLITC  JSR[^\n]*\n        MUL[^\n]*\n)        MUL[^\n]*\n/;
  return buildBasic({ edit(file, text) {
    if (file !== 'using.inc') return text;
    assert.match(text, needle, 'the scanner padding mutation must apply');
    // Leave one unreachable byte at the end of this include so the fixed entries keep their addresses.
    return text.replace(needle, '$1') + '\n        FCB     $FF\n';
  } });
}
function compare(command, base, head) {
  const old = base(command), now = head(command);
  assert.equal(now.output, old.output, command);
  assert.equal(now.variable, old.variable, command);
  return { command, old: old.cycles, head: now.cycles, delta: now.cycles - old.cycles, output: now.output };
}
function floor(row) {
  assert.ok(row.delta >= 0, row.command + ' ran faster: ' + row.old + ' -> ' + row.head + ' (' + row.delta + ' E cycles)');
}

const base = directRunner(p11);
const head = directRunner(process.argv.includes('--mutant') ? dropScanWait() : buildBasic());
const rows = corpus().map((command) => compare(command, base, head));
for (const row of rows) floor(row);
for (const [command, expected] of [['PRINT USING "!";"HELLO"', 3659], ['PRINT USING "-###";-1', 8793],
  ['PRINT USING "+###";0', 7177], ['PRINT USING "AB!CD";"X";"Y"', 9393]]) {
  assert.equal(rows.find((r) => r.command === command).old, expected, 'p11 window: ' + command);
}
const witness = compare('PRINT USING "AB!CD";"X";"Y"', base, directRunner(dropScanWait()));
assert.throws(() => floor(witness), /ran faster/, 'dropping one scan wait must violate the floor');
if (process.argv.includes('--csv')) {
  console.log('command,p11_cycles,head_cycles,delta_cycles');
  for (const r of rows) console.log('"' + r.command.replaceAll('"', '""') + '",' + [r.old, r.head, r.delta].join(','));
} else {
  console.log(rows.length + ' direct lines match p11 output and values, all at least as slow.');
  console.log('Dropping one MUL: ' + witness.command + ' ' + witness.old + ' -> ' + witness.head + ' (' + witness.delta + ' E cycles).');
  console.log('all passed');
}
