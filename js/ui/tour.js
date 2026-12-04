/*
 * The tour on the page (?demo=1, ?demo=social): js/tour.js's TourRunner played by the screen's frame loop, one tick
 * per frame slot of the Dragon 64 (50 a second, from the loop's own time: js/ui/screen.js asks page.driver in place of
 * Session.advance while the tour plays), with the parts only a page has:
 *   - the captions, in three places: the line under the screen (#screenNotes: #tourCaption, the desktop's emulator
 *     view), the chip on the monitor's bezel (#tourChip: the touch layouts, where that line is not shown) and the slot
 *     beside #dbgStatus in the Debugger's header (#dbgTourCaption: the Debugger and Assembler scenes). Each has Stop tour;
 *   - the "Loading the tour…" card over the screen while a pass waits for its first frame (the preload, then WYRMFIRE's
 *     warm-up: ui.loading), and the end card over the screen area (never in the machine's picture);
 *   - the Display view (the Display tab's own set), the Debugger view (its hash), the Assembler's text and Assemble & run
 *     (the panel's own, no click), and the listing card (js/ui/arrival.js, kind 'tour': its buttons inert while the tour
 *     plays).
 * The preload: WYRMFIRE's quiet start (js/ui/wyrmfire.js: the same files from the same places, no strip, no toast),
 * then the cards and files the tour reads (each fetched once, read synchronously after). It fails (offline, a failed
 * download): the hold ends, and the page is the person's with a toast saying the tour couldn't load.
 *
 * The hand-over: the first keydown, pointerdown or Stop tour stops the runner where it is (nothing reset, no machine
 * switched), takes the event (a key never reaches the machine or the input layer; a tap's click is swallowed with it),
 * starts the sound (it is a gesture), takes the captions, the loading card and the end card away, makes the listing
 * card live, and says whose it is (js/tour.js handoverKind): "It's yours." / "It's yours. Esc for the menu." / "It's
 * yours: stopped in the Debugger. Resume to run on." (the machine is left stopped there: halted first if the tour had
 * resumed it). The page stays isolated (js/page-boot.js: the same memory stores, no Claude, no service worker; the
 * Leave guard asks as before).
 *
 *   setupTour(page, { mode, arrival, assembler, display, wyrmfire, basic }) -> the tour (window.emu.tour):
 *     start()                 the first pass begins (the welcome start has run)
 *     playing                 the runner has the machine (false after the hand-over)
 *     handOver(how)           what a key, a tap and Stop tour do ('key' | 'tap' | 'stop'); -> its record, or null
 *     handedOver              { how, kind, text, scene, frame, pass } once handed over, else null
 *     runner                  the TourRunner playing now
 *     runTo(frame), steps(n), freeze(on), restart({ basic }) for the browser check (freeze: the loop's own driving held, so
 *                             only runTo and steps move the clock): the clock run (synchronously, frame slot by frame slot,
 *                             as the loop would) to the next time it reads `frame` past the hold; a fresh runner (the
 *                             copy that depends on BASIC built in forced), the machine taken back after a hand-over
 */
import { TourRunner, TOUR_FPS, TOUR_PROGRAMS, TOUR_FILES, TOUR_MACHINE, HANDOVER_TEXT, handoverKind, tourBasic } from '../tour.js';
import { WYRMFIRE_PIN as PIN } from '../wyrmfire/pin.js';
import { cardVariant } from '../media/link.js';
import { $ } from './page.js';

const FRAME_MS = 1000 / TOUR_FPS;

export function setupTour(page, { mode, arrival, assembler, display, wyrmfire, basic = tourBasic() }) {
  const { session } = page;
  // ---------------- the files: fetched once, then read synchronously ----------------
  const files = new Map();
  const read = (p) => { if (!files.has(p)) throw new Error(`The tour has no file ${p}.`); return files.get(p); };
  let loaded = null;
  async function fetchFiles() {
    const get = async (p) => { if (!files.has(p)) files.set(p, await page.fetchBytes(p)); return files.get(p); };
    for (const card of Object.values(TOUR_PROGRAMS)) {
      const json = new TextDecoder().decode(await get(card));
      const dir = card.slice(0, card.lastIndexOf('/') + 1);
      const { card: c } = cardVariant(json, { machine: TOUR_MACHINE.id, config: TOUR_MACHINE.config });
      // (WYRMFIRE's engine and level come from its own start, checked against the pin)
      for (const f of c.open.start.files) if (!files.has(dir + f.data)) await get(dir + f.data);
    }
    for (const p of Object.values(TOUR_FILES)) await get(p);
  }
  // the runner's preload: WYRMFIRE's quiet start (it runs, under the loading card), then everything else
  function preload() {
    if (!loaded) {
      loaded = (async () => {
        const got = await wyrmfire.start({ quiet: true });
        files.set(PIN.files.engine.path, got.engine);
        files.set(PIN.files.level.path, got.level);
        await fetchFiles();
      })();
    }
    return loaded;
  }

  // ---------------- what the page shows ----------------
  const slots = [['tourCaption', 'tourCaptionText'], ['tourChip', 'tourChipText'], ['dbgTourCaption', 'dbgTourCaptionText']];
  function caption(text) {
    for (const [box, t] of slots) { $(t).textContent = text || ''; $(box).hidden = !text; }
  }
  function endCard(text) { $('tourEndText').textContent = text || ''; $('tourEnd').hidden = !text; }
  // (a pass's hold begins: the end card of the pass before goes, and the card covers the screen until frame 0)
  function loading(on) {
    $('tourLoading').hidden = !on;
    if (on) { endCard(null); caption(null); }
  }
  let pending = null;   // an Assemble & run under way: the clock waits for it
  const ui = {
    loading,
    caption,
    endCard,
    view: (view) => display.set({ view }),
    debugger: (open) => { if (open) page.openView('#debugger'); else page.closeView(); },
    asmText: (text) => {
      assembler.setSource(text, TOUR_FILES.asm.split('/').pop());
      const ta = $('asmSource');
      ta.scrollTop = ta.scrollHeight;
    },
    // (the panel's Assemble & run, awaited: the clock waits for the program to start, so it starts on the same frame
    // every pass)
    assembleAndRun: (source) => {
      const p = pending = assembler.assembleAndRun(source).then((res) => { if (!res) throw new Error(`${TOUR_FILES.asm} did not assemble.`); });
      p.catch((e) => { runner.error = runner.error || e; finished(); }).finally(() => { if (pending === p) pending = null; });
    },
    listing: (prog) => arrival.openTourProgram(prog),
  };

  // ---------------- the runner, driven by the screen's loop ----------------
  let runner = null, playing = false, ended = false, acc = 0, stepping = false, frozen = false, handedOver = null;
  const make = (opts = {}) => new TourRunner(session, { mode, webgl: !!page.crtAvailable, basic: opts.basic ?? basic, read, preload, ui });
  // one frame slot; -> false once the runner has nothing more to play
  function step() {
    let more;
    try { more = runner.tick(); } catch (e) { console.error(e); runner.error = runner.error || e; more = false; }
    if (!more) finished();
    return more;
  }
  // the social cut after its last frame: its end card held, the machine still under it (a key or a tap hands over);
  // a failed preload or a failed step: the hold ends, and the page is the person's
  function finished() {
    ended = true;
    if (runner.error) { console.warn(`The tour stopped: ${runner.error.message || runner.error}`); handOver('failed'); }
  }
  // the loop's time -> frame slots run (js/ui/screen.js: in place of Session.advance)
  function drive(dt) {
    if (!playing || ended || stepping || frozen || pending) return 0;
    acc += Math.min(dt, 200);
    let n = 0;
    while (acc >= FRAME_MS && n < 4 && !ended && !pending) { acc -= FRAME_MS; step(); n++; }
    if (acc > FRAME_MS * 4) acc = 0;
    return n;
  }

  // ---------------- the hand-over ----------------
  function handOver(how) {
    if (!playing) return null;
    const kind = how === 'failed' ? 'failed' : handoverKind(runner);
    const scene = runner.scene ? runner.scene.id : null;
    playing = false;
    page.tourPlaying = false;
    document.body.classList.remove('tour');
    page.driver = null;
    // the tour's fingers off the keys (its walk through WYRMFIRE's level); the person's own keys start from none
    session.keys.set(new Set());
    // stopped in the Debugger, as the toast says: halted if the tour had resumed it (or had not stopped it yet), and the
    // tour's breakpoint gone, so Resume runs on
    if (kind === 'debugger') {
      if (!session.debug.stopped) session.debug.halt();
      session.debug.removeBreakpoint(runner.events.find((e) => e.do === 'break').address);
    }
    // (the gesture's sound: made and resumed now; stopped in the Debugger the page suspends it again until Resume)
    if (how !== 'failed') page.audio.unlock();
    caption(null);
    endCard(null);
    $('tourLoading').hidden = true;
    arrival.setInert(false);
    const text = HANDOVER_TEXT[kind];
    handedOver = { how, kind, text, scene, frame: runner.frame, pass: runner.pass, machineFrame: session.shownMachine ? session.shownMachine.frameCount : null };
    page.toast(text);
    return handedOver;
  }
  // the first key or tap, before anything else on the page sees it (the window's capture phase: ahead of the screen's
  // keys, the input layer, the Leave guard and the toasts' own clearing)
  let swallowKey = null, swallowClick = false;
  const take = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  addEventListener('keydown', (e) => {
    if (!playing) return;
    // (a browser shortcut, with Ctrl or Cmd, stays the browser's: it hands over all the same)
    if (e.ctrlKey || e.metaKey) e.stopImmediatePropagation(); else take(e);
    swallowKey = e.code;
    handOver('key');
  }, true);
  addEventListener('keyup', (e) => { if (swallowKey !== null && e.code === swallowKey) { swallowKey = null; take(e); } }, true);
  addEventListener('pointerdown', (e) => {
    if (!playing) { swallowClick = false; return; }
    take(e);
    swallowClick = true;
    handOver(e.target && e.target.closest && e.target.closest('#btnTourStop, #btnTourChipStop, #btnDbgTourStop') ? 'stop' : 'tap');
  }, true);
  // the tap's own click (and its mouseup, pointerup and touchend go on: the sound's unlock listens to those)
  addEventListener('click', (e) => { if (swallowClick) { swallowClick = false; take(e); } }, true);
  // Stop tour pressed with no pointer (a keyboard's Enter is a keydown, which hands over first; a screen reader's
  // activation is a click alone)
  for (const id of ['btnTourStop', 'btnTourChipStop', 'btnDbgTourStop']) $(id).addEventListener('click', () => handOver('stop'));

  // the hold shows from the page's first moment (the welcome start runs under it), the tour's caption line alone
  loading(true);
  document.body.classList.add('tour');
  const tour = {
    start() {
      if (runner) return;
      runner = make();
      playing = true;
      arrival.setInert(true);
      page.driver = drive;
    },
    get playing() { return playing; },
    get handedOver() { return handedOver; },
    get runner() { return runner; },
    handOver,
    // the browser check: the clock run to the next time it reads `frame` with the pass's hold over, frame slot by frame
    // slot as the loop runs them (the loop's own driving waits meanwhile)
    async runTo(frame) { return run(() => !(runner.frame === frame && !runner.holding)); },
    // n frame slots, as the loop runs them
    async steps(n) { return run((i) => i < n); },
    // the loop's own driving held (on) or let go: the checks move the clock only with runTo and steps
    freeze(on) { frozen = !!on; acc = 0; },
  };
  // the checks' run of the clock: frame slots while more(slots run so far), awaiting what the loop would wait for
  async function run(more) {
    if (!playing) throw new Error('The tour is not playing.');
    stepping = true;
    try {
      for (let n = 0; more(n);) {
        if (ended) throw new Error(`The tour ended at frame ${runner.frame}.`);
        if (pending) { await pending.catch(() => {}); continue; }
        if (!runner.loaded && runner.waiting) { await runner.waiting.catch(() => {}); continue; }
        step();
        n++;
        if (n % 25 === 0) await new Promise((r) => setTimeout(r, 0));
        if (!playing) throw new Error('The tour was handed over.');
      }
    } finally { stepping = false; }
    return { frame: runner.frame, pass: runner.pass, scene: runner.scene && runner.scene.id };
  }
  Object.assign(tour, {
    // a fresh runner from its first pass (basic: the copy for BASIC built in, forced); after a hand-over the tour takes
    // the machine back (the checks hand over in every scene on one page), the view it left closed
    restart(opts = {}) {
      if (!playing) {
        playing = true;
        handedOver = null;
        page.tourPlaying = true;
        document.body.classList.add('tour');
        arrival.setInert(true);
        page.closeView();
        page.driver = drive;
      }
      runner = make(opts);
      ended = false;
      pending = null;
      acc = 0;
      loading(true);
    },
  });
  return tour;
}
