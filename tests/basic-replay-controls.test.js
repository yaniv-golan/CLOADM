// Independent controls for the address map. Use the reference sources vendored in
// tests/basic/replay-base/ (their digest is pinned). Never substitute an installed firmware.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { baseDir, baseSources, sourcesDigest, checkedBase, baseline, compareScan, runScan, scans } = require('./basic/replay-relocation.js');
// A record's digest ignores how a screenshot's PNG was compressed and nothing else: the same pixels encoded two
// ways give one digest; one changed pixel (its sha256), a size, a transcript line or a frame count changes it.
{
  const { digest } = require('./basic/replay-gate.js');
  const shot = (over) => ({ name: 's', width: 320, height: 240, sha256: 'a'.repeat(64), png: 'iVBORw0KGgoAAAA', ...over });
  const record = (over = {}, s = {}) => ({ status: 'ok', transcript: ['OK'], frames: 9, shots: [shot(s)], ...over });
  assert.equal(digest(record({}, { png: 'iVBORw0KGgoBBBB' })), digest(record()));
  for (const [what, changed] of [['pixels', record({}, { sha256: 'b'.repeat(64) })], ['size', record({}, { height: 241 })],
    ['transcript', record({ transcript: ['OK', ''] })], ['frames', record({ frames: 10 })]]) {
    assert.notEqual(digest(changed), digest(record()), what);
  }
}
// The pinned digest covers every vendored file: one changed byte, a file left out or a file added changes it.
{
  const files = new Map(fs.readdirSync(baseDir).map(name => [name, fs.readFileSync(path.join(baseDir, name))]));
  assert.equal(sourcesDigest(files), baseSources);
  const first = [...files.keys()].sort()[0], bytes = Buffer.from(files.get(first));
  bytes[0] ^= 1;
  assert.notEqual(sourcesDigest(new Map([...files, [first, bytes]])), baseSources);
  assert.notEqual(sourcesDigest(new Map([...files].filter(([name]) => name !== first))), baseSources);
  assert.notEqual(sourcesDigest(new Map([...files, ['extra.inc', Buffer.alloc(0)]])), baseSources);
}
const base = checkedBase();
const first = scans[0], reference = runScan(base, first);
function replace(src, from, to) {
  assert.ok(src.includes(from), from);
  return src.replace(from, to);
}
const warm = baseline((f, t) => f === 'boot.inc' ? replace(t, 'FDB     $5500', 'FDB     $5600') : t);
assert.throws(() => compareScan(base, warm, first, reference), /PEEK|translated record/);
const swapped = baseline((f, t) => {
  if (f === 'boot.inc') return replace(t, 'LINGET,CHKCOM,CASOFF,EVNUM', 'LINGET,CASOFF,CHKCOM,EVNUM');
  if (f === 'd64basic.asm') return replace(t, 'ZCHKCOM  RMB     3\nZCASOFF  RMB     3', 'ZCASOFF  RMB     3\nZCHKCOM  RMB     3');
  return t;
});
assert.throws(() => compareScan(base, swapped, first, reference), /PEEK|translated record/);
// The cold banner leaves PRTSTR's stacked return in the area below LINBUF.
// Widen the conditional before the call. The stacked address falls beyond the
// first changed instruction, even though the routine still prints correctly.
const changedCall = baseline((f, t) => f === 'screen.inc' ? replace(t,
  'BEQ     PRTSD', 'LBEQ    PRTSD') : t);
assert.throws(() => compareScan(base, changedCall, first, reference), /unmapped ROM address/);
const ptr = baseline((f, t) => {
  if (f === 'vars.inc') return replace(t, 'PTRGET  BSR', 'PTRGT0  CLR     <VARCRE\nPTRGET  BSR');
  if (['expr.inc', 'flow.inc', 'misc.inc'].includes(f)) {
    const re = /CLR     <VARCRE[^\n]*\n        JSR     PTRGET/;
    assert.ok(re.test(t));
    return t.replace(re, 'JSR     PTRGT0');
  }
  return t;
});
for (const name of scans) compareScan(base, ptr, name, name === first ? reference : runScan(base, name));
const firq = baseline((f, t) => f === 'boot.inc' ? replace(t,
  'FIRQSV  PSHS    A\n        LDA     PIA1B\n        PULS    A', 'FIRQSV  TST     PIA1B') : t);
// FIRQSV has no shared instruction prefix. The first scan reads VFIRQ+1,
// so the specified map must refuse this otherwise working interrupt handler.
assert.throws(() => compareScan(base, firq, first, reference), /unmapped ROM address .*RAM \$110/);
console.log('all replay controls passed');
