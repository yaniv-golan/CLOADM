// The mame-diff specs' ROM slots: every profile's every file must be present in the slots the install writes,
// including the chip ROMs the slot builders skip by construction (the 200-E's character generator). A spec
// that hands writeProfileRoms a slots object without a chip slot's image dies before any comparison, with
// fs.writeFile's "Received undefined" — the Hi-Res lockstep spec did exactly that on the 200-E (it built
// with slotData, which skips chip slots, where every other 200-E-capable sam spec builds with withChip).
// Run: node tests/mame-spec-slots.test.js
const path = require('path');
const { loadEmu } = require('../tools/mame-diff/lib/firmware.js');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };

// the sam spec's hiresLockstep build: its slots must carry an image for every file the profile names
const sam = require('../tools/mame-diff/sam/spec.js');
for (const [id, kind] of [['dragon200e', 'tandy'], ['dragon200e', 'max3'], ['dragon64', 'tandy'], ['coco', 'tandy']]) {
  const Emu = loadEmu(), profile = Emu.profiles[id];
  const t = sam.hiresLockstep(id, { kind });
  const named = profile.roms.flatMap((sl) => sl.files);
  const missing = named.filter((f) => t.files[f] == null);
  check(`${id} hires ${kind}: every ROM file the profile names is in the install set`, missing.length === 0,
    missing.length ? `missing: ${missing.join(', ')}` : `${named.length} files`);
}

const total = { n, fail };
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
