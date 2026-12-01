// The cartridge comparison specs' model lists: every model the page OFFERS each cartridge on is either in
// that setup's comparison list or in the spec's NOT_COMPARABLE list for it, with a reason. The offers come
// from the machines themselves (js/machines/profiles.js): the cartridge drawer on every machine with a
// cartridge port; the Multi-Pak on the profiles marked multiPak (Session.hasMultiPak). Before the lists
// were extended, the spec ran four models and silently refused the rest of the offers, so a model the page
// offered was never compared and nothing failed.
// Run: node tests/cart-spec-lists.test.js
const { CARTS, MULTIPAK, NOT_COMPARABLE, SETUPS } = require('../tools/mame-diff/cart/spec.js');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };

const hasCartPort = (m) => m.hasCartridgePort;
const multipakOffer = (p) => !!p.multiPak;

// the page's offers, from the machine objects themselves
const Emu = require('./load')();
const machines = Object.values(Emu.profiles).map((p) => Emu.createMachine(p.id));
const cartOffers = machines.filter(hasCartPort).map((m) => m.profile.id);
const multiOffers = machines.filter((m) => multipakOffer(m.profile)).map((m) => m.profile.id);

// gmc and orch90: every cartridge-port model
for (const [setup, offers] of [['gmc', cartOffers], ['orch90', cartOffers]]) {
  const list = SETUPS[setup].profiles;
  const missing = offers.filter((id) => !list.includes(id));
  check(`${setup}: every model the page offers a cartridge port on is in the comparison list`, missing.length === 0,
    missing.length ? `missing: ${missing.join(', ')}` : `${list.length} models`);
}

// multi: every multiPak-marked model
{
  const list = SETUPS.multi.profiles;
  const missing = multiOffers.filter((id) => !list.includes(id));
  check('multi: every model the page offers the Multi-Pak on is in the comparison list', missing.length === 0,
    missing.length ? `missing: ${missing.join(', ')}` : `${list.length} models`);
}

// banked: every cartridge-port model either in the list or in NOT_COMPARABLE with a reason
{
  const list = SETUPS.banked.profiles;
  const nc = NOT_COMPARABLE.banked.models;
  const missing = cartOffers.filter((id) => !list.includes(id) && !nc.includes(id));
  check('banked: every model the page offers a cartridge port on is in the list or the not-comparable list',
    missing.length === 0, missing.length ? `missing: ${missing.join(', ')}` : `${list.length} comparable, ${nc.length} not`);
  check('banked: the not-comparable list gives a reason', typeof NOT_COMPARABLE.banked.why === 'string' && NOT_COMPARABLE.banked.why.length > 0,
    NOT_COMPARABLE.banked.why || 'none');
}

// the exported lists agree with the setups they name
check('CARTS is gmc and orch90 list', SETUPS.gmc.profiles === CARTS && SETUPS.orch90.profiles === CARTS);
check('MULTIPAK is the multi list', SETUPS.multi.profiles === MULTIPAK);

const total = { n, fail };
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
