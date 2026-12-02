/*
 * The cassette card under the screen (play/index.html #tapeCard): one card for the deck, empty or with a tape in.
 * Empty: "Cassette", "Empty", [Load a tape…] (Open…'s loader, tapes only: it loads and starts the first program),
 * the line saying so, and [Insert only (I'll type CLOAD)…] (into the deck, for typing CLOAD or CLOADM yourself), then
 * Record. A tape in: its name, what the deck is doing in the one vocabulary the tape bar shares (Session tapeSays:
 * "In the deck", "Waiting for Run · 3 blocks" while a link's tape waits for Run (Session.tapeHeld: the motor reads off), "Loading · block 2 of 3", "Loaded and started", "At the end · block 3 of 3"), the progress stripe in
 * the VDG colours, and [Load] ([Load again] once it is loaded and started) [Rewind] [Eject] [Save .WAV]; Rewind, Eject
 * and Save .WAV are hidden, not disabled, with no tape. A read error (BASIC's ?IO ERROR as the motor stops) is a row
 * of its own with [Rewind and try again]. "Deck details" folds the block, counter and motor, Fast tape loading (the
 * Media tab's own setting, the same checkbox twice), Tape sound and how BASIC's S and F read.
 *
 * The card's deck picture (aria-hidden) is the one that moves: its reels turn only while the tape really moves (the
 * play position changed since the last look), never at the end of the tape or with the motor on and the tape still.
 *
 * The tape HUD: the card is below the screen, often out of view, so while a tape plays (and for HUD_HOLD_MS after
 * it is inserted, stops or ends) a compact line on the screen's border says what it is doing: the name, the deck's
 * words, the progress; with the Tape sound switch and "Deck", which brings the card into view. It lies under the
 * picture's text area (or above it), never on it, and is not shown where there is no such place: placeHud. A
 * polite live region says once when a tape starts playing (its first moving frame) and once when it ends; nothing while
 * a link's tape waits for Run (Session.tapeHeld: "Waiting for Run · 3 blocks", the hollow glyph, the bar at 0).
 *
 * Tape sound (js/host/tape-sound.js): the tape heard as a recorder's speaker plays it, on the page's side. On by
 * default, remembered (tapeSound), in the HUD, the card's details and the Media tab.
 */
import { $, put, putStyle, putClass } from './page.js';
import { tapeSays } from '../session.js';

const pad3 = (n) => String(Math.max(0, Math.floor(n)) % 1000).padStart(3, '0');
const POLL_MS = 250;
const HUD_HOLD_MS = 5000;   // the HUD stays this long after a tape goes in, stops or ends

export function setupTapePanel(page) {
  const { session, audio } = page;
  const card = $('tapeCard'), hud = $('tapeHud');
  let lastPos = null, hudUntil = 0, wasMotor = false, hudTape = null, afterHold = false;
  let speed = { at: performance.now(), frame: 0, x: 0 };

  // S and F: BASIC's own report in the top-left corner of its text screen while the motor runs ("S" searching, "F name"
  // found); '' when the screen doesn't show one (another program, a graphics mode)
  function basicSays() {
    const top = (session.screenText()[0] || '');
    return /^S(\s|$)/.test(top) ? 'S' : /^F\s/.test(top) ? 'F' : '';
  }

  // The HUD where it can be seen and covers none of the picture's text: in the band between the text and the bottom
  // of what shows of the screen (the tube, or the wrapper alone in the browser's Fullscreen, cut to the viewport), else
  // in the band above the text, compact if it has to be. It must be on top where it lies (nothing else, such as touch
  // keys laid over the tube, covers it). With no such place (the phone chat shows the text edge to edge) it is not
  // shown: the cassette card still says it all. -> whether it was placed
  let placedFor = '';
  // the deck's words as tapeSays gives them (fullSays), and whether they are a held link's tape's (heldNow): where the
  // HUD can't hold them whole (a phone on its side), those drop their count ("Waiting for Run"); the title keeps them
  let fullSays = '', heldNow = false, heldShort = '', shortened = false;
  function placeHud() {
    const wrap = $('screenWrap'), cv = $('screen'), w = wrap.getBoundingClientRect(), c = cv.getBoundingClientRect();
    // nothing it depends on changed (the boxes, the text area, the HUD's text, Fullscreen): left as it is, no writes
    const key = [w.left, w.top, w.width, w.height, c.left, c.top, c.width, c.height, wrap.parentElement.getBoundingClientRect().height, cv.dataset.active,
      innerWidth, innerHeight, !!document.fullscreenElement, $('hudName').textContent, fullSays].join();
    if (key === placedFor) return !hud.classList.contains('noroom');
    placedFor = key;
    putClass(hud, 'noroom', false);
    if (!c.width || !w.width) { hud.classList.add('noroom'); return false; }
    const f = (cv.dataset.active || '0,0,1,1').split(',').map(Number);
    const textTop = c.top + f[1] * c.height, textBottom = c.top + f[3] * c.height;
    const shown = document.fullscreenElement === wrap ? w : wrap.parentElement.getBoundingClientRect();
    const top = Math.max(shown.top, 0), bottom = Math.min(shown.bottom, innerHeight);
    const bands = [[textBottom + 2, bottom - 2], [top + 2, textTop - 2]];
    const name = $('hudName'), state = $('hudState');
    // (the held words clipped: past the state's own box, or the HUD past its max-width)
    const clipped = () => state.scrollWidth > state.clientWidth + 1 || hud.scrollWidth > hud.clientWidth + 1
      || state.getBoundingClientRect().right > hud.getBoundingClientRect().right - 1;
    // on top at its centre and near both ends (elementFromPoint: null outside the viewport)
    const onTop = () => {
      const r = hud.getBoundingClientRect(), y = r.top + r.height / 2;
      return [r.left + 6, r.left + r.width / 2, r.right - 6].every((x) => { const e = document.elementFromPoint(x, y); return !!e && hud.contains(e); });
    };
    for (const compact of [false, true]) {
      putClass(hud, 'compact', compact);
      // measured from the left edge (an absolute box shrinks to the room right of where it was left)
      putStyle(hud, 'left', '0px');
      putStyle(hud, 'max-width', `${Math.max(120, Math.round(c.width - 12))}px`);
      // the progress bar gives way to the name where the two don't both fit
      putClass(hud, 'nobar', false);
      // (each try with the whole words first: a held tape's drop their count only where they would be cut)
      shortened = false;
      put(state, 'textContent', fullSays);
      if (name.scrollWidth > name.clientWidth) putClass(hud, 'nobar', true);
      if (heldNow && clipped()) { shortened = true; put(state, 'textContent', heldShort); }
      const h = hud.offsetHeight, x = c.left + (c.width - hud.offsetWidth) / 2;
      for (const [a, b] of bands) {
        if (b - a < h) continue;
        putStyle(hud, 'left', `${Math.round(x - w.left)}px`);
        putStyle(hud, 'top', `${Math.round((a + b - h) / 2 - w.top)}px`);
        if (onTop()) return true;
      }
    }
    putClass(hud, 'noroom', true);
    return false;
  }

  // one polite announcement when a tape starts and when it ends (the HUD's own text changes four times a second)
  let said = '';
  const announce = (key, text) => { if (key !== said) { said = key; $('hudSay').textContent = text; } };

  function updateHud(st, moving, held, paused) {
    const now = performance.now();
    if (!st) { put(hud, 'hidden', true); wasMotor = false; hudTape = null; afterHold = false; said = ''; return; }
    // a tape going in (dropped, opened, from a link) shows the HUD for a moment, before (or without) the motor
    if (session.personMachine.deck.tape !== hudTape) { hudTape = session.personMachine.deck.tape; hudUntil = now + HUD_HOLD_MS; afterHold = false; }
    // the HUD shows while the tape plays and HUD_HOLD_MS after it stops or ends (or goes in: hudUntil); at the end
    // of the tape it goes even with the motor still on (BASIC may leave it on)
    // (a link's tape waiting for Run, Session.tapeHeld: the held machine's motor may be on, but nothing plays and
    // nothing is announced until Run)
    // (and the machine paused -- the page's Pause, or stopped in the Debugger -- with the motor on mid-tape: the
    // same still HUD, "Paused · block 1 of 26", shown while it lasts)
    const pausedOn = paused && !held && st.motor && !st.error && st.started == null && st.progress < 1;
    const running = st.motor && st.progress < 1 && !held && !pausedOn;
    if (running || (wasMotor && !running)) hudUntil = now + HUD_HOLD_MS;
    wasMotor = running;
    const show = running || held || pausedOn || now < hudUntil;
    // "playing" once, at the first frame the tape moves (a motor on with the tape still -- a held link's machine, a
    // paused one -- plays nothing); after a link's hold, a tape Run fast-loads and starts without moving says it too
    if (held) afterHold = true;
    if ((running && moving) || (afterHold && !held && st.started != null)) { afterHold = false; announce(`play:${st.name}`, `Tape ${st.name} playing`); }
    else if (st.progress >= 1) announce(`end:${st.name}`, `End of tape ${st.name}`);
    if (!show) { put(hud, 'hidden', true); return; }
    const state = held ? 'held' : pausedOn ? 'paused' : st.error ? 'error' : st.progress >= 1 ? 'end' : moving ? 'playing' : st.motor ? 'waiting' : st.block ? 'stopped' : 'ready';
    put(hud.dataset, 'state', state);
    // the deck's own words (tapeSays); BASIC's S and F are on its screen, and named in the title
    const says = running && !st.error ? basicSays() : '';
    put($('hudName'), 'textContent', st.name);
    fullSays = tapeSays(st, { held, paused }); heldNow = held; heldShort = held ? tapeSays(st, { held, short: true }) : '';
    // (the whole words, or the short ones where placeHud found a compact held HUD can't hold them)
    put($('hudState'), 'textContent', held && shortened ? heldShort : fullSays);
    putStyle($('hudBar'), 'width', `${(held ? 0 : st.progress * 100).toFixed(1)}%`);
    put(hud, 'title', `${st.name}: ${fullSays}${says === 'S' ? ' (S: BASIC is searching for the file)' : says === 'F' ? ' (F: BASIC found the file)' : ''}`);
    if ($('btnHudSound').getAttribute('aria-pressed') !== String(audio.tapeSound)) $('btnHudSound').setAttribute('aria-pressed', String(audio.tapeSound));
    put(hud, 'hidden', false);
    placeHud();
  }

  function update() {
    const m = session.personMachine;
    if (!m) return;
    const st = session.tapeStatus(), rec = session.tapeRecording;
    // moving: the play position changed since the last look (the motor alone says nothing: at the end of the tape,
    // or with the machine paused, it stays on and nothing turns)
    const pos = st ? `${m.deck.tape.idx}:${m.deck.tape.left}` : null;
    const moving = !!(st && st.playing && lastPos !== null && pos !== lastPos);
    lastPos = pos;
    const held = !!st && session.tapeHeld, paused = !!page.paused || session.paused;
    updateHud(st, moving, held, paused);
    if (card.hasAttribute('data-moving') !== moving) card.toggleAttribute('data-moving', moving);
    put(card.dataset, 'state', !st ? (rec ? 'recording' : 'empty') : st.error ? 'error' : st.started != null ? 'started' : st.progress >= 1 ? 'end' : st.motor && !held && !paused ? 'playing' : 'stopped');
    // measured speed: emulated frames per real second against the machine's own rate
    const now = performance.now();
    if (now - speed.at >= 1000) { speed = { at: now, frame: m.frameCount, x: (m.frameCount - speed.frame) / m.fps / ((now - speed.at) / 1000) }; }
    const says = !st && rec ? 'Recording to a new tape' : tapeSays(st, { held, paused });
    put($('tapeName'), 'hidden', !st);
    put($('tapeName'), 'textContent', st ? st.name : '');
    // a tape of several files: which one the deck has reached, under its name (one file: nothing)
    const fileLine = st && st.files > 1 ? `File ${Math.max(1, st.file)} of ${st.files}` : '';
    put($('tapeFile'), 'hidden', !fileLine);
    put($('tapeFile'), 'textContent', fileLine);
    // a read error is its own row, with the way out; the status line stands aside for it
    put($('tapeState'), 'hidden', !!(st && st.error));
    put($('tapeState'), 'textContent', says);
    put($('tapeErrorRow'), 'hidden', !(st && st.error));
    put($('tapeErrorText'), 'textContent', st && st.error ? says : '');
    put($('tapeEmpty'), 'hidden', !!st);
    put($('tapeBarBox'), 'hidden', !st);
    // Load: what Open… would do with this tape, offered where a load can run it (Session.tapeOffer); once it is
    // loaded and started, Load again
    put($('btnTapeLoad'), 'hidden', !st || session.tapeOffer !== 'load');
    put($('btnTapeLoad'), 'textContent', st && st.started != null ? 'Load again' : 'Load');
    put($('btnRewind'), 'hidden', !st);
    put($('btnEjectTape'), 'hidden', !st);
    // Save .WAV: the tape in the deck, or the last recording when there is no tape
    put($('btnTapeWav'), 'hidden', !st && !(page.tape && page.tape.recorded()));
    put($('btnTapeWav'), 'textContent', st ? 'Save .WAV' : 'Save last recording (.WAV)');
    put($('tapeCounter'), 'textContent', st ? `${st.files > 1 ? `File ${Math.max(1, st.file)} of ${st.files} · ` : ''}Block ${st.block} of ${st.blocks} · Counter ${pad3(st.seconds)} · Motor ${st.motor && !held ? 'on' : 'off'}` : rec ? `Motor ${m.deck.motor ? 'on' : 'off'}` : '');
    put($('tapeSpeed'), 'textContent', !st || !st.playing ? '' : st.realSpeed ? 'Real speed' : `Fast-forward ×${Math.max(1, Math.round(speed.x))}`);
    if (!st) return;
    // one write per change (play/index.html derives the width and the stripe from it)
    putStyle($('tapeBar'), '--p', st.progress.toFixed(3));
  }

  // Tape sound: one setting, in the HUD, the card's details and the Media tab, remembered
  const setTapeSound = (on, remember = true) => {
    audio.tapeSound = on;
    $('chkTapeSound').checked = on;
    $('chkDeckTapeSound').checked = on;
    $('btnHudSound').setAttribute('aria-pressed', String(on));
    if (remember) session.store.set('tapeSound', on ? '1' : '0');
  };
  setTapeSound(session.store.get('tapeSound') !== '0', false);
  $('chkTapeSound').onchange = $('chkDeckTapeSound').onchange = (e) => { setTapeSound(e.target.checked); if (e.target.checked) audio.start(); };
  $('btnHudSound').onclick = () => { setTapeSound(!audio.tapeSound); if (audio.tapeSound) audio.start(); page.focus(); };
  // Fast tape loading: one setting (the Media tab's checkbox, session.fastTape), shown twice; the card's is the Media
  // tab's, turned by it and turning it
  const fast = $('chkFastTape'), deckFast = $('chkDeckFastTape');
  const syncFast = () => { if (deckFast.checked !== fast.checked) deckFast.checked = fast.checked; };
  fast.addEventListener('change', syncFast);
  deckFast.onchange = () => { fast.checked = deckFast.checked; fast.dispatchEvent(new Event('change')); update(); };
  syncFast();
  // "Deck" in the HUD: the cassette card brought into view (on a phone: its sheet, opened, js/ui/phone-sheets.js)
  $('btnHudDeck').onclick = () => {
    update();
    if (card.closest('dialog.sheet')) { page.sheets.open('sheetTape', $('btnHudDeck')); return; }
    card.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const to = [$('btnTapeLoad'), $('btnRewind'), $('btnTape')].find((b) => b.checkVisibility());
    if (to) to.focus({ preventScroll: true });
  };
  // placed again as soon as the screen changes size (a window resize, Fullscreen, the chat), not at the next update:
  // the canvas is refitted after the window, and a HUD left where it was would lie on the grown picture's text
  const replace = () => { if (!hud.hidden) placeHud(); };
  new ResizeObserver(replace).observe($('screen'));
  new ResizeObserver(replace).observe($('screenWrap'));
  window.addEventListener('resize', replace);

  // Load: the deck's tape opened as Open… opens it (page.loadDeckTape); the sheet closes so the start is seen
  $('btnTapeLoad').onclick = () => { page.loadDeckTape(); update(); };
  $('btnTapeRetry').onclick = () => { session.rewindTape(); page.status('Tape rewound: type CLOAD (or CLOADM) again'); update(); page.focus(); };
  session.on((ev) => {
    if (ev === 'machine' || ev === 'loaded' || ev === 'tape') update();
  });
  setInterval(update, POLL_MS);
  return { update };
}
