// Exercise machine-code interfaces on the clean-room ROM only. The BB runner's
// normal write/execute guard stays enabled for every recorded case.
const assert = require('node:assert/strict');
const { buildBasic } = require('../tools/build-basic.js');
const { Basic, Emu, runCase } = require('./basic/harness.js');
const { rom, symbols } = buildBasic();

function run(source) {
  const result = runCase(rom, '#timeout 30\n' + source.trim() + '\n', { guard: false });
  assert.equal(result.status, 'ok', JSON.stringify(result));
  return result.transcript;
}

function boot() {
  const machine = new Basic(rom);
  assert.ok(machine.waitOk({ limit: 150, stable: 3 }));
  return machine;
}

function type(machine, command) {
  machine.type(command + '\n', 300);
  if (/^\d/.test(command)) machine.run(10);  // storing a numbered line prints no OK
  else assert.ok(machine.waitOk({ limit: 300, stable: 3 }), command);
  assert.ok(!machine.screen().some(line => /\?\w+ ERROR/.test(line)), machine.screen().join('\n'));
}

function word(ram, at) { return ram[at] * 256 + ram[at + 1]; }

// EXEC installs a hook atomically, preserving BASIC's live TXTPTR. The very
// next fetch (EXEC reads its delimiter again) must call us with ':' in A.
// Chain to the original hook target so the rest of the typed line still runs.
{
  const stub = Emu.assemble(`        ORG $7000
        LDX <$A9
        STX TAIL+1
        LDA #$7E
        STA <$A8
        LDX #HOOK
        STX <$A9
        RTS
HOOK    STA $7100
        PSHS X
        LDX TAIL+1
        STX <$A9
        PULS X
TAIL    JMP >0`, '6809');
  assert.ok(stub.ok, JSON.stringify(stub.errors));
  const bytes = Array.from(stub.segments[0].data);
  const lines = run(`CLEAR 200,&H6FFF
10 FOR I=0 TO ${bytes.length - 1}:READ B:POKE &H7000+I,B:NEXT
20 DATA ${bytes.join(',')}
RUN
EXEC &H7000:PRINT "HOOK";PEEK(&H7100)`);
  assert.ok(lines.includes('HOOK 58'), lines.join('\n'));
}

// BASIC itself changes the low byte of the active pointer. The program lives
// on page $1E. Build an alternate colon, PRINT token, digit and terminator
// there, ending in END so interpretation cannot fall into arbitrary memory.
{
  const lines = run(`10 POKE 167,224:PRINT "WRONG"
POKE &H1EE0,58:POKE &H1EE1,135
POKE &H1EE2,55:POKE &H1EE3,58
POKE &H1EE4,138:POKE &H1EE5,0
RUN`);
  assert.ok(lines.includes(' 7') && !lines.includes('WRONG'), lines.join('\n'));
}

// Change just the high byte from BASIC. Empty statements cover the unknown low
// byte at the end of the POKE; the first nonempty statement on page $70 wins.
{
  const lines = run(`10 POKE 166,112:PRINT "WRONG"
FOR I=0 TO 239:POKE &H7000+I,58:NEXT
POKE &H70F0,135:POKE &H70F1,56:POKE &H70F2,58
POKE &H70F3,138:POKE &H70F4,0
RUN`);
  assert.ok(lines.includes(' 8') && !lines.includes('WRONG'), lines.join('\n'));
}

// Call both public entries with a new 16-bit pointer. Check the post-fetch
// pointer and flags, including crossing a page, two spaces, digits and ELSE.
{
  const m = boot().m, c = m.cpu, ram = m.ram;
  assert.deepEqual(Array.from(ram.slice(0x9F, 0xA6)), [0x0C, 0xA7, 0x26, 2, 0x0C, 0xA6, 0xB6]);
  assert.equal(ram[0xA8], 0x7E);
  assert.equal(word(ram, 0xA9), symbols.get('CGREST'));
  for (const [entry, start, bytes, expected, offset, flags] of [
    [0x9F, 0x6FFF, [32, 32, 55], 55, 3, 1],
    [0xA5, 0x7102, [32, 58], 58, 1, 4],
    [0xA5, 0x7204, [0], 0, 0, 4],
    [0xA5, 0x7204, [0x84], 0x84, 0, 4],  // ELSE token
    [0xA5, 0x7204, [65], 65, 0, 0],
  ]) {
    ram.set(bytes, start + (entry === 0x9F ? 1 : 0));
    ram[0xA6] = start >> 8; ram[0xA7] = start & 255;
    c.s = 0x7E00; ram.set([0x73, 0], c.s);
    c.b = 0x9A; c.x = 0x1234; c.y = 0x5678; c.u = 0x4321; c.cc |= 0x50;
    c.jump(entry);
    for (let step = 0; c.pc !== 0x7300 && step < 100; step++) c.step();
    assert.deepEqual([c.pc, c.a, c.cc & 5, word(ram, 0xA6), c.b, c.x, c.y, c.u, c.s],
      [0x7300, expected, flags, start + offset, 0x9A, 0x1234, 0x5678, 0x4321, 0x7E02]);
  }
}

// Inspect every default, including the final slot. Install
// independent routines through DEF and by POKE so symmetric lookup bugs fail.
{
  const cold = boot().m.ram;
  assert.equal(word(cold, 0xB0), 0x0134);
  const target = word(cold, 0x0134);
  assert.ok(target >= 0x8000 && target < 0xC000);
  for (let i = 0; i < 10; i++) assert.equal(word(cold, 0x0134 + 2 * i), target);
  const lines = run(`PRINT PEEK(176);PEEK(177)
PRINT USR9(7)
PRINT USR("A")
CLEAR 200,&H6FFF
POKE 176,112:POKE 177,32
POKE &H7100,12:POKE &H7101,${symbols.get('FACEXP')}
POKE &H7102,204:POKE &H7103,18:POKE &H7104,52:POKE &H7105,57
DEF USR=&H7100:DEF USR9=&H7100
PRINT "S";PEEK(&H7020);PEEK(&H7021);PEEK(&H7032);PEEK(&H7033)
POKE &H702A,113:POKE &H702B,0
PRINT "F";USR5(7.5);USR(-2)`);
  // INC FACEXP doubles these inputs. LDD #$1234 makes the D result distinct.
  assert.equal(lines[lines.indexOf('PRINT USR9(7)') + 1], '?FC ERROR');
  assert.equal(lines[lines.indexOf('PRINT USR("A")') + 1], '?TM ERROR');
  for (const expected of [' 1  52', 'S 113  0  113  0', 'F 15 -4'])
    assert.ok(lines.includes(expected), lines.join('\n'));
}

// Watch the bus, so a temporary overwrite followed by a restore also fails. A hook stays installed at $A8 for the
// whole run, a counter of its calls at $7101: no statement and no warm reset writes the fetch code ($9F-$A5, $A8-$AA;
// $A6-$A7 is the text pointer, which every fetch moves), and the hook is still called after the reset.
{
  const b = boot();
  for (const cmd of ['NEW', 'CLEAR', 'RUN']) {
    type(b, cmd);
    assert.equal(word(b.m.ram, 0xB0), 0x0134, cmd);
  }
  type(b, 'POKE 176,112:POKE 177,32');
  const hook = Emu.assemble(`        ORG $7000
        LDX <$A9
        STX TAIL+1
        LDX #HOOK
        STX <$A9
        RTS
HOOK    INC $7101
TAIL    JMP >0`, '6809');
  assert.ok(hook.ok, JSON.stringify(hook.errors));
  hook.segments[0].data.forEach((v, i) => { b.m.ram[0x7000 + i] = v; });
  b.m.ram[0x7101] = 0;
  type(b, 'EXEC &H7000');
  const hooked = [...b.m.ram.subarray(0x9F, 0xAB)];
  assert.equal(word(b.m.ram, 0xA9), hook.symbols.get('HOOK'));
  assert.ok(b.m.ram[0x7101] > 0, 'the hook is called once installed');
  const writes = [];
  b.m.busTaps.addWriteTap({ start: 0xB0, end: 0xB1 }, (a, v) => writes.push([a, v]));
  b.m.busTaps.addWriteTap({ start: 0x9F, end: 0xA5 }, (a, v) => writes.push([a, v]));
  b.m.busTaps.addWriteTap({ start: 0xA8, end: 0xAA }, (a, v) => writes.push([a, v]));
  for (const cmd of ['NEW', 'CLEAR', '10 ON 1 GOTO 30', '20 END', '30 PRINT "ON OK"', 'RUN',
    'RENUM 100,10,10', 'RUN', 'PRINT USING "##";42', 'PMODE 4,1', 'DRAW "BM8,8R4"',
    'DIM A(8)', 'GET(8,8)-(15,15),A,G', 'PUT(24,24)-(31,31),A,PSET']) type(b, cmd);
  b.m.reset(false);
  assert.ok(b.waitOk({ limit: 150, stable: 3 }));
  assert.deepEqual(writes, []);
  assert.equal(word(b.m.ram, 0xB0), 0x7020);
  const now = [...b.m.ram.subarray(0x9F, 0xAB)];
  assert.deepEqual([...now.slice(0, 7), ...now.slice(9)], [...hooked.slice(0, 7), ...hooked.slice(9)], 'the fetch code and the hook kept');
  const calls = b.m.ram[0x7101];
  type(b, 'PRINT 1');
  assert.ok(b.m.ram[0x7101] !== calls, 'the hook still called after a warm reset');
  const lines = run(`POKE 176,112:POKE 177,32
#tape three-progs
CLOAD "ONE"
RUN
PRINT PEEK(176);PEEK(177)`);
  assert.ok(lines.includes('PROGRAM ONE') && lines.includes(' 112  32'), lines.join('\n'));
}

console.log('all low RAM interface checks passed');
