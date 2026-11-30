// Machine-code calls run through the public words, with the PIA and the tape clock live.
const assert = require('node:assert/strict');
const { Basic, Emu } = require('./basic/harness.js');
const { buildBasic } = require('../tools/build-basic.js');
const { rom } = buildBasic();
const start = 0x6000;

function machine() {
  const b = new Basic(rom);
  assert.ok(b.waitOk({ limit: 600 }));
  return b.m;
}
function call(m, entry, frames = 200) {
  // Preserve the return flags with a BRA * immediately after the indirect JSR.
  m.ram.set([0xAD, 0x9F, entry >> 8, entry & 255, 0x20, 0xFE], start);
  m.cpu.s = 0x7000;
  m.cpu.cc |= 0x50;
  m.cpu.jump(start);
  for (let i = 0; i < frames && m.cpu.pc !== start + 4; i++) m.runFrame();
  return m.cpu.pc === start + 4;
}
function insert(m, data) {
  m.deck.insert(new Emu.Tape(Uint8Array.from(data), m.tickHz, 'test', m.profile.tape));
}
const leader = Array(256).fill(0x55);
{
  const m = machine();
  assert.equal(call(m, 0xA004, 90), false);
  assert.equal(m.read(0xFF21) & 8, 8);
}
{
  const m = machine();
  insert(m, leader);
  assert.ok(call(m, 0xA004));
  assert.deepEqual([m.cpu.a, m.cpu.b, m.cpu.cc & 5], [0, 11, 5]);
}
for (const checksum of [0xC9, 0x02, 0xFF]) {
  const m = machine();
  const payload = [0xC0, 2, 3];
  insert(m, [...leader, 0x3C, 1, 3, ...payload, checksum, 0x55, 0x55]);
  m.ram.set([0x65, 0], 0x7E);
  assert.equal(call(m, 0xA006, 40), false);
  assert.equal(m.read(0xFF21) & 8, 0);
  assert.ok(call(m, 0xA004));
  assert.ok(call(m, 0xA006));
  assert.deepEqual([...m.ram.slice(0x6500, 0x6503)], payload);
  assert.deepEqual([m.cpu.x, m.cpu.a, m.ram[0x7C], m.ram[0x7D], m.ram[0x80], m.ram[0x81]],
    [0x6503, 1, 1, 3, 0xC9, checksum]);
  assert.equal(m.cpu.cc & 5, checksum === 0xC9 ? 5 : 1);
}
{
  const m = machine();
  const edges = [];
  const remove = m.busTaps.addWriteTap({ start: 0xFF20, end: 0xFF20 }, (_, value) => {
    edges.push([m.cycle, value]);
  });
  assert.ok(call(m, 0xA00C));
  assert.deepEqual([m.cpu.a, m.cpu.cc & 5, m.read(0xFF21) & 8], [0x55, 5, 8]);
  remove();
  assert.equal(edges.length, 256 * 8 * 2);
  for (let i = 0; i < edges.length; i += 2) {
    const highTime = edges[i + 1][0] - edges[i][0];
    assert.deepEqual([edges[i][1], edges[i + 1][1]], [0xFC, 0]);
    assert.equal(highTime < 300, (i / 2) % 2 === 0); // $55, low bit first
  }
}
for (const prepared of [false, true]) {
  const m = machine();
  m.deck.startRecording();
  if (prepared) assert.ok(call(m, 0xA00C));
  m.ram.set([1, 3, 0x65, 0], 0x7C);
  m.ram.set([7, 0x92, 0xF3], 0x6500);
  assert.ok(call(m, 0xA008));
  assert.deepEqual([m.cpu.a, m.cpu.b, m.cpu.x, m.cpu.cc & 5], [0x55, 0, 0x6503, 5]);
  assert.equal(m.read(0xFF21) & 8, prepared ? 8 : 0);
  const signal = m.deck.stopRecording();
  const bytes = Emu.samplesToCas(Emu.recordingToSamples(signal, m.tickHz), 44100).bytes;
  assert.deepEqual([...Emu.casBlocks(bytes)].map(b => [b.type, [...b.data], b.ok]),
    prepared ? [[1, [7, 0x92, 0xF3], true]] : []);
}
console.log('8/8 passed');
