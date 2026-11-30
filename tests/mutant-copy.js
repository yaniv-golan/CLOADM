// Mutants of the CLI and of the ES modules for tests: a copy of a source file with one text replaced, written to a
// temporary folder, its relative requires and imports pointed back at the repository, so it runs as the original
// would. -> the copy's path, or null when the text to replace is not in the source (a test then says so).
//   mutantCli(dir, from, to)               cli/cloadm.js, run as `node <path> ...`
//   mutantModule(dir, 'js/mcp/tools.js', from, to)   an ES module, for `await import(pathToFileURL(path))`
//
// Every copy is PARSED before it is returned: a mutant that does not parse dies of a SyntaxError, and a test that
// counts any failure as "the mutant was caught" would then pass while proving nothing. A copy that does not parse
// throws here instead, so a crash can never stand in for a caught mutant.
const fs = require('fs'), path = require('path'), url = require('url'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
let k = 0;
// Write the copy, check that Node parses it (`node --check`: it reads a .mjs as a module, and a .js by its own module
// detection, which vm.Script cannot do for a module's import/export), then remove it and throw if it does not.
function writeParsed(file, text) {
  fs.writeFileSync(file, text);
  const r = cp.spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (r.status !== 0) {
    fs.rmSync(file, { force: true });
    const why = (r.stderr || '').split('\n').filter((l) => l && !l.startsWith('    at ')).slice(0, 3).join(' | ');
    throw new Error(`mutant-copy: ${file} does not parse, so its mutant would fail with a SyntaxError rather than ` +
      `being caught by a check: ${why}`);
  }
}
function mutantCli(dir, from, to) {
  const src = fs.readFileSync(path.join(ROOT, 'cli', 'cloadm.js'), 'utf8');
  if (!src.includes(from)) return null;
  const file = path.join(dir, `cloadm-mutant-${k++}.js`);
  // the rewritten require uses the SAME quote as the original ('…' and "…" both stay matched: they used to come out
  // as require("…') because the path was spliced in with JSON.stringify and its own closing quote dropped)
  const out = src.replace(from, to)
    .replace("const ROOT = path.join(__dirname, '..');", `const ROOT = ${JSON.stringify(ROOT)};`)
    .replace(/\brequire\((['"])(\.\.?\/[^'"]+)\1\)/g, (_, q, rel) => `require(${q}${path.join(ROOT, 'cli', rel)}${q})`);
  writeParsed(file, out);
  return file;
}
function mutantModule(dir, rel, from, to) {
  const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  if (!src.includes(from)) return null;
  const file = path.join(dir, `mutant-${k++}.mjs`), base = path.dirname(path.join(ROOT, rel));
  const out = src.replace(from, to).replace(/(from|import)\s*'(\.\.?\/[^']+)'/g, (_, w, f) => `${w} '${url.pathToFileURL(path.join(base, f)).href}'`);
  writeParsed(file, out);
  return file;
}
module.exports = { mutantCli, mutantModule };
