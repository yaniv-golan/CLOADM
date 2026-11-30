// Run: node tools/mame-diff/ssfm/steady.js dragon64 [--part=A] [--multi] [--shift=1]
//
// The steady-sample rule the audio comparators use elsewhere (tools/mame-diff/ssc/audio.js:180): only samples where
// BOTH recordings hold one value for three samples in a row are compared, so a level change's transient (which the two
// sample grids place in different samples) is not counted as a difference. This is the rule that turns part A of the
// SSFM's audio from "158,610 of 383,040" (every sample) into "4,077 of 210,189", and with our render read one output
// sample later (`--shift=1`, the phase of our per-frame sample grid) into "17 of 210,189". It is the tool behind those
// numbers in docs/verification.md; run it against MAME 0.264.
const path = require('path');
const { runMame } = require('../lib/mame');
const { readWav } = require('../cart/audio');
const { loadEmu } = require('../lib/firmware');
const { keepWorkDir } = require('../lib/workdir');
const { trace } = require('./spec');

const [id = 'dragon64', ...flags] = process.argv.slice(2);
const part = (flags.find((f) => f.startsWith('--part=')) || '--part=A').slice(7);
const multi = flags.includes('--multi');
const shift = Number((flags.find((f) => f.startsWith('--shift=')) || '--shift=0').slice(8));
const rate = 48000, seconds = 8, n = rate * seconds;
const TOL = 2;
const MAP_A = 63 / 16 * 0.125, MAP_B = -0.25;      // MAME_UNIT and MAME's floor (ssfm/compare.js)

const t = trace(id, { multi, part });
t.install();
const wav = path.join(t.work, 'mame.wav');
runMame({ ...t, seconds: seconds + 1, lua: '', args: [...t.args, '-nocompressor', '-samplerate', String(rate), '-wavwrite', wav] });
const ref = readWav(wav);

const E = loadEmu(), m = t.machine(), chunks = [];
const output = new E.AudioOutput(rate, { buffered: () => 0, write: (c) => chunks.push(c.slice()) }, { highPass: false });
output.volume = 1;
for (let f = 0; f < Math.ceil((seconds + 0.05) * m.fps); f++) { m.runFrame(); output.push(m.audioEvents, m.frameCycles, m.fps); }
if (m.cpu.pc !== t.haltPc) { console.log(`[${t.label}] our firmware did not reach HALT (pc $${m.cpu.pc.toString(16)})`); process.exitCode = 1; throw new Error('did not reach HALT'); }
const pcm = new Float32Array(n); let pos = 0;
for (const c of chunks) { const k = Math.min(n - pos, c.length); pcm.set(c.subarray(0, k), pos); pos += k; if (pos === n) break; }
const O = Int32Array.from(pcm, (v) => Math.trunc(Math.max(-1, Math.min(1, MAP_A * v + MAP_B)) * 32767));
const M = ref.channels[0];
let over = 0, compared = 0;
for (let i = 100; i < n - 100; i++) {
  const o = O[i - shift];
  if (O[i - shift - 1] !== o || O[i - shift + 1] !== o) continue;   // our render holds one value over three samples
  if (M[i - 1] !== M[i] || M[i + 1] !== M[i]) continue;            // MAME's recording does too
  compared++;
  if (Math.abs(M[i] - o) > TOL) over++;
}
console.log(`[${t.label}] steady rule${shift ? ` + one-sample shift` : ''}: ${over} of ${compared} samples over ${TOL} PCM LSB`);
keepWorkDir(t.work, 'paired WAV recordings');
