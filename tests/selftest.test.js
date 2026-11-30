// The ROM self-test (js/selftest.js): that it passes what a working BASIC does and FAILS what a broken one gets wrong,
// and that its report counts exactly that. No BASIC ROM may be used here (AGENTS.md section 1), so two stand-ins:
//
// 1. A ROM that is BASIC in nothing but its prompt (tools/selftest/ok-rom.js, our own code): it shows "OK" and reads
//    the keyboard, answering nothing. The self-test runs on the real machine with it, typing through the real
//    keyboard matrix, the tape through the real deck: the boot check must pass and every other check fail, "1/8".
//    A ROM with no prompt at all: the boot check fails and nothing else runs, "0/1".
// 2. A scripted BASIC (FakeBasic below): the self-test's own checks, run against a stand-in that answers each command
//    as BASIC would (the product, the symbols, TIMER, a CLOADM'd program really run on the CPU, a CLOAD'd program's
//    PRINT, JOYSTK from the joystick, SOUND as DAC changes, a PMODE 4 line drawn into the machine's video memory and
//    shown through the SAM and the VDG, BREAK back to text, MEM). Every check passes; then each answer is made wrong
//    in turn, and exactly that check must fail (or, for the two informational ones, not pass), with the report's
//    count one lower. A BASIC that prints BREAK but stays in PMODE 4 fails the BREAK check too, and so does one that
//    returns to text mode without printing BREAK.
// Run: node tests/selftest.test.js
const Emu = require('./load')();
const { casBlocks } = require('../js/media/cassette.js');
const { okRom } = require('../tools/selftest/ok-rom.js');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const J = JSON.stringify;
const verdict = (r) => (r.pass ? 'PASS' : r.info ? 'INFO' : 'FAIL');
const countLine = (t) => (/^result: (\d+\/\d+) passed$/m.exec(t.report()) || [])[1];

// ---------------- the scripted BASIC ----------------
// The text screen is its own 16 lines; typing goes to it (this.type, and the machine's typist, which the SOUND check
// uses directly), ENTER runs the line. `wrong` names the one answer to get wrong.
const VDG = (ch) => { const c = ch.charCodeAt(0); return c >= 0x40 ? c & 0x3F | 0x40 : c + 0x40; };
class FakeBasic extends Emu.SelfTest {
  constructor(wrong = null) {
    // the CoCo with both BASIC sockets filled (bytes that are not BASIC: this BASIC is the script), so the self-test
    // runs its Extended BASIC checks too (TIMER, PMODE)
    super('coco', { bas: okRom(Emu), extbas: new Uint8Array(0x2000).fill(0x39) });
    this.wrong = wrong;
    this.lines = ['OK'];
    this.cur = '';
    this.timerAt = 0;
    this.motorOff = null;     // frame at which a CLOAD's motor stops
    this.sounding = 0;        // frames of SOUND left
    this.program = [];        // the BASIC program's lines (NEW clears them)
    this.m.typist.type = (t) => this.feed(t);      // (the SOUND check types through the machine's typist itself)
    const setKey = this.m.setKey.bind(this.m);
    this.m.setKey = (k, down) => { if (k === 'BREAK' && down) this.breakKey(); return setKey(k, down); };
  }
  screenLines() { return this.lines.slice(-16).concat(Array(16).fill('')).slice(0, 16); }
  print(s) { this.lines.push(s); }
  async type(text, settle = 25) { this.feed(text); await this.run(settle); }
  async run(k) {
    for (let i = 0; i < k; i++) {
      this.frames++;
      // a frame's audio events: (time, level) pairs, one pair for the frame's start and one per change
      const changes = this.sounding > 0 && this.wrong !== 'sound' ? 8 : 0;
      this.m.audioEvents = Array(2 * (1 + changes)).fill(0);
      if (this.sounding > 0) this.sounding--;
      if (this.motorOff != null) { this.m.deck.motor = this.frames < this.motorOff; if (!this.m.deck.motor) this.motorOff = null; }
    }
  }
  feed(text) {
    for (const ch of text) {
      if (ch !== '\r') { this.cur += ch; continue; }
      this.print(this.cur);
      const line = this.cur;
      this.cur = '';
      this.enter(line);
    }
  }
  // what BASIC answers a line with
  enter(line) {
    const w = this.wrong;
    if (/^\d+ /.test(line)) { this.program.push(line); return; }
    if (line === 'CLS') { this.lines = []; return; }
    if (line === 'NEW') { this.program = []; return; }
    if (line === 'PRINT 123*456') return this.print(w === 'arithmetic' ? '56089' : String(123 * 456));
    let m = /^PRINT "(.*)"$/.exec(line);
    if (m) return this.print(w === 'symbols' ? m[1].replace('@', '') : m[1]);
    if (line === 'TIMER=0') { this.timerAt = this.frames; return; }
    if (line === 'PRINT TIMER') return this.print(String(this.frames - this.timerAt + (w === 'timer' ? 30 : 0)));
    if (line === 'CLOADM:EXEC') return this.cloadm();
    if (line === 'CLOAD') { this.motorOff = this.frames + 40; this.m.deck.motor = true; return; }
    if (line === 'RUN') return this.runProgram();
    if (line === 'PRINT JOYSTK(0)') return this.print(String(w === 'joystick' ? 0 : this.m.joy[0][0]));
    m = /^SOUND (\d+),(\d+)$/.exec(line);
    if (m) { this.sounding = Number(m[2]) * 6; return; }       // the tone lasts a few frames per unit of duration
    if (line === 'PRINT MEM') return this.print(w === 'mem' ? '5000' : '24871');
    this.print('?SN ERROR');
  }
  // CLOADM: the tape's blocks read from the deck's tape (the namefile's load and exec, the data blocks), loaded into
  // memory and EXECed on the machine's own CPU, which returns to a SYNC-free spin we stop at
  cloadm() {
    if (this.wrong === 'cloadm') return;
    const blocks = [...casBlocks(this.m.deck.tape.bytes)].filter((b) => b.ok);
    const name = blocks.find((b) => b.type === 0x00), data = blocks.filter((b) => b.type === 0x01);
    const load = (name.data[11] << 8) | name.data[12], exec = (name.data[13] << 8) | name.data[14];
    let at = load;
    for (const b of data) for (const v of b.data) this.m.ram[at++] = v;
    const cpu = this.m.cpu, back = 0x7000;
    this.m.ram[back] = 0x20; this.m.ram[back + 1] = 0xFE;            // BRA * : where the RTS comes back to
    cpu.s = 0x7F00; cpu.s -= 2; this.m.ram[cpu.s] = back >> 8; this.m.ram[cpu.s + 1] = back & 0xFF;
    cpu.cc |= 0x50; cpu.pc = exec;
    for (let i = 0; i < 10000 && cpu.pc !== back; i++) cpu.step();
  }
  // RUN: the program CLOAD read is the tape's ASCII lines; RUN with a PMODE line draws, with a PRINT line prints
  runProgram() {
    const tape = this.m.deck.tape;
    if (!this.program.length && tape) {
      const data = [...casBlocks(tape.bytes)].filter((b) => b.ok && b.type === 0x01).flatMap((b) => [...b.data]);
      this.program = String.fromCharCode(...data).split('\r').filter(Boolean);
    }
    for (const l of this.program) {
      const p = /PRINT "(.*)"/.exec(l);
      if (/PMODE4/.test(l)) { this.pmode(); return; }
      if (p && this.wrong !== 'cload') this.print(p[1]);
    }
  }
  // PMODE4,1:PCLS:SCREEN1,1:LINE(0,0)-(255,191),PSET, in the machine: the bitmap at $0600 (page 1), the SAM's
  // display offset and mode, PIA1 B's VDG mode lines (A/G, GM2-0, CSS)
  pmode() {
    const m = this.m, base = 0x0600;
    m.ram.fill(0, base, base + 0x1800);
    if (this.wrong !== 'pmode') for (let y = 0; y < 192; y++) { const x = Math.round(y * 255 / 191); m.ram[base + y * 32 + (x >> 3)] |= 0x80 >> (x & 7); }
    m.write(0xFF23, 0x00); m.write(0xFF22, 0xFF); m.write(0xFF23, 0x04); m.write(0xFF22, 0xF8);
    for (const a of [0xFFC5, 0xFFC3, 0xFFC0, 0xFFC7, 0xFFC9, 0xFFCA, 0xFFDD]) m.write(a, 0);     // V=6; F=3 ($0600); M1: 64K, as BASIC sets it
    m.runFrame(); m.runFrame();
    this.graphics = true;
  }
  breakKey() {
    if (!this.graphics) return;
    this.graphics = false;
    if (this.wrong === 'break') return;
    const m = this.m;
    // 'break-stays-graphics': BASIC prints its BREAK message but leaves the VDG and the SAM in PMODE 4
    if (this.wrong !== 'break-stays-graphics') {
      m.write(0xFF22, 0x00);
      for (const a of [0xFFC4, 0xFFC2, 0xFFC0, 0xFFC6, 0xFFC9, 0xFFCA]) m.write(a, 0);     // V=0; F=2 ($0400)
    }
    for (let i = 0x400; i < 0x600; i++) m.ram[i] = 0x60;
    // 'break-no-message': back to text mode, but BASIC prints nothing
    if (this.wrong !== 'break-no-message') [...'BREAK IN 20'].forEach((c, i) => { m.ram[0x400 + i] = VDG(c); });
    m.runFrame(); m.runFrame();
    if (this.wrong !== 'break-no-message') this.print('BREAK IN 20');
  }
}

(async () => {
  // ---------------- 1. the OK-only ROM, on the real machine ----------------
  {
    const t = new Emu.SelfTest('coco', { bas: okRom(Emu) });
    const res = await t.runAll();
    const got = res.map((r) => `${verdict(r)} ${r.name}`);
    check('a ROM with only an OK prompt: the boot check passes and every other check fails (8 checks on a CoCo with Color BASIC alone)',
      J(got) === J(['PASS Boot to OK prompt', 'FAIL Arithmetic', 'FAIL Keyboard symbols', 'FAIL CLOADM + EXEC from tape', 'INFO CLOAD ASCII BASIC from tape',
        'FAIL Joystick (JOYSTK)', 'FAIL Sound (SOUND)', 'INFO PRINT MEM']), J(got));
    check('...and the report says 1/8 passed', countLine(t) === '1/8', t.report().split('\n').slice(0, 8).join(' | '));
    check('...and a failed check carries the screen it saw (the OK line), a passed one none',
      res.filter((r) => !r.pass).every((r) => /OK/.test(r.screen)) && res[0].screen === null, J(res.map((r) => r.screen && r.screen.slice(0, 20))));
    check('...and names the ROM by size and CRC32 only, as an unrecognised dump', /Color BASIC: 8192 bytes, CRC32 [0-9A-F]{8} \(unrecognised dump\)/.test(t.report()) && /Extended Color BASIC: not loaded/.test(t.report()));
  }
  {
    const t = new Emu.SelfTest('coco', { bas: new Uint8Array(0x2000).fill(0x39) });
    const res = await t.runAll();
    check('a ROM with no prompt: the boot check fails, nothing else runs, 0/1', res.length === 1 && !res[0].pass && /no OK prompt within 600 frames/.test(res[0].detail) && countLine(t) === '0/1', J(res));
  }

  // ---------------- 2. the scripted BASIC ----------------
  const ALL = ['Boot to OK prompt', 'Arithmetic', 'Keyboard symbols', 'Field-sync interrupt (TIMER)', 'CLOADM + EXEC from tape', 'CLOAD ASCII BASIC from tape',
    'Joystick (JOYSTK)', 'Sound (SOUND)', 'Graphics (PMODE 4 LINE)', 'BREAK returns to text mode', 'PRINT MEM'];
  const right = new FakeBasic();
  const ok = await right.runAll();
  check(`a BASIC that answers right passes all ${ALL.length} checks, Extended BASIC's included`, J(ok.map((r) => r.name)) === J(ALL) && ok.every((r) => r.pass),
    J(ok.filter((r) => !r.pass).map((r) => `${r.name}: ${r.detail}`)));
  check(`...and the report says ${ALL.length}/${ALL.length} passed`, countLine(right) === `${ALL.length}/${ALL.length}`, countLine(right));
  // each wrong answer fails exactly its own check
  for (const [wrong, name, informational] of [
    ['arithmetic', 'Arithmetic'], ['symbols', 'Keyboard symbols'], ['timer', 'Field-sync interrupt (TIMER)'], ['cloadm', 'CLOADM + EXEC from tape'],
    ['cload', 'CLOAD ASCII BASIC from tape', true], ['joystick', 'Joystick (JOYSTK)'], ['sound', 'Sound (SOUND)'], ['pmode', 'Graphics (PMODE 4 LINE)'],
    ['break', 'BREAK returns to text mode'], ['break-stays-graphics', 'BREAK returns to text mode'], ['break-no-message', 'BREAK returns to text mode'], ['mem', 'PRINT MEM', true]]) {
    const t = new FakeBasic(wrong);
    const res = await t.runAll();
    const failed = res.filter((r) => !r.pass);
    check(`a BASIC that gets ${wrong} wrong: "${name}" ${informational ? 'is not passed (INFO)' : 'FAILS'}, and only it; ${ALL.length - 1}/${ALL.length}`,
      failed.length === 1 && failed[0].name === name && failed[0].info === !!informational && countLine(t) === `${ALL.length - 1}/${ALL.length}`
      && new RegExp(`^${informational ? 'INFO' : 'FAIL'}  ${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'm').test(t.report()),
      J(failed.map((r) => `${verdict(r)} ${r.name}: ${r.detail}`)));
  }
  {
    // This BASIC wrote BREAK IN 20 into the text screen's memory, which PMODE 4 does not show: so its failure above is
    // the mode left in graphics, not a missing message (break-no-message is the other half: text mode, no message)
    const t = new FakeBasic('break-stays-graphics');
    await t.runAll();
    const text = Array.from(t.m.ram.slice(0x400, 0x40B), (b) => String.fromCharCode((b & 0x3F) < 0x20 ? (b & 0x3F) | 0x40 : b & 0x3F)).join('');
    check('...the BASIC that stays in PMODE 4 did print its BREAK message (to the text screen it does not show)', text === 'BREAK IN 20', J(text));
  }

  // ---------------- the words around it ----------------
  // the panel's "load the ROMs first" names a button the page has, and docs/using.md says what the self-test is
  const fs = require('fs'), path = require('path');
  const ROOT = path.join(__dirname, '..');
  const panel = fs.readFileSync(path.join(ROOT, 'js/ui/selftest-panel.js'), 'utf8'), html = fs.readFileSync(path.join(ROOT, 'play/index.html'), 'utf8');
  const named = (/ROMs first \(([^)]*?) or \?rom=URL\)/.exec(panel) || [])[1];
  check('the panel\'s "load the ROMs first" names a button the page has', !!named && html.includes(`>${named}<`) && html.includes('>ROM self-test<'), named);
  const using = fs.readFileSync(path.join(ROOT, 'docs/using.md'), 'utf8');
  const section = (/^## ROM self-test\n([\s\S]*?)\n---/m.exec(using) || [])[1] || '';
  check('docs/using.md: the self-test is for any model (not "the Dragon ROMs"), and names the page\'s buttons',
    /any\s+model/.test(section) && !/The Dragon ROMs/.test(section) && /\*\*Add ROMs…\*\*/.test(section) && /\*\*ROM self-test\*\*/.test(section), section.slice(0, 200));
  check('docs/using.md lists every check the self-test runs', ['`OK`', 'arithmetic', 'shifted symbol', '`TIMER`', '`CLOADM`/`EXEC`', 'ASCII `CLOAD`', '`JOYSTK`', '`SOUND`', '`PMODE 4`', 'BREAK', '`MEM`', '64K mode']
    .every((w) => section.includes(w)) && ALL.length === 11);

  console.log(`\n${n - fail}/${n} passed`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL', e.stack); process.exitCode = 1; });
