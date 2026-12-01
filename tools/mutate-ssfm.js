// Re-run the new checks after a single behavioural change in an isolated copy.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'), dir=fs.mkdtempSync(path.join(os.tmpdir(),'ssfm-mutants-'));
const device='js/machines/ssfm.js', firmware='tools/mame-diff/ssfm/gen-diag.js';
const unit=['tests/ssfm.test.js'], state=['tests/state-carts.test.js'];
const diag=['tests/regress.test.js','--only','ssfm dragon64 native'];
const cases=[
  ['MPI decode',device,'? 0xff56 : 0xff76','? 0xff76 : 0xff76',unit],
  ['J5 lock',device,'if (!this.locked) this.view','if (true) this.view',unit],
  ['scanline period',device,'1368n * VDP_TICK','1367n * VDP_TICK',unit],
  ['NMI wire',device,"this.lines.set('nmi', level)","this.lines.set('nmi', false)",unit],
  ['rhythm mix',device,'out[0] + out[1];','out[0];',unit],
  ['SSG channel C',device,'out[0] + out[1] + out[2]','out[0] + out[1]',unit],
  ['screen selection','js/machines/machine.js',"card?.view === 'v9958'","card?.view === 'main'",unit],
  ['snapshot palette latch',device,'card.vdp.loadState(s.vdp);','card.vdp.loadState(s.vdp); card.vdp.paletteByte = -1;',state],
  ['firmware second bank',firmware,'[1,0x10000,0x5a]','[1,0x10000,0x59]',diag],
  ['firmware logical op',firmware,'reg(46,0x50|logic)','reg(46,0x50)',diag]
];
if(process.argv.includes('--browser')) cases.push(['page screen selector','js/ui/display-panel.js',
  'session.selectScreen(e.target.value)',"session.selectScreen('v9958')",['tools/browser-check.js','--only','ssfm']]);
try {
  const list=cp.execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
  for(const name of list) {
    const dest=path.join(dir,name); fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.copyFileSync(path.join(root,name),dest);
  }
  const run=args=>cp.spawnSync(process.execPath,args,{cwd:dir,encoding:'utf8',timeout:150000,maxBuffer:32<<20});
  const tested=new Set();
  for(const [label,file,from,to,args] of cases) {
    if(!tested.has(args.join(' '))) {
      const clean=run(args);
      if(clean.status!==0) throw new Error('Baseline failed: '+args.join(' ')+'\n'+(clean.stdout+clean.stderr).slice(-1000));
      tested.add(args.join(' '));
    }
    const target=path.join(dir,file), original=fs.readFileSync(target,'utf8');
    if(original.split(from).length!==2) throw new Error('Mutation site is not unique: '+label);
    fs.writeFileSync(target,original.replace(from,to));
    const result=run(args);
    fs.writeFileSync(target,original);
    const output=result.stdout+result.stderr;
    if(result.status!==1 || !/AssertionError|^FAIL /m.test(output)) throw new Error('No failing assertion for '+label+'\n'+output.slice(-600));
    console.log('killed '+label);
  }
  console.log(cases.length+' mutants killed');
} finally { fs.rmSync(dir,{recursive:true,force:true}); }
