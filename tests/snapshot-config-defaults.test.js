// Run: node tests/snapshot-config-defaults.test.js
//
// A snapshot's config is checked against the machine that opens it, and an option ADDED to a released model since the
// file was taken must not refuse the file (AGENTS.md, "Formats are frozen"; js/machines/machine.js's versioning
// comment). The file says nothing about a key that did not exist, so it cannot have meant anything but the model's
// power-on default, and that is what opening it keeps.
//
// The golden fixtures were made ON 0.4.2 (6cebaa5d), before dragon32 offered the `ssc` option that the stage adds
// (`js/machines/profiles.js`): a Dragon 32 snapshot file, and the snapshot a long #z= link of the same moment carried
// (tests/fixtures/snapshots/, written from that link when the link formats before 0.4.3 were retired). They are
// committed and never regenerated; the numbers below are worked out from the moment's own program, not from what this
// build answers. Both must open, restore and run here, where dragon32 carries `ssc`.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const Emu = require('./load')();

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const DIR = path.join(__dirname, 'fixtures');

// the moment: the same 14-byte fill tests/link-freeze.test.js uses (LDX #$0400 / LDA #$41 / STA ,X+ / CMPX #$0600 /
// BNE back to the STA / BRA *), run on the built-in firmware until it sits in its last loop
const FILL = [0x8E, 0x04, 0x00, 0x86, 0x41, 0xA7, 0x80, 0x8C, 0x06, 0x00, 0x26, 0xF9, 0x20, 0xFE];
const SNAP_FILE = path.join(DIR, 'dragon32-v042.cloadm');
// The defaults of the options marked omitDefault, as released. A file or link written under one of them leaves the key
// out, so changing a value changes what those files mean: a converter, and this table, move together.
const OPTION_DEFAULTS = { ssfmPort: 'native', ssfmFirstScreen: 'main', ssfmVideoLock: 'unlocked' };
const LINK_SNAP_FILE = path.join(DIR, 'snapshots', 'dragon32-v042-before-ssc.cloadm');
// the snapshot file as committed: never change it, and never regenerate it to match this (its bytes are the freeze)
const SNAP_SHA256 = '8586a23adbb4cebaa396ce5f8d3a8e23c82c620b3ebb6fea282ea15e18c4afc7';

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

const fresh = (id = 'dragon32', config = undefined) => { const s = new Emu.Session({ store: Emu.memoryStore() }); s.switchMachine(id, config, { menu: false }); return s; };

(async () => {
  // ---- the fixture's bytes: the freeze is held by the committed bytes, so a changed file fails here ----
  {
    const got = crypto.createHash('sha256').update(fs.readFileSync(SNAP_FILE)).digest('hex');
    check('the 0.4.2 snapshot file is the committed one (SHA-256)', got === SNAP_SHA256,
      got === SNAP_SHA256 ? got : `${got}, not ${SNAP_SHA256}: regenerate nothing`);
  }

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

  // ---- the snapshot a 0.4.2 long link carried (a shared moment) ----
  {
    const s = fresh();
    let snap = null;
    try { snap = await s.readSnapshot(new Uint8Array(fs.readFileSync(LINK_SNAP_FILE))); } catch (e) { snap = { threw: e.message }; }
    check('the 0.4.2 link\'s snapshot: read without a refusal', !!snap && !snap.threw, snap && snap.threw);
    check('its config has no ssc key either', !Object.hasOwn(snap.config, 'ssc'), JSON.stringify(snap.config));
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

  // ---- the refusal names the value ASSUMED for the key the file lacks, not "undefined" ----
  {
    const s = fresh('dragon32', { ssc: 'music' });
    const snap = await s.readSnapshot(new Uint8Array(fs.readFileSync(SNAP_FILE)));
    let e = null;
    try { s.shownMachine.checkSnapshot(snap); } catch (x) { e = x; }
    const want = 'snapshot predates the ssc option (assumed none); this machine has ssc = music';
    check('checkSnapshot: a machine away from the default is refused, naming the assumed default', !!e && e.message === want, e && e.message);
    // the same sentence through the restore points, which put it inside their own
    const s2 = fresh('dragon32', { ssc: 'music' });
    const snap2 = await s2.readSnapshot(new Uint8Array(fs.readFileSync(SNAP_FILE)));
    let e2 = null;
    try { s2.drives.restorePoint(s2.shownMachine, snap2); } catch (x) { e2 = x; }
    check('... and a restore point says the same', !!e2 && e2.message === `Can't restore that point (${want}): nothing was changed, and your restore points are kept.`, e2 && e2.message);
    // a key the FILE holds keeps the other sentence: there the file said what it needs
    const s3 = fresh('dragon32', { mameCompat: true });
    const snap3 = await s3.readSnapshot(new Uint8Array(fs.readFileSync(SNAP_FILE)));
    let e3 = null;
    try { s3.shownMachine.checkSnapshot(snap3); } catch (x) { e3 = x; }
    check('a key the file holds is still "snapshot needs ..."', !!e3 && e3.message === 'snapshot needs mameCompat = false (this machine has true)', e3 && e3.message);
  }

  // ---- a key EVERY machine has (COMMON: mameCompat) can be the missing one too ----
  // (a file taken before the config carried mameCompat is not one CLOADM wrote, but the rule is the same one, and this
  // is the case an optionDefaults that forgets COMMON gets wrong: the assumed value would read "undefined" instead of
  // the power-on false)
  {
    const snap = await fresh().readSnapshot(new Uint8Array(fs.readFileSync(SNAP_FILE)));
    const older = Object.assign({}, snap, { config: Object.assign({}, snap.config) });
    delete older.config.mameCompat;
    const s = fresh('dragon32', { mameCompat: true });
    let e = null;
    try { s.shownMachine.checkSnapshot(older); } catch (x) { e = x; }
    check('a missing mameCompat is refused on a machine with it on, naming false as the assumed default',
      !!e && e.message === 'snapshot predates the mameCompat option (assumed false); this machine has mameCompat = true', e && e.message);
    // and on a machine at its default it is assumed false: the machine is what a restored one keeps
    const a = fresh();
    const restored = Emu.restoreSnapshot(older, {});
    a.openSnapshot(older);
    check('... and on a machine at its default the missing mameCompat is assumed false, and it opens', a.shownMachine.config.mameCompat === false && restored.config.mameCompat === false, String(a.shownMachine.config.mameCompat));
  }

  // ---- and a key the snapshot HAS that the model does not know is still refused, as before ----
  {
    const s = fresh();
    const snap = await s.readSnapshot(new Uint8Array(fs.readFileSync(LINK_SNAP_FILE)));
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
    // ... and no link is made of it: the link format refuses a snapshot config the model doesn't take
    let e2 = null;
    try { await Emu.encodeLink(Object.assign({ v: 1, firmware: 'builtin' }, Emu.momentOpening(hostile, null))); } catch (x) { e2 = x; }
    check('... and no link can be made of it (the link format refuses it)', e2 instanceof Emu.LinkError && e2.reason === 'invalid' && /becker/.test(e2.detail), e2 && e2.detail);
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
    // A key the file HOLDS that this machine does not have takes the FIRST loop (the file says what it wants)
    check('configMismatch: a key the model lacks (becker on a Dragon 32) is a mismatch, even at becker\'s own default',
      configMismatch(d, Object.assign({}, mine, { becker: false }), mine) !== null,
      configMismatch(d, Object.assign({}, mine, { becker: false }), mine));
    // A key the MACHINE has that the file does not takes the SECOND loop, and only an implementation that reads a
    // missing key as the model's default refuses it (one that filled every default in before comparing would say
    // the two agree). The message names the assumed value, not "undefined".
    const older = Object.assign({}, mine); delete older.ssc;   // a file taken before the model offered ssc
    check('configMismatch: the machine away from the default for a key the file lacks hits the missing-key loop and says what it assumed',
      configMismatch(d, older, Object.assign({}, mine, { ssc: 'music' }))
        === 'snapshot predates the ssc option (assumed none); this machine has ssc = music',
      configMismatch(d, older, Object.assign({}, mine, { ssc: 'music' })));
    // ...and the same file on a machine AT the default is no mismatch at all (the assumed value agrees): without the
    // loop's rule the first check is not "refused for the right reason", it is "refused at all"
    check('configMismatch: ...while the same file on a machine at the default agrees', configMismatch(d, older, mine) === null);
  }

  // ---- tripwire: every omitDefault option's default VALUE is pinned ----
  // A file written under an old default leaves the key out, so changing the default silently changes what that file
  // means on restore (the card would answer at another base). AGENTS.md rule 7 and machine.js's versioning comment say
  // such a change needs a converter, and a converter is a deliberate act; this fails until one is written, naming it.
  {
    const seen = [];
    for (const [id, p] of Object.entries(Emu.profiles)) {
      for (const [key, opt] of Object.entries(p.options)) {
        if (!opt.omitDefault) continue;
        seen.push(`${key}=${JSON.stringify(opt.default)}`);
        check(`tripwire: ${id}'s ${key} default is the one snapshots and links already omit (a new value needs a converter)`,
          OPTION_DEFAULTS[key] === opt.default, `now ${JSON.stringify(opt.default)}, pinned ${JSON.stringify(OPTION_DEFAULTS[key])}`);
      }
    }
    // ...and a new omitDefault option has to be pinned here too, not just added to a profile
    const keys = new Set(seen.map((x) => x.split('=')[0]));
    check('tripwire: every omitDefault option in the profiles is in the pinned table', [...keys].every((k) => k in OPTION_DEFAULTS),
      [...keys].filter((k) => !(k in OPTION_DEFAULTS)).join());
  }

  console.log(fail ? `${fail} failed` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})();
