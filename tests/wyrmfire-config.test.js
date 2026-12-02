// Run: node tests/wyrmfire-config.test.js
//
// WYRMFIRE's ?program= (js/config.js): its card (examples/wyrmfire/wyrmfire.json) is a card of one machine, so its
// link opens the Dragon 64 when the link names no machine (explicit > the card > detection); machine=<another model>
// is the link's own choice and is kept (the page then says WYRMFIRE runs on the Dragon 64); app=claude wins over it
// (an error, as program= with the chat always is: the chat opens). The card names the files the pin serves. A share
// link made while WYRMFIRE runs reads back to it.
const Emu = require('./load')();
const { WYRMFIRE_PIN } = require('../js/wyrmfire/pin.js');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const parse = (q, fb = 'coco3') => Emu.parseUrlConfig(q, fb);
const J = JSON.stringify;
const CARD = 'examples/wyrmfire/wyrmfire.json';
const e = Emu.programAt(CARD);

check('the card and the pin agree: the machine, its 64K, the engine and the level disk in drive 0', e && e.runs === 'wyrmfire' && e.builds.length === 1
  && e.builds[0].machine === WYRMFIRE_PIN.machine.id && e.builds[0].config.ram === WYRMFIRE_PIN.machine.config.ram
  && `${e.dir}/${e.builds[0].files.find((f) => f.put === 'memory').name}` === WYRMFIRE_PIN.files.engine.path
  && `${e.dir}/${e.builds[0].files.find((f) => f.put === 'drive' && f.drive === WYRMFIRE_PIN.machine.drive).name}` === WYRMFIRE_PIN.files.level.path, J(e && e.builds));
{
  const c = parse(`?program=${CARD}`);
  check('program=<WYRMFIRE\'s card>: the Dragon 64, WYRMFIRE, no errors (whatever the machine in use was)', c.machine === 'dragon64' && c.program === CARD && !c.errors.length, J(c));
  const same = parse(`?program=${CARD}&machine=dragon64`);
  check('... with machine=dragon64: fine', same.machine === 'dragon64' && same.program === CARD && !same.errors.length);
}
{
  const c = parse(`?program=${CARD}&machine=coco3`);
  check('... with machine=coco3: the link\'s machine is kept (explicit > the card), the program asked for still named', c.machine === 'coco3' && c.program === CARD && !c.errors.length, J(c));
  const s = new Emu.Session({ welcomeMenu: false });
  s.switchMachine('coco3', {}, { menu: false });
  let err = null;
  try { s.checkProgram(CARD); } catch (x) { err = x; }
  check('... and on the CoCo 3 the Session says WYRMFIRE runs on the Dragon 64', err instanceof Emu.SessionError && err.message === 'WYRMFIRE runs on the Dragon 64.', err && err.message);
}
{
  const c = parse(`?program=${CARD}&app=claude`);
  check('program=<WYRMFIRE> with app=claude: an error, the chat opens and WYRMFIRE does not', c.app === 'claude' && c.program === null
    && J(c.errors) === J([`program=${CARD} is ignored: app=claude opens instead`]), J(c));
  const both = parse(`?program=${CARD}&app=claude&machine=coco3`);
  check('... and the machine asked for is not overridden then', both.machine === 'coco3' && both.errors.length === 1, J(both));
}
check('a program= the index lacks is refused, in one short line', parse('?program=examples/doom.json').errors[0] === "program=examples/doom.json isn't one of the programs CLOADM brings", parse('?program=examples/doom.json').errors[0]);
{
  const url = Emu.buildUrl('https://cloadm.dev/play/', { program: CARD });
  check('buildUrl writes program=<WYRMFIRE\'s card> alone, and it reads back', url === `https://cloadm.dev/play/?program=${CARD}` && parse(new URL(url).search).program === CARD, url);
}

console.log(fail ? `${fail} FAILED` : 'all passed');
process.exitCode = fail ? 1 : 0;
