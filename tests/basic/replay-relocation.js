// Test instrumentation for the four low-RAM scans. The CPU always receives
// its own vectors and return PCs. Only the operand read of BASIC PEEK can see
// a relocated byte. The normal bus read still happens at its normal cycle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { buildBasic } = require('../../tools/build-basic.js');
const { runCase } = require('./harness.js');

// The reference build: the basic/ sources of tree 00371ee3 (commit fe4f5784), copied into replay-base/ so that the
// gate needs no git object outside the checkout (a squash, a shallow clone or an archive keeps working). The copy is
// pinned by its digest below and the image it builds by baseSha; either mismatch fails, nothing is skipped. tokens.json
// and the generated tables come from the build, as they always did, and baseSha covers them.
const baseDir = path.join(__dirname, 'replay-base');
const baseSources = '8598ea21de5efe512f820c6bb96542089b9c9a6e9b9f8c3b8d598ec9c61fb1e7';
const baseSha = '601ed0288a27905cbfe3d24bb52c1ef216e1eddac5c89615a28975960abc2172';
const scans = ['cas-cloadm2', 'ram-pointers2', 'time-loopb', 'time-ops'];
let cache = null;
// name, a newline, the file's SHA-256 and a newline, for each file in name order
function sourcesDigest(files) {
  const h = crypto.createHash('sha256');
  for (const name of [...files.keys()].sort()) h.update(name + '\n' + crypto.createHash('sha256').update(files.get(name)).digest('hex') + '\n');
  return h.digest('hex');
}
function baseSourcesRead() {
  if (!cache) {
    const files = new Map(fs.readdirSync(baseDir).map(name => [name, fs.readFileSync(path.join(baseDir, name))]));
    assert.equal(sourcesDigest(files), baseSources, 'tests/basic/replay-base/ differs from the pinned reference sources');
    cache = new Map([...files].map(([name, bytes]) => [name, bytes.toString('utf8')]));
  }
  return cache;
}
function baseline(edit = (_, text) => text) {
  const sources = baseSourcesRead();
  const build = buildBasic({ edit(file) {
    assert.ok(sources.has(file), 'no reference source for ' + file);
    return edit(file, sources.get(file));
  } });
  return build;
}
// The reference build, built and checked once per process (it is the same build every time).
let checked = null;
function checkedBase() {
  if (!checked) {
    const build = baseline();
    assert.equal(crypto.createHash('sha256').update(build.rom).digest('hex'), baseSha);
    checked = build;
  }
  return checked;
}
// Local labels delimit a prefix even when they emit no bytes. Never resume
// after a changed instruction until the next symbol starts its own prefix.
function blocks(build) {
  const result = new Map();
  let file, group;
  for (const line of build.listing) {
    if (file !== line.file) { file = line.file; group = null; }
    if (line.addr < 0x8000 || line.addr >= 0xC000) { group = null; continue; }
    const src = line.src.split(';')[0].trimEnd();
    if (!src || src.startsWith('*')) continue;
    const match = /^([A-Z_]\w*)\b/i.exec(src);
    const instruction = (match ? src.slice(match[0].length) : src).trim().replace(/\s+/g, ' ');
    if (/^(EQU|SET|ORG|INCLUDE)\b/.test(instruction)) continue;
    if (match) {
      group = [];
      result.set(match[1], group);
    }
    if (group && line.bytes?.length) group.push({ instruction, addr: line.addr, bytes: line.bytes });
  }
  return result;
}
function mapAddresses(oldBuild, newBuild) {
  const reference = blocks(oldBuild), map = new Map();
  for (const [name, now] of blocks(newBuild)) {
    const old = reference.get(name);
    if (!old) continue;
    for (let i = 0; i < Math.min(old.length, now.length); i++) {
      const a = old[i], b = now[i];
      if (a.instruction !== b.instruction || a.bytes.length !== b.bytes.length) break;
      const data = /^(FC[BNSCD]|FDB|RMB)\b/.test(a.instruction);
      for (let k = 0; k < a.bytes.length; k++) {
        if (data && a.bytes[k] !== b.bytes[k]) continue;
        const from = b.addr + k, to = a.addr + k;
        assert.ok(!map.has(from) || map.get(from) === to, 'ambiguous address mapping');
        map.set(from, to);
      }
    }
  }
  return map;
}
function loadPC(build, label) {
  const at = build.symbols.get(label);
  const row = build.listing.find(l => l.addr >= at && l.addr < at + 12 && /^\s*LDB\s+,X\b/.test(l.src));
  assert.ok(row, 'PEEK operand read absent');
  return row.addr;
}
function observe(build, map, peeks) {
  const s = build.symbols, peek = loadPC(build, 'PEEK');
  const writes = build.listing.filter(l => l.bytes?.length);
  function storeAt(label, instruction, span) {
    const start = s.get(label);
    const sites = writes.filter(l => l.addr >= start && l.addr < start + span && instruction.test(l.src));
    assert.equal(sites.length, 1, label + ' store');
    return sites[0].addr;
  }
  const slots = storeAt('COLD2', /^\s*STD\s+,U\+\+/, 15);
  const hook = storeAt('CGCOPY', /^\s*STD\s+,U\+\+/, 8);
  const defaults = storeAt('COLDSET', /^\s*STU\s+B,Y/, 12);
  const named = new Set(writes.filter(l => /^\s*ST[UXD]\s+<(NXRET|EXECAD|GMENT)\b/.test(l.src)).map(l => l.addr));
  return m => {
    const c = m.cpu, tags = new Map();
    function tag(at, value) {
      if (at < 0 || at + 1 >= 0x8000 || value < 0x8000 || value >= 0xC000) return;
      const word = { at, value };
      tags.set(at, word);
      tags.set(at + 1, word);
    }
    m.busTaps.addWriteTap({ start: 0, end: 0x7FFF }, addr => {
      const word = tags.get(addr);
      if (word) { tags.delete(word.at); tags.delete(word.at + 1); }
    });
    const store = c.write16;
    c.write16 = function (addr, value) {
      store.call(this, addr, value);
      const pc = this.opPc;
      if (named.has(pc) || pc === slots || pc === s.get('USRSEED') ||
          (pc === hook && addr === s.get('CGHOOK') + 1) ||
          (pc === defaults && (addr === s.get('GMENT') || addr === s.get('EXECAD')))) tag(addr, value);
    };
    // pushS16 is used for calls, PSHS and hardware frames. In a full IRQ
    // frame only the first word is the return PC. FIRQ pushes just one word.
    let frameTop = null;
    const pushAll = c.pushAll;
    c.pushAll = function () {
      frameTop = this.s;
      try { return pushAll.call(this); } finally { frameTop = null; }
    };
    const push = c.pushS16;
    c.pushS16 = function (value) {
      const allowed = frameTop === null || this.s === frameTop;
      push.call(this, value);
      if (allowed) tag(this.s, value);
    };
    const read = c.read8;
    c.read8 = function (addr) {
      let byte = read.call(this, addr);
      if (this.executing && this.opPc === peek && addr === this.x) {
        const word = tags.get(addr);
        if (map && word) {
          const translated = map.get(word.value);
          assert.ok(translated !== undefined,
            'unmapped ROM address $' + word.value.toString(16) + ' visible at RAM $' + addr.toString(16));
          byte = addr === word.at ? translated >> 8 : translated & 255;
        }
        peeks.push(addr * 256 + byte);
      }
      return byte;
    };
  };
}
function runScan(build, name, map) {
  const text = fs.readFileSync(path.join(__dirname, 'cases', name + '.bas'), 'utf8'), peeks = [];
  const record = runCase(build.rom, text, { observe: observe(build, map, peeks) });
  assert.equal(record.status, 'ok');
  return { record, peeks };
}
function compareScan(base, trial, name, reference) {
  const result = runScan(trial, name, mapAddresses(base, trial));
  assert.deepEqual(result.record, reference.record, name + ': translated record');
  assert.equal(result.peeks.length, reference.peeks.length, name + ': PEEK count');
  // A swap can conserve the scan sum AND leave every screen line unchanged.
  for (let i = 0; i < result.peeks.length; i++) assert.equal(result.peeks[i], reference.peeks[i], name + ' PEEK ' + i);
  return result;
}
module.exports = { baseDir, baseSources, sourcesDigest, checkedBase, baseline, mapAddresses, observe, runScan, compareScan, scans };
