// What the address-map controls share (tests/basic-replay-map-*.test.js): the reference build, a source edit that
// must find its text, and the reference's own run of a scan.
const assert = require('node:assert/strict');
const { checkedBase, baseline, compareScan, runScan, scans } = require('./replay-relocation.js');
function replace(src, from, to) {
  assert.ok(src.includes(from), from);
  return src.replace(from, to);
}
// A relocation that changes no behaviour: PTRGET's callers that cleared VARCRE first call a shared entry instead,
// as size pass 7 did. Every scan must pass through the translated map on it.
function ptrBuild() {
  return baseline((f, t) => {
    if (f === 'vars.inc') return replace(t, 'PTRGET  BSR', 'PTRGT0  CLR     <VARCRE\nPTRGET  BSR');
    if (['expr.inc', 'flow.inc', 'misc.inc'].includes(f)) {
      const re = /CLR     <VARCRE[^\n]*\n        JSR     PTRGET/;
      assert.ok(re.test(t));
      return t.replace(re, 'JSR     PTRGT0');
    }
    return t;
  });
}
// The PTRGET relocation through one scan, against the reference's own run of it.
function ptrControl(k) {
  const base = checkedBase(), name = scans[k];
  assert.ok(name, 'no scan ' + k);
  compareScan(base, ptrBuild(), name, runScan(base, name));
  return name;
}
module.exports = { replace, ptrBuild, ptrControl, checkedBase, baseline, compareScan, runScan, scans };
