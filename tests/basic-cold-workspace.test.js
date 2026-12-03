// Observe the cold defaults at the first EXEC and at the graphics page itself.
const assert = require('node:assert/strict');
const { Basic, Emu } = require('./basic/harness.js');
const { buildBasic } = require('../tools/build-basic.js');
const build = buildBasic();
function boot(image) {
  const b = new Basic(image);
  assert.ok(b.waitOk());
  return b;
}
function command(b, text) {
  b.type(text + '\n');
  assert.ok(b.waitOk(), text);
}
function drawing(image) {
  const b = boot(image);
  b.m.ram.fill(0x55, 0x0600, 0x1200);
  command(b, 'PCLS:PSET(0,0):PSET(2,0):PRESET(2,0)');
  return [b.m.ram[0x0600], b.m.ram[0x0601], b.m.ram[0x0BFF], b.m.ram[0x0C00]];
}
assert.deepEqual(drawing(build.rom), [0x80, 0, 0, 0x55]);
for (const [from, to] of [['$0600', '$0C00'], ['$0100', '$0200']]) {
  const mutant = buildBasic({ edit: (file, src) => file === 'boot.inc'
    ? src.replace('FDB     ' + from, 'FDB     ' + to) : src });
  assert.notDeepEqual(drawing(mutant.rom), [0x80, 0, 0, 0x55]);
}
{
  const b = boot(build.rom);
  const code = Emu.assemble(' ORG $7000\n STY $7100\n STU $7102\n RTS', '6809');
  assert.ok(code.ok);
  b.m.ram.set(code.segments[0].data, 0x7000);
  command(b, 'EXEC &H7000');
  assert.deepEqual([...b.m.ram.slice(0x7100, 0x7104)], [0, 0x99, 6, 0]);
}
// The program and all ten cold USR slots must be usable before reset may go warm.
{
  const b = new Basic(build.rom), s = build.symbols;
  const events = [];
  b.m.addProbe(pc => {
    if (pc === s.get('NEWPRG') || pc === s.get('USRSEED')) events.push(b.m.ram[s.get('WARMFL')]);
  });
  assert.ok(b.waitOk());
  assert.deepEqual(events, Array(11).fill(0));
  assert.equal(b.m.ram[s.get('WARMFL')], 0x55);
}
// Interrupt cold initialization with the reset button at both ends of the
// old unsafe window. After initialization the same button takes the warm path.
for (const [label, expected] of [['USRSEED', 'COLD'], ['NEWPRG', 'COLD'], ['CLS', 'WARM']]) {
  const b = new Basic(build.rom), m = b.m, s = build.symbols;
  for (let steps = 0; m.cpu.pc !== s.get(label); steps++) {
    assert.ok(steps < 20000, 'cold boot did not reach ' + label);
    m.runCycles(m.cycle + 100, 1);
  }
  const paths = [];
  m.addProbe(pc => {
    if (pc === s.get('COLD')) paths.push('COLD');
    if (pc === s.get('WARM')) paths.push('WARM');
  });
  m.reset(false);
  assert.ok(b.waitOk());
  assert.deepEqual(paths, [expected]);
}
console.log('all cold-start checks passed');
