// --profile with no labels (no --asm or --symbols): every row is a 256-byte page, so the profile says, in one line,
// that the names need --symbols and that its totals are right: in its text file, on stderr, and as `note` in the step
// result (`symbols` in its JSON file). With labels it says nothing of the kind.
// Run: node tests/profile-symbols-note.test.js
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..'), CLI = path.join(ROOT, 'cli', 'cloadm.js');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-profnote-'));
const run = (args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
const LINE = 'no symbols: the rows are 256-byte pages, not routines; give --symbols FILE (or --asm) for names. The totals are right either way.';

const txt = path.join(TMP, 'p.txt'), r = run(['--program', 'demo', '--profile', txt, '--frames', '10']);
const lines = fs.existsSync(txt) ? fs.readFileSync(txt, 'utf8').trimEnd().split('\n') : [];
check('no labels: the text table ends with the line, once', r.status === 0 && lines.at(-1) === LINE && lines.filter((l) => l === LINE).length === 1, lines.slice(-2).join(' | '));
check('no labels: stderr says it once, naming the file', r.stderr.split('\n').filter((l) => l === `cloadm: profile ${txt}: ${LINE}`).length === 1, r.stderr);
const total = /^(\d+) cycles; halted (\d+); outside any symbol (\d+)$/.exec(lines[0] || '');
check('no labels: the totals are there, and every cycle outside any symbol (pages only)', !!total && +total[1] > 0 && total[3] === total[1], lines[0]);
const js = path.join(TMP, 'p.json'), rj = run(['--json', '--program', 'demo', '--profile', js, '--frames', '10', '--profile-stop']);
const stop = JSON.parse(rj.stdout).steps.find((s) => s.step === 'profile-stop'), file = JSON.parse(fs.readFileSync(js, 'utf8'));
check('no labels, --json: the profile-stop step has note, the JSON file symbols; nothing on stderr', stop && stop.note === LINE && file.symbols === LINE && !rj.stderr.includes(LINE), JSON.stringify(stop));
const labelled = path.join(TMP, 'l.txt'), rl = run(['--asm', path.join(ROOT, 'docs', 'examples', 'framecount.asm'), '--profile', labelled, '--frames', '10']);
check('with labels (--asm): no such line, in the file or on stderr', rl.status === 0 && !fs.readFileSync(labelled, 'utf8').includes('no symbols') && !rl.stderr.includes('no symbols'), rl.stderr);
fs.rmSync(TMP, { recursive: true, force: true });
console.log(fail ? `${fail} FAILED` : `${n}/${n} profile-symbols-note checks passed`);
process.exitCode = fail ? 1 : 0;
