// bb18 runs PAINT in a typed program. PRINT switches the display to text. The timing, error transcript and
// graphics RAM are separate observations. An original capture with #graphics-page also pins the partial fill.
const fs = require('fs'), path = require('path');
const { built, within, check, tally, mutant } = require('./basic/basic-timing-lib.js');
const { runCase } = require('./basic/harness.js');
const { compare } = require('../tools/basic-bb/compare.js');
const dir = path.join(__dirname, 'basic');
const readRecords = file => fs.readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse);
const records = readRecords(path.join(dir, 'bb/bb18-real.jsonl'));
const pageFile = path.join(dir, 'bb/bb18-pages-real.jsonl');
const pageRecords = readRecords(pageFile);
const names = ['box', 'circle', 'comb', 'full', 'lowstack', 'one'].map(n => 'paint-time-' + n);
const fields = transcript => transcript.filter(l => /^T \d+$/.test(l)).map(l => Number(l.slice(2)));
const untimed = transcript => transcript.map(l => /^T \d+$/.test(l) ? 'T <fields>' : l);

check('bb18 contains the six workloads', JSON.stringify(records.map(r => r.case).sort()) === JSON.stringify(names));
check('the supplementary capture covers all six workloads',
  JSON.stringify(pageRecords.map(r => r.case).sort()) === JSON.stringify(names));
for (const record of records) {
  const name = record.case;
  const got = runCase(built.rom, fs.readFileSync(path.join(dir, 'cases', name + '.bas'), 'utf8'));
  const modes = name === 'paint-time-lowstack' ? [3] : [4, 3];
  const want = fields(record.transcript), actual = fields(got.transcript);
  check(name + ' finished with the recorded transcript and error lines',
    got.status === 'ok' && JSON.stringify(untimed(got.transcript)) === JSON.stringify(untimed(record.transcript)));
  check(name + ' printed one count for each completed mode', actual.length === modes.length && want.length === modes.length);
  modes.forEach((mode, i) => check(name + ' PMODE ' + mode, within(actual[i], want[i]), actual[i] + ' fields, original ' + want[i]));
  const pages = got.graphicsPages || [];
  check(name + ' captured both 6,144-byte graphics pages', pages.length === 2 && pages.every((p, i) =>
    p.name === name + '-' + [4, 3][i] && Buffer.from(p.base64, 'base64').length === 6144));
  const reference = pageRecords.find(r => r.case === name);
  check(name + ' page capture reproduced the supplied original transcript',
    reference && reference.machine === record.machine && reference.rom === record.rom &&
    reference.status === record.status && JSON.stringify(reference.transcript) === JSON.stringify(record.transcript));
  const pageRecord = gfx => new Map([[name, { status: 'ok', transcript: [], graphicsPages: gfx }]]);
  check(name + ' graphics RAM matches the original in both modes', reference?.graphicsPages?.length === 2 &&
    compare(pageRecord(reference.graphicsPages), pageRecord(pages)).same === 1);
}
const name = 'paint-time-one';
const slow = mutant('paint.inc', 'LDX     #344', 'LDX     #1800');
const delayed = runCase(slow, fs.readFileSync(path.join(dir, 'cases', name + '.bas'), 'utf8'));
const limits = fields(records.find(r => r.case === name).transcript);
const measured = fields(delayed.transcript);
check('excess startup delay fails the timing bound', delayed.status === 'ok' && measured.length === 2 &&
  measured.some((value, i) => !within(value, limits[i])));
const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
