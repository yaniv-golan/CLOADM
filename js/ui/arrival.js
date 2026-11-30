/*
 * The arrival card: someone opened a shared moment (a long link, #z=, or a short link, #l=; js/ui/snapshot-panel.js
 * opens it with its `link`). While the Session says the person has just arrived (Session.arrivedFromLink), a card
 * docked at the foot of the screen says, in these exact words:
 *   "Someone sent you this <machine>, exactly as they left it. Run resumes it. It's your copy: nothing you do
 *    changes theirs." [Run]
 * The moment opened paused on its last frame (the consent rule: nothing a link holds runs, types or plays before Run;
 * Session.linkHeld), and a key on the machine does not run it. After Run it says "It's running now." in place of
 * "Run resumes it.", with [Start from the beginning] (startOver: the bundled program the moment is of, from its beginning; else a power
 * cycle into the same machine) and [Send it back] (the Share screen on the recipient's moment as it is now, exactly as
 * Share opens it: nothing is uploaded until they tap Copy). A short link's card ends with a small "Report this link"
 * (reportUrl: the short-link Worker's report page, GET /api/report/<id>, in a new tab; no key in it). The card never takes the focus: the machine keeps running and the first key goes to it, which ends the
 * arrival (Session.touch), as a load, a switch, a Reset or a power cycle do; the card goes with it ('arrival').
 * A program page (?start=) opens no moment, so it never shows the card.
 *
 * A shared BASIC program ("Share your program", js/ui/share.js) arrives on the same card (openProgram: a program link,
 * #z= whose payload is the program link, or a short link holding one; Session.openSharedProgram loads it on a fresh
 * machine of the sender's model and types LIST). It is docked at the top then, the listing below it:
 *   "Someone sent you a BASIC program (N lines). It's listed below; type RUN to start it."
 * and, like a moment's card, it goes at the first key (typing RUN). Without the machine's BASIC ROM in this browser it
 * shows the listing as text, with "To run it, this <machine> needs its BASIC ROM. [Add ROMs] [Copy the listing]", and
 * stays (Session.settleArrival) until the ROMs are added, when the program loads and is listed, or the person leaves.
 * A short link's program card ends with Report this link too. Start from the beginning and Send it back are a
 * moment's: a program's card has neither.
 *
 * A type-in (a program link of format version 2 with typeIn: js/typein-share.js) is not loaded: BASIC waits at its prompt,
 * the card docked at the top:
 *   "A type-in from <source> · N lines" [Type it in] [Skip to the end]      ("A type-in · N lines" with no source)
 *   "Typing line i of N… A key on the machine types the rest at once." [Skip to the end]
 *   "All N lines are in. Type RUN to start it."  (it goes at their first key, typing RUN)
 * A program link with a source but not a type-in names it: "Someone sent you a BASIC program from <source> (N lines).
 * It's listed below; type RUN to start it." (js/typein-share.js programArrivalText). A source is only ever set
 * as text (textContent), never as markup.
 *
 * A LIZA postcard (js/postcard.js: a #z= whose payload is the postcard link, or a short link holding one) starts LIZA
 * afresh on the sender's model and waits, the card docked at the top:
 *   "A postcard from LIZA · N lines" [Replay] [Skip to the end]
 * Replay types the lines at about 25 characters a second, each once LIZA asks for it; a key on the machine (or Skip
 * to the end) types the rest at once. Then the card says "Your turn: type to LIZA." and goes at their first key.
 *
 * A program file (js/file-share.js: a #z= link labelled program files; the page makes no short one) opens
 * a fresh machine of the sender's model on the sender's BASIC and places the file from the link's bytes, starting
 * nothing:
 *   "Someone sent you <NAME> (a tape). It's in the deck. Run starts it." [Run]  (the built-in firmware)
 *   "Someone sent you <NAME> (a tape). It's in the deck. Run will type: CLOADM, then EXEC." [Run] [Skip]  (the ROMs)
 * then, after Run, "Someone sent you <NAME> (a tape). It's running." (after Skip, or with no steps: "It's in the deck:
 * type CLOADM.", "It's in drive 1: type DIR." (drive 0 on a CoCo), "It's loaded at $XXXX: type EXEC."),
 * with [Start from the beginning] (the file opened again from the link's bytes on a fresh machine) and "Got a real
 * Dragon?" (CoCo) with the files for a real machine, made here: .CAS .WAV for a tape, .VDK .DSK for a disk, .CAS .WAV
 * and .VDK (Dragon) or .DSK (CoCo) for a binary, .ROM for a cartridge. One that runs on Microsoft BASIC without the
 * model's ROMs here says "This program runs on Microsoft BASIC, so it needs the <machine> ROMs." [Add ROMs…] and stays
 * until they are added. No Send it back and no Report: it is a long link.
 *
 * A program shared with its source (js/source-share.js: a #z= whose payload is the source link, or a short link holding
 * one) opens a fresh machine of the sender's model, puts the source in the Assembler and runs NOTHING:
 *   "Someone sent you a program with its source: <name>, N lines. It's open in the Assembler; press Run to build and
 *    start it." [Run] [Show source]
 * Run builds it (INCLUDE from examples/ only) and starts it, only when it builds to the link's crc; otherwise the card
 * says "This source builds differently in this CLOADM, so it won't run here. The code is in the Assembler to read."
 * with Show source alone.
 */
import { SessionError } from '../session.js';
import { profiles } from '../machines/profiles.js';
import { $ } from './page.js';
import { POSTCARD_TEXT } from '../postcard.js';
import { TYPEIN_TEXT, programArrivalText } from '../typein-share.js';
import { SOURCE_TEXT } from '../source-share.js';
import { FILE_TEXT, fileArrivalText } from '../file-share.js';

// (waiting: it opened paused on its last frame, and Run resumes it: the consent rule, Session.linkHeld)
export const arrivalText = (machine, waiting = false) => `Someone sent you this ${machine}, exactly as they left it. ${waiting ? 'Run resumes it.' : "It's running now."} It's your copy: nothing you do changes theirs.`;

// openShare: the Share screen's open (js/ui/share.js); startOver(program): as the snapshot toast's Start over;
// reportUrl(id): the address "Report this link" opens for a short link, or null for none; openRoms: Add ROMs
export function setupArrival(page, { openShare, startOver, reportUrl, openRoms, confirmSwitch, openMoment }) {
  const { session } = page;
  const card = $('arrival'), report = $('arrivalReport');
  function show() {
    const a = session.arrivedFromLink;
    card.hidden = !a;
    if (!a) return;
    const b = a.basic || null, needs = !!b && !b.listed, pc = a.postcard || null, src = a.source || null, fl = a.file || null, ti = a.typeIn || null;
    const flRoms = !!fl && /^needs-/.test(fl.state);   // (waiting for the machine's ROMs, a disk ROM, or both)
    card.classList.toggle('basic', !!b || !!ti);
    card.classList.toggle('needs', needs || flRoms);
    card.classList.toggle('postcard', !!pc);
    card.classList.toggle('file', !!fl);
    $('arrivalText').textContent = fl ? fileArrivalText(fl) : src ? (src.state === 'mismatch' ? SOURCE_TEXT.mismatch : SOURCE_TEXT.arrival(src.name, src.lines))
      : pc ? (pc.state === 'done' ? POSTCARD_TEXT.yourTurn : POSTCARD_TEXT.arrival(pc.lines))
      : ti ? (ti.state === 'done' ? TYPEIN_TEXT.done(ti.lines) : ti.state === 'typing' ? TYPEIN_TEXT.typing(ti.line, ti.lines) : TYPEIN_TEXT.arrival(ti.source, ti.lines))
      : b ? programArrivalText(b.lines, b.listed, b.source) : arrivalText(a.machine, a.run === 'waiting');
    // waiting for Run (a moment, or a program file Run starts or types for): Run, and Skip where Run would type steps
    const waiting = a.run === 'waiting';
    $('arrivalRun').hidden = !waiting;
    $('btnArrivalSkip').hidden = !waiting || !fl || !fl.steps || !fl.steps.length;
    $('arrivalMoment').hidden = waiting || !!b || !!pc || !!src || !!fl || !!ti;
    $('arrivalTypeIn').hidden = !ti || ti.state === 'done';
    $('btnTypeInPlay').hidden = !ti || ti.state !== 'ready';
    // a program file: Add ROMs… while it waits for them; else Start from the beginning and the files for a real machine
    $('arrivalFileRoms').hidden = !flRoms;
    $('arrivalFile').hidden = !fl || flRoms || waiting;
    const exts = fl && !flRoms && fileCard ? session.fileShares.downloads(fileCard) : [];
    const real = $('arrivalFileReal');
    real.hidden = !exts.length;
    $('arrivalFileRealText').textContent = exts.length ? FILE_TEXT.real(fl.family) : '';
    for (const old of real.querySelectorAll('button')) old.remove();
    for (const ext of exts) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.textContent = ext; btn.dataset.ext = ext;
      btn.onclick = () => {
        if (!fileCard) return;
        try { const f = session.fileShares.download(fileCard, ext); page.download(f.name, f.bytes, f.type); page.toast(`Saved ${f.name}`); }
        catch (e) { page.status(e.message, true); if (!(e instanceof SessionError)) console.error(e); }
      };
      real.append(btn);
    }
    $('arrivalSource').hidden = !src;
    $('btnSourceRun').hidden = !src || src.state === 'mismatch';
    $('arrivalPostcard').hidden = !pc || pc.state === 'done';
    $('btnPostcardReplay').hidden = !pc || pc.state !== 'ready';
    $('arrivalListing').textContent = needs ? b.text : '';
    $('arrivalListing').hidden = !needs;
    $('arrivalRoms').hidden = !needs;
    $('arrivalNeed').textContent = needs ? `To run it, this ${b.name} needs its BASIC ROM.` : '';
    const href = a.kind === 'short' && a.id ? reportUrl(a.id) : null;
    report.hidden = !href;
    if (href) report.href = href; else report.removeAttribute('href');
  }
  // Run: the arrival goes on (a moment resumes, a program file starts or its steps are typed); Skip: placed, nothing typed
  $('btnArrivalRun').onclick = () => { try { session.runLink(); } catch (e) { page.status(e.message, true); if (!(e instanceof SessionError)) console.error(e); } };
  $('btnArrivalSkip').onclick = () => session.skipLink();
  $('btnArrivalStart').onclick = () => { const a = session.arrivedFromLink; startOver(a ? a.program : null); };
  $('btnArrivalBack').onclick = () => openShare();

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
  $('btnPostcardReplay').onclick = () => { session.postcards.play(); page.focus(); };
  $('btnPostcardSkip').onclick = () => { session.postcards.skip(); page.focus(); };
  $('btnTypeInPlay').onclick = () => { session.typeIns.play(); page.focus(); };
  $('btnTypeInSkip').onclick = () => { session.typeIns.skip(); page.focus(); };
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
  $('btnSourceRun').onclick = async () => {
    if (!sourceCard) return;
    const card = sourceCard;
    try { page.status(session.sources.run(card, await page.assembler.includesFor(card.source))); }
    catch (e) { page.status(e.message, true); if (!(e instanceof SessionError)) console.error(e); show(); return; }
    page.focus();
  };
  $('btnSourceShow').onclick = () => { page.openView('#debugger'); $('asmSource').focus(); };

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
  // Start from the beginning: a fresh machine again, and the file loaded again from the link's bytes, started as the
  // link did (never a power cycle of the machine as it is)
  $('btnFileStart').onclick = () => { if (fileCard) doFile(fileCard, { kind: 'long' }); };
  // Add ROMs…: the ROM sockets at the first one missing (the machine's BASIC, else the disk ROM)
  $('btnFileRoms').onclick = () => { const a = session.arrivedFromLink, st = a && a.file ? a.file.state : null; openRoms(st === 'needs-dos' ? { to: 'disk' } : undefined); };
  // ROMs added while a program file waits for them: it opens now
  session.on((ev) => {
    if (fileOpening) { if (ev === 'roms') fileRomsMeanwhile = true; return; }   // (doFile looks at them once it settles)
    if (!fileWaiting) return;
    const w = fileWaiting.card;
    if (ev === 'roms' && fileReady()) doFile(w, { kind: 'long' });
    // another model (the person switched away): it no longer waits there
    else if (ev === 'machine' && session.shownMachine.id !== w.machine) fileWaiting = null;
  });

  $('btnArrivalRoms').onclick = () => openRoms();
  $('btnArrivalCopy').onclick = async () => {
    const text = $('arrivalListing').textContent;
    try { await navigator.clipboard.writeText(text); page.toast('Listing copied'); }
    catch (e) { getSelection().selectAllChildren($('arrivalListing')); page.toast('Press Ctrl+C to copy the listing'); }
  };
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
    catch (e) { if (!(e instanceof SessionError)) throw e; page.status(e.message, true); history.replaceState(null, '', location.pathname + location.search); return true; }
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

  return { show, openProgram, openPostcard, openSource, openFile, takeLink };
}
