// The replay gate's own controls: the digest, the plan of its files and the vendored reference sources. The address
// map's controls, which run the scans, are tests/basic-replay-map-*.test.js. Never substitute an installed firmware.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { baseDir, baseSources, sourcesDigest } = require('./basic/replay-relocation.js');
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
// The replay files are the plan tools/basic-replay-shards.js makes from the rows' measured times, and together they
// replay every row exactly once: each row's shard is 0 (tests/basic/replay-long.js) or the number of one of the
// generated files basic-replay-part1..N.test.js, with no number missing and no file left over.
{
  const { problems, plan, BUDGET, LONG, FILE_RE } = require('../tools/basic-replay-shards.js');
  const { manifestRows } = require('./basic/replay-gate.js');
  assert.deepEqual(problems(), []);
  const rows = manifestRows();
  const parts = fs.readdirSync(__dirname).filter((f) => FILE_RE.test(f)).map((f) => Number(FILE_RE.exec(f)[1])).sort((a, b) => a - b);
  assert.deepEqual(parts, parts.map((_, i) => i + 1));
  assert.equal(new Set(rows.map((r) => r[0])).size, rows.length);
  assert.ok(rows.every((r) => Number.isInteger(r[1]) && (r[1] === 0 || parts.includes(r[1]))));
  assert.deepEqual([...new Set(rows.map((r) => r[1]))].filter((k) => k).sort((a, b) => a - b), parts);
  assert.deepEqual(rows.filter((r) => r[1] === 0).map((r) => r[0]).sort(), [...LONG].sort());
  assert.ok(fs.existsSync(path.join(__dirname, 'basic', 'replay-long.js')));
  // the plan itself, on hand-made times: longest first onto the emptiest file with room, a case over the budget in a
  // file of its own, a LONG case in shard 0, and the same plan whatever order the names come in
  const s = (names, times) => Object.fromEntries(plan(names, times).shard);
  assert.deepEqual(s(['a', 'b', 'c'], { a: 20, b: 10, c: 10 }), { a: 1, b: 2, c: 2 });
  assert.deepEqual(s(['y', 'x'], { x: BUDGET + 13, y: 1 }), { x: 1, y: 2 });
  assert.deepEqual(s(['c', 'b', 'a'], { a: 20, b: 10, c: 10 }), s(['a', 'b', 'c'], { a: 20, b: 10, c: 10 }));
  assert.equal(s([LONG[0], 'z'], { z: 1 })[LONG[0]], 0);
  assert.throws(() => plan(['q'], {}), /no time for q/);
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
// The refreshed rows are what --refresh-records makes: its pure refresh, run on the pinned reference build, gives each
// of its cases the manifest's digest, and the manifest's fidelity note is the tool's, word for word. (A changed count,
// frame or note in the tool without a refresh, or a hand-edited digest, fails here.)
{
  const { refreshedRows, REFRESH } = require('../tools/basic-replay-shards.js');
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, 'basic', 'replay-reference.json'), 'utf8'));
  const { groups } = require('./basic/replay-graphics.js');
  const { rows, fidelity } = refreshedRows(REFRESH.slice(0, 20));
  assert.deepEqual(rows.map(([name]) => name), ['time-gfx-c-arc', 'time-gfx-draw-scale', 'time-gfx-draw-x', 'time-gfx-paint', 'gfx-draw', 'dos-nodisk-load',
    'play-dotted-default', 'play-invalid-domain', 'play-octave-operators', 'play-substring-terminator', 'play-tempo-halves',
    'time-gfx-pcls', 'time-gfx-pcopy', 'gfx-color', 'gfx-defaults', 'gfx-pcopy',
    'gfx-getput', 'put-pattern-no-g', 'time-gfx-get', 'time-gfx-put']);
  assert.equal(groups.length, 5);
  const extra = [
    'draw-compass-moves', 'draw-variable-distances', 'gfx-circle', 'gfx-clip',
    'gfx-errors', 'gfx-line', 'gfx-paint', 'gfx-text-return',
    'paint-iso-39', 'paint-iso-40', 'paint-iso-comb', 'paint-iso-one',
    'paint-time-box', 'paint-time-circle', 'paint-time-comb', 'paint-time-lowstack',
    'paint-time-one', 'pmode1-screen1-marks', 'pmode4-screen0-marks', 'pmode4-screen1-marks',
    'put-pattern-not', 'put-pattern-preset', 'time-gfx-c-ratio', 'time-gfx-c',
    'time-gfx-draw-angle', 'time-gfx-draw-move', 'time-line-bf', 'time-line-box',
    'time-line-d45', 'time-line-h', 'time-line-preset', 'time-line-slope',
    'time-line-v',
  ];
  assert.deepEqual(groups.flat().sort(), [...extra].sort());
  assert.deepEqual(REFRESH.map(([name]) => name), rows.map(([name]) => name).concat(extra));
  for (const [name, d] of rows) assert.equal(m.cases.find((r) => r[0] === name)[2], d, `${name}: the manifest's digest is not --refresh-records'`);
  assert.equal(fidelity, 'tools/basic-replay-shards.js --refresh-records applies the five reviewed graphics timing edits, the bb21 quoted RUN error (package 11 item 1), five bb16 PLAY rows (package 13 item 1), five PCLS/PCOPY rows (package 21), four GET rows (package 22), then 42 graphics timing rows (package 25) to the pinned records.');
  assert.equal(m.fidelity, fidelity);
}
console.log('all replay controls passed');
