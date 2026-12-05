/*
 * The arrival card: what a link brought (a moment, a BASIC program, a type-in, a LIZA postcard, a program with its
 * source, a program file), said once, beside the screen and never over it: under the monitor on a phone, above it
 * from 701 px up (play/index.html #arrival). Its words are js/arrival-text.js's (arrivalCard: the approved
 * copy, pinned by tests/arrival-text.test.js); this module renders them and wires the actions.
 *
 * One card at a time: a headline, one sentence, exactly one primary action first (▶ Run wherever something can start),
 * outlined secondaries, and a 14 px line of minor links (Report this link for a short link, What are ROMs?, a real
 * machine's files). Nothing a link holds runs before Run (the consent rule: Session.linkHeld; a PAUSED chip sits in the
 * screen's corner meanwhile, and the snapshot's toast and the sound chip stay quiet while the card shows: Run is a
 * gesture, so it starts the sound too). A moment's or a program file's card goes on Run (the machine speaks for itself
 * after); a BASIC program's Run types RUN, which ends its arrival as the person's first key does (Session.touch). The
 * card never takes the focus: the first key goes to the machine. A screen reader hears it all the same: its sentence
 * (#arrivalText) is aria-live="polite", so each card is announced as it changes, without moving the focus.
 *
 * The same card says what isn't an arrival yet (`notice`): a link that can't open (cut short or damaged, a short link
 * that's gone, from a newer or an older CLOADM: js/arrival-text.js problemCard, in the warning colours, one button), and
 * a link's moment that needs ROMs this browser doesn't have (momentRomsCard, raised by js/ui/snapshot-panel.js).
 *
 * The openers (a program, a postcard, a source, a program file; a moment through js/ui/snapshot-panel.js) ask the
 * switch question first when the page holds something of the person's (Session.switchLoses), as below.
 */
import { SessionError } from '../session.js';
import { profiles } from '../machines/profiles.js';
import { $ } from './page.js';
import { arrivalCard, problemCard } from '../arrival-text.js';

// the id an action's button has: btnArrival<Action> (btnArrivalRun, btnArrivalStart, btnArrivalRoms, ...)
export const arrivalButtonId = (id) => `btnArrival${id[0].toUpperCase()}${id.slice(1)}`;

// startOver(program): a moment from its beginning (as the snapshot toast's Start over); reportUrl(id): the address
// "Report this link" opens for a short link, or null for none; openRoms: Add ROMs
export function setupArrival(page, { startOver, reportUrl, openRoms, confirmSwitch, openMoment }) {
  const { session } = page;
  const card = $('arrival');
  // a card that is not an arrival's (a link that can't open, a moment waiting for ROMs): { spec, on: { [action]: fn } }
  let notice = null;
  // while the tour plays (js/ui/tour.js): the card's buttons and links do nothing (aria-disabled, their clicks
  // swallowed); the hand-over makes them live
  let inert = false;
  const off = (e) => { if (inert) { e.preventDefault(); e.stopImmediatePropagation(); } };
  const attempt = (fn) => { try { fn(); } catch (e) { page.status(e.message, true); if (!(e instanceof SessionError)) console.error(e); } };
  function render(spec) {
    card.hidden = !spec;
    $('pausedChip').hidden = !session.linkHeld;
    if (!spec) { fitSlim(); return; }
    $('soundChip').hidden = true;   // (js/ui/welcome.js keeps it down while the card shows)
    card.classList.toggle('problem', spec.tone === 'problem');
    $('arrivalHead').textContent = spec.head;
    $('arrivalText').textContent = spec.body;
    const a = session.arrivedFromLink, b = a && a.basic, listing = !!b && !b.listed;
    $('arrivalListing').textContent = listing ? b.text : '';
    $('arrivalListing').hidden = !listing;
    const bar = $('arrivalActions');
    bar.replaceChildren(...[spec.primary, ...spec.secondary].filter(Boolean).map((act, i) => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.id = arrivalButtonId(act.id);
      if (i === 0 && act === spec.primary) btn.className = 'primary';
      if (act.id === 'run' && act.label === 'Run') { const g = document.createElement('span'); g.className = 'glyph'; g.setAttribute('aria-hidden', 'true'); g.textContent = '▶'; btn.append(g); }
      btn.append(act.label);
      btn.onclick = () => act_(act.id);
      if (inert) btn.setAttribute('aria-disabled', 'true');
      btn.addEventListener('click', off, true);
      return btn;
    }));
    const minor = $('arrivalMinor');
    minor.replaceChildren(...spec.minor.map((m) => {
      if (m.text) { const t = document.createElement('span'); t.textContent = m.label; return t; }
      if (m.id === 'report' || m.id === 'whatRoms') {
        const l = document.createElement('a');
        l.id = m.id === 'report' ? 'arrivalReport' : 'arrivalWhatRoms';
        l.textContent = m.label; l.target = '_blank'; l.rel = 'noopener noreferrer';
        l.href = m.id === 'report' ? reportUrl(a.id) : 'help/#roms';
        if (inert) l.setAttribute('aria-disabled', 'true');
        l.addEventListener('click', off, true);
        return l;
      }
      const btn = document.createElement('button');
      btn.type = 'button'; btn.textContent = m.label; btn.dataset.ext = m.label;
      btn.onclick = () => act_(m.id);
      if (inert) btn.setAttribute('aria-disabled', 'true');
      btn.addEventListener('click', off, true);
      return btn;
    }));
    minor.hidden = !spec.minor.length;
    fitSlim();
  }
  // A phone on its side (the touch keys' split keyboard): a card with nothing to press (a postcard at its end, "Your
  // turn: type to LIZA.") is `slim`, one line of its sentence over the screen's column, above the tube, that covers no
  // key and takes no tap (play/index.html); its headline stays as the section's label, visually hidden, and its sentence
  // is still announced (aria-live). Its minor line has no room there: a short link's "Report this link" moves to the
  // panel's Menu (#tkMenuSheet) while the card is slim, and goes with the arrival.
  const sideways = matchMedia('(orientation: landscape) and (max-height: 500px)');
  function fitSlim() {
    const a = session.arrivedFromLink;
    const slim = !card.hidden && !$('arrivalActions').childElementCount && document.body.classList.contains('touch-keys') && sideways.matches;
    if (card.classList.contains('slim') !== slim) card.classList.toggle('slim', slim);
    const url = slim && a && a.kind === 'short' && a.id ? reportUrl(a.id) : null;
    const sheet = $('tkMenuSheet');
    let row = sheet.querySelector('[data-item="report"]');
    if (!url) { if (row) { row.previousElementSibling.remove(); row.remove(); } return; }
    if (!row) {
      const sep = document.createElement('span'); sep.className = 'tkmenu-sep'; sep.setAttribute('role', 'separator');
      row = document.createElement('a'); row.dataset.item = 'report'; row.id = 'tkReport';
      row.target = '_blank'; row.rel = 'noopener noreferrer';
      const name = document.createElement('span'); name.textContent = 'Report this link'; row.append(name);
      sheet.append(sep, row);
    }
    if (row.getAttribute('href') !== url) row.href = url;
  }
  sideways.addEventListener('change', fitSlim);
  new MutationObserver(fitSlim).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  function show() {
    const a = session.arrivedFromLink;
    if (a) notice = null;   // (an arrival replaces any notice: the link opened after all, or another one did)
    const exts = a && a.file && a.file.state === 'ready' && fileCard ? session.fileShares.downloads(fileCard) : [];
    // (a report link only where the page has a short-link service to report to)
    const spec = a ? arrivalCard(a.kind === 'short' && a.id && !reportUrl(a.id) ? Object.assign({}, a, { id: null }) : a, { exts }) : notice ? notice.spec : null;
    render(spec);
  }
  // a card that is not an arrival's: shown until an action of it, or an arrival, takes it down
  function showNotice(spec, on = {}) { notice = { spec, on }; show(); }
  function clearNotice() { notice = null; show(); }

  // what each action does (the card's spec names them: js/arrival-text.js)
  function act_(id) {
    if (notice && !session.arrivedFromLink) {
      const fn = notice.on[id];
      if (id === 'ok' || id === 'notNow') clearNotice();
      if (id === 'reload') { location.reload(); return; }
      if (fn) attempt(fn);
      return;
    }
    const a = session.arrivedFromLink;
    if (!a) return;
    if (id === 'run') {
      if (a.source) { runSource(); return; }
      // a listed BASIC program, or a type-in all typed in: Run types RUN (the person's input: the card goes with it)
      if (a.basic || a.typeIn) { attempt(() => session.typeTextPaced('RUN\n', session.personMachine)); page.focus(); return; }
      attempt(() => session.runLink());
      page.focus();
    } else if (id === 'start') startOver(a.program);
    else if (id === 'roms') openRoms(a.file && a.file.state === 'needs-dos' ? { to: 'disk' } : undefined);
    else if (id === 'notNow') { fileWaiting = null; waiting = null; session.dismissArrival(); page.focus(); }
    else if (id === 'copyListing') copyListing();
    else if (id === 'typeIn') { session.typeIns.play(); page.focus(); }
    else if (id === 'allAtOnce') { session.typeIns.skip(); page.focus(); }
    else if (id === 'replay') { session.postcards.play(); page.focus(); }
    else if (id === 'skipEnd') { session.postcards.skip(); page.focus(); }
    else if (id === 'showSource') { page.openView('#debugger'); $('asmSource').focus(); }
    else if (id.startsWith('real:')) {
      if (!fileCard) return;
      attempt(() => { const f = session.fileShares.download(fileCard, id.slice(5)); page.download(f.name, f.bytes, f.type); page.toast(`Saved ${f.name}`); });
    }
  }
  async function copyListing() {
    const text = $('arrivalListing').textContent;
    try { await navigator.clipboard.writeText(text); page.toast('Listing copied'); }
    catch (e) { getSelection().selectAllChildren($('arrivalListing')); page.toast('Press Ctrl+C to copy the listing'); }
  }

  // ---------------- the switch question a link's machine change asks ----------------
  // A link's program, postcard or source opens on a fresh machine of the sender's model. On a page that holds
  // nothing of the person's (a first visit's welcome menu, a fresh BASIC: Session.switchLoses) it opens without
  // asking; with something to lose - a key typed while the link's payload was in flight, work on a machine the person
  // switched to meanwhile, a BASIC session beside the chat, a disk or tape in - it asks first, as
  // js/ui/snapshot-panel.js does for a moment. And when a question is already open (their own switch from the menu,
  // asked while the link was fetched), the link's question replaces it rather than opening behind it: the same
  // `$('switchConfirm').hidden` test a moment's open makes.
  // to: { name, id, config } for confirmSwitch. open(): what the link does, which does the switch itself, so the
  // question's message and the switch cannot disagree. It runs only when the link may open - now, or when the person
  // answers Switch - and only it shows the card and gives the machine the focus: an unanswered question holds it.
  // The question is asked of the machine on screen NOW, not of the one the link was fetched for: a person who
  // switched meanwhile and typed on the new machine has work there too (Session.switchLoses asks about that one).
  // the fragment a link arrived in, while its question waits: Cancel puts it back (the readers strip it before the
  // question, and it is read once, at startup, so nothing re-reads it in this visit - a reload offers the link again,
  // which is what the person had). One slot, like the question itself: a second link's question replaces the first's,
  // so its fragment replaces that one too, and Cancel gives back the link being asked about. Cleared when answered
  // either way (Switch by each opener, Cancel by relink).
  let heldHash = null;
  const relink = () => { if (heldHash) history.replaceState(null, '', location.pathname + location.search + heldHash); heldHash = null; };
  function openOrAsk(to, open, onCancel = null) {
    if (!to || (!session.switchLoses(to.id, to.config) && $('switchConfirm').hidden)) { open(); return; }
    confirmSwitch(to, open, onCancel);
  }
  // What a link does once it may open, with its SessionError said as a status: the question's Switch runs it from the
  // machine panel's click, where a throw would be an uncaught page error. After it, the card and the focus, as a
  // moment's arrival leaves them.
  function thenOpen(open) {
    return () => {
      try { open(); }
      catch (e) { page.status(e.message, true); if (!(e instanceof SessionError)) console.error(e); return; }
      show();
      page.focus();
    };
  }

  // the switch each link makes, as the opener itself does it: the machine, and the config the Session will use
  // (prog/config from the link, merged over the saved config only when the link names any: Session.openSharedProgram).
  // A target equal to the machine in use would switch to nothing (Session.switchLoses is asked for it all the same:
  // it is the same question the menu asks).
  // (null for a machine this build does not have: openOrAsk then opens directly, and the opener's own check -
  // Session.checkedProgram - says it as a SessionError, which is what a person sees; without this, profiles[id].name
  // would throw a TypeError out of the click)
  function programSwitch(prog) {
    if (!Object.hasOwn(profiles, prog.machine)) return null;
    const config = Object.keys(prog.config).length ? Object.assign(session.savedConfig(prog.machine), prog.config) : session.savedConfig(prog.machine);
    return { name: profiles[prog.machine].name, id: prog.machine, config };
  }
  function postcardSwitch(pc) {
    if (!Object.hasOwn(profiles, pc.machine)) return null;
    return { name: profiles[pc.machine].name, id: pc.machine, config: session.postcards.lizaConfig(pc.machine) };
  }
  function sourceSwitch(card) {
    if (!Object.hasOwn(profiles, card.machine)) return null;
    const config = Object.keys(card.config).length ? Object.assign(session.savedConfig(card.machine), card.config) : session.savedConfig(card.machine);
    return { name: profiles[card.machine].name, id: card.machine, config };
  }
  // ---------------- a shared BASIC program ----------------
  let waiting = null;    // { prog, link }: a program waiting for its machine's BASIC ROM
  let opening = false;   // (the switch inside it emits 'roms', 'machine' and 'arrival': not a second arrival)
  // the program, opened on a fresh machine of its model (Session.openSharedProgram: it records the arrival the card
  // shows); an error is said as a status. link: { kind: 'long' | 'short', id }
  function openProgram(prog, link = { kind: 'long' }) {
    openOrAsk(programSwitch(prog), thenOpen(() => { heldHash = null; doProgram(prog, link); }), relink);
  }
  function doProgram(prog, link) {
    let r;
    waiting = null; opening = true;
    try { r = session.openSharedProgram(prog, link); }
    finally { opening = false; }
    waiting = r.state === 'needs-roms' ? { prog, link } : null;
  }
  // the tour's listing (js/tour.js, scene 7): opened as a link's program is, with the tour's head on its card
  // (kind 'tour'), and no switch question: the tour's machine holds nothing of the person's
  function openTourProgram(prog) {
    doProgram(prog, { kind: 'tour' });
    show();
  }
  function setInert(on) { inert = !!on; show(); }
  // ---------------- a LIZA postcard ----------------
  // the postcard, opened: LIZA (this model's build, fetched as the welcome menu fetches it) started afresh, waiting for
  // Replay or Skip. link: { kind: 'long' | 'short', id }
  async function openPostcard(pc, link = { kind: 'long' }) {
    let bytes;
    try { bytes = await page.fetchBytes(`examples/${session.postcards.fileFor(pc.machine)}`); }
    catch (e) { page.status(e.message, true); if (!(e instanceof SessionError)) console.error(e); return; }
    // (the question is asked after the fetch, as a moment's is after its payload arrives: nothing may switch while
    // the person is answering, and a key typed during that fetch is seen - the case the brief names)
    openOrAsk(postcardSwitch(pc), thenOpen(() => { heldHash = null; session.postcards.open(pc, link, bytes); }), relink);
  }
  // while a postcard or a type-in still has lines to type, a key on the machine is not typed into it: it skips to the
  // end (the window's capture phase, ahead of js/ui/screen.js's keyboard)
  const replaying = () => (session.postcards.pending ? session.postcards : session.typeIns.pending ? session.typeIns : null);
  addEventListener('keydown', (e) => {
    const r = replaying();
    if (!r || !page.toMachine(e) || e.ctrlKey || e.metaKey || e.altKey || ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat) r.skip();
  }, true);
  addEventListener('keyup', (e) => { if (replaying() && page.toMachine(e)) e.stopImmediatePropagation(); }, true);

  // ---------------- a program with its source ----------------
  let sourceCard = null;   // the source that arrived (Run builds it again)
  // opened: a fresh machine of its model, the source in the Assembler, nothing run. link: { kind: 'long' | 'short', id }
  async function openSource(card, link = { kind: 'long' }) {
    let include;
    try { include = await page.assembler.includesFor(card.source); }
    catch (e) { page.status(e.message, true); if (!(e instanceof SessionError)) console.error(e); return; }
    openOrAsk(sourceSwitch(card), thenOpen(() => {
      heldHash = null;
      session.sources.open(card, link, include);
      page.assembler.setSource(card.source, card.name);
      sourceCard = card;
    }), relink);
  }
  // Run on a source's card: built again (INCLUDE from examples/ only) and started, only when it builds to the link's crc
  async function runSource() {
    if (!sourceCard) return;
    const card = sourceCard;
    try { page.status(session.sources.run(card, await page.assembler.includesFor(card.source))); }
    catch (e) { page.status(e.message, true); if (!(e instanceof SessionError)) console.error(e); show(); return; }
    page.focus();
  };

  // ---------------- a program file ----------------
  let fileCard = null;       // the program file that arrived (Start from the beginning opens it again from its bytes)
  let fileOpening = false;   // (the open switches machines and ROMs, which emit 'roms' and 'machine': not a second arrival)
  let fileWaiting = null;    // { card, dos }: a program file waiting for its model's ROMs or its disk ROM (Add ROMs… power cycles, which ends the arrival)
  let fileRomsMeanwhile = false;   // ROMs added while a file was opening (after the open's own switch of machine and ROMs)
  // Each open of a file (a link, Start from the beginning, a reopen with ROMs) takes the next number; only the latest
  // may decide the card. A link opened while an earlier one is still opening (its disk's import takes seconds) takes
  // it over: the earlier open, when it settles, shows nothing, clears nothing and opens nothing again, and ROMs added
  // meanwhile count for the latest one.
  let fileGen = 0;
  // the ROMs the waiting file lacks are stored now (both missing: either one added opens it again, and the card then
  // names what is still missing)
  function fileReady() {
    const w = fileWaiting.card;
    const dosReady = () => session.fileShares.diskRomReady(), basicReady = () => session.machineRoms(w.machine).bootable;
    return fileWaiting.state === 'needs-dos' ? dosReady() : fileWaiting.state === 'needs-both' ? dosReady() || basicReady() : basicReady();
  }
  // opened: a fresh machine of its model on its BASIC, the file loaded from the link's bytes (js/file-share.js open)
  // (again: the reopens one open has led to, at most one, so a decision that keeps disagreeing with fileReady can't loop)
  async function doFile(card, link, again = 0) {
    const gen = ++fileGen;
    fileCard = card; fileOpening = true; fileWaiting = null;
    let info;
    try {
      // (cleared before the open, which may run to its end before it returns: a ROM added inside it -- at the disk's
      // mount, in a 'disks' listener -- counts. The open's own switch emits 'roms' too: that costs at most a reopen
      // whose result was stale anyway)
      fileRomsMeanwhile = false;
      info = await session.fileShares.open(card, link);
    }
    catch (e) { if (gen === fileGen) { page.status(e.message, true); if (!(e instanceof SessionError)) console.error(e); } return; }
    finally { if (gen === fileGen) fileOpening = false; }
    if (gen !== fileGen) return;        // a later open has the card now
    if (info.state === 'left') return;  // the person switched machine while it opened: that arrival is over
    if (/^needs-/.test(info.state)) fileWaiting = { card, state: info.state };
    // ROMs added while it was opening (a disk's import into the library takes seconds): the open may have decided what
    // is missing before they came - a disk ROM added after the mount put the bare controller in - and the listener
    // below let them pass while it ran. If they are what it waits for, it opens again now, with them.
    // (only while this arrival still stands on its machine: a person who left it, or another link over it, is not
    // pulled back)
    const stands = session.arrivedFromLink && session.arrivedFromLink.file === info && session.personMachine.id === card.machine;
    if (fileWaiting && fileRomsMeanwhile && fileReady() && stands && again < 1) { doFile(card, link, again + 1); return; }
    show();
    page.focus();
  }
  function openFile(card, link = { kind: 'long' }) {
    openOrAsk(programSwitch(card), () => { heldHash = null; doFile(card, link); }, relink);
  }
  // ROMs added while a program file waits for them: it opens now
  session.on((ev) => {
    if (fileOpening) { if (ev === 'roms') fileRomsMeanwhile = true; return; }   // (doFile looks at them once it settles)
    if (!fileWaiting) return;
    const w = fileWaiting.card;
    if (ev === 'roms' && fileReady()) doFile(w, { kind: 'long' });
    // another model (the person switched away): it no longer waits there
    else if (ev === 'machine' && session.shownMachine.id !== w.machine) fileWaiting = null;
  });

  session.on((ev) => {
    if (ev === 'arrival') show();
    if (opening || !waiting) return;
    // ROMs added while the program waits: it loads and is listed now, on a fresh machine of its model. The wait ends
    // here, before the question (a declined switch must not leave it armed for the next ROMs to ask again; the old
    // doProgram cleared it on entry, and the question now comes before any doProgram).
    if (ev === 'roms' && session.machineRoms(waiting.prog.machine).bootable) {
      const w = waiting; waiting = null;
      openProgram(w.prog, w.link);
    }
    // another model (the person switched away): it no longer waits there
    else if (ev === 'machine' && session.shownMachine.id !== waiting.prog.machine) waiting = null;
  });
  show();
  // ---------------- every link ----------------
  // A URL's fragment that is a share link (#z=, or #l=<id>.<key> fetched from `store`): read (Session.readLink: one
  // format for all of them), the fragment removed, and what it holds opened by its own opener -> true; false when the
  // fragment is not a link. A link that can't be opened (cut short, damaged, from before 0.4.3, from a newer CLOADM,
  // removed) is said as a status. A long link is held while a switch question waits, and put back if it is declined
  // (relink); a short link's id goes with its arrival (Report this link).
  async function takeLink(hash, store) {
    let got;
    try { got = await session.readLink(hash, store); }
    catch (e) {
      if (!(e instanceof SessionError)) throw e;
      history.replaceState(null, '', location.pathname + location.search);
      // a link that can't open says why on the card, in the warning colours (cut short, damaged, gone, from a newer or an
      // older CLOADM); any other failure (a network error) as a status
      const problem = problemCard(e.linkReason);
      if (problem) showNotice(problem); else page.status(e.message, true);
      return true;
    }
    if (!got) return false;
    history.replaceState(null, '', location.pathname + location.search);
    const link = got.link.kind === 'short' ? { kind: 'short', id: got.link.id } : { kind: 'long' };
    if (link.kind === 'long' && got.what !== 'moment') heldHash = hash;
    if (got.what === 'program') openProgram(got.value, link);
    else if (got.what === 'postcard') await openPostcard(got.value, link);
    else if (got.what === 'source') await openSource(got.value, link);
    else if (got.what === 'file') openFile(got.value, link);
    else openMoment(got.value, { shared: true, link });
    return true;
  }

  return { show, showNotice, clearNotice, openProgram, openPostcard, openSource, openFile, takeLink, openTourProgram, setInert,
    get inert() { return inert; } };
}
