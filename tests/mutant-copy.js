// Mutants of the CLI and of the ES modules for tests: a copy of a source file with one text replaced, written to a
// temporary folder, its relative requires and imports pointed back at the repository, so it runs as the original
// would. -> the copy's path, or null when the text to replace is not in the source (a test then says so).
//   mutantCli(dir, from, to)               cli/cloadm.js, run as `node <path> ...`
//   mutantModule(dir, 'js/mcp/tools.js', from, to)   an ES module, for `await import(pathToFileURL(path))`
const fs = require('fs'), path = require('path'), url = require('url');
const ROOT = path.join(__dirname, '..');
let k = 0;
function mutantCli(dir, from, to) {
  const src = fs.readFileSync(path.join(ROOT, 'cli', 'cloadm.js'), 'utf8');
  if (!src.includes(from)) return null;
  const file = path.join(dir, `cloadm-mutant-${k++}.js`);
  fs.writeFileSync(file, src.replace(from, to).replace("const ROOT = path.join(__dirname, '..');", `const ROOT = ${JSON.stringify(ROOT)};`)
    .replace(/require\('\.\.\/js\//g, `require(${JSON.stringify(ROOT + '/js/').slice(0, -1)}`).replace(/require\('\.\//g, `require(${JSON.stringify(ROOT + '/cli/').slice(0, -1)}`));
  return file;
}
function mutantModule(dir, rel, from, to) {
  const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  if (!src.includes(from)) return null;
  const file = path.join(dir, `mutant-${k++}.mjs`), base = path.dirname(path.join(ROOT, rel));
  fs.writeFileSync(file, src.replace(from, to).replace(/(from|import)\s*'(\.\.?\/[^']+)'/g, (_, w, f) => `${w} '${url.pathToFileURL(path.join(base, f)).href}'`));
  return file;
}
module.exports = { mutantCli, mutantModule };
