// A Debugger stop, the Session's half: it stays until the person resumes it, or a launch releases it.
//  * Reset, a power cycle, a load (a program, a tape, the welcome menu, LIZA, a game) and a machine switch each
//       release the stop (debugger.stopped false), keep the breakpoints, and emit ('released', pc) once.
//  * The status line says "Stopped in the Debugger" or "Paused" in place of the speed.
//  * The person's typing while stopped is refused (typeText returns 0 and queues nothing); 'typing-refused' is
//       emitted once per stop; after Resume typing works again.
// The page's half (the strip, the Pause button, the status line, the toasts) is the browser check's debuggerScreen
// group (debuggerStopChecks).
const fs = require('fs'), path = require('path');
const Emu = require('./load')();
const { MemoryMediaStore } = require('../js/host/media-store-memory.js');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const bin = (file) => new Uint8Array(fs.readFileSync(path.join(__dirname, '..', 'examples', file)));
const run = (s, ms = 100) => { let t = 0; return s.advance(ms, { now: () => (t += 0.001) }); };
// a session on the no-ROM stub running LIZA, stopped by the Debugger with a breakpoint set; events recorded
const stopped = () => {
  const s = new Emu.Session({ store: Emu.memoryStore(), media: new MemoryMediaStore() });
  s.switchMachine('dragon64', null, { menu: false });
  s.runLiza(bin('liza.bin'));
  run(s, 200);
  s.debug.addBreakpoint(0xBFF0);   // (never reached: it only has to survive the release)
  s.debug.halt();
  const events = [];
  s.on((ev, arg) => events.push([ev, arg]));
  return { s, events, pc: s.debug.pc };
};
const released = (events) => events.filter(([ev]) => ev === 'released');

for (const [what, act] of [
  ['Reset', (s) => s.reset()],
  ['a power cycle', (s) => s.powerCycle({ menu: false })],
  ['a load (a .bin)', (s) => s.load('prog.bin', new Uint8Array([0x55, 2, 0x30, 0x00, 0x00, 0x02, 0x30, 0x00, 0xAA, 0x20, 0xFE]), { remember: false })],
  ['LIZA from the shelf', (s) => s.runLiza(bin('liza.bin'))],
  ['the welcome menu', (s) => s.startWelcome(bin('welcome.bin'), { greeting: 'back', gen: s.welcomeGenNow() })],
]) {
  const { s, events, pc } = stopped();
  const before = s.debug.stopped && s.paused;
  act(s);
  const r = released(events);
  check(`debugger stop: ${what} releases a Debugger stop`, before && !s.debug.stopped && !s.paused, JSON.stringify({ before, stopped: s.debug.stopped }));
  check(`debugger stop: ...says so once, with the PC it was stopped at`, r.length === 1 && r[0][1] === pc, JSON.stringify(r));
  check(`debugger stop: ...and keeps the breakpoints`, s.debug.breakpoints().includes(0xBFF0), JSON.stringify(s.debug.breakpoints()));
  check(`debugger stop: ...emits 'launch' (the page lets go of its own Pause on it)`, events.some(([ev]) => ev === 'launch'));
  check(`debugger stop: ...and the machine runs`, (() => { const f = s.shownMachine.frameCount; run(s); return s.shownMachine.frameCount > f; })());
}
{
  const { s, events, pc } = stopped();
  s.switchMachine('coco', null, { menu: false });
  const r = released(events);
  check('debugger stop: a machine switch releases the stop (the Debugger goes with the machine) and says so', !s.paused && r.length === 1 && r[0][1] === pc, JSON.stringify(r));
}
{
  // nothing stopped: a launch says nothing
  const s = new Emu.Session({ store: Emu.memoryStore(), media: new MemoryMediaStore() });
  s.switchMachine('dragon64', null, { menu: false });
  const events = [];
  s.on((ev) => events.push(ev));
  s.debug; s.reset();
  check('debugger stop: a launch with no stop releases nothing (launch, no released)', events.includes('launch') && !events.includes('released'), events.join());
}

// The status line says stopped or paused in place of the speed
{
  const { s } = stopped();
  check('debugger stop: stopped, the status line reads "Stopped in the Debugger", no fps', /^Stopped in the Debugger/.test(s.statusLine(50)) && !/fps/.test(s.statusLine(50)), s.statusLine(50));
  s.resume();
  check('debugger stop: the page\'s Pause: "Paused", no fps', /^Paused/.test(s.statusLine(0, true)) && !/fps/.test(s.statusLine(0, true)), s.statusLine(0, true));
  check('debugger stop: running: the speed', /^50 fps · 100%/.test(s.statusLine(50)), s.statusLine(50));
  check('debugger stop: running again, the speed not measured yet: "Running", nothing from before the stop', /^Running/.test(s.statusLine(null)), s.statusLine(null));
}

// A tape with the motor on: "playing" in words (no ▶) only while it can play; paused by the page or stopped in the
// Debugger, the motor still on, the line says neither
{
  const { s } = stopped();
  s.insertTape('LONG.CAS', Emu.buildCas([{ name: 'LONG', type: 'binary', load: 0x3000, exec: 0x3000, data: new Uint8Array(600) }], { family: 'dragon' }));
  s.shownMachine.deck.setMotor(true);
  const stop = s.statusLine(50);
  check('status line: stopped in the Debugger with the motor on: the tape, no ▶ and no "playing"', /^Stopped in the Debugger · tape LONG\.CAS \d+%$/.test(stop), stop);
  s.resume();
  const paused = s.statusLine(0, true);
  check('status line: the page\'s Pause with the motor on: "Paused · tape LONG.CAS 0%", no ▶ and no "playing"', paused === 'Paused · tape LONG.CAS 0%', paused);
  const playing = s.statusLine(50);
  check('status line: running with the motor on: "50 fps · 100% · tape LONG.CAS 0% playing" (a word, no ▶)', playing === '50 fps · 100% · tape LONG.CAS 0% playing', playing);
  s.shownMachine.deck.setMotor(false);
  check('status line: running, the motor off: no "playing"', s.statusLine(50) === '50 fps · 100% · tape LONG.CAS 0%', s.statusLine(50));
}

// Typing while stopped
{
  const { s, events } = stopped();
  const m = s.shownMachine, keys = m.stubKeys.length;
  const n = [s.typeText('A'), s.typeText('B'), s.typeText('C')];
  const told = events.filter(([ev]) => ev === 'typing-refused').length;
  check('debugger stop: three keys typed while stopped are refused: nothing queued', n.every((x) => x === 0) && m.stubKeys.length === keys, JSON.stringify({ n, keys, now: m.stubKeys.length }));
  check('debugger stop: ...and the person is told once for the stop', told === 1, String(told));
  s.resume();
  run(s);
  check('debugger stop: ...after Resume nothing typed while stopped arrives', m.stubKeys.length === keys);
  check('debugger stop: ...and typing goes in again', s.typeText('D') === 1 && m.stubKeys.length === keys + 1);
  s.debug.halt();
  s.typeText('E');
  check('debugger stop: a new stop tells again, once', events.filter(([ev]) => ev === 'typing-refused').length === 2);
}

// A load is a launch only once it is accepted. A refused one leaves the stop (and the page's Pause) as it was.
for (const [what, name, bytes] of [
  ['a .wav that is no recording', 'noise.wav', new Uint8Array(64).fill(0x41)],
  ['a BASIC listing on a machine with no BASIC ROM', 'prog.bas', new TextEncoder().encode('10 PRINT "HI"\n20 GOTO 10\n')],
]) {
  const { s, events, pc } = stopped();
  let threw = null;
  try { s.load(name, bytes, { remember: false }); } catch (e) { threw = e; }
  check(`debugger stop: ${what} is refused`, threw instanceof Emu.SessionError, String(threw));
  check(`debugger stop: ...and keeps the stop where it was: no 'released', no 'launch'`, s.paused && s.debug.pc === pc
    && !events.some(([ev]) => ev === 'released' || ev === 'launch'), JSON.stringify(events.map(([ev]) => ev)));
}
// Two refusals that come late in a load (a launch moved ahead of them would release the stop): a BASIC tape on a machine
// with no BASIC ROM (the .cas fast-load branch's own refusal), and a raw file whose load and exec addresses the
// person does not give (askAddresses -> null). Each is refused and keeps the stop.
{
  // a .cas holding a tokenised BASIC program (file type 0, not ASCII): a header block, one data block, the end block
  const blk = (type, data) => { let sum = (type + data.length) & 0xFF; for (const v of data) sum = (sum + v) & 0xFF; return [0x3C, type, data.length, ...data, sum, 0x55]; };
  const header = [...new TextEncoder().encode('PROG    '), 0, 0, 0, 0, 0, 0, 0];   // name, type 0 (BASIC), binary, gap, exec, load
  const cas = new Uint8Array([...Array(128).fill(0x55), ...blk(0, header), ...Array(128).fill(0x55), ...blk(1, [0x1E, 0x0A, 0, 10, 0x87, 0]), ...blk(0xFF, [])]);
  for (const [what, name, bytes, opts] of [
    ['a BASIC tape (.cas, type 0) on a machine with no BASIC ROM', 'prog.cas', cas, {}],
    ['a raw file whose addresses are not given (askAddresses -> null)', 'data.raw', new Uint8Array(48).fill(0x01), { askAddresses: () => null }],
  ]) {
    const { s, events, pc } = stopped();
    let threw = null;
    try { s.load(name, bytes, Object.assign({ remember: false }, opts)); } catch (e) { threw = e; }
    check(`debugger stop: ${what} is refused`, threw instanceof Emu.SessionError, String(threw));
    check('debugger stop: ...and keeps the stop where it was: no \'released\', no \'launch\'', s.paused && s.debug.pc === pc
      && !events.some(([ev]) => ev === 'released' || ev === 'launch'), JSON.stringify(events.map(([ev]) => ev)));
  }
}
// A launch on ANOTHER machine leaves this machine's stop in place (a power cycle of another machine: the chat's
// own power, or a load's target that is not the machine on screen)
{
  const { s, events, pc } = stopped();
  const other = s.shownMachine;
  s.switchMachine('coco', null, { menu: false });   // (a fresh machine on screen; the old one is "another machine")
  s.debug.halt();
  events.length = 0;
  s.powerCycle({ menu: false, on: other, reason: 'test' });
  check('debugger stop: a power cycle of another machine leaves the stop on the machine on screen', s.paused && !events.some(([ev]) => ev === 'released'),
    JSON.stringify({ paused: s.paused, events: events.map(([ev]) => ev), pc }));
}

// Session.stoppedOn, the one test the person's typing and Claude's and the MCP tools share: the machine the Debugger
// stopped, and no other
{
  const { s, pc } = stopped();
  const other = s.shownMachine;
  const at = s.stoppedOn(other);
  check('stoppedOn: the stopped machine -> where and why', at && at.pc === pc && at.kind === 'halt', JSON.stringify(at));
  s.switchMachine('coco', null, { menu: false });
  s.debug.halt();
  check('stoppedOn: another machine is not stopped by this Debugger, and its typing is not refused', s.stoppedOn(other) === null && !s.refuseTyping(other)
    && !!s.stoppedOn(s.shownMachine), JSON.stringify(s.stoppedOn(other)));
  s.resume();
  check('stoppedOn: resumed -> null', s.stoppedOn() === null);
}

(async () => {
  // b4 (the reviewer's F4): a disk the person puts in - from the Library or a drive's menu (mountDisk), or a drop or
  // Open (importDisk, which mounts) - is a launch, once it is in; a refused mount leaves the stop
  const s = new Emu.Session({ store: Emu.memoryStore(), media: new MemoryMediaStore() });
  await s.ready();
  s.switchMachine('dragon64', null, { menu: false });
  s.runLiza(bin('liza.bin'));
  run(s, 200);
  const disk = Emu.blankDisk('vdk', 40, 1);
  await s.drives.importImage('stored.vdk', disk, 0);
  await s.drives.eject(0);
  const events = [];
  s.on((ev, arg) => events.push([ev, arg]));
  s.debug.halt();
  let refused = null;
  try { await s.drives.mount(0, 'nosuch.vdk'); } catch (e) { refused = e; }
  check('debugger stop: a refused mount (no such disk) keeps the stop and says nothing', refused instanceof Emu.SessionError && s.paused
    && !events.some(([ev]) => ev === 'released'), String(refused));
  const pc = s.debug.pc;
  await s.drives.mount(0, 'stored.vdk');
  let r = events.filter(([ev]) => ev === 'released');
  check('debugger stop: a disk mounted from the Library (mountDisk) is a launch: the stop is released, once, with its PC', !s.paused && r.length === 1 && r[0][1] === pc, JSON.stringify(r));
  await s.drives.eject(0);
  s.debug.halt();
  events.length = 0;
  await s.drives.importImage('dropped.vdk', Emu.blankDisk('vdk', 40, 1), 1);
  r = events.filter(([ev]) => ev === 'released');
  check('debugger stop: a disk dropped or opened (importDisk) is a launch too, released once', !s.paused && r.length === 1, JSON.stringify(r));

  // The held mount - NitrOS-9's own boot disk going in as part of its start (bootNitros9's drives.mount with HELD) -
  // is the Session's work, not one of the person's disks: the mount itself launches nothing. (Asked of the mount
  // alone, by wrapping it: whether the boot as a whole should be a launch is not this test's question.)
  {
    const { makeOs9Disk } = require('../tools/nitros9/os9-image.js');
    const f = new Emu.Session({ store: Emu.memoryStore(), media: new MemoryMediaStore() });
    await f.ready();
    f.switchMachine('coco3', { cpu: '6809', ram: 128, becker: false }, { menu: false });
    await f.media.write('disks/floppy9.dsk', makeOs9Disk(Emu, { driver: 'rb1773', port: 'floppy', sides: 2, sectors: 1440, cpu: '6809' }));
    run(f, 100);
    f.debug.halt();
    const mounts = [];
    let inMount = null;
    const mount = f.drives.mount.bind(f.drives);
    f.drives.mount = async (drive, name, opts = {}) => {
      inMount = { held: Object.getOwnPropertySymbols(opts).length > 0, launches: 0 };
      try { return await mount(drive, name, opts); } finally { mounts.push(inMount); inMount = null; }
    };
    f.on((ev) => { if (ev === 'launch' && inMount) inMount.launches++; });
    const said = await f.bootNitros9('floppy9.dsk', 'disk');
    check('debugger stop: the NitrOS-9 boot mounts its floppy as a held mount, and that mount launches nothing',
      /in floppy drive 0/.test(said) && mounts.length === 1 && mounts[0].held && mounts[0].launches === 0, JSON.stringify({ said, mounts }));
  }
  // Booting NitrOS-9 is a launch: accepted, it releases a Debugger stop, once, with the PC;
  // refused (here: a Multi-Pak in the port, the boot's last refusal), it keeps the stop
  {
    const { makeOs9Disk } = require('../tools/nitros9/os9-image.js');
    const f = new Emu.Session({ store: Emu.memoryStore(), media: new MemoryMediaStore() });
    await f.ready();
    f.switchMachine('coco3', { cpu: '6809', ram: 128, becker: false }, { menu: false });
    await f.media.write('disks/floppy9.dsk', makeOs9Disk(Emu, { driver: 'rb1773', port: 'floppy', sides: 2, sectors: 1440, cpu: '6809' }));
    run(f, 100);
    const events = [];
    f.on((ev, arg) => events.push([ev, arg]));
    f.shownMachine.insertCartridge(new Emu.devices.multi([null, null, null, null]));
    f.debug.halt();
    const pc0 = f.debug.pc;
    let refused = null;
    try { await f.bootNitros9('floppy9.dsk', 'disk'); } catch (e) { refused = e; }
    check('debugger stop: a refused NitrOS-9 boot (a Multi-Pak in the port) keeps the stop and releases nothing',
      /take the Multi-Pak out/.test(String(refused)) && f.paused && f.debug.pc === pc0 && !events.some(([ev]) => ev === 'released'), String(refused));
    f.shownMachine.ejectCartridge();
    events.length = 0;
    const said = await f.bootNitros9('floppy9.dsk', 'disk');
    const r = events.filter(([ev]) => ev === 'released');
    check('debugger stop: an accepted NitrOS-9 boot is a launch: the stop is released, once, with its PC, and the machine runs',
      /in floppy drive 0/.test(said) && !f.paused && r.length === 1 && r[0][1] === pc0 && run(f) > 0, JSON.stringify({ said, r }));
  }

  console.log(fail ? `${fail} FAILED` : 'all debugger-stop checks passed');
  process.exitCode = fail ? 1 : 0;
})();
