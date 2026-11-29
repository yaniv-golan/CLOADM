// The CPU's observable results. A missing device can run to HALT; these bytes
// distinguish it from a working card, using independent inputs from gen-diag.
const { trace, parts, NAMES } = require('./spec');
function outcome(t) {
  const m = t.machine(), card = m.screenCard;
  const screens = new Set(), edges = [];
  let instructions = 0, atHalt;
  m.cpu.trace = cpu => {
    if (atHalt !== undefined) return;
    if (cpu.pc === t.haltPc) atHalt = cpu.totalCycles;
    else instructions++;
    if (cpu.pc === t.symbols.get('NMI')) edges.push(cpu.totalCycles);
  };
  for (let f=0;f<1000 && atHalt === undefined;f++) {
    m.runFrame();
    const phase = m.read(0x600);
    if (phase >= 1 && phase <= 12) screens.add(phase);
  }
  // CoCo 3 CPU RAM is banked, so capture the log through the address map.
  const r = new Uint8Array(0x750);
  for (let a=0x600;a<r.length;a++) r[a]=m.read(a);
  return { reached: atHalt !== undefined, instructions, cycles: atHalt,
    banks: Array.from(r.slice(0x610,0x615)), ports: Array.from(r.slice(0x615,0x618)),
    sprites:Array.from(r.slice(0x621,0x623)), vertical:r[0x628], horizontal:r[0x629],
    commands:Array.from(r.slice(0x634,0x640)), logic:Array.from(r.slice(0x660,0x66d)),
    commandBytes:Array.from(r.slice(0x674,0x680)), logicalTransfers:Array.from(r.slice(0x700,0x750)),
    transfer:Array.from(r.slice(0x650,0x658)), edges, modes:screens.size, view:card.view };
}
function verify(r) {
  const assert=require('node:assert/strict');
  assert.ok(r.reached,'HALT'); assert.equal(r.modes,12); assert.equal(r.view,'v9958');
  assert.deepEqual(r.banks,[0xa5,0x5a,0x39,0x36,0xc9]); assert.deepEqual(r.ports,[0,0,0]);
  // Overflow number and collision; the independently latched vertical flag may also be set.
  assert.deepEqual(r.sprites.map(s=>s&0x7f),[0x64,0x68]);
  assert.ok(r.vertical>1 && r.horizontal>1); assert.equal(r.vertical+r.horizontal,r.edges.length);
  assert.ok(r.commands.every(s=>(s&1)===0),'all commands finished');
  assert.deepEqual(r.transfer,[3,6,9,4,8,0,8,1],'LMCM source pixels, two rows');
  assert.deepEqual(r.commandBytes,[0xa7,0x57,0xa7,0x57,0x55,0x36,0xa7,0x51,5,0x36,0xa7,5]);
  const apply=(dst,src,fn)=>{
    if ((fn&8) && src===0) return dst;
    return [src,dst&src,dst|src,dst^src,15^src][fn&7];
  };
  const functions=[0,1,2,3,4,8,9,10,11,12];
  for(const fn of functions) assert.equal(r.logic[fn],(apply(10,5,fn)<<4)|7);
  const want=[];
  for(const cmd of [7,8,9,11]) for(const fn of functions) for(const zero of [false,true]) {
    const hi=zero?0:cmd===9?3:5, lo=zero?0:cmd===9?6:5;
    want.push((apply(10,hi,fn)<<4) | (cmd===7?7:apply(7,lo,fn)));
  }
  assert.deepEqual(r.logicalTransfers,want,'LINE, LMMV, LMMM and LMMC logical results');
}
// Every part, in order (each runs from reset, so a single run's results are only one part's). verifyParts() checks the
// fields each part records, through the same verify() the one-run comparison used, rearranged.
const all = (id, opts = {}) => parts().map((part) => Object.assign({ part, name: NAMES[part] }, outcome(trace(id, { ...opts, part }))));
function verifyParts(rs) {
  const assert = require('node:assert/strict');
  for (const r of rs) assert.ok(r.reached, `part ${r.part} (${r.name}) reached HALT`);
  const by = Object.fromEntries(rs.map((r) => [r.part, r]));
  assert.equal(by.B.modes + by.C.modes, 12, 'twelve display modes between parts B and C');
  // the parts' fields where the old single run had them all: one object, checked by the same verify()
  verify({ reached: true, modes: 12, view: by.E.view,
    banks: by.A.banks, ports: by.A.ports, sprites: by.D.sprites, vertical: by.D.vertical, horizontal: by.D.horizontal,
    edges: by.D.edges, commands: by.D.commands, logic: by.D.logic, commandBytes: by.D.commandBytes,
    logicalTransfers: by.D.logicalTransfers, transfer: by.D.transfer });
}
if(require.main === module) console.log(JSON.stringify(all(process.argv[2] || 'dragon64',{multi:process.argv.includes('--multi')}),null,2));
module.exports = { outcome, verify, all, verifyParts };
