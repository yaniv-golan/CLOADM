// Bus-level checks against dragon_msx2.cpp, MAME 0.264, lines 89–102, 115–125 and 133–188.
const assert = require('node:assert/strict');
const E = require('./load')();
for (const model of ['dragon32','dragon64','dragon200e','coco2b']) {
  for (const port of ['native','mpi']) {
    const m = E.createMachine(model, { ssfmPort: port });
    const card = new E.SuperSpriteFM();
    const multi = port === 'mpi';
    m.insertCartridge(multi ? new E.MultiPak([null,null,null,card]) : card);
    m.reset(true);
    const base = multi ? 0xff50 : 0xff70;
    assert.equal(card.rom(), null);
    assert.equal(card.view, 'main');
    assert.equal(card.readIO(0xff40), 0);
    assert.equal(card.readIO(base+12), multi ? 0 : undefined);
    assert.equal(card.readIO(base+14), multi ? 0 : undefined);
    assert.equal(m.read(base+6), 0);
    assert.equal(m.read(base+7), 0);
    m.write(base+12, 1); m.write(base+13, 7);
    assert.equal(m.read(base+13), 7);
    assert.equal(card.writeIO((multi ? 0xff70 : 0xff50)+13, 3), false);
    m.write(base+9, 0); m.write(base+9, 64);
    m.write(base+8, 0xa5);
    m.write(base+9, 0); m.write(base+9, 0);
    assert.equal(m.read(base+8), 0xa5);
    m.write(base+14, 0xfe);
    assert.equal(card.view, 'v9958'); assert.equal(m.render().width, 544);
    m.write(base+14, 3); assert.equal(card.view, 'main');
    if (multi) {
      m.write(0xff7f, 0x30); // SCS slot 1, CTS still slot 4
      assert.equal(m.read(base+13), 0);
      m.write(base+13, 2); m.write(0xff7f, 0x33);
      assert.equal(m.read(base+13), 7);
    }
  }
}
const locked = E.createMachine('dragon64', { ssfmFirstScreen:'v9958', ssfmVideoLock:'locked' });
locked.insertCartridge(new E.SuperSpriteFM()); locked.reset(true);
locked.write(0xff7e,1);
assert.equal(locked.cartPort.view,'v9958');
assert.throws(() => E.createMachine('mc10',{ssfmPort:'native'}));
assert.throws(() => E.createMachine('dragon64',{ssfmPort:'typo'}));
// The CoCo 3 is not offered the card (its trace diverges at the field sync), so its config has no jumper and a
// command line asking for one is refused the way any model without the option is: not silently dropped.
assert.throws(() => E.createMachine('coco3',{ssfmPort:'native'}), /^Error: CoCo 3: unknown option "ssfmPort"$/);
assert.throws(() => E.createMachine('coco3',{ssfmFirstScreen:'v9958'}), /^Error: CoCo 3: unknown option "ssfmFirstScreen"$/);
{
  const s = new E.Session({ store: E.memoryStore() });
  s.switchMachine('coco3', {}, { menu: false });
  assert.equal(s.offersSsfm, false);
  assert.throws(() => s.insertSsfm(), /^Error: SuperSprite FM\+ is unavailable on this model\.$/);
  assert.throws(() => s.insertMultiPak([null, null, null, { board: 'ssfm' }]), /^Error: Multi-Pak: SuperSprite FM\+ is unavailable on this model\.$/);
}
// 0.264 v9938.cpp:174–214,707 and cococart.cpp line timer: the first
// line at one line period, NMI twelve slot clocks after the VDP's rising edge.
for (const multi of [false,true]) {
  const m = E.createMachine('dragon64',{ mameCompat:true,ssfmPort:multi?'mpi':'native' });
  const card = new E.SuperSpriteFM(), base=multi?0xff50:0xff70;
  m.insertCartridge(multi?new E.MultiPak([null,null,null,card]):card); m.reset(true);
  const edges=[], original=m.cpu.nmi.bind(m.cpu);
  m.cpu.nmi=()=>{edges.push(m.attoNow);original();};
  const reg=(i,v)=>{m.write(base+9,v);m.write(base+9,i|128);};
  reg(19,3); reg(0,16); reg(15,1);
  const start=card.clock.timeAt(m.powerOnTick());
  const line=1368n*(10n**18n/21477272n), delay=12n*(10n**18n/BigInt(Math.floor(m.slotHz)));
  const at=start+30n*line+delay;
  m.runCycles(Math.ceil(card.clock.tickOf(at))+100);
  assert.deepEqual(edges,[at], 'first line NMI and its slot delay');
  assert.equal(m.read(base+9)&1,1);
  m.runCycles(m.now()+80); assert.equal(m.interrupts.asserted('nmi'),false);
  reg(0,0); reg(1,32); reg(15,0);
  const vb=start+219n*line+delay;
  m.runCycles(Math.ceil(card.clock.tickOf(vb))+100);
  assert.deepEqual(edges,[at,vb], 'one edge while held; second, separate vblank edge');
  assert.equal(m.read(base+9)&128,128);
}
{
  const m=E.createMachine('coco2b'), card=new E.SuperSpriteFM();
  m.insertCartridge(card); m.reset(true);
  // Distinct contributions from all five outputs; exercise the actual timed
  // path with the motherboard sound mux in its reset state.
  let fm=0,ssg=0; card.fm.step=()=>{fm++;return [0.25,0.125];};
  card.psg.step=out=>{ssg++;out.set([0.0625,0.03125,0.015625]);return out;};
  const first=card.fmNext;
  const end=first+10n**15n;
  card.audioUntil(end);
  assert.equal(fm,Math.ceil(0.001*Math.floor(3579545/72)));
  assert.equal(ssg,Math.ceil(0.001*Math.floor(3579545/16)));
  // The chips' taps sum to 0.375 + 0.109375 = 0.484375 in MAME's stream units; the card has a speaker of its own
  // (speaker 'own'), so what it hands the machine's sum is that divided by MAME_UNIT (js/machines/alpha.js), the
  // ratio between MAME's stream units and the machine's own scale.
  assert.equal(m.cartLevel,0.484375/E.MAME_UNIT);
  m.ejectCartridge();assert.equal(m.cartLevel,0);
}
{
  // The declared property decides the conversion, and only a card with a speaker of its own is scaled: a card told
  // it feeds the machine's path reports its stream unchanged, so the two declarations cannot silently agree.
  const m=E.createMachine('coco2b'), card=new E.SuperSpriteFM();
  m.insertCartridge(card); m.reset(true);
  card.fmLevel=0.25; card.psgLevel=0.125;
  assert.equal(card.speaker,'own');
  assert.equal(card.speakerLevel(),0.375/E.MAME_UNIT);
  Object.defineProperty(card,'speaker',{get:()=>'machine'});
  assert.equal(card.speakerLevel(),0.375,'a machine-speaker card reports its stream unscaled');
}
{
  // 542: a jumper remembered from an earlier moment does not outlive a moment taken at the defaults. shareConfig
  // leaves a default-valued jumper out of a link, so the merge that remembers an opened moment's config must reset
  // every omitted omitDefault key first: otherwise the machine runs native and the next reload runs the old mpi.
  const store=E.memoryStore(), s=new E.Session({store});
  const at=(config)=>{ const x=new E.Session({store:E.memoryStore()}); x.switchMachine('dragon64',config,{menu:false}); return x.personMachine.snapshot(); };
  s.switchMachine('dragon64',{ssfmPort:'mpi'},{menu:false});
  assert.equal(JSON.parse(store.get('config.dragon64')||'{}').ssfmPort,'mpi','the non-default jumper is remembered');
  s.openSnapshot(at({ssfmPort:'mpi'}));          // a moment that names mpi: remembered as mpi
  assert.equal(JSON.parse(store.get('config.dragon64')).ssfmPort,'mpi');
  s.openSnapshot(at({}));                        // a moment at the defaults: its key is omitted
  assert.equal(s.personMachine.config.ssfmPort,'native');
  assert.equal(JSON.parse(store.get('config.dragon64')).ssfmPort,undefined,'the old non-default is not kept');
  const reloaded=new E.Session({store});         // what the next visit builds
  reloaded.switchMachine('dragon64',undefined,{menu:false});
  assert.equal(reloaded.personMachine.config.ssfmPort,'native','the next reload runs the moment the person opened');
}
{
  const s=new E.Session({store:E.memoryStore()});
  s.switchMachine('dragon200e',{ssfmPort:'mpi'},{menu:false});
  assert.equal(s.hasMultiPak,true);
  s.insertMultiPak([null,null,null,{board:'ssfm'}],4);
  const m=s.personMachine;
  m.write(0xff5e,0); assert.equal(s.screenChoice,'v9958');
  assert.equal(m.render().width,544);
}
{
  // One rule for ACCEPTANCE, in js/machines/config.js configMismatch, used by Machine.checkSnapshot and
  // Session.snapshotSwitch alike. The jumpers are written like every other option (a machine set away from the
  // default writes the value it holds); at their defaults they are omitted, which is a write-side policy that keeps a
  // moment's bytes, and so its openability on a page from before the card existed, exactly as it was.
  const m=E.createMachine('dragon64'), snap=m.snapshot();
  for(const key of ['ssfmPort','ssfmFirstScreen','ssfmVideoLock']) assert.equal(Object.hasOwn(snap.config,key),false);
  assert.equal(E.restoreSnapshot(snap,m.roms).config.ssfmPort,'native');
  // A machine set AWAY from a default writes the value it holds, so a file saved there names it.
  assert.equal(E.createMachine('dragon64',{ssfmPort:'mpi'}).snapshot().config.ssfmPort,'mpi');
  // Rule 7, the other direction: a file taken before the card existed has no jumper keys at all, and opens on the
  // model's power-on defaults (js/machines/config.js configMismatch), which is what the restored machine keeps.
  const older=Object.assign({},snap,{config:Object.assign({},snap.config)});
  for(const key of ['ssfmPort','ssfmFirstScreen','ssfmVideoLock']) delete older.config[key];
  assert.equal(E.restoreSnapshot(older,m.roms).config.ssfmPort,'native');
  // ... and the DISCRIMINATING case, without which the line above is vacuous: a deleted-key file must be REFUSED by a
  // machine set away from that default. If the rule that reads a missing key as the default were gone, the line above
  // would still pass (nothing refuses it at all) but this one would not -- so this is what pins the rule.
  assert.throws(()=>E.createMachine('dragon64',{ssfmPort:'mpi'}).restore(older),
    /^Error: snapshot predates the ssfmPort option \(assumed native\); this machine has ssfmPort = mpi$/);
  // A file saved on a machine away from the default NAMES the jumper; opened on a machine at the default it is
  // refused by the "file holds it" branch (configMismatch's first loop), not the missing-key one.
  const changed=E.createMachine('dragon64',{ssfmPort:'mpi'});
  assert.throws(()=>E.createMachine('dragon64').restore(changed.snapshot()),
    /^Error: snapshot needs ssfmPort = mpi \(this machine has native\)$/);
  // And the same omission in a link (Session.shareConfig), so a link stays the length it was; the reader takes the
  // missing key as this same default (the check above).
  assert.equal(changed.snapshot().config.ssfmPort,'mpi');
  assert.equal(Object.hasOwn(new E.Session({store:E.memoryStore()}).shareConfig(changed),'ssfmPort'),true);
  const plain=E.createMachine('dragon64');
  assert.equal(Object.hasOwn(new E.Session({store:E.memoryStore()}).shareConfig(plain),'ssfmPort'),false);
}
{
  const s=new E.Session({store:E.memoryStore()});
  s.switchMachine('dragon64',{}, {menu:false}); s.insertSsfm();
  const m=s.personMachine;
  assert.equal(s.screenChoice,'main');
  s.selectScreen('v9958'); assert.equal(m.render().width,544);
  m.write(0xff7e,1); assert.equal(s.screenChoice,'main');
  m.write(0xff7e,0); s.setDisplay({view:'sharp'}); assert.equal(s.screenChoice,'v9958');
  s.takeOutCartridge(); assert.equal(s.hasTwoScreens,false);
  s.switchMachine('mc10',{}, {menu:false}); assert.throws(()=>s.insertSsfm());
}
{
  const displayed=Uint32Array.of(0xff123456,0xffef8240,0xff000001);
  const frame={width:3,height:1,data:displayed};
  assert.deepEqual(E.frameToRGBA(frame),displayed);
  const indexed=E.indexedFrame(frame);
  assert.deepEqual(E.frameToRGBA(indexed),displayed);
}
console.log('all SSFM checks passed');
