// Address-map controls: changes the translated replay must refuse, run against the reference sources vendored in
// tests/basic/replay-base/ (their digest is pinned). Never substitute an installed firmware.
const assert = require('node:assert/strict');
const { replace, checkedBase, baseline, compareScan, runScan, scans } = require('./basic/replay-controls-lib.js');
const base = checkedBase();
const first = scans[0], reference = runScan(base, first);
const warm = baseline((f, t) => f === 'boot.inc' ? replace(t, 'FDB     $5500', 'FDB     $5600') : t);
assert.throws(() => compareScan(base, warm, first, reference), /PEEK|translated record/);
const swapped = baseline((f, t) => {
  if (f === 'boot.inc') return replace(t, 'LINGET,CHKCOM,CASOFF,EVNUM', 'LINGET,CASOFF,CHKCOM,EVNUM');
  if (f === 'd64basic.asm') return replace(t, 'ZCHKCOM  RMB     3\nZCASOFF  RMB     3', 'ZCASOFF  RMB     3\nZCHKCOM  RMB     3');
  return t;
});
assert.throws(() => compareScan(base, swapped, first, reference), /PEEK|translated record/);
console.log('all refused-change controls passed');
