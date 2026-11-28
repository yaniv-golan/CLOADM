const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { YM2413 } = require('./load')();
const reg = (c, r, v) => { c.addressW(r); c.dataW(v); };
const run = (c, n) => { for (let i = 0; i < n; i++) c.step(); };
const hz = 3579545 / 72;
function custom(flags = 0x21, shape = 0) {
  const c = new YM2413();
  // Silent modulator (AR=0), held carrier with SL=0.
  [1,flags,63,shape,0,0xf0,0,7].forEach((v,r) => reg(c,r,v));
  return c;
}
function until(c, predicate, limit = 100000) {
  let t = 0;
  while (!predicate() && t < limit) { c.step(); t++; }
  assert.ok(predicate(), 'envelope failed to reach threshold within ' + limit + ' ticks');
  return t;
}
{
  const c = custom();
  assert.equal(c.sampleRate(3579545), 49715);
  reg(c,15,255); reg(c,0x4f,0); assert.equal(c.saveState().regs[15],255);
  assert.equal(c.read(0),0); assert.equal(c.read(1),0);
  reg(c,0x29,16); run(c,100); assert.ok(c.ops.every(op => !op.key));
  reg(c,0x28,0x1f); reg(c,0x28,0x0f); c.step(); assert.equal(c.ops[17].key,false);
  reg(c,0x28,0x1f); c.step(); assert.equal(c.ops[17].key,true);
  assert.ok(c.ops.slice(0,16).every(op => !op.key));
}
// Yamaha manual pp. 9,14. Measure periods on the DAC samples themselves.
for (const [fn, block, code, mul] of [[173,2,1,1],[301,4,1,1],[380,3,0,0.5],[65,1,13,12]]) {
  const c = custom(0x20 | code);
  reg(c,16,fn & 255); reg(c,32,16 | block*2 | (fn >> 8)); run(c,80);
  let prev = 0;
  const edges = [];
  for (let t=0; t<19000; t++) {
    const y = c.step()[0];
    if (y > 0 && prev <= 0) edges.push(t);
    prev = y;
  }
  assert.ok(edges.length > 16);
  const period = 524288 / (fn * 2 ** block * mul);
  assert.ok(Math.abs(edges.at(-1) - edges[1] - period * (edges.length - 2)) < 1, 'pitch ' + fn);
}
// Manual p. 13 Table III-7, first decay column (0 to 48 dB), block zero
// and F-number <256 (no key-scale rate offset). For each instrument select
// the carrier's first nonzero descending slope. If SL=0 and it holds,
// release the key to time the patch RR. Observe its 0.75 to 3 dB interval.
const decay48ms = {1:20926.56, 2:10463.28, 4:2615.82, 5:1307.91, 6:653.95, 7:326.98, 8:163.49, 10:40.87, 15:1.27};
const slopes = [[15],[7],[4],[4],[6],[1],[7,true],[7,true],[5],[7,true],[4],[8],[5],[2],[5]];
// ymfm and Yamaha differ on attack timing. These cold-key-on counts to peak
// were measured on the C++ oracle with debug_eg_attenuation(). The decay
// assertions below independently use the Yamaha time in milliseconds.
const presetAttacks = [2320,10,73,4640,2320,2320,1160,2320,4640,10,21,10,10,580,21];
function checkSlope(name, c, operator, attackTicks, rate, keyOff = false) {
  const carrier = c.ops[operator];
  assert.equal(until(c, () => carrier.attenuation === 0), attackTicks, name + ' attack');
  if (keyOff) reg(c,32,0);
  until(c, () => carrier.attenuation >= 8);
  const ticks = until(c, () => carrier.attenuation >= 32);
  const expected = hz * decay48ms[rate] * (2.25/48) / 1000;
  // Rounded nominal manual times versus native integer ticks.
  assert.ok(Math.abs(ticks - expected) <= 2 + 0.01 * expected,
    name + ', envelope ticks ' + ticks + ', manual ' + expected);
}
for (const [i,[rate,keyOff]] of slopes.entries()) {
  const c = new YM2413();
  reg(c,48,(i+1)<<4); reg(c,16,128); reg(c,32,16);
  checkSlope('preset ' + (i+1), c, 1, presetAttacks[i], rate, keyOff);
}
for (const [key,op,attack,rate] of [[16,13,10,8],[8,15,40,8],[4,16,10,8],[2,17,290,10],[1,14,73,8]]) {
  const c = new YM2413();
  reg(c,14,32|key);
  checkSlope('drum ' + key,c,op,attack,rate);
}
{
  const c = custom(0x61);
  reg(c,16,128); reg(c,32,0x19); // F=384, block 4
  const steps = [12384,12336,12288,12240,12192,12240,12288,12336];
  for (let t=0; t<=8192; t++) {
    const p = c.ops[1].phase;
    c.step();
    assert.equal((c.ops[1].phase-p) >>> 0, steps[(t>>10)&7], 'PM tick ' + t);
  }
  const a = custom(0xa1); reg(a,16,0); reg(a,32,0x19);
  const peaks = [];
  for (let t=0; t<13568; t++) {
    const bin = t>>7;
    peaks[bin] = Math.max(peaks[bin] || 0, a.step()[0]);
  }
  // 52 attenuation steps ~4.89 dB, plus 9-bit DAC quantisation.
  const depth = 20 * Math.log10(peaks[105] / peaks[52]);
  assert.ok(Math.abs(depth-4.89) < 0.1, 'AM depth in dB ' + depth);
}
{
  const c = custom();
  reg(c,16,220); reg(c,32,0x1e); run(c,300);
  assert.equal(c.ops[1].attenuation,0); run(c,700); assert.equal(c.ops[1].attenuation,0);
  reg(c,32,0x0e); run(c,256); const normal = c.ops[1].attenuation;
  reg(c,32,0x1e); c.step(); assert.equal(c.ops[1].stage,0,'loud retrigger enters damp');
  run(c,900); assert.equal(c.ops[1].attenuation,0);
  reg(c,32,0x2e); run(c,256); assert.ok(c.ops[1].attenuation>0 && c.ops[1].attenuation<normal);
}
// SHA-256 of the two native signed int32 streams, little-endian, interleaved.
// Generated independently from ymfm::ym2413 (mame0264), cold start with reset.
const PRESETS = [
  'e74d146cbbb7489c47697981c4e46e7cdbb9a5a2c23d22a257cce1d0e39c3966',
  '70d6d8669a84c7c160f34ace92e1bb7194835fca71100034b97cc19b436d6830',
  '6328c7c698cd914f65e704132953244392b1e510373ae8ce7ea8284ac48a24f4',
  'deb0be2314d98a41b8cd2a103265dfa290c96389c611754245b646d325629058',
  'ba12924ef96f320b3ce0b291943c72b90ec4766dbecb8bd5f1382f7d7986b5bd',
  'bc46bff0b54f666b698bcc02d99a50d6d156c8b83af1271a9d2e9dd52f2291be',
  'b8d854c668042f42a52fb9ce8bdc7774206a28193d13cff0e664fd85887ab751',
  '4f99af7c1422ba9887b22d939e3207952ff4a22f9b2e403ad6da7b2fa1daf842',
  'fadf109a3c685da020adf8de2174f21ac2188713d642009f90fe124f6e44f3a0',
  'bab77e6769b276205ce9276f94adf0d79b266eb63d8a55048f82313eb4686c13',
  'edb1c69a1858a8910f5d1dd5ecbf4003c16de1aafc339196c902165d0fca9438',
  'f3d39243b0d93001f3b5aa00a591159043cf68b00965fcc32dbc821ff4539d4e',
  '0e694106ee3d82ea5e261093f08a353a7b8082e4ebce18ae70145aad3b0a2fe4',
  '61949cc8b4eba2ab8dfe6ec9c27f609ecd99427dcaf47266ee8de3c326d40fcc',
  'f71d0a9fcc32e5138c0538104cfc88f689d6bfb2dc7c5c51abcb5aa00ff02147',
];
const DRUMS = [
  [16, 'e1d859c8f8877573dad0e0c8ea8f6d50ca519665b45e12281be0d929ceeea083'],
  [8, '5eb874bb594fc659ebc1f4d0d6d664f1e94889adf2c63f8fb459e1632b6b3506'],
  [4, 'e0e77b9f274183ea3fad37cb6f4c4942cd658cf609717691318e58b4ed6e78c9'],
  [2, '6c02eeac0a41b7c2cb37d15fde4cedc46c3769a98391cdc6cf888c8838a11c09'],
  [1, 'ec358d48c53a6a8ef507320178cfcc1046abc0872854902100b30d2579ae42fc'],
  [31, '0e5897a0ba9cb88b9dfe4fa18fb7caf41af2748ab537832604def46f9ffcaba7'],
];
function digest(events, from = 0) {
  const chip = new YM2413(), hash = crypto.createHash('sha256'), bytes = Buffer.alloc(8);
  let step = 0;
  for (const [r,v] of events) {
    if (r >= 0) { reg(chip,r,v); continue; }
    for (let t=0; t<v; t++, step++) {
      const out = chip.step();
      if (step < from) continue;
      bytes.writeInt32LE(out[0]*32768,0); bytes.writeInt32LE(out[1]*32768,4);
      hash.update(bytes);
    }
  }
  return hash.digest('hex');
}
for (const [i,hash] of PRESETS.entries()) {
  assert.equal(digest([[48,16*(i+1)+1],[16,175],[32,23],[-1,8192],[32,7],[-1,257],
    [32,55],[-1,1024],[32,39],[-1,256]]), hash, 'ymfm preset ' + (i+1));
}
for (const [key,hash] of DRUMS) {
  assert.equal(digest([[22,56],[23,133],[24,100],[38,5],[39,5],[40,2],[54,20],[55,37],[56,54],
    [14,32|key],[-1,4096],[14,32],[-1,1031],[14,0],[-1,179]]), hash, 'ymfm drum key ' + key);
}
// A one-unit AM step reaches the DAC, and the output after the wrap shows it.
// The schedule is committed beside this test, tests/fixtures/ym2413/vib-am.schedule.txt:
// preset 12 (vibraphone, 48 = 0xc0), 16 = 175, 32 = 0x17 (block 1, key on),
// 16,000 steps. It is the native driver's own input text (one "register value"
// line per write, "-1 count" for a run of steps), so the same file gives the
// same stream either way. Hashed over the 2,560 steps from 13,440 (the first
// wrap) to 16,000, in digest()'s bytes. The mutant that wraps one step early
// (js/chips/ym2413.js:233, 13439 -> 13438) is red here: its first output
// difference is at 13,567, where the baseline has AM 0 (amClock 127) and the
// mutant AM 1 (amClock 128), and the melody sample is 2,076 against 2,062,
// one DAC step. Run the native side with a ymfm::ym2413 driver (mame0264) fed
// this file; hashing its output bytes 13,440*8..16,000*8 gives the value below.
const VIB = fs.readFileSync(path.join(__dirname, 'fixtures/ym2413/vib-am.schedule.txt'), 'utf8')
  .trim().split('\n').map(line => line.split(/\s+/).map(Number));
assert.equal(digest(VIB, 13440),
  'd99e11ec95a3364f244fde266485ab5f5ace4ffda8c5b65e1e83c9aff5755ab2', 'ymfm vibraphone after the wrap');
// The AM (tremolo) period: 13,440 steps of the chip clock, one period of the
// manual's 3.7 Hz LFO at clock/72 (3.579545 MHz / 72 / 13440 = 3.70 Hz, p.9).
// amClock counts 0..13439 and wraps, and the triangle folds at the halfway
// point (13,503 - t). The digests above are all shorter than 13,440, so this is
// the only place that reads the count across the wrap: the mutant that ends the
// count at 13,438 (one short) makes the clock run one step further before
// wrapping, and every later step then samples a different AM level.
{
  const c = custom(0xa1);
  reg(c,16,0); reg(c,32,0x19);            // F=0: the carrier holds one phase point
  // The level is then AM(t) alone (op.sample adds `am` to the attenuation), so the waveform's period
  // is the LFO's. Unwrapped, AM(t) would rise for 13,439 steps; the measured shape must be the
  // triangle, which is what ties the assertion to the wrap.
  // The AM LEVEL must repeat exactly at the LFO period. Measured, the level repeats after 13,440
  // steps with no difference at all, and does not repeat under the mutant that wraps one step early
  // (104 of 13,440 steps differ, the first at 126). The level is what this block reads. A one-unit AM
  // step DOES reach the DAC elsewhere: measured on the carrier path, 12.98% of the reachable
  // (attenuation, phase) pairs change sample()>>5 under am+1. This F=0 configuration is the exception,
  // because the carrier holds one phase point and its envelope sits where that step is not visible.
  // The output-level check is the vibraphone digest below.
  const P = 13440, lvl = (t) => (t < 6720 ? t : 13503 - t) >> 7;
  const levels = [], clocks = [];
  for (let t = 0; t < 2 * P; t++) { c.step(); clocks.push(c.amClock); levels.push(lvl(c.amClock)); }
  const wraps = clocks.filter((v, t) => t > 0 && v === 0 && clocks[t - 1] !== 0).length;
  // Two periods of 13,440 steps, so the clock passes zero at steps 13,439 and 26,879 and nowhere else.
  // A count that wraps one step early reaches zero three times in the same span.
  assert.deepEqual(clocks.reduce((a, v, t) => (t > 0 && v === 0 && clocks[t - 1] !== 0 ? a.concat(t) : a), []),
    [P - 1, 2 * P - 1], 'amClock wraps at 13,439 and 26,879 only');
  const differing = [];
  for (let t = 0; t < P; t++) if (levels[t] !== levels[t + P]) differing.push(t);
  assert.deepEqual(differing, [], 'the AM level repeats exactly at 13,440 steps');
  // ...and the shape is the triangle of the manual: peak, trough, peak over one period.
  const at = (b) => lvl((b << 7) % P);
  assert.ok(at(0) < at(52) && at(52) > at(104), 'peak, trough, peak across one period: ' + [at(0), at(52), at(104)].join(','));
}
{
  const a = new YM2413();
  reg(a,48,0x41); reg(a,16,0xab); reg(a,32,0x19);
  reg(a,23,0x93); reg(a,39,5); reg(a,14,63);
  run(a,3019); reg(a,48,0x81); a.addressW(16);
  const b = new YM2413(); b.loadState(JSON.parse(JSON.stringify(a.saveState())));
  for (let i=0; i<15000; i++) {
    if (i === 81) { a.dataW(0x74); b.dataW(0x74); }
    assert.deepEqual(a.step(), b.step());
  }
}
// A snapshot taken with nothing written since the last prepare(): dirty is
// false, and the derived per-operator state (fnum, phase steps, key scaling,
// envelope) has already been folded in by configure(). loadState has to call
// configure() or the restored operators keep the fresh chip's zeroed values;
// the test above saves right after a write, so dirty is still true there and a
// missing configure() is invisible. Here it is not: 5,000 steps with no write,
// then a FRESH chip, and the next 20,000 samples must match.
{
  const a = new YM2413();
  reg(a,48,0x41); reg(a,16,0xab); reg(a,32,0x19);   // preset 5, key on
  reg(a,23,0x93); reg(a,39,5); reg(a,14,63);
  run(a,5000);
  assert.equal(a.dirty, false, 'no write since prepare(): the snapshot is taken with dirty false');
  const snap = JSON.parse(JSON.stringify(a.saveState()));
  assert.equal(snap.dirty, false, 'the saved state carries dirty false');
  const b = new YM2413();
  assert.notEqual(a.ops[1].steps[0], b.ops[1].steps[0], 'the fresh chip has not been configured with these registers');
  b.loadState(snap);
  assert.equal(b.ops[1].steps[0], a.ops[1].steps[0], 'restored: the operator was configured from the snapshot');
  for (let i=0; i<20000; i++) assert.deepEqual(a.step(), b.step(), 'restored sample ' + i);
}
console.log('all YM2413 checks passed');
