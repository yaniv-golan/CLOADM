// Every flag and every error code of cli/cloadm.js is documented, in --help, in --describe and in docs/automation.md,
// so that the interface and its documentation cannot drift apart again. The flags are read from the CLI's own tables
// (STEPS, MODE_FLAGS, ASSEMBLE_FLAGS, SERVER_FLAGS, ERROR_CODES), and the parsers are held to those tables too: each
// flag in a table is accepted, so a table entry cannot document a flag that does not exist, and a flag the parser takes
// beyond them is refused with a message naming exactly the table's flags. Also: no --help row lets its flag column run
// into its text, and docs/game-development.md does not claim what the assembler does not do (choose a file format
// itself, or read IF symbols from the build).
// Run: node tests/cli-help.test.js
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const cli = require('../cli/cloadm.js');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'cli', 'cloadm.js');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-cli-help-'));
const run = (args) => spawnSync(process.execPath, [CLI, ...args], { cwd: ROOT, encoding: 'utf8' });
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const help = run(['--help']);
check('--help exits 0', help.status === 0, help.stderr);
const text = help.stdout;
const described = JSON.parse(run(['--describe']).stdout);
const automation = fs.readFileSync(path.join(ROOT, 'docs', 'automation.md'), 'utf8');
const mcpDoc = fs.readFileSync(path.join(ROOT, 'docs', 'mcp.md'), 'utf8');
// where each kind of flag is documented: the servers' options in docs/mcp.md, the rest in docs/automation.md (the modes
// --mcp and --serve in either)
const docFor = { step: [['docs/automation.md', automation]], assemble: [['docs/automation.md', automation]],
  mode: [['docs/automation.md', automation], ['docs/mcp.md', mcpDoc]], server: [['docs/mcp.md', mcpDoc]] };

// ---- every flag: in --help (as a row of its own), in --describe, in docs/automation.md ----
const rowFor = (name) => new RegExp(`^  --${esc(name)}(?: |$)`, 'm');
const tables = {
  step: Object.entries(cli.STEPS).map(([name, d]) => ({ name, arg: d.arg })),
  mode: cli.MODE_FLAGS.map(([name, arg]) => ({ name, arg })),
  assemble: cli.ASSEMBLE_FLAGS.map(([name, arg]) => ({ name, arg })),
  server: cli.SERVER_FLAGS.map(([name, arg]) => ({ name, arg })),
};
const describedNames = {
  step: described.steps.map((s) => s.name), mode: described.modeOptions.map((s) => s.name),
  assemble: described.assembleOptions.map((s) => s.name), server: described.serverOptions.map((s) => s.name),
};
for (const [kind, flags] of Object.entries(tables)) {
  const noHelp = flags.filter((f) => !rowFor(f.name).test(text)).map((f) => f.name);
  check(`every ${kind} flag has a row in --help`, flags.length > 0 && noHelp.length === 0, noHelp.join(', '));
  check(`--describe lists every ${kind} flag, in the table's order`, JSON.stringify(describedNames[kind]) === JSON.stringify(flags.map((f) => f.name)), JSON.stringify(describedNames[kind]));
  const noDoc = flags.filter((f) => !docFor[kind].some(([, doc]) => new RegExp(`[\`\\s]--${esc(f.name)}(?![\\w-])`).test(doc))).map((f) => f.name);
  check(`${docFor[kind].map(([d]) => d).join(' or ')} names every ${kind} flag`, noDoc.length === 0, noDoc.join(', '));
}
// the flags gap 8 found missing, named so a table that loses them fails here and not just as a shorter list
for (const [kind, name] of [['assemble', 'name'], ['assemble', 'square'], ['assemble', 'format'], ['server', 'no-skills']]) {
  check(`the ${kind} flags include --${name}`, tables[kind].some((f) => f.name === name));
}
check('--help and --describe give --format all five formats, the tapes too',
  /^ {2}--format dragondos\|decb\|raw\|cas\|wav$/m.test(text) && described.assembleOptions.find((o) => o.name === 'format').arg === 'dragondos|decb|raw|cas|wav'
  && described.usage.some((u) => /--format dragondos\|decb\|raw\|cas\|wav\].*\[--name NAME\] \[--square\]/.test(u)), text.split('\n').find((l) => /--format/.test(l)));

// ---- no row runs into its text: the flag column is followed by at least two spaces, or the text starts on the next line ----
const rows = text.split('\n');
const runTogether = [];
for (let i = 0; i < rows.length; i++) {
  const m = /^ {2}(--\S+(?: \S+)?)(.*)$/.exec(rows[i]);
  if (!m) continue;
  const rest = m[2];
  if (rest === '') { if (!/^ {30}\S/.test(rows[i + 1] || '')) runTogether.push(`${m[1]} (no text after it)`); continue; }
  if (!/^ {2,}\S/.test(rest)) runTogether.push(m[1]);
  else if (m[1].length + rest.length - rest.trimStart().length + 2 !== 30) runTogether.push(`${m[1]} (text not at column 30)`);
}
check('no --help row lets its flag run into its text (a long flag puts its text on the next line, at column 30)', runTogether.length === 0, runTogether.join('; '));
for (const name of ['hold', 'profile', 'screen-gfx', 'watch', 'stop-on', 'format']) {
  const i = rows.findIndex((l) => new RegExp(`^  --${name} `).test(l));
  check(`--${name}: its long flag stands on its own line, the text under it`, i >= 0 && /\S$/.test(rows[i]) && !/ {2}\S/.test(rows[i].slice(4)) && /^ {30}\S/.test(rows[i + 1]), rows[i]);
}

// ---- every error code: in --describe (with its exit), in --help, in docs/automation.md's table with the same exit ----
const codes = Object.entries(cli.ERROR_CODES);
check('--describe gives every error code with its exit code', codes.every(([c, [kind]]) => described.errorCodes[c] && described.errorCodes[c].exit === cli.EXIT[kind])
  && Object.keys(described.errorCodes).length === codes.length, Object.keys(described.errorCodes).join(','));
const helpCodes = /^Error codes: (.*) \(--describe/m.exec(text);
check('--help names every error code', !!helpCodes && JSON.stringify(helpCodes[1].split(', ')) === JSON.stringify(codes.map(([c]) => c)), helpCodes && helpCodes[1]);
const docRows = new Map([...automation.matchAll(/^\| `([a-z-]+)` \| (\d) \| /gm)].map((m) => [m[1], Number(m[2])]));
const wrong = codes.filter(([c, [kind]]) => docRows.get(c) !== cli.EXIT[kind]).map(([c]) => c);
check(`docs/automation.md's error table has all ${codes.length} codes, each with its exit`, wrong.length === 0, `missing or wrong: ${wrong.join(', ')}`);
const extra = [...docRows.keys()].filter((c) => !cli.ERROR_CODES[c]);
check('docs/automation.md lists no error code the CLI does not have', extra.length === 0, extra.join(', '));

// ---- the parsers take exactly the tables' flags ----
const src = path.join(TMP, 'p.asm');
fs.writeFileSync(src, '        ORG     $3000\nSTART   RTS\n        END     START\n');
const asmArgs = { assemble: src, out: path.join(TMP, 'p.wav'), cpu: '6809', machine: null, format: 'wav', map: path.join(TMP, 'p.map'), name: 'PROG' };
const args = ['--assemble', src];
for (const [name, arg] of cli.ASSEMBLE_FLAGS) {
  if (name === 'assemble') continue;
  if (!arg) args.push(`--${name}`);
  else if (asmArgs[name] != null) args.push(`--${name}`, asmArgs[name]);
}
const all = run(args);
let res = null;
try { res = JSON.parse(all.stdout).assemble; } catch (e) { /* reported below */ }
check('--assemble accepts every flag in its table at once (a WAV with --name and --square, a map, --json)',
  all.status === 0 && res && res.format === 'wav' && res.tape && res.tape.name === 'PROG' && res.tape.wave === 'square' && fs.existsSync(asmArgs.map), all.stdout + all.stderr);
const odd = run(['--assemble', src, '--out', path.join(TMP, 'x.bin'), '--cpu', '6809', '--format', 'raw', '--frames', '1']);
const valued = cli.ASSEMBLE_FLAGS.filter((f) => f[1]).map((f) => `--${f[0]}`), switches = cli.ASSEMBLE_FLAGS.filter((f) => !f[1]).map((f) => `--${f[0]}`);
check('--assemble refuses a flag outside its table, naming exactly the table\'s flags', odd.status === 2
  && odd.stderr.includes(`it takes ${valued.join(', ')}, ${switches.slice(0, -1).join(', ')} and ${switches[switches.length - 1]}, not --frames`), odd.stderr);
for (const [name, arg] of cli.ASSEMBLE_FLAGS.filter((f) => f[1] && f[0] !== 'assemble')) {
  const r = run(['--assemble', src, `--${name}`]);
  check(`--assemble --${name} with no value: a usage error saying what it needs`, r.status === 2 && /needs (a|an) /.test(r.stderr), r.stderr);
}
const srv = run(['--serve', '--frames', '1']);
check('--serve refuses a flag outside its table, naming exactly the table\'s flags', srv.status === 2
  && srv.stderr.includes(`takes ${cli.SERVER_FLAGS.map(([nm, a]) => `--${nm}${a ? ` ${a}` : ''}`).join(', ').replace(/, ([^,]*)$/, ' and $1')}, not --frames`), srv.stderr);
for (const [name] of cli.MODE_FLAGS.filter((f) => !['mcp', 'serve', 'script', 'json'].includes(f[0]))) {
  const r = run([`--${name}`]);
  check(`--${name} is a mode the parser takes (exit 0)`, r.status === 0 && r.stdout.length > 0, r.stderr);
}
const scr = path.join(TMP, 's.cloadm');
fs.writeFileSync(scr, 'machine coco\nframes 1\n');
const sj = run(['--json', '--script', scr]);
check('--script and --json are modes the parser takes', sj.status === 0 && JSON.parse(sj.stdout).ok === true, sj.stderr);

// ---- docs/game-development.md says what the assembler does ----
const game = fs.readFileSync(path.join(ROOT, 'docs', 'game-development.md'), 'utf8');
check('game-development.md does not say the assembler picks the file format from the code',
  !/writes a DragonDOS\s+binary when/.test(game) && /the file format is chosen by whoever writes the file/.test(game));
check('game-development.md does not say IF symbols come from the build, and says the CLI and the page pass none',
  !/on symbols passed in by the build/.test(game) && /`--asm`, `--assemble` and the page's Assembler tab pass none/.test(game));
// ...and what it says holds: a symbol passed in is seen by IF, an EQU of the source is not (an error), a constant is
const Emu = require('./load')();
const withDef = Emu.assemble('        ORG $3000\n        IF DEBUG\n        NOP\n        ENDIF\n        RTS\n', '6809', { defines: { DEBUG: 1 } });
const fromEqu = Emu.assemble('        ORG $3000\nDEBUG   EQU 1\n        IF DEBUG\n        NOP\n        ENDIF\n        RTS\n', '6809');
const constant = Emu.assemble('        ORG $3000\n        IF 0\n        NOP\n        ENDIF\n        RTS\n', '6809');
check('IF: a passed-in symbol is taken, an EQU of the source is an error, a constant works',
  withDef.ok && withDef.segments[0].data.length === 2 && !fromEqu.ok && /undefined symbol DEBUG/.test(fromEqu.errors[0].message)
  && constant.ok && constant.segments[0].data.length === 1, JSON.stringify([withDef.ok, fromEqu.errors, constant.ok]));

fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
