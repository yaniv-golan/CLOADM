// The arrival card's words (js/arrival-text.js), every variant of the arrival review's approved copy table
// (0.4.3), word for word, and its rules: exactly one primary, always
// first; Run (▶) wherever something can start; no card asks the person to type a command; none offers to send a moment
// back. The expected strings are copied from the table, not produced by the code under test.
// Run: node tests/arrival-text.test.js
'use strict';
const Emu = require('./load')();

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const { arrivalCard, momentRomsCard, problemCard } = Emu;
const ids = (c) => [c.primary && c.primary.id, ...c.secondary.map((x) => x.id)].filter(Boolean).join(',');
const labels = (c) => [c.primary && c.primary.label, ...c.secondary.map((x) => x.label)].filter(Boolean).join(' | ');
const minor = (c) => c.minor.map((x) => x.label).join(' | ');
const is = (name, c, head, body, buttons, minorText = '', tone = 'arrival') => check(name, !!c && c.head === head && c.body === body && labels(c) === buttons && minor(c) === minorText && c.tone === tone,
  JSON.stringify(c && { head: c.head, body: c.body, buttons: labels(c), minor: minor(c), tone: c.tone }));

const moment = (extra = {}) => Object.assign({ kind: 'long', id: null, machine: 'Dragon 64', program: null, run: 'waiting' }, extra);
const file = (f, extra = {}) => Object.assign({ kind: 'long', id: null, machine: 'Dragon 64', program: null, run: 'waiting',
  file: Object.assign({ name: 'ESCAPE.CAS', kind: 'tape', family: 'dragon', machineName: 'Dragon 64', state: 'ready', at: null, drive: 0, steps: [], runLabel: 'run' }, f) }, extra);

// ---------------- moments ----------------
is('moment', arrivalCard(moment()), 'Someone sent you a Dragon 64',
  "It's paused exactly where they left it. It's your copy: nothing you do here changes theirs.", 'Run | Start from the beginning');
is('moment, short link: Report this link on the minor line', arrivalCard(moment({ kind: 'short', id: 'abcdEFGH' })), 'Someone sent you a Dragon 64',
  "It's paused exactly where they left it. It's your copy: nothing you do here changes theirs.", 'Run | Start from the beginning', 'Report this link');
is('moment of a bundled program', arrivalCard(moment({ program: '2048' })), 'Someone sent you 2048 on a Dragon 64',
  "It's paused exactly where they left it. It's your copy: nothing you do here changes theirs.", 'Run | Start from the beginning');
check('moment of an MC-10: "an MC-10" (the article by how the name is said)', arrivalCard(moment({ machine: 'MC-10' })).head === 'Someone sent you an MC-10'
  && arrivalCard(moment({ machine: 'MC-10', program: 'liza' })).head === 'Someone sent you LIZA on an MC-10' && momentRomsCard('MC-10', false).head === 'Someone sent you an MC-10');
is('moment of LIZA', arrivalCard(moment({ program: 'liza', machine: 'CoCo 2' })), 'Someone sent you LIZA on a CoCo 2',
  "It's paused exactly where they left it. It's your copy: nothing you do here changes theirs.", 'Run | Start from the beginning');
check('moment after Run: no card (the machine speaks for itself)', arrivalCard(moment({ run: 'done' })) === null);
is('moment, needs ROMs (the machine on screen)', momentRomsCard('Dragon 64', false), 'Someone sent you a Dragon 64',
  "It was made with the Dragon 64's BASIC, so it needs the Dragon 64 ROMs. Add them once and it opens here, paused where they left it.", 'Add ROMs… | Not now', 'What are ROMs?');
is('moment, needs ROMs (another machine than the one on screen)', momentRomsCard('Dragon 64', true), 'Someone sent you a Dragon 64',
  "It was made with the Dragon 64's BASIC, so it needs the Dragon 64 ROMs. Add them once and it opens here, paused where they left it.", 'Add ROMs… | Use the Dragon 64 without ROMs', 'What are ROMs?');

// ---------------- BASIC programs, type-ins ----------------
const basic = (b, extra = {}) => Object.assign({ kind: 'long', id: null, machine: 'Dragon 64', program: null, run: 'done', basic: Object.assign({ lines: 8, listed: true, source: null, name: 'Dragon 64', text: '10 PRINT' }, b) }, extra);
is('BASIC program, loaded', arrivalCard(basic({})), 'Someone sent you a BASIC program', "8 lines, listed on the screen. It isn't running yet.", 'Run');
is('... with a source', arrivalCard(basic({ source: 'Dragon User, June 1983, p. 34' })), 'Someone sent you a BASIC program from Dragon User, June 1983, p. 34',
  "8 lines, listed on the screen. It isn't running yet.", 'Run');
is('... one line', arrivalCard(basic({ lines: 1 })), 'Someone sent you a BASIC program', "1 line, listed on the screen. It isn't running yet.", 'Run');
is('... short link: Report this link', arrivalCard(basic({}, { kind: 'short', id: 'abcdEFGH' })), 'Someone sent you a BASIC program', "8 lines, listed on the screen. It isn't running yet.", 'Run', 'Report this link');
is('BASIC program, no BASIC ROM', arrivalCard(basic({ listed: false })), 'Someone sent you a BASIC program',
  '8 lines. To run it, this Dragon 64 needs its BASIC ROM; here is the listing meanwhile.', 'Add ROMs… | Copy the listing', 'What are ROMs?');
// the tour's listing (js/tour.js, ?demo=1): the same card as a link's, under its own head (no one sent it), and no
// Report: the card is no short link's. Both copies: without BASIC built in (today: the listing, Add ROMs…) and with it
is('the tour\'s listing, no BASIC ROM', arrivalCard(basic({ listed: false }, { kind: 'tour' })), 'A BASIC program, as a link brings it',
  '8 lines. To run it, this Dragon 64 needs its BASIC ROM; here is the listing meanwhile.', 'Add ROMs… | Copy the listing', 'What are ROMs?');
is('the tour\'s listing, BASIC built in (listed)', arrivalCard(basic({}, { kind: 'tour' })), 'A BASIC program, as a link brings it', "8 lines, listed on the screen. It isn't running yet.", 'Run');
check('the tour\'s head is its own: ARRIVAL_TEXT.tourProgramHead', Emu.ARRIVAL_TEXT.tourProgramHead === 'A BASIC program, as a link brings it');
check('the tour\'s listing never names a sender or a source, whatever the arrival holds', arrivalCard(basic({ source: 'Dragon User' }, { kind: 'tour', id: 'abcdEFGH' })).head === 'A BASIC program, as a link brings it'
  && arrivalCard(basic({ source: 'Dragon User' }, { kind: 'tour', id: 'abcdEFGH' })).minor.length === 0);
const ti = (t) => ({ kind: 'long', id: null, machine: 'Dragon 64', program: null, run: 'done', typeIn: Object.assign({ source: 'Dragon User, June 1983, p. 34', lines: 8, line: 0, state: 'ready' }, t) });
is('type-in, ready', arrivalCard(ti({})), 'A type-in from Dragon User, June 1983, p. 34', '8 lines, ready to be typed in for you, line by line, as from the magazine.', 'Type it in | All at once');
is('type-in, ready, no source', arrivalCard(ti({ source: null })), 'A type-in, sent to you', '8 lines, ready to be typed in for you, line by line, as from the magazine.', 'Type it in | All at once');
is('type-in, typing', arrivalCard(ti({ state: 'typing', line: 3 })), 'A type-in from Dragon User, June 1983, p. 34', 'Typing line 3 of 8… A key on the machine types the rest at once.', 'All at once');
is('type-in, done', arrivalCard(ti({ state: 'done' })), 'A type-in from Dragon User, June 1983, p. 34', 'All 8 lines are in.', 'Run');
is('type-in, done, one line', arrivalCard(ti({ state: 'done', lines: 1 })), 'A type-in from Dragon User, June 1983, p. 34', 'The line is in.', 'Run');

// ---------------- postcards, sources ----------------
const pc = (p) => ({ kind: 'long', id: null, machine: 'Dragon 64', program: null, run: 'done', postcard: Object.assign({ lines: 3, state: 'ready' }, p) });
is('postcard, ready', arrivalCard(pc({})), 'A postcard from LIZA', "Someone's chat with LIZA, 3 lines. Watch it again, then carry on the conversation.", 'Replay | Skip to the end');
is('postcard, replaying: Skip to the end alone', arrivalCard(pc({ state: 'replaying' })), 'A postcard from LIZA', "Someone's chat with LIZA, 3 lines. Watch it again, then carry on the conversation.", 'Skip to the end');
is('postcard, done', arrivalCard(pc({ state: 'done' })), 'A postcard from LIZA', 'Your turn: type to LIZA.', '');
const src = (x) => ({ kind: 'long', id: null, machine: 'Dragon 64', program: null, run: 'done', source: Object.assign({ name: 'fill.asm', lines: 9, state: 'ready' }, x) });
is('source, ready', arrivalCard(src({})), 'Someone sent you a program with its source', 'fill.asm, 9 lines, is open in the Assembler. Nothing runs until you press Run.', 'Run | Show source');
is('source, builds differently', arrivalCard(src({ state: 'mismatch' })), 'Someone sent you a program with its source',
  "fill.asm builds differently in this version of CLOADM, so it can't run here. You can still read it.", 'Show source');

// ---------------- program files ----------------
is('file: tape', arrivalCard(file({}, {}), { exts: ['.CAS', '.WAV'] }), 'Someone sent you ESCAPE.CAS, a tape', "It's in the tape deck, not started. Press Run to load and start it.", 'Run', 'For a real Dragon: | .CAS | .WAV');
// a tape its sender chose not to start (FileShares.open: loadsOnly, Run types only CLOAD or CLOADM): the card claims no start
is('file: tape, Run only loads it', arrivalCard(file({ loadsOnly: true }), { exts: ['.CAS', '.WAV'] }), 'Someone sent you ESCAPE.CAS, a tape', "It's in the tape deck, not started. Press Run to load it.", 'Run', 'For a real Dragon: | .CAS | .WAV');
is('file: binary, Run only loads it (EXEC), still "not started"', arrivalCard(file({ name: 'FILL.BIN', kind: 'program', at: 0x7000, loadsOnly: true })), 'Someone sent you FILL.BIN, a program', "It's loaded at $7000, not started.", 'Run');
is('file: disk on a Dragon (drive 1), Run', arrivalCard(file({ name: 'FILL.VDK', kind: 'disk' }), { exts: ['.VDK', '.DSK'] }), 'Someone sent you FILL.VDK, a disk',
  "It's in drive 1 for this visit only. It isn't added to your Library.", 'Run', 'For a real Dragon: | .VDK | .DSK');
is('file: disk with no program found: List the disk', arrivalCard(file({ name: 'FILL.VDK', kind: 'disk', runLabel: 'list' })), 'Someone sent you FILL.VDK, a disk',
  "It's in drive 1 for this visit only. It isn't added to your Library.", 'List the disk');
is('file: disk on a CoCo (drive 0)', arrivalCard(file({ name: 'FILL.DSK', kind: 'disk', family: 'coco' }), { exts: ['.DSK'] }), 'Someone sent you FILL.DSK, a disk',
  "It's in drive 0 for this visit only. It isn't added to your Library.", 'Run', 'For a real CoCo: | .DSK');
is('file: binary', arrivalCard(file({ name: 'FILL.BIN', kind: 'program', at: 0x7000 })), 'Someone sent you FILL.BIN, a program', "It's loaded at $7000, not started.", 'Run');
is('file: cartridge', arrivalCard(file({ name: 'GAME.ROM', kind: 'cartridge' }), { exts: ['.ROM'] }), 'Someone sent you GAME.ROM, a cartridge', "It's in the cartridge port, not started.", 'Run', 'For a real Dragon: | .ROM');
check('file, after Run: no card', arrivalCard(file({ state: 'running' }, { run: 'done' })) === null);
is('file, needs ROMs', arrivalCard(file({ state: 'needs-roms' }, { run: 'done' })), 'Someone sent you ESCAPE.CAS, a tape',
  'It runs on Microsoft BASIC, so it needs the Dragon 64 ROMs. Add them once and it opens here.', 'Add ROMs… | Not now', 'What are ROMs?');
is('file, needs the disk ROM', arrivalCard(file({ name: 'FILL.VDK', kind: 'disk', state: 'needs-dos', dos: 'DragonDOS', dosRom: 'DragonDOS' }, { run: 'done' })), 'Someone sent you FILL.VDK, a disk',
  'It runs on DragonDOS, so it needs the DragonDOS ROM. Add it once and it opens here.', 'Add ROMs… | Not now', 'What are ROMs?');
is('file, needs both (the machine\'s ROMs and the disk ROM named)', arrivalCard(file({ name: 'FILL.VDK', kind: 'disk', state: 'needs-both', dos: 'DragonDOS', dosRom: 'DragonDOS' }, { run: 'done' })), 'Someone sent you FILL.VDK, a disk',
  'It runs on DragonDOS, so it needs the Dragon 64 ROMs and the DragonDOS ROM. Add them once and it opens here.', 'Add ROMs… | Not now', 'What are ROMs?');

// ---------------- links that can't open ----------------
is('damaged', problemCard('damaged'), "This link didn't arrive whole", 'Part of it is missing, usually because a message or post cut it short. Ask the sender for it again, or for a short link.', 'OK', '', 'problem');
// a link cut short on the way: the same headline as a damaged one, its own sentence (truncated and damaged stay distinct)
is('cut short', problemCard('truncated'), "This link didn't arrive whole",
  'The app it came through cut it short, so part of it is missing. Ask the sender for a short link, or to send the file instead.', 'OK', '', 'problem');
check('cut short and damaged say different sentences', problemCard('truncated').body !== problemCard('damaged').body);
is('short link gone', problemCard('gone'), 'This short link no longer works', 'The sender removed it, or it never existed. Ask them to share it again.', 'OK', '', 'problem');
is('newer CLOADM', problemCard('newer'), 'This link was made by a newer CLOADM', 'Reload to update CLOADM, and it opens.', 'Reload', '', 'problem');
is('older CLOADM', problemCard('old'), 'This link was made by an older CLOADM', "It's from before 0.4.3, and doesn't open any more. Ask the sender for a new one.", 'OK', '', 'problem');
check('a failure with no reason of its own has no card (said as a status)', problemCard(undefined) === null && problemCard('network') === null);

// ---------------- the rules, over every card above ----------------
const all = [arrivalCard(moment()), arrivalCard(moment({ kind: 'short', id: 'abcdEFGH' })), momentRomsCard('Dragon 64', false), momentRomsCard('Dragon 64', true),
  arrivalCard(basic({})), arrivalCard(basic({ listed: false })), arrivalCard(ti({})), arrivalCard(ti({ state: 'typing', line: 2 })), arrivalCard(ti({ state: 'done' })),
  arrivalCard(pc({})), arrivalCard(pc({ state: 'done' })), arrivalCard(src({})), arrivalCard(src({ state: 'mismatch' })),
  arrivalCard(file({})), arrivalCard(file({ kind: 'disk', runLabel: 'list' })), arrivalCard(file({ kind: 'program', at: 0x3000 })), arrivalCard(file({ kind: 'cartridge' })),
  arrivalCard(file({ state: 'needs-roms' }, { run: 'done' })), problemCard('damaged'), problemCard('gone'), problemCard('newer'), problemCard('old'),
  arrivalCard(basic({ listed: false }, { kind: 'tour' })), arrivalCard(basic({}, { kind: 'tour' }))];
check('every card: a headline and one sentence', all.every((c) => c.head && !/[.]$/.test(c.head) && /[.]$/.test(c.body)), all.filter((c) => !(c.head && /[.]$/.test(c.body))).map((c) => c.head).join('; '));
check('every card: at most one primary, and it is first (the secondaries are never primary)', all.every((c) => !c.secondary.some((x) => x === c.primary)));
check('Run wherever something can start: the moment, a listed program, a typed-in type-in, a source, every placed file',
  ['run'].every(() => [all[0], all[4], all[8], all[11], all[13], all[15], all[16]].every((c) => c.primary && c.primary.id === 'run' && c.primary.label === 'Run')) && all[14].primary.label === 'List the disk');
check('no card asks the person to type a command (Run does it)', all.every((c) => !/\btype (RUN|CLOADM|CLOAD|DIR|EXEC|BOOT)\b/i.test(`${c.head} ${c.body}`)), all.map((c) => c.body).join(' / '));
check('no card offers to send it back, and no "Start over" (the moment\'s action is Start from the beginning)', all.every((c) => !/send it back|start over/i.test(labels(c))));
check('ids: the actions the page wires (js/ui/arrival.js)', ids(all[0]) === 'run,start' && ids(all[2]) === 'roms,notNow' && ids(all[3]) === 'roms,useWithout' && ids(all[5]) === 'roms,copyListing'
  && ids(all[6]) === 'typeIn,allAtOnce' && ids(all[9]) === 'replay,skipEnd' && ids(all[12]) === 'showSource' && ids(all[18]) === 'ok' && ids(all[20]) === 'reload', all.map(ids).join(' / '));

// ---------------- the Session's side: a link that can't open says which kind ----------------
(async () => {
  const s = new Emu.Session({ store: Emu.memoryStore() });
  s.switchMachine('dragon64', undefined, { menu: false });
  for (let i = 0; i < 5; i++) s.shownMachine.runFrame();
  const reason = async (hash, store) => { try { await s.readLink(hash, store); return 'opened'; } catch (e) { return e.linkReason || null; } };
  const good = await s.snapshotLink('https://cloadm.dev/play/');
  const z = new URL(good).hash;
  check('readLink: a link cut short says "truncated"', await reason(z.slice(0, 60)) === 'truncated');
  check('readLink: a changed link says "damaged"', await reason(`#z=${'A'.repeat(40)}`) === 'damaged');
  check('readLink: a link from before 0.4.3 says "old"', await reason(`#z=${Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]).toString('base64url')}`) === 'old');
  check('readLink: a link of a newer container says "newer"', await reason(`#z=${Buffer.from([9, 2, 3, 4, 5, 6, 7, 8]).toString('base64url')}`) === 'newer');
  const gone = { load: async () => { throw Object.assign(new Error('This short link was removed, or never existed.'), { status: 404 }); } };
  check('readLink: a short link the server no longer has says "gone"', await reason('#l=abcdEFGH.key', gone) === 'gone');
  const down = { load: async () => { throw Object.assign(new Error('The short-link service could not be reached.'), { status: 0 }); } };
  check('readLink: a network failure has no reason (no card: a status)', await reason('#l=abcdEFGH.key', down) === null);
  check('readLink: a whole link opens', await reason(z) === 'opened');
  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})();
