// Run: node tests/skill-evals-media.test.js
//
// The skill evals' media folders hold no answer: each case's folder is prepared exactly as tests/skill-evals/run.js
// prepares it (tests/skill-evals/media.js: files/ copied in, then setup.js), and it must hold no program source
// (.asm and the like, whose comments say where the bug is) unless the case's prompt names that file as its input. The
// agent can read the media folder (Read, Glob and Grep are allowed), so a source beside the .bin would hand over the
// answer. Also: every input file the prompt names is there, and place-files.sh (the scaffold `claude plugin eval`
// runs) makes the same folder.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const { prepareMedia, inputFiles, SOURCE } = require('./skill-evals/media.js');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const HERE = path.join(__dirname, 'skill-evals');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-evalmedia-'));
const list = (dir) => fs.readdirSync(dir, { recursive: true }).filter((f) => fs.statSync(path.join(dir, f)).isFile()).sort();

const cases = fs.readdirSync(HERE, { withFileTypes: true }).filter((d) => d.isDirectory() && fs.existsSync(path.join(HERE, d.name, 'prompt.md'))).map((d) => d.name);
check('there are eval cases to check', cases.length >= 10, String(cases.length));
for (const c of cases) {
  const dir = path.join(HERE, c), media = path.join(TMP, c, 'media');
  prepareMedia(dir, media);
  const got = list(media), inputs = inputFiles(dir);
  const sources = got.filter((f) => SOURCE.test(f) && !inputs.includes(f));
  check(`${c}: the media folder holds no source the prompt does not give as input`, !sources.length, `${sources.join(', ')} (media: ${got.join(', ')})`);
  check(`${c}: every input file the prompt names is in the media folder`, inputs.every((f) => got.includes(f)), `inputs ${inputs.join(', ')}; media ${got.join(', ')}`);
  if (fs.existsSync(path.join(dir, 'place-files.sh'))) {
    const scaffold = path.join(TMP, c, 'scaffold');
    fs.mkdirSync(scaffold, { recursive: true });
    execFileSync('bash', [path.join(dir, 'place-files.sh')], { cwd: scaffold, stdio: 'pipe' });
    check(`${c}: place-files.sh makes the same folder`, JSON.stringify(list(scaffold)) === JSON.stringify(got), `${list(scaffold).join(', ')} vs ${got.join(', ')}`);
  }
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n${n - fail}/${n} eval media checks passed`);
process.exitCode = fail ? 1 : 0;
