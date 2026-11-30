// Run: node tests/one-impl.test.js
//
// "One implementation" (docs/development.md): a capability is implemented once, in js/session.js or a core module,
// and the command line (cli/cloadm.js), the MCP server (cli/mcp.js, js/mcp/*.js) and the page are thin adapters
// over it. A guard: the front ends may not reach the core's internals that a Session function or a shared module
// should stand in front of. Each one still reached is listed below with the move that ends it; the list may only
// shrink: a front end reaching an internal not listed fails, and so does a listed one no longer reached (take it
// off the list).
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
    memoryDiff: 'Session.saveRam / diffRam',
    frameHash: 'Session.picture',
    frameToRGBA: 'Session.picture; the PNG encoder',
    parseSymbols: 'Session.loadSymbols',
    readZip: 'romFilesFrom in js/roms.js',
    isZip: 'romFilesFrom in js/roms.js',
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
    frameHash: 'Session.picture',
  },
  'js/mcp/local-tools.js': {
    'roms.js': 'romFilesFrom in js/roms.js',
    'media/zip.js': 'romFilesFrom in js/roms.js',
    'media/formats.js': 'the tape kind check in Session.insertTape',
    'asm/symbols.js': 'Session.loadSymbols',
    'media/recording.js': 'Session.startRecording / stopRecording',
    memoryDiff: 'Session.saveRam / diffRam',
  },
};

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
// what a file reaches: for the command line, the Emu.* names it uses; for a module, the internal modules it imports
// and the internal names it imports from any module
function reached(file, src = read(file)) {
  const out = new Set();
  for (const [, n] of src.matchAll(/\bEmu\.([A-Za-z_$][\w$]*)/g)) if (INTERNAL_NAMES.includes(n)) out.add(n);
  for (const [, names, from] of src.matchAll(/^import\s*\{([^}]*)\}\s*from\s*'([^']+)'/gm)) {
    const mod = path.relative(path.join(ROOT, 'js'), path.resolve(path.dirname(path.join(ROOT, file)), from)).split(path.sep).join('/');
    if (INTERNAL_MODULES.includes(mod)) out.add(mod);
    else for (const n of names.split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) if (INTERNAL_NAMES.includes(n)) out.add(n);
  }
  return out;
}

const FRONT = ['cli/cloadm.js', 'cli/mcp.js', 'cli/rom-store.js', 'cli/rom-fetch.js', 'js/mcp/tools.js', 'js/mcp/local-tools.js', 'js/mcp/skills.js'];
for (const f of FRONT) {
  const got = reached(f), pending = PENDING[f] || {};
  const extra = [...got].filter((n) => !Object.hasOwn(pending, n)), stale = Object.keys(pending).filter((n) => !got.has(n));
  check(`${f}: reaches no core internal but the ones listed as still to move`, !extra.length, J(extra));
  check(`${f}: every one listed is still reached (a move that is done comes off the list)`, !stale.length, J(stale));
}
// the guard sees what it should: a front end reaching an internal is found (each kind of reach)
{
  const probe = "import { formats } from '../js/media/formats.js';\nimport { memoryDiff } from '../js/debugger.js';\nconst x = Emu.frameHash;\n";
  const got = [...reached('tests/probe.js', probe)].sort();
  check('the guard finds a module import, a name import and an Emu name', J(got) === J(['frameHash', 'media/formats.js', 'memoryDiff']), J(got));
}
// the rule is written where contributors read it
check('docs/development.md and AGENTS.md state the rule', /One implementation/.test(read('docs/development.md')) && /implemented once, in Session or core/.test(read('AGENTS.md')));

process.exitCode = fail ? 1 : 0;
console.log(fail ? `\n${fail} FAILED` : '\nall one-impl checks passed');
