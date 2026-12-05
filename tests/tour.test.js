// The tour (js/tour.js, ?demo=1 and ?demo=social), without a page: its scenes and their frames, the captions in order
// with each line's frames, the copy with and without BASIC built in, which link wins over the tour (through
// parseUrlConfig), the hold before frame 0 (the page's WYRMFIRE preload, then WYRMFIRE's warm-up with its title skipped),
// the social cut's one pass (and what the page hears as it plays: each scene, the Debugger's panel, each step), the phone
// layout's numbers and the order its Debugger shows one panel at a time in (tourPanelAt), and the tour itself played on
// a Session with the memory stores for two passes: the SHA-256 of the picture at each scene's first and last frame is
// the same on both passes and the same as tests/fixtures/tour-frames.json. The expected frames and words are copied
// from the tour's design table, not produced by the code under test.
// Run: node tests/tour.test.js            (--update writes tests/fixtures/tour-frames.json from this run: only for an
//                                          intended change to what the tour shows, said in the commit message)
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const Emu = require('./load')();

const ROOT = path.join(__dirname, '..');
const FIXTURE = path.join(__dirname, 'fixtures', 'tour-frames.json');
const UPDATE = process.argv.includes('--update');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const J = JSON.stringify;
const read = (f) => new Uint8Array(fs.readFileSync(path.join(ROOT, f)));
const { tourScenes, tourCaptions, tourEvents, tourCopy, tourMode, captionAt, asmTypedAt, TourRunner, TOUR_TEXT, TOUR_BREAKPOINT, TOUR_FRAMES, parseUrlConfig } = Emu;
// the pixels of the screen's bottom band (rows 186-209 of the picture, where the level's status bar is: AMMO, HEALTH, KEY, MAP) that
// are not the band's most common colour: none on a blank band, the status bar's letters and lines on the level
const hudLit = (s) => {
  const f = s.shownMachine.render(), count = new Map();
  for (let y = 186; y < 210; y++) for (let x = 40; x < 280; x++) { const v = f.data[y * f.width + x]; count.set(v, (count.get(v) || 0) + 1); }
  return 24 * 240 - Math.max(...count.values());
};
const picture = (s) => { const f = s.shownMachine.render(); return crypto.createHash('sha256').update(Buffer.from(f.data.buffer, f.data.byteOffset, f.data.byteLength)).update(J(Array.from(f.table || []))).digest('hex'); };

// ---------------- the words (the design's copy, word for word) ----------------
const W = {
  wyrmfire: "WYRMFIRE: a Doom-format level on a Dragon 64's 6809.",
  wyrmfireRoms: "Freedoom's level, built-in firmware: no ROMs needed.",
  display: 'CRT · composite, or Sharp · RGB: the same frames.',
  debugger: 'Stop it anywhere: registers, memory, one instruction at a time.',
  mame: 'The 6809 is checked against MAME 0.264, instruction by instruction and cycle by cycle.',
  mameShort: 'Checked against MAME, instruction by instruction.',
  assembler: 'A 6809 assembler built in: type, assemble, run.',
  liza: 'LIZA, a chatbot in 6809 code, written for this project.',
  games: 'New games for an old machine. Nothing to install.',
  listingA: ['A BASIC program from a link shows its listing.', 'To run BASIC, add your own ROMs.'],
  listingB: ['A BASIC program from a link: Run, and it runs.', 'BASIC built in: no ROMs needed.'],
  end: 'cloadm.dev · Dragon, CoCo and MC-10 in your browser.',
  socialA: 'cloadm.dev · no ROMs needed. Add yours for BASIC.',
  socialB: 'cloadm.dev · BASIC built in. No ROMs needed.',
};
check('the MAME line names the 6809, not "the CPU"', TOUR_TEXT.mame === W.mame && !Object.values(TOUR_TEXT).some((t) => /\bthe CPU\b/i.test(t)), TOUR_TEXT.mame);
const copyA = tourCopy(false), copyB = tourCopy(true);
check('no BASIC built in: the listing scene says it shows its listing and how to run BASIC; the social cut\'s card', J(copyA.listing) === J(W.listingA) && copyA.socialEnd === W.socialA, J(copyA));
check('BASIC built in: Run, and it runs; the social cut\'s card', J(copyB.listing) === J(W.listingB) && copyB.socialEnd === W.socialB, J(copyB));
check('the loop\'s end card is the same either way', TOUR_TEXT.endCard === W.end && [false, true].every((basic) => tourEvents('loop', { basic }).find((e) => e.do === 'endCard' && e.text).text === W.end));
// the runner keeps the tour's own clock: nothing in it reads the wall clock or waits on a timer (the frame hashes below
// would show a clock that drifts; this says where, before a run)
const tourSource = fs.readFileSync(path.join(ROOT, 'js/tour.js'), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
const clocks = tourSource.match(/performance\.now|\bDate\b|setTimeout|setInterval|requestAnimationFrame/g);
check('js/tour.js reads no clock and sets no timer (performance.now, Date, setTimeout, setInterval, requestAnimationFrame)', !clocks, J(clocks));

// ---------------- scenes and captions: [text, first frame, frame after the last] ----------------
const caps = (mode, opts) => tourCaptions(mode, opts).map((c) => [c.text, c.start, c.end]);
const LOOP = [[W.wyrmfire, 0, 500], [W.wyrmfireRoms, 500, 1000], [W.display, 1000, 1400], [W.debugger, 1400, 1850], [W.mame, 1850, 2300],
  [W.assembler, 2300, 3100], [W.liza, 3100, 3800], [W.games, 3800, 4900], [W.listingA[0], 4900, 5250], [W.listingA[1], 5250, 5600]];
check('loop: the captions in order, each line its frames (a two-line scene halves its frames)', J(caps('loop')) === J(LOOP), J(caps('loop')));
check('loop with BASIC built in: the listing scene\'s two lines change, nothing else', J(caps('loop', { basic: true })) === J([...LOOP.slice(0, 8), [W.listingB[0], 4900, 5250], [W.listingB[1], 5250, 5600]]));
const NOGL = [[W.wyrmfire, 0, 700], [W.wyrmfireRoms, 700, 1400], ...LOOP.slice(3)];
check('no WebGL: no Display scene; WYRMFIRE has frames 0-1399, 700 a line', J(caps('loop', { webgl: false })) === J(NOGL), J(caps('loop', { webgl: false })));
const SOCIAL = [[W.wyrmfire, 0, 400], [W.display, 400, 500], [W.mameShort, 500, 850], [W.liza, 850, 1100], [W.games, 1100, 1400]];
check('social: the captions in order, the short MAME line', J(caps('social')) === J(SOCIAL), J(caps('social')));
const ids = (mode, opts) => tourScenes(mode, opts).map((s) => `${s.id}:${s.start}-${s.end}`).join(' ');
check('loop: eight scenes cover the 6000 frames (2 minutes at 50 fps), end to end', ids('loop') === 'wyrmfire:0-1000 display:1000-1400 debugger:1400-2300 assembler:2300-3100 liza:3100-3800 games:3800-4900 listing:4900-5600 end:5600-6000'
  && TOUR_FRAMES.loop === 6000, ids('loop'));
check('social: six scenes cover its 1500 frames (30 s); no Assembler and no listing', ids('social') === 'wyrmfire:0-400 display:400-500 debugger:500-850 liza:850-1100 games:1100-1400 end:1400-1500' && TOUR_FRAMES.social === 1500, ids('social'));
check('captionAt: the line of the frame, none in the end scene', captionAt('loop', 0) === W.wyrmfire && captionAt('loop', 1849) === W.debugger && captionAt('loop', 1850) === W.mame && captionAt('loop', 5600) === null && captionAt('social', 1450) === null);
check('tourMode: 1 is the loop, social the cut, nothing else is a tour', tourMode('1') === 'loop' && tourMode('social') === 'social' && [null, '', '0', 'true', 'Social', 'loop', '__proto__'].every((v) => tourMode(v) === null));

// ---------------- the events: when the flip, the Debugger and the Assembler happen ----------------
const evs = (mode, opts, what) => tourEvents(mode, opts).filter((e) => e.do === what).map((e) => e.frame);
check('the flip: Sharp at 1100, CRT again at 1300 (social: 420 and 480)', J(tourEvents('loop').filter((e) => e.do === 'view' && e.frame).map((e) => [e.frame, e.view])) === J([[1100, 'sharp'], [1300, 'crt']])
  && J(tourEvents('social').filter((e) => e.do === 'view' && e.frame).map((e) => [e.frame, e.view])) === J([[420, 'sharp'], [480, 'crt']]));
check('no WebGL: no flip at all', evs('loop', { webgl: false }, 'view').every((f) => f === 0));
check('the Debugger: open at 1400, the breakpoint 150 frames later, 6 steps about 88 frames apart, then on', J(evs('loop', {}, 'break')) === J([1550]) && J(evs('loop', {}, 'step')) === J([1638, 1726, 1814, 1902, 1990, 2078])
  && J(evs('loop', {}, 'resume')) === J([2166]) && J(tourEvents('loop').filter((e) => e.do === 'debugger').map((e) => [e.frame, e.open])) === J([[1400, true], [3100, false]]));
check('social Debugger: the breakpoint at 525, 3 steps 75 frames apart, then on', J(evs('social', {}, 'break')) === J([525]) && J(evs('social', {}, 'step')) === J([600, 675, 750]) && J(evs('social', {}, 'resume')) === J([825]));
check('the breakpoint is WYRMFIRE\'s main loop, $48B8', tourEvents('loop').find((e) => e.do === 'break').address === 0x48B8 && TOUR_BREAKPOINT === 0x48B8);
check('Assemble & run at 2800, the typing done by then', J(evs('loop', {}, 'assemble')) === J([2800]) && asmTypedAt('loop', 2299, 300) === 0 && asmTypedAt('loop', 2300, 300) === 0 && asmTypedAt('loop', 2780, 300) === 300
  && asmTypedAt('loop', 2799, 300) === 300 && asmTypedAt('social', 2500, 300) === 0);
let mono = true; for (let f = 2300; f < 2800; f++) if (asmTypedAt('loop', f + 1, 300) < asmTypedAt('loop', f, 300)) mono = false;
check('the typing only moves forward', mono);
check('WYRMFIRE\'s keys stop when the Debugger opens (every key that goes down goes up by then)', (() => {
  for (const mode of ['loop', 'social']) {
    const open = tourScenes(mode).find((s) => s.id === 'debugger').start, held = new Set();
    for (const e of tourEvents(mode)) if (e.do === 'key' && e.frame <= open) { if (e.down) held.add(e.key); else held.delete(e.key); }
    if (held.size || tourEvents(mode).some((e) => e.do === 'key' && e.frame > open)) return false;
  }
  return true;
})());
check('WYRMFIRE starts in the warm-up, before frame 0; the loop\'s end scene switches on again, to the welcome menu', J(tourEvents('loop').filter((e) => e.do === 'powerOn' || e.do === 'program').map((e) => [e.frame, e.do, e.path || null]))
  === J([[3100, 'program', 'examples/liza.json'], [3800, 'program', 'examples/minesweeper.json'], [5600, 'powerOn', null], [5600, 'program', 'examples/welcome.json']])
  && J(tourEvents('social').filter((e) => e.do === 'powerOn' || e.do === 'program').map((e) => [e.frame, e.path])) === J([[850, 'examples/liza.json'], [1100, 'examples/minesweeper.json']]));
check('the warm-up: ENTER at frame 150, once the title is up, let go at 154, 340 frames in all', J(Emu.TOUR_WARMUP) === J({ enter: 150, release: 154, frames: 340 }));

// ---------------- the phone layout's numbers and its one-panel order (js/ui/tour.js, play/index.html .tour-phone) ----------------
const { tourPanelAt, TOUR_PHONE } = Emu;
check('the phone layout: a window 700 px wide or less; the loop\'s disassembly 5 lines with the PC on the 3rd, the social cut\'s 3 with it on the 2nd',
  TOUR_PHONE.query === '(max-width: 700px)' && J(TOUR_PHONE.dis) === J({ loop: { lines: 5, pcLine: 3 }, social: { lines: 3, pcLine: 2 } }), J(TOUR_PHONE));
// [first frame, panel] runs over a scene's frames
const runs = (mode, opts) => { const out = []; for (let f = 0; f < TOUR_FRAMES[mode]; f++) { const v = tourPanelAt(mode, f, opts); if (!out.length || out[out.length - 1][1] !== v) out.push([f, v]); } return out; };
check('one panel at a time (loop): the screen while it runs to the breakpoint, the registers for the first 3 steps, the disassembly for the last 3, the screen once it runs on; none outside the Debugger',
  J(runs('loop')) === J([[0, null], [1400, 'screen'], [1550, 'registers'], [1902, 'disassembly'], [2166, 'screen'], [2300, null]]), J(runs('loop')));
check('one panel at a time (social): the screen, the registers from the breakpoint, the disassembly from the 3rd step, the screen once it runs on',
  J(runs('social')) === J([[0, null], [500, 'screen'], [525, 'registers'], [750, 'disassembly'], [825, 'screen'], [850, null]]), J(runs('social')));
check('one panel at a time without WebGL: the same frames (the Debugger scene does not move)', J(runs('loop', { webgl: false })) === J(runs('loop')));

// ---------------- which link wins over the tour (parseUrlConfig) ----------------
const P = (q, hash = '') => parseUrlConfig(q, 'dragon64', { hash });
const winners = [
  ['#z= link', '?demo=1', '#z=AAAA', 'demo=1 is ignored: the share link opens instead'],
  ['#l= link', '?demo=social', '#l=abcd.efgh', 'demo=social is ignored: the share link opens instead'],
  ['program=', '?demo=1&program=examples/liza.json', '', 'demo=1 is ignored: program=examples/liza.json opens instead'],
  ['app=claude', '?demo=1&app=claude', '', 'demo=1 is ignored: app=claude opens instead'],
  ['nitros9=', '?demo=1&nitros9=1', '', 'demo=1 is ignored: nitros9=1 opens instead'],
  ['embed=1', '?demo=1&embed=1', '', 'demo=1 is ignored: embed=1 opens instead'],
  ['load=', '?demo=1&load=https://x.org/a.bin', '', 'demo=1 is ignored: load=https://x.org/a.bin opens instead'],
  ['tape=', '?demo=1&tape=https://x.org/a.cas', '', 'demo=1 is ignored: tape=https://x.org/a.cas opens instead'],
  ['cart=', '?demo=1&cart=https://x.org/a.rom', '', 'demo=1 is ignored: cart=https://x.org/a.rom opens instead'],
  ['disk=', '?demo=1&disk=https://x.org/a.vdk', '', 'demo=1 is ignored: disk=https://x.org/a.vdk opens instead'],
  ['rom=', '?demo=1&rom=https://x.org/b.rom', '', 'demo=1 is ignored: rom=https://x.org/b.rom opens instead'],
];
for (const [name, q, hash, line] of winners) {
  const c = P(q, hash);
  check(`${name} wins over the tour: no tour, and the line says so`, c.demo === null && c.errors.includes(line), J(c.errors));
}
// each pair of neighbours in the order, both present: the earlier one is named
const PAIRS = [
  // (app= and program= both: the chat opens, program= put aside by parseUrlConfig, and the tour names the app)
  ['app= over program=', '?demo=1&program=examples/liza.json&app=claude', 'app=claude'],
  ['program= over nitros9=', '?demo=1&program=examples/liza.json&machine=coco3&nitros9=1', 'program=examples/liza.json'],
  ['app= over nitros9=', '?demo=1&app=claude&machine=coco3&nitros9=1', 'app=claude'],
  ['nitros9= over embed=1', '?demo=1&machine=coco3&nitros9=1&embed=1', 'nitros9=1'],
  ['embed=1 over load=', '?demo=1&embed=1&load=https://x.org/a.bin', 'embed=1'],
  ['load= over rom=', '?demo=1&rom=https://x.org/b.rom&load=https://x.org/a.bin', 'load=https://x.org/a.bin'],
];
for (const [name, q, what] of PAIRS) {
  const c = P(q), lines = c.errors.filter((e) => e.startsWith('demo=1 is ignored'));
  check(`the order, ${name}: only the earlier is named`, c.demo === null && J(lines) === J([`demo=1 is ignored: ${what} opens instead`]), J(c.errors));
}
check('the order: a share link before program=, program= before the link\'s files', P('?demo=1&program=examples/liza.json&load=https://x.org/a.bin', '#z=AAAA').errors.includes('demo=1 is ignored: the share link opens instead')
  && P('?demo=1&program=examples/liza.json&load=https://x.org/a.bin').errors.includes('demo=1 is ignored: program=examples/liza.json opens instead'));
check('a program= that is not a card does not win: the tour plays, and the program= line says why', P('?demo=1&program=nope.json').demo === 'loop' && P('?demo=1&program=nope.json').errors.some((e) => /program=nope\.json isn't one/.test(e)));
const ign = P('?demo=1&machine=coco3&ram=512&cpu=6309&display=sharp&phase=2&aspect=fill&integer=1&curvature=10&glow=20&sound=1&turbo=1&fasttape=0&joy=mouse&touch=pad&storage=opfs&autorun=1');
check('the tour is the Dragon 64: machine=coco3 is ignored, said so, and no machine is taken from the link', ign.demo === 'loop' && ign.machine === null && ign.errors.includes('machine=coco3 is ignored: the tour is the Dragon 64'), J(ign.errors));
const IGNORED = ['ram', 'cpu', 'display', 'phase', 'aspect', 'integer', 'curvature', 'glow', 'sound', 'turbo', 'fasttape', 'joy', 'touch', 'storage', 'autorun'];
check('every other setting it plays without is ignored, one line each, and taken out', IGNORED.every((k) => ign.errors.filter((e) => e.startsWith(`${k}=`) && e.endsWith('is ignored: the tour has its own settings')).length === 1)
  && ign.errors.length === IGNORED.length + 1 && J(ign.config) === '{}' && J(ign.display) === '{}' && ign.sound === null && ign.turbo === null && ign.fastTape === null && ign.joy === null && ign.touch === null && ign.storage === null && ign.autorun === false, J(ign.errors));
const rec = P('?demo=social&record=1&aspect=16:9');
check('record=1 plays with the social cut (and aspect=16:9 with it): nothing ignored', rec.demo === 'social' && rec.record === true && rec.recordAspect === '16:9' && rec.errors.length === 0, J(rec));
check('record=1 with the loop too', P('?demo=1&record=1').demo === 'loop' && P('?demo=1&record=1').record === true);
for (const v of ['0', 'yes', '2', '']) check(`demo=${v}: not a tour, said so, and the page opens as it would`, P(`?demo=${v}`).demo === null && J(P(`?demo=${v}`).errors) === J([`demo=${v} isn't a tour CLOADM has (1, social)`]), J(P(`?demo=${v}`).errors));
check('a machine= that is no machine is said once, not twice', (() => { const c = P('?demo=1&machine=bogus'); return c.demo === 'loop' && c.machine === null && c.errors.filter((e) => e.startsWith('machine=bogus')).length === 1; })(), J(P('?demo=1&machine=bogus').errors));
check('selftest= alone is ignored during the tour (no rom= to test), said so', (() => { const c = P('?demo=1&selftest=1'); return c.demo === 'loop' && c.selftest === null && J(c.errors) === J(['selftest=1 is ignored: the tour has its own settings']); })(), J(P('?demo=1&selftest=1').errors));
check('selftest= with rom=: the ROM wins, the self-test stands', (() => { const c = P('?demo=1&rom=https://x.org/b.rom&selftest=1'); return c.demo === null && c.selftest === true; })());
check('a bad demo= leaves the rest of the link as it was (machine=coco3 opens the CoCo 3)', P('?demo=2&machine=coco3').machine === 'coco3');
check('buildUrl writes the tour back as parseUrlConfig reads it', P(new URL(Emu.buildUrl('https://cloadm.dev/play/', P('?demo=social'))).search).demo === 'social'
  && /[?&]demo=1(&|$)/.test(Emu.buildUrl('https://cloadm.dev/play/', P('?demo=1'))));

(async () => {
  // ---------------- the preload hold ----------------
  {
    const s = new Emu.Session();
    let release;
    const r = new TourRunner(s, { read, preload: () => new Promise((res) => { release = res; }) });
    for (let i = 0; i < 20; i++) r.tick();
    await new Promise((res) => setImmediate(res));
    for (let i = 0; i < 20; i++) r.tick();
    check('the preload pending: the clock stays at frame 0 and nothing is switched on', r.frame === 0 && r.holding && s.shownMachine == null, `${r.frame} ${!!s.shownMachine}`);
    release();
    await new Promise((res) => setImmediate(res));
    r.tick();
    check('once it resolves: the warm-up starts WYRMFIRE on a fresh Dragon 64, the clock still at 0', r.frame === 0 && r.holding && r.warm === 1 && s.shownMachine.id === 'dragon64' && s.wyrmfireOn(), `${r.frame} ${r.warm}`);
    for (let i = 1; i < Emu.TOUR_WARMUP.frames; i++) r.tick();
    check('...for its 340 frames, the clock at 0 throughout; then frame 0 plays, then frame 1', r.frame === 0 && !r.holding && (r.tick(), r.frame === 1), `${r.frame}`);
    const s2 = new Emu.Session(), r2 = new TourRunner(s2, { read, preload: () => Promise.reject(new Error('offline')) });
    r2.tick();
    await new Promise((res) => setImmediate(res));
    check('a preload that fails ends the tour, its error kept', r2.tick() === false && r2.done && r2.error && r2.error.message === 'offline' && r2.frame === 0);
  }

  // ---------------- the social cut: once, ending on its card ----------------
  {
    const s = new Emu.Session(), cards = [];
    const r = new TourRunner(s, { mode: 'social', read, ui: { endCard: (t) => cards.push(t) } });
    let ran = 0, held = 0;
    // (at most the ticks the cut takes: a clock that drifts from the frame slots ends the run here, and fails below)
    for (let go = true, n = 0; go && n < Emu.TOUR_WARMUP.frames + TOUR_FRAMES.social + 10; n++) { const h = r.holding; go = r.tick(); if (h) held++; else ran++; }
    check('social: the warm-up, then exactly 1500 frames, then over; no second pass', held === Emu.TOUR_WARMUP.frames && ran === 1500 && r.done && r.pass === 0 && r.tick() === false && r.frame === 1500, `${held} ${ran} ${r.frame}`);
    check('social: it ends on its card (no BASIC built in: "no ROMs needed. Add yours for BASIC.")', J(cards) === J([null, W.socialA]), J(cards));
    const rb = new TourRunner(new Emu.Session(), { mode: 'social', basic: true, read, ui: { endCard: (t) => cards.push(t) } });
    while (rb.tick());
    check('social, BASIC built in: its card says so', cards[cards.length - 1] === W.socialB);
  }

  // ---------------- what the page hears as the social cut plays: its scenes, the Debugger's panels, its steps ----------------
  {
    const s = new Emu.Session(), scenes = [], panels = [], steps = [];
    const r = new TourRunner(s, { mode: 'social', read, ui: {
      scene: (id) => scenes.push([r.frame, id]), panel: (p) => panels.push([r.frame, p]), stepped: () => steps.push([r.frame, s.debug.stopped, s.shownMachine.cpu.pc]),
    } });
    while (r.tick());
    check('social: the page hears each scene as it starts, once', J(scenes) === J(tourScenes('social').map((x) => [x.start, x.id])), J(scenes));
    check('social: the page hears the Debugger\'s panel as it changes (tourPanelAt), and none after it', J(panels) === J([[0, null], [500, 'screen'], [525, 'registers'], [750, 'disassembly'], [825, 'screen'], [850, null]]), J(panels));
    check('social: the page hears each of the 3 steps, the machine stopped after it and the PC moved on each', steps.length === 3 && J(steps.map((x) => x[0])) === J([600, 675, 750]) && steps.every((x) => x[1])
      && new Set([TOUR_BREAKPOINT, ...steps.map((x) => x[2])]).size === 4, J(steps));
  }

  // ---------------- two passes of the loop on a Session with the memory stores ----------------
  const s = new Emu.Session({ store: Emu.memoryStore(), media: new Emu.MemoryMediaStore() });
  const seen = { captions: [[], []], views: [], dbg: [], asm: '', cards: [], loading: [] };
  let pass = 0;
  const r = new TourRunner(s, { mode: 'loop', read, ui: {
    caption: (t) => seen.captions[pass].push(t), view: (v) => seen.views.push(v), debugger: (o) => seen.dbg.push(o),
    asmText: (t) => { seen.asm = t; }, endCard: (t) => seen.cards.push(t), loading: (on) => seen.loading.push(on),
  } });
  const marks = tourScenes('loop').flatMap((x) => [[x.id, x.start], [x.id, x.end - 1]]);
  const want = new Map(marks.map(([, f]) => [f, null]));
  const hashes = [{}, {}];
  const at = {};   // what the Session says at chosen frames of the first pass
  const holds = [0, 0], lit = [];
  // (at most the ticks two passes take: a clock that drifts from the frame slots ends the run here, and fails below)
  for (let n = 0; r.pass < 2 && n < 2 * (Emu.TOUR_WARMUP.frames + TOUR_FRAMES.loop) + 10; n++) {
    pass = r.pass;
    if (r.holding) {
      if (r.warm === 300) lit[pass] = { loading: hudLit(s) };   // (the warm-up's loading screen: the metric's own zero)
      r.tick(); holds[pass]++; continue;
    }
    const f = r.frame;
    r.tick();
    if (f === 0) lit[pass].level = hudLit(s);
    if (want.has(f)) hashes[pass][f] = picture(s);
    if (pass) continue;
    if (s.paused && at.stop === undefined) at.stop = { frame: f, pc: s.debug.pc };
    if (f === 1637) at.beforeSteps = s.debug.pc;
    if (f === 2078) at.afterSteps = { pc: s.debug.pc, paused: s.paused };
    if (f === 2166) at.resumed = !s.paused;
    if (f === 2799) at.asm = seen.asm;
    if (f === 3099) at.colours = { pc: s.shownMachine.cpu.pc, paused: s.paused };
    if (f === 3799) at.liza = s.screenText().join('\n');
    if (f === 5599) at.arrival = s.arrivedFromLink && Object.assign({}, s.arrivedFromLink);
    if (f === 5999) at.welcome = s.welcomeRunning;
  }
  check('the hold before frame 0 is the warm-up\'s 340 frames, the same on both passes, and the page hears of it', holds[0] === Emu.TOUR_WARMUP.frames && holds[1] === holds[0]
    && J(seen.loading) === J([true, false, true, false]), J({ holds, loading: seen.loading }));
  check('frame 0 shows the level (its status bar drawn), not the loading screen, on both passes', lit.every((l) => l.loading === 0 && l.level > 500), J(lit));
  check('the breakpoint stops the machine at $48B8 within 2 frames of being set at 1550 (inside the 150 frames it runs)', at.stop && at.stop.pc === TOUR_BREAKPOINT && at.stop.frame >= 1550 && at.stop.frame <= 1552, J(at.stop));
  check('the six steps move the PC, the machine still stopped after them; it runs again at 2166', at.beforeSteps === TOUR_BREAKPOINT && at.afterSteps.paused && at.afterSteps.pc !== TOUR_BREAKPOINT && at.resumed, J(at));
  check('the Assembler: the whole of tour.asm typed by Assemble & run, then the program runs (its loop at $3000-$301F)', at.asm === fs.readFileSync(path.join(ROOT, 'examples/tour/tour.asm'), 'utf8') && at.colours.pc >= 0x3000 && at.colours.pc < 0x3020 && !at.colours.paused, J(at.colours));
  check('LIZA answers both lines', /I MISS MY DRAGON[\s\S]*DO COMPUTERS WORRY YOU\?[\s\S]*BECAUSE IT WAS MAGIC[\s\S]*IS THAT THE REAL REASON\?/.test(at.liza || ''), at.liza);
  const card = at.arrival && Emu.arrivalCard(at.arrival);
  check('the listing: the tour\'s card (its head, the listing waiting for ROMs, no Report), and no PAUSED hold', at.arrival && at.arrival.kind === 'tour' && card.head === 'A BASIC program, as a link brings it'
    && card.body === '8 lines. To run it, this Dragon 64 needs its BASIC ROM; here is the listing meanwhile.' && card.minor.every((x) => x.id !== 'report') && !s.held(s.personMachine), J(card));
  check('the end scene: the welcome menu under the end card', at.welcome === true && J(seen.cards) === J([null, W.end, null, W.end]), J(seen.cards));
  check('the captions reach the page in order, on both passes', J(seen.captions[0]) === J([...LOOP.map((c) => c[0]), null]) && J(seen.captions[1]) === J(seen.captions[0]), J(seen.captions));
  check('the view flips and the Debugger opens and closes, each pass', J(seen.views) === J(['crt', 'sharp', 'crt', 'crt', 'sharp', 'crt']) && J(seen.dbg) === J([true, false, true, false]));
  const same = marks.every(([, f]) => hashes[0][f] && hashes[0][f] === hashes[1][f]);
  check('pass 2 shows the same pictures as pass 1 at every scene\'s first and last frame', same, J(marks.filter(([, f]) => hashes[0][f] !== hashes[1][f])));
  const got = Object.fromEntries(marks.map(([id, f]) => [`${id}@${f}`, hashes[0][f]]));
  if (UPDATE) { fs.writeFileSync(FIXTURE, `${J({ '//': 'SHA-256 of the tour\'s picture (node tests/tour.test.js --update)', frames: got }, null, 1)}\n`); console.log(`wrote ${path.relative(ROOT, FIXTURE)}`); }
  const fixed = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')).frames;
  const off = Object.keys(got).filter((k) => fixed[k] !== got[k]);
  check('both passes show the committed pictures (tests/fixtures/tour-frames.json)', off.length === 0 && Object.keys(fixed).length === Object.keys(got).length, off.join(', '));

  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})();
