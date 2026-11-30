/*
 * Opening snapshots: a .cloadm file dropped on the screen or picked with Insert…, or the moment a share link carries
 * (js/ui/arrival.js takeLink reads every link and hands a moment to open). If it needs ROMs this browser doesn't have,
 * it says so and offers Add ROMs (the moment opens as soon as they are added) or a look around that machine without
 * them: a file's on the #snapNeeds card ("This snapshot needs the Dragon 64 ROMs."), a link's on the arrival card
 * (js/arrival-text.js momentRomsCard: one card, one slot); if it is of another model or config, the usual switch
 * confirmation asks first (a link's moment only when the page holds something of the person's to lose:
 * Session.switchLoses). A file's opening is said on a toast with "Start over" (startOver: the program the moment is of
 * from its beginning, else a power cycle; js/ui/main.js); a link's says itself on the arrival card, with nothing else
 * speaking over it.
 */
import { Session, SessionError, SnapshotRomsError } from '../session.js';
import { looksLikeSnapshot, holdsSnapshot, snapshotContent, NOT_A_SNAPSHOT_TEXT, SNAPSHOT_EXT } from '../media/snapshot.js';
import { $, ESC } from './page.js';
import { momentRomsCard } from '../arrival-text.js';

export function setupSnapshotPanel(page, { confirmSwitch, openRoms, startOver, arrival }) {
  const { session } = page;
  let waiting = null;    // a snapshot waiting for its ROMs
  let waitingOpts = {};  // and how it came (open's options: a link's moment is still one when its ROMs arrive)

  // ---------------- opening a snapshot ----------------
  const card = $('snapNeeds');
  // a link's moment: the arrival card says it (one card, one slot: js/arrival-text.js momentRomsCard), with Add ROMs…,
  // and Not now, or "Use the <machine> without ROMs" when it is another machine than the one on screen
  const look = (snap) => { if (snap.machine !== session.shownMachine.id) session.switchMachine(snap.machine, snap.config); page.focus(); };
  function needsRoms(snap, e, opts) {
    waiting = snap; waitingOpts = opts;
    if (opts.link) {
      const differs = snap.machine !== session.shownMachine.id;
      arrival.showNotice(momentRomsCard(e.machineName, differs, e.kind === 'missing' ? null : e.message), {
        roms: () => openRoms(),
        notNow: () => { waiting = null; page.focus(); },
        useWithout: () => { waiting = null; arrival.clearNotice(); look(snap); },
      });
      return;
    }
    $('snapNeedsText').textContent = e.message;
    $('btnSnapLook').textContent = `Look around the ${e.machineName} without them`;
    card.hidden = false;
    $('btnSnapRoms').focus();
  }
  // the snapshot opened, said on a toast with "Start over" (the moment's own program from its beginning, or a power
  // cycle) -- unless it came from a link, whose arrival card says it (nothing else speaks while the card shows); an
  // error is said as page.attempt says one. -> whether it opened
  function opened(snap, opts, said = '') {
    let msg;
    try { msg = session.openSnapshot(snap, opts) + said; }
    catch (e) { page.status(e.message, true); if (!(e instanceof SessionError)) console.error(e); return false; }
    const program = Session.momentProgramId(snap.program);
    if (!opts.link) page.toast(msg, { action: { label: 'Start over', run: () => startOver(program) } });
    return true;
  }
  // shared: from a share link (takeLink): one that runs without ROMs arrives quietly (Session.sharedMoment)
  // link: { kind: 'long' | 'short', id } for a link's moment (Session.arrivedFromLink: the page's arrival card)
  function open(snap, opts = {}) {
    const { shared = false, link = null } = opts;
    card.hidden = true; waiting = null; waitingOpts = {};
    if (link) arrival.clearNotice();
    try { session.snapshotRoms(snap); }
    catch (e) { if (e instanceof SnapshotRomsError) { needsRoms(snap, e, opts); return; } throw e; }
    const sw = session.snapshotSwitch(snap);
    // (its message says what the switch took out, as a switch from the menu does). A link's moment on a page that holds
    // nothing of the person's (a first visit's welcome menu, a fresh BASIC: Session.switchLoses) opens without asking:
    // the question is there to protect their work, and there is none to lose. (A question already open, the person's
    // own switch from the menu asked while the link was fetched, is answered by the link's question instead.)
    if (sw && link && !session.switchLoses(sw.machine, sw.config) && $('switchConfirm').hidden) { opened(snap, { shared, link }); page.focus(); }
    else if (sw) confirmSwitch({ name: sw.text, id: sw.machine, config: sw.config }, (taken, said) => opened(snap, { shared, link }, said ? `.${said}` : ''));
    else { opened(snap, { shared, link }); page.focus(); }
  }
  // a file that may be a snapshot: opened (true), or false to load it as anything else
  async function take(name, bytes) {
    if (!looksLikeSnapshot(name, bytes)) return false;
    // by what it holds, as well as its name: any other gzip loads as whatever else it is, and a .cloadm file that
    // holds no snapshot is said to be one in name only
    // (a .cloadm that is gzip goes on to be decoded: a damaged snapshot is said to be damaged)
    const named = name.toLowerCase().endsWith(SNAPSHOT_EXT), gzip = snapshotContent(bytes) === 'gzip';
    if (!(await holdsSnapshot(bytes)) && !(named && gzip)) {
      if (!named) return false;
      page.status(`${name}: ${NOT_A_SNAPSHOT_TEXT}`, true);
      return true;
    }
    let snap;
    try { snap = await session.readSnapshot(bytes); }
    catch (e) {
      if (!(e instanceof SessionError)) throw e;
      // a gzip or JSON file that isn't a snapshot after all loads as whatever else it is
      if (!named && /not a CLOADM snapshot/.test(e.message)) return false;
      page.status(`${name}: ${e.message}`, true);
      return true;
    }
    open(snap);
    return true;
  }
  $('btnSnapRoms').onclick = () => openRoms();
  $('btnSnapLook').onclick = () => { const snap = waiting; card.hidden = true; waiting = null; look(snap); };
  $('btnSnapDismiss').onclick = () => { card.hidden = true; waiting = null; page.focus(); };
  page.onEscape(ESC.card, () => !card.hidden, () => $('btnSnapDismiss').click());
  // ROMs added while a snapshot waits for them: it opens now
  // (and a cartridge it names, dropped and loaded: it is then among the recent programs)
  session.on((ev) => { if ((ev === 'roms' || ev === 'loaded') && waiting) { const snap = waiting, opts = waitingOpts; try { session.snapshotRoms(snap); open(snap, opts); } catch (e) { /* still missing */ } } });

  return { take, open };
}
