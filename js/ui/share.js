/*
 * The Share screen: a view of /play/ at #share, like the Library. The app bar's Share button captures the moment (the
 * snapshot and the picture at that instant) and opens it. Its one job: send this exact moment to someone.
 *
 * The screen (the 0.4.3 Share design; every word is js/share-text.js's, and syncPrimary is the one owner of what it says):
 *  - the picture as a link preview, its caption one line ("This moment · <machine>", "2048 · Dragon 64", "What they'll
 *    see first · LIST"), and the time it was captured;
 *  - a heading and ONE sentence saying what the link does (SHARE_TEXT): for a moment, what whoever opens it needs of their
 *    own, said once there (needsPhrase: their own ROMs, the same cartridge, or both; Session.shareFile names them, and
 *    the tap's check names whose images the short link refers to, Session.shareNeedsNames);
 *  - "What to share", a segmented control, only where there is a choice (syncWhat, choose): this moment or the program in
 *    memory, the chat as a postcard, the program and its source; an untouched bundled program from the start or this
 *    exact moment;
 *  - SEND A LINK: [Share…] (the system sheet, the URL only; the primary where the browser has one) and [Copy link] (the
 *    primary otherwise); the link line under them, which link a tap gives (LINK_LINE: short, long, offline, ROM code mixed
 *    in, the program page); a reason where the line doesn't say it (a refusal, the server unavailable); for a long link
 *    over LINK_CUT_RISK characters the warning (longWarning), with [Use a short link] where one can be made: it makes one
 *    for THIS share only (shortOnce) and never changes Always use long links; [Share your program file…] (js/file-share.js)
 *    when the last thing loaded was the person's own file;
 *  - Link options (folded): the preview picture switch (the short link's, public), a program's source and type-in fields
 *    (js/typein-share.js), the long link's field and Copy, Always use long links (this browser, localStorage), the made
 *    short link's QR code and Delete this link (its field and Copy are under the link line, beside Copy link), "Link to <program> from the start" for a bundled program that has
 *    been played, and How short links work (Help, where the short link's other terms are);
 *  - SAVE A FILE: [Picture] (the share card: js/video/bezel.js, the short link's preview picture's renderer), [Clip]
 *    (6 or 30 seconds, "Clip length" beside it, a page preference; Stop saves what was recorded: MediaRecorder at
 *    CLIP_BITS, MP4 where the browser records it, WebM otherwise), [GIF] (the machine's own frames at 2x, GIF_SECONDS
 *    long, looping: js/media/gif.js) and [Snapshot (n KB)]; in program mode .bas, .CAS, .WAV (Session.programTape) and
 *    Copy as text (js/share-text.js programText); WYRMFIRE's rules hold for the picture, the clip and the GIF (setShots);
 *  - Copy as text (folded): the link with one line, as Plain text, BBCode or Markdown (forumText), never uploading
 *    (forumUrl: the short link a tap made, else an untouched program's page, else the long link); and Embed in a web page
 *    (folded), written by js/config.js buildUrl.
 *
 * What one tap gives (primaryMode): an untouched bundled program's page (Session.untouchedBundledProgram), nothing
 * uploaded; otherwise the short link made on the tap (Session.shortLink: sealed in this browser, stored on s.cloadm.dev,
 * js/host/link-store.js, its key only in the link's fragment), after the check that takes out the copies of the ROMs and
 * cartridges this browser holds (Session.shortLinkFile; "Checking for ROM code…" on the button after CHECK_LABEL_MS);
 * the long link where the short one can't be made (offline, NitrOS-9, the kill switch, ROM code mixed in) or Always use
 * long links is on. A clipboard write that rejects leaves the field selected with a press-Ctrl/⌘+C note: Copy never
 * leaves the person with nothing. After a tap the field it made is opened in Link options, scrolled into view and focused.
 * A short landscape screen (a phone on its side, at most 420px tall) has its own layout (play/index.html): the picture
 * on the left, the right column scrolling on its own.
 * (The settings export/import lives on the Machine tab: js/ui/settings-file.js.)
 */
import { profiles } from '../machines/profiles.js';
import { buildUrl } from '../config.js';
import { SHARE_TEXT, LINK_LINE, longWarning, needsPhrase, SHORT_ROM_TEXT, forumText, programText, TEXT_FORMATS, fileSizeText } from '../share-text.js';
import { gifFromFrames } from '../media/gif.js';
import { CanvasPresenter } from '../video/canvas.js';
import { textScreenFrame } from '../chips/mc6847.js';
import { listingRows } from '../media/basic.js';
import { qrEncode } from '../media/qr.js';
import { $, showView } from './page.js';
import { Session, SessionError, WYRMFIRE_TEXT } from '../session.js';
import { WYRM_TEXT } from './wyrmfire.js';
import { crc32 } from '../util.js';
import { POSTCARD_TEXT, POSTCARD_FILE } from '../postcard.js';
import { SOURCE_TEXT, sourceLines } from '../source-share.js';
import { FILE_TEXT } from '../file-share.js';
import { cardPicture } from '../video/card.js';
import { encodeIndexedPng } from '../media/png.js';

// a PNG with a tEXt chunk (keyword, text) put in after its header chunk: the picture's own credit line (PNG 1.2, 4.2.3.1)
async function pngWithText(blob, keyword, text) {
  const png = new Uint8Array(await blob.arrayBuffer());
  const data = new TextEncoder().encode(`${keyword}\0${text}`), type = new TextEncoder().encode('tEXt');
  const chunk = new Uint8Array(12 + data.length), dv = new DataView(chunk.buffer);
  dv.setUint32(0, data.length);
  chunk.set(type, 4); chunk.set(data, 8);
  dv.setUint32(8 + data.length, crc32(new Uint8Array([...type, ...data])) >>> 0);
  const at = 8 + 25;   // the signature and IHDR (13 bytes of data)
  return new Blob([png.subarray(0, at), chunk, png.subarray(at)], { type: 'image/png' });
}

// when the moment was captured, said relative to now: "captured just now", then minutes, hours or days ago (the card
// under the picture; refreshed while the Share screen is open)
export function capturedAgo(then, now = Date.now()) {
  const s = Math.max(0, Math.floor((now - then) / 1000));
  const n = (k, unit) => `captured ${k} ${unit}${k === 1 ? '' : 's'} ago`;
  if (s < 60) return 'captured just now';
  if (s < 3600) return n(Math.floor(s / 60), 'minute');
  if (s < 86400) return n(Math.floor(s / 3600), 'hour');
  return n(Math.floor(s / 86400), 'day');
}
const AGO_MS = 15000;   // how often the card's time is said again while the screen is open
const CLIP_LENGTHS = [6, 30], GIF_SECONDS = 6, CLIP_BITS = 2_000_000;
// how long the ROM check may take before the button says "Checking for ROM code…" (until then it says MAKING)
const CHECK_LABEL_MS = 150;
// page preferences (this browser, not settings): the clip's length, and the format "Copy as text" copies in
const CLIP_PREF = 'cloadm.clipSeconds', TEXT_PREF = 'cloadm.textFormat';
// where they are kept: localStorage, or in the tour (js/page-boot.js: it reads and writes none of the person's storage)
// a store of this visit's own, set by setupShare
let prefs = null;
const kept = () => prefs || localStorage;
const memoryPrefs = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const pref = (k, ok, dflt) => { try { const v = kept().getItem(k); return ok(v) ? v : dflt; } catch (e) { return dflt; } };
const setPref = (k, v) => { try { kept().setItem(k, v); } catch (e) { /* no storage: for this visit */ } };
// what the browser can record, best first
const clipType = () => {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const [type, ext, label] of [['video/mp4;codecs=avc1', 'mp4', 'MP4'], ['video/mp4', 'mp4', 'MP4'], ['video/webm;codecs=vp9', 'webm', 'WebM'], ['video/webm', 'webm', 'WebM']]) {
    if (MediaRecorder.isTypeSupported(type)) return { type, ext, label };
  }
  return null;
};

// the delete tokens of the short links made in this browser: { id: token }
const TOKENS = 'cloadm.shortLinks';
const tokens = () => { try { return JSON.parse(kept().getItem(TOKENS) || '{}') || {}; } catch (e) { return {}; } };
const keepToken = (id, token) => { try { const t = tokens(); if (token) t[id] = token; else delete t[id]; kept().setItem(TOKENS, JSON.stringify(t)); } catch (e) { /* no storage: no Delete later */ } };

export function setupShare(page, { linkStore }) {
  prefs = page.isolated ? memoryPrefs() : null;
  const { session } = page;
  const view = $('share');
  let started = false;   // the visit has started (ready()): until then there is no machine to capture
  let captured = null;   // { file: { name, bytes } | null, card: the share card's PNG bytes, cardName, link | null, base: file name without extension, ... }
  let programMode = false;   // sharing the BASIC program's text instead of the moment (the program card's switch)
  let programRelinks = 0;    // (each change to the program's source or type-in makes its link again: the last one wins)
  let postcardMode = false;  // sending the chat with LIZA as a postcard instead of the moment (the postcard card's switch)
  let sourceMode = false;    // sharing the Assembler's source (its Share…) instead of the moment
  let prefixWanted = true;   // whether the caption names a prefix at all (syncPrimary sets it from what is shared)

  // ---------------- the view (#share) ----------------
  const isOpen = () => location.hash === '#share';
  function show() {
    const open = isOpen();
    document.body.classList.toggle('share-open', open);
    showView(view, open);
    // opened by address (play/#share) the page is still starting: the view shows, and ready() captures once there is a machine
    if (open && !captured && started) capture().catch((e) => page.status(e.message, true));
    if (open && captured) { $('shareWhen').textContent = whenText(captured); $('shareWhen').hidden = false; syncCaptionLabel(); }   // the time said again, now (a WYRMFIRE moment keeps its credit); fitCaption decides it again
    if (open) window.scrollTo(0, 0);
    place();
  }
  // what the line under the picture says: a WYRMFIRE moment names its level (the credit the branch's card carries),
  // every other moment says how long ago it was captured (the stage's card). One element, two meanings, decided by
  // what was captured -- and the periodic refresh below must not overwrite the credit with a time.
  // The person's OWN WAD says nothing here: the credit names Freedoom, and that level is not Freedoom's (id Software's
  // game data, which is also why it carries no picture). `wyrmfire` is the level kind, so 'user' is not the credit.
  const whenText = (c) => (c && c.wyrmfire === 'freedoom' ? WYRM_TEXT.level : c && !c.wyrmfire ? capturedAgo(c.at) : '');
  page.onView(show);
  // where the view starts (--share-top: a short landscape screen's two columns fill the rest), and the caption's fit
  function place() {
    fitCaption();
    if (isOpen()) view.style.setProperty('--share-top', `${Math.max(0, Math.round(view.getBoundingClientRect().top + window.scrollY))}px`);
  }
  window.addEventListener('resize', place);
  // the stage says the moment's age here; a WYRMFIRE moment says its level's credit instead (whenText), so the refresh
  // must go through whenText on both sides rather than writing capturedAgo itself
  setInterval(() => { if (captured && isOpen()) { $('shareWhen').textContent = whenText(captured); $('shareWhen').hidden = false; syncCaptionLabel(); fitCaption(); } }, AGO_MS);
  $('shareBack').onclick = (e) => { e.preventDefault(); page.closeView(); };
  $('btnShare').onclick = async () => {
    try { await capture(); } catch (e) { page.status(e.message, true); return; }
    page.openView('#share');
  };

  // a closed disclosure's body is `hidden` for real (not only folded by <details>), so a reading mode and assistive
  // technology see what the screen shows
  for (const d of view.querySelectorAll('details.disc, details.opts')) {
    const body = d.querySelector(':scope > :not(summary)');
    d.addEventListener('toggle', () => { body.hidden = !d.open; });
  }

  let fallbackWhy = ''; // a tap that tried the short link and fell back to the long one: why, said under the button
  // "Use a short link" (the long-link warning's button): a short link for THIS share only, whatever Always use long links
  // says (the switch is never changed by the page); a new capture or another mode forgets it
  let shortOnce = false;
  // an untouched bundled program's "This exact moment" (the "What to share" control's second segment): the moment's
  // link instead of the program's page
  let exactMoment = false;

  // ---------------- share this moment ----------------
  async function capture() {
    const m = session.shownMachine, frame = m.render();
    $('btnShareFile').hidden = true;   // (shown below, for a moment whose last load was the person's own file)
    // WYRMFIRE: the link starts it afresh with the Freedoom level (Session.shareUrl), never this moment; with the
    // person's own WAD, no picture and no clip (id Software's game data)
    const wyrm = session.wyrmfireOn(m) || session.romCodeIn(m) === 'userdata';
    const own = session.romCodeIn(m) === 'userdata';
    if (wyrm) { await captureWyrmfire(m, frame, own); return; }
    const name = m.profile.name.replace(/^Tandy /, '');
    // the picture at true pixels, captured with the snapshot so both show the same instant
    const c = document.createElement('canvas');
    new CanvasPresenter(c).present(frame);
    // the shared snapshot: no byte of a ROM or cartridge, only their names (Session.shareFile, AGENTS rule 1).
    // NitrOS-9's memory is the user's own NitrOS-9: its link boots NitrOS-9 from the recipient's image instead.
    // The SHOWN machine's NitrOS-9, not the person's: the picture above is the shown machine's and shareUrl builds the
    // link for it, so with the chat full screen this must ask about the chat, as shareUrl does.
    const n9 = session.nitros9OnScreen;
    // the share card ("Save picture") of this same frame, drawn now (sharePicture renders before its first await)
    const cardName = session.shareCardName(location.href, m);
    const card = session.sharePicture(cardName, m);
    // A moment a guardrail forbids encoding at all (Session.shareFile refusing): the view still opens, so the person
    // sees why, with Copy dark. NitrOS-9 is not that: its link boots NitrOS-9 from the recipient's own image.
    let file = null, refusal = '';
    if (!n9) { try { file = await session.shareFile(); } catch (e) { refusal = e.message; } }
    const link = refusal ? '' : n9 ? session.shareUrl(location.href) : await session.snapshotLink(location.href, file);
    // WYRMFIRE's own buttons are handled in captureWyrmfire; for every other moment all three are live
    setShots(false);
    why('shareDownloadWhy', '');
    // the bundled program, when it is one nobody has touched: its own page is the primary link (nothing is uploaded)
    const untouched = n9 || refusal ? null : session.untouchedBundledProgram(location.href);
    // the BASIC program in memory, when there is one: shared as its text in program mode (the default stays the moment)
    const program = session.sharedProgram(m);
    // (a BASIC program in memory also saves as a tape, its family's: Session.programTape)
    if (program) program.tape = session.basicProgramBytes(m) ? { family: m.profile.lineage } : null;
    $('programTapeName').value = session.programTapeDefault();
    // (a new capture starts plain: no source, not a type-in)
    $('programSource').value = ''; $('programTypeIn').checked = false; $('programSourceWhy').textContent = '';
    programRelinks++;
    const programLink = program && !program.refusal ? await session.programLink(location.href, program) : '';
    // the chat with LIZA, when there is one to send: its link, and its picture replayed from that link
    const postcard = await postcardOf(session.postcards.current());
    captured = { at: Date.now(), file, card: await card, cardName, link, untouched, refusal, machine: name, shot: c, program, programLink, postcard,
      base: file ? file.name.replace(/\.cloadm$/, '') : `${m.profile.name.replace(/[^A-Za-z0-9]+/g, '')}-${n9 ? 'NitrOS-9' : 'moment'}` };
    programMode = false; postcardMode = false; sourceMode = false; shortOnce = false; exactMoment = false;
    const dl = $('btnShareDownload');
    dl.disabled = !file;
    dl.textContent = SHARE_TEXT.snapshot(file ? (file.bytes.length / 1024).toFixed(0) : null);
    const pic = $('sharePicture');
    pic.width = c.width; pic.height = c.height;
    pic.getContext('2d').drawImage(c, 0, 0);
    setPicture('');
    $('shareWhen').textContent = whenText(captured); $('shareWhen').hidden = false;
    $('shareLink').value = link;
    short = null; fallbackWhy = '';
    $('shortMade').hidden = true; $('shortMore').hidden = true; $('shareShort').value = ''; $('sharePreview').disabled = false;
    syncProgram();    // (the mode's picture and fields; it calls syncPrimary)
    // "Share your program file…": only when this machine's last load was the person's own file, still in place
    $('btnShareFile').hidden = !session.fileShares.shareable(m);
    // the sentence under the heading says what whoever opens it needs (syncPrimary); here, only as needed, a note
    const extra = $('shareExtra');
    extra.textContent = '';
    const note = (text) => { const p = document.createElement('p'); p.textContent = text; extra.append(p); };
    if (refusal) {
      // nothing to encode: the reason is said ONCE, inline under Copy (syncPrimary's #primaryWhy, in the guardrail's
      // own words), and Copy stays dark. #shareNote is syncPrimary's, and holds nothing here.
      $('previewSwitch').hidden = true;
      syncEmbed(m.id);
      return;
    }
    if (!file) {
      note('They need their own NitrOS-9 DriveWire image in their library: the link boots NitrOS-9 on the CoCo 3 from it, and holds no part of yours.');
      syncEmbed(m.id);
      return;
    }
    // with ROMs or a cartridge in use, the sentence under the heading says so (syncPrimary): the link holds none of them
    // (Session.shareFile takes every byte out), and whoever opens it needs their own ROMs, named by the machine, and the
    // same cartridge, named as the Library names it
    captured.needs = needsPhrase(name, file.needs, session.cartridgeName());
    syncPrimary();
    // a tape being recorded is not in the link (its pulse timings could carry ROM code: js/media/romrefs.js)
    if (file.dropped.includes('deck.recording')) note('The tape being recorded is not in the link: it opens with the recorder stopped.');
    syncEmbed(m.id);
  }
  // A chat with LIZA as a postcard (js/postcard.js) -> { card, link, frame, png } or null: the long link, and the picture
  // replayed off-screen from the link's own bytes (decoded again, as the recipient's page will), so the two never disagree
  async function postcardOf(card) {
    if (!card) return null;
    try {
      const again = await session.postcards.fromBytes(await session.postcards.bytes(card));
      const frame = session.postcards.replayFrame(again, await page.fetchBytes(`examples/${session.postcards.fileFor(again.machine)}`));
      return { card, link: await session.postcards.link(location.href, card), frame, png: await encodeIndexedPng(cardPicture(frame)) };
    } catch (e) { console.warn(`No postcard: ${e.message}`); return null; }
  }
  // An option that is off stays listed, disabled, with its reason beside it (never hidden)
  function why(id, text) { const w = $(id); w.textContent = text || ''; w.hidden = !text; }
  // the picture area: a moment with no picture of its own (the person's own WAD) says so in the frame, and the frame
  // stops showing an empty dark box under a caption that claims a captured picture. Every other capture clears it.
  function setPicture(note = '') {
    const f = $('shareFrame'), n = $('shareNoPicture');
    if (!f || !n) return;
    f.classList.toggle('nopic', !!note);
    n.textContent = note;
    n.hidden = !note;
    if (note) $('sharePicture').setAttribute('aria-hidden', 'true');
    else $('sharePicture').removeAttribute('aria-hidden');
  }
  function setShots(off, reason = '') {
    $('btnShareShot').disabled = off;
    why('shareShotWhy', off ? reason : '');
    if (kind) { clipBtn.disabled = off; why('shareClipWhy', off ? reason : ''); }
    gifBtn.disabled = off; why('shareGifWhy', off ? reason : '');
    $('forumGifHint').hidden = off;   // (the forum disclosure's "Attach the GIF (under Save a file)": not while there is none)
  }
  // A WYRMFIRE moment, on the ONE-LINK layout (js/ui/share.js's primary is Copy link): its link only starts the
  // game from the start with the Freedoom level (Session.shareUrl), never this moment, so there is no short link to
  // make and no snapshot in it -- the primary says what it gives, in #primaryWhy, and #shareWhen carries the level's
  // credit (Freedoom's) or nothing at all (the person's own WAD: that level is not Freedoom's).
  async function captureWyrmfire(m, frame, own) {
    const c = document.createElement('canvas');
    if (!own) new CanvasPresenter(c).present(frame);
    else { c.width = frame.width; c.height = frame.height; }
    // the stage's screenshot button downloads captured.CARD (the one-link layout's name for the moment's picture), so a
    // WYRMFIRE moment sets it too: null for the person's own WAD (no picture of their game data), the credited PNG
    // otherwise
    const card = own ? null : await pngWithText(await new Promise((ok) => c.toBlob(ok, 'image/png')), 'Comment', `WYRMFIRE ${WYRM_TEXT.level}`);
    const link = session.shareUrl(location.href);
    // the files say whose level it is: "-freedoom" on the name, and the PNG carries the credit line
    captured = { at: Date.now(), file: null, card, cardName: null, link, refusal: '', machine: m.profile.name.replace(/^Tandy /, ''),
      base: `WYRMFIRE-${m.profile.name.replace(/[^A-Za-z0-9]+/g, '')}-freedoom`, wyrmfire: own ? 'user' : 'freedoom' };
    short = null; fallbackWhy = '';
    $('shortMade').hidden = true; $('shortMore').hidden = true; $('shareShort').value = ''; $('sharePreview').disabled = false;
    const dl = $('btnShareDownload');
    dl.disabled = true; dl.textContent = SHARE_TEXT.snapshot(null);
    why('shareDownloadWhy', WYRMFIRE_TEXT.snapshots);
    const pic = $('sharePicture');
    pic.width = c.width; pic.height = c.height;
    // the person's own WAD has no picture of its own (id Software's game data): the frame says so rather than showing
    // an empty dark rectangle under a caption that claims a captured picture
    setPicture(own ? WYRMFIRE_TEXT.userPicture : '');
    if (!own) pic.getContext('2d').drawImage(c, 0, 0);
    $('shareLink').value = link;
    $('shareWhen').textContent = whenText(captured); $('shareWhen').hidden = false;
    syncPrimary();   // (which fits the caption)
    $('shareExtra').textContent = '';
    setShots(own, WYRMFIRE_TEXT.userClips);
    syncEmbed(m.id);
  }

  // ---------------- the primary link: one link ----------------
  let short = null;     // { url, id, deleteToken } once made for this capture (its field and Delete under the button)
  const ALWAYS_LONG = 'cloadm.alwaysLongLinks';   // this browser: every tap copies the long link
  const alwaysLong = () => { try { return kept().getItem(ALWAYS_LONG) === '1'; } catch (e) { return false; } };
  const setAlwaysLong = (on) => { try { if (on) kept().setItem(ALWAYS_LONG, '1'); else kept().removeItem(ALWAYS_LONG); } catch (e) { /* no storage: for this visit */ } $('shareAlwaysLong').checked = on; };
  const MAKING = 'Making the short link…';
  // the caption's words before the machine's name: a moment's is always "This moment ·", with ROMs or without; a program
  // page's picture is the first lines LIST shows, and a postcard's is the chat it replays (source mode shows no prefix)
  const MOMENT_PREFIX = 'This moment ·', PROGRAM_PREFIX = "What they'll see first ·";
  const UNAVAILABLE_LONG = "Short links aren't available right now, so this is the long link: it works without any server.";
  // why the short link can't be made for this capture, or null: the Session's own refusals (NitrOS-9, the person's own
  // WAD: Session.shortLinkRefusal), then the browser's office. 'offline' is its own answer, for the note.
  const shortWhy = () => {
    // a program's short link holds only its text: the moment's refusals are not about it
    if (programMode) return !captured || !captured.programLink ? 'Not for this moment.' : !navigator.onLine ? 'offline' : null;
    if (postcardMode) return !captured || !captured.postcard ? 'Not for this moment.' : !navigator.onLine ? 'offline' : null;
    if (sourceMode) return !captured || !captured.source || !captured.source.link ? 'Not for this moment.' : captured.source.longOnly ? SOURCE_TEXT.shortTooBig : !navigator.onLine ? 'offline' : null;
    const own = session.shortLinkRefusal();
    if (own) return own;
    if (!captured || !captured.file) return 'Not for this moment.';
    if (!navigator.onLine) return 'offline';
    return null;
  };
  // what the primary gives now, for this capture: 'program' (an untouched bundled program's page, nothing uploaded),
  // 'long' (the switch, or the short link can't be made), 'short' (made on the tap), or 'none' (nothing captured)
  // (Always use long links, unless "Use a short link" asked for one for this share)
  const longChosen = () => alwaysLong() && !shortOnce;
  function primaryMode() {
    if (!captured) return 'none';
    if (programMode) return !captured.programLink ? 'none' : longChosen() || fallbackWhy ? 'long' : shortWhy() ? 'long' : 'short';
    if (postcardMode) return !captured.postcard ? 'none' : longChosen() || fallbackWhy ? 'long' : shortWhy() ? 'long' : 'short';
    if (sourceMode) return !captured.source || !captured.source.link ? 'none' : longChosen() || fallbackWhy ? 'long' : shortWhy() ? 'long' : 'short';
    if (captured.untouched && !exactMoment) return 'program';
    if (longChosen() || fallbackWhy) return 'long';
    return shortWhy() ? 'long' : 'short';
  }
  // the program's page is what is shared (an untouched bundled program, and "This exact moment" not chosen)
  const pageMode = () => !!captured && !!captured.untouched && !exactMoment && !programMode && !postcardMode && !sourceMode;
  // Share…: the system sheet, the URL only, where the browser can share it (in an embed only if the frame allows
  // web-share); its URL is what a tap would copy (the program page, the short link once made, else the long link)
  const canNative = () => {
    const url = pageMode() ? captured.untouched.page : short ? short.url : $('shareLink').value || 'https://cloadm.dev/play/';
    if (typeof navigator.share !== 'function' || !navigator.canShare?.({ url })) return false;
    return !document.body.classList.contains('embed') || document.featurePolicy?.allowsFeature?.('web-share') === true;
  };

  // One owner for what the screen says about this capture in its mode (js/share-text.js): the heading and its one
  // sentence, the caption, the link line under the buttons (which link a tap gives, said once), the reason where the line
  // doesn't say it, the long-link warning, the buttons and "What to share". Every capture and every switch says them
  // here, so no two places can say a thing differently.
  function syncPrimary() {
    const mode = primaryMode(), why = mode === 'long' && !longChosen() ? shortWhy() : null;
    const native = canNative();
    // a guardrail that leaves nothing to copy at all (Session.shareFile refused the moment: capture() keeps the view
    // open with `refusal` set): Copy goes dark, and the reason is inline
    const nothingToCopy = !!captured && (programMode ? !captured.programLink : postcardMode ? !captured.postcard : sourceMode ? !captured.source || !captured.source.link : (!!captured.refusal || (!captured.link && !captured.untouched)));
    $('btnShareCopy').disabled = !captured || nothingToCopy;
    // Share… is the primary where the browser has a share sheet; otherwise Copy link is
    $('btnShareCopy').classList.toggle('primary', !native);
    $('btnShareNative').hidden = !native || !captured || nothingToCopy;
    $('btnShareNative').classList.toggle('primary', native);
    // a postcard says what it is on its buttons: "Copy postcard link" on a desktop; on a phone "Share postcard…", then
    // "Copy link"
    $('btnShareNative').textContent = postcardMode ? 'Share postcard…' : 'Share…';
    if (![MAKING, SHORT_ROM_TEXT.checking].includes($('btnShareCopy').textContent)) $('btnShareCopy').textContent = copyLabel();
    // the heading, its sentence and the caption
    let head = SHARE_TEXT.momentHead, body = '', prefix = true, name = captured ? captured.machine : '';
    if (sourceMode) {
      const src = captured.source;
      head = SHARE_TEXT.sourceHead; body = SHARE_TEXT.sourceBody(src.name, src.lines);
      prefix = false; name = SOURCE_TEXT.caption(src.name, src.lines, src.cpu);
    } else if (postcardMode) {
      head = SHARE_TEXT.postcardHead; body = SHARE_TEXT.postcardBody(captured.postcard.card.lines.length); name = 'LIZA';
    } else if (programMode) {
      const p = captured.program;
      head = SHARE_TEXT.programHead; body = captured.programLink ? SHARE_TEXT.programBody(p.lines, captured.machine) : '';
      name = captured.programLink ? 'LIST' : captured.machine;
    } else if (pageMode()) {
      head = SHARE_TEXT.pageHead(captured.untouched.name); body = SHARE_TEXT.pageBody(captured.untouched.name, captured.machine);
      prefix = false; name = `${captured.untouched.name} · ${captured.machine}`;
    } else if (captured && captured.wyrmfire) {
      // a WYRMFIRE moment: its link starts the game from the start with the Freedoom level (Session.shareUrl)
      body = WYRM_TEXT.share; prefix = false; name = `WYRMFIRE · ${captured.machine}`;
    } else if (captured && !captured.refusal) {
      if (!captured.file) { head = SHARE_TEXT.nitrosHead; body = SHARE_TEXT.nitrosBody(captured.machine); }
      else {
        // what whoever opens it needs, named once the tap's check has run by whose images they are (a copy of another
        // machine's ROM names that machine too), else as the capture found them
        let needs = captured.needs;
        if (short && short.checked && short.needs) { const who = session.shareNeedsNames(short.needs); needs = needsPhrase(who.machine, short.needs, who.cartridge); }
        body = SHARE_TEXT.momentBody(captured.machine, needs);
      }
    }
    $('shareHeading').textContent = head;
    $('shareNote').textContent = body;
    $('sharePrefix').textContent = programMode || postcardMode ? PROGRAM_PREFIX : MOMENT_PREFIX;
    prefixWanted = prefix;   // the screen's intent: whether the caption names a prefix at all
    $('sharePrefix').hidden = !prefix;
    $('shareName').textContent = name;
    syncCaptionLabel();
    fitCaption();   // the time yields to the name, and in program mode the prefix to the name
    // the link line: which link a tap gives, said once (a WYRMFIRE link and a refusal have none of their own)
    const mixed = fallbackWhy === SHORT_ROM_TEXT.mixed;
    const line = !captured || nothingToCopy || captured.wyrmfire ? null : mode === 'program' ? LINK_LINE.page : mode === 'short' ? LINK_LINE.short
      : mixed ? LINK_LINE.mixed : why === 'offline' ? LINK_LINE.offline : LINK_LINE.long;
    $('linkKind').textContent = line ? line.kind : '';
    $('linkRest').textContent = line ? line.rest : '';
    // why it is the long link, where the line doesn't say it: a refusal, the short-link service unavailable, a
    // guardrail's own reason (offline and ROM code mixed in are the line's own words)
    $('primaryWhy').textContent = !captured || captured.wyrmfire || mixed ? ''
      : sourceMode ? (captured.source && captured.source.refusal) || fallbackWhy || (why && why !== 'offline' ? why : '')
      : programMode || postcardMode ? fallbackWhy
      : captured.refusal ? captured.refusal : fallbackWhy || (nothingToCopy ? 'This moment can\'t be put in a link.' : why && why !== 'offline' && why !== 'Not for this moment.' ? why : '');
    // a long link some apps would cut (over LINK_CUT_RISK characters): the warning, and, where a short link could be
    // made, "Use a short link" (this share only: Always use long links stays as the person set it)
    const shortPossible = mode === 'long' && !fallbackWhy && !shortWhy();
    const warn = mode === 'long' && !nothingToCopy ? longWarning(($('shareLink').value || '').length, shortPossible) : '';
    $('longWarn').hidden = !warn;
    // its first sentences in bold (what the warning is), the advice after them in the panel's own weight
    const cut = warn.indexOf(' If it');
    $('longWarnText').replaceChildren(...(warn ? [Object.assign(document.createElement('strong'), { textContent: cut < 0 ? warn : warn.slice(0, cut) }), cut < 0 ? '' : warn.slice(cut)] : []));
    $('btnUseShort').hidden = !shortPossible;
    $('previewSwitch').hidden = mode !== 'short' || !!fallbackWhy;
    syncWhat();
    syncMore();
    syncForum();
  }
  // "What to share": a segmented control, only where there is a choice -- this moment or the program, the chat as a
  // postcard, or the program and its source; an untouched bundled program's page or this exact moment
  function syncWhat() {
    const c = captured, W = SHARE_TEXT.what;
    let a = null, b = null, onB = false;
    if (c && c.source) { a = W.moment; b = W.source; onB = sourceMode; }
    else if (c && c.postcard) { a = W.moment; b = W.postcard; onB = postcardMode; }
    else if (c && c.program) { a = W.moment; b = W.program(c.program.lines); onB = programMode; }
    else if (c && c.untouched) { a = W.page(c.untouched.name); b = W.exact; onB = exactMoment; }
    $('shareWhat').hidden = !a;
    if (!a) return;
    $('btnWhatA').textContent = a; $('btnWhatB').textContent = b;
    $('btnWhatA').setAttribute('aria-checked', String(!onB)); $('btnWhatB').setAttribute('aria-checked', String(onB));
  }
  // Link options gains "Link to <program> from the start" when a bundled program that HAS been played is on
  // screen: the primary shares it as a moment, and this offers its page as it was on the program card.
  function syncMore() {
    const p = captured && !captured.untouched ? session.bundledProgram(location.href) : null;
    let item = $('btnShareProgramPage');
    if (!p) { if (item) item.remove(); return; }
    if (!item) { item = document.createElement('button'); item.id = 'btnShareProgramPage'; item.onclick = () => copyText(item.dataset.href, 'Link copied'); $('longSet').before(item); }
    item.textContent = `Link to ${p.name} from the start`;
    item.dataset.href = p.page;
  }
  // a clipboard write that never leaves the person with nothing: a rejection puts the link in its field (shown if it
  // was folded away), selected, with the note that says how to copy it. -> true when the clipboard took it.
  async function copyText(url, okText, fieldId) {
    if (fieldId === 'shareLink') openLongField();   // the copied thing is on the page, in a field the person can see
    try { await navigator.clipboard.writeText(url); page.toast(okText); return true; }
    catch (e) {
      const f = fieldId && $(fieldId);
      if (f) { f.focus(); f.select(); }
      page.toast('Press Ctrl+C to copy the link');
      return false;
    }
  }
  // the field a tap made (the short link's, or the long link's): in view and focused, so the person sees what was copied
  // (in a short landscape screen's own scrolling column, too) and the keyboard is on it
  function showMade(fieldId) {
    if (fieldId === 'shareLink') openLongField();   // (the long link's field is Link options': opened, so it can be seen and focused)
    const f = $(fieldId), side = $('shareSide'), own = getComputedStyle(side).display !== 'contents';
    const b = f.getBoundingClientRect(), top = own ? side.getBoundingClientRect().top : 0, bottom = own ? Math.min(side.getBoundingClientRect().bottom, innerHeight) : innerHeight;
    // scrolled only when it is not already wholly on screen: to the middle, so a toast at the foot stays clear of it; in
    // a right column that scrolls on its own (a short landscape screen, its toast under the picture on the left) only
    // as far as it takes, so Copy and the link line above it stay in view too
    if (b.top < top || b.bottom > bottom) f.scrollIntoView({ block: own ? 'nearest' : 'center' });
    f.focus({ preventScroll: true });
  }
  // (the long link's field is in Link options: opened, so the field the tap filled is in view)
  function openLongField() {
    const d = $('linkOptions'), body = d.querySelector(':scope > :not(summary)');
    d.open = true; body.hidden = false;
  }
  // the primary: one tap gives what primaryMode says it gives. The program page and the long link are copied as
  // they are; the short link is made first (the moment sealed here, stored on s.cloadm.dev) and its address copied.
  $('btnShareCopy').onclick = async () => {
    if (!captured) return;
    const mode = primaryMode();
    if (mode === 'program') { await copyText(captured.untouched.page, 'Program link copied'); return; }
    const longLink = programMode ? captured.programLink : postcardMode ? captured.postcard.link : sourceMode ? captured.source.link : captured.link;
    if (mode === 'long') { await copyText(longLink, 'Long link copied', 'shareLink'); showMade('shareLink'); return; }
    const btn = $('btnShareCopy');
    btn.disabled = true; btn.textContent = MAKING;
    let mixed = false;
    try {
      // a moment on the person's own ROMs or a cartridge is checked first, against every image this browser holds
      // (Session.shortLinkFile): the label says so only when that takes a while
      let file = captured.file;
      if (!programMode && !postcardMode && !sourceMode) {
        const slow = setTimeout(() => { btn.textContent = SHORT_ROM_TEXT.checking; }, CHECK_LABEL_MS);
        try { file = await session.shortLinkFile(captured.file); } catch (e) { mixed = !!e.romMixed; throw e; } finally { clearTimeout(slow); btn.textContent = MAKING; }
      }
      // the program's short link holds only its text (no preview picture); the moment's, the moment
      short = programMode ? await session.programShortLink(linkStore, captured.program, programOpts())
        : postcardMode ? await session.postcards.shortLink(linkStore, captured.postcard.card)
        : sourceMode ? await session.sources.shortLink(linkStore, captured.source.card)
        : await session.shortLink(linkStore, { preview: $('sharePreview').checked, file, name: captured.cardName });
      keepToken(short.id, short.deleteToken);
      $('shareShort').value = short.url;
      drawQr(short.url);
      $('shortPicNote').textContent = programMode || postcardMode || sourceMode ? '' : short.picture ? 'With its preview picture.' : (short.pictureNote || 'Without a preview picture.');
      $('sharePreview').disabled = true;
      $('shortMade').hidden = false; $('shortMore').hidden = false;
      await copyText(short.url, 'Short link copied', 'shareShort');
      showMade('shareShort');
    } catch (e) {
      // the server answered nothing or refused (offline is caught above by shortWhy; a kill switch, a limit, a store
      // that isn't there land here): the long link instead, and the note says why it is that one, never the server's words
      // (ROM code mixed into the moment: the long link, and the server was never asked)
      const ok = await copyText(longLink, 'Long link copied', 'shareLink');
      fallbackWhy = mixed ? SHORT_ROM_TEXT.mixed : UNAVAILABLE_LONG;
      if (!ok) page.toast('Press Ctrl+C to copy the link');
    } finally {
      btn.disabled = false;
      btn.textContent = copyLabel();
      syncPrimary();
    }
    if (!short) showMade('shareLink');
  };
  // the link "Copy as text" carries, and it never uploads: the short link if a Copy-link tap has made one, else
  // an untouched bundled program's page, else the long link. The upload, and its consent next to the cloadm.dev note, stay
  // on Copy link alone.
  const forumUrl = () => (short ? short.url : captured.untouched ? captured.untouched.page : captured.link);
  // Share…: the system sheet, the URL only, where the browser can share it (an embed only if its frame allows web-share)
  $('btnShareNative').onclick = async () => {
    const url = pageMode() ? captured.untouched.page : short ? short.url : $('shareLink').value;
    try { await navigator.share({ url }); }
    catch (e) { if (e && e.name === 'AbortError') return; page.toast('Could not open the share sheet: copy the link instead'); }
  };
  function drawQr(url) {
    const q = qrEncode(url, { ecl: 'M' }), quiet = 4, scale = 4, n = q.size + quiet * 2, c = $('shareQr');
    c.width = n * scale; c.height = n * scale;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    for (let r = 0; r < q.size; r++) for (let k = 0; k < q.size; k++) if (q.modules[r * q.size + k]) g.fillRect((k + quiet) * scale, (r + quiet) * scale, scale, scale);
    c.dataset.text = url;
  }
  $('btnShortCopy').onclick = async () => {
    const ok = await copyText($('shareShort').value, $('btnShortCopy'), 'shareShort');
    page.toast(ok ? 'Short link copied' : 'Press Ctrl+C to copy the link');
  };
  $('btnShortQr').onclick = () => {
    const w = $('shortQrWrap'), b = $('btnShortQr');
    w.hidden = !w.hidden;
    b.setAttribute('aria-pressed', String(!w.hidden));
    b.title = w.hidden ? 'Show the QR code' : 'Hide the QR code';
  };
  $('btnShortDelete').onclick = async () => {
    if (!short) return;
    const token = tokens()[short.id] || short.deleteToken;
    try { await linkStore.remove(short.id, token); }
    catch (e) { page.status(e.message, true); return; }
    keepToken(short.id, null);
    short = null;
    $('shortMade').hidden = true; $('shortMore').hidden = true; $('shareShort').value = ''; $('sharePreview').disabled = false;
    syncPrimary();
    syncForum();
    page.toast('Short link deleted', { details: 'Copies already cached on the way may still open for up to a day.' });
  };
  // the warning's "Use a short link": this share only (Always use long links stays as the person set it), made now
  $('btnUseShort').onclick = () => { shortOnce = true; fallbackWhy = ''; syncPrimary(); $('btnShareCopy').click(); };
  window.addEventListener('online', syncPrimary);
  window.addEventListener('offline', syncPrimary);
  // the long link's own Copy, and "Always use long links"
  $('btnShareCopyLong').onclick = async () => {
    const ok = await copyText($('shareLink').value, $('btnShareCopyLong'), 'shareLink');
    page.toast(ok ? 'Long link copied' : 'Press Ctrl+C to copy the link');
  };
  // the switch and what each tap gives change together: both notes are re-said at once, not only on the next capture
  $('shareAlwaysLong').onchange = () => { setAlwaysLong($('shareAlwaysLong').checked); syncPrimary(); };
  $('shareAlwaysLong').checked = alwaysLong();
  $('btnShareDownload').onclick = () => {
    page.download(captured.file.name, captured.file.bytes, 'application/gzip');
    page.toast(`Saved ${captured.file.name}`, { details: 'Drop it on CLOADM to restore it.' });
  };
  // the share card of the captured frame (capture() drew it)
  $('btnShareShot').onclick = () => {
    // a postcard's picture is the postcard replayed (js/video/card.js), never the live screen
    if (captured && postcardMode && captured.postcard) { page.download(POSTCARD_FILE, captured.postcard.png, 'image/png'); return; }
    if (captured && captured.card) page.download(`${captured.base}.png`, captured.card, 'image/png');
  };

  // the clip: the screen as it plays (from now), recorded for the length chosen ("Clip length", 6 s or 30 s: a page
  // preference, CLIP_PREF), at CLIP_BITS. While it records, the button counts down and a tap on it stops: Stop saves
  // what has been recorded so far.
  const kind = clipType();
  const clipBtn = $('btnShareClip');
  const clipSeconds = () => Number(pref(CLIP_PREF, (v) => CLIP_LENGTHS.includes(Number(v)), String(CLIP_LENGTHS[0])));
  const clipLabel = () => { clipBtn.textContent = SHARE_TEXT.clip; clipBtn.title = `Save ${clipSeconds()}-second clip (${kind.label})`; };
  // the GIF stays GIF_SECONDS whatever the clip's length: said under it while 30 s is chosen
  const syncClipLength = () => {
    const n = clipSeconds();
    for (const r of view.querySelectorAll('input[name="clipLength"]')) r.checked = Number(r.value) === n;
    $('shareGifNote').hidden = n === GIF_SECONDS;
    if (kind && !recording) clipLabel();
  };
  let recording = null;   // { rec, stop } while a clip records
  for (const r of view.querySelectorAll('input[name="clipLength"]')) r.addEventListener('change', () => { if (r.checked) { setPref(CLIP_PREF, r.value); syncClipLength(); } });
  if (!kind) { clipBtn.disabled = true; clipBtn.textContent = 'Clip: this browser can\'t record video'; for (const r of view.querySelectorAll('input[name="clipLength"]')) r.disabled = true; }
  syncClipLength();
  clipBtn.onclick = () => {
    if (recording) { recording.stop(); return; }
    // never of the person's own WAD's level (id Software's game data): the button is off then, and so is this
    if (session.romCodeIn(session.shownMachine) === 'userdata') { page.status(WYRMFIRE_TEXT.userClips, true); return; }
    // drawn from the machine's own frames at true pixels (the screen canvas is hidden behind this view)
    const canvas = document.createElement('canvas'), presenter = new CanvasPresenter(canvas);
    presenter.present(session.shownMachine.render());
    let drawing = true;
    const draw = () => { if (!drawing) return; presenter.present(session.shownMachine.render()); requestAnimationFrame(draw); };
    requestAnimationFrame(draw);
    const length = clipSeconds();
    const stream = canvas.captureStream(30), rec = new MediaRecorder(stream, { mimeType: kind.type, videoBitsPerSecond: CLIP_BITS }), parts = [];
    let t0 = 0, tick = null, timer = null;
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    rec.onstop = () => {
      drawing = false;
      clearInterval(tick); clearTimeout(timer);
      recording = null;
      stream.getTracks().forEach((t) => t.stop());
      const secs = Math.max(1, Math.min(length, Math.round((performance.now() - t0) / 1000)));
      const blob = new Blob(parts, { type: kind.type.split(';')[0] });
      const name = `${captured ? captured.base : 'CLOADM'}.${kind.ext}`;
      page.download(name, blob);
      clipLabel();
      for (const r of view.querySelectorAll('input[name="clipLength"]')) r.disabled = false;
      // a clip of the Freedoom level says so in its name and here; the person's own WAD's clip is never made (the
      // button is off), so the own case cannot reach this line
      page.status(`Saved ${name}: ${secs} second${secs === 1 ? '' : 's'} of the screen, ${fileSizeText(blob.size)}.${captured && captured.wyrmfire === 'freedoom' ? ` ${WYRM_TEXT.level}.` : ''}`);
    };
    const stop = () => { if (rec.state !== 'inactive') rec.stop(); };
    recording = { stop };
    for (const r of view.querySelectorAll('input[name="clipLength"]')) r.disabled = true;
    let left = length;
    const say = () => { clipBtn.textContent = `Recording… ${left} s · Stop`; clipBtn.title = 'Stop: save what has been recorded'; };
    say();
    tick = setInterval(() => { left--; if (left > 0) say(); else clearInterval(tick); }, 1000);
    t0 = performance.now();
    rec.start(500);
    timer = setTimeout(stop, length * 1000);
  };

  // Save GIF: the machine's own frames at true pixels, scaled 2x, no CRT look, GIF_SECONDS long and looping
  // (js/media/gif.js). The stage's WYRMFIRE rules hold for it as for the clip: never of the person's own WAD's level
  // (setShots turns it off, its reason beside it), and the Freedoom level's GIF says so in its name and its comment.
  const gifBtn = $('btnShareGif');
  const gifLabel = () => { gifBtn.textContent = SHARE_TEXT.gif; gifBtn.title = `Save ${GIF_SECONDS}-second GIF`; };
  gifLabel();
  gifBtn.onclick = () => {
    if (session.romCodeIn(session.shownMachine) === 'userdata') { page.status(WYRMFIRE_TEXT.userClips, true); return; }
    const freedoom = !!captured && captured.wyrmfire === 'freedoom';
    gifBtn.disabled = true;
    const frames = [], t0 = performance.now(), STEP = 40;   // 25 frames a second: a 4 cs delay each
    let next = t0, left = GIF_SECONDS;
    gifBtn.textContent = `Recording… ${left} s`;
    const take = (now) => {
      while (now >= next && frames.length < GIF_SECONDS * 25) {
        const f = session.shownMachine.render();
        frames.push({ width: f.width, height: f.height, data: f.data.slice(), table: f.table?.slice() });
        next += STEP;
      }
      const sec = GIF_SECONDS - Math.floor((now - t0) / 1000);
      if (sec !== left && sec > 0) { left = sec; gifBtn.textContent = `Recording… ${left} s`; }
      if (frames.length < GIF_SECONDS * 25) { requestAnimationFrame(take); return; }
      try {
        // the comment: CLOADM's, and for the Freedoom level the same credit line its PNG carries
        const gif = gifFromFrames(frames, { scale: 2, delay: 4, comment: freedoom ? `Recorded in CLOADM. WYRMFIRE ${WYRM_TEXT.level}` : 'Recorded in CLOADM' });
        const name = `${captured ? captured.base : 'CLOADM'}.gif`;
        page.download(name, new Blob([gif.bytes], { type: 'image/gif' }));
        page.status(`Saved ${name}: ${GIF_SECONDS} seconds, ${(gif.bytes.length / 1024).toFixed(0)} KB.${freedoom ? ` ${WYRM_TEXT.level}.` : ''}`);
      } catch (e) { page.status(`Could not make the GIF: ${e.message}`, true); }
      gifBtn.disabled = false; gifLabel();
    };
    requestAnimationFrame(take);
  };

  // ---------------- copy as text ----------------
  // the link with a one-line description, as Plain text (the link on its own line, so a post shows its preview), BBCode or
  // Markdown (js/share-text.js forumText), text only, no image tag; the format chosen is remembered in this browser
  // (TEXT_PREF, a page preference), shared with program mode's "Copy as text". Its link is forumUrl(): what the preview
  // shows is exactly what its Copy copies.
  // (in program mode the stage's own "Copy as text", the program's text with its link, is the text: this disclosure,
  // the moment's link, steps aside)
  const textFormat = () => pref(TEXT_PREF, (v) => TEXT_FORMATS.includes(v), 'plain');
  const syncFormat = () => {
    const f = textFormat();
    for (const r of view.querySelectorAll('input[name="textFormat"], input[name="programTextFormat"]')) r.checked = r.value === f;
  };
  for (const r of view.querySelectorAll('input[name="textFormat"], input[name="programTextFormat"]')) {
    r.addEventListener('change', () => { if (r.checked) { setPref(TEXT_PREF, r.value); syncFormat(); syncForum(); } });
  }
  syncFormat();
  function syncForum() {
    $('shareForum').hidden = programMode || postcardMode || sourceMode;
    if (!captured || captured.refusal || (!captured.link && !captured.untouched)) {
      $('forumText').textContent = '';
      $('btnForumCopy').disabled = true;
      return;
    }
    // a WYRMFIRE moment's link starts the game afresh (Session.shareUrl), so it is described the way a program page is
    const wyrm = !!captured.wyrmfire, program = wyrm || (!short && !!captured.untouched);
    const url = forumUrl(), name = wyrm ? 'WYRMFIRE' : program ? captured.untouched.name : captured.machine;
    $('forumText').textContent = forumText(url, name, { program })[textFormat()];
    $('btnForumCopy').disabled = false;
  }
  $('btnForumCopy').onclick = async () => {
    if (!captured) return;
    const b = $('btnForumCopy');
    syncForum();
    const text = $('forumText').textContent;
    try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; }
    catch (e) { getSelection().selectAllChildren($('forumText')); b.textContent = 'Press Ctrl+C'; }
    setTimeout(() => { b.textContent = 'Copy'; }, 2000);
  };
  // ---------------- the caption's fit ----------------
  // The caption says WHAT is shared, and its name is its most important word. Two things yield before the name is cut,
  // in this order:
  //   1. the time #shareWhen: it is shown only when it fits WHOLE, and hidden rather than cut (as it already is under
  //      300px of height);
  //   2. the prefix ("This moment ·"): only where the name alone still does not fit does the prefix give way, as a
  //      program page's caption has none.
  // Only if the name fits in neither room may it ellipsize. So the name is whole wherever it can be, on any font: the
  // decision is measured on the laid out caption, never taken from a breakpoint tuned to one font's metrics, and it is
  // made again whenever the layout can change (place(): a resize, the view opening) or the caption's words change
  // (syncPrimary).
  // The caption's full words, for assistive tech, whatever it hides visually: hiding a part with `hidden`/display:none
  // also removes it from the accessible name, so the figcaption's aria-label carries the prefix, the name and the time
  // as the screen intends them (a prefix the screen hides is not in it). Kept up to date wherever the caption's words
  // are set, and it is never touched by fitCaption -- hiding for the layout must not change what is read out.
  function syncCaptionLabel() {
    const prefix = $('sharePrefix'), name = $('shareName'), when = $('shareWhen');
    // the screen's intent decides the words, not the layout: a prefix the row had no room for is still said, so the
    // name read out does not change with the width; only a prefix the screen itself does not name (a bundled program's
    // page) is left out, and an empty time (a moment with none) says nothing.
    const words = [prefixWanted ? prefix.textContent.trim() : '', name.textContent.trim(), when.textContent.trim()]
      .filter(Boolean).join(' ');
    $('shareTitle').setAttribute('aria-label', words);
  }
  function fitCaption() {
    const when = $('shareWhen'), prefix = $('sharePrefix'), name = $('shareName');
    // a span's own text is not "cut" by scrollWidth (it has no inner box), so measure the text: its laid-out width
    // against its box. A hidden element has no box and is left alone.
    const cut = (el) => {
      if (!el.checkVisibility() || el.getBoundingClientRect().width <= 0) return false;
      const box = el.getBoundingClientRect().width, r = document.createRange();
      r.selectNodeContents(el);
      return r.getBoundingClientRect().width > box + 0.5;
    };
    when.hidden = false;
    // the prefix is the screen's to decide (syncPrimary hides it for a moment that names no prefix, as a bundled
    // program's page does); only a prefix that is meant to show can yield to the name. A resize must judge that from
    // the screen's intent, not from the `hidden` an earlier fit left, so it is stored where the screen decides it.
    if (prefixWanted) prefix.hidden = false;
    if (cut(name) || cut(when)) when.hidden = true;        // 1. the time yields, and is never shown cut
    if (prefixWanted && cut(name)) prefix.hidden = true;   // 2. then the prefix, where the name needs its room
    // what is read out is the full words for the layout the person has (the words themselves never change here), so
    // this settles which parts the screen is showing, after both steps above have had their say
    syncCaptionLabel();
  }
  // The program card (only with a BASIC program in memory) and what program mode changes: the heading, the picture
  // (the first lines LIST shows, in the machine's font), the long link's field, and SAVE A FILE's program files. One owner for
  // all of it, so a capture and the switch cannot leave the screen half in one mode.
  function syncProgram() {
    const p = captured && captured.program, on = !!p && programMode;
    $('programTypeInSet').hidden = !on || !!p.refusal;
    $('programWhy').textContent = on && p.refusal ? p.refusal : '';
    view.classList.toggle('program-mode', on);
    // postcard mode (only with a chat with LIZA to send), and source mode (only when the Assembler's Share… opened this
    // screen); "What to share" (syncPrimary's syncWhat) is their switch
    const pc = captured && captured.postcard, pon = !!pc && postcardMode;
    const sc = captured && captured.source, son = !!sc && sourceMode;
    view.classList.toggle('source-mode', son);
    $('postcardTrim').textContent = pon && pc.card.trimmed ? POSTCARD_TEXT.trimmed(pc.card.from) : '';
    $('postcardTrim').hidden = !(pon && pc.card.trimmed);
    view.classList.toggle('postcard-mode', pon);
    // (the tape needs no text: a program that can't be shared as text still saves as a .CAS and a .WAV)
    $('programMore').hidden = !on || (!captured.programLink && !p.tape);
    for (const id of ['btnProgramForum', 'btnProgramBas']) $(id).hidden = !captured || !captured.programLink;
    $('programMore').querySelector('.seg').hidden = !captured || !captured.programLink;
    if (on && p.tape) $('programTapeNote').textContent = Session.programTapeNote(p.tape.family);
    $('shareExtra').hidden = on || pon || son;
    $('shareLink').value = !captured ? '' : son ? sc.link || '' : pon ? pc.link : on ? captured.programLink : captured.link;
    // the picture: the postcard replayed, the listing as LIST shows it first, or the moment's own frame
    const pic = $('sharePicture');
    if (son && sc.frame) new CanvasPresenter(pic).present(sc.frame);
    else if (son) { pic.width = captured.shot.width; pic.height = captured.shot.height; pic.getContext('2d').drawImage(captured.shot, 0, 0); }
    else if (pon) new CanvasPresenter(pic).present(pc.frame);
    else if (on && captured.programLink) new CanvasPresenter(pic).present(textScreenFrame(listingRows(p.text)));
    else if (captured) { pic.width = captured.shot.width; pic.height = captured.shot.height; pic.getContext('2d').drawImage(captured.shot, 0, 0); }
    pic.setAttribute('aria-label', son ? (sc.frame ? `The first lines of ${sc.name}` : 'Its screen, as it runs now') : pon ? 'The postcard replayed: LIZA\'s screen at the end of the chat' : on && captured.programLink ? `The first lines LIST shows: ${listingRows(p.text).join(' / ')}` : 'Captured picture: link preview, rendered from the real frame');
    syncPrimary();
  }
  // "What to share": the first segment is this moment (an untouched bundled program's page), the second the program,
  // the chat as a postcard, the program and its source (this exact moment). A link made in the other choice is not this
  // one's: the made field goes, and the next tap makes this choice's.
  function choose(second) {
    if (!captured) return;
    const c = captured;
    programMode = false; postcardMode = false; sourceMode = false;
    if (c.source) sourceMode = second;
    else if (c.postcard) postcardMode = second;
    else if (c.program) programMode = second;
    else if (c.untouched) exactMoment = second;
    short = null; fallbackWhy = ''; shortOnce = false;
    $('shortMade').hidden = true; $('shortMore').hidden = true; $('shareShort').value = ''; $('sharePreview').disabled = false;
    syncProgram();
  }
  $('btnWhatA').onclick = () => choose(false);
  $('btnWhatB').onclick = () => choose(true);
  // The Assembler's source to share (Session.sources): its link, or why it can't be shared; its picture is the program's
  // screen when it was run and is on screen (ran), else its first lines in the machine's font
  async function sourceOf({ source, name, res, ran }) {
    const m = session.shownMachine, lines = sourceLines(source), cpu = m.config.cpu;
    const rows = listingRows(source.replace(/\t/g, '        ').toUpperCase());
    const frame = ran ? null : textScreenFrame(rows);
    let card;
    try { card = session.sources.card({ source, name, res }); }
    catch (e) { return { name: name || 'program.asm', lines, cpu, frame, refusal: e.message, link: '' }; }
    return { card, name: card.name, lines, cpu, frame, refusal: null, link: await session.sources.link(location.href, card), longOnly: await session.sources.tooBigForShort(card) };
  }
  // the Copy button's words: a postcard's say so ("Copy link" beside a phone's "Share postcard…")
  const copyLabel = () => (postcardMode && captured && captured.postcard ? (canNative() ? 'Copy link' : 'Copy postcard link') : 'Copy link');
  // "Where it's from" and "Open it as a type-in" (js/typein-share.js): the program's link carries them (format version 2; a
  // plain one stays version 1). A change makes the link again, and a short link made before is not this one: it goes.
  // A source with characters a link can't carry says so under the field, and Copy stays dark until it is fixed.
  function programOpts() { return { source: $('programSource').value, typeIn: $('programTypeIn').checked }; }
  async function relinkProgram() {
    if (!captured || !captured.program || captured.program.refusal) return;
    const at = ++programRelinks, was = captured;
    let link = '', why = '';
    try { link = await session.programLink(location.href, was.program, programOpts()); }
    catch (e) { if (!(e instanceof SessionError)) throw e; why = e.message; }
    if (at !== programRelinks || captured !== was) return;   // (a later change, or a new capture, has the say)
    was.programLink = link;
    $('programSourceWhy').textContent = why;
    short = null; fallbackWhy = '';
    $('shortMade').hidden = true; $('shortMore').hidden = true; $('shareShort').value = '';
    syncProgram();
  }
  $('programSource').addEventListener('input', relinkProgram);
  $('programTypeIn').addEventListener('change', relinkProgram);
  // the program's text with its link, in the format chosen (js/share-text.js programText: plain, a [code] block or a ```
  // block), the link the short link when one was made here, else the long link: nothing is uploaded for it
  $('btnProgramForum').onclick = () => {
    if (!captured || !captured.programLink) return;
    copyText(programText(captured.program.text, short ? short.url : captured.programLink, textFormat()), 'Program text copied');
  };
  // the program as a tape: .CAS (.C10 on the MC-10 family) and .WAV (Session.programTape), named as the field says. The
  // field keeps what a tape's name can be (upper case, letters and digits, 8 at most) as it is typed
  $('programTapeName').addEventListener('input', () => {
    const f = $('programTapeName'), v = f.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (v !== f.value) f.value = v;
  });
  const saveTape = (wav) => {
    if (!captured || !captured.program || !captured.program.tape) return;
    let t;
    try { t = session.programTape($('programTapeName').value, { wav }); }
    catch (e) { page.status(e.message, true); return; }
    $('programTapeName').value = t.name.replace(/\.[A-Z0-9]+$/, '');
    page.download(t.name, t.bytes, wav ? 'audio/wav' : 'application/octet-stream');
    page.toast(`Saved ${t.name}`);
  };
  $('btnProgramCas').onclick = () => saveTape(false);
  $('btnProgramWav').onclick = () => saveTape(true);
  // the listing as a text file (one "NUMBER TEXT" line per program line), which CLOADM and BASIC's own loaders read
  $('btnProgramBas').onclick = () => {
    if (!captured || !captured.programLink) return;
    page.download(`${captured.base}.bas`, new TextEncoder().encode(`${captured.program.text}\n`), 'text/plain');
  };

  // ---------------- share your program file ----------------
  // The tape, disk, binary or cartridge image the person loaded, as the file itself in a long link (js/file-share.js):
  // the rights line first (the cartridge variant for a cartridge), the file, "Start it when they press Run" (not for a
  // cartridge: it always starts), and Copy program link, with the note that the link uploads nothing. A file whose link
  // would be over the cap gets no link: the orange line says so and Copy stays dark. Nothing here touches the network.
  const fileSheet = $('fileShare');
  let fileLink = null;   // { url, chars, tooBig } of what the sheet shows
  async function syncFileSheet() {
    const f = session.fileShares.shareable();
    if (!f) { closeFileSheet(); return; }
    const cart = f.kind === 'cartridge';
    $('fileShareRights').textContent = cart ? FILE_TEXT.rightsCartridge : FILE_TEXT.rights;
    $('fileShareLine').textContent = FILE_TEXT.line(f.name, f.kind, f.size, f.machineName);
    // (a cartridge, and anything on the built-in firmware, always starts: no BASIC to type CLOADM, EXEC or DIR into)
    $('fileShareAutorun').closest('label').hidden = f.alwaysStarts;
    const card = session.fileShares.card({ autorun: $('fileShareAutorun').checked });
    fileLink = await session.fileShares.link(location.href, card);
    $('btnFileShareCopy').disabled = fileLink.tooBig;
    // its note is the link line (js/share-text.js LINK_LINE.file): "Long link (N characters). The file is inside it; …"
    const line = fileLink.tooBig ? null : LINK_LINE.file(fileLink.chars), strong = document.createElement('strong');
    strong.textContent = line ? line.kind : '';
    $('fileShareNote').replaceChildren(...(line ? [strong, line.rest] : []));
    $('fileShareNote').hidden = fileLink.tooBig;
    $('fileShareTooBig').textContent = fileLink.tooBig ? FILE_TEXT.tooBig(fileLink.chars) : '';
    $('fileShareTooBig').hidden = !fileLink.tooBig;
  }
  function closeFileSheet() { if (fileSheet.open) fileSheet.close(); fileSheet.hidden = true; }
  $('btnShareFile').onclick = async () => {
    $('fileShareAutorun').checked = true;
    fileLink = null;
    try { await syncFileSheet(); } catch (e) { page.status(e.message, true); return; }
    fileSheet.hidden = false;
    fileSheet.showModal();
    (fileLink && !fileLink.tooBig ? $('btnFileShareCopy') : $('btnFileShareDone')).focus();
  };
  $('fileShareAutorun').onchange = () => syncFileSheet().catch((e) => page.status(e.message, true));
  $('btnFileShareDone').onclick = () => closeFileSheet();
  fileSheet.addEventListener('close', () => { fileSheet.hidden = true; });
  $('btnFileShareCopy').onclick = async () => {
    if (!fileLink || fileLink.tooBig) return;
    try { await navigator.clipboard.writeText(fileLink.url); page.toast('Program link copied'); }
    catch (e) { page.toast('Press Ctrl+C to copy the link'); }
  };

  // ---------------- embed ----------------
  const sel = $('embedMachine');
  for (const [id, p] of Object.entries(profiles)) {
    const o = document.createElement('option'); o.value = id; o.textContent = p.name.replace(/^Tandy /, ''); sel.append(o);
  }
  const embedBase = () => new URL('play/', document.baseURI).href;
  const scriptUrl = () => new URL('embed/cloadm.js', document.baseURI).href;
  // the link the iframe opens: a tape loads through the deck (autorun or not); anything else loads and runs
  function embedSrc() {
    const url = $('embedProgram').value.trim(), cfg = { machine: sel.value, media: [], display: { view: $('embedCrt').checked ? 'crt' : 'sharp' }, embed: true };
    if (url) cfg.media.push({ kind: /\.(cas|wav|c10|k7)(\?|#|$)/i.test(url) ? 'tape' : 'load', url });
    if (url && $('embedAutorun').checked) cfg.autorun = true;
    // the corner chip that opens this moment with Claude in a new tab (off unless asked for: js/ui/ask-popout.js)
    if ($('embedAskClaude').checked) cfg.askClaude = true;
    return buildUrl(embedBase(), cfg);
  }
  function renderEmbed() {
    const src = embedSrc();
    $('embedFrame').textContent = `<iframe src="${src}"\n  width="640" height="480"\n  allow="gamepad; fullscreen"></iframe>`;
    $('embedScript').textContent = `<script src="${scriptUrl()}"></script>\n<script type="module">\n  const m = await CLOADM.attach(document.querySelector('iframe'));\n  await m.type('POKE 65495,0\\n');\n  m.on('frame', (f) => { /* … */ });\n</script>`;
    $('embedAutorun').disabled = !$('embedProgram').value.trim();
  }
  function syncEmbed(id) { sel.value = id; renderEmbed(); }
  for (const id of ['embedMachine', 'embedProgram', 'embedAutorun', 'embedCrt', 'embedAskClaude']) $(id).addEventListener('input', renderEmbed);
  const copy = (id, btn) => async () => {
    try { await navigator.clipboard.writeText($(id).textContent); $(btn).textContent = 'Copied'; }
    catch (e) { getSelection().selectAllChildren($(id)); $(btn).textContent = 'Press Ctrl+C'; }
    setTimeout(() => { $(btn).textContent = 'Copy'; }, 2000);
  };
  $('btnEmbedFrameCopy').onclick = copy('embedFrame', 'btnEmbedFrameCopy');
  $('btnEmbedScriptCopy').onclick = copy('embedScript', 'btnEmbedScriptCopy');
  // the builder starts on the machine in use
  session.on((ev) => { if (ev === 'machine' && !isOpen()) syncEmbed(session.shownMachine.id); });
  if (session.shownMachine) syncEmbed(session.shownMachine.id); else renderEmbed();

  // ---------------- after LIZA's goodbye: one offer of a postcard ----------------
  // BYE (or BREAK) ends a chat with at least one line: once, the line under the screen offers it as a postcard (a toast
  // on a phone, which has no such line). The offer goes when that chat can't be sent any more (another program, a switch).
  const pcNote = $('postcardNote');
  async function openPostcard() { pcNote.hidden = true; await api.openPostcard(); }
  $('btnPostcardNote').onclick = () => openPostcard();
  session.on((ev, arg) => {
    if (ev === 'postcard' && arg === 'ended' && session.postcards.current() && !document.body.classList.contains('embed')) {
      // (a phone, as the Ask panel's questions decide it, has no room on that line)
      if (!matchMedia('(max-width: 700px)').matches && $('screenNotesBox').checkVisibility()) pcNote.hidden = false;
      else page.toast('{action}', { action: { label: POSTCARD_TEXT.offer, run: () => openPostcard() } });
    } else if (!pcNote.hidden && !session.postcards.current()) pcNote.hidden = true;
  });

  show();
  const api = {
    open: () => $('btnShare').click(), embedSrc,
    // the postcard note's "Send this chat as a postcard…": the Share screen on this moment, in postcard mode
    async openPostcard() {
      try { await capture(); } catch (e) { page.status(e.message, true); return; }
      if (captured && captured.postcard) choose(true);
      page.openView('#share');
    },
    // "Save program as .CAS/.WAV" (the command box): the Share screen in program mode, SAVE A FILE at
    // the tape's name
    async openProgramTape() {
      try { await capture(); } catch (e) { page.status(e.message, true); return; }
      if (captured && captured.program) choose(true);
      page.openView('#share');
      if (captured && captured.program && captured.program.tape) { $('programTapeName').focus(); $('programTapeName').select(); }
    },
    // the Assembler's Share… (js/ui/assembler-panel.js): the Share screen in source mode for this source and its build
    async openSource(info) {
      try { await capture(); } catch (e) { page.status(e.message, true); return; }
      captured.source = await sourceOf(info);
      choose(true);
      page.openView('#share');
    },
    // the visit has started (main.js): a page opened at #share captures its moment now
    ready() { started = true; if (isOpen() && !captured) show(); },
  };
  return api;
}
