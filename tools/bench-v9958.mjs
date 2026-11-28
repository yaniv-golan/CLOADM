// Measure chip-only PAL field time. Each trial advances the ports-configured VDP through
// 313 lines (212 active), including sprite evaluation, rendering and the interlace-sized buffer.
import { performance } from 'node:perf_hooks';
import os from 'node:os';
import { V9958 } from '../js/chips/v9958.js';

const clocks = 1368*313, hz = 21477272/clocks;
console.log(process.version, process.arch, os.cpus()[0]?.model, hz.toFixed(4)+' fields/s');
function scene(mode) {
  const v = new V9958();
  const reg = (n,value) => { v.write(1,value); v.write(1,128+n); };
  function setAddress(a) { reg(14,a >> 14); v.write(1,a); v.write(1,64 | ((a >> 8) & 63)); }
  reg(0,mode === 'G4' ? 6 : 14); reg(1,67); reg(2,31); reg(9,130);
  reg(5,0xf7); reg(11,3); reg(6,62); reg(25,mode === 'YJK' ? 8 : 0);
  setAddress(0);
  for (let a = 0; a < 0x20000; a++) v.write(0,(a*157) ^ (a >> 4));
  // 32 magnified 16x16 sprites, groups of four across eight vertical bands.
  // All 32 entries are evaluated on every active line. All 32 contribute to the field.
  for (let i = 0; i < 32; i++) {
    setAddress(0x1fa00+4*i);
    for (const value of [Math.floor(i/4)*26,10+55*(i%4),4*(i%8),0]) v.write(0,value);
    setAddress(0x1f800+16*i);
    for (let y = 0; y < 16; y++) v.write(0,1+(i+y)%15);
  }
  // R#6=62 starts at 0x1f000, separate from the attribute and colour tables.
  setAddress(0x1f000);
  for (let i=0; i<256; i++) v.write(0,0xdb);
  v.step(262*1368); // latch PAL
  return v;
}
for (const name of ['G4','G7','YJK']) {
  const v = scene(name);
  for (let i=0; i<100; i++) v.step(clocks);
  const samples = [];
  for (let i=0; i<500; i++) {
    const start = performance.now(); v.step(clocks); samples.push(performance.now()-start);
  }
  const avg = samples.reduce((a,b) => a+b,0)/samples.length;
  samples.sort((a,b) => a-b);
  console.log(name, 'mean',avg.toFixed(3),'ms, p50',samples[249].toFixed(3),
    'ms, p95',samples[474].toFixed(3),'ms,', (avg*hz).toFixed(2),'ms/emulated second');
}
