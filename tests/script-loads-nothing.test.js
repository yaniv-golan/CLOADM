// A script (.cloadmscript) that loads nothing - no load, program, asm, cart, tape, disk or load-snapshot step, in it or on
// the command line - runs only the machine's own firmware, which is rarely what a test means. It still runs, but
// says so once: one line on stderr, and `warnings` in --json. A script that loads something, and a command line with
// no script, say nothing.
// Run: node tests/script-loads-nothing.test.js
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..'), CLI = path.join(ROOT, 'cli', 'cloadm.js');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-noload-'));
const script = (name, text) => { const f = path.join(TMP, name); fs.writeFileSync(f, text); return f; };
const run = (args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
const warned = (r) => r.stderr.split('\n').filter((l) => /^cloadm: warning: .* loads no program/.test(l));

const bare = script('bare.cloadmscript', '# no program\nframes 5\nscreen\n');
const r1 = run(['--script', bare]);
check('a script that loads nothing: it runs (exit 0) and warns once, naming the script and the steps that would load something',
  r1.status === 0 && warned(r1).length === 1 && warned(r1)[0].includes(bare) && /no load, asm, cart, tape, disk or load-snapshot step/.test(warned(r1)[0]) && /firmware only/.test(warned(r1)[0]), r1.stderr);
const j1 = run(['--script', bare, '--json']), o1 = JSON.parse(j1.stdout);
check('with --json: one entry in warnings, and nothing on stderr', j1.status === 0 && Array.isArray(o1.warnings) && o1.warnings.length === 1 && /loads no program/.test(o1.warnings[0]) && !warned(j1).length, JSON.stringify(o1.warnings));
const typing = script('typing.cloadmscript', 'type "PRINT 1\\n"\n');
const r2 = run(['--script', typing]);
check('a script that only types says so too, mentioning what it types', warned(r2).length === 1 && /with what it types/.test(warned(r2)[0]), r2.stderr);
const two = run(['--script', bare, '--script', script('bare2.cloadmscript', 'frames 1\n')]);
check('two scripts that load nothing: still one warning, naming both', warned(two).length === 1 && warned(two)[0].includes('bare.cloadmscript') && warned(two)[0].includes('bare2.cloadmscript'), two.stderr);
for (const [what, args] of [
  ['a script with a program step', ['--script', script('liza.cloadmscript', 'load examples/liza.json\nframes 5\n')]],
  ['a script with an asm step', ['--script', script('asm.cloadmscript', `asm ${path.join(ROOT, 'docs', 'examples', 'framecount.asm')}\nframes 5\n`)]],
  ['a script that loads nothing, with --load on the command line', ['--load', path.join(ROOT, 'examples', 'demo.bin'), '--script', bare]],
  ['a command line with no script and no program', ['--frames', '5', '--screen']],
]) {
  const r = run(args);
  check(`no warning: ${what}`, r.status === 0 && !warned(r).length && !/warning/.test(r.stderr), r.stderr);
}
const noWarn = JSON.parse(run(['--frames', '1', '--json']).stdout);
check('--json without a warning has no warnings field', !('warnings' in noWarn));
fs.rmSync(TMP, { recursive: true, force: true });
console.log(fail ? `${fail} FAILED` : `${n}/${n} script-loads-nothing checks passed`);
process.exitCode = fail ? 1 : 0;
