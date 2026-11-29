/*
 * The on-screen panel: phones and tablets can't type otherwise. Three modes, chosen with the switch
 * Keys · Arrows · Joystick (a group named Controls; the stored values and ?touch= are keys, pad and joystick):
 *
 * Keys: in landscape on a phone it is the design's split thumb keyboard, the screen between its halves with
 * BREAK, CLEAR, the switch and Menu under it; in portrait (or on a larger touch screen) a ten-column keyboard
 * under the screen. Upright, the screen takes what the panel leaves. Keys go to the machine through HostInput.touch (the KeyQueue holds each press long enough
 * for the machine to see it; the no-ROM stub gets the character). SHIFT is sticky: it shifts the next key.
 *
 * Arrows and Joystick are one layout, the pad: a D-pad left, ENTER, the running program's extra keys (Minesweeper's F)
 * and ABC between (ABC: the keyboard for one keypress, then the pad again; upright the whole keyboard, sideways the
 * split keyboard's halves), a round button right. The D-pad is one captured 8-way surface (thumbKeys: past a 20% dead
 * zone the nearest of eight directions; sliding changes it); its arms are its picture and its accessible buttons.
 * - Arrows: the D-pad holds the arrow keys, and the round button is SPACE.
 * - Joystick (offered where the machine has a free port and the program reads a joystick): the D-pad pushes the
 *   joystick all the way (0, 32 or 63: HostInput.touchDpad), or, as the other shape, an analogue stick (the base where
 *   the finger lands, the pads' own dead zone, full deflection at about 56 px); SPACE, ENTER and ABC between; the round
 *   button is FIRE, the joystick's button bit - on real hardware it shares its row line with the keyboard's leftmost
 *   column, so FIRE plus a key can read as a key, exactly as a stick's fire button does; on the CoCo 3 it also raises
 *   the GIME's keyboard interrupt (js/machines/cocopia.js, coco3.js). "Right joystick · D-pad ▾" sets the port, the
 *   shape and FIRE on the left, per program and machine.
 * The D-pad (or the stick) and the round button are separate pointers, each capturing its own, so both are held at once.
 * A program whose controls say `thumb` (WYRMFIRE) has its 8-way thumb stick in the D-pad's place instead, its two big
 * buttons (FIRE, USE) and its extra keys in labelled groups (STRAFE ◀ ▶, WEAPON 1 2 3); its switch is Keys · Arrows: the
 * game reads the keyboard. A bundled program opens in the mode it is played with (Session.programControls: 2048,
 * Minesweeper and WYRMFIRE on Arrows, LIZA on the keys; anything else on the keys).
 *
 * Shown by itself on touch screens (a coarse pointer, touch points without hover, or a first touch); the Input
 * tab's "On-screen keyboard" setting says Automatic, Always or Never, and Hide keys (in the Power sheet, js/ui/phone-sheets.js, or Menu sideways)
 * hides it for the visit (⌨, Show keys, bottom right, brings it back). The mode is remembered per program and machine
 * (touchMode.<id>.<program>, or touchMode.<id>), and ?touch= sets it for the visit (js/config.js; never for an
 * embed, which has no panel of its own).
 */
import { touchJoystickOffered, touchJoystickPorts, STICK_RADIUS } from '../host/input.js';
import { $, ESC, markUndrawn } from './page.js';
import { MENU, fitMenu, moreBelow } from './menu.js';
import { SPLIT, FULL, PAD_KEYS, MODES, HOLD_MS, MOVE_PX, keyPress, programMode, thumbKeys, dirAxes, joySettings, joySummary, JOY_READS } from './touch-layout.js';

export function setupTouchKeys(page, { input }) {
  const { session } = page;
  const box = $('touchKeys');
  let shift = false, n = 0;
  // SHIFT keys armed (a finger on them) but not yet committed: a key that commits under them commits them first
  const shiftArmed = new Set();

  function key(label) {
    const t = label === '_' ? 'SPACE' : label;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tk' + (t.length > 2 ? ' wide' : '') + (t === 'SPACE' ? ' space' : '');
    b.textContent = t;
    // ← is the Dragon's and CoCo's backspace: the glyph stays, a small DEL under it says so, and its name starts with
    // that visible word (WCAG 2.5.3, label in name): "DEL (Backspace)"
    if (t === '←') {
      b.setAttribute('aria-label', 'DEL (Backspace)');
      b.replaceChildren(Object.assign(document.createElement('span'), { className: 'glyph', textContent: '←' }),
        Object.assign(document.createElement('span'), { className: 'del', textContent: 'DEL' }));
    }
    b.dataset.key = t;
    const id = `k${n++}`;
    // A finger that lands on a key ARMS it (it shows pressed); the key reaches the machine only when it COMMITS:
    // the finger lifts where it went down (a tap), or stays there for HOLD_MS (a hold, for games). A finger that
    // moves more than MOVE_PX first, or a touch the browser takes away (pointercancel: it scrolled), cancels it,
    // and the machine never sees the key -- a drag or a scroll that starts on the keyboard types nothing. Once
    // committed the key is held until the finger lifts, however it wobbles. SHIFT commits the same way (its
    // toggle), so a drag over it changes nothing either -- unless another key commits while it is armed (a chord:
    // SHIFT held, a key tapped), which commits SHIFT first.
    let armed = null;   // { pointerId, x, y, timer, committed }
    const commit = () => {
      clearTimeout(armed.timer);
      armed.committed = true;
      if (t === 'SHIFT') { shiftArmed.delete(commit); shift = !shift; for (const s of box.querySelectorAll('[data-key="SHIFT"]')) s.setAttribute('aria-pressed', String(shift)); return; }
      // a chord: SHIFT held down, then a key tapped before SHIFT's own HOLD_MS -- the key is shifted, as it always was
      for (const c of [...shiftArmed]) c();
      const { names, code } = keyPress(t, shift);
      // (stopped in the Debugger, an on-screen key is refused as a keyboard key is; the release still goes)
      if (session.refuseTyping()) return;
      // (the person's key: Claude acting on this machine pauses first, as for a key on the keyboard)
      if (session.typeInTakesKey()) return;   // (a type-in still typing: the key is its Skip to the end, js/typein-share.js)
      session.personInput();
      input.touch(id, names, code, true);
      // ABC's one keypress is this one: the stick comes back after it (queued, so the key is in first)
      if (keysOnce) queueMicrotask(leave);
    };
    const press = (e) => {
      e.preventDefault();
      if (armed) return;   // a second finger on a key already down
      try { b.setPointerCapture(e.pointerId); } catch (err) { /* not a pointer we can capture */ }
      armed = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, committed: false, timer: setTimeout(commit, HOLD_MS) };
      if (t === 'SHIFT') shiftArmed.add(commit);
      b.classList.add('down');
      page.audio.start();
    };
    const end = () => {
      const was = armed;
      armed = null;
      clearTimeout(was.timer);
      shiftArmed.delete(commit);
      b.classList.remove('down');
      if (t === 'SHIFT' || !was.committed) return;
      input.touch(id, null, 0, false);
      if (shift) { shift = false; for (const s of box.querySelectorAll('[data-key="SHIFT"]')) s.setAttribute('aria-pressed', 'false'); }
    };
    const mine = (e) => armed && e.pointerId === armed.pointerId;
    if (t === 'SHIFT') b.setAttribute('aria-pressed', 'false');
    b.addEventListener('pointerdown', press);
    b.addEventListener('pointermove', (e) => {
      if (mine(e) && !armed.committed && Math.hypot(e.clientX - armed.x, e.clientY - armed.y) > MOVE_PX) end();
    });
    b.addEventListener('pointerup', (e) => { if (!mine(e)) return; if (!armed.committed) commit(); end(); });
    // the browser took the touch (a scroll, a gesture) or the capture went: an armed key is cancelled, a held one let go
    for (const ev of ['pointercancel', 'lostpointercapture']) b.addEventListener(ev, (e) => { if (mine(e)) end(); });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    return b;
  }
  const rows = (list) => list.map((r) => { const row = document.createElement('div'); row.className = 'tkrow'; for (const l of r.split(' ')) row.append(key(l)); return row; });
  $('touchLeft').append(...rows(SPLIT.left));
  $('touchRight').append(...rows(SPLIT.right));
  $('touchFull').append(...rows(FULL));
  // ---- Arrows and Joystick: one layout, the pad ----
  // The D-pad left, SPACE, ENTER, the program's own keys and ABC between, the round button right: FIRE (the joystick's
  // button) in Joystick, SPACE in Arrows. Joystick's other shape, the analogue stick, has its zone in the D-pad's
  // place, and "FIRE on the left" mirrors the row. Under the pad in Joystick, "Right joystick · D-pad ▾" opens the
  // joystick's settings (#tkJoySheet). WYRMFIRE (controls `thumb`) has its thumb stick, big buttons and labelled
  // groups instead of the D-pad and the round button.
  const pad = $('touchPad');
  const el = (tag, className, props = {}) => Object.assign(document.createElement(tag), { className }, props);
  // The D-pad: ONE captured surface whose four arms are its picture (and its accessible buttons, Up, Down, Left and
  // Right); where the finger is on it says the direction, of eight, past a 20% dead zone (thumbKeys), and sliding
  // the finger changes it without lifting.
  const dpad = el('div', 'paddpad', { id: 'touchDpad' });
  dpad.setAttribute('role', 'group');
  const arms = {};
  dpad.append(el('span', 'padhub'));
  for (const [name, label, glyph] of [['UP', 'Up', '▲'], ['LEFT', 'Left', '◀'], ['RIGHT', 'Right', '▶'], ['DOWN', 'Down', '▼']]) {
    const b = el('button', `padarm arm-${name.toLowerCase()}`, { type: 'button' });
    b.dataset.dir = name;
    b.setAttribute('aria-label', label);
    b.append(el('span', 'glyph', { textContent: glyph }));
    b.lastChild.setAttribute('aria-hidden', 'true');
    arms[name] = b;
    dpad.append(b);
  }
  const padKeys = el('div', 'padkeys');
  const padExtra = el('span', 'padextra');
  padKeys.append(...PAD_KEYS.map((l) => key(l)), padExtra);
  // the program's two big buttons (Session.programControls.big: WYRMFIRE's FIRE and USE), after the keys
  const padBig = el('div', 'padbig');
  // the thumb stick, in the D-pad's place for a program whose controls say `thumb`, and that program's labelled groups
  const padThumb = el('div', 'padthumb', { hidden: true });
  padThumb.setAttribute('role', 'group');
  padThumb.setAttribute('aria-label', 'Thumb stick: the arrow keys');
  const thumbKnob = el('span', 'thumbknob');
  padThumb.append(thumbKnob);
  const padGroups = el('div', 'padgroups', { hidden: true });
  // the analogue stick's zone and the round button (in the page's markup) and the joystick's settings button
  const zone = $('touchStick'), knob = $('touchKnob'), stickBase = $('touchBase'), fire = $('touchFire');
  const joyOpts = el('button', 'tkjoyopts', { type: 'button', id: 'tkJoyOpts' });
  joyOpts.setAttribute('aria-expanded', 'false');
  joyOpts.setAttribute('aria-controls', 'tkJoySheet');
  pad.append(padThumb, dpad, zone, padKeys, padBig, fire, joyOpts, padGroups);
  let extrasFor = '';
  // p: the running program's controls (Session.programControls) or null
  function padExtras(p) {
    const keys = p ? p.extra : [], big = (p && p.big) || [], groups = (p && p.groups) || [], thumb = !!(p && p.thumb);
    const sig = `${keys.join()}|${big.map((b) => b.join(':')).join()}|${groups.map(([c, ks]) => `${c}:${ks.map((k) => k.join('=')).join()}`).join()}|${thumb}`;
    if (sig === extrasFor) return;
    extrasFor = sig;
    // a key in a labelled group is not repeated among the plain ones
    const grouped = new Set(groups.flatMap(([, ks]) => ks.map(([k]) => k)));
    padExtra.replaceChildren(...keys.filter((l) => !grouped.has(l)).map((l) => key(l)));
    // each group: its caption, then its keys, each showing its label and named "STRAFE ◀ (Z)"
    padGroups.replaceChildren(...groups.map(([caption, ks]) => {
      const g = el('div', 'padgroup');
      g.setAttribute('role', 'group');
      g.setAttribute('aria-label', caption);
      g.append(el('span', 'padcap', { textContent: caption }),
        ...ks.map(([k, label]) => { const b = key(k); b.textContent = label; b.setAttribute('aria-label', label === k ? `${caption} ${k}` : `${caption} ${label} (${k})`); return b; }));
      return g;
    }));
    padGroups.hidden = !groups.length;
    padThumb.hidden = !thumb;
    pad.classList.toggle('thumb', thumb);
    if (!thumb) thumbRelease();
    // each big button sends its key and shows what it does: "FIRE" is SPACE, "USE" is E (its name: "FIRE (SPACE)")
    padBig.replaceChildren(...big.map(([k, label]) => { const b = key(k); b.classList.add('big'); b.textContent = label; b.setAttribute('aria-label', `${label} (${k})`); return b; }));
    padBig.hidden = !big.length;
    // a key that has a big button is not repeated among the small ones (FIRE is SPACE)
    for (const k of padKeys.querySelectorAll(':scope > .tk')) k.hidden = big.some(([b]) => b === k.dataset.key);
  }
  // Vibrate when you press the game controls (the Input tab; on by default): 10 ms as FIRE goes down and as the D-pad's
  // direction changes. Never the only sign: the control shows its state too. (An iPhone's browsers have no vibrate.)
  const buzz = () => {
    if (session.store.get('touchVibrate') === '0' || typeof navigator.vibrate !== 'function') return;
    try { navigator.vibrate(10); } catch (e) { /* refused: no vibration, the control still shows its state */ }
  };
  const chkVibrate = $('chkTouchVibrate');
  chkVibrate.checked = session.store.get('touchVibrate') !== '0';
  chkVibrate.onchange = () => session.store.set('touchVibrate', chkVibrate.checked ? '1' : '0');

  // The thumb stick: one pointer of its own (the big buttons are others), captured; the keys it holds change as the
  // finger moves, and go when it lifts, when the browser takes the touch, or when the pad goes (apply)
  let thumbId = null, thumbHeld = '';
  function thumbSet(names) {
    const sig = names.join('+');
    if (sig === thumbHeld) return;
    thumbHeld = sig;
    padThumb.dataset.keys = sig;   // (what it holds: the browser check reads it)
    if (!names.length) { input.touch('thumb', null, 0, false); return; }
    // (stopped in the Debugger, a key is refused as a keyboard key is; letting go above always goes)
    if (session.refuseTyping()) return;
    if (session.typeInTakesKey()) return;   // (a type-in still typing: the key is its Skip to the end, js/typein-share.js)
    session.personInput();
    input.touch('thumb', names, 0, true);
  }
  function thumbAt(e) {
    const r = padThumb.getBoundingClientRect(), rad = r.width / 2;
    const dx = e.clientX - (r.left + rad), dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy), k = d > rad ? rad / d : 1;
    thumbKnob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    thumbSet(thumbKeys(dx, dy, rad));
  }
  function thumbRelease() {
    thumbId = null;
    padThumb.classList.remove('live');
    thumbKnob.style.transform = '';
    thumbSet([]);
  }
  padThumb.addEventListener('pointerdown', (e) => {
    if (thumbId !== null) return;   // a second finger on the stick
    e.preventDefault();
    try { padThumb.setPointerCapture(e.pointerId); } catch (err) { /* not a pointer we can capture */ }
    thumbId = e.pointerId;
    padThumb.classList.add('live');
    page.audio.start();
    thumbAt(e);
  });
  padThumb.addEventListener('pointermove', (e) => { if (e.pointerId === thumbId) { e.preventDefault(); thumbAt(e); } });
  const thumbEnd = (e) => { if (e.pointerId === thumbId) thumbRelease(); };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) padThumb.addEventListener(ev, thumbEnd);
  // (the capture can be refused: then a finger lifted outside the stick is caught by the window)
  addEventListener('pointerup', thumbEnd, true);
  addEventListener('pointercancel', thumbEnd, true);
  padThumb.addEventListener('contextmenu', (e) => e.preventDefault());

  // The D-pad: one pointer, captured. In Arrows it holds the arrow keys of its direction (a diagonal holds two); in
  // Joystick it pushes the joystick all the way: each axis 0, 32 or 63 (HostInput.touchDpad). What it drives is fixed
  // when the finger goes down (dpadFor), so letting go reaches the same place whatever the panel has become.
  let dpadId = null, dpadHeld = '', dpadFor = 'arrows';
  function dpadSet(names) {
    const sig = names.join('+');
    if (sig === dpadHeld) return;
    dpadHeld = sig;
    dpad.dataset.keys = sig;   // (what it holds: the browser check reads it)
    for (const [k, b] of Object.entries(arms)) b.classList.toggle('down', names.includes(k));
    if (names.length) buzz();
    if (dpadFor === 'joystick') { input.touchDpad(...dirAxes(names)); return; }
    if (!names.length) { input.touch('dpad', null, 0, false); return; }
    if (session.refuseTyping()) return;
    if (session.typeInTakesKey()) return;   // (a type-in still typing: the key is its Skip to the end, js/typein-share.js)
    session.personInput();
    input.touch('dpad', names, 0, true);
  }
  const dpadAt = (e) => {
    const r = dpad.getBoundingClientRect(), rad = r.width / 2;
    dpadSet(thumbKeys(e.clientX - (r.left + rad), e.clientY - (r.top + r.height / 2), rad));
  };
  function dpadRelease() { dpadId = null; dpad.classList.remove('live'); dpadSet([]); }
  dpad.addEventListener('pointerdown', (e) => {
    if (dpadId !== null || keysOnce) return;
    e.preventDefault();
    try { dpad.setPointerCapture(e.pointerId); } catch (err) { /* not a pointer we can capture */ }
    dpadId = e.pointerId;
    dpadFor = box.dataset.mode === 'joystick' ? 'joystick' : 'arrows';
    dpad.classList.add('live');
    page.audio.start();
    dpadAt(e);
  });
  dpad.addEventListener('pointermove', (e) => { if (e.pointerId === dpadId) { e.preventDefault(); dpadAt(e); } });
  const dpadEnd = (e) => { if (e.pointerId === dpadId) dpadRelease(); };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) dpad.addEventListener(ev, dpadEnd);
  addEventListener('pointerup', dpadEnd, true);
  addEventListener('pointercancel', dpadEnd, true);
  dpad.addEventListener('contextmenu', (e) => e.preventDefault());
  // an arm pressed from the keyboard or a screen reader (a click with no pointer behind it): that direction, briefly
  for (const [name, b] of Object.entries(arms)) {
    b.addEventListener('click', (e) => {
      if (e.detail !== 0 || dpadId !== null) return;
      dpadFor = box.dataset.mode === 'joystick' ? 'joystick' : 'arrows';
      dpadSet([name]);
      setTimeout(() => { if (dpadId === null) dpadSet([]); }, 150);
    });
  }
  // ABC: the pad's
  padKeys.append(abc('tkPadAbc'));
  function abc(id) {
    const b = document.createElement('button');
    b.type = 'button'; b.id = id; b.className = 'tk wide abc'; b.textContent = 'ABC';
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); page.audio.start(); showKeysOnce(); });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    return b;
  }
  // ABC: the keyboard comes back for one keypress, then the pad does. A touch has IMPLICIT pointer capture on
  // the button it landed on, so the finger that pressed ABC lifts inside ABC itself: that pointerup says nothing
  // about the key the person still means to press. ABC is therefore ARMED by its own press and ended by the next
  // press (a tap of one finger, ABC then a key), or by a press anywhere else on the panel that is not a key;
  // pointercancel ends it too (the page took the touch away).
  // No pointer id is remembered for ABC's own press. A mouse is always pointer id 1 (a pen keeps its id), so an
  // id check would swallow every key after ABC for those devices. The arming press cannot end ABC by itself, for
  // two reasons: these listeners are added with capture on #touchKeys, and the capture phase past #touchKeys has
  // already run when ABC's own handler executes; and if the press did reach leaveOnKey later (bubble phase, or
  // these listeners changed to bubble), ABC is the target, and a press on ABC is left to its own handler below.
  let keysOnce = false;
  function showKeysOnce() {
    if (!keysOnce) {
      box.addEventListener('pointerdown', leaveOnKey, true);
      box.addEventListener('pointercancel', leaveOnCancel, true);
    }
    keysOnce = true;
    apply();
  }
  function leaveOnCancel() { if (keysOnce) leave(); }
  function leaveOnKey(e) {
    if (!keysOnce) return;
    const t = e.target;
    if (t.closest && t.closest('.abc')) return;       // ABC again: the keyboard it shows is already up
    // a key ends it when it commits (key(), above): a drag that cancels the key leaves the keyboard up
    if (t.closest && t.closest('.tk')) return;
    // Menu and the mode switch are the panel's own controls: leaving them to their handler (the switch ends ABC
    // through setMode, so the panel never shows ABC's keyboard in a mode whose switch is hidden)
    if (!(t.closest && (t.closest('.tkmode') || t.id === 'tkMenu'))) leave();
  }
  function leave() {
    keysOnce = false;
    box.removeEventListener('pointerdown', leaveOnKey, true);
    box.removeEventListener('pointercancel', leaveOnCancel, true);
    apply();
  }

  // The analogue stick (Joystick's other shape): the base where the finger goes down, anywhere in the zone, and a
  // full deflection at STICK_RADIUS; the pads' own dead zone and axis mapping (HostInput.touchStick). At rest the zone
  // says "Drag from anywhere here" and draws no knob: there is no centre to aim for.
  let stickId = null, baseX = 0, baseY = 0;
  const stickAt = (e) => {
    const dx = e.clientX - baseX, dy = e.clientY - baseY;
    input.touchStick(dx, dy);
    const r = Math.hypot(dx, dy), k = r > STICK_RADIUS ? STICK_RADIUS / r : 1;
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  };
  zone.addEventListener('pointerdown', (e) => {
    if (stickId !== null || keysOnce) return;   // (hidden for ABC's press, but a capture can outlive the style)
    e.preventDefault();
    try { zone.setPointerCapture(e.pointerId); } catch (err) { /* not a pointer we can capture */ }
    stickId = e.pointerId;
    baseX = e.clientX; baseY = e.clientY;
    const r = zone.getBoundingClientRect();
    zone.classList.add('live');
    for (const s of [knob, stickBase]) { s.style.left = `${baseX - r.left}px`; s.style.top = `${baseY - r.top}px`; }
    page.audio.start();
    stickAt(e);
  });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) { e.preventDefault(); stickAt(e); } });
  // let go of the stick wherever the release comes from: this zone's own pointer events, or the panel's apply()
  // when the stick goes away. The zone returns to its rest state with it.
  function releaseStick() {
    stickId = null;
    input.touchStickRelease();
    zone.classList.remove('live');
    knob.style.transform = '';
    for (const s of [knob, stickBase]) { s.style.left = ''; s.style.top = ''; }
  }
  const stickEnd = (e) => { if (e.pointerId === stickId) releaseStick(); };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(ev, stickEnd);
  // the capture can be refused (the code above allows for it): without it a finger lifted outside the zone
  // sends no pointerup here, so the window's own release is the way out
  addEventListener('pointerup', (e) => { if (e.pointerId === stickId) releaseStick(); }, true);
  addEventListener('pointercancel', (e) => { if (e.pointerId === stickId) releaseStick(); }, true);
  zone.addEventListener('contextmenu', (e) => e.preventDefault());

  // The round button: FIRE in Joystick (the joystick's button bit, HostInput.touchFire), SPACE in Arrows. A pointer of
  // its own, so the D-pad and it are held at the same time; what it is is fixed when it goes down (fireAs).
  let fireId = null, fireAs = 'fire';   // its own pointer: another finger lifting must not let go of it
  const fireDown = (e) => {
    if (keysOnce || fireId !== null) return;   // (hidden for ABC's press, but a capture can outlive the style)
    e.preventDefault();
    try { fire.setPointerCapture(e.pointerId); } catch (err) { /* not a pointer we can capture */ }
    firePress(e.pointerId);
  };
  function firePress(id) {
    fireAs = box.dataset.mode === 'joystick' ? 'fire' : 'space';
    if (fireAs === 'space' && session.refuseTyping()) return;
    fireId = id;
    fire.classList.add('down');
    buzz();
    page.audio.start();
    if (fireAs === 'fire') { input.touchFire(true); return; }
    if (session.typeInTakesKey()) return;   // (a type-in still typing: the key is its Skip to the end, js/typein-share.js)
    session.personInput();
    input.touch('fire', ['SPACE'], 32, true);
  }
  const fireUp = () => {
    if (fireId === null) return;
    fireId = null;
    fire.classList.remove('down');
    if (fireAs === 'fire') input.touchFire(false); else input.touch('fire', null, 0, false);
  };
  fire.addEventListener('pointerdown', fireDown);
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) fire.addEventListener(ev, fireUp);
  // the same way out as the stick's: if FIRE's capture is refused and the finger lifts outside it, no pointerup
  // reaches the button -- but only FIRE's own pointer ends it (the D-pad's finger is a different one)
  const fireEnd = (e) => { if (e.pointerId === fireId) fireUp(); };
  addEventListener('pointerup', fireEnd, true);
  addEventListener('pointercancel', fireEnd, true);
  fire.addEventListener('contextmenu', (e) => e.preventDefault());
  // pressed from the keyboard or a screen reader: a short press
  fire.addEventListener('click', (e) => { if (e.detail !== 0 || fireId !== null) return; firePress('key'); setTimeout(() => { if (fireId === 'key') fireUp(); }, 150); });
  for (const [id, label] of [['tkBreak', 'BREAK'], ['tkClear', 'CLEAR']]) $(id).replaceWith(Object.assign(key(label), { id }));

  // ---- the Keys · Arrows · Joystick switch (its group: Controls): remembered per program and machine ----
  // Joystick is offered only where the machine has a free joystick port and the panel is the machine's: not in the
  // phone's full-screen chat (body.chat-phone, js/ui/claude.js), whose keys type into the chat, and not for a bundled
  // program that never reads a joystick (its controls say joystick: false: 2048, LIZA, WYRMFIRE)
  const offer = () => touchJoystickOffered(session.shownMachine) && !document.body.classList.contains('chat-phone') && !(program() && program().joystick === false);
  // a gamepad takes the right joystick while it is connected (screen.js reads it every frame): an on-screen joystick
  // on the right port gives way then, the panel showing the program's own mode without overwriting the one the
  // person chose, and it comes back when the pad goes. (One on the left port is not the gamepad's: it stays.)
  // ?touch= (js/config.js) is the visit's own mode for every machine the visit shows: in force until the switch
  // is used, it never writes what the switch remembers for a machine.
  // how many gamepads are connected (0 when none): one leaving does not bring the stick back while another is
  // still driving joy[0]/fire[0] every frame
  const padCount = () => { try { return (navigator.getGamepads ? [...navigator.getGamepads()] : []).filter((p) => p && p.connected !== false).length; } catch (e) { return 0; } };
  let padHere = padCount() > 0, visitMode = null;
  // The mode a program opens in comes from what it is played with (Session.programControls): the arrows ->
  // Arrows, a joystick -> Joystick, the keyboard (LIZA, BASIC, anything else) -> Keys. The switch's choice is remembered per
  // program and machine (touchMode.<machine>.<program>), and per machine for no program in particular (the
  // per-machine touchMode.<machine>: BASIC, the welcome menu, a file).
  const program = () => session.programControls;
  const modeKey = () => { const p = program(); return `touchMode.${session.shownMachine.id}${p ? `.${p.id}` : ''}`; };
  const modeFor = () => programMode(program());
  const wanted = () => { if (visitMode) return visitMode; const v = session.store.get(modeKey()); return MODES.includes(v) ? v : modeFor(); };
  // The joystick's own settings (port, shape, FIRE on the left), remembered per program and machine like the mode
  // (touchJoy.<machine>[.<program>]), and the port in force: the one chosen, unless a Hi-Res interface (or the Rat)
  // holds it -- then the other.
  const joyKey = () => { const p = program(); return `touchJoy.${session.shownMachine.id}${p ? `.${p.id}` : ''}`; };
  const joy = () => joySettings(session.shownMachine ? session.store.get(joyKey()) : null);
  const joyPort = () => { const free = touchJoystickPorts(session.shownMachine), want = joy().port; return free.includes(want) || !free.length ? want : free[0]; };
  // Joystick where it is not offered (no port, the phone's chat, a program that never reads one) or while a gamepad
  // drives its port: the program's own mode if that is Arrows, else Keys
  const modus = () => { if (!session.shownMachine) return 'keys'; const w = wanted(); return w === 'joystick' && ((padHere && joyPort() === 0) || !offer()) ? (modeFor() === 'pad' ? 'pad' : 'keys') : w; };
  function setMode(mode, { remember = true } = {}) {
    if (!session.shownMachine) return;
    if (keysOnce) leave();   // the switch's own tap ends ABC: the mode it chooses is the one to show
    // using the switch takes the panel out of the link's mode: from here it is the person's choice
    visitMode = null;
    if (remember) session.store.set(modeKey(), mode);
    for (const b of box.querySelectorAll('[data-touchmode]')) b.setAttribute('aria-pressed', String(b.dataset.touchmode === mode));
    box.dataset.mode = mode;
    // leaving the stick: nothing stays held on the joystick it drove
    if (mode !== 'joystick') { input.touchStickRelease(); input.touchFire(false); }
    apply();
  }
  for (const b of box.querySelectorAll('[data-touchmode]')) b.addEventListener('click', () => setMode(b.dataset.touchmode));
  // a link's ?touch= (js/config.js): this visit's mode. Taken up when the machine arrives (the link's machine
  // switches in after this panel is set up), and dropped for good when the switch is used.
  visitMode = page.linkTouch || null;

  // shown: Automatic (touch screens), Always or Never; "Hide keys" for this visit
  // a touch screen: a coarse pointer, or touch points and no hover, or a touch seen on the page
  const coarse = matchMedia('(pointer: coarse)'), noHover = matchMedia('(hover: none)');
  let touchSeen = false;
  // (once a touch screen, always one for this visit: the keyboard doesn't come and go with a passing media change)
  const touchScreen = () => (touchSeen = touchSeen || coarse.matches || (navigator.maxTouchPoints > 0 && noHover.matches));
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !touchSeen) { touchSeen = true; apply(); } }, { capture: true });
  let hidden = false;
  const sheet = $('tkMenuSheet');
  // a phone held sideways: the app bar gives way to the panel (play/index.html), so the panel has a button "Menu", with
  // the machine picker, Settings…, the ports, Commands… and Hide keys; elsewhere the app bar's Menu is the only Menu
  // and the panel has no such button (never two controls named Menu)
  const sideways = matchMedia('(orientation: landscape) and (max-height: 500px)');
  // standing aside: the page has a text field the person types in with the phone's own keyboard (the chat's API
  // key form), so the machine keyboard steps out of its way until the field is gone
  let aside = false;
  const mode = () => session.store.get('touchKeys') || 'auto';
  // is the panel showing the stick now (the page's tap handling and the mouse-as-joystick ask: js/ui/screen.js)
  const stickActive = () => !box.hidden && !keysOnce && modus() === 'joystick';

  // A phone held upright: the panel decides and the screen takes the rest -- the largest 4:3 screen for which
  // the app bar, the screen, the strip and the panel fit in the visible height, at most the page's width (play/index.html,
  // "a phone held upright"). What lies above the monitor and from its foot to the panel's is measured here, as CSS
  // cannot; both are lengths of the page's own content, not of the window, so the stylesheet's 100svh does the rest.
  // (Unused sideways, where the monitor is fixed between the halves.)
  // (Declared before apply(), which calls it: any class apply() sets resizes the panel before the ResizeObservers
  // below can run, and a length left over from the previous panel would size the screen from it for a frame.)
  const monitor = document.querySelector('.layout > main > .monitor'), root = document.documentElement.style;
  function fit() {
    const m = monitor.getBoundingClientRect();
    root.setProperty('--tk-above', `${Math.round(m.top + scrollY)}px`);
    // (keys hidden: room for ⌨, Show keys, under the screen's corner)
    // (the chips under the panel, on a phone: js/ui/phone-sheets.js; with the keys hidden, ⌨ stands beside them)
    const chips = $('chipRow'), last = chips.checkVisibility() ? chips : box.hidden ? null : box;
    const measure = () => (last ? Math.round(last.getBoundingClientRect().bottom - m.bottom) : 56);
    const below = measure();
    root.setProperty('--tk-below', `${below}px`);
    // (a pad that tightens or grows back changes the panel's height: measured again at once, in this same task)
    const was = $('touchPad').classList.contains('tight');
    padFit(m.top + scrollY, below);
    if ($('touchPad').classList.contains('tight') !== was) root.setProperty('--tk-below', `${measure()}px`);
  }
  // The pad held upright (Arrows, Joystick, WYRMFIRE's): the screen should have the page's whole width, so where the
  // height is short the pad gives way first (.tight: the D-pad 104 px and the round button 96, WYRMFIRE's keys down to
  // 44 px), and only then the screen. tightBy: how much taller the pad is when not tight, measured when it last went
  // tight, so it grows back only where that fits too.
  let tightBy = 0, tightFor = '';
  const upright = matchMedia('(orientation: portrait)');
  function padFit(above, below) {
    const pad = $('touchPad');
    // (another mode or program is another pad: its tightness is measured afresh)
    const sig = `${box.dataset.mode}|${[...pad.classList].filter((c) => c !== 'tight').sort().join(' ')}|${box.classList.contains('keysonce')}`;
    // (hidden: kept as it is, so Show keys brings back the size it had and the screen's measure holds)
    if (box.hidden) return;
    if (sig !== tightFor) { tightFor = sig; pad.classList.remove('tight'); }
    const tight = pad.classList.contains('tight');
    if (!box.classList.contains('pad') || box.classList.contains('keysonce') || !upright.matches || box.hidden) { if (tight) pad.classList.remove('tight'); return; }
    const want = monitor.parentElement.clientWidth * 3 / 4, room = innerHeight - above - below - 8;
    // (a 2 px margin: the stylesheet's own sum rounds the lengths differently, and a pixel short is a screen a pixel narrow)
    if (!tight && room < want + 2) {
      const was = pad.offsetHeight;
      pad.classList.add('tight');
      tightBy = Math.max(0, was - pad.offsetHeight);
    } else if (tight && room - tightBy >= want + 2) pad.classList.remove('tight');
    // no key's label is cut short: ENTER where its column is too narrow for the word says ↵ (its name stays ENTER)
    for (const k of pad.querySelectorAll('.padkeys .tk[data-key="ENTER"]')) {
      if (k.textContent === '↵') { k.textContent = 'ENTER'; k.removeAttribute('aria-label'); }
      if (k.offsetWidth && k.scrollWidth > k.clientWidth) { k.textContent = '↵'; k.setAttribute('aria-label', 'ENTER'); }
    }
  }
  // (the monitor's own size changes with the result, but neither length depends on it: no loop)
  new ResizeObserver(fit).observe(document.querySelector('.layout > main'));
  new ResizeObserver(fit).observe($('appbar'));
  new ResizeObserver(fit).observe(box);
  new ResizeObserver(fit).observe($('chipRow'));

  let stickWas = false;   // the joystick's pieces were showing at the last apply()
  let layoutWas = '';     // the pad's pieces and what they drive, at the last apply()
  function apply() {
    const wantOn = !aside && (mode() === 'on' || (mode() === 'auto' && touchScreen()));
    const on = wantOn && !hidden;
    // the mode's classes (joystick, pad) stay up through ABC's one keypress: it takes the pad's pieces away and
    // brings the keyboard into that mode's grid, never the keys mode's -- whose rows the screen occupies sideways,
    // and which would put the keyboard over it. Arrows and Joystick are one layout: both are .pad, Joystick .joystick too.
    const m = on ? modus() : 'keys';
    const joyMode = m === 'joystick', padMode = m === 'pad', padded = joyMode || padMode;
    const stick = joyMode && !keysOnce;
    box.hidden = !on;
    box.classList.toggle('joystick', joyMode);
    box.classList.toggle('pad', padded);
    box.classList.toggle('keysonce', keysOnce);
    if (padded) padExtras(program());
    // the thumb stick goes with the pad (another mode, ABC's keyboard, hidden): nothing stays held
    const thumb = padded && !padThumb.hidden;
    const thumbOn = thumb && !keysOnce;
    if (!thumbOn && thumbId !== null) thumbRelease();
    document.body.classList.toggle('touch-thumb', thumb);
    box.dataset.mode = m;
    // the pad's pieces for its mode: the D-pad (or Joystick's analogue zone) and the round button, FIRE or SPACE
    const j = joy(), analogue = joyMode && j.shape === 'analogue';
    dpad.hidden = thumb || analogue;
    zone.hidden = !analogue;
    dpad.setAttribute('aria-label', joyMode ? 'Joystick' : 'Arrow keys');
    fire.hidden = thumb;
    fire.textContent = joyMode ? 'FIRE' : 'SPACE';
    if (joyMode) fire.setAttribute('aria-label', 'FIRE (joystick button)'); else fire.removeAttribute('aria-label');
    fire.classList.toggle('fire', joyMode);
    pad.classList.toggle('fireleft', joyMode && j.fireLeft);
    // (the settings' row is kept in Arrows too wherever Joystick is offered, so the two are equally tall)
    pad.classList.toggle('joyrow', padded && !thumb && offer());
    joyOpts.hidden = !joyMode;
    // (its words in two pieces that never break inside, "Right joystick ·" and "D-pad ▾", for the narrow column upright)
    const [portWords, shapeWords] = joySummary({ ...j, port: joyPort() }).split(' · ');
    joyOpts.replaceChildren(el('span', 'nowrap', { textContent: `${portWords} ·` }), ' ', el('span', 'nowrap', { textContent: `${shapeWords} ▾` }));
    if (!joyMode) closeJoySheet();
    if (joyMode) { input.setTouchPort(joyPort()); hiresToast(); }
    // a piece that goes, or now drives something else (a mode change, ABC, a shape or port change), lets go of
    // whatever it held
    const layout = `${on}|${m}|${keysOnce}|${analogue}|${joyMode ? joyPort() : ''}`;
    if (layout !== layoutWas) { if (dpadId !== null || dpadHeld) dpadRelease(); if (fireId !== null) fireUp(); if (stickId !== null) releaseStick(); }
    layoutWas = layout;
    document.body.classList.toggle('touch-keys', on);
    document.body.classList.toggle('touch-stick', joyMode);
    document.body.classList.toggle('touch-pad', padded);
    // Hide keys: the page keeps the touch layout's screen (upright, the whole width: play/index.html), and ⌨ (Show keys)
    // stands bottom right
    document.body.classList.toggle('touch-hidden', wantOn && hidden);
    // the menu button (see `sideways`; a phone's full-screen chat: the way back, js/ui/claude.js)
    const side = sideways.matches, chat = document.body.classList.contains('chat-phone'), tkMenu = $('tkMenu');
    // (upright there is no panel button: the app bar's Menu is the one Menu, and Hide keys is in the Power sheet)
    tkMenu.textContent = chat ? '← Emulator' : 'Menu';
    tkMenu.hidden = !chat && !side;
    if (side && !chat) { tkMenu.setAttribute('aria-controls', 'tkMenuSheet'); tkMenu.setAttribute('aria-expanded', String(!sheet.hidden)); }
    else { tkMenu.removeAttribute('aria-controls'); tkMenu.removeAttribute('aria-expanded'); sheet.hidden = true; }
    markUndrawn();   // (the touch layout hides the app bar, the drawer and the ports: page.js)
    // Keys · Arrows · Joystick: Joystick where it is offered (offer)
    $('tkModeSwitch').hidden = !on;
    box.querySelector('[data-touchmode="joystick"]').hidden = !offer();
    for (const b of box.querySelectorAll('[data-touchmode]')) b.setAttribute('aria-pressed', String(b.dataset.touchmode === m));
    $('btnShowKeys').hidden = !hidden;   // only after Hide keys (the Input tab has the setting)
    $('selTouchKeys').value = mode();
    // losing the stick for ANY reason (hidden, Keys, a gamepad, ABC) lets go of it here: the pointer handlers
    // are not the only way out, and one that never fires must not leave the joystick held. Only on the transition:
    // while the stick is NOT up the joystick is someone else's (the mouse, the keyboard joystick) and must be left
    // as it is.
    if (stickWas && !stick) { releaseStick(); input.touchFire(false); }
    stickWas = stick;
    // The two lengths the screen's size depends on are measured HERE, not only by the ResizeObservers above: a
    // class this call just changed (Show keys, a mode switch) resizes the panel before any observer callback runs,
    // and until then --tk-below is the PREVIOUS panel's gap. With the keys back after Hide keys that is 56 px where
    // the panel needs 330, so the screen keeps its height and the page stands 18 px taller than the window for one
    // frame (measured: scrollHeight 677 in 659 from the click until the observer's frame, then 659). fit() reads
    // the panel's own box, so it is right as soon as the class is set.
    fit();
  }
  // Safari 26 and later on an iPhone draws its bottom toolbar (the floating address bar) OVER the page, and neither
  // the viewport units nor env(safe-area-inset-bottom) take it out: the panel stops above it (--tk-bar in
  // play/index.html). Not an installed app (no toolbar) and not another browser on iOS (theirs is not over the page).
  const iosSafari = /iPhone|iPod/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(navigator.userAgent) && /Version\/(\d+)/.exec(navigator.userAgent);
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  document.documentElement.classList.toggle('float-bar', !!iosSafari && +iosSafari[1] >= 26 && !standalone);
  coarse.addEventListener('change', apply);
  sideways.addEventListener('change', apply);
  noHover.addEventListener('change', apply);
  $('selTouchKeys').onchange = (e) => { session.store.set('touchKeys', e.target.value); hidden = false; apply(); };
  $('btnShowKeys').onclick = () => { hidden = false; apply(); };
  // The panel's menu button, held sideways only (the app bar's Menu is the only Menu elsewhere): js/ui/menu.js's rows, in
  // its order and groups, the same as the upright Menu's (the sideways ones too: Open…, Ask Claude…, Machine… and Hide
  // keys, which upright are the app bar's buttons or the Power sheet's). A row shows only while what it opens is not
  // already on screen: Open… and Add ROMs… not while the first visit's buttons beside the control row are up; Add ROMs…
  // only while the machine has no BASIC (the app bar's pill); Install CLOADM… while it is offered. The ports and Power say
  // what they hold on a second line, as the chips do upright (sideways there are none). In a phone's chat
  // (body.chat-phone, js/ui/claude.js) the app bar gives way to the chat bar, so it is "← Emulator" and leaves the chat
  // in one tap, as it always has: the way out must not need a second tap.
  // With no chat on this page (body.no-claude: ?embed=1, or framed in another site's page -- main.js), Ask Claude… and
  // Commands… are left out: there is nothing for either to open (the app bar hides #btnAsk and #navCommands the same
  // way), and tapping Ask Claude… called page.openAsk, which does not exist then (a pageerror). Claude features Off hides
  // Ask Claude… (play/index.html, body.claude-off); Commands… stays, the box working without its Claude rows. Share… is not in an embed (?embed=1), which has no app bar and no Share of
  // its own (play/index.html hides it there: the embed class arrives after this sheet is built).
  const noChat = () => document.body.classList.contains('no-claude');
  const buildSheet = () => {
    sheet.replaceChildren();
    MENU.forEach((g, i) => {
      if (i) { const r = document.createElement('span'); r.className = 'tkmenu-sep'; r.setAttribute('role', 'separator'); sheet.append(r); }
      for (const r of g) {
        if (noChat() && (r.item === 'ask' || r.item === 'commands')) continue;
        const b = document.createElement(r.href ? 'a' : 'button');
        if (r.href) b.href = r.href; else b.type = 'button';
        b.dataset.item = r.item;
        const name = document.createElement('span'); name.textContent = r.label;
        if (r.ext) { const x = document.createElement('span'); x.className = 'ext'; x.setAttribute('aria-hidden', 'true'); x.textContent = '↗'; name.append(' ', x); }
        b.append(name);
        if (r.state) { const st = document.createElement('span'); st.className = 'sub'; b.append(st); }
        sheet.append(b);
      }
    });
  };
  buildSheet();
  const row = (item) => sheet.querySelector(`[data-item="${item}"]`);
  // which rows show, and the ports' and Power's state (js/ui/phone-sheets.js keeps it on the upright Menu's rows)
  const syncSheet = () => {
    const first = firstVisit();
    const shown = (e, on) => { if (e.hidden === on) { e.hidden = !on; return true; } return false; };
    // (a row that came or went: its height again, below; only then, so a sheet scrolled to its end stays there)
    let changed = shown(row('open'), !first);
    changed = shown(row('roms'), !first && !$('romPill').hidden) || changed;
    changed = shown(row('install'), !$('navInstall').hidden) || changed;
    for (const [item, id, name] of [['ports', 'navPortsState', 'Tape, disks and cartridge'], ['power', 'navPowerState', 'Power']]) {
      const st = $(id).textContent, sub = row(item).querySelector('.sub');
      if (sub.textContent !== st) { sub.textContent = st; row(item).setAttribute('aria-label', `${name}: ${st}.`); }
    }
    if (changed && !sheet.hidden) place();
  };
  // placed above Menu at the window's right (play/index.html), its bottom 8 px above the control row; as tall as the
  // window less that row less 16 px allows, its bottom edge above a row's text (js/ui/menu.js fitMenu)
  const place = () => {
    if (sheet.hidden) return;
    const m = $('tkMenu').getBoundingClientRect();
    sheet.style.bottom = `${innerHeight - m.top + 8}px`;
    fitMenu(sheet, [...sheet.querySelectorAll('[data-item]')], m.top - 16);
  };
  sheet.addEventListener('scroll', () => moreBelow(sheet), { passive: true });
  addEventListener('resize', place);
  // (Install CLOADM… is the app bar's link, which held sideways is out of sight: here too, while it is offered; the
  // ports' and Power's words change as media goes in and the machine pauses)
  new MutationObserver(syncSheet).observe($('navInstall'), { attributes: true, attributeFilter: ['hidden'] });
  for (const id of ['navPortsState', 'navPowerState']) new MutationObserver(syncSheet).observe($(id), { childList: true, characterData: true, subtree: true });
  new MutationObserver(syncSheet).observe($('romPill'), { attributes: true, attributeFilter: ['hidden'] });
  const closeSheet = () => { sheet.hidden = true; $('tkMenu').setAttribute('aria-expanded', 'false'); };
  // a disclosure: it opens with the focus on its first row, and Esc gives the focus back to Menu
  $('tkMenu').onclick = () => {
    if (document.body.classList.contains('chat-phone')) { $('btnClaudeBack').click(); return; }
    sheet.hidden = !sheet.hidden;
    $('tkMenu').setAttribute('aria-expanded', String(!sheet.hidden));
    if (!sheet.hidden) {
      // the sheet may be taller than the window and scroll inside: it opens at its FIRST row, not wherever it was left;
      // a focus moved down the list (Tab, an arrow) scrolls that row in as the browser does for any scroller.
      syncSheet();
      sheet.scrollTop = 0;
      place();
      sheet.querySelector('[data-item]:not([hidden])').focus({ preventScroll: true });
    }
  };
  // a first visit held sideways: Open… and Add ROMs… beside the control row until a program has run or ROMs are in
  // (Session.lastRun, the stored ROMs); after that they are Menu's (Open…) and the app bar's (Add ROMs) as before
  const firstVisit = () => !session.lastRun && !session.storedRoms().count;
  const firstRow = () => { const f = firstVisit(); $('tkOpen').hidden = !f; $('tkRoms').hidden = !f; syncSheet(); };
  $('tkOpen').onclick = () => $('fileProgram').click();
  $('tkRoms').onclick = () => $('romPill').click();
  session.on((ev) => { if (ev === 'lastrun' || ev === 'roms' || ev === 'loaded') firstRow(); });
  firstRow();
  sheet.onclick = (e) => {
    const b = e.target.closest('[data-item]');
    if (!b) return;
    closeSheet();
    const it = b.dataset.item;
    if (it === 'programs') page.openPrograms($('tkMenu'));
    else if (it === 'open') { $('fileProgram').click(); $('tkMenu').focus(); }
    else if (it === 'ask') openAsk();
    else if (it === 'share') $('btnShare').click();   // (the Share screen's own "← Emulator" comes back here)
    else if (it === 'machine') openMachines();
    else if (it === 'settings') page.openSettings(null, $('tkMenu'));
    else if (it === 'ports') page.sheets.openPorts(null, $('tkMenu'));
    else if (it === 'power') page.sheets.open('sheetPower', $('tkMenu'));
    else if (it === 'roms') $('romPill').click();
    else if (it === 'hide') { hidden = true; apply(); }
    // the rest are the upright Menu's own rows, which do the same here (Help and GitHub are plain links: followed as such)
    else if (it !== 'help' && it !== 'github') { e.preventDefault(); $(MENU.flat().find((r) => r.item === it).nav).click(); }
  };
  // Ask Claude…: the side panel, as a right-side sheet held sideways. js/ui/ask.js owns the panel; here we open it and,
  // when it closes (Esc, Close), put the focus back on the Menu button the person opened it from. The panel's own Esc
  // and Close already return focus to their opener; opened from the sheet, that opener is the Menu.
  function openAsk() {
    const back = $('tkMenu');
    page.openAsk();
    const panel = $('ask');
    const done = new MutationObserver(() => { if (panel.hidden) { done.disconnect(); back.focus(); } });
    done.observe(panel, { attributes: true, attributeFilter: ['hidden'] });
    if (panel.hidden) { done.disconnect(); back.focus(); }
  }
  // Machine…: the machine picker (#machineMenu), which lives in the app bar; held sideways the bar gives way to the
  // panel, so it comes back over the panel (body.machine-pick, play/index.html) while the picker is open, and while
  // the switch confirmation a pick asks (#switchConfirm, in the same bar) is open after it
  function openMachines() {
    document.body.classList.add('machine-pick');
    $('machineBtn').click();
    const menu = $('machineMenu'), ask = $('switchConfirm');
    const settle = () => { if (menu.hidden && ask.hidden) { done.disconnect(); document.body.classList.remove('machine-pick'); } };
    const done = new MutationObserver(settle);
    for (const el of [menu, ask]) done.observe(el, { attributes: true, attributeFilter: ['hidden'] });
    settle();
  };
  // (open only while it shows: a panel that went away with it open must not take the screen's Esc)
  const sheetOpen = () => !sheet.hidden && sheet.checkVisibility();
  page.onEscape(ESC.menu, sheetOpen, () => { closeSheet(); $('tkMenu').focus(); });
  // a tap anywhere else closes it, the focus back on Menu unless the tap gave it to something (the panel's own keys
  // still type: the sheet is above the panel)
  page.outsidePress(sheetOpen, (t) => sheet.contains(t) || $('tkMenu').contains(t), (refocus) => { closeSheet(); if (refocus) $('tkMenu').focus(); });
  // ---- the joystick's settings: "Right joystick · D-pad ▾" under the pad, and its sheet ----
  // Port (right, most games'; or left), shape (the D-pad or the analogue stick) and FIRE on the left, remembered per
  // program and machine (joyKey). A port a Hi-Res interface holds can't be chosen: its radio is disabled.
  const joySheet = $('tkJoySheet');
  const joyOpen = () => !joySheet.hidden && joySheet.checkVisibility();
  function syncJoySheet() {
    const j = joy(), free = touchJoystickPorts(session.shownMachine), port = joyPort();
    for (const r of joySheet.querySelectorAll('[name="tkJoyPort"]')) { r.checked = +r.value === port; r.disabled = !free.includes(+r.value); }
    for (const r of joySheet.querySelectorAll('[name="tkJoyShape"]')) r.checked = r.value === j.shape;
    $('tkJoyFireLeft').checked = j.fireLeft;
  }
  // above the button that opens it, in the window (play/index.html places it; here its bottom edge is set)
  function placeJoySheet() {
    if (joySheet.hidden) return;
    const b = joyOpts.getBoundingClientRect();
    joySheet.style.bottom = `${Math.max(8, innerHeight - b.top + 8)}px`;
  }
  function openJoySheet() {
    syncJoySheet();
    joySheet.hidden = false;
    joyOpts.setAttribute('aria-expanded', 'true');
    placeJoySheet();
    joySheet.querySelector('input:checked:not(:disabled), input:not(:disabled)').focus({ preventScroll: true });
  }
  function closeJoySheet() {
    if (joySheet.hidden) return;
    joySheet.hidden = true;
    joyOpts.setAttribute('aria-expanded', 'false');
  }
  joyOpts.addEventListener('click', () => { if (joySheet.hidden) openJoySheet(); else closeJoySheet(); });
  addEventListener('resize', placeJoySheet);
  const setJoy = (patch) => { session.store.set(joyKey(), JSON.stringify({ ...joy(), ...patch })); apply(); syncJoySheet(); };
  $('tkJoyDone').addEventListener('click', () => { closeJoySheet(); joyOpts.focus(); });
  joySheet.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'tkJoyPort') setJoy({ port: +t.value });
    else if (t.name === 'tkJoyShape') setJoy({ shape: t.value });
    else if (t.id === 'tkJoyFireLeft') setJoy({ fireLeft: t.checked });
  });
  page.onEscape(ESC.menu, joyOpen, () => { closeJoySheet(); joyOpts.focus(); });
  page.outsidePress(joyOpen, (t) => joySheet.contains(t) || joyOpts.contains(t), (refocus) => { closeJoySheet(); if (refocus) joyOpts.focus(); });
  // The right port holds a Hi-Res interface (or the Rat): the on-screen joystick is the left one, said once a visit
  // per machine as Joystick comes up there
  const hiresTold = new Set();
  function hiresToast() {
    const m = session.shownMachine;
    if (!m || hiresTold.has(m) || touchJoystickPorts(m).includes(0)) return;
    hiresTold.add(m);
    page.toast('The right port has the Hi-Res interface: the on-screen joystick is the left one.');
  }

  // ---- "This program reads the joystick." ----
  // A program CLOADM doesn't list (no programControls: a file, BASIC) that reads the joystick while the panel is on Keys
  // or Arrows: once per program, a toast offers the joystick (it never switches by itself). Reading the joystick is the
  // comparator reads the machine counts (cocopia.js joyProbe); JOY_READS of them since the program started is a
  // joystick routine at work, not a stray read.
  let probeFrom = null;   // { m, reads }: the count when the program on screen started
  const probeStart = () => { const m = session.shownMachine; probeFrom = m && m.joyProbe ? { m, reads: m.joyProbe.reads } : null; };
  // the program on screen, for "once per program": the file that ran last (its name and bytes), else the machine's BASIC
  const programId = () => { const last = session.lastRun; return last && session.lastRunOn === session.shownMachine ? `${last.kind}:${last.name}:${last.crc || ''}` : `basic:${session.shownMachine.id}`; };
  const hinted = () => { try { const v = JSON.parse(session.store.get('joyHinted') || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  function joyHint() {
    const m = session.shownMachine;
    if (!m || !probeFrom || probeFrom.m !== m || box.hidden || modus() === 'joystick' || !offer()) return;
    if (program() || session.welcome === m || m.joyProbe.reads - probeFrom.reads < JOY_READS) return;
    const id = programId(), seen = hinted();
    if (seen.includes(id)) return;
    session.store.set('joyHinted', JSON.stringify([...seen, id].slice(-50)));
    page.toast('This program reads the joystick.', { action: { label: 'Use the joystick', run: () => setMode('joystick') } });
  }
  setInterval(joyHint, 500);
  probeStart();
  // a machine switch: the mode is that machine's own; a machine without a joystick port goes back to the keys
  // a program starting or left: the mode follows what runs (Session.programControls)
  session.on((ev) => {
    // (and what runs now is a new program for the joystick hint: its reads are counted from here)
    if (['program', 'menu', 'loaded', 'reset', 'welcome', 'firmware', 'wyrmfire', 'machine', 'lastrun'].includes(ev)) probeStart();
    if (['program', 'menu', 'loaded', 'reset', 'welcome', 'firmware', 'wyrmfire'].includes(ev)) { apply(); return; }
    if (ev !== 'machine') return;
    // a stick the OLD machine's panel was driving is let go of, so nothing carries over. Only then: a machine whose
    // joystick the mouse or the keyboard joystick drives is the host's, and this panel must not recentre it.
    if (stickWas) { releaseStick(); input.touchFire(false); }
    stickWas = false;
    apply();
  });
  // a gamepad arriving: it drives the right joystick every frame, so an on-screen joystick on that port gives way
  // while it is connected, and comes back when the pad disconnects (screen.js says which toast: joystickOnRight)
  addEventListener('gamepadconnected', () => { padHere = true; apply(); });
  addEventListener('gamepaddisconnected', () => { padHere = padCount() > 0; apply(); });
  apply();
  const standAside = (on) => { if (aside !== !!on) { aside = !!on; apply(); } };
  // (a phone's sheet opening: a stick or FIRE held is let go of; its Hide keys)
  const release = () => { releaseStick(); input.touchFire(false); fireUp(); dpadRelease(); };
  const hide = () => { hidden = true; apply(); $('btnShowKeys').focus(); };
  // the panel is set to the on-screen joystick on the right port, the one a gamepad takes (screen.js's toast)
  const joystickOnRight = () => !!session.shownMachine && !box.hidden && wanted() === 'joystick' && offer() && joyPort() === 0;
  return { apply, standAside, setMode, stickActive, release, hide, joystickOnRight };
}
