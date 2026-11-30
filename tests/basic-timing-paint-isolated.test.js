// The bb18 loops include setup and drawing. Time only the PAINT statement between two TIMER reads.
// Each row's last number is the sum printed by the guarded recorder on Dragon 64 BASIC CRC-32 60A4634C.
const { built, check, tally, within } = require('./basic/basic-timing-lib.js');
const { runCase } = require('./basic/harness.js');
const { lintCase } = require('../tools/basic-bb/lint.js');

const comb = 'FOR J=0 TO 24 STEP 4:LINE(8+J AND 255,8)-(8+J AND 255,38),PSET:NEXT:' +
  'LINE(8,8)-(32,8),PSET:LINE(8,38)-(32,38),PSET';
const cases = [
  ['one pixel', 120, 'LINE(8,8)-(10,10),PSET,B', '(9,9)', 75],
  ['39 by 39 open pixels', 30, 'LINE(8,8)-(48,48),PSET,B', '(9,9)', 782],
  ['40 by 40 open pixels', 30, 'LINE(8,8)-(49,49),PSET,B', '(9,9)', 820],
  ['one channel of a seven-tooth comb', 30, comb, '(10,14)', 101],
  ['whole page', 1, 'REM', '(9,9)', 748],
];
for (const [name, repetitions, draw, point, original] of cases) {
  const text = [
    '# bb-only', '#timeout 800', '10 PMODE 4,1:SCREEN 1,1', '20 S=0:FOR I=1 TO ' + repetitions,
    '30 PCLS', '40 ' + draw, '50 T=TIMER:PAINT' + point + ',1,1:D=TIMER-T', '60 S=S+D:NEXT',
    '70 PRINT "FIELDS";S', 'RUN', '',
  ].join('\n');
  const problems = lintCase(text);
  check(name + ' passes the recorder lint', problems.length === 0);
  if (problems.length) continue;
  const result = runCase(built.rom, text);
  const fields = result.transcript.filter(line => /^FIELDS \d+$/.test(line));
  const actual = Number(fields[0]?.slice(7));
  check(name, result.status === 'ok' && fields.length === 1 && within(actual, original),
    actual + ' fields, original ' + original);
}

const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
