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
const CASES = path.join(__dirname, 'cases');
// The manifest's rows, after checking that they name every case but the local-only ones, each once.
function manifestRows() {
  const rows = require('./replay-reference.json').cases;
  const files = fs.readdirSync(CASES).filter(f => f.endsWith('.bas') &&
    !/^# local-only\b/m.test(fs.readFileSync(path.join(CASES, f), 'utf8'))).map(f => f.slice(0, -4)).sort();
  assert.deepEqual(rows.map(row => row[0]).sort(), files);
  return rows;
}
// One row: a case's record on the image against its reference digest. The four scans read ROM addresses out of RAM,
// so they are checked through the reference build's own run and the translated re-run instead of a raw digest.
function checkRow(image, name, expected) {
  if (!scans.includes(name)) {
    const raw = runCase(image.rom, fs.readFileSync(path.join(CASES, name + '.bas'), 'utf8'));
    assert.equal(digest(raw), expected, name + ' differs from its reference record');
    return;
  }
  const base = checkedBase(), reference = runScan(base, name);
  assert.equal(digest(reference.record), expected, name + ' base replay');
  compareScan(base, image, name, reference);
}
// The rows of one shard (tools/basic-replay-shards.js assigns them), on the current build; -> how many.
function gate(part) {
  const image = buildBasic();
  const rows = manifestRows().filter(row => row[1] === part);
  assert.ok(rows.length, 'shard ' + part + ' has no rows');
  for (const [name, , expected] of rows) checkRow(image, name, expected);
  return rows.length;
}
module.exports = { gate, digest, checkRow, manifestRows };
