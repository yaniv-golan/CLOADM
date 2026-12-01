// Every flag and every error code of cli/cloadm.js is documented, in --help, in --describe and in docs/automation.md,
// so that the interface and its documentation cannot drift apart again. The flags are read from the CLI's own tables
// (STEPS, MODE_FLAGS, ASSEMBLE_FLAGS, SERVER_FLAGS, ERROR_CODES), and the parsers are held to those tables too: each
// flag in a table is accepted, so a table entry cannot document a flag that does not exist; a flag outside them is
// refused with a message naming exactly the table's flags; and each parser takes a flag only through its table (a row
// added is taken, the same flag is refused once its row is gone), so no parser holds a flag of its own. Also: no --help row lets its flag column run
// into its text, and docs/game-development.md does not claim what the assembler does not do (choose a file format
// itself, or read IF symbols from the build).
// Run: node tests/cli-help.test.js
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const cli = require('../cli/cloadm.js');
require('./home.js').isolateHome('cli-help');   // the server must not read the person's own CLOADM settings (tests/home.js)

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..');
const J = JSON.stringify;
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
{
  const doc = fs.readFileSync(path.join(ROOT, 'docs', 'automation.md'), 'utf8');
  const line = (doc.match(/^\| `--json` \| `\{ ok, exit, assemble:[^\n]*/m) || [''])[0];
  const missing = res && res.tape ? Object.keys(res.tape).filter((k) => !line.includes(`\`${k}\``)) : ['(no tape)'];
  check('docs/automation.md names every field of --assemble --json\'s tape object (a WAV\'s)', line && missing.length === 0, missing.join(', '));
}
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
const scr = path.join(TMP, 's.cloadmscript');
fs.writeFileSync(scr, 'machine coco\nframes 1\n');
const sj = run(['--json', '--script', scr]);
check('--script and --json are modes the parser takes', sj.status === 0 && JSON.parse(sj.stdout).ok === true, sj.stderr);

// ...and each parser takes a flag only through its table: a row added to the table is taken, and the same flag is
// refused (unknown-step) once the row is gone, so no parser can hold a flag of its own beside the table
const refused = (fn) => { try { fn(); return null; } catch (e) { return e.code || e.message; } };
{
  cli.MODE_FLAGS.push(['probe-mode', null, 'a test row', (o) => { o.probe = true; }]);
  const taken = cli.parseArgs(['--probe-mode']).probe === true;
  cli.MODE_FLAGS.pop();
  const gone = refused(() => cli.parseArgs(['--probe-mode']));
  check('parseArgs: a mode added to MODE_FLAGS is taken, and refused (unknown-step) once its row is gone', taken && gone === 'unknown-step', gone);
  const hidx = cli.MODE_FLAGS.findIndex((f) => f[0] === 'help'), help = cli.MODE_FLAGS[hidx];
  cli.MODE_FLAGS.splice(hidx, 1);
  const noHelp = [refused(() => cli.parseArgs(['--help'])), refused(() => cli.parseArgs(['-h']))];
  cli.MODE_FLAGS.splice(hidx, 0, help);
  check('parseArgs: --help and its alias -h come only from the help row', J(noHelp) === J(['unknown-step', 'unknown-step']) && cli.parseArgs(['-h']).help === true, J(noHelp));
  const sidx = cli.MODE_FLAGS.findIndex((f) => f[0] === 'script'), script = cli.MODE_FLAGS[sidx];
  cli.MODE_FLAGS.splice(sidx, 1);
  const noScript = refused(() => cli.parseArgs(['--script', scr]));
  cli.MODE_FLAGS.splice(sidx, 0, script);
  check('parseArgs: --script comes only from its row', noScript === 'unknown-step' && cli.parseArgs(['--script', scr]).steps.length === 2, noScript);
}
{
  cli.SERVER_FLAGS.push(['probe-port', 'N', 'a test row', (o, v) => { o.probe = v; }]);
  const taken = cli.parseServerArgs(['--serve', '--probe-port', '7']).probe === '7';
  cli.SERVER_FLAGS.pop();
  const gone = refused(() => cli.parseServerArgs(['--serve', '--probe-port', '7']));
  check('parseServerArgs: a flag added to SERVER_FLAGS is taken, and refused (unknown-step) once its row is gone', taken && gone === 'unknown-step', gone);
  const ridx = cli.SERVER_FLAGS.findIndex((f) => f[0] === 'read-only'), ro = cli.SERVER_FLAGS[ridx];
  cli.SERVER_FLAGS.splice(ridx, 1);
  const noRo = refused(() => cli.parseServerArgs(['--mcp', '--read-only']));
  cli.SERVER_FLAGS.splice(ridx, 0, ro);
  check('parseServerArgs: --read-only comes only from its row', noRo === 'unknown-step' && cli.parseServerArgs(['--mcp', '--read-only']).readOnly === true, noRo);
  check('parseServerArgs: a switch given a value is refused', refused(() => cli.parseServerArgs(['--mcp', '--read-only=1'])) === 'unknown-step');
}
{
  // the assemble parser runs in main(); drop or add a row in a child process and run --assemble there
  const child = (edit, extra) => spawnSync(process.execPath, ['-e', `
    const cli = require(${JSON.stringify(path.join(ROOT, 'cli', 'cloadm.js'))});
    ${edit}
    cli.main(${JSON.stringify(['--assemble', src, '--out', path.join(TMP, 'm.bin'), '--cpu', '6809', '--format', 'raw'])}.concat(${JSON.stringify(extra)}), { out: () => {}, err: (t) => process.stderr.write(t + '\\n') })
      .then((c) => { process.exitCode = c; });`], { cwd: ROOT, encoding: 'utf8' });
  const dropMap = "cli.ASSEMBLE_FLAGS.splice(cli.ASSEMBLE_FLAGS.findIndex((f) => f[0] === 'map'), 1);";
  const withMap = child('', ['--map', path.join(TMP, 'm.map')]), noMap = child(dropMap, ['--map', path.join(TMP, 'm.map')]);
  const probe = child("cli.ASSEMBLE_FLAGS.push(['probe', null, null, 'a test row']);", ['--probe']), noProbe = child('', ['--probe']);
  check('--assemble: --map is taken with its ASSEMBLE_FLAGS row and refused (exit 2) without it', withMap.status === 0 && noMap.status === 2 && /not --map/.test(noMap.stderr), `${withMap.status} ${noMap.status} ${noMap.stderr}`);
  check('--assemble: a switch added to ASSEMBLE_FLAGS is taken, and refused without its row', probe.status === 0 && noProbe.status === 2 && /not --probe/.test(noProbe.stderr), `${probe.status} ${probe.stderr} ${noProbe.status}`);
}
{
  const frames = cli.STEPS.frames;
  delete cli.STEPS.frames;
  const gone = refused(() => cli.parseArgs(['--frames', '1']));
  cli.STEPS.frames = frames;
  check('parseArgs: a step is taken only through its STEPS entry', gone === 'unknown-step' && cli.parseArgs(['--frames', '1']).steps.length === 1, gone);
}

// ...structurally: neither parser compares a flag's name with a literal of its own (so no hard-coded branch can stand
// beside the tables), and every short form maps to a step or a mode and is documented in --help and automation.md
{
  const literals = (fn) => (fn.toString().match(/===\s*'[^']*'/g) || []);
  check('parseArgs and parseServerArgs compare no flag name with a literal of their own (the tables, and MODE_FLAGS\' server rows, decide)',
    literals(cli.parseArgs).length === 0 && literals(cli.parseServerArgs).length === 0, J([literals(cli.parseArgs), literals(cli.parseServerArgs)]));
  const helpOut = run(['--help']).stdout, automation = fs.readFileSync(path.join(ROOT, 'docs', 'automation.md'), 'utf8');
  const bad = Object.entries(cli.ALIASES).filter(([a, nm]) => !(Object.hasOwn(cli.STEPS, nm) || cli.MODE_FLAGS.some((f) => f[0] === nm && f[3]))
    || !helpOut.includes(`-${a} is --${nm}`) || !automation.includes(`\`-${a}\``));
  check('every short form (ALIASES) is a step or a mode, said in --help ("-m is --machine") and in docs/automation.md', Object.keys(cli.ALIASES).length >= 3 && bad.length === 0, J(bad));
  // every row of the three tables shows its own text in --help, and no row shows code
  const texts = [...cli.MODE_FLAGS.map((f) => f[2]), ...cli.SERVER_FLAGS.map((f) => f[2]), ...cli.ASSEMBLE_FLAGS.map((f) => f[3])];
  const missing = texts.filter((t) => !helpOut.includes(t)), code = helpOut.split('\n').filter((l) => /=>|\snull$/.test(l));
  check('--help shows each mode, server and --assemble row\'s text, and no code', missing.length === 0 && code.length === 0, J({ missing, code }));
  const needs = run(['--serve', '--media-root']);
  check('a server flag with no value says what it needs, by its row (--media-root needs DIR)', needs.status === 2 && /--media-root needs DIR/.test(needs.stderr), needs.stderr);
}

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
