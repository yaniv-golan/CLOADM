/*
 * The Leave guard: while the page is isolated (the tour, js/page-boot.js), every action that would reach the person's
 * storage, the network or something outside the page asks first: "Leave the tour? CLOADM opens normally; the tour's
 * game isn't kept." [Open CLOADM] [Stay]. Open CLOADM loads play/ with nothing of the tour's address (no demo=, no
 * hash); Stay closes the question and the page stays isolated (the next such action asks again).
 *
 * What asks (the design's list), and where it is caught:
 *   - the views that read or write storage or send something (Share, the Library, Add ROMs) and the bug report:
 *     page.viewGuard, which page.openView and the hash route ask (so the header, Menu, the welcome menu's key 3, the
 *     arrival card's Add ROMs… and a typed #library are all one door), and a #bug-report hash change
 *   - a file picked (every <input type=file>: Open…, a ROM, a .wad, a disk, a tape, a cartridge, an assembler source,
 *     a DriveWire image, a settings file), dropped, or pasted
 *   - the controls in GUARDED below: quick slots, every download (Save .BIN, the printer's Save printout, the tape's
 *     Save .WAV and Record to .CAS, the DriveWire drive's Save), settings export, Install, DriveWire and serial connect,
 *     the Claude routes, the reports, the Programs sheet's stored rows
 * Allowed with no question: copying the listing (the clipboard only), the display buttons, the Debugger, Reset and power
 * cycle, the keys and the touch panel.
 *
 *   setupLeaveGuard(page) -> { ask(what), asked: [what...] }   (installed only when page.isolated; ask() shows the question)
 */
import { $ } from './page.js';
import { ISOLATED_HASHES } from '../page-boot.js';

export const LEAVE_TEXT = Object.freeze({
  question: "Leave the tour? CLOADM opens normally; the tour's game isn't kept.",
  open: 'Open CLOADM',
  stay: 'Stay',
});
// the views that ask (the Debugger does not: the tour shows it)
const GUARDED_VIEWS = ISOLATED_HASHES.filter((h) => h !== '#bug-report');
// a press on any of these asks instead of acting: [what, selector]
export const GUARDED = Object.freeze([
  ['share', '#btnShare, #navShare, #btnAsmShare, [data-item="share"]'],
  // (every download asks, as Save .BIN does: a file handed to the person's own folder is something outside the page)
  ['save', '#btnAsmSave, #btnPrintSave, #btnTapeWav, #btnRecord, #btnDwSave'],
  ['snapshot', '#navSnapTake, #navSnapRestore, #quickSave button, [data-item="snapTake"], [data-item="snapRestore"]'],
  ['library', '#recentList button, #recentList .row, #btnRunAgain, #btnSwitchSaveDisk'],
  ['settings', '#btnSettingsExport, #btnSettingsImport'],
  ['install', '#navInstall, #btnInstallGo, [data-item="install"]'],
  ['connect', '#btnDwConnect, #btnDwSerial'],
  ['claude', '#btnAsk, #btnAskPop, #embedAsk, #navCommands, #navCmdKbd, [data-item="ask"], [data-item="commands"]'],
  ['report', '#btnBugCopy, #btnCopyReport, #arrivalReport'],
  ['wad', '#btnGameWad'],
  ['file', 'input[type="file"]'],
].map(Object.freeze));

export function setupLeaveGuard(page) {
  const dlg = $('leaveTour'), asked = [];
  let back = null;
  function ask(what) {
    asked.push(what);
    if (dlg.open) return false;
    back = document.activeElement;
    dlg.hidden = false;
    dlg.showModal();
    $('btnLeaveStay').focus();
    return false;
  }
  const stay = () => dlg.close();
  // (the close event comes a moment after close(): an action in that moment may have asked again, and the question stays)
  dlg.addEventListener('close', () => { if (dlg.open) return; dlg.hidden = true; if (back && back.isConnected) back.focus(); else page.focus(); back = null; });
  // (Esc closes the modal dialog itself: Stay)
  $('btnLeaveStay').onclick = stay;
  // nothing carried over: play/ itself, no query and no hash
  $('btnLeaveOpen').onclick = () => location.assign(new URL('play/', document.baseURI).href);

  // the views: one door for every way in (page.openView and the hash route both ask it)
  page.viewGuard = (hash) => !GUARDED_VIEWS.includes(hash) || ask(hash.slice(1));
  // the bug report opens on its hash (js/ui/bug-report.js listens after this): stopped here, and the hash put back
  addEventListener('hashchange', (e) => {
    if (location.hash !== '#bug-report') return;
    e.stopImmediatePropagation();
    history.replaceState(history.state, '', location.pathname + location.search);
    ask('report');
  });
  // a press (a click, Enter or Space on a button, a script's input.click()) on a guarded control: before its own
  // handler, which never runs
  const selector = GUARDED.map(([, s]) => s).join(', ');
  document.addEventListener('click', (e) => {
    const t = e.target && e.target.closest && e.target.closest(selector);
    if (!t || dlg.contains(t)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    ask((GUARDED.find(([, s]) => t.matches(s)) || ['file'])[0]);
  }, true);
  // a file dropped anywhere: not taken (the screen's own handler sees defaultPrevented and only clears its overlay)
  const hasFiles = (dt) => !!dt && ([...(dt.types || [])].includes('Files') || (dt.files && dt.files.length > 0));
  addEventListener('drop', (e) => { if (!hasFiles(e.dataTransfer)) return; e.preventDefault(); ask('drop'); }, true);
  // a file pasted: not taken (a text paste still types into the machine: keys are allowed)
  addEventListener('paste', (e) => {
    if (!e.clipboardData || !e.clipboardData.files || !e.clipboardData.files.length) return;
    e.preventDefault(); e.stopImmediatePropagation(); ask('paste');
  }, true);
  return { ask, asked };
}
