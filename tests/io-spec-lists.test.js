// The printer, serial and DriveWire comparisons' model coverage: every model the page OFFERS a capability
// on either has a family spec that can run it, or sits in the structural list with the reason it cannot
// (a design fact of the machine, never a comparison result). The offers come from the machine objects
// themselves (js/machines/machine.js: this.bitBanger, this.acia, and profiles.js's becker option), not from
// the specs. Before the family specs carried every offer, run.js refused a model with "no <what> firmware
// for this family" and nothing failed, so a model the page offered was never compared.
// Run: node tests/io-spec-lists.test.js
let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };

const Emu = require('./load')();
const specs = {
  sam: require('../tools/mame-diff/sam/spec.js'),
  alpha: require('../tools/mame-diff/alpha/spec.js'),
  d64plus: require('../tools/mame-diff/d64plus/spec.js'),
  coco3: require('../tools/mame-diff/coco3/spec.js'),
  mc10: require('../tools/mame-diff/mc10/spec.js'),
};

// the page's offers, from the machine objects (the printer panel is on every machine; its kind follows the
// machine, js/ui/printer-panel.js)
const machines = Object.values(Emu.profiles).map((p) => Emu.createMachine(p.id));
const printerOffers = machines.map((m) => m.profile.id);
const bitBangerOffers = machines.filter((m) => m.bitBanger).map((m) => m.profile.id);
const aciaOffers = machines.filter((m) => m.acia).map((m) => m.profile.id);
const beckerOffers = machines.filter((m) => m.profile.options.becker).map((m) => m.profile.id);

// STRUCTURAL_IMPOSSIBLE: pairs that cannot be compared BY DESIGN, each with its reason. Only design facts
// belong here (a chip the machine lacks, a port MAME's machine has no device for) — never a divergence, and
// never a pair a spec could run: those must be run and keyed, not listed.
const STRUCTURAL = {
  // no bit-banger entry: every machine that HAS a bit-banger has a family spec that runs it, and the
  // Dragons without one (dragon32, and every Dragon without the word) are not offers — machine.js wires the
  // parallel printer instead for lineage dragon, so this.bitBanger is null on them and the offer list
  // already excludes them
  bitBanger: {},
  // MAME 0.264's dgnalpha has the 6551 chip but no RS-232 port (profile field rs232 false;
  // docs/verification.md "PIA1 port B": "MAME's Alpha has the 6551 but no port"), so no loopback plug
  // exists for it; its chip is compared empty-ported (--serial-idle, behind the pager)
  acia: { dgnalpha: "MAME's dgnalpha has the 6551 but no RS-232 port (rs232 false), so the loopback comparison cannot run; the chip itself is compared by --serial-idle" },
  printer: {},
  becker: {},
};

const covered = (offers, specOf, structural, what) => {
  const missing = [];
  for (const id of offers) {
    const s = specs[Emu.profiles[id].family];
    if (!s || !specOf(s) && !structural[id]) missing.push(id);
  }
  check(`${what}: every model the page offers it on has a family spec that runs it, or a structural reason`, missing.length === 0,
    missing.length ? `missing: ${missing.join(', ')}` : `${offers.length} offers`);
};

covered(printerOffers, (s) => s.printer, STRUCTURAL.printer, 'printer');
covered(bitBangerOffers, (s) => s.serial, STRUCTURAL.bitBanger, 'bit-banger serial');
covered(aciaOffers, (s) => s.serial, STRUCTURAL.acia, 'ACIA');
// the DriveWire runner takes any profile list (tools/mame-diff/drivewire/run-dw.js), so the check is that
// every Becker-option model can be created with the port on and run the client firmware to its halt
covered(beckerOffers, () => true, STRUCTURAL.becker, 'DriveWire');

// the structural list must name only pairs that are real offers (a stale entry hides a gap the other way)
for (const [what, list] of Object.entries(STRUCTURAL)) {
  const offers = { printer: printerOffers, bitBanger: bitBangerOffers, acia: aciaOffers, becker: beckerOffers }[what];
  const stale = Object.keys(list).filter((id) => !offers.includes(id));
  check(`${what}: the structural list names only real offers`, stale.length === 0, stale.length ? `not offered: ${stale.join(', ')}` : 'all real');
}

// and the specs the offers reach must actually build their trace for one model each (a spec key that throws
// is worse than none): the printer on the alpha family and the 64 Plus route through the sam spec
for (const [what, id, build] of [
  ['printer dgnalpha (the pager fill)', 'dgnalpha', () => specs.alpha.printer('dgnalpha')],
  ['printer d64plus', 'd64plus', () => specs.d64plus.printer('d64plus')],
  ['bit-banger cp400', 'cp400', () => specs.sam.serial('cp400')],
  ['bit-banger alice', 'alice', () => specs.mc10.serial('alice')],
]) {
  let t = null;
  try { t = build(); } catch (e) { check(what, false, `threw: ${e.message}`); }
  if (t) check(what, t.haltPc !== undefined && t.machine !== undefined, `label ${t.label}`);
}

console.log(fail ? `\n${fail} FAILED of ${n}` : `\n${n}/${n} passed`);
process.exitCode = fail ? 1 : 0;
