// Run: node tests/ssc-board.test.js
//
// The Speech/Sound Pak as a BOARD the page can insert, as opposed to the device's own behaviour
// (tests/ssc.test.js). What this file pins:
//   * which models offer the Pak and which refuse it, and the message a refusal gives;
//   * the PIC ROM's three states - missing, wrong size, present - through the Session;
//   * that the Pak inserts and PLAYS with no SP0256 allophone ROM (its ROM socket is optional: speech needs it,
//     music does not), and the message says which of the two it plays;
//   * that the Pak survives insert -> snapshot -> restore as the port's board;
//   * that the cartridge board entry refuses a cartridge IMAGE (the Pak has no image socket).
//
// Every ROM here is built by our own tools (tools/mame-diff/ssc/gen-roms.js); no real dump is used or needed
// (AGENTS.md hard rule 1).
const Emu = require('./load')();
const { buildPic, buildSp0256, buildAsm, OUT } = require('../tools/mame-diff/ssc/gen-roms.js');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const throws = (fn) => { try { fn(); return null; } catch (e) { return e; } };

// a Session over an in-memory store, like the page's but with nothing remembered between runs. The ROMs live in
// the MEDIA store (js/media/library.js), the configuration in the key-value store, so both are shared here when a
// test carries one run's state into the next.
const kv = () => { const m = new Map(); return { get: (k) => (m.has(k) ? m.get(k) : null), set: (k, v) => m.set(k, v), delete: (k) => m.delete(k), keys: () => [...m.keys()] }; };
const newSession = (store = kv(), media = new Emu.MemoryMediaStore()) => new Emu.Session({ store, media, welcomeMenu: false });
const session = async () => { const s = newSession(); s.switchMachine('coco'); return s; };
// the whole file runs inside one async function: CommonJS with top-level await is refused by Node
const main = async () => {

const PIC = buildPic();
const SP_ROM = buildSp0256();
// the Pak's two ROMs under the names the ROM panel offers, put in the Session's library the way a drop would
const storeSscRoms = (s, { pic = PIC, sp = SP_ROM } = {}) => {
  if (pic) s.roms.put('ssc', 'tms7040', pic, 'pic-7040-510.bin');
  if (sp) s.roms.put('ssc', 'sp0256', sp, 'sp0256-al2.bin');
};

// ---------------------------------------------------------------- which models offer it
{
  const s = await session();
  check('coco offers the Speech/Sound Pak', s.offersSsc === true);
  // every model whose `--ssc` lockstep has matched to HALT on MAME 0.264: the CoCos and the Dragon 64 from
  // the start, then the Dragon 32, Dragon 200 and Tano Dragon 64, the Dragon 200-E and Dragon 64 Plus, and the
  // four CoCo clones and the PAL CoCo 3, each its own run
  for (const id of ['coco2b', 'coco3', 'dragon64', 'dragon32', 'dragon200', 'tanodr64', 'dragon200e', 'd64plus', 'mx1600', 'lzcolor64', 'cd6809', 'cp400', 'coco3p']) {
    const t = new Emu.Session({ store: kv(), welcomeMenu: false });
    t.switchMachine(id);
    check(`${id} offers it: its --ssc lockstep matched to HALT`, t.offersSsc === true);
  }
  // The refusal side, kept to the 6803 machines: they have no cartridge port at all, so no branch of this work
  // enables `ssc` on them, and the check cannot be broken by a change to any Dragon or CoCo (a model that does
  // have the port but does not carry the `ssc` option, such as the Dragon Professional (`dgnalpha`), is refused too,
  // but testing one here would collide with any branch that enables it).
  for (const [id, name] of [['mc10', 'MC-10'], ['alice', 'Alice']]) {
    const t = new Emu.Session({ store: kv(), welcomeMenu: false });
    t.switchMachine(id);
    check(`${name}: offersSsc is false`, t.offersSsc === false);
    const e = throws(() => t.insertSsc());
    check(`${name}: inserting it is refused with a clear message`,
      e instanceof Emu.SessionError && /can't take the Speech\/Sound Pak/.test(e.message) && /only on the models its Pak is verified on/.test(e.message),
      e ? e.message : 'did not throw');
    // and the option itself is refused, so no config or URL can force it on
    const e2 = throws(() => Emu.resolveConfig(id, { ssc: 'music' }));
    check(`${name}: the ssc option itself is unknown to that model`, e2 && /unknown option "ssc"/.test(e2.message), e2 ? e2.message : 'accepted');
  }
  // No sample is named for "has a cartridge port but has not run the lockstep": that is a transient state, and
  // every branch that runs one enables `ssc` on it, so a named model there collides with the branch that does.
  // Instead the whole property is asserted over EVERY model, derived from the profiles rather than from a list:
  // `offersSsc` must be true for exactly the models whose profile has the `ssc` option, and false for every other
  // model. That catches an offer widened by any means (a family rule, a stray `ssc` added to a profile) on any
  // model, including one this test never names, so it cannot collide with a branch that enables a model: enabling
  // one adds the option, and the check then requires the offer to follow it.
  {
    const wrong = [];
    for (const id of Object.keys(Emu.profiles)) {
      const t = new Emu.Session({ store: kv(), welcomeMenu: false });
      t.switchMachine(id);
      const hasOption = !!(Emu.profiles[id].options && Emu.profiles[id].options.ssc);
      if (t.offersSsc !== hasOption) wrong.push(`${id}: offersSsc=${t.offersSsc}, ssc option=${hasOption}`);
    }
    check('offersSsc follows the `ssc` profile option on every model (true exactly where the option is)',
      wrong.length === 0, wrong.join('; '));
  }
  // And the offer is backed by a gate key: every model whose profile has the `ssc` option has its own
  // `trace <id> ssc masked` recorded in tests/regress-hashes.json (what makes a model OFFERED is that run matching
  // MAME to HALT, AGENTS 4.4, and that run is pinned there). Derived from the profiles and the recorded keys, with
  // no model named, so a branch that enables a model must record its key or this fails. WHAT THIS DOES NOT CATCH:
  // a key that exists under the right name but was not produced by a real run (a hand-copied hash passes this). The
  // case list itself is derived from the profiles (tests/regress.test.js), so enabling a model always adds a case
  // that fails until `--update` records it after the MAME comparison; this check closes the other direction, a
  // recorded key with no offer. Neither proves a hash is genuine: that is what the recorded-run workflow is for.
  {
    const hashes = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'regress-hashes.json'), 'utf8'));
    const missing = Object.keys(Emu.profiles)
      .filter((id) => Emu.profiles[id].options && Emu.profiles[id].options.ssc)
      .filter((id) => !hashes[`trace ${id} ssc masked`]);
    check('every model offered the Pak has its `trace <id> ssc masked` key in the regress hashes',
      missing.length === 0, missing.join(', '));
    // The other direction, so a key cannot outlive its offer: every recorded `trace <id> ssc masked` key names a
    // model that offers the Pak. Without this, taking the option off a model leaves its key behind, and a key with no
    // case is a hash nothing runs (regress builds its cases from the profiles). The per-model `offers it` checks in
    // this file fail on that mutation too, but only because they name those models; this one names none.
    const orphan = Object.keys(hashes)
      .map((k) => /^trace (\w+) ssc masked$/.exec(k))
      .filter(Boolean)
      .map((m) => m[1])
      .filter((id) => !(Emu.profiles[id] && Emu.profiles[id].options && Emu.profiles[id].options.ssc));
    check('no recorded `trace <id> ssc masked` key belongs to a model that does not offer the Pak',
      orphan.length === 0, orphan.join(', '));
    // The INTERRUPT case, both directions, against the one list that says which models have had that comparison
    // (tools/mame-diff/ssc/outcome.js: INT3_RUN for the models run, INT3_NOT_RUN for the rest with a reason). A
    // model offered the Pak has to be in one of the two: in INT3_RUN only if its compare.js run passed, else in
    // INT3_NOT_RUN. Without this, a branch could record a masked key only and nothing would notice. Keys are
    // matched by the name the list gives (`key`), because the CoCo 3's carries a suffix that says MAME differs
    // there at $0405 - an exact `<id> ssc int3` pattern would miss it.
    const { INT3_RUN, INT3_NOT_RUN } = require('../tools/mame-diff/ssc/outcome.js');
    const offered = Object.keys(Emu.profiles).filter((id) => Emu.profiles[id].options && Emu.profiles[id].options.ssc);
    const runIds = new Set(INT3_RUN.map((x) => x.id));
    const notRun = new Map(INT3_NOT_RUN.map((x) => [x.id, x.why]));
    const unaccounted = offered.filter((id) => !runIds.has(id) && !notRun.has(id));
    check('every model offered the Pak has its interrupt case: run (INT3_RUN) or not run with a reason (INT3_NOT_RUN)',
      unaccounted.length === 0, unaccounted.join(', '));
    const bothLists = INT3_RUN.map((x) => x.id).filter((id) => notRun.has(id));
    check('no model is in both INT3_RUN and INT3_NOT_RUN', bothLists.length === 0, bothLists.join(', '));
    const reasonless = INT3_NOT_RUN.filter((x) => !x.why || !x.why.trim()).map((x) => x.id);
    check('every INT3_NOT_RUN entry gives a reason', reasonless.length === 0, reasonless.join(', '));
    // Each model in INT3_RUN has its recorded key, and each recorded int3 key names a model in INT3_RUN.
    const int3Missing = INT3_RUN.filter((x) => !hashes[x.key]).map((x) => `${x.id} (${x.key})`);
    check('every model in INT3_RUN has its recorded `ssc int3` key', int3Missing.length === 0, int3Missing.join(', '));
    const int3Stray = Object.keys(hashes)
      .filter((k) => /^trace \w+ ssc int3/.test(k))
      .filter((k) => !INT3_RUN.some((x) => x.key === k));
    check('every recorded `ssc int3` key names a model in INT3_RUN (no stray interrupt key)',
      int3Stray.length === 0, int3Stray.join(', '));
    // And every id either list names is a model that offers the Pak: a typo'd or stale id (one whose model
    // was never enabled, or was renamed away) would otherwise pass silently - it is in neither the offered
    // set nor the recorded keys, so no other check here names it.
    const offeredSet = new Set(offered);
    const unknownIds = [...INT3_RUN, ...INT3_NOT_RUN].filter((x) => !offeredSet.has(x.id)).map((x) => x.id);
    check('every INT3_RUN and INT3_NOT_RUN id is a model that offers the Pak',
      unknownIds.length === 0, unknownIds.join(', '));
  }
}

// ---------------------------------------------------------------- the PIC ROM's three states
{
  const s = await session();
  check('no ROMs: both of the Pak\'s sockets are shown, the PIC required and the speech one not',
    s.sscRoms().length === 2 && s.sscRoms()[0].required === true && s.sscRoms()[1].required === false,
    JSON.stringify(s.sscRoms()));
  const e = throws(() => s.insertSsc());
  check('no ROMs: refused, naming the PIC ROM and its usual file name',
    e instanceof Emu.SessionError && /PIC ROM/.test(e.message) && /pic-7040-510\.bin/.test(e.message) && /Load the ROM file first/.test(e.message),
    e ? e.message : 'did not throw');
  check('no ROMs: the message says PIC only - the speech ROM is not demanded',
    e && !/sp0256-al2/.test(e.message), e && e.message);

  // a wrong-sized PIC image is refused by the device with the sizes named
  storeSscRoms(s, { pic: new Uint8Array(0x800), sp: null });
  const e2 = throws(() => s.insertSsc());
  check('a wrong-sized PIC image: refused, naming both sizes',
    e2 && /TMS7040 ROM must be 4096 bytes/.test(e2.message) && /got 2048/.test(e2.message), e2 ? e2.message : 'did not throw');

  // present: it goes in, and the port holds the Pak
  storeSscRoms(s, { pic: PIC, sp: SP_ROM });
  const msg = s.insertSsc();
  check('the PIC ROM present: the Pak inserts', s.sscInserted && s.shownMachine.cartPort.type === 'ssc', String(s.sscInserted));
  check('...and the message says music and speech (the allophone ROM is loaded)', msg === 'Speech/Sound Pak inserted (music and speech)', msg);
  check('...and the option is remembered as music', s.shownMachine.config.ssc === 'music', s.shownMachine.config.ssc);
  check('...and the Pak is the port\'s board, with its label', s.shownMachine.cartPort.name === 'Speech/Sound Pak', s.shownMachine.cartPort.name);
  // eject: the port empties and the option goes back
  s.ejectSsc();
  check('eject: the port is empty and the option is none', !s.sscInserted && s.shownMachine.config.ssc === 'none');
}

// ---------------------------------------------------------------- no speech ROM: it inserts and plays
{
  // The SP0256's allophone data is optional, and the music side must work
  // without it. The card is driven exactly as the tone firmware drives it - an AY register write needs the PIC,
  // so the tone is checked through the device's own AY after the reset defaults, which is what plays a tone once
  // the PIC's firmware has written the mixer and volumes.
  const s = await session();
  storeSscRoms(s, { pic: PIC, sp: null });
  let msg = '';
  const e = throws(() => { msg = s.insertSsc(); });
  check('no speech ROM: the Pak inserts anyway', !e && s.sscInserted, e ? e.message : '');
  check('...and the message says plainly that it plays music only, and how to add speech',
    msg === 'Speech/Sound Pak inserted (music only: add your own SP0256-AL2 ROM in Your ROMs for speech)', msg);
  const pak = s.shownMachine.cartPort;
  check('...its SP0256 carries no allophone data (the documented empty case, not a zero-filled image)',
    pak.sp0256Data === null, String(pak.sp0256Data));
  // the AY is present and can still be programmed: a mixer write makes a channel audible, which is what the
  // music path needs; the speech ROM plays no part in it
  check('...and the AY is there, silent at reset', pak.ay && pak.ayLevel === 0);
  pak.ay.writeReg(7, 0x38);     // mixer: tone A, B, C enabled
  pak.ay.writeReg(8, 12);       // channel A volume
  pak.ay.writeReg(0, 0x8E); pak.ay.writeReg(1, 0x00);   // channel A period low 8 bits
  // The card's reported level is gated by the CoCo's sound mux, which this firmware-driven test never opens, so
  // the AY's OWN output is what to measure here: that is the music path the speech ROM plays no part in.
  // The AY's single output is not 0 even when silent (0.158 with every channel at 0), so "sounds" means the output
  // MOVES: a square wave on channel A swings between two levels.
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < 4000; k++) { pak.ay.step(pak.ayOut); lo = Math.min(lo, pak.ayOut[0]); hi = Math.max(hi, pak.ayOut[0]); }
  check('...the AY sounds without any speech ROM (music path independent of it)', hi - lo > 0.05, `swing ${lo} to ${hi}`);
  // the card runs: frames advance with no error, which is what "plays" means at this level
  check('...and the machine runs frames with the Pak in', !throws(() => { for (let f = 0; f < 3; f++) s.shownMachine.runFrame(); }));
}

// ---------------------------------------------------------------- it survives a snapshot
{
  const s = await session();
  storeSscRoms(s);
  s.insertSsc();
  const snap = JSON.parse(Emu.state.toJSON(s.shownMachine.snapshot()));
  check('snapshot: the port holds the Pak', snap.state.cartridge && snap.state.cartridge.type === 'ssc', JSON.stringify(snap.state.cartridge && snap.state.cartridge.type));
  let m = null;
  const e = throws(() => { m = Emu.restoreSnapshot(Emu.state.fromJSON(JSON.stringify(snap)), s.shownMachine.roms); });
  check('snapshot: restored, the Pak is in the port again', !e && m && m.cartPort && m.cartPort.type === 'ssc', e ? e.message : '');
  check('snapshot: and the restored card still steps', m && !throws(() => { for (let f = 0; f < 2; f++) m.runFrame(); }));
}

// ---------------------------------------------------------------- the speech ROM's words, and the one notice
// The board's name follows the speech ROM, and a program that speaks with none gets ONE notice a session
// ('speech-rom'), however its frames are run. A stand-in speech program, never a real ROM: gen-voice.js's PIC program
// loads allophones from its own reset, as recorded in tests/fixtures/ssc/voice-mame.json.
{
  const rec = require('./fixtures/ssc/voice-mame.json');
  const voicePic = new Uint8Array(Buffer.from(rec.pic, 'base64')), voiceImage = new Uint8Array(Buffer.from(rec.image, 'base64'));
  const T = Emu.SSC_TEXT;
  check('the speech ROM\'s words are the agreed ones',
    T.boardNoSpeech === 'Speech/Sound Pak (music; speech needs your SP0256-AL2 ROM)' && T.board === 'Speech/Sound Pak' &&
    T.romMissing === 'Optional: the SP0256-AL2 speech ROM. Without it the Pak plays music and stays silent for speech. CLOADM never includes it; add your own copy.' &&
    T.romLoaded === 'SP0256-AL2 speech ROM ✓ · the Pak speaks.' &&
    T.speechNoRom === 'This program is speaking, but there\'s no speech ROM: add your own SP0256-AL2 ROM in Your ROMs.', JSON.stringify(T));
  const s = await session();
  check('the board menu\'s label without a speech ROM says music, and that speech needs the ROM', s.sscBoardLabel === T.boardNoSpeech, s.sscBoardLabel);
  storeSscRoms(s, { pic: voicePic, sp: null });
  let notes = 0;
  s.on((ev) => { if (ev === 'speech-rom') notes++; });
  s.insertSsc();
  s.runFrames(20);
  check('a program speaking with no speech ROM: the Session says so once', notes === 1 && s.shownMachine.cartPort.spokeWithoutRom === true, `${notes} notices`);
  s.runFrames(60);
  s.ejectSsc(); s.insertSsc(); s.runFrames(60);
  check('...and only once in the session: more speech, and the Pak out and in again, say nothing more', notes === 1, `${notes} notices`);
  s.roms.put('ssc', 'sp0256', voiceImage, 'sp0256-al2.bin');
  check('with the speech ROM added, the board menu\'s label is the plain name', s.sscBoardLabel === T.board, s.sscBoardLabel);
  // a session whose Pak has its speech ROM never gives the notice, nor one whose program does not speak
  const t = await session();
  storeSscRoms(t, { pic: voicePic, sp: voiceImage });
  let tNotes = 0;
  t.on((ev) => { if (ev === 'speech-rom') tNotes++; });
  t.insertSsc(); t.runFrames(60);
  const u = await session();
  storeSscRoms(u, { pic: PIC, sp: null });
  let uNotes = 0;
  u.on((ev) => { if (ev === 'speech-rom') uNotes++; });
  u.insertSsc(); u.runFrames(60);
  check('no notice with the speech ROM in, nor from a program that never speaks', tNotes === 0 && uNotes === 0 && !t.shownMachine.cartPort.spokeWithoutRom,
    `with ROM ${tNotes}, music only ${uNotes}`);
}

// ---------------------------------------------------------------- the board takes no cartridge image
{
  const e = throws(() => Emu.cartridgeFor(new Uint8Array(0x100), 'ssc'));
  check('a cartridge image on the ssc board is refused, saying it takes none',
    e && /takes no cartridge image/.test(e.message) && /ROM panel/.test(e.message), e ? e.message : 'did not throw');
  check('the board is named for the menu, plainly', Emu.CART_BOARDS.ssc.name === 'Speech/Sound Pak', Emu.CART_BOARDS.ssc.name);
  // and the Session refuses the board choice with the same reason
  const s = await session();
  s.cartBoard = 'ssc';
  const e2 = throws(() => Emu.cartridgeFor(new Uint8Array(0x100), s.cartBoard));
  check('the Session can select the board, and an image still fails on it', !!e2 && /takes no cartridge image/.test(e2.message));
}

// ---------------------------------------------------------------- the option brings it back on a new machine
{
  const st = kv(), md = new Emu.MemoryMediaStore();
  const a = newSession(st, md);
  a.switchMachine('coco');
  storeSscRoms(a);
  a.insertSsc();
  check('the option and the ROM are remembered', a.shownMachine.config.ssc === 'music');
  // a fresh Session on the same two stores: the machine's config says music and the ROM is still stored, so the
  // Pak comes back. The ROM lives in the MEDIA store and the config in the key-value store; ready() loads both.
  const b = await newSession(st, md).ready();
  b.switchMachine('coco');
  check('a new Session on the same store starts with the Pak in', b.sscInserted === true);
  // and a power cycle keeps it (as real hardware does: a power cycle keeps what is inserted)
  b.powerCycle();
  check('...and a power cycle keeps it', b.sscInserted === true);
}

console.log(fail ? `${fail} FAILED` : 'all passed');
process.exitCode = fail ? 1 : 0;
};

main().catch((e) => { console.error(e); process.exitCode = 1; });
