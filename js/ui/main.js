/*
 * The emulator page: a Session (js/session.js) driven by one module per panel.
 * URL parameters: js/config.js lists and checks them (machine and its options, program=examples/liza.json (a card's path) for the
 * landing page's "Try it now" and "Talk to LIZA", media to load, rom=URL, display, input, embed=1, ...).
 * The page is served at /play/ with <base href="../">.
 */
// first, and before anything else: it tells the start-up guard (js/ui/start-guard.js) the module graph loaded
import './start-mark.js';
import { Session, SSC_TEXT, memoryStore } from '../session.js';
import * as Emu from '../emu.js';
import { profiles } from '../machines/profiles.js';
import { Audio } from '../host/audio.js';
import { localStore } from '../host/storage.js';
import { openChosenStore, availableChoices } from '../host/media-store-open.js';
import { loadFolder } from '../host/folder-handle.js';
import { MemoryMediaStore } from '../host/media-store-memory.js';
import { $, createPage, viewOpen, ESC, markUndrawn } from './page.js';
import { MENU, fitMenu, moreBelow } from './menu.js';
import { setupScreen } from './screen.js';
import { setupTouchKeys } from './touch-keys.js';
import { setupMachinePanel } from './machine-panel.js';
import { setupRomPanel } from './rom-panel.js';
import { setupRomSockets } from './rom-sockets.js';
import { setupBootHelp } from './boot-help.js';
import { setupNeedsBasic } from './needs-basic.js';
import { setupWelcome } from './welcome.js';
import { setupWyrmfire } from './wyrmfire.js';
import { setupKeyHint, setupTypingLine } from './key-hint.js';
import { setupMediaPanel } from './media-panel.js';
import { setupDrives } from './drives.js';
import { setupAssemblerPanel } from './assembler-panel.js';
import { setupDebuggerPanel } from './debugger-panel.js';
import { setupDebuggerStop } from './debugger-stop.js';
import { setupSelfTestPanel } from './selftest-panel.js';
import { setupPokePanel } from './poke-panel.js';
import { setupDrawer } from './drawer.js';
import { setupPhoneSheets } from './phone-sheets.js';
import { setupLibrary } from './library.js';
import { setupTypein } from './typein.js';
import { setupMultiPakPanel } from './multipak-panel.js';
import { setupPrinterPanel } from './printer-panel.js';
import { setupSerialPanel } from './serial-panel.js';
import { setupDriveWirePanel } from './drivewire-panel.js';
import { setupDisplayPanel } from './display-panel.js';
import { setupWarmup } from './warmup.js';
import { setupSnapshotPanel } from './snapshot-panel.js';
import { linkFetchError, repairLinkAddress } from '../config.js';
import { setupAskPopout } from './ask-popout.js';
import { setupArmGuard } from './arm-guard.js';
import { setupEmbed } from './embed.js';
import { setupSettingsFile } from './settings-file.js';
import { setupClaude } from './claude.js';
import { setupAsk } from './ask.js';
import { setupCommandBox } from './command-box.js';
import { MemoryKeyStore, storageKeyStore } from '../host/key-store.js';
import { setupShare } from './share.js';
import { setupBugReport } from './bug-report.js';
import { setupClaudeFeatures } from './claude-features.js';
import { setupRecord } from './record.js';
import './version-stamp.js';   // the settings drawer's credits line: v<version> · <commit>
import { setupArrival } from './arrival.js';
import { setupTour } from './tour.js';
import { ShortLinkStore } from '../host/link-store.js';
import { setupSlotsPanel } from './slots-panel.js';
import { setupTapePanel } from './tape-panel.js';
import { setupNitros9Panel } from './nitros9-panel.js';
import { setupInstall } from './install.js';
import { bootLink, bootPlan, ISOLATED_HASHES } from '../page-boot.js';
import { setupLeaveGuard } from './leave-guard.js';

// Storage: small settings stay in localStorage; ROMs and recent programs live in the media store: where the
// user chose in the Library (settings 'storage': browser storage, a folder of theirs, or download and open; the
// folder's handle in IndexedDB), ?storage= for testing, or the best this browser offers. One awaited init.
// If opening or loading that store fails, the page still starts: it falls back to an in-memory library
// for this visit and says why, rather than leaving a dead page.
const LINK_UNREAD = "This share link couldn't be read.";
// a link an app changed on the way ('#' sent as %23, an encoded fragment, &amp;): put back before anything reads it
{
  const fixed = repairLinkAddress(location.search, location.hash);
  if (fixed) history.replaceState(history.state, '', location.pathname + fixed.search + fixed.hash);
}
// The address, read once. The tour (?demo=: js/tour.js) runs ISOLATED (js/page-boot.js): the person's settings, stored
// files, other tabs, the service worker and the Claude key are never reached, in memory stores from the start, so the
// person's last machine is read only when the tour will not run.
const link = bootLink(location.search, location.hash, () => localStore().get('machine'));
// "shown inside another page": window.self !== window.top. Reading it is a WindowProxy comparison, which does not throw
// even in a sandboxed frame (checked), but a page that cannot tell is treated as framed - the decision fails closed.
const framedInPage = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
const plan = bootPlan(link, { framed: framedInPage });
// (the tour does not open on Share, the Library, Add ROMs or the bug report: each is a Leave action)
if (plan.isolated && ISOLATED_HASHES.includes(location.hash)) history.replaceState(history.state, '', location.pathname + location.search);
const settings = plan.settings === 'memory' ? memoryStore() : localStore();
let mediaStore = null, storageProblem = null, reconnect = null;
if (plan.media === 'memory') mediaStore = new MemoryMediaStore();
else {
  const choice = link.storage || settings.get('storage');
  try {
    ({ store: mediaStore, reconnect } = await openChosenStore(choice, choice === 'fsa' ? await loadFolder() : null));
  } catch (e) {
    storageProblem = e;
    mediaStore = new MemoryMediaStore();
  }
}
// Whether the Claude chat is offered here at all: a top-level page, no embed flag and not the tour (js/config.js's
// claudeOffered, through bootPlan). A framed page is someone else's page, and the chat's key card would be on it - that
// is why this is one decision used by both the key store and the controller, rather than the embed flag alone.
const chatHere = plan.claude;
// a page with no chat says so on <body>, so the stylesheet hides the buttons that would open one rather than leaving
// them on screen doing nothing (play/index.html hides #btnAsk, #navCommands, #claude, #ask, #askRail under this)
if (!chatHere) document.body.classList.add('no-claude');
// the Claude API key: this browser's storage only (cloadm.anthropicKey), never a Session setting.
// Where the chat is not offered, the store is in memory, never the saved one: nothing on that page may reach a key
// left in this browser (the chat is not set up there either, but the store is the second lock - a future route that
// reads keyStore.get() finds nothing).
const keyStore = plan.keys === 'saved' ? (() => { try { return localStorage ? storageKeyStore(localStorage) : new MemoryKeyStore(); } catch (e) { return new MemoryKeyStore(); } })()
  : new MemoryKeyStore();
// embedded (?embed=1): no welcome menu of its own; the embedding page drives a plain machine
// other tabs of this origin on the same store: one lock for the media index's lists, and a channel to say what changed
// (none in the tour: its store is its own, and no other tab is told anything changed)
const mediaShare = plan.mediaShare ? {
  locks: (typeof navigator !== 'undefined' && navigator.locks) || null,
  channel: typeof BroadcastChannel === 'function' ? new BroadcastChannel('cloadm-media') : null,
} : { locks: null, channel: null };
const session = new Session({ store: settings, media: mediaStore, keyStore, welcomeMenu: !link.embed, mediaShare });
const page = createPage(session, new Audio());
// the tour: isolated (js/page-boot.js), and the actions that would leave that ask first (js/ui/leave-guard.js). Set up
// before the panels, so its hash and press handlers run ahead of theirs
page.isolated = plan.isolated;
// the tour has the machine from the start (js/ui/tour.js): no "click for sound" while it plays
page.tourPlaying = !!link.demo;
const leaveGuard = plan.leaveGuard ? setupLeaveGuard(page) : null;
// a background write that fails (full storage, permission refused) must reach the user, not vanish
session.index.writeError = (name, e) => page.status(session.library.indexWriteError(name, e), true);
// the handle exists before the awaited init, so anything watching the page sees it at once
window.emu = { session, profiles, Emu, feedback: page.feedback, ready: false, started: false, audio: page.audio, audioRunning: () => page.audio.running, get machine() { return session.shownMachine; },
  // the input layer, for the browser check (keyboard modes, the keyboard joystick and the gamepads)
  get input() { return screen.input; }, readPads: () => screen.readPads(),
  // what the screen presented last, as RGBA (both presenters keep it), for the browser check's "the canvas shows
  // the machine's current frame" (onScreenChecks)
  presented: () => screen.presented(),
  // the tour's isolation (js/page-boot.js) and its Leave guard, for the browser check
  isolated: plan.isolated, leaveGuard };
try {
  await session.ready();
} catch (e) {
  // a load or migration error: carry on with a fresh in-memory library for this visit (nothing is loaded,
  // so nothing retries the failed step, and the user is told the library will not persist)
  storageProblem = storageProblem || e;
  session.library.useMediaStore(new MemoryMediaStore());
}
window.emu.ready = true;
// a state that stays true for the visit: attention (orange, until dismissed), not a passing toast, so the welcome
// menu's own line can't replace it (and it needs no repeating once the visit has started)
if (storageProblem) page.feedback.attention(`Your stored files could not be opened (${storageProblem.message}). This visit keeps everything in memory only: download what you want to keep.`, { key: 'storage' });
// writes are best-effort until flush(): ask for them to settle before the page goes away, but do not
// pretend that holds the page open — a reload can still overtake the last write
// disks too: the drives hand what was written to the store
addEventListener('pagehide', () => { session.drives.flush(); session.index.flush().catch(() => {}); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { session.drives.flush(); session.index.flush().catch(() => {}); } });
window.emu.storageChoices = availableChoices();
const machinePanel = setupMachinePanel(page, { showRoms: () => romSockets.reveal() });
// WYRMFIRE (js/ui/wyrmfire.js): the shelf, the palette and its ?program= start it through page.wyrmfire
page.wyrmfire = setupWyrmfire(page, { confirmSwitch: machinePanel.confirmSwitch });
setupPokePanel(page);
setupPrinterPanel(page);
setupSerialPanel(page);
setupDriveWirePanel(page);
const romPanel = setupRomPanel(page);
const romSockets = setupRomSockets(page, romPanel, { confirmSwitch: machinePanel.confirmSwitch });
setupBootHelp(page, romSockets);
setupNeedsBasic(page, romSockets);
// one attention card at a time (play/index.html): the needs-BASIC card over the boot help, either over the no-ROM card
{
  const sync = () => {
    document.body.classList.toggle('card-needs', !$('needsBasic').hidden);
    document.body.classList.toggle('card-boot', !$('bootHelp').hidden);
  };
  const watch = new MutationObserver(sync);
  for (const id of ['needsBasic', 'bootHelp']) watch.observe($(id), { attributes: true, attributeFilter: ['hidden'] });
  sync();
}
let library = null;
// the arrival card (a shared moment, or a shared BASIC program, which it opens): before the snapshots, which hand it a
// program's short link
const arrival = setupArrival(page, { startOver, reportUrl: (id) => linkStore.reportUrl(id), openRoms: (opts) => romSockets.reveal(opts), confirmSwitch: machinePanel.confirmSwitch,
  openMoment: (snap, opts) => snapshots.open(snap, opts) });
const snapshots = setupSnapshotPanel(page, { confirmSwitch: machinePanel.confirmSwitch, openRoms: () => romSockets.reveal(), startOver: (program) => startOver(program), arrival });
window.emu.arrival = arrival;   // (the browser check: a program arriving while the focus is elsewhere)
const disks = setupDrives(page, { openRoms: () => romSockets.reveal({ to: 'disk' }) });
const slots = setupSlotsPanel(page, { snapshots });
const nitros9 = setupNitros9Panel(page);
window.emu.nitros9Shown = () => nitros9.shown();   // (the browser check: the panel shows the session's latest state)
const media = setupMediaPanel(page, { snapshots, disks, nitros9, keep: (name, bytes) => library && library.keep(name, bytes), roms: romPanel });
page.assembler = setupAssemblerPanel(page);   // (a shared source arrives in it: js/ui/arrival.js)
const debuggerPanel = setupDebuggerPanel(page);
setupDebuggerStop(page);
const selfTest = setupSelfTestPanel(page);
const screen = setupScreen(page, { loadPrograms: media.loadPrograms, roms: romPanel });
// ?touch=joystick|keys (js/config.js): the on-screen panel's mode for this visit, taken up when the machine
// arrives (the link's machine switches in below, after this)
page.linkTouch = link.touch;
page.touchKeys = setupTouchKeys(page, { input: screen.input });
const display = setupDisplayPanel(page);
// the tour (?demo=1, ?demo=social: js/ui/tour.js), started once the visit has (below)
const tour = link.demo ? setupTour(page, { mode: link.demo, arrival, assembler: page.assembler, display, wyrmfire: page.wyrmfire, debuggerPanel }) : null;
window.emu.tour = tour;
// the Old TV warm-up (Display tab, off by default): at this page start, and at each power-on after it. What the visit
// was opened with is read now, before the link's moment takes the hash away (demo: the tour plays, ?demo=1 or ?demo=social)
const warmup = setupWarmup(page, { hash: location.hash, program: link.program, demo: !!link.demo, embed: !!link.embed });
window.emu.warmup = warmup;
warmup.play();
setupKeyHint(page);
setupTypingLine(page);
setupSettingsFile(page);
// the short links' store: s.cloadm.dev (js/host/link-store.js); the browser check points it at a stand-in server
const linkStore = new ShortLinkStore();
const share = setupShare(page, { linkStore });
page.share = share;   // (the command box's "Save program as .CAS/.WAV")
page.bugReport = setupBugReport(page);
const showRoms = () => romSockets.reveal();
// (the tape's toast's Add ROMs…, js/ui/page.js insertTape: the same way in as every other Add ROMs…)
page.showRoms = showRoms;
// No Claude chat on a page shown inside someone else's page, whether by the embed flag or by being framed: the chat
// would put its API key card there. With no controller there is no chat machine, no panel and no key card, and the
// routes that open one (?app=claude, the Ask panel, the command box, a keypress) have nothing to reach.
const claude = chatHere ? setupClaude(page) : null;
// set up only when there is a controller: both modules drive the chat and would throw on null
const ask = claude ? setupAsk(page, claude) : null;
setupClaudeFeatures(page, { closeAsk: () => { if (ask && ask.open) ask.hide(); }, claude });
// a non-toggling opener for the Ask panel, for the landscape keys' Menu's "Ask Claude…" (js/ui/touch-keys.js): the
// header's #btnAsk TOGGLES (a second press closes it), which is wrong for a Menu item that always means "open". The
// panel is the side panel (claude.openPanel); guarded so a page with no chat has nothing to open.
if (claude) page.openAsk = () => claude.openPanel();
if (claude) setupCommandBox(page, claude, machinePanel);
// the controls that hand Claude a key or a say over the machine take no press for their card's first moments on screen
if (claude) {
  const card = (label, id, ...controls) => ({ label, card: $(id), controls: controls.map((c) => $(c)) });
  const said = $('armAnnounce');
  window.emu.armGuard = setupArmGuard([
    card('Claude asks to use the emulator: Allow is ready.', 'askConsent', 'btnAskAllow'),
    card('Claude asks to use the emulator: Allow is ready.', 'claudeConsentAsk', 'btnClaudeAllow'),
    card('API key form ready.', 'askKeyForm', 'btnAskKeySave'), card('API key form ready.', 'claudeKeyCard', 'btnClaudeKeySave'),
    card('Claude settings ready.', 'askSettings', 'swAskMachine', 'btnAskKeyForget'), card('Claude settings ready.', 'claudeKeySaved', 'btnClaudeKeyForget'),
    card('Claude settings ready.', 'claudeSession', 'chkClaudeTools'),
  ], { announce: (text) => { said.textContent = ''; requestAnimationFrame(() => { said.textContent = text; }); } });
}
// where there is no chat because this page is inside another site's page: "Ask Claude ↗" opens it in a new tab
// (the framed full page's app bar; an embed's corner chip only with askclaude=1)
window.emu.askPopout = claude ? null : setupAskPopout(page, { link, framed: framedInPage });
const welcome = setupWelcome(page, { showRoms, openClaude: () => claude && claude.open(), ask: machinePanel.ask });
// Start over (the snapshot toast) and Start from the beginning (the arrival card): a moment of a bundled program
// starts that program again from its beginning, as its program page does; any other moment is a power cycle into the
// same machine, the screen's own Power route
function startOver(program) {
  if (program && welcome.runProgram(program)) return;
  session.powerCycle({ reason: 'you power cycled the machine' });
  page.focus();
}
// the card a shared moment arrives with (Session.arrivedFromLink); Send it back is the Share screen's own open
const drawer = setupDrawer(page, { showRoms });
// a phone: the ports and power in sheets, one row of chips under the on-screen panel
page.sheets = setupPhoneSheets(page, { touchKeys: page.touchKeys, ask });
const openRoms = () => { romSockets.reveal(); $('fileRom').click(); };
// a program spoke on the Speech/Sound Pak with no speech ROM: once a session (Session.checkSpeechRom), with the way in
session.on((ev) => { if (ev === 'speech-rom') page.toast(SSC_TEXT.speechNoRom, { action: { label: 'Add ROMs', run: () => romSockets.reveal() } }); });
// another tab changed the stored files and this one could not read the change, after trying twice (Session.mediaElsewhere)
session.on((ev, e) => { if (ev === 'media-sync-failed') page.toast(`Another tab changed your stored files, and this tab could not read the change${e && e.message ? ` (${e.message})` : ''}. Reload to see it.`); });
library = setupLibrary(page, { loadProgram: media.loadProgram, runShelf: welcome.runShelf, changed: slots.refresh, showRoms, reconnect, diskSaid: disks.said });
setupTypein(page, { openRoms, isVisible: () => !$('library').hidden });
page.tapeCard = setupTapePanel(page);
setupMultiPakPanel(page, { cartridge: (name) => drawer.cartridge(name) });
// a view the page opened on (play/#library) has hidden the emulator: mark it so (page.js keeps it so from now on)
markUndrawn();

// the cartridge slot under the screen
$('fileCart').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const bytes = await page.readFile(f);
  media.loadProgram(f.name, bytes);
  drawer.cartridge(f.name);
};
// phone: the header's other links behind Menu (js/ui/menu.js: its rows and their order)
{
  const nav = $('appbar').querySelector('nav');
  const rows = () => [...nav.children].filter((e) => e.matches('a, button') && e.id !== 'btnMore');
  // its height: the window below the bar, less 8 px, its bottom edge above a row's text, never through it
  const fit = () => {
    if (!$('appbar').classList.contains('menu-open') || !nav.checkVisibility()) { nav.style.maxHeight = ''; return; }
    fitMenu(nav, rows(), innerHeight - nav.getBoundingClientRect().top - 8);
  };
  nav.addEventListener('scroll', () => moreBelow(nav), { passive: true });
  addEventListener('resize', fit);
  $('btnMenu').onclick = () => {
    const open = $('appbar').classList.toggle('menu-open');
    $('btnMenu').setAttribute('aria-expanded', String(open));
    // a disclosure: it opens at its first row with the focus there (Esc gives it back to Menu), so Tab goes down the list
    // (the folded links are inert until drawn: markUndrawn now, not on the class change's mutation, so the focus can land)
    if (open) {
      markUndrawn();
      nav.scrollTop = 0;
      fit();
      const first = rows().find((e) => e.checkVisibility());
      if (first) first.focus({ preventScroll: true });
    } else fit();
  };
}
// Open only where it shows: .menu-open matters only while Menu and the links behind it are on the page (the phone and
// short-landscape layouts); the touch keys' "Machine menu" sets it at any width, and a class left over there must not
// take the screen's Esc, which is the machine's BREAK
{
  const bar = $('appbar'), nav = bar.querySelector('nav'), menuBtn = $('btnMenu');
  const navOpen = () => bar.classList.contains('menu-open') && menuBtn.checkVisibility() && nav.checkVisibility();
  const closeNav = (refocus) => { bar.classList.remove('menu-open'); menuBtn.setAttribute('aria-expanded', 'false'); if (refocus) menuBtn.focus(); };
  page.onEscape(ESC.menu, navOpen, () => closeNav(true));
  page.outsidePress(navOpen, (t) => nav.contains(t) || menuBtn.contains(t) || $('btnShare').contains(t), closeNav);
}

// the one-row app bar (1200 px and up, play/index.html) when its items do not all fit, in a wide fallback font: the key
// hints and the machine's RAM size give way (class "tight") before anything wraps. Measured, not guessed: it is taken
// off, then put on if the links still run past the bar or leave the status (the speed, the one flexible item) no room
// to be whole. The speed is then shown whole or, only if tight still leaves it no room, not at all (class "nostatus";
// the v0.1.8 review's m4), never cut to an ellipsis stub
{
  const bar = $('appbar'), nav = bar.querySelector('nav'), status = $('status'), wide = matchMedia('(min-width: 1200px)');
  const over = () => nav.getBoundingClientRect().right > bar.getBoundingClientRect().right + 0.5;
  const cut = () => status.scrollWidth > status.clientWidth + 0.5;
  const fit = () => {
    bar.classList.remove('tight', 'nostatus');
    if (!wide.matches) return;
    // the links go tight first, for the links or for the speed; only a speed that still cannot be whole goes
    if (over() || cut()) bar.classList.add('tight');
    if (cut()) bar.classList.add('nostatus');
  };
  const ro = new ResizeObserver(fit);
  ro.observe(bar); ro.observe(nav);   // the links change width with the font
  // (the speed's text changes as it runs: whether it fits is asked again then)
  new MutationObserver(fit).observe(status, { childList: true, characterData: true, subtree: true });
  if (document.fonts) document.fonts.ready.then(fit);
  session.on((ev) => { if (ev === 'machine') fit(); });
  fit();
}
// the phone's app bar (700 px and less, play/index.html): Add ROMs… is Menu's item while the app bar's pill is up (the
// machine has no BASIC), a plain item with no dot (the welcome menu's key 3 says why ROMs are needed); Settings… and
// Share are its items too (the bar has no room)
{
  const pill = $('romPill'), item = $('navRoms');
  // (Menu's accent dot is media's alone, on a short phone where Menu has the ports: js/ui/phone-sheets.js)
  const sync = () => {
    item.hidden = pill.hidden;
    if ($('btnMenu').classList.contains('media')) $('btnMenu').setAttribute('aria-label', 'Menu (media inserted)');
    else $('btnMenu').removeAttribute('aria-label');
  };
  page.syncMenu = sync;
  const close = () => { $('appbar').classList.remove('menu-open'); $('btnMenu').setAttribute('aria-expanded', 'false'); };
  item.onclick = () => { close(); pill.click(); };
  $('navShare').onclick = () => { close(); $('btnShare').click(); };
  // Menu's snapshots (their own group, after Settings…: js/ui/menu.js): take one now (into the first empty quick-save
  // slot, else the oldest), or the slots list to restore one from (js/ui/slots-panel.js)
  // (Take snapshot ends on the screen, the snapshot taken, as the slot's own Take does: js/ui/slots-panel.js saveTo;
  // Restore snapshot… gives the focus back to the Menu it came from when its list closes: the app bar's, or held
  // sideways the panel's)
  const menuOf = () => ($('btnMenu').checkVisibility() ? $('btnMenu') : $('tkMenu'));
  $('navSnapTake').onclick = () => { close(); slots.take(); };
  $('navSnapRestore').onclick = () => { close(); slots.reveal(menuOf()); };
  // Settings…: with the touch keys, the Settings sheet on the tab last used (js/ui/phone-sheets.js); elsewhere the
  // drawer's tabs, far below the screen in a narrow window, brought into view on Display (a person looking for
  // "settings" is most often after the picture: its look, its size, the colours)
  $('navSettings').onclick = () => {
    close();
    if (page.openSettings(null, $('btnMenu'))) return;   // (the focus back on Menu when it closes)
    const tab = $('tab-display');
    tab.click();
    tab.closest('[role="tablist"]').scrollIntoView({ block: 'start' });
    tab.focus({ preventScroll: true });
  };
  new MutationObserver(sync).observe(pill, { attributes: true, attributeFilter: ['hidden'] });
  sync();
  // Where the less-used links go (moved, not reordered by the stylesheet, so the focus goes down them in the order they
  // are drawn). On a desktop (wider than 700 px, not held sideways, without the touch keys) Debugger, Commands…, Help,
  // GitHub and Install CLOADM… are More ▾'s list, in that order (Install CLOADM… only while the page can be installed:
  // js/ui/install.js hides it once it is). Elsewhere they are Menu's: all of Menu's rows in js/ui/menu.js's order, a
  // rule between its groups (the rows the app bar has itself, Open…, Ask Claude… and the machine, are not among them).
  const narrow = matchMedia('(max-width: 700px)'), sideways = matchMedia('(orientation: landscape) and (max-height: 500px)');
  const nav = $('appbar').querySelector('nav'), more = $('btnMore'), list = $('moreMenu');
  const MORE = ['navDebugger', 'navCommands', 'navHelp', 'navGithub', 'navInstall'];
  const desktop = () => !narrow.matches && !sideways.matches && !document.body.classList.contains('touch-keys') && !document.body.classList.contains('touch-hidden');
  const openMore = (on) => { list.hidden = !on; more.setAttribute('aria-expanded', String(on)); };
  // Menu's rows in order, a rule before each group but the first
  const seps = MENU.slice(1).map(() => { const r = document.createElement('span'); r.className = 'tkmenu-sep'; r.setAttribute('role', 'separator'); return r; });
  const menuOrder = () => MENU.forEach((g, i) => {
    if (i) nav.insertBefore(seps[i - 1], more);
    for (const r of g) if (r.nav) nav.insertBefore($(r.nav), more);
  });
  let wasDesktop = null;
  const place = () => {
    const d = desktop();
    if (d === wasDesktop) return;
    wasDesktop = d;
    openMore(false);
    more.hidden = !d;
    if (d) for (const id of MORE) list.append($(id));
    else menuOrder();
  };
  narrow.addEventListener('change', () => { wasDesktop = null; place(); });
  sideways.addEventListener('change', place);
  new MutationObserver(place).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  place();
  more.onclick = () => openMore(list.hidden);
  // an item chosen, a click elsewhere, the focus leaving the list and More ▾ (Tab past its last item) or Esc closes the
  // list (Esc gives the focus back to More ▾)
  list.addEventListener('click', () => openMore(false));
  const away = (e) => { if (!list.hidden && !list.contains(e.relatedTarget) && e.relatedTarget !== more) openMore(false); };
  list.addEventListener('focusout', away);
  more.addEventListener('focusout', away);
  addEventListener('pointerdown', (e) => { if (!list.hidden && !list.contains(e.target) && e.target !== more) openMore(false); }, true);
  page.onEscape(ESC.menu, () => !list.hidden, () => { openMore(false); more.focus(); });
}

// Esc closes the topmost surface that is open (page.onEscape: confirmations, menus, cards, the views, the chat)
//; on the screen only a confirmation or a card takes it, and otherwise it is the machine's BREAK; a control
// that took it first (it prevents the default) and an open <dialog> (the browser closes it) keep it. A phone's
// sheet is a dialog whose Esc is the page's own: what is open over it (a menu, a card) closes first, then the sheet
page.onEscape(ESC.view, viewOpen, () => page.closeView());
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  const dialog = document.querySelector('dialog[open]');
  if (dialog && !dialog.classList.contains('sheet')) return;
  if (page.escape(!dialog && e.target === $('screen'))) e.preventDefault();
});

const visit = session.visit();
// the link's configuration (js/config.js): the machine and its options, display, input, then ROMs and media
{
  const id = link.machine || session.startMachine;
  const config = link.config;
  // welcome.start, below, decides what the machine runs first, so this switch asks for no menu of its own
  session.switchMachine(id, Object.keys(config).length ? Object.assign(session.savedConfig(id), config) : undefined, { menu: false });
}
if (Object.keys(link.display).length) session.setDisplay(link.display, { remember: false });
// ?record=1: the screen alone, integer-scaled in a fixed 4:3 (or 16:9) frame, for recording a video (after the link's display)
if (link.record) setupRecord(page, link.recordAspect);
const setCheck = (id, on) => { const c = $(id); if (c.checked !== on) { c.checked = on; c.dispatchEvent(new Event('change')); } };
if (link.joy) setCheck('chkJoy', link.joy === 'mouse');
if (link.sound !== null) setCheck('chkSound', link.sound);
if (link.fastTape !== null) setCheck('chkFastTape', link.fastTape);
if (link.turbo !== null && link.turbo !== session.turbo) $('btnTurbo').click();
if (link.embed) setupEmbed(page);
// offline use (sw.js, at the site root so it serves / and /play/); not from inside someone else's page, and not in the
// tour (a worker already installed still answers its reads)
if (plan.serviceWorker && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('sw.js', document.baseURI).href, { scope: new URL('./', document.baseURI).href })
    .catch((e) => console.warn(`Offline use is not available: ${e.message}`));
}
// the Menu's "Install CLOADM…" and the offer card (over a running program, once a visit); the steps stand in for the
// browser's prompt wherever it has none. In an embed there is no Menu and no offer.
// Not in the tour either: its in-memory settings read back what they are given, so the offer would think it could
// remember an answer (Install is a Leave action there).
window.emu.install = plan.install ? setupInstall(page, { started: () => window.emu.started, machineMenu: machinePanel }) : null;
const fromLink = !!link.machine || link.roms.length > 0 || link.media.length > 0 || !!link.app || !!link.nitros9;
// ROMs, media, an app (?app=claude) or NitrOS-9 (?nitros9=) decide what runs first, not the welcome menu
const starting = welcome.start(visit, { fromLink, withMedia: link.roms.length > 0 || link.media.length > 0 || !!link.app || !!link.nitros9, program: link.program });
(async () => {
  if (link.roms.length) {
    try { await romPanel.loadRomUrls(link.roms); if (link.selftest) selfTest.run(); }
    catch (e) { page.status(`Could not load ROM from URL: ${e.message}`, true); }
  }
  // media: fetched (the server must allow CORS), then as if dropped; a tape without autorun just goes in the deck, a
  // disk into the first free drive (parseUrlConfig puts disks first, so a program the link loads finds its disk in)
  for (const { kind, url } of link.media) {
    const name = decodeURIComponent(new URL(url, location.href).pathname.split('/').pop()) || kind;
    try {
      const bytes = await page.fetchBytes(url);
      if (kind === 'tape' && !link.autorun) page.insertTape(name, bytes);
      else if (kind === 'disk') await disks.insert(name, bytes);
      else { await media.loadProgram(name, bytes); if (kind === 'cart') drawer.cartridge(name); }
    } catch (e) { page.status(`Could not load ${kind}=${url}: ${linkFetchError(e)}`, true); }
  }
  await starting;
  // the tour takes the machine from the welcome start: its first pass switches on a fresh Dragon 64 (js/tour.js)
  if (tour) tour.start();
  // a share link (#z=, or a short link's #l=<id>.<key>, where its arrival page on s.cloadm.dev sends the visitor), once
  // the visit has started: read in this browser (one format for every link) and opened by what it holds
  // (js/ui/arrival.js takeLink). The reader answers a damaged, cut short, older or newer link with its own message.
  // Anything else it throws is still about this link, not the page: the link is refused in words, the emulator stays
  // as it is, and the error goes to the console - it never escapes into the start-up (js/ui/start-guard.js).
  try {
    if (/^#[zl]=/.test(location.hash)) await arrival.takeLink(location.hash, linkStore);
  } catch (e) {
    console.error(e);
    page.status(LINK_UNREAD, true);
    history.replaceState(null, '', location.pathname + location.search);
  }
  // ?nitros9=: NitrOS-9 boots from the user's own DriveWire image (never one in the link)
  if (link.nitros9) await nitros9.fromLink(link.nitros9);
  // ?app=claude: the chat opens once the link's ROMs are in (the BASIC session kept beside it uses them). Not in an
  // embed: there is no controller there (link.embed, above), and the link's app is refused rather than opened.
  if (link.app === 'claude' && claude) await claude.open();
  // started: the visit's program (welcome, LIZA) runs and the link's ROMs, media and moment are in (window.emu.ready:
  // storage is open); linkDone: the same moment, kept for the link checks. It is set after a refused hash is answered
  // below, so a check can read the toast without a wait that assumes which came last.
  window.emu.started = true;
  share.ready();
  page.bugReport.ready();   // play/#bug-report (Help's "Copy a bug report →")
  if (link.errors.length) page.status(`This link has ${link.errors.length === 1 ? 'a setting' : 'settings'} CLOADM can't use: ${link.errors.join('; ')}`, true);
  // a hash in the shape of a share link (#z=, #l=, or the #share= the link's arrival page carried) that no reader
  // above claimed, or a cut short #l=: said, rather than left silent. A view (#share, #library, #add-roms,
  // #debugger) holds no '=', so it is never one.
  else if (/^#[A-Za-z][A-Za-z0-9_-]*=./.test(location.hash)) { page.status(LINK_UNREAD, true); history.replaceState(null, '', location.pathname + location.search); }
  window.emu.linkDone = true;
})();
// the start-up ran to its end: from here no error is the page failing to start (js/ui/start-guard.js)
if (globalThis.cloadmStart) globalThis.cloadmStart.ran();
