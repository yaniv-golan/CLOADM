// The tour's page parts in Node, over a small DOM stub and a real Session (the browser check's `tour` and
// `tourHandover` groups run them on the page):
//  * the Assembler's assembleAndRun (js/ui/assembler-panel.js): Assemble & run with no click: the source put in the
//    box, assembled, started at its exec address; no sound started (the button's press starts it, a script does not);
//    a source with an error runs nothing;
//  * WYRMFIRE's quiet start (js/ui/wyrmfire.js start({ quiet })): the same pinned files, no strip (never "Getting the
//    game…" or "Starting…"), no toast (no keys, no switch, no turn-sideways hint), resolving once WYRMFIRE runs with its
//    files; a failed download rejects and the strip says nothing (the start the shelf makes shows both, for contrast);
//  * the listing card's kind 'tour' (Session.openSharedProgram and js/ui/arrival.js openTourProgram): the arrival is
//    the tour's, its head the tour's, no switch question; while the tour plays its buttons and its link are
//    aria-disabled and do nothing, and live again after;
//  * the hand-over (js/ui/tour.js): a key, a tap and Stop tour, by scene: the event taken (never reaching what listens
//    after the window's capture phase), the toast's words, the machine stopped in the Debugger with the tour's
//    breakpoint gone, the tour's keys released, the sound unlocked, the card made live; the hold's loading card over a
//    pass's warm-up with the end card of the pass before gone; a failed preload ends the hold with its toast;
//  * a phone's width (js/ui/tour.js): body.tour-phone from the first moment, the Debugger's PC pinned (5 lines, the 3rd;
//    the social cut 3, the 2nd), the scene and panel on <body>, a step redrawing the Debugger, all of it gone at the
//    hand-over and back with the checks' restart;
//  * reduced motion: Play (its words per tour) and nothing before it; the press starts the tour, muted, the same loop.
// Run: node tests/tour-page.test.js
'use strict';
const fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const J = JSON.stringify;

// ---------------- a DOM good enough for the panels' module scope and what they touch ----------------
const winListeners = [];
function listen(list, type, fn, opts) { list.push({ type, fn, capture: opts === true || !!(opts && opts.capture) }); }
function mk(id = '', tag = 'div') {
  const attrs = new Map(), classes = new Set();
  const e = {
    id, tagName: tag.toUpperCase(), hidden: false, textContent: '', value: '', className: '', type: '', href: '', target: '', rel: '',
    children: [], dataset: {}, style: {}, scrollTop: 0, scrollHeight: 400, disabled: false, checked: false, listeners: [], onclick: null, onchange: null,
    classList: { contains: (c) => classes.has(c), toggle(c, on) { const v = on === undefined ? !classes.has(c) : !!on; if (v) classes.add(c); else classes.delete(c); return v; }, add: (...c) => c.forEach((x) => classes.add(x)), remove: (...c) => c.forEach((x) => classes.delete(x)) },
    setAttribute(k, v) { attrs.set(k, String(v)); }, getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null), removeAttribute(k) { attrs.delete(k); }, hasAttribute: (k) => attrs.has(k),
    addEventListener(t, f, o) { listen(e.listeners, t, f, o); }, removeEventListener() {},
    append(...c) { e.children.push(...c); }, replaceChildren(...c) { e.children = c; }, appendChild(c) { e.children.push(c); return c; }, remove() {},
    focus() {}, blur() {}, scrollIntoView() {}, setSelectionRange() {}, checkVisibility: () => true, matches: () => false, closest: () => null, contains: () => false,
    getBoundingClientRect: () => ({ width: 0, height: 0, left: 0, top: 0, right: 0, bottom: 0 }), querySelector: () => null, querySelectorAll: () => [],
    insertBefore() {}, previousElementSibling: null, childElementCount: 0, isConnected: true,
    // a press: the target's capture listeners, then its own onclick and bubble listeners (as the browser runs them at
    // the target), each stopping the rest with stopImmediatePropagation; -> the event
    click() {
      const ev = event('click');
      for (const l of e.listeners.filter((x) => x.type === 'click' && x.capture)) { if (ev.stopped) break; l.fn.call(e, ev); }
      if (!ev.stopped && e.onclick) e.onclick(ev);
      for (const l of e.listeners.filter((x) => x.type === 'click' && !x.capture)) { if (ev.stopped) break; l.fn.call(e, ev); }
      return ev;
    },
  };
  return e;
}
function event(type, extra = {}) {
  return Object.assign({ type, defaultPrevented: false, stopped: false, target: null, preventDefault() { this.defaultPrevented = true; }, stopImmediatePropagation() { this.stopped = true; }, stopPropagation() { this.stopped = true; } }, extra);
}
// the window's capture listeners, then (unless one stopped it) the rest: -> { ev, reached } (reached: a later listener ran)
function dispatch(type, extra = {}) {
  const ev = event(type, extra);
  let reached = false;
  for (const l of winListeners.filter((x) => x.type === type && x.capture)) { if (ev.stopped) break; l.fn(ev); }
  if (!ev.stopped) reached = true;
  return { ev, reached };
}
const els = new Map();
const $ = (id) => { if (!els.has(id)) els.set(id, mk(id)); return els.get(id); };
const bodyEl = mk('body', 'body');
globalThis.document = { getElementById: $, body: bodyEl, documentElement: mk(), baseURI: 'http://localhost/play/', hidden: false, activeElement: null,
  createElement: (tag) => mk('', tag), createTextNode: () => mk(), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '0', lineHeight: '20' });
globalThis.MutationObserver = class { observe() {} disconnect() {} };
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
globalThis.location = { hash: '', href: 'http://localhost/play/?demo=1', pathname: '/play/', search: '?demo=1' };
globalThis.history = { state: null, pushState() {}, replaceState() {}, back() {} };
globalThis.addEventListener = (t, f, o) => listen(winListeners, t, f, o);
globalThis.removeEventListener = () => {};
// (the media queries a check turns on: a phone's width, reduced motion)
const media = new Set();
globalThis.matchMedia = (q) => ({ matches: media.has(q), addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
globalThis.window = globalThis;
globalThis.requestAnimationFrame = () => 0;
globalThis.getSelection = () => ({ selectAllChildren() {} });
const clipboard = [];
Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { writeText: async (t) => { clipboard.push(t); } }, onLine: true }, configurable: true });
// the files, from the repository (fails: the paths the quiet start may not reach, for the failure case)
let fetchFails = null;
const fetched = [];
globalThis.fetch = async (url) => {
  const u = new URL(url, document.baseURI), p = decodeURIComponent(u.pathname).replace(/^\//, '').replace(/^play\//, '');
  fetched.push(p);
  if (fetchFails && fetchFails.test(p)) throw new TypeError('Failed to fetch');
  const f = path.join(ROOT, p);
  if (!fs.existsSync(f)) return { ok: false, status: 404, statusText: 'Not Found' };
  const bytes = fs.readFileSync(f);
  return { ok: true, status: 200, body: null, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), text: async () => bytes.toString('utf8') };
};

(async () => {
  const Emu = require('./load')();
  const imp = (f) => import(path.join(ROOT, f));
  const { setupAssemblerPanel } = await imp('js/ui/assembler-panel.js');
  const { setupWyrmfire, WYRM_TEXT } = await imp('js/ui/wyrmfire.js');
  const { setupArrival } = await imp('js/ui/arrival.js');
  const { setupTour } = await imp('js/ui/tour.js');
  const { TOUR_FILES, TOUR_BREAKPOINT, HANDOVER_TEXT } = Emu;
  const { WYRMFIRE_PIN: PIN } = await imp('js/wyrmfire/pin.js');
  const tourAsm = fs.readFileSync(path.join(ROOT, TOUR_FILES.asm), 'utf8');
  const listing = fs.readFileSync(path.join(ROOT, TOUR_FILES.listing), 'utf8');

  // a page: what the panels read of it, with its toasts and statuses kept
  function makePage(session) {
    const said = { toasts: [], status: [], audio: { start: 0, unlock: 0 }, views: [] };
    const page = {
      session, said, isolated: true, crtAvailable: true, driver: null, tourPlaying: false,
      audio: { start() { said.audio.start++; }, unlock() { said.audio.unlock++; }, get running() { return false; } },
      toast: (t) => said.toasts.push(t), status: (t, err) => said.status.push([t, !!err]), focus() {}, onEscape() {}, outsidePress() {}, onFrame() {},
      attempt(fn) { try { const m = fn(); if (m) page.status(m); return true; } catch (e) { page.status(e.message, true); return false; } },
      openView: (h) => { said.views.push(h); location.hash = h; }, closeView: () => { said.views.push(''); location.hash = ''; },
      fetchBytes: async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`); return new Uint8Array(await r.arrayBuffer()); },
      feedback: { afterGone() {} }, share: { openSource() {} },
    };
    return page;
  }

  // ---------------- Assemble & run, with no click ----------------
  {
    const s = new Emu.Session();
    s.switchMachine('dragon64', { ram: 64, cpu: '6809' }, { menu: false });
    const page = makePage(s);
    const asm = setupAssemblerPanel(page);
    $('asmSource').value = '';
    const res = await asm.assembleAndRun(tourAsm);
    s.runFrames(1);
    const pc = s.shownMachine.cpu.pc;
    check('assembleAndRun: the source is put in the box, assembled and started (its build back, the PC in it after a frame)',
      res && res.ok && res.exec === 0x3000 && $('asmSource').value === tourAsm && pc >= 0x3000 && pc < 0x3000 + res.segments[0].data.length, J({ ok: res && res.ok, pc: pc.toString(16) }));
    check('assembleAndRun: the run said as the button says it, and no sound started (a script\'s run is no gesture)',
      page.said.status.length === 1 && /running/i.test(page.said.status[0][0]) && page.said.audio.start === 0, J(page.said));
    const bad = await asm.assembleAndRun('        ORG   $3000\nSTART   LDZ   #1\n        END   START\n');
    check('assembleAndRun: a source that does not assemble -> null, nothing run, nothing said but the errors under the source',
      bad === null && page.said.status.length === 1 && $('asmOut').className === 'error', J(page.said.status));
    $('asmSource').value = tourAsm;
    await $('btnAsmRun').onclick();
    check('Assemble & run pressed: the same run, and the press starts the sound', page.said.audio.start === 1 && page.said.status.length === 2, J(page.said));
  }

  // ---------------- WYRMFIRE's quiet start ----------------
  {
    const states = [];
    const strip = $('wyrmStrip');
    let state = '';
    Object.defineProperty(strip.dataset, 'state', { get: () => state, set: (v) => { state = v; states.push(v); }, configurable: true });
    const s = new Emu.Session();
    s.switchMachine('dragon64', { ram: 64, cpu: '6809' }, { menu: false });
    const page = makePage(s);
    const w = setupWyrmfire(page, { confirmSwitch: () => { throw new Error('asked'); } });
    const files = await w.start({ quiet: true });
    check('quiet start: resolves once WYRMFIRE runs, with its pinned files', s.wyrmfireRunning && files && files.engine.length === PIN.files.engine.size && files.level.length === PIN.files.level.size,
      J({ running: s.wyrmfireRunning, engine: files && files.engine.length, level: files && files.level.length }));
    check('quiet start: no strip while it gets and starts the game (never busy or error), no toast', !states.includes('busy') && !states.includes('error') && page.said.toasts.length === 0,
      J({ states, toasts: page.said.toasts }));
    // for contrast: the shelf's start shows both (so the check above can fail)
    states.length = 0;
    await w.start({ fromLink: true });
    check('(the shelf\'s start, for contrast: the strip shows "Starting…" and the keys are said)', states.includes('busy') && page.said.toasts.includes(WYRM_TEXT.keys), J({ states, toasts: page.said.toasts }));
    // a failed download: rejected, and the strip says nothing (the tour says it)
    states.length = 0;
    fetchFails = /wyrmfire\.bin$/;
    let err = null;
    try { await w.start({ quiet: true }); } catch (e) { err = e; }
    fetchFails = null;
    check('quiet start: a failed download rejects, and the strip shows no error', err !== null && !states.includes('error') && !states.includes('busy'), J({ err: err && err.message, states }));
  }

  // ---------------- the listing card: kind 'tour', inert while the tour plays ----------------
  {
    const s = new Emu.Session();
    s.switchMachine('dragon64', { ram: 64, cpu: '6809' }, { menu: false });
    const page = makePage(s);
    let romsOpened = 0;
    const arrival = setupArrival(page, { startOver() {}, reportUrl: () => 'https://s.example/report', openRoms: () => { romsOpened++; }, confirmSwitch: () => { throw new Error('asked'); }, openMoment() {} });
    const prog = { machine: 'dragon64', config: {}, text: listing, source: null, typeIn: false };
    arrival.setInert(true);
    arrival.openTourProgram(prog);
    const a = s.arrivedFromLink;
    const buttons = () => $('arrivalActions').children;
    const minor = () => $('arrivalMinor').children;
    check('openTourProgram: the arrival is the tour\'s (kind tour, no id), no switch question asked', a && a.kind === 'tour' && a.id === null && a.basic && a.basic.lines === 8, J(a));
    check('the card: the tour\'s head, the listing, Add ROMs… and Copy the listing, What are ROMs?', $('arrivalHead').textContent === 'A BASIC program, as a link brings it'
      && !$('arrival').hidden && $('arrivalListing').textContent === listing && buttons().map((b) => b.id).join() === 'btnArrivalRoms,btnArrivalCopyListing'
      && minor().map((m) => m.id).join() === 'arrivalWhatRoms', J({ head: $('arrivalHead').textContent, buttons: buttons().map((b) => b.id) }));
    check('while the tour plays: every button and the link aria-disabled', [...buttons(), ...minor()].every((b) => b.getAttribute('aria-disabled') === 'true'));
    const pressed = [...buttons(), ...minor()].map((b) => b.click());
    await new Promise((r) => setTimeout(r, 0));
    check('while the tour plays: a press does nothing (no ROMs opened, nothing copied) and the link does not open', romsOpened === 0 && clipboard.length === 0 && pressed.every((ev) => ev.defaultPrevented),
      J({ romsOpened, clipboard: clipboard.length }));
    arrival.setInert(false);
    check('after the hand-over: none aria-disabled', [...buttons(), ...minor()].every((b) => b.getAttribute('aria-disabled') === null));
    buttons()[1].click();
    await new Promise((r) => setTimeout(r, 0));
    buttons()[0].click();
    const link = minor()[0].click();
    check('after the hand-over: Copy the listing copies it, Add ROMs… opens the ROMs, the link opens (not prevented)', clipboard.join() === listing && romsOpened === 1 && !link.defaultPrevented,
      J({ clipboard: clipboard.length, romsOpened }));
    // the kinds a program's arrival can have
    const kinds = ['tour', 'short', 'long', 'zz', undefined].map((kind) => { s.openSharedProgram(prog, kind === undefined ? {} : { kind, id: 'abcdEFGH' }); return [s.arrivedFromLink.kind, s.arrivedFromLink.id]; });
    check('Session.openSharedProgram: kind tour stays tour (no id), short keeps its id, any other kind is a long link\'s',
      J(kinds) === J([['tour', null], ['short', 'abcdEFGH'], ['long', null], ['long', null], ['long', null]]), J(kinds));
  }

  // ---------------- the hand-over ----------------
  // a tour on a real Session, its panels stood in for: what each is asked to do is kept
  function makeTour({ preloadFails = false, mode = 'loop' } = {}) {
    for (const k of [...winListeners.keys()]) delete winListeners[k];
    winListeners.length = 0;
    const s = new Emu.Session();
    const page = makePage(s);
    const asked = { views: [], inert: [], listings: 0, assembled: 0, wyrmfire: 0, pins: [], refreshes: 0 };
    const wyrmfire = { start: async () => { asked.wyrmfire++; if (preloadFails) throw new Error('offline'); const r = (p) => new Uint8Array(fs.readFileSync(path.join(ROOT, p))); return { engine: r(PIN.files.engine.path), level: r(PIN.files.level.path) }; } };
    const assembler = { setSource: (t) => { $('asmSource').value = t; }, assembleAndRun: async (src) => { asked.assembled++; const res = Emu.assemble(src, '6809'); s.runAssembled(res); return res; } };
    const display = { set: ({ view }) => { asked.views.push(view); s.setDisplay({ view }); } };
    const arrival = { setInert: (on) => asked.inert.push(on), openTourProgram: (prog) => { asked.listings++; s.openSharedProgram(prog, { kind: 'tour' }); } };
    const debuggerPanel = { setPin: (p) => asked.pins.push(p), refresh: () => asked.refreshes++ };
    const tour = setupTour(page, { mode, arrival, assembler, display, wyrmfire, debuggerPanel });
    return { s, page, asked, tour };
  }
  const key = (code = 'KeyG') => dispatch('keydown', { key: code.slice(-1).toLowerCase(), code });
  const tap = (target = null) => dispatch('pointerdown', { target });

  // the loading card from the page's first moment, and the caption line held for the tour
  {
    const { tour, page } = makeTour();
    check('setupTour: the "Loading the tour…" card shows at once, the caption line is the tour\'s (body.tour), the sound hint held', !$('tourLoading').hidden && bodyEl.classList.contains('tour'), '');
    tour.start();
    check('start: the screen\'s loop asks the tour for its frames (page.driver), the card\'s buttons inert', typeof page.driver === 'function' && tour.playing, '');
  }
  // a phone's width: the tour's phone layout from the first moment, the Debugger's PC pinned; the scene and the panel on
  // <body> for the page's rules; each step redraws the Debugger; the hand-over takes the layout away
  media.add('(max-width: 700px)');
  {
    const { s, page, asked, tour } = makeTour();
    check('a phone: body.tour-phone from the first moment, the Debugger\'s PC pinned on line 3 of 5', bodyEl.classList.contains('tour-phone') && J(asked.pins) === J([{ lines: 5, pcLine: 3 }]), J(asked.pins));
    tour.start();
    await tour.runTo(1560);
    const at = { scene: bodyEl.dataset.tourScene, panel: bodyEl.dataset.tourPanel, tour: bodyEl.dataset.tour };
    const r0 = asked.refreshes;
    await tour.runTo(1750);
    check('a phone, the Debugger scene: body says the scene, the panel (registers after the breakpoint) and the tour; a step redraws the Debugger',
      at.scene === 'debugger' && at.panel === 'registers' && at.tour === 'loop' && asked.refreshes >= r0 + 2, J({ at, refreshes: asked.refreshes - r0 }));
    key();
    check('a phone, the hand-over: the phone layout gone (no tour-phone, tour-one or data-tour*), the pin taken off, the page\'s own Debugger back',
      tour.handedOver && !['tour-phone', 'tour-one', 'tour'].some((c) => bodyEl.classList.contains(c)) && !('tourScene' in bodyEl.dataset) && !('tourPanel' in bodyEl.dataset) && !('tour' in bodyEl.dataset)
      && asked.pins[asked.pins.length - 1] === null && s.debug.stopped, J({ pins: asked.pins, data: bodyEl.dataset }));
    tour.restart();
    check('a phone, the tour taken back (the checks\' restart): the phone layout again', bodyEl.classList.contains('tour-phone') && J(asked.pins[asked.pins.length - 1]) === J({ lines: 5, pcLine: 3 }));
    tour.handOver('stop');
    const sc = makeTour({ mode: 'social' });
    check('a phone, the social cut: its Debugger pinned on line 2 of 3', J(sc.asked.pins) === J([{ lines: 3, pcLine: 2 }]) && bodyEl.dataset.tour === 'social', J(sc.asked.pins));
    sc.tour.start();
    sc.tour.handOver('stop');
  }
  media.delete('(max-width: 700px)');

  // reduced motion: Play, and nothing before it; the press starts the tour, muted, and the page takes no transition
  media.add('(prefers-reduced-motion: reduce)');
  {
    const { page, tour } = makeTour();
    const before = { play: !$('tourPlay').hidden, label: $('btnTourPlay').textContent, loading: !$('tourLoading').hidden };
    tour.start();
    const waiting = { runner: tour.runner, playing: tour.playing, driver: page.driver };
    check('reduced motion: [Play the 2-minute tour] over the screen, no loading card; start() plays nothing (no runner, the loop\'s own frames)',
      before.play && before.label === 'Play the 2-minute tour' && !before.loading && waiting.runner === null && !waiting.playing && waiting.driver === null && tour.reduced, J({ before, playing: waiting.playing }));
    for (const l of $('btnTourPlay').listeners.filter((x) => x.type === 'click')) l.fn({});
    check('reduced motion: the press starts the tour (the loading card, then its frames), muted (no sound unlocked), body.tour-reduced',
      !!tour.runner && tour.playing && typeof page.driver === 'function' && $('tourPlay').hidden && !$('tourLoading').hidden && page.said.audio.unlock === 0 && bodyEl.classList.contains('tour-reduced'), J(page.said.audio));
    await tour.runTo(5);
    check('reduced motion: the same loop otherwise (frame 5: WYRMFIRE, its caption)', tour.runner.frame === 5 && $('tourCaptionText').textContent === Emu.TOUR_TEXT.wyrmfire, $('tourCaptionText').textContent);
    tour.handOver('key');
    check('reduced motion: the hand-over takes body.tour-reduced away with the tour', !bodyEl.classList.contains('tour-reduced'));
    const sc = makeTour({ mode: 'social' });
    check('reduced motion, the social cut: [Play the 30-second tour]', $('btnTourPlay').textContent === 'Play the 30-second tour');
    sc.tour.handOver('key');
  }
  media.delete('(prefers-reduced-motion: reduce)');

  // the Debugger scene: a key
  {
    const { s, page, asked, tour } = makeTour();
    tour.start();
    await tour.runTo(1600);
    const st = { stopped: s.debug.stopped, bp: s.debug.bps.has(TOUR_BREAKPOINT), frame: s.shownMachine.frameCount };
    const { ev, reached } = key();
    const h = tour.handedOver;
    check('the Debugger scene (frame 1600, stopped at the breakpoint): a key hands over, taken (preventDefault, nothing after the window\'s capture sees it)',
      h && h.how === 'key' && h.kind === 'debugger' && ev.defaultPrevented && !reached, J({ h, reached }));
    check('the Debugger scene: the toast, exactly', page.said.toasts.join('|') === "It's yours: stopped in the Debugger. Resume to run on.", J(page.said.toasts));
    check('the Debugger scene: the machine left stopped, the tour\'s breakpoint gone (Resume runs on), no frame run by the hand-over',
      st.stopped && st.bp && s.debug.stopped && !s.debug.bps.has(TOUR_BREAKPOINT) && s.shownMachine.frameCount === st.frame, J(st));
    check('the hand-over: the sound unlocked (a gesture), the card live, the loop\'s own frames back (page.driver null), the captions and cards gone',
      page.said.audio.unlock === 1 && asked.inert.join() === 'true,false' && page.driver === null && $('tourCaption').hidden && $('tourChip').hidden && $('dbgTourCaption').hidden
      && $('tourEnd').hidden && $('tourLoading').hidden && !bodyEl.classList.contains('tour') && !page.tourPlaying, J({ said: page.said.audio, inert: asked.inert }));
    const again = key('KeyH');
    check('after the hand-over: the next key goes on to the page (the machine)', again.reached && !again.ev.defaultPrevented && tour.handedOver === h);
    // its keyup goes nowhere either; another key's does
    check('the hand-over key\'s keyup is taken too; the next key\'s goes on', !dispatch('keyup', { code: 'KeyG' }).reached && dispatch('keyup', { code: 'KeyH' }).reached);
  }
  // the Debugger scene after the tour resumed it (frame 2200): halted first, so the toast is true
  {
    const { s, tour } = makeTour();
    tour.start();
    await tour.runTo(2200);
    const before = s.debug.stopped;
    tap();
    check('the Debugger scene after its resume (frame 2200): a tap hands over, the machine halted first', !before && s.debug.stopped && tour.handedOver.kind === 'debugger', J({ before, after: s.debug.stopped }));
  }
  // the Assembler scene before and after Assemble & run
  {
    const { s, tour, asked } = makeTour();
    tour.start();
    await tour.runTo(2800);
    check('the Assembler scene at Assemble & run\'s frame, before it runs: still the Debugger\'s hand-over', Emu.handoverKind(tour.runner) === 'debugger' && asked.assembled === 0);
    await tour.runTo(2850);
    const { ev } = key();
    check('the Assembler scene after Assemble & run: "It\'s yours.", the program running (not stopped)', tour.handedOver.kind === 'yours' && tour.handedOver.text === "It's yours." && !s.debug.stopped && asked.assembled === 1 && ev.defaultPrevented,
      J(tour.handedOver));
  }
  // WYRMFIRE walking (its keys held): a tap; the tour's keys let go
  {
    const { s, page, tour } = makeTour();
    tour.start();
    await tour.runTo(100);
    const held = [...s.keys.want];
    const target = mk('screen');
    const { ev, reached } = tap(target);
    const click = dispatch('click');
    const next = dispatch('click');
    check('WYRMFIRE (frame 100, UP held by the tour): a tap hands over with "It\'s yours.", its pointerdown and its click taken, the next click not',
      tour.handedOver.how === 'tap' && tour.handedOver.kind === 'yours' && ev.defaultPrevented && !reached && !click.reached && next.reached, J({ h: tour.handedOver, click: click.reached, next: next.reached }));
    check('WYRMFIRE: the tour\'s held keys let go (the person\'s keys start from none)', held.includes('UP') && s.keys.want.size === 0, J({ held, now: [...s.keys.want] }));
    check('WYRMFIRE: the sound unlocked, the toast exact', page.said.audio.unlock === 1 && page.said.toasts.join() === "It's yours.");
  }
  // Stop tour, LIZA and the end card ("Esc for the menu"), the listing card ("It's yours.")
  for (const [frame, kind, how] of [[3300, 'menu', 'stop'], [4000, 'menu', 'key'], [5000, 'yours', 'tap'], [5700, 'menu', 'key']]) {
    const { tour, page, asked } = makeTour();
    tour.start();
    await tour.runTo(frame);
    const card = frame === 5700 ? !$('tourEnd').hidden : null;
    if (how === 'stop') $('btnTourStop').listeners.filter((l) => l.type === 'click').at(-1).fn();   // (this tour's: each setupTour adds its own)
    else if (how === 'tap') tap(); else key();
    check(`frame ${frame} (${tour.handedOver && tour.handedOver.scene}): ${how} -> "${HANDOVER_TEXT[kind]}"${frame === 5700 ? ', the end card taken away' : ''}${frame === 5000 ? ', the listing card live' : ''}`,
      tour.handedOver && tour.handedOver.how === how && tour.handedOver.kind === kind && page.said.toasts.join() === HANDOVER_TEXT[kind]
      && (frame !== 5700 || (card && $('tourEnd').hidden)) && (frame !== 5000 || (asked.listings === 1 && asked.inert.at(-1) === false)), J({ h: tour.handedOver, toasts: page.said.toasts }));
  }
  // the hold between passes: the loading card over the warm-up, the end card of the pass before gone
  {
    const { page, tour } = makeTour();
    tour.start();
    await tour.runTo(5999);
    page.driver(20);   // frame 5999 runs: the pass ends
    const endWas = $('tourEndText').textContent;
    page.driver(20);   // the next pass's hold begins
    check('pass 2\'s hold: the loading card up and the end card of pass 1 gone at its first frame slot', tour.runner.pass === 1 && tour.runner.holding && !$('tourLoading').hidden && $('tourEnd').hidden && /cloadm\.dev/.test(endWas),
      J({ pass: tour.runner.pass, holding: tour.runner.holding, loading: !$('tourLoading').hidden, end: !$('tourEnd').hidden }));
    await tour.runTo(0);
    check('pass 2\'s frame 0: the loading card down, the level on screen', $('tourLoading').hidden && !tour.runner.holding && tour.runner.pass === 1);
    key();
  }
  // a preload that fails: the hold ends, the page is the person's, with its toast (no sound: no gesture)
  {
    const { page, tour } = makeTour({ preloadFails: true });
    tour.start();
    for (let i = 0; i < 5 && tour.playing; i++) { page.driver(20); await new Promise((r) => setTimeout(r, 0)); }
    check('a failed preload: the hold ends (no loading card), handed over with its toast, no sound unlocked, the loop\'s own frames back',
      !tour.playing && tour.handedOver && tour.handedOver.kind === 'failed' && $('tourLoading').hidden && page.said.toasts.join() === HANDOVER_TEXT.failed && page.said.audio.unlock === 0 && page.driver === null,
      J({ h: tour.handedOver, toasts: page.said.toasts }));
  }

  console.log(fail ? `\n${fail} FAILED` : '\nall tour page checks passed');
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
