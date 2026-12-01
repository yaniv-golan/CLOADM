// Run each behavioural substitution in a private, disposable copy. A syntax/import failure
// or a killed process is not a killed mutant: the unit suite must fail an assertion.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const project = fileURLToPath(new URL('../',import.meta.url)), work = fs.mkdtempSync(path.join(os.tmpdir(),'v9958-mutants-'));
const core = 'v9958', video = 'v9958-video', sprite = 'v9958-sprites', engine = 'v9958-command';
const changes = [
  ['read-ahead',core,'return old;','return this.ahead;'],
  ['page carry',core,'!this.address && (this.r[0] & 12)','!this.address'],
  ['read bank',core,'(this.r[14] << 14) + this.address','this.address'],
  ['interleave',video,'((a & 1) << 16) | (a >>> 1)','a'],
  ['held indirect index',core,'if (!(this.r[17] & 128))','if (true)'],
  ['self-indirect write',core,'if (index !== 17)','if (true)'],
  ['palette half-latch',core,'if (n === 15) this.paletteByte','if (n === 16) this.paletteByte'],
  ['palette green',core,'rgb3((b >> 4) & 7,value & 7,b & 7)','rgb3((b >> 4) & 7,0,b & 7)'],
  ['absent expansion',core,'this.r[45] & 64 ? 255','this.r[45] & 64 ? 0'],
  ['T1 double dots',video,'if (!wide) row[out++]','if (false) row[out++]'],
  ['T2 pitch',video,'wide ? 80 : 40','wide ? 40 : 80'],
  ['T2 blink',video,'wide && v.blink &&','wide && false &&'],
  ['multicolour blocks',video,'bit < 4 : pattern','bit < 3 : pattern'],
  ['G1 colours',video,'ch >> 3)];','ch)];'],
  ['G2 tile bands',video,'ch + ((sy & 192) << 2)','ch'],
  ['G3 mode selection',video,'case G2: case G3: tileLine','case G2: tileLine'],
  ['G4 nibbles',video,'sx & 1 ? c & 15 : c >> 4','sx & 1 ? c >> 4 : c & 15'],
  ['G5 packed bits',video,'6-2*(x & 3)','2*(x & 3)'],
  ['G5 alternating border',video,'row[x+1] = b;', 'row[x+1] = a;'],
  ['G6 stripes',video,'(x & ~7)+1','(x & ~7)'],
  ['G7 direct colour',video,'(c >> 2) & 7, c >> 5','c >> 5, (c >> 2) & 7'],
  ['YJK signed chroma',video,'gun5(y+j)','gun5(y-j)'],
  ['YAE palette override',video,'(b & 8) ? pens','(b & 4) ? pens'],
  ['MSK',video,'r[25] & 2 ? 8 : fine','false ? 8 : fine'],
  ['SP2',video,'two && (sx & 256)','false && (sx & 256)'],
  ['vertical scroll',video,'(y+r[23]) & ((r[2]', 'y & ((r[2]'],
  ['display adjust',video,'2*(8 + adjust(r[18] & 15))','16'],
  ['field weaving',core,'const weave = this.r[9] & 8','const weave = 0'],
  ['alternate page',video,'(!(r[9] & 4) || (v.s[2] & 2))','true'],
  ['PAL field length',core,'this.r[9] & 2 ? 313 : 262','this.r[9] & 2 ? 312 : 262'],
  ['line clocks',core,'LINE_CLOCKS = 1368','LINE_CLOCKS = 1367'],
  ['VBLANK enable',core,'(this.r[1] & 32) &&','(this.r[0] & 32) &&'],
  ['FH acknowledge',core,'if (n === 1) this.s[1] &= 254','if (n === 1) this.s[1] |= 1'],
  ['HR sampling',core,'this.randomBit() & 1','0'],
  ['VDP identity',core,'this.s[1] = 4','this.s[1] = 0'],
  ['saved scanline phase',core,"'line','phase'","'line'"],
  ['saved palette byte',core,"'control','paletteByte'","'control'"],
  ['mode 1 overflow',sprite,'simple ? 4 : 8','simple ? 5 : 8'],
  ['mode 1 zoomed transparent second dot',sprite,'zoom === 2 && (i & 1) ? SHOW : HIT','zoom === 2 && (i & 1) ? HIT : HIT'],
  ['full sprite line index',sprite,'Math.min(index,31)','index'],
  ['LMCM terminal row',engine,'!(last && code === LMCM)','!(last && (code === LMCM && false))'],
  ['SRCH MXD bank',engine,'c.xRead,c.sy,c.destExtra) === c.colour','c.xRead,c.sy,c.sourceExtra) === c.colour'],
  ['YMMM ignores NX',engine,'const sharedX = code === YMMM;','const sharedX = false;'],
  ['mode 2 overflow',sprite,'simple ? 4 : 8','simple ? 4 : 9'],
  ['collision',sprite,'if (flags & HIT) v.s[0] |= 32','if (false) v.s[0] |= 32'],
  ['early clock',sprite,'colour & 128 ? 32 : 0','colour & 128 ? 31 : 0'],
  ['CC OR',sprite,'if (mix) flags |= ink','if (mix) flags |= 0'],
  ['IC inhibits',sprite,'!(colour & 96)','!(colour & 64)'],
  ['16-dot pattern',sprite,'v.physical(shape+16)','v.physical(shape+8)'],
  ['magnification',sprite,'zoom = 1+(r[1] & 1)','zoom = 1'],
  ['POINT',engine,'point(v,c,c.sx,c.sy,c.sourceExtra)','point(v,c,c.sx+1,c.sy,c.sourceExtra)'],
  ['PSET',engine,'plot(v,c,c.dx,c.dy,c.colour)','plot(v,c,c.dx+1,c.dy,c.colour)'],
  ['SRCH',engine,'equal !== c.unequal','equal === c.unequal'],
  ['LINE',engine,'c.lineError -= c.ny','c.lineError -= 0'],
  ['LMMV',engine,'case LMMV: plot(v,c,c.xWrite,c.dy,c.colour)','case LMMV: plot(v,c,c.xWrite,c.dy,0)'],
  ['LMMM',engine,'case LMMM: plot(v,c,c.xWrite,c.dy,point(v,c,c.xRead','case LMMM: plot(v,c,c.xWrite,c.dy,point(v,c,c.xRead+1'],
  ['LMCM',engine,'case LMCM: v.s[7] = v.r[44] = point(v,c,c.xRead','case LMCM: v.s[7] = v.r[44] = point(v,c,c.xRead+1'],
  ['LMMC',engine,'plot(v,c,c.xWrite,c.dy,v.r[44])','plot(v,c,c.xWrite,c.dy,c.colour)'],
  ['HMMV',engine,'? v.r[44] : c.colour','? v.r[44] : 0'],
  ['HMMM',engine,'c.code === HMMM || c.code === YMMM','false || c.code === YMMM'],
  ['YMMM',engine,'shared ? c.xWrite : c.xRead','c.xRead'],
  ['HMMC',engine,'c.code === HMMC ? v.r[44]','c.code === HMMC ? c.colour'],
  ['XOR',engine,'val=dst ^ src','val=dst | src'],
  ['transparent zero',engine,'if ((op & 8) && !src) return','if (false) return'],
  ['TR back pressure',engine,'if (!(v.s[2] & 128))','if (true)'],
  ['command credit',engine,'13662 + Math.min','13000 + Math.min'],
  ['mode-switch abort',core,'old !== this.mode','old === this.mode'],
  ['PAL operation cost',engine,'v.r[9] & 2 ? 3 : 0','0'],
  ['CPU display bandwidth',engine,'v.r[1] & 64 ? (v.r[8] & 2 ? 2 : 1) : 0','0'],
  ['source-edge clipping',engine,'end = !!(c.xRead & c.width)','end = false'],
  ['vertical underflow',engine,'(writes && c.dy === -1)','false'],
  ['mode 2 left-edge clipping',sprite,'if (!simple && start < 0) continue','if (false) continue'],
  ['CC priority closure',sprite,'if (flags & BASE) flags |= CLOSED','if (flags & BASE) flags |= 0'],
  ['per-line sprite ink',sprite,'(index & colourMask)*16+line','(index & colourMask)*16'],
  ['in-flight snapshot',core,"'command','credit'","'credit'"],
];

const run = () => spawnSync(process.execPath,['tests/v9958.test.js'],{cwd:work,encoding:'utf8',timeout:60000});
try {
  const files = ['js/package.json','js/util.js','js/video/frame.js','tests/v9958.test.js',
    ...[core,video,sprite,engine].map(n => 'js/chips/'+n+'.js')];
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(work,f)),{recursive:true});
    fs.copyFileSync(path.join(project,f),path.join(work,f));
  }
  const base = run();
  if (base.status !== 0 || !base.stdout.includes('all V9958 checks passed')) throw Error('original failed: '+base.stderr);
  let killed = 0; const bad = [];
  for (const [name,unit,before,after] of changes) {
    const p = path.join(work,'js/chips',unit+'.js'), src = fs.readFileSync(p,'utf8');
    if (!src.includes(before)) throw Error('missing mutation site: '+name);
    fs.writeFileSync(p,src.replace(before,after));
    const r = run(), caught = r.status === 1 && /AssertionError/.test(r.stderr);
    fs.writeFileSync(p,src);
    // A killed-by-timeout result is not a killed mutant: report it as such, separately.
    const timedOut = !caught && (r.signal === 'SIGTERM' || r.error?.code === 'ETIMEDOUT');
    console.log((caught ? 'killed' : timedOut ? 'TIMED OUT' : 'SURVIVED/ERROR')+'  '+name);
    if (caught) killed++; else {
      bad.push(name+(timedOut ? ' (timeout)' : ''));
      if (r.stderr) console.error(r.stderr.slice(0,350));
    }
  }
  console.log(killed+'/'+changes.length+' mutants killed');
  if (bad.length) console.log('not killed: '+bad.join(', '));
  if (killed !== changes.length) process.exitCode = 1;
} finally { fs.rmSync(work,{recursive:true,force:true}); }
