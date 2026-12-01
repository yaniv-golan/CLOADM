// The sound cartridges' place in the machine's mix, and the cartridge audio comparison's model of it
// (js/machines/carts.js, js/machines/alpha.js, tools/mame-diff/cart/audio.js). Expected values are worked out here
// from MAME 0.264's routing and gains, not by running the code under test:
//   - one machine unit is MAME's 63/16 x 0.125 = 63/128 (MAME_UNIT, js/machines/alpha.js), and MAME = level x 63/128
//     - 0.25 (the machine's DAC at 0 and single bit low, coco12.cpp:434-437, each -0.125);
//   - the Dragon Alpha's AY-3-8912 routes its three outputs to the machine's speaker at 0.75 (dgnalpha.cpp:358-361),
//     each at -0.125 while silent (ay8910.cpp:847, the legacy table's minimum): 3 x -0.125 x 0.75 = -9/32 in MAME's
//     units, -9/32 / (63/128) = -4/7 of a machine unit;
//   - the Games Master's SN76489A goes to a speaker of its own at 1.0 (coco_gmc.cpp:56-57): sample v is v / 32768 in
//     MAME's units, v / 32768 x 128/63 = v / 16128 machine units;
//   - the Orchestra-90's two DAC_8BIT_R2R (-1..1) go to their own hard-panned speakers at 0.5 (coco_orch90.cpp:
//     119-122): a side is 0.5 x (code / 128 - 1); mono is the two averaged, -0.5 + (L + R) / 512, x 128/63;
//   - sound_manager::update adds every speaker at unity (sound.cpp:1533-1534) and its compressor (on by default)
//     scales the mix down once a period's peak passes 1.0 (sound.cpp:1557-1574).
const Emu = require('./load')();
const spec = require('../tools/mame-diff/cart/spec.js');
const audio = require('../tools/mame-diff/cart/audio.js');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const machine = (id) => { const m = Emu.createMachine(id, { mameCompat: true }); m.reset(true); return m; };
const frames = (m, n) => { for (let i = 0; i < n; i++) m.runFrame(); };

check('one machine unit is 63/128 of MAME\'s scale', Emu.MAME_UNIT === 63 / 128, String(Emu.MAME_UNIT));

// ---------------------------------------------------------------- the machines' own speaker
{
  // the same no-ROM stub on both: the Alpha's own level is the Dragon 64's plus its silent AY
  const d64 = machine('dragon64'), alpha = machine('dgnalpha');
  frames(d64, 5); frames(alpha, 5);
  check('Alpha: its silent AY adds -4/7 of a unit (3 x -0.125 x 0.75 in MAME\'s units)', near(alpha.soundLevel - d64.soundLevel, -4 / 7, 1e-6),
    `${alpha.soundLevel} vs ${d64.soundLevel}`);
  // the comparison's model of the machine's own speaker, in MAME's units
  const own = (id) => audio.ownLevel(Emu.profiles[id]);
  check('comparison: the Dragons\' and CoCos\' own speaker is -0.25 (DAC 0, single bit low)', ['dragon64', 'dragon32', 'coco', 'coco3'].every((id) => own(id) === -0.25));
  check('comparison: the Alpha\'s own speaker is -0.25 - 9/32 = -0.53125', own('dgnalpha') === -0.53125, String(own('dgnalpha')));
  check('comparison: its Alpha offset is the emulator\'s, in MAME\'s units', near(own('dgnalpha') - own('dragon64'), (alpha.soundLevel - d64.soundLevel) * Emu.MAME_UNIT, 1e-6));
  // MAME's output-stage compressor is off for the recording: it is MAME's playback limiter, not the machine
  const t = spec.trace('dgnalpha', { setup: 'orch90' });
  check('comparison: MAME records with -nocompressor', audio.mameArgs(t, 'x.wav').includes('-nocompressor'), audio.mameArgs(t, 'x.wav').join(' '));
  // nor MAME's samples: the Alpha's drives play floppy-drive sound samples (dgnalpha.cpp:352-355), which CLOADM doesn't model
  check('comparison: MAME records with -nosamples', audio.mameArgs(t, 'x.wav').includes('-nosamples'), audio.mameArgs(t, 'x.wav').join(' '));
}

// ---------------------------------------------------------------- Orchestra-90
for (const id of ['dragon64', 'dgnalpha', 'coco']) {
  const m = machine(id), o = new Emu.devices.orch90(new Uint8Array(0x2000));
  m.insertCartridge(o); m.reset(true);
  frames(m, 5);                  // (the machine's own level settles: the no-ROM stub sets its DAC)
  check(`${id} Orchestra-90: both DACs at 0 hold -0.5, -64/63 units`, near(m.cartLevel, -64 / 63), String(m.cartLevel));
  m.write(0xFF7A, 0xFF); m.write(0xFF7B, 0xFF);
  check(`${id} Orchestra-90: both at $FF, -0.5 + 510/512 = 127/256, 127/126 units`, near(m.cartLevel, 127 / 126), String(m.cartLevel));
  m.write(0xFF7A, 0x80); m.write(0xFF7B, 0x00);
  check(`${id} Orchestra-90: left $80, right 0: -0.5 + 128/512 = -1/4, -32/63 units`, near(m.cartLevel, -32 / 63), String(m.cartLevel));
  m.runFrame();
  check(`${id} Orchestra-90: the frame's sound is the machine's level plus the cartridge's`, near(m.audioEvents[1], m.soundLevel - 32 / 63), `${m.audioEvents[1]} vs ${m.soundLevel}`);
  m.ejectCartridge();
  check(`${id} Orchestra-90: taken out, its speakers go (level 0)`, m.cartLevel === 0);
}
{
  // the Alpha with both DACs at 0: -0.25 - 9/32 - 1/2 = -1.03125 in MAME's units, past 1.0, where MAME's compressor
  // engages (the recording this setup made before -nocompressor)
  const m = machine('dgnalpha'), d = machine('dragon64');
  m.insertCartridge(new Emu.devices.orch90(new Uint8Array(0x2000))); m.reset(true);
  frames(m, 5); frames(d, 5);
  const mame = (m.soundLevel - d.soundLevel + m.cartLevel) * Emu.MAME_UNIT - 0.25;
  check('Alpha + Orchestra-90 at rest: -1.03125 in MAME\'s units', near(mame, -1.03125, 1e-6), String(mame));
}
// restored from a snapshot, the Orchestra-90's level is its DACs' (the machine's cartLevel follows the device)
{
  const m = machine('dragon64'), o = new Emu.devices.orch90(new Uint8Array(0x2000));
  m.insertCartridge(o); m.reset(true);
  m.write(0xFF7A, 0x40); m.write(0xFF7B, 0xE0);
  m.runFrame();
  const snap = Emu.state.fromJSON(Emu.state.toJSON(m.snapshot()));
  snap.state.cartLevel = 0.5;    // a level from a build that reported in other units
  const n = Emu.restoreSnapshot(snap, m.roms);
  check('Orchestra-90: restored, the cartridge level is its DACs\' (8/63), not the saved one', near(n.cartLevel, 8 / 63), String(n.cartLevel));
}

// ---------------------------------------------------------------- Games Master
{
  const m = machine('dragon64'), g = new Emu.devices.gmc(new Uint8Array(0x10000));
  m.insertCartridge(g); m.reset(true);
  frames(m, 5);                  // (the machine's own level settles: the no-ROM stub sets its DAC)
  check('Games Master: silent, level 0', m.cartLevel === 0);
  m.write(0xFF41, 0x8A); m.write(0xFF41, 0x00); m.write(0xFF41, 0x90);      // tone 0: period 10, loudest (8191)
  const seen = new Set();
  for (let f = 0; f < 3; f++) { m.runFrame(); for (let i = 1; i < m.audioEvents.length; i += 2) seen.add(m.audioEvents[i] - m.soundLevel); }
  const levels = [...seen].sort((a, b) => a - b);
  check('Games Master: a loudest tone swings 0 to 8191/16128 units (8191 / 32768 at 1.0, x 128/63)',
    levels.length === 2 && near(levels[0], 0) && near(levels[1], 8191 / 16128), levels.join(','));
}

// restored from a snapshot, the Games Master's level is its stream's last sample's (the machine's cartLevel follows the
// device): a loudest tone's high half, 8191, is 8191/32768 = 0.24997 in a build that reported in MAME's units and
// 8191/16128 = 0.50787 machine units now
{
  const m = machine('dragon64'), g = new Emu.devices.gmc(new Uint8Array(0x10000));
  m.insertCartridge(g); m.reset(true);
  m.write(0xFF41, 0x80); m.write(0xFF41, 0x00); m.write(0xFF41, 0x90);      // tone 0: period 0 ($400: 8192-sample halves), loudest
  let f = 0;
  while (g.stream.value !== 8191 && f++ < 50) m.runFrame();
  const snap = Emu.state.fromJSON(Emu.state.toJSON(m.snapshot()));
  snap.state.cartLevel = 8191 / 32768;     // the level the build before saved for this sample
  const n = Emu.restoreSnapshot(snap, m.roms);
  check('Games Master: restored at a sample of 8191, the cartridge level is 8191/16128 (0.50787), not the saved 0.24997',
    g.stream.value === 8191 && near(n.cartLevel, 8191 / 16128), `stream ${g.stream.value}, level ${n.cartLevel}`);
}

// ---------------------------------------------------------------- Multi-Pak: slots join in time order
{
  // the comparison's Multi-Pak firmware: the Games Master (slot 4) sounding while the Orchestra-90 (slot 2) is written
  const t = spec.trace('dragon64', { setup: 'multi' }), m = t.machine();
  let late = 0, last = -Infinity;
  const report = m.cartSound.bind(m);
  m.cartSound = (tick, level) => { if (tick < last) late++; last = Math.max(last, tick); report(tick, level); };
  frames(m, 200);
  check('Multi-Pak: the slots\' sound reaches the machine in time order', late === 0, `${late} reports earlier than one before`);
}

// ---------------------------------------------------------------- the comparison's model is our real sound
// What run.js --cart <setup> --audio renders for our side (the machine's own speaker plus the cartridge's, MAME's
// units) must be what the emulator itself plays (soundRecording: the --wav samples, level x RECORD_SCALE, mapped to
// MAME's units by x 63/128 - 0.25). Compared as 10 ms means over the first 2 s: the two run at different sample rates
// (48 kHz through MAME's resampler, 44.1 kHz box-averaged), so single samples differ at every edge, the means by far
// less than the old cartridge gain (x 63/128) or the Alpha's AY (-0.28125) would move them.
{
  const BIN = 0.01, SECONDS = 2;
  const means = (x, rate) => Array.from({ length: Math.floor(SECONDS / BIN) - 1 }, (_, b) => {
    let s = 0; const lo = Math.round(b * BIN * rate), hi = Math.round((b + 1) * BIN * rate);
    for (let i = lo; i < hi; i++) s += x[i]; return s / (hi - lo);
  });
  for (const [id, setup] of [['dgnalpha', 'gmc'], ['dgnalpha', 'orch90'], ['dragon64', 'gmc'], ['dragon64', 'orch90'], ['dragon64', 'multi']]) {
    const t = spec.trace(id, { setup }), a = t.setup.audio;
    const m = t.machine(), rec = Emu.soundRecording(m);
    for (let f = 0; f < Math.ceil((SECONDS + 0.05) * m.fps); f++) { m.runFrame(); rec.frame(); }
    const wav = rec.finish().bytes, dv = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    const count = (wav.length - 44) / 2, real = new Float64Array(count);
    for (let i = 0; i < count; i++) real[i] = dv.getInt16(44 + 2 * i, true) / Emu.RECORD_SCALE * Emu.MAME_UNIT - 0.25;
    const n = SECONDS * 48000, cart = a.render(audio.capture(t, SECONDS + 0.05), n, audio);
    const own = audio.ownLevel(t.profile), model = new Float64Array(n);
    for (let i = 1; i < n; i++) model[i] = own + (cart[0][i - 1] + cart[1][i - 1]) / 2;
    const r = means(real, Emu.RECORD_RATE), md = means(model, 48000);
    let worst = 0; for (let b = 3; b < r.length; b++) worst = Math.max(worst, Math.abs(r[b] - md[b]));
    check(`${id} ${setup}: the comparison's model of our side is our real sound (10 ms means within 0.01)`, worst < 0.01, `worst ${worst.toFixed(5)}`);
  }
}

console.log(fail ? `${fail} failed` : 'all passed');
process.exitCode = fail ? 1 : 0;
