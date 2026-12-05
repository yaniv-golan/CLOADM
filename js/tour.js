/*
 * The tour (?demo=1, ?demo=social): two minutes (or thirty seconds) of what CLOADM does, played on a Dragon 64 with the
 * built-in firmware. Browser-free: the scenes, their frames, the captions, the copy, which link wins over the tour, and
 * the runner that plays the schedule on a Session. The page (js/ui/tour.js) gives the runner the parts only a page has
 * (the Display view, the Debugger view, the Assembler's text box, the captions and the end card); Node runs it bare.
 *
 * The clock is the tour's own frame count, one per frame slot of the Dragon 64 (PAL: 50 a second), whether the
 * machine runs that frame or is stopped in the Debugger. Nothing here reads the wall clock (performance.now, Date):
 * the same tour gives the same frames on every machine and every pass.
 *
 *   tourMode(value)                 '1' -> 'loop', 'social' -> 'social', anything else -> null
 *   tourWinner(cfg, hash)           what a link opens instead of the tour (parseUrlConfig's result), or null
 *   tourScenes(mode, { webgl })     [{ id, start, end, captions: [{ text, start, end }] }], frames end-exclusive
 *   tourEvents(mode, { webgl })     [{ frame, do, ... }] in frame order: what happens when
 *   tourCopy(basic)                 the words that depend on whether BASIC is built in: the listing scene's captions and
 *                                   the social cut's end card
 *   asmTypedAt(mode, frame, n)      how many of the Assembler source's n characters are typed at a frame
 *   tourPanelAt(mode, frame, opts)  the one Debugger panel a phone too short for all of them shows at a frame
 *   TOUR_PHONE                      the phone layout's numbers (js/ui/tour.js, the page's .tour-phone rules)
 *   new TourRunner(session, opts)   plays it: tick() once per frame slot
 */
import { assemble } from './asm/assembler.js';
import { programPage, CARD_KEY_CODES } from './program-pages.js';
import { GAMES } from './programs.js';

export const TOUR_FPS = 50;
// the machine every pass starts on, switched on afresh: a Dragon 64, its 6809, 64K, no ROMs (the built-in firmware)
export const TOUR_MACHINE = Object.freeze({ id: 'dragon64', config: Object.freeze({ ram: 64, cpu: '6809' }) });
export const TOUR_MODES = Object.freeze({ 1: 'loop', social: 'social' });
export const tourMode = (value) => (Object.hasOwn(TOUR_MODES, value) ? TOUR_MODES[value] : null);
// frames in a pass: the loop's two minutes, then again from frame 0; the social cut's thirty seconds, once
export const TOUR_FRAMES = Object.freeze({ loop: 120 * TOUR_FPS, social: 30 * TOUR_FPS });
// the programs, by their cards' paths (the programs index), and the tour's own files (no card: nothing under
// examples/tour/ is a .json, so none of it is in the index or opens with ?program=)
export const TOUR_PROGRAMS = Object.freeze({
  wyrmfire: 'examples/wyrmfire/wyrmfire.json', liza: 'examples/liza.json', minesweeper: 'examples/minesweeper.json', welcome: 'examples/welcome.json',
});
export const TOUR_FILES = Object.freeze({ asm: 'examples/tour/tour.asm', listing: 'examples/tour/listing.bas' });
// The Debugger scene's breakpoint: WYRMFIRE 0.1.0's main loop (main at $4569, called from $1C06 and never returning)
// calls $3FA8 from $48B8 on every pass, whichever branch the pass took before it. A pass takes two frames, so the
// breakpoint stops the machine within two frames of being set (tests/tour.test.js holds it to that address, there).
export const TOUR_BREAKPOINT = 0x48B8;

// WYRMFIRE's warm-up, before each pass's frame 0 and off the tour's clock (which stays at 0): switched on, it reads its
// level disk, then shows its title with music; ENTER, pressed once the title is up (frame 150), skips the music, and the
// engine reads the level and draws it by frame 334. So the warm-up is 340 frames, and frame 0 shows the level. Counted
// in emulated frames like the rest, it ends on the same frame every pass.
export const TOUR_WARMUP = Object.freeze({ enter: 150, release: 154, frames: 340 });
// WYRMFIRE's keys in the level, [key, down, up) in frames of a pass: a walk through it (UP forward, LEFT and RIGHT turn,
// SPACE fires). The social cut plays the same table up to its Debugger scene.
export const WYRMFIRE_KEYS = Object.freeze([
  ['UP', 10, 350], ['LEFT', 350, 390], ['UP', 390, 590], ['RIGHT', 590, 650], ['UP', 650, 890],
  ['SPACE', 890, 894], ['UP', 910, 1100], ['RIGHT', 1100, 1140], ['UP', 1140, 1380],
].map(Object.freeze));

// Whether the tour's Dragon 64 has BASIC built in: the one predicate the listing scene's copy and the social cut's end
// card hang on (tourCopy; the page's runner asks it, js/ui/tour.js). False until CLOADM's own BASIC is part of the
// built-in firmware; both variants are built and tested now (TourRunner's basic, and the browser check forces it)
export const tourBasic = () => false;
export const TOUR_TEXT = Object.freeze({
  wyrmfire: "WYRMFIRE: a Doom-format level on a Dragon 64's 6809.",
  wyrmfireRoms: "Freedoom's level, built-in firmware: no ROMs needed.",
  display: 'CRT · composite, or Sharp · RGB: the same frames.',
  debugger: 'Stop it anywhere: registers, memory, one instruction at a time.',
  mame: 'The 6809 is checked against MAME 0.264, instruction by instruction and cycle by cycle.',
  mameShort: 'Checked against MAME, instruction by instruction.',
  assembler: 'A 6809 assembler built in: type, assemble, run.',
  liza: 'LIZA, a chatbot in 6809 code, written for this project.',
  games: 'New games for an old machine. Nothing to install.',
  endCard: 'cloadm.dev · Dragon, CoCo and MC-10 in your browser.',
});
// What depends on whether the machine has BASIC built in (basic: true) or needs the person's ROMs for it (false): the
// listing scene's two lines and the social cut's end card (the loop's end card is the same either way: TOUR_TEXT.endCard)
export function tourCopy(basic) {
  return basic
    ? { listing: ['A BASIC program from a link: Run, and it runs.', 'BASIC built in: no ROMs needed.'], socialEnd: 'cloadm.dev · BASIC built in. No ROMs needed.' }
    : { listing: ['A BASIC program from a link shows its listing.', 'To run BASIC, add your own ROMs.'], socialEnd: 'cloadm.dev · no ROMs needed. Add yours for BASIC.' };
}

// What a link opens instead of the tour, in this order (the first that applies is named), or null when the tour runs:
// a share link's fragment (#z=, #l=: its own arrival), an app, a program card, a NitrOS-9 boot, an embed, then the
// link's files and ROMs. cfg: parseUrlConfig's result (its accepted values: a bad program= does not win). (app= before
// program=: with both, parseUrlConfig has already put program= aside for the app, which is what opens.)
export function tourWinner(cfg, hash = '') {
  if (/^#[zl]=/.test(hash || '')) return 'the share link';
  if (cfg.app) return `app=${cfg.app}`;
  if (cfg.program) return `program=${cfg.program}`;
  if (cfg.nitros9) return `nitros9=${cfg.nitros9 === true ? '1' : cfg.nitros9}`;
  if (cfg.embed === true) return 'embed=1';
  if (cfg.media.length) return `${cfg.media[0].kind}=${cfg.media[0].url}`;
  if (cfg.roms.length) return `rom=${cfg.roms[0]}`;
  return null;
}

// a scene of `start`..`end` (end-exclusive) with one caption line, or two that share its frames half and half
const scene = (id, start, end, lines) => {
  const half = start + Math.floor((end - start) / 2);
  const captions = lines.length === 2 ? [{ text: lines[0], start, end: half }, { text: lines[1], start: half, end }] : lines.map((text) => ({ text, start, end }));
  return Object.freeze({ id, start, end, captions: Object.freeze(captions.map(Object.freeze)) });
};

// The scenes of a pass. webgl: false (no CRT view to flip to) drops the Display scene; WYRMFIRE has its frames.
// basic: the copy of the listing scene (tourCopy)
export function tourScenes(mode, { webgl = true, basic = false } = {}) {
  const T = TOUR_TEXT, c = tourCopy(basic);
  if (mode === 'social') {
    return Object.freeze([
      scene('wyrmfire', 0, 400, [T.wyrmfire]),
      scene('display', 400, 500, [T.display]),
      scene('debugger', 500, 850, [T.mameShort]),
      scene('liza', 850, 1100, [T.liza]),
      scene('games', 1100, 1400, [T.games]),
      scene('end', 1400, 1500, []),
    ]);
  }
  if (mode !== 'loop') throw new Error(`tourScenes: no tour ${JSON.stringify(mode)}`);
  return Object.freeze([
    ...(webgl ? [scene('wyrmfire', 0, 1000, [T.wyrmfire, T.wyrmfireRoms]), scene('display', 1000, 1400, [T.display])]
      : [scene('wyrmfire', 0, 1400, [T.wyrmfire, T.wyrmfireRoms])]),
    scene('debugger', 1400, 2300, [T.debugger, T.mame]),
    scene('assembler', 2300, 3100, [T.assembler]),
    scene('liza', 3100, 3800, [T.liza]),
    scene('games', 3800, 4900, [T.games]),
    scene('listing', 4900, 5600, c.listing),
    scene('end', 5600, 6000, []),
  ]);
}
export const tourCaptions = (mode, opts) => tourScenes(mode, opts).flatMap((s) => s.captions);
export const captionAt = (mode, frame, opts) => (tourCaptions(mode, opts).find((c) => frame >= c.start && frame < c.end) || { text: null }).text;
export const sceneAt = (mode, frame, opts) => tourScenes(mode, opts).find((s) => frame >= s.start && frame < s.end) || null;

// The Assembler scene types the source from its first frame and is done by the frame Assemble & run is pressed on
const ASM = Object.freeze({ start: 2300, typed: 2780, run: 2800 });
export function asmTypedAt(mode, frame, n) {
  if (mode !== 'loop' || frame < ASM.start) return 0;
  return Math.min(n, Math.floor(n * (frame - ASM.start) / (ASM.typed - ASM.start)));
}

// The phone layout (js/ui/tour.js sets body.tour-phone while the tour plays in a window this narrow; play/index.html's
// .tour-phone rules): one column, the Debugger's disassembly a few lines with the PC held on one of them, and the
// caption in a bar at the bottom. The social cut's Debugger is shorter: three lines, no flags, a bigger screen.
export const TOUR_PHONE = Object.freeze({
  query: '(max-width: 700px)',
  dis: Object.freeze({ loop: Object.freeze({ lines: 5, pcLine: 3 }), social: Object.freeze({ lines: 3, pcLine: 2 }) }),
});
// Where the phone's Debugger is too short for its panels (measured on the page), one panel at a time, in this order:
// the screen while the machine runs to the breakpoint, the registers for the first half of the steps, the disassembly
// for the rest, then the screen again once it runs on. null outside the Debugger scene.
export function tourPanelAt(mode, frame, opts = {}) {
  const s = sceneAt(mode, frame, opts);
  if (!s || s.id !== 'debugger') return null;
  const ev = tourEvents(mode, opts), at = (what) => ev.filter((e) => e.do === what).map((e) => e.frame);
  const stop = at('break')[0], steps = at('step'), resume = at('resume')[0];
  if (frame < stop || frame >= resume) return 'screen';
  return frame < steps[Math.ceil(steps.length / 2)] ? 'registers' : 'disassembly';
}

// The hand-over (js/ui/tour.js): the toast that says the machine is the person's now, by where the tour was.
export const HANDOVER_TEXT = Object.freeze({
  menu: "It's yours. Esc for the menu.",
  yours: "It's yours.",
  debugger: "It's yours: stopped in the Debugger. Resume to run on.",
  // the tour could not get its files (offline, a failed download): no tour, the page as it is
  failed: "The tour couldn't load its files. It's yours. Esc for the menu.",
});
// Which of HANDOVER_TEXT's toasts a hand-over says (its key). runner: a TourRunner (its clock, the frame about to run;
// done: the social cut after its last frame). Before frame 0, while the preload is pending the machine is the page's
// own start (the welcome menu): 'menu'; in the warm-up it is WYRMFIRE: 'yours'. The Debugger scene, and the Assembler
// scene until Assemble & run has been pressed (its frame has run), leave the machine stopped there: 'debugger'
export function handoverKind(runner) {
  if (runner.error) return 'failed';
  if (runner.done) return 'menu';
  if (runner.holding) return runner.loaded && runner.warm !== null && runner.warm >= 0 ? 'yours' : 'menu';
  const s = runner.scene, id = s && s.id;
  if (id === 'debugger') return 'debugger';
  if (id === 'assembler') return runner.frame > ASM.run ? 'yours' : 'debugger';
  if (id === 'liza' || id === 'games' || id === 'end') return 'menu';
  return 'yours';
}

// The events of a pass, in frame order. Each is { frame, do } and what it needs:
//   powerOn              a fresh Dragon 64 switched on (TOUR_MACHINE), with nothing from before (a pass's own
//                        power-on, and WYRMFIRE's start, are its warm-up's: TourRunner)
//   program { path }     start a program by its card
//   key { key, down }    a key of the keyboard matrix down or up (WYRMFIRE reads the matrix)
//   view { view }        the Display view: 'crt' or 'sharp'
//   debugger { open }    the Debugger view open or closed
//   break { address }    a breakpoint set; the machine stops when it gets there
//   step                 one instruction (the machine stopped first, if it is not)
//   resume               breakpoints cleared, the machine runs on
//   assembler            the Assembler's source starts to be typed (asmTypedAt says how far)
//   assemble             Assemble & run: the source assembled, written and started
//   type { text }        a line typed at the keyboard (LIZA)
//   seed { seed }        the game's random numbers seeded (the games' header)
//   gameKey { code }     a key for the game (the built-in firmware's key codes)
//   listing              the BASIC listing opened as a link brings one
//   endCard { text }     the end card over the screen (text null: taken away)
export function tourEvents(mode, { webgl = true, basic = false } = {}) {
  const scenes = Object.fromEntries(tourScenes(mode, { webgl, basic }).map((s) => [s.id, s]));
  const social = mode === 'social', ev = [];
  const at = (frame, e) => ev.push(Object.freeze(Object.assign({ frame }, e)));
  // a pass starts with WYRMFIRE's level on screen (its warm-up ran before frame 0); its keys, as far as its scenes go
  at(0, { do: 'endCard', text: null });
  at(0, { do: 'view', view: 'crt' });
  const keysEnd = scenes.debugger.start;
  for (const [key, down, up] of WYRMFIRE_KEYS) {
    if (down >= keysEnd) continue;
    at(down, { do: 'key', key, down: true });
    at(Math.min(up, keysEnd), { do: 'key', key, down: false });
  }
  if (webgl) {
    const d = scenes.display;
    const [sharp, crt] = social ? [420, 480] : [d.start + 100, d.start + 300];
    at(sharp, { do: 'view', view: 'sharp' });
    at(crt, { do: 'view', view: 'crt' });
  }
  // the Debugger: it runs, then stops at the breakpoint, single steps, and runs on
  const g = scenes.debugger;
  at(g.start, { do: 'debugger', open: true });
  const stop = g.start + (social ? 25 : 150), steps = social ? 3 : 6, apart = social ? 75 : 88;
  at(stop, { do: 'break', address: TOUR_BREAKPOINT });
  for (let i = 1; i <= steps; i++) at(stop + i * apart, { do: 'step' });
  at(stop + (steps + 1) * apart, { do: 'resume' });
  if (!social) {
    at(ASM.start, { do: 'assembler' });
    at(ASM.run, { do: 'assemble' });
  }
  // LIZA: its program page's lines, typed once it has started (two in the loop, one in the social cut)
  const liza = programPage('liza').card, l = scenes.liza;
  at(l.start, { do: 'debugger', open: false });
  at(l.start, { do: 'program', path: TOUR_PROGRAMS.liza });
  liza.lines.slice(0, social ? 1 : 2).forEach((text, i) => at(l.start + 120 + i * liza.frames, { do: 'type', text: `${text}\n` }));
  // Minesweeper: seeded as its program page's picture is, then its keys, again from the first while the scene lasts
  const mines = programPage('minesweeper').card, s = scenes.games;
  at(s.start, { do: 'program', path: TOUR_PROGRAMS.minesweeper });
  at(s.start + 40, { do: 'seed', seed: mines.seed });
  for (let i = 0, f = s.start + 40; f < s.end - 20; i++, f += mines.frames) at(f, { do: 'gameKey', code: CARD_KEY_CODES[mines.keys[i % mines.keys.length]] });
  // the loop: a BASIC listing as a link brings one, then the end card over the welcome menu of a machine switched on
  if (!social) at(scenes.listing.start, { do: 'listing' });
  const e = scenes.end, c = tourCopy(basic);
  if (!social) {
    at(e.start, { do: 'powerOn' });
    at(e.start, { do: 'program', path: TOUR_PROGRAMS.welcome });
  }
  at(e.start, { do: 'endCard', text: social ? c.socialEnd : TOUR_TEXT.endCard });
  // (in the order made where frames are equal: a pass's power-on before its program)
  return Object.freeze(ev.map((x, i) => [x, i]).sort((a, b) => a[0].frame - b[0].frame || a[1] - b[1]).map(([x]) => x));
}

// The runner: one pass after another (the social cut: one), a frame at a time. session: the Session it plays on.
// opts:
//   mode: 'loop' | 'social'; webgl: the CRT view is there to flip to; basic: BASIC is built in (the copy, tourCopy)
//   read(path): a file's bytes or text, at once (the page fetches the tour's files first)
//   preload: () => a Promise, waited for before a pass's first frame until it has resolved once (the page's WYRMFIRE
//     files); the clock stays at frame 0 meanwhile. A rejection ends the tour (error holds it)
// Then each pass's warm-up (TOUR_WARMUP): a fresh Dragon 64, WYRMFIRE started and its title skipped, the clock still at
// frame 0; the pass's frame 0 shows the level.
//   ui: the page's parts, each optional: loading(on) (the hold before frame 0: the preload and the warm-up; true when
//     it starts, false when frame 0 is next), view(view), debugger(open), asmText(text), caption(text|null),
//     endCard(text|null), stepped() (a step taken: the Debugger shows where it is now), scene(id|null) and panel(name|null) (tourPanelAt) where they change, program(path) and
//     assembleAndRun(source) in place of the Session's own (the page's panels show what they do), listing(prog) likewise
export class TourRunner {
  constructor(session, { mode = 'loop', webgl = true, basic = false, read, preload = null, ui = {} } = {}) {
    if (!TOUR_FRAMES[mode]) throw new Error(`TourRunner: no tour ${JSON.stringify(mode)}`);
    if (typeof read !== 'function') throw new TypeError('TourRunner: read(path) gives the tour\'s files');
    this.session = session;
    this.mode = mode;
    this.opts = { webgl, basic };
    this.read = read;
    this.ui = ui;
    this.events = tourEvents(mode, this.opts);
    this.length = TOUR_FRAMES[mode];
    this.frame = 0;          // the tour's clock: the frame of the pass about to run
    this.pass = 0;
    this.done = false;
    this.error = null;
    this.preload = preload;
    this.loaded = !preload;
    this.waiting = null;     // the preload's promise while it is pending
    this.warm = null;        // the warm-up's frames run, from its start to TOUR_WARMUP.frames; null before it starts
    this.held = new Set();   // WYRMFIRE's keys down now
    this.shown = { caption: undefined, asm: -1, scene: undefined, panel: undefined };
    // the Debugger scene's panels by frame, worked out once (tourPanelAt)
    this.panels = new Map();
    for (const sc of tourScenes(mode, this.opts)) if (sc.id === 'debugger') for (let f = sc.start; f < sc.end; f++) this.panels.set(f, tourPanelAt(mode, f, this.opts));
  }
  // before a pass's frame 0: the preload pending or the warm-up running
  get holding() { return !this.done && (!this.loaded || this.warm !== TOUR_WARMUP.frames); }
  get scene() { return sceneAt(this.mode, this.frame, this.opts); }
  get caption() { return captionAt(this.mode, this.frame, this.opts); }
  text(path) { const t = this.read(path); return typeof t === 'string' ? t : new TextDecoder().decode(t); }

  // One frame slot: the events due at this frame, the machine's frame (unless the Debugger holds it), the clock on.
  // -> false once the tour is over (the social cut after its last frame, or a failed preload), true otherwise; while
  // the preload is pending nothing happens, and while the warm-up runs the machine does, both with the clock at 0
  tick() {
    if (this.done) return false;
    if (this.warm === null && this.ui.loading) this.ui.loading(true);
    if (!this.loaded) {
      if (this.warm === null) this.warm = -1;   // (loading said once: the warm-up starts at 0)
      if (!this.waiting) {
        this.waiting = Promise.resolve().then(() => this.preload()).then(() => { this.loaded = true; this.waiting = null; },
          (e) => { this.error = e; this.done = true; this.waiting = null; });
      }
      return true;
    }
    if (this.warm !== TOUR_WARMUP.frames) { this.warmUp(); return true; }
    this.due();
    if (!this.session.paused) this.session.runFrames(1);
    this.frame++;
    if (this.frame === this.length) {
      if (this.mode === 'social') { this.done = true; return false; }
      this.frame = 0; this.pass++; this.warm = null;
    }
    return true;
  }
  // a frame of the warm-up: its first switches on a fresh Dragon 64 and starts WYRMFIRE; ENTER skips the title
  warmUp() {
    const s = this.session;
    if (this.warm === null || this.warm < 0) {
      this.warm = 0;
      this.apply({ do: 'powerOn' });
      this.apply({ do: 'program', path: TOUR_PROGRAMS.wyrmfire });
    }
    if (this.warm === TOUR_WARMUP.enter) this.apply({ do: 'key', key: 'ENTER', down: true });
    if (this.warm === TOUR_WARMUP.release) this.apply({ do: 'key', key: 'ENTER', down: false });
    s.runFrames(1);
    this.warm++;
    if (this.warm === TOUR_WARMUP.frames && this.ui.loading) this.ui.loading(false);
  }
  // what the frame about to run brings: the scene where it changed, its events, then the caption, the Debugger's panel
  // and the Assembler's text where they changed
  due() {
    const f = this.frame, sc = this.scene, id = sc ? sc.id : null;
    if (id !== this.shown.scene) { this.shown.scene = id; if (this.ui.scene) this.ui.scene(id); }
    for (const e of this.events) if (e.frame === f) this.apply(e);
    const panel = this.panels.get(f) || null;
    if (panel !== this.shown.panel) { this.shown.panel = panel; if (this.ui.panel) this.ui.panel(panel); }
    const cap = this.caption;
    if (cap !== this.shown.caption) { this.shown.caption = cap; if (this.ui.caption) this.ui.caption(cap); }
    if (this.mode === 'loop' && this.ui.asmText) {
      const src = f >= ASM.start && f < ASM.run + 1 ? this.text(TOUR_FILES.asm) : null;
      const n = src ? asmTypedAt(this.mode, f, src.length) : -1;
      if (src && n !== this.shown.asm) { this.shown.asm = n; this.ui.asmText(src.slice(0, n)); }
    }
  }
  apply(e) {
    const s = this.session, ui = this.ui;
    switch (e.do) {
      case 'powerOn':
        this.held.clear();
        s.keys.set(new Set());
        s.switchMachine(TOUR_MACHINE.id, Object.assign({}, TOUR_MACHINE.config), { menu: false });
        return;
      case 'program': if (ui.program) ui.program(e.path); else s.runProgram(e.path, this.read); return;
      case 'key':
        if (e.down) this.held.add(e.key); else this.held.delete(e.key);
        s.keys.set(new Set(this.held));
        return;
      case 'view': if (ui.view) ui.view(e.view); return;
      case 'debugger': if (ui.debugger) ui.debugger(e.open); return;
      case 'break': s.debug.addBreakpoint(e.address); return;
      // (stopped before and after, as the Debugger's Step leaves it: a step alone leaves the machine running)
      case 'step': { const d = s.debug; if (!d.stopped) d.halt(); d.step(); if (!d.stopped) d.halt(); if (ui.stepped) ui.stepped(); return; }
      case 'resume': s.debug.clearBreakpoints(); s.resume(); return;
      case 'assembler': this.shown.asm = -1; return;
      case 'assemble': {
        const src = this.text(TOUR_FILES.asm);
        if (ui.assembleAndRun) { ui.assembleAndRun(src); return; }
        const res = assemble(src, s.personMachine.config.cpu);
        if (!res.ok) throw new Error(`${TOUR_FILES.asm}: ${res.errors.map((x) => `line ${x.line}: ${x.message}`).join('; ')}`);
        s.runAssembled(res);
        return;
      }
      case 'type': s.typeText(e.text); return;
      case 'seed': { const m = s.shownMachine; m.poke(GAMES.seed, e.seed >> 8); m.poke(GAMES.seed + 1, e.seed & 0xFF); return; }
      case 'gameKey': s.shownMachine.stubKeys.push(e.code); return;
      case 'listing': {
        const prog = { machine: TOUR_MACHINE.id, config: {}, text: this.text(TOUR_FILES.listing), source: null, typeIn: false };
        if (ui.listing) ui.listing(prog); else s.openSharedProgram(prog, { kind: 'tour' });
        return;
      }
      case 'endCard': if (ui.endCard) ui.endCard(e.text); return;
      default: throw new Error(`TourRunner: no event ${e.do}`);
    }
  }
}
