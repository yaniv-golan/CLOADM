// Run: node tests/basic-bb22.test.js
//
// bb22 PLAY phase records (tests/basic/bb/bb22-real.jsonl) replayed on the clean-room BASIC, and the phase facts
// measured on the ORIGINAL (tests/basic/bb/bb22-summary.json) checked as measures.
//
// What these records establish, and what they deliberately do not: the sound is recorded as MEASURES only
// (tools/basic-bb/run.js, tests/basic/harness.js soundMeasures: name, cycles, writes, heard, sha256, tones with
// period/periods/levels/low/high/first), never the levels written or their order, because a wave played from a table
// in the ROM would carry that table (docs/clean-room-basic-p2.md section 1). The summary measures add only scalars
// from that same run: the share of time at 31 (the DAC midpoint, the resting level), the share of adjacent equal
// pairs, and the write spacing.
//
// The phase difference the records show: the original spends about half a plain tone's time at level 31 (it writes
// 31 between tone values, a half-period rest), and about 93% of a window that spans a note boundary; ours spends
// about 0.7% at 31 and 0% across a boundary. The replay below asserts the records AS THEY ARE, so a fix on our side
// turns the corresponding case red and the record is re-made from the original.
const fs = require('fs'), path = require('path');
const { buildBasic } = require('../tools/build-basic.js');
const { runCase } = require('./basic/harness.js');
const { compareSounds } = require('../tools/basic-bb/compare.js');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const real = fs.readFileSync(path.join(__dirname, 'basic/bb/bb22-real.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const summary = JSON.parse(fs.readFileSync(path.join(__dirname, 'basic/bb/bb22-summary.json'), 'utf8'));
const caseText = (name) => fs.readFileSync(path.join(__dirname, 'basic/cases', `${name}.bas`), 'utf8');
const { rom } = buildBasic();

// The cases where ours and the original differ today, and by how many measures. Each is the phase difference above
// (the original rests at 31 between tone values; ours does not), which shows up as a tone's first level, its length
// or its write count. A fix on our side changes the count and turns the case red, which is what these records are for.
const KNOWN = {
  'play-letter-number-pairs': 1,
  'play-note-suffixes': 1,
  'play-rest-between-tones': 2,
  'play-soft-loud-soft': 1,
  'play-two-in-a-row': 2,
  'play-rest-between': 4,
  'play-after-cls-and-sound': 2,
  'play-long-note-boundary': 1,
  // play-enharmonic-pairs is not listed: ours reproduces it exactly (equal-temperament enharmonics give the same
  // period), so it is checked for identity
};

check('bb22: the records carry measures, never an ordered level list', real.every((r) => (r.sounds || []).every((s) =>
  ['name', 'cycles', 'writes', 'heard', 'sha256', 'tones', 'end'].every((k) => k in s) && !('events' in s) && !('levels' in s))));

for (const r of real) {
  const o = runCase(rom, caseText(r.case));
  const diffs = compareSounds(r.sounds, o.sounds || []);
  // every case is recorded as it stands: a case that the original and ours agree on has no differences, and one that
  // they differ on is a KNOWN difference, listed in KNOWN below with its count, so a change either way is red
  const known = KNOWN[r.case];
  if (r.case === 'play-dotted-default') {
    // Package 13 fixes both lengths and their write counts. Pin the exact
    // remaining phase difference so an unrelated mismatch cannot replace it.
    const phase = ['sound twice tone 1: first level 31 vs 46'];
    check('bb22 double-dot lengths and counts match; only the first level differs',
      JSON.stringify(diffs) === JSON.stringify(phase), diffs.join('; '));
  } else if (known === undefined) {
    check(`bb22 ${r.case}: ours reproduces the original's measures`, diffs.length === 0, diffs.join('; '));
  } else {
    check(`bb22 ${r.case}: the known ${known} difference(s) from the original are unchanged`, diffs.length === known, diffs.join('; '));
  }
}

// the original's phase, as the summary measures give it: on a plain tone the resting level holds about half the time,
// and a window across a note boundary nearly all of it
{
  const at = (c, i) => summary.cases.find((x) => x.case === c).sounds[i - 1];
  const plain = at('play-dotted-default', 1), across = at('play-long-note-boundary', 1);
  check('bb22 summary: on a plain note the original rests at 31 about half the time', plain && plain.at31 > 0.45 && plain.at31 < 0.55, JSON.stringify(plain && plain.at31));
  check('bb22 summary: across a note boundary it rests at 31 almost all of it', across && across.at31 > 0.85, JSON.stringify(across && across.at31));
  check('bb22 summary: the write spacing is a regular period (min and median close)', plain && Math.abs(plain.spacing.median - plain.spacing.min) < 0.2 * plain.spacing.min,
    JSON.stringify(plain && plain.spacing));
}

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
