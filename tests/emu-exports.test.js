// js/emu.js re-exports its modules with `export * from`. When two of them export the same name, JavaScript drops the
// name from both without a word (it is ambiguous, so it is simply absent from Emu), which is how config.js's
// LINK_FILE_MAX (the 64 MB download limit) once vanished beside link.js's per-type object of the same name. This test
// makes such a clash red: every name each star-exported module exports is on Emu, and is the module's own value.
// Run: node tests/emu-exports.test.js
const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..');

// the star exports of a module's source (comments stripped, so a commented-out line does not count)
const starsOf = (src) => [...src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').matchAll(/^\s*export\s*\*\s*from\s*['"]([^'"]+)['"]/gm)].map((m) => m[1]);
// the names a module's source exports itself (export const/function/class/let, export { a, b as c }): an explicit
// export in emu.js wins over a star export of the same name, by the language's rule, and is not a clash
const ownNamesOf = (src) => {
  const s = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const names = new Set();
  for (const m of s.matchAll(/^\s*export\s+(?:async\s+)?(?:const|let|var|function\*?|class)\s+([A-Za-z_$][\w$]*)/gm)) names.add(m[1]);
  for (const m of s.matchAll(/^\s*export\s*\{([^}]*)\}/gm)) for (const part of m[1].split(',')) { const p = part.trim(); if (p) names.add(p.split(/\s+as\s+/).pop().trim()); }
  return names;
};

(async () => {
  const emuPath = path.join(ROOT, 'js/emu.js');
  const Emu = await import(pathToFileURL(emuPath).href);
  const src = fs.readFileSync(emuPath, 'utf8');
  const stars = starsOf(src), own = ownNamesOf(src);
  check('js/emu.js has star exports to check', stars.length > 20, `${stars.length}`);

  const missing = [], differ = [];
  const owners = new Map();
  for (const rel of stars) {
    const mod = await import(pathToFileURL(path.join(ROOT, 'js', rel)).href);
    for (const k of Object.keys(mod)) {
      if (k === 'default') continue;
      (owners.get(k) || owners.set(k, []).get(k)).push({ rel, v: mod[k] });
      if (own.has(k)) continue;
      if (!(k in Emu)) missing.push(`${k} (${rel})`);
      else if (Emu[k] !== mod[k]) differ.push(`${k} (${rel})`);
    }
  }
  // one binding re-exported by two modules is not a clash (session.js passes on errors.js's SessionError): two
  // different values under one name are
  const clashes = [...owners].filter(([k, mods]) => !own.has(k) && mods.some((m) => m.v !== mods[0].v)).map(([k, mods]) => `${k}: ${mods.map((m) => m.rel).join(', ')}`);
  check('every name a star-exported module exports is on Emu (no two of them export one name)', missing.length === 0, missing.join('; '));
  check('each such name on Emu is that module\'s own value', differ.length === 0, differ.join('; '));
  check('no two star-exported modules export different things under one name', clashes.length === 0, clashes.join('; '));

  // the test itself: a source with two modules exporting one name is found (a clash that drops the name)
  {
    const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'emu-exports-'));
    fs.writeFileSync(path.join(tmp, 'a.mjs'), 'export const X = 1; export const A = 2;\n');
    fs.writeFileSync(path.join(tmp, 'b.mjs'), 'export const X = 3;\n');
    fs.writeFileSync(path.join(tmp, 'top.mjs'), "export * from './a.mjs';\nexport * from './b.mjs';\n");
    const top = await import(pathToFileURL(path.join(tmp, 'top.mjs')).href);
    check('the clash this guards against: a name two star exports share is silently absent', !('X' in top) && top.A === 2);
    check('the source scan finds both star exports, and not a commented-out one', starsOf("export * from './a.js';\n// export * from './c.js';\nexport * from \"./b.js\";").join() === './a.js,./b.js');
    check('an explicit export in the source is recognised as its own (it wins over a star export)', [...ownNamesOf("export { P, Q as R } from './p.js';\nexport const S = 1;\nexport function T() {}")].sort().join() === 'P,R,S,T');
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  console.log(`\n${n - fail}/${n} passed`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log(`FAIL ${e.stack}`); process.exitCode = 1; });
