// Keep the original controls together and check the added rows in independent suites.
// The central check asserts that these groups partition all additional refresh entries.
const assert = require('node:assert/strict');
const { REFRESH, refreshedRows } = require('../../tools/basic-replay-shards.js');
const groups = [
  ['time-line-bf'],
  ['paint-time-lowstack', 'gfx-errors', 'time-line-h', 'time-line-v', 'pmode4-screen1-marks', 'paint-iso-one', 'put-pattern-preset', 'draw-compass-moves'],
  ['gfx-line', 'time-gfx-c-ratio', 'gfx-clip', 'paint-time-one', 'time-gfx-draw-move', 'time-line-slope', 'time-gfx-draw-angle', 'draw-variable-distances'],
  ['gfx-paint', 'time-line-box', 'gfx-text-return', 'paint-time-box', 'time-line-d45', 'paint-iso-40', 'paint-iso-comb', 'put-pattern-not'],
  ['gfx-circle', 'paint-time-comb', 'time-gfx-c', 'paint-time-circle', 'time-line-preset', 'pmode1-screen1-marks', 'paint-iso-39', 'pmode4-screen0-marks'],
];
function checkGroup(i) {
  const m = require('./replay-reference.json');
  const selection = groups[i].map(n => REFRESH.find(([name]) => name === n));
  const { rows } = refreshedRows(selection);
  assert.deepEqual(rows.map(([n]) => n), groups[i]);
  for (const [name, d] of rows) assert.equal(m.cases.find(r => r[0] === name)[2], d, name);
}
module.exports = { groups, checkGroup };
