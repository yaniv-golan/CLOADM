// Run: node tests/program-card.test.js
//
// Program cards (js/media/link.js cardFromJson, sidecarPath, mergeSetup): a program's own .json is a link card, used
// as a sidecar (demo.bin -> demo.json), as a descriptor (liza.json picks the file for the machine in use), and packed
// into a share link. Checked here, with the expected answers written out:
//  * variants: the first whose `when` holds the machine in use is taken (by machine, lineage or CPU, the CPU from the
//    config given or the model's default); none -> refused, naming the machine; the link made is that one variant
//    on that machine, its hints the card's with the variant's over them, and never the catalog;
//  * a card without variants (a sidecar) is a link card plus catalog;
//  * every way a card can be wrong: unknown keys, an empty or malformed `when`, a missing file, catalog values;
//  * sidecarPath and mergeSetup (explicit > .json > detection).
const fs = require('fs'), path = require('path');
const Emu = require('./load')();
const L = require('../js/media/link.js');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const rejects = async (p) => { try { await p; return null; } catch (e) { return e; } };
const clone = (v) => JSON.parse(JSON.stringify(v));
const canon = (v) => (Array.isArray(v) ? `[${v.map(canon).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${k}:${canon(v[k])}`).join(',')}}` : JSON.stringify(v));
const BIN = (n) => Uint8Array.from([0x55, 0x02, 0x30, 0x00, 0x00, n, 0x30, 0x00, 0xAA, ...Array(n).fill(0x12)]);   // a DragonDOS binary header and n bytes
const resolver = (files) => (name) => { if (!Object.hasOwn(files, name)) throw new Error('no such file'); return files[name]; };
const FILES = { 'six.bin': BIN(6), 'three.bin': BIN(3), 'mc.bin': BIN(10), 'al.bin': BIN(11) };
const start = (file) => ({ start: { program: null, files: [{ name: file, type: 'bin', data: file, put: 'memory' }], dos: null, cart: null, steps: [], type: null, build: null } });
const CARD = {
  v: 1, about: { title: 'Demo', description: 'A demo of our own.' }, catalog: { menu: true, shareable: true }, firmware: 'builtin',
  hints: { input: { keys: 'translated' }, fastLoad: true },
  variants: [
    { when: { cpus: ['6309'] }, open: start('three.bin'), hints: { input: { stick: 'left', keys: 'positional' }, fastLoad: false } },
    { when: { lineages: ['dragon', 'coco'] }, open: start('six.bin'), hints: { input: { stick: 'right' } } },
    { when: { machines: ['mc10'] }, config: { ram: 20 }, open: start('mc.bin') },
    { when: { machines: ['alice'], cpus: ['6803'] }, config: { ram: 20 }, open: start('al.bin') },
  ],
};

(async () => {
  const mut = (f) => { const c = clone(CARD); f(c); return c; };
  // ---- variants, by the machine in use ----
  for (const [machine, config, variant, file, stick] of [
    ['dragon64', {}, 1, 'six.bin', 'right'], ['dragon64', { cpu: '6309' }, 0, 'three.bin', 'left'], ['coco3', { cpu: '6309' }, 0, 'three.bin', 'left'],
    ['coco', {}, 1, 'six.bin', 'right'], ['dgnalpha', {}, 1, 'six.bin', 'right'], ['mc10', {}, 2, 'mc.bin', null], ['alice', {}, 3, 'al.bin', null]]) {
    const r = await L.cardFromJson(clone(CARD), resolver(FILES), { machine, config });
    const f = r.link.open.start.files[0];
    check(`${machine}${config.cpu ? ` with the ${config.cpu}` : ''}: variant ${variant + 1}, ${file}`, r.variant === variant && r.link.machine === machine && f.name === file
      && Buffer.from(f.data).equals(Buffer.from(FILES[file])), `${r.variant} ${f.name}`);
    const own = variant === 0;   // the 6309 variant's hints override the card's keys and fastLoad
    const want = { input: Object.assign({ keys: own ? 'positional' : 'translated' }, stick ? { stick } : {}), fastLoad: !own };
    check(`${machine}: the card's hints with the variant's over them (${stick ? `stick ${stick}` : 'no stick: no port'}, keys ${want.input.keys}, fastLoad ${want.fastLoad})`, canon(r.link.hints) === canon(want), JSON.stringify(r.link.hints));
    check(`${machine}: the link carries the CPU it was chosen for (${config.cpu || 'the default: no cpu key'})`, r.link.config.cpu === config.cpu
      && (await L.decodeLink(await L.encodeLink(r.link))).config.cpu === config.cpu, JSON.stringify(r.link.config));
    check(`${machine}: the link has the card's about and firmware, no catalog and no variants, and packs`, r.link.about.title === 'Demo' && r.link.firmware === 'builtin'
      && !('catalog' in r.link) && !('variants' in r.link) && (await L.encodeLink(r.link))[0] === 6);
  }
  {
    const r = await L.cardFromJson(JSON.stringify(CARD), resolver(FILES), { machine: 'mc10' });
    check('the catalog comes back apart from the link; the card is the one variant (config ram 20)', JSON.stringify(r.catalog) === '{"menu":true,"shareable":true}'
      && JSON.stringify(r.card.config) === '{"ram":20}' && r.card.open.start.files[0].data === 'mc.bin' && !('variants' in r.card) && !('catalog' in r.card));
    const packed = await L.decodeLink(await L.encodeLink(r.link));
    check('a link made from a variant opens to that variant on that machine', packed.machine === 'mc10' && packed.config.ram === 20 && packed.open.start.files[0].name === 'mc.bin');
  }
  const noVariant = await rejects(L.cardFromJson(clone(Object.assign({}, CARD, { variants: CARD.variants.slice(2) })), resolver(FILES), { machine: 'dragon64' }));
  check('no variant for the machine: refused, naming it', noVariant instanceof L.LinkError && noVariant.reason === 'invalid' && /no version for the Dragon 64/.test(noVariant.message), noVariant && noVariant.message);
  for (const [machine, cpu] of [['coco2b', '6309'], ['mc10', '6809'], ['dragon32', '6309'], ['coco3', '6803']]) {
    const e = await rejects(L.cardFromJson(clone(CARD), resolver(FILES), { machine, config: { cpu } }));
    check(`a CPU the model doesn't offer (${machine} with the ${cpu}): refused, naming what it takes`, e instanceof L.LinkError && e.reason === 'invalid' && e.detail === 'cpu' && /has no/.test(e.message), e && e.message);
  }
  const explicit6809 = await L.cardFromJson(clone(CARD), resolver(FILES), { machine: 'coco3', config: { cpu: '6809' } });
  check('the model\'s default CPU given explicitly: variant 2, and no cpu key in the link', explicit6809.variant === 1 && !('cpu' in explicit6809.link.config));
  const otherCpu = await rejects(L.cardFromJson(mut((c) => { c.variants[0].config = { cpu: '6809' }; }), resolver(FILES), { machine: 'coco3', config: { cpu: '6309' } }));
  check('a variant whose own config names another CPU than the one it matched: refused', otherCpu instanceof L.LinkError && /another CPU/.test(otherCpu.detail), otherCpu && otherCpu.detail);
  // a variant's null clears the card's key, and no null reaches the link
  {
    const c = mut((x) => { x.variants[1].hints = { input: null }; });
    const r = await L.cardFromJson(c, resolver(FILES), { machine: 'dragon64' });
    check('a variant\'s hints { input: null } remove the card\'s input hint; the link holds no null', canon(r.link.hints) === canon({ fastLoad: true }) && !/null/.test(JSON.stringify(r.link.hints)), JSON.stringify(r.link.hints));
    const all = await L.cardFromJson(mut((x) => { x.variants[1].hints = { input: null, fastLoad: null }; }), resolver(FILES), { machine: 'dragon64' });
    check('a variant clearing every hint: the link has no hints key', !('hints' in all.link), JSON.stringify(all.link.hints));
  }
  const noMachine = await rejects(L.cardFromJson(clone(CARD), resolver(FILES)));
  check('a card with variants and no machine in use: refused', noMachine instanceof L.LinkError && /needs the machine in use/.test(noMachine.detail), noMachine && noMachine.detail);

  // ---- a sidecar: one machine, no variants ----
  {
    const side = { v: 1, machine: 'dragon64', config: { ram: 64 }, firmware: 'builtin', catalog: { shareable: false }, about: { title: 'Six' }, open: start('six.bin') };
    const r = await L.cardFromJson(side, resolver(FILES), { machine: 'coco3' });
    check('a sidecar card: its own machine (not the one in use), its catalog apart, its link packs', r.link.machine === 'dragon64' && r.variant === null && r.catalog.shareable === false
      && !('catalog' in r.link) && !('catalog' in r.card) && (await L.encodeLink(r.link)) instanceof Uint8Array);
    const noCatalog = clone(side); delete noCatalog.catalog;
    const plain = await L.cardFromJson(noCatalog, resolver(FILES));
    check('a card without a catalog: catalog {}', JSON.stringify(plain.catalog) === '{}');
  }

  // ---- what is refused ----
  const bad = async (what, card, opts = { machine: 'dragon64' }, files = FILES) => {
    const e = await rejects(L.cardFromJson(card, resolver(files), opts));
    check(`refused: ${what}`, e instanceof L.LinkError && e.reason === 'invalid', e ? e.detail || e.message : 'it was taken');
  };
  await bad('not JSON', '{"v":1,');
  await bad('not an object', '[1]');
  await bad('an unknown key beside the variants', mut((c) => { c.load = 'x.bin'; }));
  await bad('machine beside the variants', mut((c) => { c.machine = 'dragon64'; }));
  await bad('open beside the variants', mut((c) => { c.open = start('six.bin'); }));
  await bad('variants empty', mut((c) => { c.variants = []; }));
  await bad('an unknown key in a variant', mut((c) => { c.variants[1].note = 'x'; }));
  await bad('a variant without when', mut((c) => { delete c.variants[1].when; }));
  await bad('an empty when', mut((c) => { c.variants[1].when = {}; }));
  await bad('an unknown key in when', mut((c) => { c.variants[1].when.ram = [64]; }));
  await bad('when.machines naming a machine CLOADM lacks', mut((c) => { c.variants[2].when.machines = ['zx81']; }));
  await bad('when.cpus of a CPU CLOADM lacks', mut((c) => { c.variants[0].when.cpus = ['z80']; }));
  await bad('when.lineages empty', mut((c) => { c.variants[1].when.lineages = []; }));
  await bad('a variant whose open is a moment', mut((c) => { c.variants[1].open = { moment: {} }; }));
  await bad('a variant with no firmware, nor the card', mut((c) => { delete c.firmware; }));
  await bad('a variant\'s config the machine doesn\'t take (ram 20 on a Dragon 64)', mut((c) => { c.variants[1].config = { ram: 20 }; }));
  await bad('catalog with an unknown key', mut((c) => { c.catalog.hidden = true; }));
  await bad('catalog.menu not true or false', mut((c) => { c.catalog.menu = 'yes'; }));
  await bad('a file it names isn\'t there', clone(CARD), { machine: 'dragon64' }, { 'three.bin': BIN(3) });
  await bad('a file\'s bytes that are not bytes', clone(CARD), { machine: 'dragon64' }, { 'six.bin': 'text' });
  await bad('steps on the built-in firmware (Run starts it)', mut((c) => { c.variants[1].open.start.steps = ['EXEC']; }));
  await bad('a stick hint that reaches a machine without a joystick port (the MC-10)', mut((c) => { c.hints.input.stick = 'right'; }), { machine: 'mc10' });
  await bad('a description of 281 characters', mut((c) => { c.about.description = 'd'.repeat(281); }));
  const newer = await rejects(L.cardFromJson(mut((c) => { c.v = 2; c.later = 1; }), resolver(FILES), { machine: 'dragon64' }));
  check('a card of version 2: made by a newer CLOADM', newer instanceof L.LinkError && newer.reason === 'newer', newer && newer.message);
  const resolverThrows = await rejects(L.cardFromJson(clone(CARD), () => Promise.reject(new Error('io')), { machine: 'dragon64' }));
  check('a resolver that fails: refused as a missing file', resolverThrows instanceof L.LinkError && /isn't there/.test(resolverThrows.message));
  check('an async resolver is awaited', (await L.cardFromJson(clone(CARD), async (n) => FILES[n], { machine: 'coco' })).variant === 1);

  // ---- sidecarPath ----
  for (const [from, to] of [['demo.bin', 'demo.json'], ['games/DEMO.BIN', 'games/DEMO.json'], ['a.b/demo', 'a.b/demo.json'], ['a\\b\\x.cas', 'a\\b\\x.json'], ['.bin', '.bin.json'], ['dir.v2/prog.tar.bin', 'dir.v2/prog.tar.json']]) {
    check(`sidecarPath(${JSON.stringify(from)}) = ${JSON.stringify(to)}`, L.sidecarPath(from) === to, L.sidecarPath(from));
  }

  // ---- mergeSetup: explicit > .json > detection ----
  {
    const explicit = { machine: 'coco3', config: { ram: 512 }, steps: undefined };
    const json = { machine: 'dragon64', config: { cpu: '6309', ram: 64 }, steps: ['CLOADM', 'EXEC'], hints: { input: { stick: 'right' } } };
    const detected = { machine: 'dragon32', config: { hires: 'none', ram: 32 }, steps: ['CLOAD', 'RUN'], dos: null, hints: { input: { fire: true }, fastLoad: true } };
    const m = L.mergeSetup(explicit, json, detected);
    check('mergeSetup: each key from the highest layer that gives it, objects merged key by key, lists whole', canon(m) === canon({
      machine: 'coco3', config: { ram: 512, cpu: '6309', hires: 'none' }, steps: ['CLOADM', 'EXEC'], hints: { input: { stick: 'right', fire: true }, fastLoad: true }, dos: null }), JSON.stringify(m));
    check('mergeSetup: null is given (it clears), undefined is not', JSON.stringify(L.mergeSetup({ dos: null, cart: undefined }, { dos: 'rsdos', cart: { board: 'auto' } })) === JSON.stringify({ dos: null, cart: { board: 'auto' } }));
    check('mergeSetup: a whole value in a higher layer hides lower objects; bytes are whole values', JSON.stringify(L.mergeSetup({ hints: null }, { hints: { fastLoad: true } })) === '{"hints":null}'
      && L.mergeSetup({ data: Uint8Array.of(1) }, { data: Uint8Array.of(2) }).data[0] === 1);
    check('mergeSetup: the layers are not changed', JSON.stringify(json.config) === '{"cpu":"6309","ram":64}' && JSON.stringify(detected.hints) === '{"input":{"fire":true},"fastLoad":true}');
    check('mergeSetup: no layers given, or only missing ones', L.mergeSetup() === undefined && L.mergeSetup(undefined, null) === undefined && JSON.stringify(L.mergeSetup({}, { a: 1 })) === '{"a":1}');
  }

  // the golden program card's builds are LIZA's own card's (examples/liza.json, which the Session runs): the same
  // variants, the same files; the card adds only its catalog's newer flags and the 6803 builds' needs
  {
    const golden = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/cards/liza.json'), 'utf8'));
    const own = JSON.parse(fs.readFileSync(path.join(__dirname, '../examples/liza.json'), 'utf8'));
    const strip = (c) => c.variants.map((v) => ({ when: v.when, config: v.config, open: v.open }));
    check('the golden card\'s LIZA builds are examples/liza.json\'s', JSON.stringify(strip(golden)) === JSON.stringify(strip(own)) && JSON.stringify(golden.about) === JSON.stringify(own.about)
      && golden.firmware === own.firmware && JSON.stringify(golden.hints) === JSON.stringify(own.hints)
      && own.catalog.menu === golden.catalog.menu && own.catalog.shareable === golden.catalog.shareable);
  }

  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL the suite threw:', e.stack); process.exitCode = 1; });
