// Address-map controls: a ROM address the map cannot translate must stop the replay, never pass, run against the
// reference sources vendored in tests/basic/replay-base/ (their digest is pinned).
const assert = require('node:assert/strict');
const { replace, checkedBase, baseline, compareScan, runScan, scans } = require('./basic/replay-controls-lib.js');
const base = checkedBase();
const first = scans[0], reference = runScan(base, first);
// The cold banner leaves PRTSTR's stacked return in the area below LINBUF.
// Widen the conditional before the call. The stacked address falls beyond the
// first changed instruction, even though the routine still prints correctly.
const changedCall = baseline((f, t) => f === 'screen.inc' ? replace(t,
  'BEQ     PRTSD', 'LBEQ    PRTSD') : t);
assert.throws(() => compareScan(base, changedCall, first, reference), /unmapped ROM address/);
const firq = baseline((f, t) => f === 'boot.inc' ? replace(t,
  'FIRQSV  PSHS    A\n        LDA     PIA1B\n        PULS    A', 'FIRQSV  TST     PIA1B') : t);
// FIRQSV has no shared instruction prefix. The first scan reads VFIRQ+1,
// so the specified map must refuse this otherwise working interrupt handler.
assert.throws(() => compareScan(base, firq, first, reference), /unmapped ROM address .*RAM \$110/);
console.log('all unmapped-address controls passed');
