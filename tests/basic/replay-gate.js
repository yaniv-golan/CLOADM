// Full, exact records of every case on the reference build (the sources vendored in replay-base/). Their
// canonical SHA-256 values are frozen so a later change to the emulator or case runner cannot silently redefine the oracle.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { runCase } = require('./harness.js');
const { buildBasic } = require('../../tools/build-basic.js');
const { scans, checkedBase, runScan, compareScan } = require('./replay-relocation.js');
// A screenshot's png is zlib output, whose bytes differ between platforms and zlib versions for the same picture, so
// it is left out; the shot's sha256 of its RGBA pixels, with its width and height, stays in and covers every pixel.
function digest(record) {
  const sort = function (key, v) {
    if (key === 'png' && typeof this.sha256 === 'string') return undefined;
    return !v || Array.isArray(v) || typeof v !== 'object' ? v
      : Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]]));
  };
  return crypto.createHash('sha256').update(JSON.stringify(record, sort)).digest('hex');
}
function gate(part) {
  const manifest = require('./replay-reference.json').cases;
  const dir = path.join(__dirname, 'cases');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.bas') &&
    !/^# local-only\b/m.test(fs.readFileSync(path.join(dir, f), 'utf8'))).map(f => f.slice(0, -4)).sort();
  assert.deepEqual(manifest.map(row => row[0]).sort(), files);
  const image = buildBasic();
  const rows = manifest.filter(row => row[1] === part);
  assert.ok(rows.length);
  for (const [name, , expected] of rows) {
    const text = fs.readFileSync(path.join(dir, name + '.bas'), 'utf8');
    const raw = runCase(image.rom, text);
    if (!scans.includes(name)) {
      assert.equal(digest(raw), expected, name + ' differs from its reference record');
      continue;
    }
    const base = checkedBase(), reference = runScan(base, name);
    assert.equal(digest(reference.record), expected, name + ' base replay');
    compareScan(base, image, name, reference);
  }
  return rows.length;
}
module.exports = { gate, digest };
