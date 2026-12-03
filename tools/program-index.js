#!/usr/bin/env node
// The programs index: js/program-index.js, WRITTEN from the program cards (every examples/**/*.json: a link card with a
// catalog, js/media/link.js "program cards"), never by hand. The page's Programs list, the command line's and the MCP
// server's lists of the programs CLOADM brings, and the Session's lookups by a frozen id (a link's or a snapshot's
// program, the welcome menu's events) all read it; loading a program always goes BY PATH, through its card.
// tools/build-examples.js runs this after building the examples; tests/program-index.test.js fails when the committed
// module is not what this writes from the cards as they are.
//   node tools/program-index.js           write js/program-index.js (and bring sw.js's file list up to date)
//   node tools/program-index.js --check   exit 1 when js/program-index.js is not what the cards make
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = 'js/program-index.js';

// every .json under examples/, as a path from the root with '/' separators, sorted
function cardPaths(root = ROOT) {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(rel);
      else if (e.name.endsWith('.json')) out.push(rel);
    }
  };
  walk('examples');
  return out.sort();
}

// a card's path -> its index entry. Each card is checked as the Session reads it (cardVariant, on every model a
// variant names or the card's own machine), so a card the Session would refuse never reaches the index.
function entryOf(root, rel, L) {
  const json = JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
  const dir = rel.slice(0, rel.lastIndexOf('/'));
  const c = json.catalog || {};
  const files = (open) => {
    if (!open || !open.start || !Array.isArray(open.start.files)) throw new Error(`${rel}: not a program card: it opens no files`);
    return open.start.files.map((f) => Object.assign({ name: f.data, put: f.put }, f.put === 'drive' ? { drive: f.drive } : {}));
  };
  const { profiles } = L.profilesModule;
  // (the card's own keys and catalog first, as the Session reads them)
  try { if (!json.variants) L.cardVariant(json, {}); } catch (e) { throw new Error(`${rel}: ${e.message}`); }
  let builds;
  if (json.variants) {
    builds = json.variants.map((v) => Object.assign({ when: v.when }, v.needs ? { needs: v.needs } : {}, { files: files(v.open) }));
  } else {
    builds = [{ machine: json.machine, config: json.config, files: files(json.open) }];
  }
  // (through the loader, so the index never holds what it would refuse: a first machine each build names)
  for (const b of builds) {
    const machine = b.machine || (b.when.machines ? b.when.machines[0] : Object.keys(profiles).find((id) => L.variantMatches(b.when, id, (b.when.cpus || [profiles[id].options.cpu.default])[0])));
    const cpu = b.when && b.when.cpus ? b.when.cpus.find((x) => profiles[machine].options.cpu.values.includes(x)) : undefined;
    try { L.cardVariant(json, { machine, config: cpu ? { cpu } : {} }); } catch (e) { throw new Error(`${rel}: ${e.message}`); }
  }
  // what a build needs is a RAM option of every model it runs on that could have less: the page's one-click switch
  // (Session.switchForProgram) sets that option, so a need no such model offers (24K on a CoCo of 4/16/32/64K) is refused
  for (const b of builds) {
    const need = (b.needs || c.needs || {}).ram;
    if (need === undefined) continue;
    for (const [id, p] of Object.entries(profiles)) {
      const on = b.machine ? b.machine === id : p.options.cpu.values.some((cpu) => L.variantMatches(b.when, id, cpu));
      if (!on) continue;
      const rams = p.options.ram.values;
      if (!rams.some((r) => r >= need)) throw new Error(`${rel}: it needs ${need}K RAM, more than the ${p.name} has (${rams.map((r) => `${r}K`).join(', ')})`);
      if (rams.some((r) => r < need) && !rams.includes(need)) throw new Error(`${rel}: it needs ${need}K RAM, which is not a RAM option of the ${p.name} (${rams.map((r) => `${r}K`).join(', ')})`);
    }
  }
  const about = json.about || {};
  const out = { path: rel, dir, id: c.id || null, title: about.title || rel.slice(dir.length + 1, -5), line: c.line || null, description: about.description || null,
    menu: c.menu === true, shareable: c.shareable !== false, order: Number.isInteger(c.order) ? c.order : null, runs: c.runs || null, firmware: json.firmware, needs: c.needs || null, controls: c.controls || null, builds };
  return out;
}

// the order the lists show: by catalog.order (a card without one after those with one), then by title (case left out),
// then by path
function indexOf(root = ROOT, L) {
  const list = cardPaths(root).map((rel) => entryOf(root, rel, L));
  const ids = new Map();
  for (const e of list) {
    if (!e.id) continue;
    if (ids.has(e.id)) throw new Error(`two cards have the id "${e.id}": ${ids.get(e.id)} and ${e.path}`);
    ids.set(e.id, e.path);
  }
  const key = (e) => [e.order === null ? 1000 : e.order, e.title.toLowerCase(), e.path];
  return list.sort((a, b) => { const x = key(a), y = key(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return 0; });
}

function moduleText(index) {
  return `// MADE BY tools/program-index.js FROM THE PROGRAM CARDS (examples/**/*.json): don't edit it, run that tool
// (tools/build-examples.js does). The programs CLOADM brings, as their cards say: what the Programs list, the command
// line and the MCP server list, and the cards the frozen ids name (a link's or a snapshot's program, the welcome menu's
// events). A program is loaded BY PATH, through its card (Session.runProgram); this index is only what is there.
// Each entry: path (the card, from the site's root), dir (its folder: the files are in it), id, title, line,
// description, menu, shareable, order, runs, firmware, needs, controls (the card's catalog and about), builds (its variants:
// { when, needs?, files: [{ name, put, drive? }] }, or { machine, config, files } for a card of one machine).
const freeze = (v) => { if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v); } return v; };
export const PROGRAM_INDEX = freeze([
${index.map((e) => `  ${JSON.stringify(e)}`).join(',\n')},
]);
`;
}

async function load() {
  const L = await import('../js/media/link.js');
  const profilesModule = await import('../js/machines/profiles.js');
  return Object.assign({}, L, { profilesModule });
}

async function build(root = ROOT) { return moduleText(indexOf(root, await load())); }

async function write(root = ROOT) {
  const index = indexOf(root, await load()), text = moduleText(index), file = path.join(root, OUT);
  const was = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  if (was !== text) fs.writeFileSync(file, text);
  return { changed: was !== text, count: index.length };
}

module.exports = { cardPaths, build, write, OUT };

if (require.main === module) {
  (async () => {
    if (process.argv.includes('--check')) {
      const ok = fs.readFileSync(path.join(ROOT, OUT), 'utf8') === await build();
      console.log(ok ? `${OUT}: up to date` : `${OUT}: NOT what the cards make: run node tools/program-index.js`);
      process.exitCode = ok ? 0 : 1;
      return;
    }
    const { changed } = await write();
    console.log(changed ? `${OUT}: written from the cards` : `${OUT}: already up to date`);
    const { syncSw } = require('./pwa-files.js');
    const r = syncSw(ROOT);
    console.log(r.changed ? `sw.js: file list updated (${r.count} files)` : `sw.js: file list already up to date (${r.count} files)`);
  })().catch((e) => { console.error(e.message); process.exitCode = 1; });
}
