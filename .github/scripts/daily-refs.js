// The branches the daily whole browser check runs on (.github/workflows/browser-daily.yml): main, and the newest
// release-stage branch, so the list never names a stage that has gone stale. A stage branch is named as
// `claude/v0.4.5-stage` is, with any three-part version (STAGE below); the newest is the highest version, compared
// number by number (0.4.10 is after 0.4.9). Any other branch name is ignored, one with a suffix after "-stage" or a
// two-part version included. With no stage branch, main alone.
//
//   git ls-remote --heads origin | node .github/scripts/daily-refs.js     # prints e.g. ["claude/v0.4.5-stage","main"]
//
// pickRefs() is exported for tests/workflows.test.js.
const STAGE = /^claude\/v(\d+)\.(\d+)\.(\d+)-stage$/;

// branch names (or `git ls-remote` lines: "<sha>\trefs/heads/<name>") -> the JSON array the workflow's matrix takes
function pickRefs(lines) {
  let best = null;
  for (const line of lines) {
    const name = line.trim().split(/\s+/).pop().replace(/^refs\/heads\//, '');
    const m = name.match(STAGE);
    if (!m) continue;
    const v = m.slice(1).map(Number);
    const i = best ? v.findIndex((x, k) => x !== best.v[k]) : -1;
    if (!best || (i >= 0 && v[i] > best.v[i])) best = { name, v };
  }
  return best ? [best.name, 'main'] : ['main'];
}

if (require.main === module) {
  const input = require('fs').readFileSync(0, 'utf8');
  process.stdout.write(JSON.stringify(pickRefs(input.split('\n').filter((l) => l.trim()))) + '\n');
}

module.exports = { pickRefs };
