// The media folder an eval's agent gets: a case's files/ copied in, then the files its setup.js builds (a binary from
// its source in src/, a snapshot). One function, so run.js and tests/skill-evals-media.test.js prepare it the same way.
//
// What the agent may read is the media folder, so it must not hold what would hand over the answer: a program's
// source, whose comments say where the bug is, stays in src/ unless the prompt gives it as an input ("Input files:
// keys.asm", for a case that asks the agent to assemble it).
'use strict';
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');

const SOURCE = /\.(asm|a09|s|src|bas|c|h|inc|lst|map)$/i;

function prepareMedia(caseDir, media) {
  fs.mkdirSync(media, { recursive: true });
  if (fs.existsSync(path.join(caseDir, 'files'))) fs.cpSync(path.join(caseDir, 'files'), media, { recursive: true });
  if (fs.existsSync(path.join(caseDir, 'setup.js'))) execFileSync(process.execPath, [path.join(caseDir, 'setup.js'), media], { cwd: media, stdio: 'pipe', timeout: 60000 });
}
// the files a case's prompt names as its input ("Input files: a.bin, b.asm")
function inputFiles(caseDir) {
  const m = /^Input files: (.+)$/m.exec(fs.readFileSync(path.join(caseDir, 'prompt.md'), 'utf8'));
  return m ? m[1].split(',').map((f) => f.trim()).filter(Boolean) : [];
}
module.exports = { prepareMedia, inputFiles, SOURCE };
