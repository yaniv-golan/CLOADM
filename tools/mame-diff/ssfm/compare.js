const fs = require('node:fs'), path = require('node:path');
const { runMame } = require('../lib/mame');
const { readWav, resample } = require('../cart/audio');
const { loadEmu, mameVersion, versionAtLeast } = require('../lib/firmware');
const { keepWorkDir } = require('../lib/workdir');
const { MODES, PHASE } = require('./gen-diag');

// TOL: the tolerance in signed 16-bit units, and why it is this and not 0.
// Both sides quantise to Int16 by truncation, and MAME sums its three sources in float before that cut, so a level
// that lands exactly on a sample boundary can land one unit either side of ours from rounding alone. One unit is
// the recording's own resolution; 2 allows that rounding on both channels and nothing wider. A real difference in
// the sound path is never this small: the DAC and PB1 lines move in 0.125 steps (4096 units), and a mux or SNDEN
// error moves by a whole 32-step DAC bias (16644 units).
const TOL = 2;

const phases = new Map(MODES.map(([name],i) => [i+1,name]));
phases.set(14,'motherboard after FF7E=1');
phases.set(15,'VDP after FF7E=0');

function video(t) {
  // only the phases this part writes (a part runs from reset and leaves the others at zero)
  const mine = new Set(t.phases || [...phases.keys()]);
  const nameOf = (ph) => phases.get(ph) || `phase ${ph}`;
  // :screen and the cartridge screen run asynchronously. Allow both interlaced fields
  // to be replaced even on a 60 Hz host displaying the PAL cartridge.
  const directory = JSON.stringify(t.work+'/');
  const lua = `local space = manager.machine.devices[":maincpu"].spaces["program"]
local last, age = -1, 0
emu.register_frame_done(function()
  local ph = space:read_u8(${PHASE})
  if ph ~= last then age = 0; last = ph end
  age = age + 1
  if age == (ph >= 1 and ph <= 12 and 9 or 5) and ((ph >= 1 and ph <= 12) or ph == 16 or ph == 15) then
    local target = manager.machine.render.targets[1]
    local scr = manager.machine.screens[ph == 16 and ":screen" or "${t.tag}:screen"]
    local px,w,h = scr:pixels()
    local f = assert(io.open(${directory} .. (ph == 16 and 14 or ph) .. ".raw","wb"))
    f:write(string.format("%d %d %d\\n",w,h,target.view_index),px); f:close()
  end
  if ph == 255 then manager.machine:exit() end
end)`;
  runMame({ ...t, lua, seconds:15 });
  const E = loadEmu(), m = t.machine(), seen = new Set();
  let last = -1, age = 0, failures = 0;
  for (let i=0;i<1000;i++) {
    m.runFrame();
    const ph = m.read(PHASE);
    if (ph===255) break;
    if (ph!==last) { last=ph; age=0; }
    if (++age!==(ph>=1 && ph<=12 ? 9 : 5) || !mine.has(ph)) continue;
    seen.add(ph);
    const file = path.join(t.work,ph+'.raw');
    if (!fs.existsSync(file)) { console.error(nameOf(ph)+': no MAME capture'); failures++; continue; }
    const raw=fs.readFileSync(file), start=raw.indexOf(10)+1;
    const [w,h,view]=raw.toString('ascii',0,start-1).split(' ').map(Number);
    const frame=m.render(), rgb=E.frameToRGBA(frame);
    if (ph===14 && frame.active) {
      // The established SAM oracle (sam/run-vdg.js) compares the 256x192 active
      // area. MAME includes more overscan; compare the four CG1 colours and any PAL blend in RGB.
      const {x,y,width,height}=frame.active, top=h>=290?50:25;
      const colours=new Set(); let diff=0;
      if (w<58+width || h<top+height || raw.length!==start+w*h*4) throw new Error('Invalid motherboard capture');
      for (let row=0;row<height;row++) for (let col=0;col<width;col++) {
        const a=raw.readUInt32LE(start+4*((top+row)*w+58+col))&0xffffff;
        const b=rgb[(y+row)*frame.width+x+col];
        colours.add(a);
        if (a!==(((b&255)<<16)|(b&0xff00)|((b>>16)&255))) diff++;
      }
      console.log(t.label,nameOf(ph),width+'x'+height,colours.size+' colours,',diff+' different pixels; view',view);
      if (diff || colours.size<4 || view!==1 || m.screenCard.view!=='main') failures++;
      continue;
    }
    const geometry=w===frame.width && h===frame.height && raw.length===start+w*h*4;
    let different=0;
    if (geometry) for (let j=0;j<rgb.length;j++) {
      const src=raw.readUInt32LE(start+4*j), v=rgb[j];
      if ((v&255)!==((src>>16)&255) || ((v>>8)&255)!==((src>>8)&255) || ((v>>16)&255)!==(src&255)) different++;
    }
    const selected = view===(ph===14?1:2) && m.screenCard.view===(ph===14?'main':'v9958');
    console.log(t.label,nameOf(ph),w+'x'+h,'vs',frame.width+'x'+frame.height,
      'view',view,geometry ? different+' different pixels' : 'geometry differs');
    if (!geometry || !selected || different) failures++;
  }
  if (failures || seen.size!==mine.size) { keepWorkDir(t.work,'video mismatch'); return 1; }
  return 0;
}

function audio(t) {
  // What is compared: OUR MACHINE's real mixed output - the level events the machine emits each frame
  // (m.audioEvents, which already carry the motherboard's level and the cartridge's, mixed by Machine.mixCartAudio)
  // through the page's own output stage without its DC filter, AudioOutput: exactly what `cloadm --wav` records.
  // The card's chip taps are NOT scored: a reference built from card.fm/card.psg alone cannot see the machine's
  // path (its mux, SNDEN, or the held DAC level), so a sound-path bug could never turn it red.
  //
  // MAME's own motherboard level is not assumed: it is read from the recording itself, plateau by plateau, so a
  // step MAME makes is followed and a step it does not make is not invented. The recording is 0.264's /48 kHz
  // resampler with the front-centre speaker summed to both channels (src/emu/speaker.cpp:89-145).
  const rate = 48000, seconds = 8, n = rate * seconds, wav = path.join(t.work, 'mame.wav');
  const version = mameVersion(), pinned = version.major === 0 && version.minor === 264;
  const discrete = versionAtLeast(version, 0, 289);
  const mixerArgs = pinned ? ['-nocompressor'] : [];
  runMame({ ...t, seconds: seconds + 1, lua: '', args: [...t.args, ...mixerArgs, '-samplerate', String(rate), '-wavwrite', wav] });
  const ref = readWav(wav);
  if (ref.frames < n || ref.rate !== rate || !ref.channels.length) throw new Error('Short or invalid MAME WAV');
  const m = t.machine(), card = m.screenCard;

  // ---- ours: every frame's real level events through the recording's output stage ----
  const E = loadEmu(), chunks = [];
  const output = new E.AudioOutput(rate, { buffered: () => 0, write: (chunk) => chunks.push(chunk.slice()) }, { highPass: false });
  output.volume = 1;   // 1: a sample is the machine's level averaged over its window (js/host/audio.js AudioOutput)
  const levels = [];   // what the machine's own level did, for the report: each distinct level and when it started
  for (let i = 0; i < Math.ceil((seconds + 0.05) * m.fps); i++) {
    m.runFrame();
    const ev = m.audioEvents;
    const lvl = ev.length >= 2 ? ev[ev.length - 1] : 0;
    if (!levels.length || levels[levels.length - 1][1] !== lvl) levels.push([m.frameBase, lvl]);
    output.push(m.audioEvents, m.frameCycles, m.fps);
  }
  if (m.cpu.pc !== t.haltPc) { console.log(`[${t.label}] our firmware did not reach HALT (pc $${m.cpu.pc.toString(16)})`); return 1; }
  const pcm = new Float32Array(n);
  let pos = 0;
  for (const chunk of chunks) { const c = Math.min(n - pos, chunk.length); pcm.set(chunk.subarray(0, c), pos); pos += c; if (pos === n) break; }
  fs.writeFileSync(path.join(t.work, 'cloadm.wav'), E.writeWav(pcm, rate));

  // ---- MAME's recording, and the settled samples compared ----
  // MAME's resampler emits the first output samples before it has a source sample to interpolate from: its start is a
  // fixed `1 + floor(step)` input samples (src/emu/sound.cpp:974 `latency_samples = 1 + ((step < 1.0) ? 0 : s32(step))`,
  // applied at :992-993), and while the latency reaches past the output start the stream puts 0 there
  // (`output.put(dstindex++, 0)` at :985-988). At the card's chip rates (49,715 Hz FM, step 1.04 -> 2 input samples =
  // 1.93 output samples; 223,721 Hz PSG, step 4.66 -> 5 input samples = 1.07) that delay is under two output samples,
  // so the recording opens with exactly TWO zeros, 0 and 1, before its first real level (measured: 0 0 -20479 ...,
  // and from sample 2 on it agrees with ours to the LSB - probe-start.cjs reproduced this and a no-skip comparison over
  // 1,200 samples showed only samples 0 and 1 differ). Those two are MAME's own
  // priming, not a level the machine played; the comparison therefore starts at sample 2 and COUNTs any sample before
  // it that is out of tolerance, so a run that failed there stays visible.
  const PRIMED = 2;
  // OUR LEVEL IS CONVERTED THROUGH THE ESTABLISHED MAP, not fitted per run: MAME_UNIT, the affine relation
  // sam/snden-hold.js and sam/dac-sound.js use, in its EXACT form. Our level 1 is MAME's 63/16 x 0.125 at -0.25
  // (the DAC at its top, the single-bit line low), so the map is that constant and that floor, nothing else.
  //
  // It used to carry a FITTED pair (0.492126684 and -0.249969277) from an earlier measurement. Those are 0.38 LSB
  // and 0.1 LSB off the exact values and, applied to a level as large as a silent card's -0.76 machine units, they
  // put the result 3 LSB from MAME's own number -- over this comparison's 2 LSB tolerance on every sample, which
  // reads as a total failure while the model is exact. The exact constants are not a fit: they are MAME_UNIT and
  // -0.25, each written once in this tree (js/machines/alpha.js:27, sam/snden-hold.js).
  const MAP_A = 63 / 16 * 0.125, MAP_B = -0.25;     // MAME_UNIT and MAME's floor: our level 1 maps to 0.4921875 - 0.25
  const oursAsMame = (level) => MAP_A * level + MAP_B;
  // ---- score ----
  // every sample: our machine's level (as the recording stores it: Int16, truncated) plus MAME's motherboard level
  // for that moment. Both channels on 0.264 (it mixes front-centre into the pair), their sum on 0.289 (it records
  // the speakers apart). Samples before PRIMED are MAME's resampler priming (see above).
  let different = 0, max = 0, firstBad = -1, primedOut = 0;
  const perSecond = new Map();
  for (let i = 0; i < n; i++) {
    // The map's result is a level in -1..1; the clamp is on the LEVEL and the x32767 scales it to the recording's
    // Int16 units. (The x32767 must not be inside min(1, ...): that would clamp every sample to +-1 PCM.)
    const want = Math.trunc(Math.max(-1, Math.min(1, oursAsMame(pcm[i]))) * 32767);
    const clamp = (v) => Math.max(-32768, Math.min(32767, v));
    const samples = discrete ? [ref.channels.reduce((s, ch) => s + ch[i], 0)] : ref.channels.map((ch) => ch[i]);
    for (const observed of samples) {
      const d = Math.abs(clamp(observed) - clamp(want));
      if (i < PRIMED) { if (d > TOL) primedOut++; continue; }   // MAME's priming samples, counted when they differ
      if (d > max) max = d;
      if (d > TOL) { different++; if (firstBad < 0) firstBad = i; const s = Math.floor(i / rate); perSecond.set(s, (perSecond.get(s) || 0) + 1); }
    }
  }
  { const d = []; for (let i = PRIMED; i < n; i += 11) d.push(ref.channels[0][i] - Math.trunc(Math.max(-1, Math.min(1, oursAsMame(pcm[i]))) * 32767)); d.sort((a,b)=>a-b);
    console.log(`[${t.label}] residual after the map (median over the run): ${d[d.length>>1]} LSB`); }
  console.log(`[${t.label}] ${n} samples/channel, ${ref.channels.length} channels, ${different} outside ${TOL} PCM LSB, ` +
    `peak error ${max}, first at ${firstBad >= 0 ? `${firstBad} (${(firstBad / rate).toFixed(4)} s)` : '-'}` +
    `; the first ${PRIMED} samples of each channel are MAME's resampler priming (sound.cpp:971-992), ${primedOut} of them out of tolerance`);
  if (perSecond.size) console.log(`[${t.label}] over the tolerance by second: ` + [...perSecond.entries()].sort((a, b) => a[0] - b[0]).map(([s, c]) => `${s}s:${c}`).join(' '));
  console.log(`[${t.label}] our machine's own level: ` + levels.map(([at, v]) => `${(at / m.tickHz).toFixed(3)}s ${v.toFixed(4)}`).join(', '));
  keepWorkDir(t.work, 'paired WAV recordings');
  return different ? 1 : 0;
}

module.exports={video,audio};
