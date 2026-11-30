/*
 * The Share screen: a view of /play/ at #share, like the Library. The app bar's Share button captures the moment (the
 * snapshot and the picture at that instant) and opens it. Its one job: send this exact moment to someone.
 *
 * Top: the picture as a link preview, one line saying what the link does (the snapshot's clarity copy), a ROM line (what
 * the person opening it must add, or that it runs without ROMs: the snapshot holds no byte of a ROM or cartridge,
 * Session.shareFile names them), then ONE primary link, [Copy link] (+ [Share…]) (the "one link" layout):
 *  - a bundled program nobody has touched since it started (Session.untouchedBundledProgram) has nothing of its own to
 *    share yet: the primary gives its program page (/2048/ etc.), and nothing is uploaded;
 *  - otherwise the primary makes the short link on the tap (Session.shortLink: sealed in this browser, stored on
 *    s.cloadm.dev, js/host/link-store.js, its key only in the link's fragment), copies it, shows the field with a QR
 *    toggle, and toasts "Short link copied"; "Show a preview picture (public)" is on by default;
 *  - a bundled program that HAS been played keeps the short-link primary, and "More ways to share" offers "Link to
 *    <program> from the start" (its program page).
 * Where the short link can't be made (offline, NitrOS-9, the server's kill switch: Session.shortLinkRefusal, or the store
 * refusing) the same tap copies the LONG link and the note says why. A moment on the person's own ROMs or a cartridge has
 * a short link too: the tap first checks it against every ROM and cartridge this browser holds (Session.shortLinkFile;
 * "Checking for ROM code…" on the button when that takes over CHECK_LABEL_MS), and where code is mixed in that can't be
 * taken out it gives the long link with a neutral note, and nothing is sent to the server. "Always use
 * long links" (this browser, localStorage) makes every tap copy the long one. A clipboard write that rejects leaves the
 * field selected with a press-Ctrl/⌘+C note: Copy never leaves the person with nothing.
 * After a tap the field it made (the short link's, or the long link's under "More ways to share") is scrolled into view
 * and focused.
 * "Save picture" (the share card: the picture at true pixels in a CRT monitor, the program's or machine's name beside
 * it and "cloadm.dev" on it, 1200 x 630, js/video/bezel.js; the same renderer as the short link's preview picture) and
 * "Save clip" (6 or 30 seconds of the screen, "Clip length" beside it, a page preference; Stop saves what was recorded:
 * MediaRecorder at CLIP_BITS, MP4 where the browser records it, WebM otherwise, its title says which) sit beside Copy on a desktop, and under "More ways to share" on a phone and a short landscape screen.
 * "More ways to share" (collapsed): "Link to <program> from the start" when there is one, the long link, "Long link
 * (works offline; nothing is uploaded)" with its field, Copy and the "Always use long links" switch; then (phone, short
 * landscape) Save picture and Save clip, and the snapshot file.
 * A short landscape screen (a phone on its side, at most 420px tall) has its own layout (play/index.html): the picture
 * on the left, the right column scrolling on its own, the ROM line in one line (its full sentence the line's title and
 * what assistive technology reads).
 * Launch-prep additions: with ROMs in use, the ROM line is one sentence, "This browser took out the copies of your ROMs it found. Whoever
 * opens it needs their own <machine> ROMs." (js/share-text.js romLines; its compact form, "Needs your <machine> ROMs to
 * open.", is the short-landscape layout's one line), the caption reads "This moment · <machine>", and the note under
 * Copy link says that the short link holds none of it (js/share-text.js shortRomNote). "Save GIF" (the machine's own frames at true pixels scaled 2x, no CRT look, GIF_SECONDS long,
 * looping: js/media/gif.js) is first in "More ways to share"'s save row. The GIF follows the stage's WYRMFIRE rules as the
 * picture and the clip do (setShots): off, its reason beside it, for the person's own WAD's level; a GIF of the Freedoom
 * level carries "-freedoom" in its name and the level's credit in its comment. "Copy as text" (collapsed, before "Embed in a web page"): the
 * link with a one-line description as Plain text (the default; the choice remembered in this browser), BBCode or Markdown
 * (js/share-text.js forumText), text only; its link never uploads (forumUrl): the short link a Copy-link tap made, else an untouched program's page, else the long link.
 * "Embed in a web page" (collapsed): the iframe and script for a blog post, written by js/config.js (buildUrl) from the
 * machine, program and options chosen here ("Offer 'Ask Claude ↗'" adds askclaude=1: the embed's corner chip).
 * (The settings export/import lives on the Machine tab: js/ui/settings-file.js.)
 *
 * "Share your program": when a BASIC program is in memory (Session.sharedProgram), a card above Copy says "Your BASIC
 * program · N lines · [Share the program instead]". The moment stays the default; the card's switch puts the screen in
 * program mode: the heading "Share your program", the preview the first lines LIST shows in the machine's font
 * (js/chips/mc6847.js textScreenFrame), captioned "What they'll see first · LIST", and the switch "Share the whole moment
 * instead" back. The one link is the program's: the short link holds only the program's text, sealed
 * (Session.programShortLink), the long link carries it (Session.programLink; both are a link labelled a BASIC
 * program, js/media/link.js). "More ways to share" then offers "Copy as text" (the listing as plain text, a [code] block or a ``` block, then
 * the link: js/share-text.js programText), "Download
 * .bas" and the long link. A program that can't be shared as text (over load_basic's limit, or bytes that don't type
 * back the same) says so in the card, with the switch back, and Copy stays dark.
 * In program mode, under Copy (as the moment's picture switch is), "Where it's from (optional)" (at most 80 characters, $20-$7E: "Use plain letters,
 * digits and punctuation." otherwise, and Copy stays dark) and "Open it as a type-in (typed in line by line)"
 * (js/typein-share.js): the program link carries them (the source as its credit, a type-in as lines typed into BASIC).
 */
import { profiles } from '../machines/profiles.js';
import { LINK_CUT_RISK, LINK_CUT_RISK_TEXT } from '../media/link.js';
import { buildUrl } from '../config.js';
import { romLines, shortRomNote, SHORT_ROM_TEXT, forumText, programText, TEXT_FORMATS, fileSizeText } from '../share-text.js';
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
const pref = (k, ok, dflt) => { try { const v = localStorage.getItem(k); return ok(v) ? v : dflt; } catch (e) { return dflt; } };
const setPref = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* no storage: for this visit */ } };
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
const tokens = () => { try { return JSON.parse(localStorage.getItem(TOKENS) || '{}') || {}; } catch (e) { return {}; } };
const keepToken = (id, token) => { try { const t = tokens(); if (token) t[id] = token; else delete t[id]; localStorage.setItem(TOKENS, JSON.stringify(t)); } catch (e) { /* no storage: no Delete later */ } };

export function setupShare(page, { linkStore }) {
  const { session } = page;
  const view = $('share');
  let started = false;   // the visit has started (ready()): until then there is no machine to capture
  let captured = null;   // { file: { name, bytes } | null, card: the share card's PNG bytes, cardName, link | null, base: file name without extension, ... }
  let programMode = false;   // sharing the BASIC program's text instead of the moment (the program card's switch)
  let programRelinks = 0;    // (each change to the program's source or type-in makes its link again: the last one wins)
  let postcardMode = false;  // sending the chat with LIZA as a postcard instead of the moment (the postcard card's switch)
  let sourceMode = false;    // sharing the Assembler's source (its Share…) instead of the moment

  // ---------------- the view (#share) ----------------
  const isOpen = () => location.hash === '#share';
  function show() {
    const open = isOpen();
    document.body.classList.toggle('share-open', open);
    showView(view, open);
    // opened by address (play/#share) the page is still starting: the view shows, and ready() captures once there is a machine
    if (open && !captured && started) capture().catch((e) => page.status(e.message, true));
    if (open && captured) $('shareWhen').textContent = whenText(captured);   // the time said again, now (a WYRMFIRE moment keeps its credit)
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
  // where Save picture and Save clip sit (beside Copy on a desktop, under "More ways to share" on a phone and a short
  // landscape screen), and where the view starts (--share-top: a short landscape screen's two columns fill the rest)
  const SHORT_LANDSCAPE = matchMedia('(orientation: landscape) and (max-height: 420px)'), DESKTOP = matchMedia('(min-width: 861px)');
  function place() {
    const beside = DESKTOP.matches && !SHORT_LANDSCAPE.matches, to = beside ? $('shareSaveBeside') : $('shareSaveMore');
    const at = beside ? null : $('btnShareDownload');
    // each control moves WITH its reason (the .why span beside it), so a reason is never left under a bar its button
    // has left. The reason is a sibling of the button, not a wrapper: an insert point -- btnShareDownload -- has to be
    // a sibling of what is inserted, and a wrapper would also put the button out of reach of place()'s own lookup.
    for (const ids of [['btnShareShot', 'shareShotWhy'], ['btnShareClip', 'clipLength', 'shareClipWhy']]) {
      for (const id of ids) to.insertBefore($(id), at);
    }
    fitCaption();
    if (isOpen()) view.style.setProperty('--share-top', `${Math.max(0, Math.round(view.getBoundingClientRect().top + window.scrollY))}px`);
  }
  for (const q of [SHORT_LANDSCAPE, DESKTOP]) q.addEventListener('change', place);
  window.addEventListener('resize', place);
  // the stage says the moment's age here; a WYRMFIRE moment says its level's credit instead (whenText), so the refresh
  // must go through whenText on both sides rather than writing capturedAgo itself
  setInterval(() => { if (captured && isOpen()) $('shareWhen').textContent = whenText(captured); }, AGO_MS);
  $('shareBack').onclick = (e) => { e.preventDefault(); page.closeView(); };
  $('btnShare').onclick = async () => {
    try { await capture(); } catch (e) { page.status(e.message, true); return; }
    page.openView('#share');
  };

  // a closed disclosure's body is `hidden` for real (not only folded by <details>), so a reading mode and assistive
  // technology see what the screen shows
  for (const d of view.querySelectorAll('details.disc')) {
    const body = d.querySelector(':scope > :not(summary)');
    d.addEventListener('toggle', () => { body.hidden = !d.open; });
  }

  let fallbackWhy = ''; // a tap that tried the short link and fell back to the long one: why, said under the button
  // the snapshot's clarity copy (fixed wording): what a link opens, and that later changes are not in it. One function,
  // so capture() and the mode switch cannot say it differently.
  const snapshotNote = (machine) => `Opens a copy of this ${machine} exactly as it is now: the screen, the program and everything in memory, including anything you typed. Changes you make later aren't in it.`;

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
    programMode = false; postcardMode = false; sourceMode = false;
    const dl = $('btnShareDownload');
    dl.disabled = !file;
    dl.textContent = file ? `Download snapshot (${(file.bytes.length / 1024).toFixed(0)} KB)` : 'Download snapshot';
    const pic = $('sharePicture');
    pic.width = c.width; pic.height = c.height;
    pic.getContext('2d').drawImage(c, 0, 0);
    setPicture('');
    $('shareWhen').textContent = whenText(captured);
    $('shareLink').value = link;
    short = null; fallbackWhy = '';
    $('shortMade').hidden = true; $('shareShort').value = ''; $('sharePreview').disabled = false;
    syncProgram();    // (the program card, and the moment's heading and picture; it calls syncLongNote, then syncPrimary)
    // "Share your program file…": only when this machine's last load was the person's own file, still in place
    $('btnShareFile').hidden = !session.fileShares.shareable(m);
    // one line under the picture, what the link does; then, only as needed, what the person opening it needs
    const rom = $('shareRom'), extra = $('shareExtra');
    // the ROM line: the full sentence, and its one line for a short landscape screen (play/index.html shows one)
    const romLine = (full, brief) => { $('shareRomFull').textContent = full; $('shareRomBrief').textContent = brief; if (full) rom.title = full; else rom.removeAttribute('title'); };
    romLine('', ''); extra.textContent = '';
    const note = (text) => { const p = document.createElement('p'); p.textContent = text; extra.append(p); };
    if (refusal) {
      // nothing to encode: the reason is said ONCE, inline under Copy (syncPrimary's #primaryWhy, in the guardrail's
      // own words), and Copy stays dark. #shareNote is syncPrimary's, and holds nothing here.
      $('shortTerms').hidden = true; $('previewSwitch').hidden = true;
      syncEmbed(m.id);
      return;
    }
    if (!file) {
      note('They need their own NitrOS-9 DriveWire image in their library: the link boots NitrOS-9 on the CoCo 3 from it, and holds no part of yours.');
      syncEmbed(m.id);
      return;
    }
    // (the line under the picture is syncPrimary's: called just above through syncLongNote, it sets the snapshot's
    // clarity copy, or, for an untouched bundled program, the program-page note. One owner, so the two cannot differ.)
    // with ROMs or a cartridge in use, one line: the link holds none of them (Session.shareFile takes every byte out) and
    // whoever opens it needs their own ROMs, named by the machine and not by the slots, and the same cartridge, named as
    // the Library names it; one sentence in normal text, never the orange of a warning
    const needed = romLines(name, file.needs, session.cartridgeName());
    if (needed) romLine(needed.full, needed.brief);
    else romLine('Runs without ROMs, so it opens for anyone.', 'Runs without ROMs.');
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
    $('forumGifHint').hidden = off;   // (the forum disclosure's "Attach the GIF from Save GIF": not while there is none)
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
    $('shortMade').hidden = true; $('shareShort').value = ''; $('sharePreview').disabled = false;
    const dl = $('btnShareDownload');
    dl.disabled = true; dl.textContent = 'Download snapshot';
    why('shareDownloadWhy', WYRMFIRE_TEXT.snapshots);
    const pic = $('sharePicture');
    pic.width = c.width; pic.height = c.height;
    // the person's own WAD has no picture of its own (id Software's game data): the frame says so rather than showing
    // an empty dark rectangle under a caption that claims a captured picture
    setPicture(own ? WYRMFIRE_TEXT.userPicture : '');
    if (!own) pic.getContext('2d').drawImage(c, 0, 0);
    $('shareLink').value = link;
    $('shareWhen').textContent = whenText(captured);
    syncLongNote();   // (it calls syncPrimary(), which sets the primary's own note)
    const rom = $('shareRom'), extra = $('shareExtra');
    // (the ROM line's two spans are cleared, not the line: the next ordinary capture writes into them)
    $('shareRomFull').textContent = ''; $('shareRomBrief').textContent = ''; rom.removeAttribute('title');
    extra.textContent = '';
    setShots(own, WYRMFIRE_TEXT.userClips);
    syncEmbed(m.id);
  }

  // ---------------- the primary link: one link ----------------
  let short = null;     // { url, id, deleteToken } once made for this capture (its field and Delete under the button)
  const ALWAYS_LONG = 'cloadm.alwaysLongLinks';   // this browser: every tap copies the long link
  const alwaysLong = () => { try { return localStorage.getItem(ALWAYS_LONG) === '1'; } catch (e) { return false; } };
  const setAlwaysLong = (on) => { try { if (on) localStorage.setItem(ALWAYS_LONG, '1'); else localStorage.removeItem(ALWAYS_LONG); } catch (e) { /* no storage: for this visit */ } $('shareAlwaysLong').checked = on; };
  const MAKING = 'Making the short link…';
  // the caption's words before the machine's name: a moment's is always "This moment ·", with ROMs or without; a program
  // page's picture is the first lines LIST shows, and a postcard's is the chat it replays (source mode shows no prefix)
  const MOMENT_PREFIX = 'This moment ·', PROGRAM_PREFIX = "What they'll see first ·";
  const OFFLINE_LONG = "You're offline, so this is the long link: it works without any server.";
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
  // the long link's length when it is over LINK_CUT_RISK (some apps cut a link that long on the way), else 0: the short
  // link is the primary wherever one can be made; when the long link is what the tap gives (the person's "Always use
  // long links", or no short link to be had) the note says the risk, and what avoids it
  const cutRisk = () => { const n = ($('shareLink').value || '').length; return n > LINK_CUT_RISK ? n : 0; };
  // what the primary gives now, for this capture: 'program' (an untouched bundled program's page, nothing uploaded),
  // 'long' (the switch, or the short link can't be made), 'short' (made on the tap), or 'none' (nothing captured)
  function primaryMode() {
    if (!captured) return 'none';
    if (programMode) return !captured.programLink ? 'none' : alwaysLong() || fallbackWhy ? 'long' : shortWhy() ? 'long' : 'short';
    if (postcardMode) return !captured.postcard ? 'none' : alwaysLong() || fallbackWhy ? 'long' : shortWhy() ? 'long' : 'short';
    if (sourceMode) return !captured.source || !captured.source.link ? 'none' : alwaysLong() || fallbackWhy ? 'long' : shortWhy() ? 'long' : 'short';
    if (captured.untouched) return 'program';
    if (alwaysLong() || fallbackWhy) return 'long';
    return shortWhy() ? 'long' : 'short';
  }
  // Share…: the system sheet, the URL only, where the browser can share it (in an embed only if the frame allows
  // web-share); its URL is what a tap would copy (the program page, the short link once made, else the long link)
  const canNative = () => {
    const url = captured && captured.untouched && !programMode && !postcardMode && !sourceMode ? captured.untouched.page : short ? short.url : $('shareLink').value || 'https://cloadm.dev/play/';
    if (typeof navigator.share !== 'function' || !navigator.canShare?.({ url })) return false;
    return !document.body.classList.contains('embed') || document.featurePolicy?.allowsFeature?.('web-share') === true;
  };

  // the long link's own note under "More ways to share": what it holds, or, with the switch on, that taps use it
  function syncLongNote() {
    $('longNote').textContent = alwaysLong() ? 'Long link: nothing is uploaded.' : programMode || postcardMode || sourceMode ? '' : 'Holds the whole moment in the address; nothing is uploaded.';
    syncPrimary();
  }
  // One note per mode:
  //  - program-page mode: #shareNote (the line under the picture) holds the program-page note; #primaryNote, the
  //    primary's own second line, is empty, so the same thought is not said twice. The note's second sentence promises
  //    the snapshot link, so it comes only when such a link IS in the view: a moment's link exists (captured.link) and
  //    "More ways to share" offers it. Untouched, that is the long link — the moment's link — so it is promised.
  //  - snapshot mode: #shareNote keeps the snapshot's clarity copy (capture() sets it), and #primaryNote says the
  //    always-long note when that switch is what the tap gives.
  // The caption is a prefix plus the name, the prefix its own span so it is never the part that is ellipsised, and the
  // prefix is shown only in snapshot mode: "<program> · <machine>" in program-page mode, as the picture there is that
  // page. " · CLOADM" is gone from every mode (it was the first thing to give way, and the page is CLOADM everywhere).
  function syncPrimary() {
    const mode = primaryMode(), why = mode === 'long' && !alwaysLong() ? shortWhy() : null;
    $('sharePrefix').textContent = programMode || postcardMode ? PROGRAM_PREFIX : MOMENT_PREFIX;
    const native = canNative();
    // a guardrail that leaves nothing to copy at all (Session.shareFile refused the moment: capture() keeps the view
    // open with `refusal` set): Copy goes dark, and the reason is inline. Every guardrail today still leaves the
    // machine's own link (NitrOS-9's boots NitrOS-9 from the recipient's image), so this is the rule kept real.
    const nothingToCopy = !!captured && (programMode ? !captured.programLink : postcardMode ? !captured.postcard : sourceMode ? !captured.source || !captured.source.link : (!!captured.refusal || (!captured.link && !captured.untouched)));
    $('btnShareCopy').disabled = !captured || nothingToCopy;
    $('btnShareCopy').classList.toggle('primary', !native);
    $('btnShareNative').hidden = !native || !captured || nothingToCopy;
    $('btnShareNative').classList.toggle('primary', native);
    // a postcard says what it is on its buttons: "Copy postcard link" on a desktop; on a phone "Share postcard…", then
    // "Copy link"
    $('btnShareNative').textContent = postcardMode ? 'Share postcard…' : 'Share…';
    if (![MAKING, SHORT_ROM_TEXT.checking].includes($('btnShareCopy').textContent)) $('btnShareCopy').textContent = copyLabel();
    const program = mode === 'program' && captured.untouched;
    // the program-page note, said once, in the line under the picture. Its second sentence promises the moment's link,
    // and in this mode that link always exists: a program page is only the primary when nothing was refused, so
    // capture() built the long link (the moment's link, under "More ways to share") for it. Said unconditionally:
    // a "when a link is offered" branch would be dead code.
    if (sourceMode) {
      // source mode: what they get, said once; the caption names the source (no "What they'll see first" prefix)
      const src = captured.source;
      $('shareNote').textContent = SOURCE_TEXT.note;
      $('shareRom').hidden = true;
      $('primaryNote').textContent = mode === 'long' && alwaysLong() ? 'Long link: nothing is uploaded.' : '';
      $('sharePrefix').hidden = true;
      $('shareName').textContent = SOURCE_TEXT.caption(src.name, src.lines, src.cpu);
    } else if (postcardMode) {
      // postcard mode: what the link does and who can read it, said once under the picture; no ROM line (no ROMs needed)
      $('shareNote').textContent = POSTCARD_TEXT.note(captured.postcard.card.lines.length);
      $('shareRom').hidden = true;
      $('primaryNote').textContent = mode === 'long' && alwaysLong() ? 'Long link: nothing is uploaded.' : '';
      $('sharePrefix').hidden = false;
      $('shareName').textContent = 'LIZA';
    } else if (programMode) {
      // program mode: the card above Copy says what is shared; the moment's lines (its clarity copy, the ROM line) are not about it
      $('shareNote').textContent = '';
      $('shareRom').hidden = true;
      $('primaryNote').textContent = mode === 'long' && alwaysLong() ? 'Long link: nothing is uploaded.' : '';
      $('shareName').textContent = captured.programLink ? 'LIST' : captured.machine;
      fitCaption();
    } else if (program) {
      $('shareNote').textContent = `Opens ${captured.untouched.name} from the start, for anyone. The snapshot link below keeps this exact moment.`;
      // a program page never needs ROMs, and "for anyone" is said once (in the note above), not again in the ROM line
      $('shareRom').hidden = true;
      $('primaryNote').textContent = '';
      $('sharePrefix').hidden = true;
      $('shareName').textContent = `${captured.untouched.name} · ${captured.machine}`;
    } else if (captured && captured.wyrmfire) {
      // a WYRMFIRE moment: its link starts the game from the start with the Freedoom level, so it is said the way a
      // program page's is. No short link (Session.shortLinkRefusal refuses 'userdata', and this moment has no snapshot
      // file for any other), so #primaryNote is empty and the switch is hidden by mode !== 'short' below.
      $('shareNote').textContent = WYRM_TEXT.share;
      $('primaryNote').textContent = '';
      $('sharePrefix').hidden = true;
      $('shareName').textContent = `WYRMFIRE · ${captured.machine}`;
    } else {
      // the line under the picture, one owner for every capture: a refusal says nothing there (its reason is the
      // inline #primaryWhy, said once); NitrOS-9 says its own sentence; a file says the snapshot's clarity copy
      $('shareNote').textContent = !captured ? '' : captured.refusal ? '' : captured.file ? snapshotNote(captured.machine) : `The link starts NitrOS-9 fresh on the ${captured.machine}; it can't hold this exact moment.`;
      $('primaryNote').textContent = mode === 'long' && alwaysLong() ? 'Long link: nothing is uploaded.' : '';
      $('sharePrefix').hidden = false;
      $('shareRom').hidden = false;
      $('shareName').textContent = captured ? captured.machine : '';
    }
    // a tap that fell back (fallbackWhy) has already made the choice, even though primaryMode said 'short' before it;
    // the reason it fell back is what the person needs to see, not the state before the tap
    // A WYRMFIRE moment says NOTHING here, because a moment shared like a program page (its ?start= link) shows no
    // reason: the Session's refusal still guards the short link (Session.shortLinkRefusal, 'userdata' and all), but
    // what it would say is wrong on screen -- "not with a cartridge plugged in" names a cartridge nobody plugged in
    // (it is WYRMFIRE's own disk controller), and the own-WAD sentence explains a choice this view never offers.
    // (the stage's program mode says its own reason in #programWhy; a WYRMFIRE moment is never in program mode --
    // captureWyrmfire returns before any program text exists -- so the two rules cannot both apply.)
    // A moment on the person's own ROMs or a cartridge: its short link is checked on the tap (Session.shortLinkFile), and
    // the note under the buttons says what whoever opens it needs -- and, once the check has passed, that it holds none of
    // them. A check that found code mixed in gives the long link, said in the same neutral note, never in orange.
    const code = session.romCodeIn();
    // (a moment on the built-in firmware whose short link refers to an image after all, a copy a program loaded: the same)
    const romMoment = !programMode && !postcardMode && !sourceMode && !!captured && !captured.wyrmfire && !captured.refusal && !!captured.file
      && (code === 'roms' || code === 'cartridge' || !!(short && short.checked && short.needs && short.needs.length));
    const mixed = fallbackWhy === SHORT_ROM_TEXT.mixed;
    if (romMoment && mixed) $('primaryNote').textContent = SHORT_ROM_TEXT.mixed;
    else if (romMoment && mode === 'short' && !fallbackWhy) {
      // (named by whose images they are: a copy of another machine's ROM names that machine too)
      const needs = short && short.checked ? short.needs : captured.file.needs, who = session.shareNeedsNames(needs);
      $('primaryNote').textContent = shortRomNote(who.machine, needs, who.cartridge, !!(short && short.checked)) || '';
    }
    // the need said once: while the note names it, the ROM line (which says it too) gives way; it stays where no note
    // names the need (the long link, its fallbacks)
    if (romMoment && /^Short link[.,] /.test($('primaryNote').textContent)) $('shareRom').hidden = true;
    $('primaryWhy').textContent = captured && captured.wyrmfire ? ''
      : mixed ? ''
      : sourceMode ? (captured.source && captured.source.refusal) || fallbackWhy || (why === 'offline' ? OFFLINE_LONG : why || '')
      : programMode || postcardMode ? fallbackWhy || (why === 'offline' ? OFFLINE_LONG : '')
      : captured && captured.refusal ? captured.refusal : fallbackWhy || (nothingToCopy ? 'This moment can\'t be put in a link.' : why === 'offline' ? OFFLINE_LONG : why && why !== 'Not for this moment.' ? why : '');
    // the long link given, over LINK_CUT_RISK: the note says some apps cut it, and (where one can be made) that the short
    // link avoids it
    if (mode === 'long' && cutRisk() && !mixed) {
      const note = $('primaryNote').textContent;
      $('primaryNote').textContent = `${note ? `${note} ` : ''}${LINK_CUT_RISK_TEXT(cutRisk(), alwaysLong() && !shortWhy())}`;
    }
    $('shortTerms').hidden = mode !== 'short' || !!fallbackWhy;
    $('previewSwitch').hidden = mode !== 'short' || !!fallbackWhy;
    syncMore();
    syncForum();
  }
  // "More ways to share" gains "Link to <program> from the start" when a bundled program that HAS been played is on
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
    const f = $(fieldId), side = $('shareSide'), own = getComputedStyle(side).display !== 'contents';
    const b = f.getBoundingClientRect(), top = own ? side.getBoundingClientRect().top : 0, bottom = own ? Math.min(side.getBoundingClientRect().bottom, innerHeight) : innerHeight;
    // scrolled only when it is not already wholly on screen, and then to the middle: a toast at the foot stays clear of it
    if (b.top < top || b.bottom > bottom) f.scrollIntoView({ block: 'center' });
    f.focus({ preventScroll: true });
  }
  function openLongField() {
    const d = $('shareMore'), body = d.querySelector(':scope > :not(summary)');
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
      $('shortMade').hidden = false;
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
    const url = captured && captured.untouched && !programMode && !postcardMode && !sourceMode ? captured.untouched.page : short ? short.url : $('shareLink').value;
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
    $('shortMade').hidden = true; $('shareShort').value = ''; $('sharePreview').disabled = false;
    syncPrimary();
    syncForum();
    page.toast('Short link deleted', { details: 'Copies already cached on the way may still open for up to a day.' });
  };
  window.addEventListener('online', syncPrimary);
  window.addEventListener('offline', syncPrimary);
  // the long link's own Copy, and "Always use long links"
  $('btnShareCopyLong').onclick = async () => {
    const ok = await copyText($('shareLink').value, $('btnShareCopyLong'), 'shareLink');
    page.toast(ok ? 'Long link copied' : 'Press Ctrl+C to copy the link');
  };
  // the switch and what each tap gives change together: both notes are re-said at once, not only on the next capture
  $('shareAlwaysLong').onchange = () => { setAlwaysLong($('shareAlwaysLong').checked); syncLongNote(); };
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
  const clipLabel = () => { clipBtn.textContent = 'Save clip'; clipBtn.title = `Save ${clipSeconds()}-second clip (${kind.label})`; };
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
  const gifLabel = () => { gifBtn.textContent = 'Save GIF'; gifBtn.title = `Save ${GIF_SECONDS}-second GIF`; };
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
        frames.push({ width: f.width, height: f.height, data: Uint8Array.from(f.data), table: Uint32Array.from(f.table) });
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
  // ---------------- share your program ----------------
  // In program mode the caption's name is "LIST", which is never cut: where the prefix and it don't both fit (a short
  // landscape screen's narrow column), the prefix gives way, as a program page's caption has none. Measured on the laid
  // out caption, so it is decided again whenever the layout can change (place(): a resize, the view opening).
  function fitCaption() {
    if (!programMode || !captured || !captured.programLink) return;
    const prefix = $('sharePrefix'), name = $('shareName');
    prefix.hidden = false;
    if (name.scrollWidth > name.clientWidth + 0.5) prefix.hidden = true;
  }
  // The program card (only with a BASIC program in memory) and what program mode changes: the heading, the picture
  // (the first lines LIST shows, in the machine's font), the long link's field, and "More ways to share". One owner for
  // all of it, so a capture and the switch cannot leave the screen half in one mode.
  function syncProgram() {
    const p = captured && captured.program, on = !!p && programMode;
    $('programCard').hidden = !p;
    $('programTypeInSet').hidden = !on || !!p.refusal;
    if (p) {
      $('programLines').textContent = `${p.lines} line${p.lines === 1 ? '' : 's'}`;
      $('btnProgramMode').textContent = on ? 'Share the whole moment instead' : 'Share the program instead';
      $('programWhy').textContent = on && p.refusal ? p.refusal : '';
    }
    view.classList.toggle('program-mode', on);
    // the postcard card (only with a chat with LIZA to send), and postcard mode
    const pc = captured && captured.postcard, pon = !!pc && postcardMode;
    $('postcardCard').hidden = !pc || on || sourceMode;
    // the source card (only when the Assembler's Share… opened this screen), and source mode
    const sc = captured && captured.source, son = !!sc && sourceMode;
    $('sourceCard').hidden = !sc;
    if (sc) {
      $('sourceLines').textContent = `${sc.lines} line${sc.lines === 1 ? '' : 's'}`;
      $('btnSourceMode').textContent = son ? 'Share the whole moment instead' : 'Share the source instead';
    }
    view.classList.toggle('source-mode', son);
    if (pc) {
      const n = pc.card.lines.length;
      $('postcardLines').textContent = `${n} line${n === 1 ? '' : 's'}`;
      $('btnPostcardMode').textContent = pon ? 'Share the whole moment instead' : 'Send it as a postcard instead';
    }
    $('postcardTrim').textContent = pon && pc.card.trimmed ? POSTCARD_TEXT.trimmed(pc.card.from) : '';
    $('postcardTrim').hidden = !(pon && pc.card.trimmed);
    view.classList.toggle('postcard-mode', pon);
    $('shareHeading').textContent = son ? SOURCE_TEXT.heading : pon ? 'Send a postcard from LIZA' : on ? 'Share your program' : 'Share this moment';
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
    syncLongNote();
  }
  // the source card's switch: the source instead of the moment, and back
  $('btnSourceMode').onclick = () => {
    if (!captured || !captured.source) return;
    sourceMode = !sourceMode; programMode = false; postcardMode = false;
    short = null; fallbackWhy = '';
    $('shortMade').hidden = true; $('shareShort').value = ''; $('sharePreview').disabled = false;
    syncProgram();
  };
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
  // the postcard card's switch: the chat's lines instead of the moment, and back
  $('btnPostcardMode').onclick = () => setPostcardMode(!postcardMode);
  function setPostcardMode(on) {
    if (!captured || !captured.postcard) return;
    postcardMode = on; programMode = false; sourceMode = false;
    short = null; fallbackWhy = '';
    $('shortMade').hidden = true; $('shareShort').value = ''; $('sharePreview').disabled = false;
    syncProgram();
  }
  // the Copy button's words: a postcard's say so ("Copy link" beside a phone's "Share postcard…")
  const copyLabel = () => (postcardMode && captured && captured.postcard ? (canNative() ? 'Copy link' : 'Copy postcard link') : 'Copy link');
  $('btnProgramMode').onclick = () => {
    if (!captured || !captured.program) return;
    programMode = !programMode; postcardMode = false; sourceMode = false;
    // a link made in the other mode is not this one's: the made field goes, and the next tap makes this mode's
    short = null; fallbackWhy = '';
    $('shortMade').hidden = true; $('shareShort').value = ''; $('sharePreview').disabled = false;
    syncProgram();
  };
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
    $('shortMade').hidden = true; $('shareShort').value = '';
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
    $('fileShareNote').textContent = fileLink.tooBig ? '' : FILE_TEXT.note(fileLink.chars);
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
      if (captured && captured.postcard) setPostcardMode(true);
      page.openView('#share');
    },
    // "Save program as .CAS/.WAV" (the command box): the Share screen in program mode, "More ways to share" open at
    // the tape's name
    async openProgramTape() {
      try { await capture(); } catch (e) { page.status(e.message, true); return; }
      if (captured && captured.program) { programMode = true; postcardMode = false; sourceMode = false; syncProgram(); }
      page.openView('#share');
      if (captured && captured.program && captured.program.tape) { openLongField(); $('programTapeName').focus(); $('programTapeName').select(); }
    },
    // the Assembler's Share… (js/ui/assembler-panel.js): the Share screen in source mode for this source and its build
    async openSource(info) {
      try { await capture(); } catch (e) { page.status(e.message, true); return; }
      captured.source = await sourceOf(info);
      sourceMode = true; programMode = false; postcardMode = false;
      syncProgram();
      page.openView('#share');
    },
    // the visit has started (main.js): a page opened at #share captures its moment now
    ready() { started = true; if (isOpen() && !captured) show(); },
  };
  return api;
}
