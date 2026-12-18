// In bb18 PRINT switches the display to text. Check the exact RGBA hash
// after reverting just the changed decimal cells on a separate machine.
// Nothing writes into the tested machine. The ordinary replay still checks
// the complete new shot and the original graphics pages.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { Basic, runCase } = require('./basic/harness.js');
const { graphics } = require('../tools/basic-graphics-timing.js');
const { rom } = require('../tools/build-basic.js').buildBasic();
const shot = Basic.prototype.shot;
const copy = new Basic(rom);
let checked = 0;
const rows = {
  box: [[257, 241], [194, 194]],
  circle: [[274, 267], [214, 212]],
  comb: [[1126, 1057], [830, 826]],
  lowstack: [null, [1821, 1820]],
  one: [[265, 259], [263, 263]],
};
for (const [kind, counts] of Object.entries(rows)) {
  const name = 'paint-time-' + kind;
  let index = 0;
  Basic.prototype.shot = function (label) {
    const current = shot.call(this, label);
    const i = index++;
    const edit = graphics[name].edits.find(([field]) => field === 'shots.' + i + '.sha256');
    if (!edit) {
      assert.equal(label, 'paint-time-lowstack-4');
      return current;
    }
    assert.equal(current.sha256, edit[2]);
    assert.equal(this.graphicsShown(), false);
    copy.m.loadState(this.m.saveState());
    const ram = copy.m.ram;
    // After BREAK and the second RUN, the first TIMER line is five rows higher.
    for (let k = 0; k <= i; k++) {
      if (!counts[k]) continue;
      const [old, now] = counts[k].map(String);
      assert.equal(old.length, now.length);
      const line = 0x400 + (14 - (i - k) * 5) * 32;
      assert.equal(ram[line], 0x54);
      assert.equal(ram[line + 1], 0x60);
      for (let j = 0; j < now.length; j++) {
        const addr = line + 2 + j;
        assert.equal(ram[addr], 0x70 + Number(now[j]));
        ram[addr] = 0x70 + Number(old[j]);
      }
    }
    copy.run(2);
    assert.equal(shot.call(copy, label).sha256, edit[1], label);
    checked++;
    return current;
  };
  try {
    const r = runCase(rom, fs.readFileSync(path.join(__dirname, 'basic/cases', name + '.bas'), 'utf8'));
    assert.equal(r.status, 'ok');
    assert.equal(index, 2);
    assert.deepEqual(r.transcript.filter(t => /^T \d+$/.test(t)), counts.filter(Boolean).map(pair => 'T ' + pair[1]));
  } finally {
    Basic.prototype.shot = shot;
  }
}
assert.equal(checked, 9);
console.log('all nine TIMER digit comparisons passed');
