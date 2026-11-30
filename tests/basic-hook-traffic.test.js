// Frequent output, next-statement and warm-reset line hooks. Arm after the
// command has been read so its keyboard echo cannot satisfy an output test.
const assert = require('node:assert/strict');
const { Basic } = require('./basic/harness.js');
const { rom, symbols } = require('../tools/build-basic.js').buildBasic();
const target = 0x6200;
const ops = [0x7E, 0xBD, 0x16];
function machine() {
  const b = new Basic(rom);
  assert.ok(b.waitOk());
  return b;
}
function install(m, slot, op, body) {
  const operand = op === 0x16 ? target - slot - 3 : target;
  m.ram.set(body, target);
  m.ram.set([op, operand >> 8, operand & 255], slot);
}
function stopped(b, slot, op) {
  assert.ok(b.until(() => b.m.cpu.pc === target + 2, { limit: 300 }));
  if (op === 0xBD) {
    assert.equal(b.m.read(b.m.cpu.s) * 256 + b.m.read(b.m.cpu.s + 1), slot + 3);
  }
}
function armAt(m, name, fn) {
  const address = symbols.get(name);
  const step = m.cpu.step.bind(m.cpu);
  m.cpu.step = function () {
    if (this.pc === address) {
      m.cpu.step = step;
      fn();
    }
    return step();
  };
}
let checks = 0;
for (const op of ops) {
  for (const [slot, cmd, entry] of [[0x179, 'PRINT "Q"', 'PRINT'], [0x19A, 'A=5', 'EXECST']]) {
    const b = machine();
    b.type(cmd);
    armAt(b.m, entry, () => install(b.m, slot, op, [0x1A, 0x50, 0x20, 0xFE]));
    b.type('\n');
    stopped(b, slot, op);
    if (slot === 0x179) assert.equal(b.m.cpu.a, 'Q'.charCodeAt(0));
    checks++;
  }
  for (const slot of [0x179, 0x182, 0x19A]) {
    const b = machine();
    install(b.m, slot, op, [0x1A, 0x50, 0x20, 0xFE]);
    b.m.reset(false);
    stopped(b, slot, op);
    if (slot === 0x182) assert.equal(b.m.cpu.b, 0);
    checks++;
  }
}
{
  const b = machine();
  b.type('PRINT "Q"');
  // CMPA #'Q'; BNE done; LDA #'!'; RTS. The displayed result uses A.
  armAt(b.m, 'PRINT', () => install(b.m, 0x179, 0x7E, [0x81, 81, 0x26, 2, 0x86, 33, 0x39]));
  b.type('\n');
  assert.ok(b.waitOk());
  assert.ok(b.screen().some(line => line.trim() === '!'));
  checks++;
}
console.log(`${checks}/${checks} passed`);
