// Run: node tests/one-impl.test.js
//
// "One implementation" (docs/development.md): a capability is implemented once, in js/session.js or a core module,
// and the command line (cli/cloadm.js), the MCP server (cli/mcp.js, js/mcp/*.js) and the page are thin adapters
// over it. A guard: the front ends may not reach the core's internals that a Session function or a shared module
// should stand in front of. Each one still reached is listed below with the move that ends it; the list may only
// shrink: a front end reaching an internal not listed fails, and so does a listed one no longer reached (take it
// off the list). The front ends: the command line, the MCP server, every page panel (js/ui) and the chat (js/claude);
// a reach is any import, re-export, import(), require or name through a namespace (Emu included).
const fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const J = JSON.stringify;

// the internals: names (as js/emu.js exports them) and modules a front end should reach through the Session
const INTERNAL_NAMES = ['formats', 'detectMedia', 'memoryDiff', 'frameHash', 'frameToRGBA', 'parseSymbols', 'readZip', 'isZip', 'identifyRoms', 'isBootable',
  'isRomPack', 'restoreRomPack', 'soundRecording', 'clipRecording', 'soundStage', 'profileText', 'cpuFamily', 'pictureDiff', 'disassemble', 'disassembleBlock'];
const INTERNAL_MODULES = ['media/detect.js', 'media/formats.js', 'media/zip.js', 'roms.js', 'asm/symbols.js', 'media/recording.js', 'profiler.js', 'cpu/cpus.js', 'video/frame.js', 'asm/disassembler.js'];

// still reached, each with the move that ends it (the audit's list; docs/development.md, "One implementation")
const PENDING = {
  'cli/cloadm.js': {
    formats: 'Session.loadFile and the tape kind check in Session.insertTape',
    detectMedia: 'Session.loadFile',
    frameToRGBA: 'the PNG encoder (js/media/png.js)',
    parseSymbols: 'Session.loadSymbols',
    soundRecording: 'Session.startRecording / stopRecording',
    clipRecording: 'Session.startRecording / stopRecording',
    soundStage: 'Session.startRecording / stopRecording',
    profileText: 'profileReport in js/profiler.js',
    cpuFamily: 'Session.runBundled',
  },
  'js/mcp/tools.js': {
    'media/detect.js': 'Session.loadFile',
    'media/formats.js': 'Session.loadFile',
    'cpu/cpus.js': 'Session.runBundled',
    'roms.js': 'Session.romStatus',
  },
  'js/mcp/local-tools.js': {
    'roms.js': 'romFilesFrom in js/roms.js',
    'media/formats.js': 'the tape kind check in Session.insertTape',
    'media/detect.js': 'the disk kind check in Session.loadFile',
    'asm/symbols.js': 'Session.loadSymbols',
    'media/recording.js': 'Session.startRecording / stopRecording',
  },
  // the page's panels
  'js/ui/assembler-panel.js': {
    'media/detect.js': 'Session.binaryFormat (the Save format and its refusal for the machine in use)',
    'media/formats.js': 'Session.saveBinary, which writes the file and refuses with SessionError',
  },
  'js/ui/claude.js': { 'cpu/cpus.js': 'the CPU family in Session.machineSummary' },
  'js/ui/files.js': { 'media/zip.js': 'Session.filesFrom (a dropped ZIP\'s files, as romFilesFrom reads them)' },
  'js/ui/library.js': { 'media/detect.js': 'Session.library\'s own entry kinds (detectMedia behind it)' },
  'js/ui/rom-panel.js': {
    'media/zip.js': 'romFilesFrom in js/roms.js',
    'media/detect.js': 'romFilesFrom in js/roms.js (what is a ROM, what opens as media)',
  },
  'js/ui/welcome.js': { 'cpu/cpus.js': 'the CPU family in Session.machineSummary' },
  // the chat's modules
  'js/claude/prompts.js': { 'cpu/cpus.js': 'the CPU family in Session.machineSummary' },
  'js/claude/readtools.js': { 'asm/disassembler.js': 'disassembleTool (the one disassembly the CLI and MCP use) moved into js/debugger.js' },
};

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
// a module specifier, from a file -> its path under js/ ('media/zip.js'), or null (a package, or outside js/)
const modOf = (file, from) => {
  if (!/^\.\.?\//.test(from)) return null;
  const rel = path.relative(path.join(ROOT, 'js'), path.resolve(path.dirname(path.join(ROOT, file)), from)).split(path.sep).join('/');
  return rel.startsWith('..') ? null : rel;
};
// the names a list takes: "a, b as c" (an import or export list) or "a, b: c, ...rest" (a destructuring) -> a, b
const namesOf = (list) => list.split(',').map((x) => x.trim().replace(/^\.\.\./, '').split(/\s+as\s+|\s*:\s*/)[0].trim()).filter(Boolean);
// What a file reaches: the internal modules it imports, re-exports or requires, and the internal names it takes from
// any module, in every form: import { a } / import a / import * as N / import N, { a } from, export { a } / export *
// from, import('...'), require('...') (with const { a } = require('...')), and, through a namespace it holds (import
// * as N, N = require('...'), the command line's Emu), N.a and const { a } = N.
function reached(file, src = read(file)) {
  const out = new Set(), spaces = new Set(['Emu']);
  const take = (from, names) => {
    const mod = modOf(file, from);
    if (mod && INTERNAL_MODULES.includes(mod)) { out.add(mod); return; }
    for (const n of names) if (INTERNAL_NAMES.includes(n)) out.add(n);
  };
  // import ... from '...' (default, namespace, named, or default with named), and a bare import '...'
  for (const [, clause, from] of src.matchAll(/^\s*import\s+([^'";]*?)\s*from\s*['"]([^'"]+)['"]/gm)) {
    const ns = clause.match(/\*\s*as\s+([A-Za-z_$][\w$]*)/), list = clause.match(/\{([^}]*)\}/);
    if (ns) spaces.add(ns[1]);
    take(from, list ? namesOf(list[1]) : []);
  }
  for (const [, from] of src.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)) take(from, []);
  // export { a } from '...' and export * (as N) from '...'
  for (const [, clause, from] of src.matchAll(/^\s*export\s+(\*(?:\s*as\s+[\w$]+)?|\{[^}]*\})\s*from\s*['"]([^'"]+)['"]/gm)) take(from, clause.startsWith('{') ? namesOf(clause.slice(1, -1)) : []);
  // import('...') and require('...'): const { a } = require('...'), N = require('...') (a namespace), or the module alone
  for (const [, lhs, from] of src.matchAll(/(?:(\{[^}]*\}|[A-Za-z_$][\w$]*)\s*=\s*(?:await\s+)?)?(?:\brequire|\bimport)\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    if (lhs && !lhs.startsWith('{')) spaces.add(lhs);
    take(from, lhs && lhs.startsWith('{') ? namesOf(lhs.slice(1, -1)) : []);
  }
  // through a namespace: N.a, and const { a } = N
  for (const N of spaces) {
    const n = N.replace(/\$/g, '\\$');
    for (const [, name] of src.matchAll(new RegExp(`\\b${n}\\.([A-Za-z_$][\\w$]*)`, 'g'))) if (INTERNAL_NAMES.includes(name)) out.add(name);
    for (const [, list] of src.matchAll(new RegExp(`\\{([^}]*)\\}\\s*=\\s*${n}\\b(?!\\s*\\.)`, 'g'))) for (const name of namesOf(list)) if (INTERNAL_NAMES.includes(name)) out.add(name);
  }
  return out;
}

const inDir = (d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith('.js')).sort().map((f) => `${d}/${f}`);
const FRONT = ['cli/cloadm.js', 'cli/mcp.js', 'cli/rom-store.js', 'cli/rom-fetch.js', 'js/mcp/tools.js', 'js/mcp/local-tools.js', 'js/mcp/skills.js', ...inDir('js/ui'), ...inDir('js/claude')];
check('the front ends checked: the command line, the MCP server, every page panel (js/ui) and the chat (js/claude)', FRONT.length > 20 && FRONT.includes('js/ui/debugger-panel.js') && FRONT.includes('js/claude/actions.js')
  && Object.keys(PENDING).every((f) => FRONT.includes(f)), J(FRONT.length));
for (const f of FRONT) {
  const got = reached(f), pending = PENDING[f] || {};
  const extra = [...got].filter((n) => !Object.hasOwn(pending, n)), stale = Object.keys(pending).filter((n) => !got.has(n));
  check(`${f}: reaches no core internal but the ones listed as still to move`, !extra.length, J(extra));
  check(`${f}: every one listed is still reached (a move that is done comes off the list)`, !stale.length, J(stale));
}
// the guard sees what it should: a front end reaching an internal is found, in each form (one probe per form, each
// alone, so one form the guard misses is a failure of its own)
{
  const probes = [
    ['tests/probe.js', "import { formats } from '../js/media/formats.js';", ['media/formats.js'], 'a module import'],
    ['tests/probe.js', "import { memoryDiff } from '../js/debugger.js';", ['memoryDiff'], 'a name import'],
    ['tests/probe.js', "import {\n  session,\n  memoryDiff as diff,\n} from '../js/debugger.js';", ['memoryDiff'], 'a name import over several lines, renamed'],
    ['tests/probe.js', 'const x = Emu.frameHash;', ['frameHash'], 'an Emu name'],
    ['js/mcp/local-tools.js', "import * as DIS from '../asm/disassembler.js';", ['asm/disassembler.js'], 'a namespace import of a module'],
    ['js/mcp/local-tools.js', "import * as E from '../emu.js';\nconst f = E.readZip;", ['readZip'], 'a name through a namespace import'],
    ['js/ui/probe.js', "import zip from '../media/zip.js';", ['media/zip.js'], 'a default import'],
    ['js/ui/probe.js', "import Z, { readZip } from '../media/zip.js';", ['media/zip.js'], 'a default import with names'],
    ['js/ui/probe.js', "import '../media/zip.js';", ['media/zip.js'], 'a bare import'],
    ['js/ui/probe.js', "export { readZip } from '../media/zip.js';", ['media/zip.js'], 'a re-export of a module'],
    ['js/ui/probe.js', "export { memoryDiff } from '../debugger.js';", ['memoryDiff'], 'a re-export of a name'],
    ['js/ui/probe.js', "export * from '../roms.js';", ['roms.js'], 'export * from'],
    ['js/ui/probe.js', "const m = await import('../media/zip.js');", ['media/zip.js'], 'a dynamic import()'],
    ['cli/probe.js', "const Z = require('../js/media/zip.js');", ['media/zip.js'], 'a require of a module'],
    ['cli/probe.js', "const { memoryDiff } = require('../js/debugger.js');", ['memoryDiff'], 'a require with destructuring'],
    ['cli/probe.js', "const D = require('../js/debugger.js');\nD.memoryDiff(a, b);", ['memoryDiff'], 'a name through a required namespace'],
    ['cli/probe.js', 'const { memoryDiff, identifyRoms } = Emu;', ['identifyRoms', 'memoryDiff'], 'destructuring from Emu'],
    ['cli/probe.js', 'let frameHash;\n({ frameHash } = Emu);', ['frameHash'], 'destructuring assigned from Emu'],
    ['cli/probe.js', 'const { memoryDiff: md, ...rest } = Emu;', ['memoryDiff'], 'destructuring from Emu, renamed, with a rest'],
  ];
  for (const [file, src, want, form] of probes) {
    const got = [...reached(file, src)].sort();
    check(`the guard finds ${form}`, J(got) === J(want), `${J(src)} -> ${J(got)}`);
  }
  // and nothing in what is not a reach: a name in a string or another namespace's member of the same name
  const none = [...reached('cli/probe.js', "const t = 'formats';\nconst y = other.memoryDiff;\nconst { memoryDiff } = other;")];
  check('the guard finds no reach in a string or another object\'s member', !none.length, J(none));
}
// each probe the review named, put into the real file, turns the guard red for that file
{
  const inFile = [
    ['js/mcp/local-tools.js', "import * as DIS from '../asm/disassembler.js';\n", 'asm/disassembler.js'],
    ['cli/cloadm.js', '\nconst { memoryDiff, identifyRoms } = Emu;\n', 'memoryDiff'],
    ['js/ui/debugger-panel.js', "import { memoryDiff, frameHash } from '../debugger.js';\n", 'frameHash'],
    ['js/claude/actions.js', "import { readZip } from '../media/zip.js';\n", 'media/zip.js'],
  ];
  for (const [file, line, name] of inFile) {
    const src = read(file), at = src.indexOf('\nimport ') + 1;
    const got = reached(file, src.slice(0, at) + line + src.slice(at)), pending = PENDING[file] || {};
    check(`${file} with ${J(line.trim())}: the guard turns red (${name} is reached and not listed)`, got.has(name) && !Object.hasOwn(pending, name), J([...got]));
  }
}
// the rule is written where contributors read it
check('docs/development.md and AGENTS.md state the rule', /One implementation/.test(read('docs/development.md')) && /implemented once, in Session or core/.test(read('AGENTS.md')));

process.exitCode = fail ? 1 : 0;
console.log(fail ? `\n${fail} FAILED` : '\nall one-impl checks passed');
