// Full, exact p8 records. Freeze their canonical SHA-256 values so a later
// change to the emulator or case runner cannot silently redefine the oracle.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { runCase } = require('./harness.js');
const { buildBasic } = require('../../tools/build-basic.js');
const { scans, checkedBase, runScan, compareScan } = require('./replay-relocation.js');
function digest(record) {
  const sort = (_, v) => !v || Array.isArray(v) || typeof v !== 'object' ? v
    : Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]]));
  return crypto.createHash('sha256').update(JSON.stringify(record, sort)).digest('hex');
}
function gate(part) {
  const manifest = require('./replay-p8.json');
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
      assert.equal(digest(raw), expected, name + ' differs from the full p8 record');
      continue;
    }
    const base = checkedBase(), reference = runScan(base, name);
    assert.equal(digest(reference.record), expected, name + ' base replay');
    compareScan(base, image, name, reference);
  }
  console.log(`${rows.length}/${rows.length} records passed`);
}
module.exports = { gate, digest };
