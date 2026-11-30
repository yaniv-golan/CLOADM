// The bb18 loops include setup and drawing. Time only the PAINT statement between two TIMER reads.
// The recorded counts come from the black-box record tests/basic/bb/bb18b-isolated-real.jsonl
// (three runs on the original Dragon 64 BASIC, CRC-32 60A4634C, identical).
const fs = require('fs'), path = require('path');
const { built, check, tally, within } = require('./basic/basic-timing-lib.js');
const { runCase } = require('./basic/harness.js');
const { lintCase } = require('../tools/basic-bb/lint.js');
const dir = path.join(__dirname, 'basic');
const real = new Map(fs.readFileSync(path.join(dir, 'bb/bb18b-isolated-real.jsonl'), 'utf8').trim().split('\n').map((l) => { const r = JSON.parse(l); return [r.case, r]; }));

// Each case runs the committed program the record was made from (tests/basic/cases/paint-iso-*.bas), so the
// timing compared is that of the very listing the original ran: a page reset and a shape drawn outside the measured
// interval, TIMER read either side of one PAINT, the counts summed over the repetitions and printed.
const cases = [
  ['one pixel', 'paint-iso-one'],
  ['39 by 39 open pixels', 'paint-iso-39'],
  ['40 by 40 open pixels', 'paint-iso-40'],
  ['one channel of a seven-tooth comb', 'paint-iso-comb'],
  ['whole page', 'paint-iso-full'],
];
for (const [name, id] of cases) {
  const text = fs.readFileSync(path.join(dir, 'cases', id + '.bas'), 'utf8');
  const problems = lintCase(text);
  check(name + ' passes the recorder lint', problems.length === 0);
  const record = real.get(id);
  const printed = record && record.transcript.filter(line => /^FIELDS \d+$/.test(line)).map(line => Number(line.slice(7)));
  check(name + ' has one recorded count', record && record.status === 'ok' && printed && printed.length === 1, record ? record.status : 'no record');
  const original = printed && printed[0];
  if (problems.length || original == null) continue;
  const result = runCase(built.rom, text);
  const fields = result.transcript.filter(line => /^FIELDS \d+$/.test(line));
  const actual = Number(fields[0]?.slice(7));
  check(name, result.status === 'ok' && fields.length === 1 && within(actual, original),
    actual + ' fields, original ' + original);
}

const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
