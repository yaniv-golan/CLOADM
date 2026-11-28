const fs = require('node:fs'), path = require('node:path');
const { source } = require('./gen-diag');
const { loadEmu, romImage, writeProfileRoms, writeRoms } = require('../lib/firmware');
const { REGS } = require('../lib/regs');
const { workDir } = require('../lib/workdir');

function trace(id, { multi = false, directory = null } = {}) {
  const E = loadEmu(), profile = E.profiles[id];
  if (!profile?.options.ssfmPort) throw new Error('No SuperSprite FM+ option on '+id);
  const asm = E.assemble(source(multi,id==='coco3'),'6809');
  if (!asm.ok) throw new Error(JSON.stringify(asm.errors));
  const slots = {};
  for (const s of profile.roms) slots[s.id] = s.chip ? new Uint8Array(s.size) : romImage(asm,s.at,s.size,0x12);
  const tag = multi ? ':ext:multi:slot4:ssfm' : ':ext:ssfm';
  const work = directory || workDir(id+'-ssfm');
  return { work, system: profile.mame, label: id+' ssfm '+(multi?'MPI':'native'),
    args: multi ? ['-ext','multi','-ext:multi:slot4','ssfm'] : ['-ext','ssfm'],
    regs: REGS, haltPc: asm.symbols.get('HALT'), stopAtHalt: true, seconds: 12,
    tag, symbols: asm.symbols,
    install() {
      writeProfileRoms(work,profile,slots);
      const { instrumentData } = require('../../../js/chips/ym2413.js');
      writeRoms(work,'ym2413',{'ym2413_instruments.bin':instrumentData()});
      if (multi) {
        fs.mkdirSync(path.join(work,'cfg'),{recursive:true});
        fs.writeFileSync(path.join(work,'cfg',profile.mame+'.cfg'),
          '<mameconfig version="10"><system name="'+profile.mame+'"><input>'+
          '<port tag="'+tag+':CONFIG" type="CONFIG" mask="4" defvalue="0" value="4"/>'+
          '</input></system></mameconfig>');
      }
    },
    machine() {
      const m = E.createMachine(id,{mameCompat:true,ssfmPort:multi?'mpi':'native'});
      m.setRoms(slots);
      const card = new E.SuperSpriteFM();
      m.insertCartridge(multi ? new E.MultiPak([null,null,null,card]) : card);
      m.reset(true);
      return m;
    }
  };
}
// Install into an empty directory for a direct MAME invocation (see README).
if (require.main === module) {
  const [id,destination,...flags]=process.argv.slice(2);
  if (!id || !destination || flags.some(v=>v!=='--multi')) throw new Error('usage: spec.js MODEL EMPTY_DIRECTORY [--multi]');
  const directory=path.resolve(destination);
  fs.mkdirSync(directory,{recursive:true});
  if (fs.readdirSync(directory).length) throw new Error('Diagnostic destination must be empty');
  trace(id,{multi:flags.includes('--multi'),directory}).install();
  console.log(directory);
}
module.exports = { trace };
