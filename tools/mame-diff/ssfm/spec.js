const fs = require('node:fs'), path = require('node:path');
const { source, PARTS, NAMES } = require('./gen-diag');
const { loadEmu, romImage, writeProfileRoms, writeRoms } = require('../lib/firmware');
const { REGS } = require('../lib/regs');
const { workDir } = require('../lib/workdir');

function trace(id, { multi = false, directory = null, part = 'A', note = false } = {}) {
  const E = loadEmu(), profile = E.profiles[id];
  if (!profile?.options.ssfmPort) throw new Error('No SuperSprite FM+ option on '+id);
  const asm = E.assemble(source(part, { mpi: multi, coco3: id === 'coco3', note }),'6809');
  if (!asm.ok) throw new Error(JSON.stringify(asm.errors));
  const slots = {};
  for (const s of profile.roms) slots[s.id] = s.chip ? new Uint8Array(s.size) : romImage(asm,s.at,s.size,0x12);
  const tag = multi ? ':ext:multi:slot4:ssfm' : ':ext:ssfm';
  const work = directory || workDir(`${id}-ssfm-${part}`);
  // The phases this part writes (compare.js captures only these): the display modes, then the two screens' switches.
  // D and E write a phase but are not captured: their pictures (the sprite test, the motherboard's switch and return)
  // do not change from mode to mode, and a turn-only phase sits at 255 before the next paper says otherwise.
  const PHASES = { A: [], B: [1,2,3,4,5,6], C: [7,8,9,10,11,12], D: [], E: [14,15] };
  return { work, system: profile.mame, label: `${id} ssfm ${multi ? 'MPI' : 'native'} part ${part} (${NAMES[part]})`,
    part, phases: PHASES[part],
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
  const ok = flags.every((v)=>v==='--multi'||/^--part=[A-E]$/.test(v));
  const part = (flags.find((v)=>v.startsWith('--part='))||'--part=A').slice(7);
  if (!id || !destination || !ok) throw new Error('usage: spec.js MODEL EMPTY_DIRECTORY [--multi] [--part=A-E]');
  const directory=path.resolve(destination);
  fs.mkdirSync(directory,{recursive:true});
  if (fs.readdirSync(directory).length) throw new Error('Diagnostic destination must be empty');
  trace(id,{multi:flags.includes('--multi'),directory,part}).install();
  console.log(directory);
}
// every part, in order, with what each costs
const parts = () => PARTS;
module.exports = { trace, parts, PARTS, NAMES };
