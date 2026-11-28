// Run: node tests/snapshot-config-defaults.test.js
//
// A snapshot's config is checked against the machine that opens it, and an option ADDED to a released model since the
// file was taken must not refuse the file (AGENTS.md, "Formats are frozen"; js/machines/machine.js's versioning
// comment). The file says nothing about a key that did not exist, so it cannot have meant anything but the model's
// power-on default, and that is what opening it keeps.
//
// The golden fixtures were made ON 0.4.2 (6cebaa5d), before dragon32 offered the `ssc` option that the stage adds
// (`js/machines/profiles.js`): a Dragon 32 snapshot file, and a long #z= link of the same moment. They are committed
// and never regenerated; the numbers below are worked out from the moment's own program, not from what this build
// answers. Both must open, restore and run here, where dragon32 carries `ssc`.
const fs = require('fs'), path = require('path');
const Emu = require('./load')();

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const DIR = path.join(__dirname, 'fixtures');

// the moment: the same 14-byte fill tests/link-freeze.test.js uses (LDX #$0400 / LDA #$41 / STA ,X+ / CMPX #$0600 /
// BNE back to the STA / BRA *), run on the built-in firmware until it sits in its last loop
const FILL = [0x8E, 0x04, 0x00, 0x86, 0x41, 0xA7, 0x80, 0x8C, 0x06, 0x00, 0x26, 0xF9, 0x20, 0xFE];
const SNAP_FILE = path.join(DIR, 'dragon32-v042.cloadm');
const LINK_FILE = path.join(DIR, 'links', 'z1-dragon32-v042-before-ssc.json');

// what the moment must come back as, however it was carried
function momentChecks(label, s) {
  const m = s.shownMachine;
  check(`${label}: a Dragon 32, on the built-in firmware`, m.id === 'dragon32' && !m.hasRom, m.id);
  const screen = Array.from({ length: 0x200 }, (_, i) => s.readByte(0x400 + i));
  check(`${label}: the text screen $0400-$05FF is all "A" ($41)`, screen.every((b) => b === 0x41));
  const prog = Array.from({ length: FILL.length }, (_, i) => s.readByte(0x7000 + i));
  check(`${label}: the program's 14 bytes at $7000`, prog.join() === FILL.join(), prog.map((b) => b.toString(16)).join(' '));
  s.runFrames(2);
  check(`${label}: it runs on, in the program's last loop (BRA * at $700C)`, m.cpu.pc === 0x700c, m.cpu.pc.toString(16));
  // the key the file lacks: the model's power-on default, which is what the restored machine keeps
  check(`${label}: the ssc option the file predates reads its power-on default`, m.config.ssc === 'none', String(m.config.ssc));
}

const fresh = (id = 'dragon32') => { const s = new Emu.Session({ store: Emu.memoryStore() }); s.switchMachine(id, undefined, { menu: false }); return s; };

(async () => {
  // ---- the file ----
  {
    const s = fresh();
    let snap = null;
    try { snap = await s.readSnapshot(new Uint8Array(fs.readFileSync(SNAP_FILE))); } catch (e) { snap = { threw: e.message }; }
    check('the 0.4.2 snapshot file: read without a refusal', !!snap && !snap.threw, snap && snap.threw);
    check('the file\'s config has no ssc key (taken before the model offered it)', !Object.hasOwn(snap.config, 'ssc'), JSON.stringify(snap.config));
    const opened = (() => { try { return s.openSnapshot(snap); } catch (e) { return 'THREW: ' + e.message; } })();
    check('it opens', /^Snapshot opened: Dragon 32/.test(opened), opened);
    if (/^Snapshot opened/.test(opened)) momentChecks('the opened file', s);
  }

  // ---- the long link (#z=, byte 0 = 1: a moment) ----
  {
    const f = JSON.parse(fs.readFileSync(LINK_FILE, 'utf8'));
    const s = fresh();
    let snap = null;
    try { snap = await s.readSnapshotLink(`#z=${f.z}`); } catch (e) { snap = { threw: e.message }; }
    check('the 0.4.2 long link: read without a refusal', !!snap && !snap.threw, snap && snap.threw);
    check('the link\'s config has no ssc key either', !Object.hasOwn(snap.config, 'ssc'), JSON.stringify(snap.config));
    const opened = (() => { try { return s.openSnapshot(snap, { link: { kind: 'long' } }); } catch (e) { return 'THREW: ' + e.message; } })();
    check('it opens', /^Snapshot opened: Dragon 32/.test(opened), opened);
    if (/^Snapshot opened/.test(opened)) momentChecks('the opened link', s);
  }

  // ---- the machine in use already fits: opening the file asks for NO switch ----
  // (restore() builds its machine from the FILE's config, profiles.js restoreSnapshot, so the person's own machine
  // is not what the file is checked against; but snapshotSwitch decides whether to restart this one first, and an
  // older file that agrees with it must not cause a restart. On a Dragon 32 at its defaults the machine already
  // holds this moment's settings once the option the file predates is read as its default.)
  {
    const s = fresh();
    const snap = await s.readSnapshot(new Uint8Array(fs.readFileSync(SNAP_FILE)));
    check('a Dragon 32 at its defaults: the older file needs no switch', s.snapshotSwitch(snap) === null, JSON.stringify(s.snapshotSwitch(snap)));
    const other = fresh('coco3');
    check('... and on another machine it still switches to the Dragon 32', !!other.snapshotSwitch(snap) && other.snapshotSwitch(snap).machine === 'dragon32');
  }

  // ---- a machine set AWAY from the default: the file cannot have meant that value, so it is not taken ----
  // (the same rule the versioning comment states for state keys: the value kept is the power-on one)
  {
    const s = fresh();
    s.switchMachine('dragon32', { ssc: 'music' }, { menu: false });
    const snap = await s.readSnapshot(new Uint8Array(fs.readFileSync(SNAP_FILE)));
    check('a Dragon 32 running with ssc on: the older file still wants a switch', s.snapshotSwitch(snap) !== null, JSON.stringify(s.snapshotSwitch(snap)));
    s.openSnapshot(snap);
    check('... and once opened, the machine runs the moment\'s own settings, ssc back at its default', s.shownMachine.config.ssc === 'none', String(s.shownMachine.config.ssc));
  }

  // ---- and a key the snapshot HAS that the model does not know is still refused, as before ----
  {
    const f = JSON.parse(fs.readFileSync(LINK_FILE, 'utf8'));
    const s = fresh();
    const snap = await s.readSnapshotLink(`#z=${f.z}`);
    const hostile = Object.assign({}, snap, { config: Object.assign({}, snap.config, { becker: true }) });
    let e = null;
    try { s.openSnapshot(hostile); } catch (x) { e = x; }
    // (the option the model lacks is refused by checkedSnapshot, the layer in front of checkSnapshot: "damaged")
    check('a file naming an option the model lacks (becker on a Dragon 32) is still refused', !!e && /damaged/.test(e.message), e && e.message);
    // the discriminating case: an option the model lacks, named at ITS OWN DEFAULT value (becker off). Correct code
    // refuses it (the model has no such key); an implementation that fills defaults for keys the model lacks would
    // read "becker = false" as agreeing and open the file, quietly adding an option the model never had.
    const atDefault = Object.assign({}, snap, { config: Object.assign({}, snap.config, { becker: false }) });
    let e3 = null;
    try { s.openSnapshot(atDefault); } catch (x) { e3 = x; }
    check('a file naming an option the model lacks, at that option\'s default value, is still refused', !!e3 && /damaged/.test(e3.message), e3 && e3.message);
    // ... and the same through the link reader, which refuses it as damaged (checkedSnapshot)
    const asNow = await Emu.encodeLongLink(hostile, { name: 'Dragon 32', taken: '2026-11-27T00:00:00Z' });
    let e2 = null;
    try { await fresh().readSnapshotLink(`#z=${Buffer.from(asNow).toString('base64url')}`); } catch (x) { e2 = x; }
    check('... and as a link it is refused as damaged', !!e2 && /damaged/.test(e2.message), e2 && e2.message);
  }

  // ---- configMismatch on its own: a key the MODEL lacks is a mismatch even at that option's default ----
  // (checkedSnapshot refuses such a file first, so the session-level checks above cannot see this function's own
  // rule; a comparator that filled defaults for every key any model has would open the file and quietly add the
  // option, which is what this pins)
  {
    const { configMismatch, optionDefaults } = require('../js/machines/config.js');
    const { profiles } = require('../js/machines/profiles.js');
    const d = optionDefaults(profiles.dragon32.options);
    const mine = { mameCompat: false, cpu: '6809', ram: 32, hires: 'none', ssc: 'none' };
    check('configMismatch: a key the model lacks (becker on a Dragon 32) is a mismatch, even at becker\'s own default',
      configMismatch(d, Object.assign({}, mine, { becker: false }), mine) !== null,
      configMismatch(d, Object.assign({}, mine, { becker: false }), mine));
    check('configMismatch: the machine away from the default for a key the file lacks is a mismatch',
      configMismatch(d, Object.assign({}, mine), Object.assign({}, mine, { ssc: 'music' })) !== null);
  }

  console.log(fail ? `${fail} failed` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})();
