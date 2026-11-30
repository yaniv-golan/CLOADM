// The built-in firmware's start: the condition codes it leaves the CPU with (js/machines/stub.js stubVectors), on a
// Dragon, a CoCo 1/2 and a CoCo 3. The expected value is not read from the code under test: it is worked out from the
// 6809's CC register (MC6809 data sheet, "Condition Code Register": E bit 7, F bit 6, H bit 5, I bit 4, then N Z V C)
// and from what the stub's source asks of the interrupts:
//  * its IRQ handler (stub.js, IRQ at $B040) acknowledges PIA0 port B, and its PIA set-up (cocopia.js stubPias)
//    turns the field-sync interrupt on ($FF03 = $35: CB1 interrupt enabled), so IRQ must be ENABLED (I clear);
//  * its PIA set-up leaves the cartridge FIRQ off ($FF23 = $3C: CB1 interrupt disabled), and the stub's FIRQ handler is
//    only an acknowledgement, so FIRQ starts MASKED (F set);
//  * nothing is pending and no flags are set: E, H, N, Z, V and C clear.
// Then the consequence is checked as well: with IRQ enabled, the stub takes the field-sync IRQ and acknowledges it
// within the first frames (PIA0's CB1 flag is cleared by the handler's read of $FF02), which it could not with I set.
// Run: node tests/stub-start.test.js
const fs = require('fs'), path = require('path');
const Emu = require('./load')();

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const hex = (v) => '$' + v.toString(16).toUpperCase().padStart(2, '0');

// the CC bits, from the data sheet
const CC = { E: 0x80, F: 1 << 6, H: 1 << 5, I: 1 << 4, N: 1 << 3, Z: 1 << 2, V: 1 << 1, C: 1 };
// what the stub's source asks: the IRQ handler and the field-sync interrupt on, the cartridge FIRQ off
const stub = read('js/machines/stub.js'), pia = read('js/machines/cocopia.js');
const irqServiced = /^IRQ\s+LDA\s+\$FF02/m.test(stub) && /w\(0xFF03, 0x35\)/.test(pia) && (0x35 & 0x01) === 0x01;
const firqOff = /w\(0xFF23, 0x3C\)/.test(pia) && (0x3C & 0x01) === 0x00;
check('the stub\'s source services the field-sync IRQ and leaves the cartridge FIRQ off (what the expected CC rests on)', irqServiced && firqOff, JSON.stringify({ irqServiced, firqOff }));
const want = (firqOff ? CC.F : 0) | (irqServiced ? 0 : CC.I);   // F set, I clear, nothing else: $40

for (const id of ['dragon64', 'coco', 'coco3']) {
  const m = Emu.createMachine(id);
  m.reset(true);
  m.stubInit();
  check(`${id}: the stub starts with CC ${hex(want)} (FIRQ masked, IRQ enabled, no flags), as the data sheet's bits and the stub's interrupts give it`,
    m.cpu.cc === want, `CC ${hex(m.cpu.cc)}`);
  // and it does take the field-sync IRQ: after a few frames (a field sync each) PIA0's CB1 flag is clear, cleared by
  // the handler's read of $FF02; with IRQ masked it would stay raised from the first field sync on
  for (let f = 0; f < 3; f++) m.runFrame();
  check(`${id}: ...and with IRQ enabled the field-sync IRQ is taken and acknowledged (PIA0's CB1 flag cleared)`, !m.pia0.b.irq1, `CB1 flag ${m.pia0.b.irq1}`);
}

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
