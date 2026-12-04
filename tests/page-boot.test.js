// The page's start-up decision (js/page-boot.js), without a page: which link it was opened with, and whether it runs
// isolated (the tour). For the tour every store is in memory and every service off, and the person's settings are not
// read at all (the saved machine's reader is never called); for every other page the plan is what the page did before
// the tour existed: the saved settings, the chosen media store, the other tabs told, the service worker, the install
// offer, and Claude where claudeOffered says so. The expected plans are written out here, not derived from the code.
// Run: node tests/page-boot.test.js
'use strict';
const Emu = require('./load')();
const { bootLink, bootPlan, ISOLATED_HASHES } = Emu;

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const J = JSON.stringify;
// a saved-machine reader that records whether it was asked
const reader = (machine) => { const r = () => { r.calls++; return machine; }; r.calls = 0; return r; };

const ISOLATED = { isolated: true, settings: 'memory', media: 'memory', mediaShare: false, keys: 'memory', claude: false, serviceWorker: false, install: false, persist: false, leaveGuard: true };
const NORMAL = { isolated: false, settings: 'saved', media: 'chosen', mediaShare: true, keys: 'saved', claude: true, serviceWorker: true, install: true, persist: true, leaveGuard: false };

// ---- the tour: ?demo=1 and ?demo=social ----
for (const [search, mode] of [['?demo=1', 'loop'], ['?demo=social', 'social'], ['?demo=1&machine=coco3&storage=fsa', 'loop']]) {
  const saved = reader('coco3');
  const link = bootLink(search, '', saved);
  check(`${search}: the tour runs (${mode}) and the person's saved machine is never read`, link.demo === mode && saved.calls === 0, J({ demo: link.demo, calls: saved.calls }));
  check(`${search}: no machine of the link's and no storage= (the tour is its own Dragon 64, in memory)`, link.machine === null && link.storage === null, J({ machine: link.machine, storage: link.storage }));
  for (const framed of [false, true]) {
    const plan = bootPlan(link, { framed });
    check(`${search}${framed ? ' (framed)' : ''}: isolated: settings, media, keys in memory; no other tab told, no Claude, no service worker, no install offer, no persist; the Leave guard on`,
      J(plan) === J(ISOLATED), J(plan));
  }
}

// ---- not the tour: what the page did before ----
{
  const saved = reader('coco3');
  const link = bootLink('', '', saved);
  check('a plain visit: the saved machine is read once, and is the fallback machine', saved.calls === 1 && link.demo === null && link.machine === null, J({ calls: saved.calls, demo: link.demo }));
  check('a plain visit, top level: the saved stores, other tabs told, Claude, the service worker, the install offer', J(bootPlan(link, { framed: false })) === J(NORMAL), J(bootPlan(link, { framed: false })));
  check('a plain visit in a frame: the same, but no Claude and its key in memory (claudeOffered: false)',
    J(bootPlan(link, { framed: true })) === J(Object.assign({}, NORMAL, { claude: false, keys: 'memory' })), J(bootPlan(link, { framed: true })));
  const nothing = reader(null);
  bootLink('?machine=mc10', '', nothing);
  check('a plain visit with no saved machine: still asked (and Dragon 64 is the fallback)', nothing.calls === 1);
}
{
  const link = bootLink('?embed=1', '', reader('coco'));
  check('an embed: the saved stores, no Claude, no service worker, no install offer (as before)',
    J(bootPlan(link, { framed: true })) === J(Object.assign({}, NORMAL, { claude: false, keys: 'memory', serviceWorker: false, install: false })), J(bootPlan(link, { framed: true })));
}
// a link that wins over the tour (tourWinner) is not isolated: it opens as it always did, and reads the saved machine
for (const [search, hash] of [['?demo=1&program=examples/liza.json', ''], ['?demo=1&embed=1', ''], ['?demo=1&app=claude', ''], ['?demo=1&rom=https://x.example/a.rom', ''], ['?demo=1', '#z=AAAA']]) {
  const saved = reader('dragon32');
  const link = bootLink(search, hash, saved);
  const plan = bootPlan(link, { framed: false });
  check(`${search}${hash}: something else opens instead of the tour, not isolated, and the saved machine is read`, link.demo === null && !plan.isolated && saved.calls === 1 && plan.settings === 'saved',
    J({ demo: link.demo, plan, calls: saved.calls }));
}
// demo= that is no tour: an error, and a normal page
{
  const link = bootLink('?demo=2', '', reader('coco'));
  check('?demo=2: no tour, a normal page', link.demo === null && !bootPlan(link, { framed: false }).isolated && link.errors.some((e) => /demo=2/.test(e)), J(link.errors));
}
check('the views the tour does not open on: Share, the Library, Add ROMs, the bug report (not the Debugger: the tour shows it)',
  J(ISOLATED_HASHES) === J(['#share', '#library', '#add-roms', '#bug-report']), J(ISOLATED_HASHES));

if (fail) { console.log(`\n${fail} FAILED`); process.exitCode = 1; } else console.log('\nall page-boot checks passed');
