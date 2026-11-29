const fs = require('node:fs'), path = require('node:path');
const { runMame } = require('../lib/mame');
const { readWav, resample } = require('../cart/audio');
const { loadEmu, mameVersion, versionAtLeast } = require('../lib/firmware');
const { keepWorkDir } = require('../lib/workdir');
const { MODES, PHASE } = require('./gen-diag');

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
  // MAME's diagnostic recording uses its /48 kHz resampler, distinct from the
  // page's box-filtered output. Capture each live chip on its own stream grid.
  const rate=48000, seconds=8, n=rate*seconds, wav=path.join(t.work,'mame.wav');
  const version=mameVersion(), pinned=version.major===0 && version.minor===264;
  const mixerArgs=pinned ? ['-nocompressor'] : [];
  runMame({ ...t, seconds:seconds+1, lua:'', args:[...t.args,...mixerArgs,'-samplerate',String(rate),'-wavwrite',wav] });
  const ref=readWav(wav);
  if (ref.frames<n || ref.rate!==rate || !ref.channels.length) throw new Error('Short or invalid MAME WAV');
  const m=t.machine(), card=m.screenCard;
  function observe(chip,width) {
    const values=[], original=chip.step;
    chip.step=function(...args) {
      const v=original.apply(this,args);
      let sum=0; for (let i=0;i<width;i++) sum=Math.fround(sum+v[i]);
      values.push(sum); return v;
    };
    return values;
  }
  const fm=observe(card.fm,2), psg=observe(card.psg,3);
  const E=loadEmu(), chunks=[];
  const output=new E.AudioOutput(rate,{buffered:()=>0,write:chunk=>chunks.push(chunk.slice())},{highPass:false});
  output.volume=1;
  for(let i=0;i<Math.ceil((seconds+.05)*m.fps);i++) {
    m.runFrame(); output.push(m.audioEvents,m.frameCycles,m.fps);
  }
  const pcm=new Float32Array(n);
  let pos=0;
  for(const chunk of chunks) {
    const count=Math.min(n-pos,chunk.length);
    pcm.set(chunk.subarray(0,count),pos); pos+=count;
    if(pos===n) break;
  }
  fs.writeFileSync(path.join(t.work,'cloadm.wav'),E.writeWav(pcm,rate));
  const stream=(chip,values) => resample(i=>values[i]??0,chip.sampleRate(3579545),n,null,rate);
  const a=stream(card.fm,fm), b=stream(card.psg,psg);
  const discrete = versionAtLeast(version,0,289);
  // The motherboard DAC and one-bit output each supply -1 at 0.125 gain.
  // Their 192 kHz streams also have startup latency in the pinned mixer.
  const motherboard=pinned ? resample(()=>-.25,192000,n,null,rate) : null;
  let different=0,max=0,active=0;
  for(let i=0;i<n;i++) {
    const level=i ? Math.fround((motherboard ? motherboard[i-1] : -.25)+Math.fround(a[i-1]+b[i-1])) : 0;
    const want=Math.trunc(Math.fround(Math.max(-1,Math.min(1,level))*32767));
    if (i>rate && a[i]!==a[i-1]) active++;
    // 0.289's recorder separates the motherboard and cartridge speakers.
    // The 0.264 recorder instead mixes front-centre to both stereo channels
    // (src/emu/speaker.cpp:89–145). Compare the sum in the former case.
    const samples=discrete ? [ref.channels.reduce((sum,ch)=>sum+ch[i],0)] : ref.channels.map(ch=>ch[i]);
    for(const observed of samples) {
      const delta=Math.abs(Math.max(-32768,Math.min(32767,observed))-want);
      max=Math.max(max,delta); if(delta>2) different++;
    }
  }
  console.log(t.label,n,'samples/channel,',ref.channels.length,'channels,',different,'outside 2 PCM LSB, peak error',max,'changing FM samples',active);
  keepWorkDir(t.work,'paired WAV recordings');
  if (different || !active) return 1;
  return 0;
}
module.exports={video,audio};
