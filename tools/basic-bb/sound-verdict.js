#!/usr/bin/env node
// usage: node tools/basic-bb/sound-verdict.js ours.jsonl [--only a,b]   (ours.jsonl from run.js --ours)
// Every case with sounds in tests/basic/bb/*-real.jsonl that ours.jsonl holds, compared as compare.js compares it:
// "IDENTICAL", or "DIFF" and the report's lines about sounds and tones (levels, first level, length, period, writes,
// silence before a tone) and the first differing transcript line. Two runs' outputs diffed show what a change to
// SOUND or PLAY moves, case by case (docs/clean-room-basic.md section 7). Exit code 1 when any case differs.
const fs = require('fs'), path = require('path');
const { compare } = require('./compare.js');

const args = process.argv.slice(2);
const oi = args.indexOf('--only'), only = oi >= 0 ? new Set(args[oi + 1].split(',')) : null;
const file = args.find((a, i) => !a.startsWith('--') && !(oi >= 0 && i === oi + 1));
const read = (f) => fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
if (!file) {
  console.error('usage: node tools/basic-bb/sound-verdict.js ours.jsonl [--only a,b]');
  process.exitCode = 2;
} else main();
function main() {
  const ours = new Map(read(file).map((r) => [r.case, r]));
  const dir = path.join(__dirname, '../../tests/basic/bb');
  let differ = 0;
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('-real.jsonl')).sort()) {
    for (const real of read(path.join(dir, f))) {
      const o = ours.get(real.case);
      if (!o || !real.sounds || !real.sounds.length || (only && !only.has(real.case))) continue;
      const c = compare(new Map([[real.case, real]]), new Map([[real.case, o]]));
      console.log(`${f.replace('-real.jsonl', '')} ${real.case}: ${c.same ? 'IDENTICAL' : 'DIFF'}`);
      if (c.same) continue;
      differ++;
      for (const x of c.report) {
        for (const line of String(x).split('\n')) {
          if (/tone|sound|level|first|length|period|writes|silence|line \d+ differs/.test(line)) console.log(`    ${line.trim()}`);
        }
      }
    }
  }
  process.exitCode = differ ? 1 : 0;
}
