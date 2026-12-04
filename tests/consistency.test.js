// Small mismatches between what the code does and what the docs, comments and messages say, each held to one answer:
//  * ?demo=1 and ?demo=social are settings (the tour), so a link with one gets no "setting CLOADM can't use", and the
//    warm-up hears of the tour from the parsed link;
//  * the 6551 ACIA: the docs name every model the profiles give the chip with its RS-232 port (the Dragon 64, 200,
//    200-E, Tano and 64 Plus), and say the Alpha has the chip with no port;
//  * the Dragon Alpha has two drives (fdc.js fits 2), and js/machines/alpha.js and docs/machines.md say so;
//  * the CP-400 disk ROM is stored only (no controller takes it), and docs/roms.md says so, and which ROM it uses instead;
//  * the help page lists the command box's commands, group by group, in the box's order (js/ui/command-box.js).
// Run: node tests/consistency.test.js
const fs = require('fs'), path = require('path');
const Emu = require('./load')();

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const J = JSON.stringify;
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

(async () => {
  // ---------------- ?demo=1 ----------------
  const { parseUrlConfig } = await import('../js/config.js');
  for (const [q, mode] of [['?demo=1', 'loop'], ['?demo=social', 'social']]) {
    const c = parseUrlConfig(q);
    check(`${q}: the tour (${mode}), and no "setting CLOADM can't use"`, c.demo === mode && c.errors.length === 0, J(c));
  }
  check('?demo=0: not a tour, said so; nothing plays', parseUrlConfig('?demo=0').demo === null && J(parseUrlConfig('?demo=0').errors) === J(["demo=0 isn't a tour CLOADM has (1, social)"]), J(parseUrlConfig('?demo=0').errors));
  check('...while a parameter nobody reads is still reported', /frob: not a CLOADM setting/.test(parseUrlConfig('?frob=1').errors.join()), J(parseUrlConfig('?frob=1').errors));
  check('...and js/ui/main.js tells the warm-up of the tour from the parsed link (both modes, not only demo=1)', /demo: !!link\.demo/.test(read('js/ui/main.js')) && !/get\('demo'\)/.test(read('js/ui/main.js')));

  // ---------------- the 6551 ACIA ----------------
  const SHORT = { dragon64: '64', dragon200: '200', dragon200e: '200-E', tanodr64: 'Tano', d64plus: '64 Plus' };
  const withPort = Object.values(Emu.profiles).filter((p) => p.acia && p.rs232).map((p) => p.id);
  const chipOnly = Object.values(Emu.profiles).filter((p) => p.acia && !p.rs232).map((p) => p.id);
  check('the profiles give the 6551 with its port to the Dragon 64, 200, 200-E, Tano and 64 Plus, and the chip alone to the Alpha',
    J(withPort.slice().sort()) === J(Object.keys(SHORT).sort()) && J(chipOnly) === J(['dgnalpha']), J({ withPort, chipOnly }));
  const list = `${withPort.map((id) => SHORT[id]).slice(0, -1).join(', ')} and ${SHORT[withPort[withPort.length - 1]]}`;   // "64, 200, 200-E, Tano and 64 Plus"
  const places = [['docs/machines.md', `Dragon ${list}: the 6551 ACIA`], ['docs/automation.md', `6551 ACIA** (Dragon ${list} at`], ['docs/automation.md', `the 6551 of the Dragon ${list};`],
    ['docs/using.md', `the 6551 ACIA (Dragon ${list})`], ['README.md', `the 6551 (Dragon ${list})`]];
  for (const [f, words] of places) check(`${f} names every model with the 6551 and its port: "${words}"`, read(f).includes(words));
  const stale = ['README.md', 'docs/using.md', 'docs/machines.md', 'docs/automation.md'].filter((f) => /Dragon 64, 200 and Tano|the Dragon 64's 6551/.test(read(f)));
  check('no doc lists three of them ("Dragon 64, 200 and Tano", "the Dragon 64\'s 6551")', stale.length === 0, stale.join(', '));
  check('docs/automation.md says the Alpha has the chip but no port', /the Dragon Alpha has the chip but no port/.test(read('docs/automation.md'))
    && /\| `dgnalpha` \|[^\n]*\| chip only, no port \|/.test(read('docs/automation.md')));
  // the automation table's 6551 column agrees with the profiles, row by row
  const rows = [...read('docs/automation.md').matchAll(/^\| ((?:`[a-z0-9]+`(?:, )?)+) \| [^|]* \| [^|]* \| [^|]* \| ([^|]*) \|/gm)];
  const wrong = [];
  for (const [, ids, col] of rows) for (const id of ids.match(/[a-z0-9]+/g)) {
    const p = Emu.profiles[id];
    if (!p) continue;
    const want = p.acia && p.rs232 ? 'yes, with its port' : p.acia ? 'chip only, no port' : 'no';
    if (col.trim() !== want) wrong.push(`${id}: "${col.trim()}", want "${want}"`);
  }
  check('docs/automation.md\'s model table: the 6551 column is what the profiles give every model', rows.length >= 10 && wrong.length === 0, wrong.join('; '));

  // ---------------- the Alpha's drives ----------------
  const alpha = Emu.createMachine('dgnalpha');
  check('the Alpha\'s disk interface fits two drives', alpha.fdc && alpha.fdc.fitted === 2, alpha.fdc && alpha.fdc.fitted);
  check('js/machines/alpha.js and docs/machines.md say two drives, not four', /WD2797 at 1 MHz with two 3\.5" drives/.test(read('js/machines/alpha.js')) && !/four 3\.5"/.test(read('js/machines/alpha.js'))
    && /built-in WD2797 with two 3\.5" drives/.test(read('docs/machines.md')));

  // ---------------- the CP-400 disk ROM ----------------
  const fdcSource = read('js/machines/fdc.js');
  const used = Object.values(Emu.cartridgeRoms).filter((c) => c.controller), stored = Object.values(Emu.cartridgeRoms).filter((c) => !c.controller);
  check('every disk cartridge ROM with a controller names a board fdc.js has', used.length === 3 && used.every((c) => new RegExp(`\\b${c.controller}: \\{`).test(fdcSource)), J(used.map((c) => c.controller)));
  check('the CP-400 disk ROM is the one stored only (no controller takes it), and the CP-400 is a CoCo (it takes RS-DOS)', J(stored.map((c) => c.id)) === J(['cp400dsk']) && Emu.profiles.cp400.lineage === 'coco');
  const roms = read('docs/roms.md');
  check('docs/roms.md says the CP-400 disk ROM is only stored, and no longer that the model does not exist', /The CP-400 disk ROM is\s+only stored/.test(roms) && !/until that model exists/.test(roms));
  check('docs/roms.md names the ROM the CP-400 takes disks with: the CoCo Disk BASIC cartridge\'s own (disk11.rom, or disk10/disk12)',
    /through the CoCo's Disk BASIC \(RS-DOS\)\s+cartridge, with its own Disk BASIC ROM \(disk11\.rom, or disk10\/disk12\)\./.test(roms) && Emu.cartridgeRoms.rsdos.roms[0].files.includes('disk11.rom')
      && ['disk10.rom', 'disk12.rom'].every((a) => Emu.cartridgeRoms.rsdos.roms[0].aliases.includes(a)), J(Emu.cartridgeRoms.rsdos.roms[0]));
  check('profiles.js no longer says the disk cartridges will add their sockets (three already work)', !/which will add their sockets/.test(read('js/machines/profiles.js')));

  // ---------------- the help page's command lists ----------------
  const { COMMANDS, GROUPS } = await import('../js/ui/command-box.js');
  const help = read('help/index.html');
  const section = help.slice(help.indexOf('<h2 id="commands">'), help.indexOf('<h3>Shortcuts</h3>'));
  const listed = {};
  for (const [, group, items] of section.matchAll(/<h3>([^<]+)<\/h3>\s*<ul>([\s\S]*?)<\/ul>/g)) {
    // an item's words in brackets say more about it ("Switch machine… (and, when you type a model's name, …)")
    listed[group] = [...items.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(([, t]) => t.replace(/\s+\(.*\)$/s, '').trim());
  }
  const want = Object.fromEntries(GROUPS.map((g) => [g, COMMANDS.filter((c) => c[4] === g).map((c) => c[0])]));
  check('help/index.html lists the groups of the command box, in its order', J(Object.keys(listed)) === J(GROUPS), J(Object.keys(listed)));
  for (const g of GROUPS) check(`help/index.html's ${g} commands are the command box's, in its order`, J(listed[g]) === J(want[g]), J({ help: listed[g], box: want[g] }));

  console.log(`\n${n - fail}/${n} passed`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL', e.stack); process.exitCode = 1; });
