/*
 * Host input state, DOM-free: what the page has told us (keys held, a gamepad frame, the mouse) held the
 * way the emulated machine sees it. js/ui/screen.js turns browser events into these calls; everything here
 * runs in Node, so tests/input.test.js drives the mapping without a browser.
 *
 * Keyboard modes:
 *   translated  the character typed reaches the machine: Shift+2 is " on every machine, and a lower-case
 *               letter goes in as its capital because the machines have capitals only
 *   positional  the physical key's position decides: one map per layout (js/machines/keyboards.js
 *               positionalKeys), so an AZERTY user's Q types the machine's A, the key their fingers mean
 * A key is held as a machine key plus SHIFT where the character needs it, which is what the matrix has. A
 * release removes exactly what its press added, so chords and rollover work.
 * In translated mode the character, not the host's Shift, decides the machine's SHIFT: the host types ':' as
 * Shift+; but the Dragon, CoCo and MC-10 have ':' as a key of its own and SHIFT+: is '*', so the host's Shift is
 * held off the matrix while ':' is down, and SHIFT is pressed for '=' though the host types it unshifted. Keys
 * whose character does not fix SHIFT (letters, whose case is the machine's own mode, SPACE, and the named keys
 * such as BREAK, CLEAR and the arrows) take the host's Shift as it is. The most recent key held decides SHIFT; an older
 * held key whose SHIFT the new one contradicts leaves the matrix, since the machine has already read it and
 * would otherwise read it again as the other character. Positional mode has no such rule: there the
 * host's Shift is the key at its position (SHIFT, or the MC-10's CONTROL for the left one).
 *
 * The keyboard joystick (joyKeys) gives one joystick to the keys: W/A/S/D the left one, the numeric pad the
 * right one, F or the numpad 0 the button. Keys the joystick owns do not type.
 *
 * A gamepad arrives from js/host/gamepad.js as { axes: [x, y] in -1..1, buttons: [bool, ...] }; the dead
 * zone and the button map live here. The mouse arrives as an absolute position (0..1 across the picture) or
 * as relative motion, whichever the device in the machine reads.
 */
import { charToKeys, positionalKeys } from '../machines/keyboards.js';

// KeyboardEvent.key names that are a key of their own rather than a character
const SPECIAL = {
  Enter: 'ENTER', Backspace: 'LEFT', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', ArrowUp: 'UP', ArrowDown: 'DOWN',
  Escape: 'BREAK', Home: 'CLEAR', Delete: 'CLEAR',
  Alt: 'ALT', Control: 'CTRL', F1: 'F1', F2: 'F2',   // CoCo 3 only; the other matrices have no such cells
};
// ASCII codes for the no-ROM stub's POLCAT, which reads a byte rather than the matrix
const STUB_CODES = { Enter: 13, Backspace: 8, ArrowLeft: 8, ArrowRight: 9, ArrowUp: 94, ArrowDown: 10 };
// a key (not a typed character) that holds the machine's BREAK or CLEAR gives the code BASIC's POLCAT returns for
// it, whichever host key it is in the mode in use (Esc, Home or Delete translated; Esc, End, Home or the MC-10's ]
// positional). A typed character stays itself: translated, \ is SHIFT+CLEAR on the matrix but 92 to the stub.
const STUB_KEY_CODES = { BREAK: 3, CLEAR: 12 };
const isModifier = (key) => key === 'Shift' || key === 'Control' || key === 'Alt' || key === 'Meta';

// a stick position in -1..1 -> the machines' 0..63 axis (one end is 0, the other 63; centre is 32)
export const axisValue = (v) => Math.round((Math.max(-1, Math.min(1, v)) + 1) / 2 * 63);
export const DEAD_ZONE = 0.25;
export const PLAYER_BACK_IN = 0.8;   // a deflection ends below this fraction of DEAD_ZONE (HostInput.player)
// One axis of a stick in -1..1 as the machines' 0..63: inside the dead zone (strictly, so exactly DEAD_ZONE
// deflects) the axis is centred; otherwise it goes through axisValue. The gamepad and the touch stick both
// come through here, so neither can drift from the other.
export const stickAxis = (v) => (Math.abs(v) < DEAD_ZONE ? 32 : axisValue(v));
export const BUTTON_MAP = [0, 2];   // joystick 0's button is the pad's first button, joystick 1's the third
// The touch stick's travel radius: how far (CSS px) from where the finger went down a full deflection is.
// A touch drag is the same vector a pad reports, so this only scales pixels; the dead zone and the axis
// mapping below are the pads' own, not a touch variant.
export const STICK_RADIUS = 56;
// An offset from the stick's base (px) as the -1..1 vector a pad reports: each axis scaled by the travel radius
// and clamped at its own end. A pad's axes are independent (a corner is 1 on both, as a square stick's range
// is), so the touch stick is given the same range and no touch-only rescale: the same vector goes through the
// same dead zone and the same axis formula on both paths.
export const stickVector = (dx, dy, radius = STICK_RADIUS) => [
  Math.max(-1, Math.min(1, dx / radius)), Math.max(-1, Math.min(1, dy / radius)),
];
// The joystick ports the on-screen touch panel can drive (0 the right joystick, 1 the left): every port the machine
// has, less the one a Hi-Res interface or the Rat is in (js/machines/cocopia.js). [] for a machine with no port.
export const touchJoystickPorts = (machine) => {
  if (!machine || !machine.hasJoystick) return [];
  const h = machine.config && typeof machine.config.hires === 'string' ? machine.config.hires : 'none';
  return [0, 1].filter((p) => !(p === 0 ? h.endsWith('-right') : h.endsWith('-left')));
};
// Whether the panel offers its joystick at all: some port is free
export const touchJoystickOffered = (machine) => touchJoystickPorts(machine).length > 0;

// The keyboard joystick's key sets, by KeyboardEvent.code. The arrows are the right joystick only while the
// keyboard joystick is on (otherwise they are the machine's arrow keys).
const LETTER_KEYS = { KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] };
const PAD_KEYS = { Numpad4: [-1, 0], Numpad6: [1, 0], Numpad8: [0, -1], Numpad2: [0, 1] };
const ARROW_KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const BUTTON_LEFT = new Set(['KeyF', 'Space']);      // the left joystick's button
const BUTTON_RIGHT = new Set(['Numpad0', 'NumpadEnter']);   // the right one's

class HostInput {
  // machine: the one in use; keys: its KeyQueue (js/machines/keyqueue.js), which applies the held set at frame
  // starts so a fast typist's keys are not lost between two keyboard scans
  constructor(machine, keys) {
    this.m = machine;
    this.keys = keys;
    this.mode = 'translated';
    this.joyKeys = false;
    this.heldKeys = new Map();              // event.code -> { keys: machine keys its press added, shift }
    this.hostShift = false;                 // translated mode: the host's Shift is down
    this.keyJoy = [new Set(), new Set()];   // per joystick: the keys held
    this.pads = [null, null];               // per joystick: the last gamepad frame
    this.mouse = { x: 0.5, y: 0.5, left: false, right: false };
    this.mouseDx = 0; this.mouseDy = 0;
    if (machine) machine.mouse = this.mouse;
    this.onPlayer = null;                   // () => void: the person moved a joystick or pressed fire (player)
    this.players = new Map();               // source -> { out, fire }: each source's own state (player)
    this.touchState = { x: 0, y: 0, fire: false };   // the touch stick's last vector and FIRE (touchStick, touchFire)
    this.touchPort = 0;                     // the joystick the touch stick drives: 0 the right one, 1 the left (setTouchPort)
  }
  // The one hook for the person's hand on a joystick, whatever drives it: source names it ('pad0', 'pad1', 'mouse',
  // 'touch': the on-screen stick and its FIRE), each with its own state, so one source's samples never reset another's. A fire press, or a
  // deflection out of the dead zone, calls onPlayer once (the page: Session.personInput, which pauses Claude acting on
  // the machine). Holding fire or staying deflected is the same press; idle polling and noise inside the dead zone are
  // nothing. Hysteresis: out at DEAD_ZONE or more, back in only below PLAYER_BACK_IN x DEAD_ZONE, so a stick resting at
  // the edge does not fire again on jitter. x, y in -1..1.
  player(source, x, y, fire) {
    const was = this.players.get(source) || { out: false, fire: false };
    const r = Math.max(Math.abs(x), Math.abs(y));
    const out = was.out ? r >= PLAYER_BACK_IN * DEAD_ZONE : r >= DEAD_ZONE;
    this.players.set(source, { out, fire: !!fire });
    if (((fire && !was.fire) || (out && !was.out)) && this.onPlayer) this.onPlayer();
  }
  // the machine in use changed: its matrix is new, so nothing is held on it (keys, keyboard joystick, pads start
  // over); the mouse is handed to it
  setMachine(machine) { this.m = machine; if (machine) machine.mouse = this.mouse; this.heldKeys.clear(); this.keyJoy = [new Set(), new Set()]; this.pads = [null, null]; this.hostShift = false; this.players.clear(); this.touchState = { x: 0, y: 0, fire: false }; }
  // a key map the machine does not have leaves setKey a no-op, so an ALT on a CoCo 1/2 types nothing
  get layout() { return positionalKeys[this.m.profile.keyboard] || {}; }

  // ---------------- keyboard ----------------
  // a browser keydown: { key, code, shiftKey, repeat }; true when the machine took the key
  keydown(e) {
    if (e.key === 'Shift' && this.mode !== 'positional') { this.hostShift = true; this.publish(); return true; }
    if (this.joyKeys && this.joyKey(e, true)) return true;
    if (isModifier(e.key)) return this.modifier(e, true);
    if (e.ctrlKey || e.metaKey || e.altKey) return false;   // a browser shortcut, not ours to take
    const entry = this.machineKeys(e);
    if (!entry) return false;
    if (this.m.useStub && !e.repeat) this.pushStub(e, entry);
    const shift = entry.shift ?? this.hostShift;
    for (const [code, held] of this.heldKeys) if (code !== e.code && held.shift === !shift) this.heldKeys.delete(code);
    this.setMatrix(e.code, entry);
    return true;
  }
  keyup(e) {
    // any Shift release ends the host's Shift, whichever mode it went down in (a mode change while it is held must
    // not leave it stuck), and clears what a positional press of it holds
    if (e.key === 'Shift') this.hostShift = false;
    else if (this.joyKeys) this.joyKey(e, false);
    this.clearMatrix(e.code);
    return true;
  }
  // what one event holds on the machine: { keys, shift }, where shift is true or false when the character
  // decides the machine's SHIFT, and null when the host's Shift (or a SHIFT in keys) does
  machineKeys(e) {
    if (this.mode === 'positional') {
      const name = this.layout[e.code];
      return name ? { keys: [name], shift: null } : null;
    }
    // ENTER and CLEAR end or clear what is typed, so they roll like a typed character (RUN typed fast, ENTER pressed
    // with the N still down, must not lose the ENTER); the arrows, BREAK and the modifiers never roll
    if (SPECIAL[e.key]) return { keys: [SPECIAL[e.key]], shift: null, roll: SPECIAL[e.key] === 'ENTER' || SPECIAL[e.key] === 'CLEAR' };
    if (e.key.length !== 1) return null;
    const k = charToKeys(e.key);
    if (!k) return null;
    // letters and SPACE leave SHIFT to the host: a letter's case is the machine's own mode, and SPACE is the same
    // character either way, so a game's held Shift (with an arrow, say) stays down when SPACE fires
    // roll: a typed character, SPACE included, which the KeyQueue presses alone when it rolls in from the typed key
    // before (keyqueue.js); the arrows and BREAK never roll, so an arrow held with SPACE (a game moving and firing)
    // still goes down together at once
    return { keys: [k.key], shift: /^[A-Za-z ]$/.test(e.key) ? null : k.shift, roll: true };
  }
  modifier(e, down) {
    if (this.mode === 'positional') {
      const name = this.layout[e.code];
      if (!name) return false;
      if (down) this.setMatrix(e.code, { keys: [name], shift: null }); else this.clearMatrix(e.code);
      return true;
    }
    const name = SPECIAL[e.key];
    if (!name) return false;
    if (down) this.setMatrix(e.code, { keys: [name], shift: null }); else this.clearMatrix(e.code);
    return true;
  }
  pushStub(e, entry) {
    // the stub hands programs upper case, as BASIC's keyboard does, unless the program draws lower case itself
    // (the chat firmware: machine.stubKeepCase)
    const ch = e.key.length === 1 ? (this.m.stubKeepCase ? e.key : e.key.toUpperCase()) : '';
    const key = (this.mode === 'positional' || !ch) && entry.keys.length === 1 ? STUB_KEY_CODES[entry.keys[0]] : 0;
    const code = key || STUB_CODES[e.key] || (ch ? ch.charCodeAt(0) & 0x7F : 0);
    if (code) this.m.stubKeys.push(code);
  }
  // an on-screen key (js/ui/touch-keys.js) pressed or let go: machine key names (SHIFT first when it is held) and
  // the character code the no-ROM stub reads; independent of the keyboard mode, since there is no key position
  touch(id, keys, stubCode, down) {
    if (!down) { this.clearMatrix(`touch:${id}`); return; }
    if (this.m.useStub && stubCode) this.m.stubKeys.push(stubCode);
    this.setMatrix(`touch:${id}`, { keys, shift: null });
  }
  setMatrix(code, entry) { this.heldKeys.set(code, entry); this.publish(); }
  clearMatrix(code) { this.heldKeys.delete(code); this.publish(); }
  // hand the set of keys held now to the KeyQueue; it applies them at the next frame start, in order, so a
  // key pressed and released between two scans is not lost (js/machines/keyqueue.js)
  // SHIFT is the most recent held key's when its character fixes it; otherwise the host's Shift or a key that
  // holds SHIFT (an on-screen SHIFT, a positional Shift) decides
  // A typed character (translated mode, SPACE, ENTER and CLEAR included) is marked as one that rolls: the KeyQueue presses it alone when it
  // goes down while another is still held (keyqueue.js). The arrows, BREAK and the modifiers never roll, nor do the
  // keyboard joystick's keys, positional keys or touch keys.
  publish() {
    const held = new Set(), rolls = new Set();
    let shift = null, anyShift = this.hostShift;
    for (const { keys, shift: s, roll } of this.heldKeys.values()) {
      for (const k of keys) { if (k === 'SHIFT') anyShift = true; else { held.add(k); if (roll) rolls.add(k); } }
      shift = s;
    }
    if (shift === null ? anyShift : shift) held.add('SHIFT');
    this.keys.set(held, rolls);
  }
  releaseAll() {
    this.heldKeys.clear();
    this.hostShift = false;
    this.keyJoy = [new Set(), new Set()];
    this.keys.set(new Set());
  }

  // ---------------- keyboard joystick ----------------
  // true when the key belongs to the joystick, so it does not type
  joyKey(e, down) {
    const dir = PAD_KEYS[e.code] || ARROW_KEYS[e.code] || LETTER_KEYS[e.code];
    if (dir) {
      const joy = LETTER_KEYS[e.code] ? 1 : 0;
      const set = this.keyJoy[joy];
      if (down) set.add(e.code); else set.delete(e.code);
      const table = joy === 1 ? LETTER_KEYS : { ...PAD_KEYS, ...ARROW_KEYS };
      let x = 0, y = 0;
      for (const c of set) { const d = table[c]; if (d) { x += d[0]; y += d[1]; } }
      this.m.joy[joy][0] = axisValue(Math.sign(x));
      this.m.joy[joy][1] = axisValue(Math.sign(y));
      return true;
    }
    if (BUTTON_LEFT.has(e.code)) { this.m.fire[1] = down; return true; }
    if (BUTTON_RIGHT.has(e.code)) { this.m.fire[0] = down; return true; }
    return false;
  }

  // ---------------- gamepad ----------------
  // one gamepad frame from js/host/gamepad.js: two sticks in -1..1 and buttons as booleans
  setGamepad(joy, frame) {
    this.pads[joy] = frame;
    const [x, y] = frame.axes || [0, 0];
    this.player(`pad${joy}`, x, y, !!(frame.buttons && frame.buttons[BUTTON_MAP[joy]]));
    this.m.joy[joy][0] = stickAxis(x);
    this.m.joy[joy][1] = stickAxis(y);
    this.m.fire[joy] = !!(frame.buttons && frame.buttons[BUTTON_MAP[joy]]);
  }
  clearGamepad(joy) {
    this.pads[joy] = null;
    this.players.delete(`pad${joy}`);
    this.m.joy[joy][0] = 32; this.m.joy[joy][1] = 32;
    this.m.fire[joy] = false;
  }

  // ---------------- touch stick ----------------
  // The on-screen joystick (js/ui/touch-keys.js): one stick on the right joystick, joystick 0 - the one the
  // first gamepad drives (js/host/gamepad.js) - and its fire is fire[0] (PIA0 PA0, as the gamepad's is; see
  // cocopia.js, coco3.js). The vector is the pads' own, so the dead zone and the axis mapping are theirs;
  // lifting the finger centres it.
  // Nothing here is stored for snapshots: like a pad or a key, it is the host's, not the machine's.
  // Both go through the joystick hook (player) as the source 'touch': a push out of the dead zone or a FIRE press is
  // the person's input, once each, with the same hysteresis as a pad.
  // The port is the right joystick unless the panel says the left (setTouchPort: the person's choice, or the right
  // port holding a Hi-Res interface).
  touchStick(dx, dy) {
    if (!this.m) return;
    const [x, y] = stickVector(dx, dy);
    this.touchState.x = x; this.touchState.y = y;
    this.player('touch', x, y, this.touchState.fire);
    this.m.joy[this.touchPort][0] = stickAxis(x);
    this.m.joy[this.touchPort][1] = stickAxis(y);
  }
  touchStickRelease() { this.touchStick(0, 0); }
  // The D-pad: each axis -1, 0 or 1, a full push or none -- the machines' 0, 32 or 63 (axisValue), as a digital
  // joystick's switches give; no dead zone or scaling, as there is nothing in between to scale.
  touchDpad(x, y) {
    if (!this.m) return;
    this.touchState.x = x; this.touchState.y = y;
    this.player('touch', x, y, this.touchState.fire);
    this.m.joy[this.touchPort][0] = axisValue(x);
    this.m.joy[this.touchPort][1] = axisValue(y);
  }
  // the stick's FIRE: the joystick's button bit (PA0 for joystick 0, PA1 for joystick 1), through the same state a pad sets
  touchFire(down) {
    if (!this.m) return;
    this.touchState.fire = !!down;
    this.player('touch', this.touchState.x, this.touchState.y, this.touchState.fire);
    this.m.fire[this.touchPort] = !!down;
  }
  // which joystick the touch stick drives from now on: the one it drove is let go of first (centred, FIRE up), so a
  // change of port leaves nothing held on the old one
  setTouchPort(port) {
    const p = port === 1 ? 1 : 0;
    if (p === this.touchPort) return;
    if (this.m) { this.touchStickRelease(); this.touchFire(false); }
    this.touchPort = p;
  }

  // ---------------- mouse ----------------
  // an absolute position, 0..1 across the picture; Y grows downwards
  // it is also the machine's (machine.mouse), which a device or interface that reads the mouse's position
  // samples (js/machines/cocomax.js, the CoCo 3's Rat in js/machines/cocopia.js)
  setMouse(state) { this.mouse = Object.assign({ x: 0.5, y: 0.5, left: false, right: false }, state); if (this.m) this.m.mouse = this.mouse; }
  // relative motion, for a device that counts movement instead of position
  moveMouse(dx, dy) { this.mouseDx += dx; this.mouseDy += dy; }
  takeMouseMotion() { const d = [this.mouseDx, this.mouseDy]; this.mouseDx = this.mouseDy = 0; return d; }
}

export { HostInput, SPECIAL };
