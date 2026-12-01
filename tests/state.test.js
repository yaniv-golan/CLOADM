const path = require('path');
const fs = require('fs');
// Snapshot round trip for every machine family: run each family's diagnostic firmware partway,
// take a snapshot (through JSON, as a file would), keep running the original, and check that a
// machine restored from the snapshot produces exactly the same instruction trace (registers and
// cycle counts) and the same frames. Also checks the refusal of mismatched snapshots.
const { Emu, check, spec, fnv, run, counts, checkNames, missingFromSlice } = require('./state-common.js');


const cases = [
  ['dragon64', spec('sam').trace('dragon64', { regenerate: false }), 37],
  ['coco', spec('sam').trace('coco', { regenerate: false }), 41],
  ['coco3', spec('coco3').trace('coco3', { regenerate: false }), 23],
  ['coco3 128K', spec('coco3').trace('coco3', { regenerate: false, config: { ram: 128 } }), 29],
  ['mc10', spec('mc10').trace('mc10', { regenerate: false }), 31],
];
// SAM CPU rate (rate.asm reaches rate 01 at frame 15, 11 at 21, 10 at 27): mid-slice MAME state with
// config.mameCompat, cycle speed state without it; fast-rate video during the garbage display (fastvid.asm)
for (const [rate, at] of [['00', 9], ['01', 17], ['11', 23], ['10', 30]]) {
  cases.push([`dragon64 rate ${rate}`, spec('sam').rate('dragon64'), at]);
  const hw = spec('sam').rate('dragon64', { config: { mameCompat: false } });
  cases.push([`dragon64 rate ${rate} hardware`, hw, at]);
}
cases.push(['coco rate 01', spec('sam').rate('coco'), 17]);
{
  const t = spec('sam').rate('dragon64', { file: 'fastvid.asm', config: { mameCompat: false } });
  cases.push(['dragon64 fast-rate video', t, 60]);
}

for (const [name, t, at] of cases) {
  const a = t.machine();
  for (let f = 0; f < at; f++) a.runFrame();
  if (name === 'dragon64 fast-rate video') check('snapshot taken while the CPU has the VDG slot', a.sam.rate === 2 && a.vlog.length > 0);
  const text = Emu.state.toJSON(a.snapshot());
  const continued = run(a, t.regs, 40);
  const b = Emu.restoreSnapshot(Emu.state.fromJSON(text), a.roms);
  for (const k of t.keys || []) b.setKey(k, true);   // host input is not part of a snapshot
  const restored = run(b, t.regs, 40);
  check(`${name}: restored machine runs identically`, continued === restored, `(snapshot ${(text.length / 1024).toFixed(0)} KB at frame ${at})`);
  // restored in place, over its own later state: the cartridge in the port is detached before the snapshot's
  // event queue comes back, so the restored device's events (same names) stay
  if (a.cartPort) {
    a.restore(Emu.state.fromJSON(text));
    for (const k of t.keys || []) a.setKey(k, true);
    check(`${name}: restored in place over the running machine, runs identically`, run(a, t.regs, 40) === continued);
  }
}

// CoCo 3 power-on: the first line's HS fall is no edge on PIA0 CA1 (js/machines/coco3.js hsFallEvent, its 'powerOn'
// event). A snapshot taken before that fall carries the event, and the restored machine runs linesync.asm (HS polled
// from reset) exactly as the uninterrupted one does.
{
  const t = spec('coco3').fieldsync('coco3', { file: 'linesync.asm' });
  const a = t.machine();
  a.runCycles(a.cycle + 100);
  const held = a.queue.some((e) => e.name === 'fall' && e.arg === 'powerOn');
  const text = Emu.state.toJSON(a.snapshot());
  const continued = run(a, t.regs, 40);
  const b = Emu.restoreSnapshot(Emu.state.fromJSON(text), a.roms);
  check('coco3 power-on line: restored machine runs identically', held && continued === run(b, t.regs, 40),
    held ? '' : '(the power-on fall was not in the snapshot)');
}

// a machine's snapshot through a share link and back: encoded as a moment link (js/media/link.js) and decoded. (A link
// never carries mameCompat, which these comparison machines run with: it goes on the trip off and comes back as it was;
// the state is what is carried.)
const viaLink = async (snap) => {
  const trip = Object.assign({}, snap, { config: Object.assign({}, snap.config, { mameCompat: false }) });
  const back = (await Emu.decodeLink(await Emu.encodeLink(Object.assign({ v: 1, firmware: Object.keys(snap.roms).length ? 'roms' : 'builtin' }, Emu.momentOpening(trip, null))))).open.moment.snapshot;
  return Object.assign(back, { config: snap.config });
};
// A share link's moment (#z=, js/media/link.js: a moment opening) leaves the picture out: taken mid-frame and
// opened from the link's bytes, the machine runs on with the same instructions, cycles, sound and frames as the
// uninterrupted one, and its first frame is the same picture restored from the file (which keeps the picture) except
// for the rows the beam had already drawn when the moment was taken: those are cleared until the next frame.
async function linkMoments() {
  for (const [name, t, at] of cases.filter(([n]) => ['dragon64', 'coco3', 'mc10'].includes(n))) {
    const a = t.machine();
    for (let f = 0; f < at; f++) a.runFrame();
    a.runCycles(a.frameBase + (a.frameCycles >> 1));
    const snap = a.snapshot();
    const fromLink = await viaLink(snap);
    const fromFile = Emu.state.fromJSON(Emu.state.toJSON(snap));
    const continued = run(a, t.regs, 40);
    const b = Emu.restoreSnapshot(fromLink, a.roms), c = Emu.restoreSnapshot(fromFile, a.roms);
    for (const k of t.keys || []) { b.setKey(k, true); c.setKey(k, true); }
    // restored in place over a machine showing a picture (the file's moment, its frame drawn): the link's clears it
    const shown = Emu.restoreSnapshot(Emu.state.fromJSON(Emu.state.toJSON(snap)), a.roms);
    const hadPicture = shown.render().data.some((v) => v !== 0);
    shown.restore(await viaLink(snap));
    const blank = hadPicture && b.render().data.every((v) => v === 0) && shown.render().data.every((v) => v === 0);
    b.runFrame(); c.runFrame();
    const { width, height } = b.render(), pb = b.render().data, pc = c.render().data;
    // the last row that differs: every row down to it is still cleared (all 0: the beam had passed it when the moment
    // was taken), every row below it the same as the picture restored from the file
    const rowSame = (y) => pb.subarray(y * width, (y + 1) * width).every((v, i) => v === pc[y * width + i]);
    let k = height;
    while (k > 0 && rowSame(k - 1)) k--;
    const cleared = pb.subarray(0, k * width).every((v) => v === 0);
    check(`${name}: a share link's moment (#z=) leaves the picture out and the beam draws it again`, blank && k > 0 && k < height && cleared,
      `(the top ${k} of ${height} rows still cleared after the first frame)`);
    // and from the moment on: every instruction and cycle, the sound, and every frame's pixels from the second on (run();
    // the first frame is the check above)
    const b2 = Emu.restoreSnapshot(await viaLink(snap), a.roms);
    for (const k2 of t.keys || []) b2.setKey(k2, true);
    check(`${name}: a share link's moment (#z=) runs on identically`, run(b2, t.regs, 40) === continued);
  }
}

// The 6803's port 2 drives nothing until its data register has been written (p2Written, saved in the 6803's state; a
// 6809/6309/7000 snapshot is unchanged, so this needs no SNAPSHOT_VERSION bump). Snapshot at power-on of the glitch
// firmware (tools/mame-diff/mc10/printer-glitch.asm), which sets port 2's DDR before its data: the field is false,
// and the restored machine, from that same point, prints exactly what the original prints (one $FF from the firmware's
// later glitch, then the print). A file saved before this field existed (none) restores as written, its old behaviour.
{
  const t = require('../tools/mame-diff/mc10/spec.js').printer('mc10', { glitch: true });
  const a = t.machine();
  const snap = a.snapshot();
  const text = Emu.state.toJSON(snap);
  const printAll = (m) => { for (let f = 0; f < 600 && m.read(t.doneAddr) !== 0xFF; f++) m.runFrame(); for (let f = 0; f < 30; f++) m.runFrame(); return Array.from(m.printed).join(); };
  const b = Emu.restoreSnapshot(Emu.state.fromJSON(text), a.roms);
  const orig = printAll(a), rest = printAll(b);
  check('mc10: a snapshot before port 2 is written restores with it unwritten, and prints what the original prints',
    snap.state.cpu.p2Written === false && orig === rest && orig.split(',').length === 307, `${orig.split(',').length} / ${rest.split(',').length} bytes`);
  const old = JSON.parse(text); delete old.state.cpu.p2Written;
  const c = Emu.restoreSnapshot(Emu.state.fromJSON(JSON.stringify(old)), a.roms);
  check('mc10: a snapshot with no p2Written (an older file) restores with port 2 already written, its old behaviour', c.cpu.p2Written === true);
}

(async () => {
  await linkMoments();
  {
    // Save at a TR handshake. The CPU supplies the second byte only after restoring.
    const { V9958 } = await import('../js/chips/v9958.js');
    const a = new V9958(), b = new V9958();
    const reg = (v,n,x) => { v.write(1,x); v.write(1,128+n); };
    reg(a,0,6); reg(a,1,64); reg(a,40,4); reg(a,42,1); reg(a,44,0xf1); reg(a,46,0xf0);
    a.step(25*1368+51);
    b.loadState(Emu.state.fromJSON(Emu.state.toJSON(a.saveState())));
    const waiting = (b.s[2] & 129) === 129 && b.vram[0] === 0xf1 && b.vram[1] === 0;
    for (const v of [a,b]) { reg(v,44,0x1f); v.step(2*1368-51); }
    const restoredPixels = b.getFrame().data;
    check('v9958: a mid-transfer snapshot resumes at the next byte and scanline',
      waiting && b.vram[1] === 0x1f && !(b.s[2] & 1) && a.getFrame().data.every((v,i) => v === restoredPixels[i]));
  }
  const dw = require('../tools/mame-diff/drivewire/spec.js');
  const { MemoryMediaStore } = require('../js/host/media-store-memory.js');
  const fw = dw.firmware('coco');
  const a = await dw.fixture();
  const m = Emu.createMachine('coco', { becker: true });
  m.setRoms(fw.slots); m.becker.attach(a.server); m.reset(true);
  const mid = () => a.server.available > 100 && !m.stall;
  for (let guard = 0; guard < 2000000 && !mid(); guard++) { m.runCycles(m.cycle + 1); if (m.stall) await m.stall; }
  check('coco: snapshot with a DriveWire sector part way to the machine', mid(), `(${a.server.available} bytes waiting)`);
  const saved = Emu.state.fromJSON(Emu.state.toJSON(m.snapshot()));
  // the restored machine's server: the same disks as they are now, the same drives
  const b = await dw.fixture();
  for (const e of await a.store.list()) await b.store.write(e.name, await a.store.read(e.name));
  const r = Emu.restoreSnapshot(saved, m.roms);
  r.becker.attach(b.server);
  const finish = async (mm, fx) => {
    let h = 0x811C9DC5;
    mm.cpu.trace = (c) => { for (const k of ['pc', 'a', 'b', 'x', 'y', 'u', 's', 'cc']) h = fnv(h, c[k]); h = fnv(h, c.totalCycles); };
    for (let f = 0; f < 2000 && mm.cpu.pc !== fw.haltPc; f++) while (!mm.runFrame()) await mm.stall;
    const o = await dw.outcome((x) => mm.read(x), fx.store, fx.out);
    return { h: h >>> 0, done: o.done, log: o.log.join(), files: JSON.stringify(o.files) };
  };
  const cont = await finish(m, a), rest = await finish(r, b);
  check('coco: the restored machine finishes dw.asm identically (trace, log, disks)', cont.done && rest.h === cont.h && rest.log === cont.log && rest.files === cont.files);
  await sscMidCommand();
  await nitros9MidBoot();
  await nitros9FloppyMidRead();

  // The DriveWire server's 30 channel records (15 serial, 15 window channels 128-142) in a machine snapshot: all
  // 30 are saved, and a snapshot with fewer is damaged and refused. The Becker port holds link state until a
  // server is attached, so the refusal comes at attach(), the moment a real page connects one.
  {
    const good = Emu.state.fromJSON(Emu.state.toJSON(m.snapshot()));
    check('coco: the snapshot carries all 30 channel records', good.state.becker.channels.length === 30);
    check(`coco: the snapshot is format ${Emu.SNAPSHOT_VERSION}`, good.version === Emu.SNAPSHOT_VERSION, String(good.version));
    const broken = Emu.state.fromJSON(Emu.state.toJSON(m.snapshot()));
    broken.state.becker.channels = broken.state.becker.channels.slice(0, 15);
    let refused = '';
    try { const bad = Emu.restoreSnapshot(broken, m.roms); bad.becker.attach(b.server); } catch (e) { refused = e.message; }
    check('coco: a snapshot missing window channel records is refused', /wrong size/.test(refused), refused);
  }

  // A drive keeps the geometry it mounted with (`geometry`) instead of deriving it from its bytes on restore: an
  // OS-9 image states its geometry in its first sector, so a guest that rewrote LSN 0 would otherwise make a 40x2
  // disk come back as 80x1.
  {
    const images = require('../tools/mame-diff/fdc/images');
    const os9 = Uint8Array.from(images.os9(40, 2));
    const mk = () => {
      const mm = Emu.createMachine('coco');
      const f = new Emu.devices.cocofdc({ rom: new Uint8Array(0x2000) });
      mm.insertCartridge(f);
      f.mount(0, { bytes: os9.slice(), format: 'jvc', name: 'x.dsk', writeProtected: false });
      return mm.cartPort.drives[0];
    };
    const dNow = mk();
    dNow.media.bytes.fill(0, 0, 256);
    const saved = Emu.state.fromJSON(Emu.state.toJSON(dNow.saveState()));
    const dBack = mk();
    let err = '';
    try { dBack.loadState(saved); } catch (e) { err = e.message; }
    check('a drive snapshot keeps 40x2 after the guest rewrote LSN 0', !err && dBack.geometry.tracks === 40 && dBack.geometry.heads === 2,
      err || JSON.stringify(dBack.geometry));
    // a drive snapshot with no geometry is damaged: refused with a message that names the key
    {
      const bad = Emu.state.fromJSON(Emu.state.toJSON(mk().saveState()));
      delete bad.geometry;
      let why = '';
      try { mk().loadState(bad); } catch (e) { why = e.message; }
      check('a drive snapshot with no geometry is refused, naming the key', /missing "geometry"/.test(why), why);
    }
    // why the geometry is saved: the same bytes, derived again, come back 80x1
    const derived = Emu.diskGeometry(saved.media.bytes, 'jvc');
    check('...and the same bytes derived again come back 80x1 (what the saved geometry prevents)',
      derived.tracks === 80 && derived.heads === 1, JSON.stringify(derived));
  }

  // A write to a track the image does not cover: the drive makes an empty track neutral (MG_N) and splices the
  // written flux into it (js/chips/floppy.js writeFlux). That track exists in no image - saveDisk cannot write
  // it - so the snapshot's own flux is the only place it survives. Restore must rebuild it from s.written,
  // which is what this checks: a 40-track image in an 84-track drive leaves track 41 empty.
  {
    const fdcSpec = spec('fdc').trace('dragon64', { controller: 'dragonfdc', regenerate: false });
    const fm = fdcSpec.machine();
    for (let f = 0; f < 40; f++) fm.runFrame();           // the firmware spins drive 0
    const d = fdcSpec.fdcOf(fm).drives[0];
    d.cyl = 41; d.ss = 0;
    const empty = d.buffer().length;   // 0: the image stops at track 39, so nothing has been built here
    const start = d.revStart, span = d.revTime;
    const flux = [start + span / 4n, start + span / 2n, start + (span * 3n) / 4n];
    d.writeFlux(start, start + span, flux);
    const after = d.buffer().slice();
    const kinds = {};
    for (const c of after) kinds[Emu.mgType(c)] = (kinds[Emu.mgType(c)] || 0) + 1;
    check('a write past the image leaves a half-neutral track', empty === 0 && kinds[1] === 1 && kinds[0] === 3 && kinds[3] === 1,
      `${empty} cells before, ${after.length} after, types ${JSON.stringify(kinds)}`);
    const text = Emu.state.toJSON(fm.snapshot());
    const r = Emu.restoreSnapshot(Emu.state.fromJSON(text), fm.roms);
    const rd = fdcSpec.fdcOf(r).drives[0];
    rd.cyl = 41; rd.ss = 0;
    const back = rd.buffer();
    check('the restored drive rebuilds that track from the snapshot\'s flux, cell for cell',
      back.length === after.length && back.every((c, i) => c === after[i]), `${back.length} cells`);
  }

  // A disk image that does not survive a round trip through its own format. Single-density DMK is one: the FM
  // track bytes are read into flux and written back by saveDisk() as a different but equivalent encoding, so
  // loadDisk(media.bytes) after a commit no longer gives the flux the drive had. Restoring a drive from
  // media.bytes alone therefore loses what the firmware wrote, and the drive must keep the image it mounted.
  {
    const fdcSpec = spec('fdc').trace('dragon64', { controller: 'dragonfdc', regenerate: false });
    const fm = fdcSpec.machine();
    for (let f = 0; f < 40; f++) fm.runFrame();
    const d = fdcSpec.fdcOf(fm).drives[0];
    const img = require('../tools/mame-diff/fdc/images').dmk(10, 2);
    img[4] = 0x40;                                   // bit 6: single density (FM), dmk_dsk.cpp
    d.mount({ bytes: img, format: 'dmk', name: 'sd.dmk', writeProtected: false });
    d.cyl = 2; d.ss = 0;
    const start = d.revStart, span = d.revTime;
    d.writeFlux(start, start + span, [start + span / 4n, start + span / 2n, start + (span * 3n) / 4n]);
    d.imageDirty = true;
    d.flush();                                       // commit, as the motor stopping does
    const before = Array.from({ length: d.image.count }, (_, k) => d.image.track(k).slice());
    const text = Emu.state.toJSON(fm.snapshot());
    const r = Emu.restoreSnapshot(Emu.state.fromJSON(text), fm.roms);
    const rd = fdcSpec.fdcOf(r).drives[0];
    let differ = 0;
    for (let i = 0; i < before.length; i++) {
      const a = before[i], b = i < rd.image.count ? rd.image.track(i) : [];
      if (!(a.length === b.length && a.every((v, k) => v === b[k]))) differ++;
    }
    check('a single-density DMK survives a write, commit, snapshot and restore, cell for cell', differ === 0,
      `${differ} of ${before.filter((t) => t.length).length} written tracks differ`);
    // and the restored drive's media.bytes is the COMMITTED image, not the mounted one it rebuilt from: flush()
    // diffs against media.bytes to tell the host which bytes changed, so seeding it with the mounted image would
    // lose the writes the snapshot carries and report them again on the next flush.
    const committed = d.media.bytes, restoredCommitted = rd.media.bytes;
    check('a restore from the mounted bytes still carries the committed image',
      committed.length === restoredCommitted.length && committed.every((v, i) => v === restoredCommitted[i]),
      `${restoredCommitted.length} vs ${committed.length} bytes`);
    let reported = null;
    rd.media.onWrite = (off, bytes) => { reported = { off, n: bytes.length }; };
    rd.imageDirty = true;
    rd.flush();
    check('a flush after the restore reports nothing changed', reported === null,
      reported ? `${reported.n} bytes reported at ${reported.off}` : 'nothing reported');
  }

  // The drive decides whether to keep its mounted bytes lazily (js/chips/floppy.js get mountBytes): not at mount,
  // but the first time a snapshot needs the answer. That answer must be the one an eager check at mount gives,
  // even when the disk has been written and committed before the first snapshot. Two single-density DMK drives
  // (the case that needs the mounted bytes): one asked at mount (eager), one asked only by its first snapshot,
  // after a write and a commit. Their snapshots, the restored flux and the disk exported after a further write on
  // the restored drive must all be the same.
  {
    const fdcSpec = spec('fdc').trace('dragon64', { controller: 'dragonfdc', regenerate: false });
    const img = require('../tools/mame-diff/fdc/images').dmk(10, 2);
    img[4] = 0x40;                                   // bit 6: single density (FM)
    const write = (d, cyl) => {
      d.cyl = cyl; d.ss = 0;
      const start = d.revStart, span = d.revTime;
      d.writeFlux(start, start + span, [start + span / 4n, start + span / 2n, start + (span * 3n) / 4n]);
      d.imageDirty = true;
      d.flush();
    };
    const run = (eager) => {
      const fm = fdcSpec.machine();
      for (let f = 0; f < 40; f++) fm.runFrame();
      const d = fdcSpec.fdcOf(fm).drives[0];
      d.mount({ bytes: img.slice(), format: 'dmk', name: 'sd.dmk', writeProtected: false });
      const keptAtMount = eager ? !!d.mountBytes : null;
      write(d, 2);
      const text = Emu.state.toJSON(fm.snapshot());
      const r = Emu.restoreSnapshot(Emu.state.fromJSON(text), fm.roms);
      const rd = fdcSpec.fdcOf(r).drives[0];
      const flux = JSON.stringify(Array.from({ length: rd.image.count }, (_, k) => rd.image.track(k)));
      write(rd, 4);
      return { keptAtMount, text, flux, exported: rd.media.bytes.slice(), live: JSON.stringify(Array.from({ length: d.image.count }, (_, k) => d.image.track(k))) };
    };
    const eager = run(true), lazy = run(false);
    check('a single-density DMK is one the drive keeps its mounted bytes for', eager.keptAtMount === true);
    check('lazy: the first snapshot after a write and commit equals the eager one', lazy.text === eager.text,
      `${lazy.text.length} vs ${eager.text.length} chars`);
    check('lazy: the restored drive has the flux the live drive had, cell for cell', lazy.flux === lazy.live && lazy.flux === eager.flux);
    check('lazy: the disk exported after a write on the restored drive equals the eager one',
      lazy.exported.length === eager.exported.length && lazy.exported.every((v, i) => v === eager.exported[i]));
  }

  // The printout belongs to the machine that printed (tests/drivewire-print.test.js): with a chat open in full
  // screen, both machines have printed - the BASIC session over the Session's DriveWire server, the chat machine
  // over its own, while the other is on screen. A snapshot of either machine carries its printout (printed is
  // machine state, Machine.STATE), and restoring it brings the bytes back; the 'printer' event baselines
  // (Session.printedSeen) are not machine state and travel in no snapshot.
  {
    const fs = require('fs');
    const firmware = new Uint8Array(fs.readFileSync(path.join(__dirname, '../examples/chat.bin')));
    const key = 'sk-ant-DW-PRINT-STATE-TEST-KEY-0123456789';
    const s = new Emu.Session({ store: Emu.memoryStore() });
    s.switchMachine('coco', { becker: true });
    const basic = s.personMachine;
    s.setClaudeKey(key);
    s.startChat({ backend: new Emu.ClaudeBackend({ fetch: async () => null, apiKey: key }), firmware, drivewire: true });
    const chat = s.shownMachine;
    const dwPrint = (m, bytes) => { for (const b of bytes) { m.write(0xFF42, 0x50); m.write(0xFF42, b); } m.write(0xFF42, 0x46); };
    dwPrint(basic, [0x41]);   // the BASIC session prints while the chat machine is shown
    dwPrint(chat, [0x42]);    // and the chat machine over its own server
    check('chat machines: each machine\'s printout holds only its own prints, on screen or off',
      basic.printed.join(',') === '65' && chat.printed.join(',') === '66', `${basic.printed.join(',')} / ${chat.printed.join(',')}`);
    for (const [name, m] of [['basic', basic], ['chat', chat]]) {
      const snap = Emu.state.fromJSON(Emu.state.toJSON(m.snapshot()));
      check(`chat machines: the ${name} machine's snapshot carries its printout`,
        snap.state.printed.join(',') === m.printed.join(','), snap.state.printed.join(','));
      const r = Emu.restoreSnapshot(snap, m.roms);
      check(`chat machines: restoring the ${name} machine's snapshot brings its printout back`, r.printed.join(',') === m.printed.join(','), r.printed.join(','));
    }
  }

  // The 64-row CRB table and the CA2/CB2 asymmetry, taken from MAME 0.264 6821pia.cpp's source rules row by row, so
  // a rule the sound recording only catches in one window is pinned in all 64. control_b_w:791-803 -- `if
  // (c2_set_mode(m_ctl_b)) temp = c2_set(m_ctl_b); else temp = true; set_out_cb2(temp);` -- the latch takes bit 3 in
  // set/reset mode (bit 4) and 1 in strobe mode, ON EVERY WRITE WHATEVER BIT 5 SAYS. control_a_w:743-777 -- `if
  // (c2_output(m_ctl_a)) { ... }` -- CA2's latch is loaded ONLY while CRA5 is set; a write that makes it an input
  // leaves the latch and tells the handler 1. The table is the rule written out, not a recording, and the chip is
  // asked for every row.
  {
    const { MC6821 } = Emu;
    const cb2 = (cr) => { const p = new MC6821(); p.write(3, cr); return p.b.c2(); };
    const bad = [];
    for (let cr = 0; cr < 64; cr++) {
      const want = (cr & 0x10) ? !!(cr & 0x08) : true;   // control_b_w: bit 4 -> bit 3, else 1
      const got = cb2(cr);
      if (got !== want) bad.push(`$${cr.toString(16).padStart(2, '0')}: got ${got}, source says ${want}`);
    }
    check('CB2 after a CRB write is the 64-row table of MAME control_b_w (bit 4 -> bit 3, else 1, bit 5 ignored)',
      bad.length === 0, bad.length ? `${bad.length} of 64 differ: ${bad.slice(0, 6).join('; ')}` : '64/64');
    // CA2: the latch moves only WHILE CRA5 is set (control_a_w); from an output write, a write with bit 5 clear
    // leaves it where the output write put it. A uniform both-sides rule (CB2's own) would move it here.
    const ca2 = (fromCr, toCr) => { const p = new MC6821(); p.write(1, fromCr); p.write(1, toCr); return p.a.c2(); };
    const asym = [
      [0x34, 0x00, false],   // output, bit 3 clear -> 0; then an input: stays 0 (a uniform rule would give 1)
      [0x3C, 0x00, true],    // output, bit 3 set -> 1; then an input: stays 1
      [0x3C, 0x10, true],    // then bit 5 clear and bit 3 clear: an input, the latch stays 1
      [0x3C, 0x18, true],    // ... and bit 3 SET while an input: still an input, the latch still stays 1
    ];
    const badA = asym.filter(([f, t, w]) => ca2(f, t) !== w).map(([f, t, w]) => `$${f.toString(16)}->$${t.toString(16)}: got ${ca2(f, t)}, want ${w}`);
    check('CA2\'s latch is loaded only while CRA5 is set (control_a_w), unlike CB2\'s',
      badA.length === 0, badA.join('; ') || `${asym.length}/${asym.length}`);
    // and the same two writes on CB2 DO load it, which is the rule that differs between the sides
    const b1 = (() => { const p = new MC6821(); p.write(3, 0x3C); p.write(3, 0x10); return p.b.c2(); })();
    check('the same two writes on CB2 DO load it ($3C -> $10 gives 0: an input byte, but a B-side write)',
      b1 === false, String(b1));
  }

  // A PIA's C2 OUTPUT LATCH (outC2, js/chips/mc6821.js; snapshot version 7) is not a function of the control byte:
  // MAME 0.264 6821pia.cpp control_b_w loads it on every control write (bit 3 in set/reset mode, 1 in strobe mode,
  // whatever bit 5 says), and port_b_w drives it to bit 3 in strobe mode. So a CRB of $24 has bit 3 clear but its
  // latch HIGH, and a machine restoring the latch from the byte would restore it LOW.
  {
    const { MC6821 } = Emu;
    const p = new MC6821();
    p.write(3, 0x3C);                          // set/reset, bit 3: latch high
    const high = p.b.c2();
    p.write(3, 0x24);                          // strobe (bit 4 clear), data register: the branch loads 1
    const after = p.b.c2();
    p.write(2, 0x00);                          // a port B DATA write in strobe mode: bit 3 clear -> latch low
    const low = p.b.c2();
    check('the PIA\'s CB2 latch: a control write sets it (strobe mode loads 1), and a port B data write clears it',
      high === true && after === true && low === false, `${high} / ${after} / ${low}`);
    // a control byte with bit 5 CLEAR still loads CB2's latch (control_b_w has no bit-5 test): $10 is set/reset with
    // bit 3 clear -> the latch goes LOW, where the old "bit 5 clear means low" model left it high from the $3C before
    p.write(3, 0x00);                          // strobe -> latch high
    p.write(3, 0x10);                          // set/reset, bit 3 clear -> latch low, though bit 5 is clear
    const bit5 = p.b.c2();
    check('the PIA\'s CB2 latch: a control byte with bit 5 clear still loads it (bit 3 in set/reset mode)',
      bit5 === false, `${bit5}`);
    const q = new MC6821(); q.loadState(Emu.state.fromJSON(Emu.state.toJSON(p.saveState())));
    check('the PIA\'s CB2 latch and CA2 latch survive saveState/loadState',
      q.b.c2() === low && q.a.c2() === p.a.c2(), `${q.b.c2()} vs ${low}, ${q.a.c2()} vs ${p.a.c2()}`);
    // through a MACHINE snapshot, at a moment a recompute from the byte gets wrong: CRB $24 says bit 3 clear, the
    // latch its strobe branch loaded is high
    const { setup } = require('../tools/mame-diff/sam/snden-hold.js');
    const m = setup('dragon64').m;
    m.pia1.write(3, 0x24);
    const latch = m.pia1.b.c2(), byte = m.pia1.b.cr;
    const r = Emu.restoreSnapshot(Emu.state.fromJSON(Emu.state.toJSON(m.snapshot())), m.roms);
    check('a machine snapshot carries a C2 latch its control byte does not determine',
      latch === true && r.pia1.b.c2() === true && (byte & 0x08) === 0,
      `latch ${latch}, restored ${r.pia1.b.c2()}, CRB byte ${byte.toString(16)}`);
  }

  // Three rules from MAME 0.264 6821pia.cpp that a mutant can break with every other check still green. Each is
  // written out from the source, and each was proved to fail under the mutant 592 named:
  //   reset()        :135-172  `m_out_ca2 = 0` (:144) and `m_out_cb2 = 0` (:151) -- BOTH latches cleared
  //   port_a_r()     :391-418  a port A data read in strobe mode (bit 4 clear) with the CA2-restore bit (bit 3)
  //                            clear brings the latch to 0 (`if (m_out_ca2) set_out_ca2(false);`) and leaves it there
  //   port_b_r()     :439-462  a port B data read that clears an active CB1 flag, in strobe mode with the CB1-restore
  //                            bit clear, sets the latch to 1 (`if (m_irq_b1 && ...) set_out_cb2(true);`)
  {
    const { MC6821 } = Emu;
    // (1) reset clears BOTH latches. A mutant that clears only the B side (or only the A side) leaves one at 1.
    const p = new MC6821();
    p.write(1, 0x3C);                     // CA2 output, latch 1
    p.write(3, 0x3C);                     // CB2 output, latch 1
    const before = [p.a.c2(), p.b.c2()];
    p.reset();
    check('the PIA reset clears BOTH C2 latches (MAME device_reset :144 and :151)',
      before[0] === true && before[1] === true && p.a.c2() === false && p.b.c2() === false,
      `before ${before}, after [${p.a.c2()}, ${p.b.c2()}]`);
    // (2) a port A read in CRA strobe mode, bit 3 clear, takes the latch to 0. A mutant that drops the port A
    // read branch (leaving only port B's) leaves the latch at the 1 the control write loaded.
    const q = new MC6821();
    q.write(1, 0x24);                     // bit 5 output, bit 4 clear (strobe), bit 3 clear, data register
    q.a.outC2 = true;                     // the latch is 1 before the read
    q.read(0);                            // a port A data read
    check('a port A read in CRA strobe mode with bit 3 clear gives 0 (MAME port_a_r :402-407)',
      q.a.c2() === false, `latch ${q.a.c2()}`);
    // ... and with bit 3 SET the strobe re-sets it to 1 at once (strobe_e_reset, :409-411)
    const q2 = new MC6821();
    q2.write(1, 0x2C);                    // bit 5 output, bit 4 clear, bit 3 SET, data register
    q2.a.outC2 = true;
    q2.read(0);
    check('a port A read with bit 3 set resets CA2 at once (MAME port_a_r :409-411)',
      q2.a.c2() === true, `latch ${q2.a.c2()}`);
    // (3) a port B read clearing an active CB1 flag, in CRB strobe mode with CB1-restore (bit 3) clear, gives 1.
    // A mutant that drops the port B restore branch leaves the latch at 0.
    const r2 = new MC6821();
    r2.write(3, 0x04);                    // data register selected, bit 5 clear, bit 4 clear (strobe), bit 3 clear
    r2.b.outC2 = false;                   // the latch is 0, as a port B data write in strobe mode leaves it
    r2.b.irq1 = true;                     // a CB1 edge raised the flag -- what the read will clear
    r2.read(2);                           // a port B data read
    check('a port B read clearing an active CB1 flag, strobe mode, bit 3 clear, gives 1 (MAME port_b_r :450-451)',
      r2.b.c2() === true, `latch ${r2.b.c2()}`);
    // ... and with no CB1 flag pending nothing moves (the condition at :450 has m_irq_b1)
    const r3 = new MC6821();
    r3.write(3, 0x04); r3.b.outC2 = false; r3.b.irq1 = false;
    r3.read(2);
    check('a port B read with no CB1 flag pending leaves CB2 where it was (MAME port_b_r :450)',
      r3.b.c2() === false, `latch ${r3.b.c2()}`);
  }

  // A read that moves a C2 latch must tell the machine (MAME port_a_r/port_b_r move it through set_out_ca2 /
  // set_out_cb2, each calling its handler, which coco.cpp routes to update_sound / the motor). A PIA whose onChange
  // is not called leaves the sound, mux, SNDEN and the motor stale until the next write.
  {
    const { MC6821 } = Emu;
    const p = new MC6821();
    let calls = 0; p.onChange = () => calls++;
    p.write(3, 0x38);                 // CB2 output, set/reset, bit 3: latch 1 (this write calls onChange)
    p.write(3, 0x04);                 // data register, strobe, bit 3 clear (a write: onChange)
    calls = 0;
    p.b.irq1 = true; p.b.outC2 = false;
    p.read(2);                        // a port B read that moves the latch from 0 to 1
    check('a PIA read that moves a C2 latch calls onChange', calls === 1 && p.b.c2() === true, `calls ${calls}, latch ${p.b.c2()}`);
    calls = 0;
    p.read(2);                        // no flag pending now, so nothing moves -- and no call
    check('a PIA read that moves no latch does not call onChange', calls === 0, `calls ${calls}`);
  }

  // MAME 0.264 6821pia.cpp ca1_w :900-923: a CA1 EDGE, with CA2 an output in strobe mode (bit 5 set, bit 4 clear),
  // the CA1-restore bit (bit 3) clear and the latch at 0, sets the latch to 1 (:916-917). cb1_w :1025-1049 has no
  // such branch, so the B side must not. PIA0 CA1 is HSYNC, so without this SEL1 stays low where MAME restores it
  // every line. The full table of what may and may not restore:
  {
    const { MC6821 } = Emu;
    const edge = (cr, latchBefore) => { const p = new MC6821(); p.write(1, cr); p.a.outC2 = latchBefore; p.setC1('a', true); p.setC1('a', false); return p.a.c2(); };
    const t = [
      [0x24, false, true,  'strobe output, bit 3 clear, latch 0: the edge sets it'],
      [0x24, true,  true,  '... latch already 1: it stays 1'],
      [0x2C, false, false, 'bit 3 SET (restore off): no edge restore'],
      [0x34, false, false, 'set/reset mode (bit 4): no edge restore'],
      [0x04, false, false, 'an input (bit 5 clear): no edge restore'],
    ];
    const bad = t.filter(([cr, l, w]) => edge(cr, l) !== w).map(([cr, l, w, why]) => `$${cr.toString(16)}/${l}: got ${edge(cr, l)}, want ${w} (${why})`);
    check('a CA1 edge restores CA2 only as MAME ca1_w :916-917 says (strobe out, bit 3 clear, latch 0)',
      bad.length === 0, bad.join('; ') || `${t.length}/${t.length}`);
    // the B side has no such branch (cb1_w :1040-1043 says so), so a CB1 edge must leave the latch at 0
    const q = new MC6821(); q.write(3, 0x24); q.b.outC2 = false;
    q.setC1('b', true); q.setC1('b', false);
    check('a CB1 edge does NOT restore CB2 (MAME cb1_w :1040-1043 has no such branch)',
      q.b.c2() === false, `latch ${q.b.c2()}`);
    // and the restore tells the machine, as the sound mux reads SEL1
    let calls = 0;
    const r = new MC6821(); r.onChange = () => calls++;
    r.write(1, 0x24); r.a.outC2 = false; calls = 0;
    r.setC1('a', true); r.setC1('a', false);
    check('the CA1 edge restore calls onChange (SEL1 moved)', calls >= 1 && r.a.c2() === true, `calls ${calls}, latch ${r.a.c2()}`);
  }

  // The cassette motor follows CA2's PIN, not its latch: MAME coco.cpp pia1_ca2_w is called from set_out_ca2 (a latch
  // change) AND from device_reset :167 with 1, and the pin is high while CA2 is an input (ca2_output_z
  // `m_out_ca2 | c2_input`). So after reset, and after a control write that makes CA2 an input, the motor is ON -- the
  // latch stays 0. (The sound mux and SNDEN keep reading the LATCH: coco.h:198-200.)
  {
    const { MC6821 } = Emu;
    const p = new MC6821();
    p.reset();
    check('PIA1 CA2 pin after reset is 1 (an input is pulled up), where the latch is 0',
      p.a.c2() === false && p.a.pin() === true, `latch ${p.a.c2()}, pin ${p.a.pin()}`);
    p.write(1, 0x34);                 // output, set/reset, bit 3 clear -> latch 0, pin 0
    const out = p.a.pin();
    p.write(1, 0x00);                 // an input -> pin 1, latch stays 0
    check('CA2\'s pin follows MAME\'s ca2_output_z: latch while an output, 1 while an input',
      out === false && p.a.c2() === false && p.a.pin() === true, `out ${out}, then latch ${p.a.c2()} pin ${p.a.pin()}`);
    // through the machine: the deck's motor is on at reset and off once the stub drives CRA $34
    const { setup } = require('../tools/mame-diff/sam/snden-hold.js');
    const m = setup('dragon64').m;
    const atReset = m.deck.motor;
    m.pia1.write(1, 0x34);
    check('the cassette motor follows the CA2 pin: ON after reset, OFF once an output drives it low',
      atReset === true && m.deck.motor === false, `reset ${atReset}, after CRA $34 ${m.deck.motor}`);
  }

  // The 6-bit DAC's level while sound is disabled (dacLevel, js/machines/cocopia.js updateSound): it is state
  // (Machine.STATE, snapshot version 6), so a snapshot taken while sound is OFF - after a write that landed there -
  // must carry the held level and the machine restored from it must go on identically. snden-hold.asm's 4th window
  // is that middle: OFF, after the off-window writes have landed, before the fifth turns sound back on (its DAC 16
  // then applies). A machine that restored dacLevel as 0 (or dropped it) emits the wrong level from the fifth on.
  {
    const { setup } = require('../tools/mame-diff/sam/snden-hold.js');
    const regs = ['pc', 'a', 'b', 'x', 'y', 'u', 's', 'cc'];
    const a = setup('dragon64').m, PHASE = 4;
    for (let f = 0; f < 400 && a.ram[0x0F00] < PHASE; f++) a.runFrame();
    const text = Emu.state.toJSON(a.snapshot());
    const held = a.dacLevel;
    const continued = run(a, regs, 40);
    const b = Emu.restoreSnapshot(Emu.state.fromJSON(text), a.roms);
    check('dragon64: a snapshot taken mid-hold keeps the DAC level', held === 63 / 63 && b.dacLevel === 63 / 63, `${held.toFixed(4)} / ${b.dacLevel.toFixed(4)}`);
    check('dragon64: the machine restored mid-hold runs identically (the held level applies when sound returns)', run(b, regs, 40) === continued);
    // A version 1 to 5 file has no dacLevel; its level is DERIVED from the restored PIA state (deriveDacLevel). The
    // consent fixture is that case: SNDEN on, the DAC at 32 on the DAC mux, so a v4 file of it must restore 32/63
    // (the level it already held) -- not 0.
    {
      const fix = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/consent/mid-chat.snapshot.json'), 'utf8'));
      const v4 = JSON.parse(JSON.stringify(fix)); v4.version = 4; delete v4.state.dacLevel;
      const s = new Emu.Session({ store: Emu.memoryStore() }); s.switchMachine('dragon64');
      const r = Emu.restoreSnapshot(Emu.state.fromJSON(JSON.stringify(v4)), s.shownMachine.roms);
      check('dragon64: the consent fixture as a v4 file (SNDEN on, DAC 32) derives dacLevel 32/63', Math.abs(r.dacLevel - 32 / 63) < 1e-9, r.dacLevel.toFixed(4));
      // The converter's boundary is the FIRST version that carries dacLevel, which is 6. A version 5 file (the
      // tape-layout-3 build, which did not yet write dacLevel) must take the same path, or it fails to open at all
      // ("missing dacLevel"). This is the check that keeps the boundary from drifting down to 5. The restore is
      // caught so a file that will not open is a FAILED CHECK rather than an exception that ends the suite early.
      const v5 = JSON.parse(JSON.stringify(fix)); v5.version = 5; delete v5.state.dacLevel;
      let r5 = null, v5error = '';
      try { r5 = Emu.restoreSnapshot(Emu.state.fromJSON(JSON.stringify(v5)), s.shownMachine.roms); } catch (err) { v5error = err.message; }
      check('dragon64: the consent fixture as a v5 file (SNDEN on, DAC 32) derives dacLevel 32/63',
        r5 !== null && Math.abs(r5.dacLevel - 32 / 63) < 1e-9, v5error || r5.dacLevel.toFixed(4));
    }
    // ...and with SNDEN off a v4 file derives 0 (a v1-5 build held 0 while sound was disabled): the snden-hold window
    // 4 file is SNDEN off, so its derived level is 0.
    const old = JSON.parse(text); old.version = 4; delete old.state.dacLevel;
    const c = Emu.restoreSnapshot(Emu.state.fromJSON(JSON.stringify(old)), a.roms);
    check('dragon64: a v4 file with SNDEN off derives dacLevel 0', c.dacLevel === 0, String(c.dacLevel));
    // A version 1 to 6 file has no C2 latch either (outC2, snapshot version 7): its latch is DERIVED from the saved
    // control byte (deriveC2, js/machines/cocopia.js), which is what that build's c2() answered from it -- bit 5 clear
    // low, bit 4 clear high, otherwise bit 3. The consent fixture at version 6 is that case: SNDEN on (PIA1 CRB $3C,
    // bit 5 and bit 4 set, bit 3 set -> the latch is 1), and the derived latch must be 1, not the 0 a fresh PIA has.
    {
      const fix = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/consent/mid-chat.snapshot.json'), 'utf8'));
      const v6 = JSON.parse(JSON.stringify(fix)); v6.version = 6;
      for (const side of ['a', 'b']) for (const pia of ['pia0', 'pia1']) delete v6.state[pia][side].outC2;
      const s = new Emu.Session({ store: Emu.memoryStore() }); s.switchMachine('dragon64');
      const r = Emu.restoreSnapshot(Emu.state.fromJSON(JSON.stringify(v6)), s.shownMachine.roms);
      const crb = v6.state.pia1.b.cr;
      check('dragon64: a v6 file (no outC2) derives its C2 latches from the saved control bytes',
        r.pia1.b.c2() === true && r.pia0.a.c2() === false && r.pia0.b.c2() === false,
        `pia1.b ${r.pia1.b.c2()} (CRB ${crb.toString(16)}), pia0.a ${r.pia0.a.c2()}, pia0.b ${r.pia0.b.c2()}`);
      // ... and a version 7 file that LACKS the latch is malformed, not old: the version is the boundary, not the
      // presence of the key (js/machines/machine.js _deriveC2). A converter whose range ran one version too far
      // would quietly derive it here instead of refusing.
      const v7 = JSON.parse(JSON.stringify(fix));       // already version 7
      for (const side of ['a', 'b']) for (const pia of ['pia0', 'pia1']) delete v7.state[pia][side].outC2;
      let v7err = '';
      try { Emu.restoreSnapshot(Emu.state.fromJSON(JSON.stringify(v7)), s.shownMachine.roms); } catch (err) { v7err = err.message; }
      check('dragon64: a version 7 file without outC2 is refused (the converter\'s range ends at 6)',
        /missing "outC2"/.test(v7err), v7err || 'restored');
    }
    // the derivation itself, mux by mux (deriveDacLevel): SNDEN on -> the recomputed level for the mux, SNDEN off -> 0.
    // (a v1-5 build recomputed on every write while SNDEN was high and held 0 while low, so this is the level it held.)
    {
      const { deriveDacLevel } = Emu;
      const mk = (snden, sel1, sel2, dac) => {
        const m = setup('dragon64').m;
        // SEL1 = PIA0 CA2 (CR bit 5 set, set/reset, bit 3 = sel1), SEL2 = PIA0 CB2, SNDEN = PIA1 CB2
        m.pia0.a.cr = 0x20 | 0x10 | (sel1 ? 0x08 : 0); m.pia0.a.outC2 = !!sel1;
        m.pia0.b.cr = 0x20 | 0x10 | (sel2 ? 0x08 : 0); m.pia0.b.outC2 = !!sel2;
        m.pia1.b.cr = 0x20 | 0x10 | (snden ? 0x08 : 0); m.pia1.b.outC2 = !!snden;
        m.pia1.a.ddr = 0xFC; m.pia1.a.or = dac << 2;
        return deriveDacLevel(m);
      };
      const d63 = 63, d16 = 16;
      const e = (v, w) => Math.abs(v - w) < 1e-9;
      check('deriveDacLevel: SNDEN on, mux 0 -> the DAC', e(mk(true, false, false, d63), 63 / 63), mk(true, false, false, d63).toFixed(4));
      check('deriveDacLevel: SNDEN on, mux 1 -> the cassette bias', e(mk(true, true, false, d63), 32 / 63));
      check('deriveDacLevel: SNDEN on, mux 2 -> the cartridge bias', e(mk(true, false, true, d63), 32 / 63));
      check('deriveDacLevel: SNDEN on, mux 3 -> 0', e(mk(true, true, true, d63), 0));
      check('deriveDacLevel: SNDEN off -> 0, whatever the mux and DAC', e(mk(false, false, false, d63), 0) && e(mk(false, true, true, d16), 0));
    }
  }

  // THE SPLIT IS FAITHFUL: this suite's check names must be exactly its slice of the names the unsplit suite ran.
// Counting alone would let a dropped check and a duplicated one cancel out; the names cannot.
{
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'state-check-names.json'), 'utf8'))['state'];
  const { missing, extra } = missingFromSlice(checkNames(), manifest);
  // an ordinary check of its own, so a slice mismatch is COUNTED like every other failure and the summary's
  // "ok/total" adds up (it used to bump the failure count without a matching name, printing 14/15 when 15 ran)
  check('state: its checks are exactly its slice of the unsplit suite\'s names', !missing.length && !extra.length,
    missing.length || extra.length ? `${missing.length} missing, ${extra.length} extra` : '');
  for (const n of missing.slice(0, 3)) console.log(`  missing: ${n}`);
  for (const n of extra.slice(0, 3)) console.log(`  extra:   ${n}`);
}
const __c = counts();
  console.log(`\n${__c.ok}/${__c.ok + __c.fail} state checks passed`);
  process.exitCode = __c.fail ? 1 : 0;
})().catch((e) => { console.log('FAIL', e.stack); process.exitCode = 1; });

// The Speech/Sound Pak: a snapshot taken part way through a command must carry the PIC's
// position in time as well as its registers and the card's state, so the restored card services the command
// and releases the busy flag at exactly the same moment as the uninterrupted one.
async function sscMidCommand() {
  const { buildPic, buildSp0256 } = require('../tools/mame-diff/ssc/gen-roms.js');
  const mk = () => {
    const m = Emu.createMachine('coco', { mameCompat: true });
    m.setRoms({ bas: new Uint8Array(0x2000), extbas: new Uint8Array(0x2000) });
    m.insertCartridge(new Emu.SpeechSoundPak({ tms7040Rom: buildPic(), sp0256Rom: buildSp0256() }));
    m.reset(true);
    return m;
  };
  const a = mk();
  const pak = a.cartPort;
  // let the card's clock bring the PIC out of reset, then issue a command and snapshot before checking its
  // status: a status read would catch the card up, so the snapshot must be taken first for the flag to be
  // observed mid-command.
  a.runCycles(a.cycle + 4000);
  // the card's firmware leaves INT3 masked (it writes $0C to IOCNT0, which Figure 3-16 makes INT2's field), so
  // this test enables INT3 itself: it is about the snapshot carrying the card's state, not about the firmware
  pak.tms7040.writeIocnt0(0x30);   // INT3 enable (bit 4), Figure 3-16
  pak.writeIO(0xFF7E, 0x35);
  const busyMid = pak.busy;
  const text = Emu.state.toJSON(a.snapshot());
  const b = Emu.restoreSnapshot(Emu.state.fromJSON(text), a.roms);
  // let both finish the command on the card's own clock, and compare the state they arrive at: the PIC's
  // program counter and the allophone it loaded must match, and the restored card must not need materially
  // longer to get there (its saved position in time is what makes that so).
  const finish = (m) => {
    const p = m.cartPort;
    let n = 0;
    while (p.busy && n < 200000) { m.runCycles(m.cycle + 2); n++; }
    p.readIO(0xFF7E);
    return { n, busy: p.busy, pc: p.tms7040.pc, sp: JSON.stringify(p.sp0256.saveState()) };
  };
  const fa = finish(a), fb = finish(b);
  check('ssc: the busy flag is set with a command part way through', busyMid, `(busy at snapshot: ${busyMid})`);
  check('ssc: the restored card finishes the command in the same time and state',
    !fa.busy && !fb.busy && fb.pc === fa.pc && fb.sp === fa.sp && Math.abs(fb.n - fa.n) <= 4,
    `(${fa.n} vs ${fb.n} cycles, pc ${fa.pc.toString(16)} vs ${fb.pc.toString(16)}, SP0256 ${fa.sp === fb.sp ? 'same' : `${fa.sp} / ${fb.sp}`})`);
  await sscMidTone();
  await sscMidSpeech();
}

// The AY's own state, mid-tone: the tone phase counters, the noise RNG, the envelope step, the level last
// reported to the mixer and the stream divider all have to survive save/load, or a restored Pak restarts its
// waveform and the samples differ. The test plays the tone firmware for a while, snapshots, restores, and then
// requires the two machines' audio-event streams to be IDENTICAL from that point on.
async function sscMidTone() {
  const { toneFirmware } = require('../tools/mame-diff/ssc/gen-roms.js');
  const { buildAsm } = require('../tools/mame-diff/ssc/gen-roms.js');
  const { romImage } = require('../tools/mame-diff/lib/firmware.js');
  const mk = () => {
    const m = Emu.createMachine('coco', { mameCompat: true });
    m.setRoms({ bas: romImage(buildAsm({ mux: true }), 0xA000, 0x2000, 0x12), extbas: new Uint8Array(0x2000).fill(0x12) });
    m.insertCartridge(new Emu.SpeechSoundPak({ tms7040Rom: toneFirmware(), sp0256Rom: new Uint8Array(0x800) }));
    m.reset(true);
    return m;
  };
  const a = mk();
  for (let f = 0; f < 40; f++) a.runFrame();       // the tone is playing (frames 30-34 issue the command)
  const ayMid = a.cartPort.ay;
  const phaseMid = ayMid.tones.map((t) => t.count);
  // A channel must actually be AUDIBLE. Two weaker forms do not establish that, and both were measured failing:
  //   tones.some(period > 0)  - a period with every volume at 0 is silent;
  //   volEnabled.some(...)    - volEnabled is the waveform/noise gate only (ay8910.js:118) and ignores volume.
  // So this requires a waveform gate that is ON *and* a non-zero volume register for that channel. The AY's
  // single output is 0.158 with every channel at 0, so silence is not zero and cannot be tested by "!== 0" either.
  const audible = ayMid.volEnabled.some((on, c) => on && ayMid.regs[8 + c] !== 0);
  check('ssc audio: a tone is playing when the snapshot is taken', audible,
    `periods ${ayMid.tones.map((t) => t.period).join(',')} volumes ${ayMid.regs.slice(8, 11).join(',')} enabled ${ayMid.volEnabled.join(',')}`);
  const text = Emu.state.toJSON(a.snapshot());
  const b = Emu.restoreSnapshot(Emu.state.fromJSON(text), a.roms);
  const restored = b.cartPort.ay;
  check('ssc audio: the AY\'s phase counters survive the snapshot',
    restored.tones.every((t, i) => t.count === phaseMid[i]), `${restored.tones.map((t) => t.count).join(',')} vs ${phaseMid.join(',')}`);
  check('ssc audio: the level last reported to the mixer survives', b.cartPort.ayLevel === a.cartPort.ayLevel,
    `${b.cartPort.ayLevel} vs ${a.cartPort.ayLevel}`);
  // the two machines now produce the same sound: every level change from here on must match
  const run = (m) => {
    const ev = [];
    const frames = 30;
    for (let f = 0; f < frames; f++) {
      m.runFrame();
      for (let i = 0; i < m.audioEvents.length; i += 2) ev.push(`${m.audioEvents[i]}:${m.audioEvents[i + 1].toFixed(9)}`);
    }
    return ev;
  };
  const ea = run(a), eb = run(b);
  const same = ea.length === eb.length && ea.every((x, i) => x === eb[i]);
  let firstDiff = -1;
  if (!same) for (let i = 0; i < Math.min(ea.length, eb.length); i++) if (ea[i] !== eb[i]) { firstDiff = i; break; }
  check('ssc audio: the restored Pak plays on identically, level change for level change', same,
    same ? `${ea.length} events` : `${ea.length} vs ${eb.length} events, first difference at ${firstDiff} (${ea[firstDiff]} vs ${eb[firstDiff]})`);
}

// The speech chip's own state, mid-allophone: its sequencer, excitation and filter (the six stages' coefficients and
// delays, the noise register, the last output) and the Pak's speech levels not yet passed to the sound path have to
// survive save/load. gen-voice.js's image (as recorded) plays from the PIC's reset with the mux open (gen-ay.js's 6809 program);
// the snapshot is taken while it speaks, and the two machines' audio must then be IDENTICAL.
async function sscMidSpeech() {
  // gen-voice.js's images as MAME's recording has them (tests/ssc.test.js checks the generator still builds them)
  const rec = require('./fixtures/ssc/voice-mame.json');
  const voicePic = () => new Uint8Array(Buffer.from(rec.pic, 'base64'));
  const voiceImage = () => new Uint8Array(Buffer.from(rec.image, 'base64'));
  const { ayHost } = require('../tools/mame-diff/ssc/gen-ay.js');
  const { romImage } = require('../tools/mame-diff/lib/firmware.js');
  const host = ayHost();
  const m = Emu.createMachine('coco', { mameCompat: true });
  m.setRoms(Object.fromEntries(Emu.profiles.coco.roms.map((r) => [r.id, romImage(host, r.at, r.size, 0x12)])));
  m.insertCartridge(new Emu.SpeechSoundPak({ tms7040Rom: voicePic(), sp0256Rom: voiceImage() }));
  m.reset(true);
  const a = m;
  for (let f = 0; f < 23; f++) a.runFrame();       // about 0.38 s: the image is part way through its tests
  // stop part way through a frame, so the snapshot holds speech levels not yet passed to the sound path
  a.runCycles(a.cycle + 7000);
  const sp = a.cartPort.sp0256;
  check('ssc speech: an allophone is sounding when the snapshot is taken', !sp.halted && sp.rpt > 0 && sp.out !== 0 &&
    a.cartPort.spQueue.length > 0, `halted ${sp.halted}, rpt ${sp.rpt}, out ${sp.out}, queued ${a.cartPort.spQueue.length}`);
  const text = Emu.state.toJSON(a.snapshot());
  const b = Emu.restoreSnapshot(Emu.state.fromJSON(text), a.roms);
  const rb = b.cartPort.sp0256;
  const same = (x, y) => JSON.stringify(Array.from(x)) === JSON.stringify(Array.from(y));
  check('ssc speech: the filter\'s coefficients, delays, noise register and output survive',
    same(rb.b, sp.b) && same(rb.f, sp.f) && same(rb.z, sp.z) && rb.rng === sp.rng && rb.out === sp.out &&
    JSON.stringify(b.cartPort.spQueue) === JSON.stringify(a.cartPort.spQueue),
    `z ${Array.from(rb.z).join(',')} vs ${Array.from(sp.z).join(',')}`);
  const run = (mm) => {
    const ev = [];
    for (let f = 0; f < 30; f++) {
      mm.runFrame();
      for (let i = 0; i < mm.audioEvents.length; i += 2) ev.push(`${mm.audioEvents[i]}:${mm.audioEvents[i + 1].toFixed(9)}`);
    }
    return ev;
  };
  const ea = run(a), eb = run(b);
  const ok = ea.length === eb.length && ea.every((x, i) => x === eb[i]);
  let firstDiff = -1;
  if (!ok) for (let i = 0; i < Math.min(ea.length, eb.length); i++) if (ea[i] !== eb[i]) { firstDiff = i; break; }
  check('ssc speech: the restored Pak speaks on identically, level change for level change', ok && ea.length > 1000,
    ok ? `${ea.length} events` : `${ea.length} vs ${eb.length} events, first difference at ${firstDiff} (${ea[firstDiff]} vs ${eb[firstDiff]})`);
}

// NitrOS-9 booted from the page (Session.bootNitros9): our loader in the CoCo 3's ROM socket, the boot disk in
// DriveWire drive 0. A snapshot file taken while the loader is part way through a boot-track sector (the server
// holds bytes not yet read) opens in a fresh Session that has the same image in drive 0 and no ROMs at all (the
// loader is built in), and both run on identically: every instruction and cycle, every frame.
// The disk is hand-built (tools/nitros9/os9-image.js); its boot track's code fills the text screen in a loop.
async function nitros9MidBoot() {
  const { makeOs9Disk } = require('../tools/nitros9/os9-image.js');
  const disk = makeOs9Disk(Emu, { code: `
AGAIN   LDX     #$0400
FILL    INC     ,X+
        CMPX    #$0600
        BNE     FILL
        BRA     AGAIN` });
  const session = async () => {
    const s = new Emu.Session();
    s.switchMachine('coco3', { cpu: '6809', ram: 128 }, { menu: false });
    await s.importDriveWireImage('n9.dsk', disk);
    return s;
  };
  const a = await session();
  await a.bootNitros9('n9.dsk');
  const m = a.shownMachine;
  const mid = () => a.drivewire.available > 100 && !m.stall;
  for (let guard = 0; guard < 2000000 && !mid(); guard++) { m.runCycles(m.cycle + 1); if (m.stall) await m.stall; }
  check('nitros9: snapshot with a boot-track sector part way to the machine', mid() && m.read(0x0100) === 0, `(${a.drivewire.available} bytes waiting)`);
  const file = await a.snapshotFile();
  const b = await session();
  await b.mountDriveWire(0, 'n9.dsk');
  let err = null;
  try { b.openSnapshot(await b.readSnapshot(file.bytes)); } catch (e) { err = e; }
  check('nitros9: the snapshot opens in a browser without ROMs (the loader is built in)', !err && b.nitros9Running && b.shownMachine.roms.basic === Emu.nitros9LoaderRom('drivewire'), err ? err.message : '');
  const finish = async (mm) => {
    let h = 0x811C9DC5, fh = 0x811C9DC5;
    mm.cpu.trace = (c) => { for (const k of ['pc', 'a', 'b', 'x', 'y', 'u', 's', 'cc']) h = fnv(h, c[k]); h = fnv(h, c.totalCycles); };
    for (let f = 0; f < 300; f++) {
      while (!mm.runFrame()) await mm.stall;
      const px = Emu.frameToRGBA(mm.render());
      for (let i = 0; i < px.length; i += 7) fh = fnv(fh, px[i]);
    }
    return { h: h >>> 0, fh: fh >>> 0, booted: mm.read(0x0100) === 1, screen: mm.read(0x0400) | mm.read(0x05FF) };
  };
  const cont = await finish(m), rest = await finish(b.shownMachine);
  check('nitros9: the restored machine finishes the boot and runs on identically (trace, frames)', cont.booted && cont.screen && rest.h === cont.h && rest.fh === cont.fh,
    JSON.stringify({ cont, rest }));
}

// NitrOS-9 from a floppy (Session.bootNitros9 with a floppy image): our floppy loader in the ROM socket, the CoCo disk
// controller with no ROM of its own, the disk in drive 0. A snapshot file taken in the middle of a halted sector read
// (the CPU held by the controller's HALT, part of the sector in memory) opens in a fresh Session that has the same
// disk in its library and no ROMs, and both run on identically: every instruction and cycle, every frame, and the
// boot track ends up the same. In the page's mode (not mameCompat), where HALT now suspends as MAME's does.
async function nitros9FloppyMidRead() {
  const { makeOs9Disk } = require('../tools/nitros9/os9-image.js');
  const disk = makeOs9Disk(Emu, { driver: 'rb1773', port: 'floppy', sides: 2, sectors: 1440, code: `
AGAIN   LDX     #$0400
FILL    INC     ,X+
        CMPX    #$0600
        BNE     FILL
        BRA     AGAIN` });
  const session = async () => {
    const s = new Emu.Session();
    s.switchMachine('coco3', { cpu: '6809', ram: 128 }, { menu: false });
    await s.media.write('disks/n9floppy.dsk', disk);
    return s;
  };
  const a = await session();
  await a.bootNitros9('n9floppy.dsk', 'disk');
  const m = a.shownMachine;
  // halted inside a sector of the boot track, after its first bytes and before its last
  const mid = () => m.cpu.haltLine && !m.stall && m.cpu.x > 0x2680 && (m.cpu.x & 0xFF) > 0x10 && (m.cpu.x & 0xFF) < 0xF0;
  for (let guard = 0; guard < 4000000 && !mid(); guard++) { m.runCycles(m.cycle + 1); if (m.stall) await m.stall; }
  check('nitros9 floppy: snapshot with the CPU halted part way through a boot-track sector', mid() && m.read(0x0100) === 0 && !m.config.mameCompat,
    `(X $${m.cpu.x.toString(16)})`);
  const file = await a.snapshotFile();
  const b = await session();
  let err = null;
  try { b.openSnapshot(await b.readSnapshot(file.bytes)); } catch (e) { err = e; }
  check('nitros9 floppy: the snapshot opens without ROMs (the loader is built in, the controller needs none)',
    !err && b.nitros9Loader() === 'floppy' && b.shownMachine.roms.basic === Emu.nitros9LoaderRom('floppy') && b.shownMachine.cartPort instanceof Emu.DiskController, err ? err.message : '');
  const finish = async (mm) => {
    let h = 0x811C9DC5, fh = 0x811C9DC5;
    mm.cpu.trace = (c) => { for (const k of ['pc', 'a', 'b', 'x', 'y', 'u', 's', 'cc']) h = fnv(h, c[k]); h = fnv(h, c.totalCycles); };
    for (let f = 0; f < 300; f++) {
      while (!mm.runFrame()) await mm.stall;
      const px = Emu.frameToRGBA(mm.render());
      for (let i = 0; i < px.length; i += 7) fh = fnv(fh, px[i]);
    }
    const track = [];
    for (let i = 0; i < 18 * 256; i += 97) track.push(mm.read(0x2600 + i));
    return { h: h >>> 0, fh: fh >>> 0, booted: mm.read(0x0100) === 1, track: track.join(), screen: mm.read(0x0400) | mm.read(0x05FF) };
  };
  const cont = await finish(m), rest = await finish(b.shownMachine);
  const want = [];
  for (let i = 0; i < 18 * 256; i += 97) want.push(disk[(34 * 36) * 256 + i]);
  check('nitros9 floppy: the restored machine finishes the read and the boot identically (trace, frames, the boot track as on the disk)',
    cont.booted && cont.screen && cont.track === want.join() && rest.h === cont.h && rest.fh === cont.fh && rest.track === cont.track,
    JSON.stringify({ cont: { h: cont.h, fh: cont.fh, booted: cont.booted }, rest: { h: rest.h, fh: rest.fh, booted: rest.booted } }));
}
