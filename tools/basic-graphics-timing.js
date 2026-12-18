// Timing edits relative to 6c315719 after all earlier reviewed changes.
// The old digest covers the full record. No value is taken from the image being tested.
const assert = require('node:assert/strict');
const graphics = {
  'gfx-getput': {
    before: '346355d77f3a6dd7329ead920ac651f6498d3884296d0481dbde8707a60831f5',
    edits: [
      ['frames', 8771, 8765],
    ],
  },
  'put-pattern-no-g': {
    before: 'a5bd324da4ff89841ae25ca57cd628009552602d892ea8874d4ad22ae15227ae',
    edits: [
      ['frames', 2097, 2096],
    ],
  },
  'put-pattern-not': {
    before: '2adb8b459859d3bf67a79e52911616de5955fe3f42be61c169a89af62e09ac89',
    edits: [
      ['frames', 2136, 2135],
    ],
  },
  'put-pattern-preset': {
    before: '83f2620cb7fc64b0c390776322fb9050e9004cf4b7f403717b38ec406881b4c9',
    edits: [
      ['frames', 2155, 2154],
    ],
  },
  'time-gfx-get': {
    before: '8b8ded218f31321f887d53b8e5bd6b3d98f79bd963dbc1e2c67abb640a8e0cdb',
    edits: [
      ['transcript.0', ' 305', ' 304'],
      ['transcript.1', ' 630', ' 629'],
      ['flags.0.frame', 2927, 2925],
      ['flags.1.frame', 2927, 2925],
      ['frames', 2949, 2947],
      ['clears.0.frame', 2927, 2925],
    ],
  },
  'time-gfx-put': {
    before: '5a584c2cd1d29638d4ccba49cc25c6bcd3d4c3df4b13a1819ccb4b350742dbce',
    edits: [
      ['transcript.2', ' 592', ' 573'],
      ['transcript.3', ' 595', ' 548'],
      ...Array.from({ length: 23 }, (_, i) => ['flags.' + i + '.frame', 3398, 3332]),
      ['frames', 3420, 3354],
      ['clears.0.frame', 3398, 3332],
    ],
  },
};
function applyTiming(name, record, digest) {
  if (graphics[name]) {
    const { before, edits } = graphics[name];
    assert.equal(digest(record), before, name + ' before the graphics timing change');
    for (const [field, oldValue, newValue] of edits) {
      const keys = field.split('.'), key = keys.pop();
      const parent = keys.reduce((obj, k) => obj[k], record);
      assert.equal(parent[key], oldValue, name + ' ' + field);
      parent[key] = newValue;
    }
  }
  return [name, digest(record)];
}
module.exports = { graphics, applyTiming };
