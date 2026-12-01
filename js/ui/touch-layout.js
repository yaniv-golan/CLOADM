/*
 * The on-screen keys' layout, what each key sends and how a touch arms and commits one (armedKey, which touches only
 * the button it is given), without a page: shared by the page's panel (js/ui/touch-keys.js)
 * and the side-panel connector's view (connector/view/touch.js), so both type the same keys the same way.
 */
import { charToKeys } from '../machines/keyboards.js';

// label -> machine key name, and the code the stub reads (ASCII; the arrows as BASIC's codes)
export const SPECIAL = Object.freeze({
  '↑': ['UP', 94], '↓': ['DOWN', 10], '←': ['LEFT', 8], ENTER: ['ENTER', 13], SPACE: ['SPACE', 32],
  '→': ['RIGHT', 9], BREAK: ['BREAK', 3], CLEAR: ['CLEAR', 12],
});
// the character SHIFT + key types (the Dragon layout's shifted symbols), for the stub
export const SHIFTED = {};
for (let c = 32; c < 127; c++) { const ch = String.fromCharCode(c), k = charToKeys(ch); if (k && k.shift && !SHIFTED[k.key]) SHIFTED[k.key] = ch; }
Object.freeze(SHIFTED);

// the split thumb keyboard (a phone held sideways) and the ten-column one; '_' is the space bar
export const SPLIT = Object.freeze({
  left: ['1 2 3 4 5 6', '↑ Q W E R T', '↓ A S D F G', 'SHIFT Z X C V B', '_'],
  right: ['7 8 9 0 : -', 'Y U I O P @', 'H J K L ; ENTER', 'N M , . / ←', '_ SHIFT'],
});
// (→ after ←; with it the bottom row overflowed at 320 px, so @ ends the third row)
export const FULL = Object.freeze(['1 2 3 4 5 6 7 8 9 0', 'Q W E R T Y U I O P', 'A S D F G H J K L ; @', 'Z X C V B N M , . /', 'SHIFT ↑ ↓ ← → _ : - ENTER']);
// the side-panel connector's joystick strip (connector/view/touch.js): the keys a game that asks "PRESS Y OR N"
// wants, and the space bar most use to start; ABC opens the full keyboard for one key, then back to the stick. (The
// page's Joystick has the Arrows layout's keys instead: SPACE, ENTER and ABC, PAD_KEYS.)
export const STRIP = Object.freeze(['SPACE', 'ENTER', 'BREAK', '1', '2', 'Y', 'N', 'ABC']);
export const SHORT = Object.freeze({ SPACE: 'SPC', ENTER: 'ENT', BREAK: 'BRK' });
// Pad mode: a D-pad (two rows; '' is a corner), and SPACE, ENTER, the running program's own extra keys
// (Session.programControls: Minesweeper's F) and ABC, the full keyboard for one key. No BREAK on the pad.
export const DPAD = Object.freeze([Object.freeze(['', '↑', '']), Object.freeze(['←', '↓', '→'])]);
export const PAD_KEYS = Object.freeze(['SPACE', 'ENTER']);
export const ARROW_NAMES = Object.freeze({ '↑': 'Up', '↓': 'Down', '←': 'Left', '→': 'Right' });
// The thumb stick (a program whose controls say `thumb`: WYRMFIRE): a round pad whose centre is its rest, pressing the
// arrow keys in eight directions. Inside THUMB_DEAD of its radius nothing is pressed; past it, the direction is the
// nearest of the eight (45° sectors centred on the four arrows and the four diagonals). -> the key names, vertical first
export const THUMB_DEAD = 0.2;
const THUMB_DIRS = Object.freeze([['RIGHT'], ['UP', 'RIGHT'], ['UP'], ['UP', 'LEFT'], ['LEFT'], ['DOWN', 'LEFT'], ['DOWN'], ['DOWN', 'RIGHT']]);
export function thumbKeys(dx, dy, radius, dead = THUMB_DEAD) {
  if (!(radius > 0) || Math.hypot(dx, dy) < dead * radius) return [];
  const sector = ((Math.round(Math.atan2(-dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
  return [...THUMB_DIRS[sector]];
}
// what each thumbKeys direction is on a joystick's two axes: -1, 0 or 1 each (up is -1: the machines' 0 is up)
export function dirAxes(names) {
  const has = (k) => names.includes(k);
  return [has('LEFT') ? -1 : has('RIGHT') ? 1 : 0, has('UP') ? -1 : has('DOWN') ? 1 : 0];
}
// the panel's modes, in the switch's order: 'pad' is the switch's Arrows and 'joystick' its Joystick
// (the stored values and ?touch= keep their first names)
export const MODES = Object.freeze(['keys', 'pad', 'joystick']);
// The on-screen joystick's own settings, remembered per program and machine (touchJoy.<machine>[.<program>]): which
// port it is (0 the right joystick, most games'; 1 the left), its shape ('dpad': a full push in eight directions;
// 'analogue': as far as the finger drags) and whether FIRE stands on the left (the D-pad then on the right).
export const JOY_DEFAULTS = Object.freeze({ port: 0, shape: 'dpad', fireLeft: false });
// a stored value (JSON text, or anything) -> the settings, every field checked and the defaults for the rest
export function joySettings(v) {
  let o = null;
  try { o = typeof v === 'string' ? JSON.parse(v) : v; } catch (e) { o = null; }
  if (!o || typeof o !== 'object') o = {};
  return { port: o.port === 1 ? 1 : 0, shape: o.shape === 'analogue' ? 'analogue' : 'dpad', fireLeft: o.fireLeft === true };
}
// How many joystick comparator reads (the machine's joyProbe: js/machines/cocopia.js) since a program started say it
// reads the joystick: a joystick routine makes several for each axis (a DAC step, then PA7), a stray read one.
export const JOY_READS = 8;
// the words under the pad for the settings in force: "Right joystick · D-pad"
export const joySummary = (j) => `${j.port === 1 ? 'Left' : 'Right'} joystick · ${j.shape === 'analogue' ? 'Analogue stick' : 'D-pad'}`;
// The mode a program opens in, from what it is played with (Session.programControls, or null): the arrows -> Arrows, a
// joystick -> Joystick, the keyboard (LIZA, BASIC, anything else) -> Keys
export const programMode = (controls) => (!controls ? 'keys' : controls.input === 'arrows' ? 'pad' : controls.input === 'joystick' ? 'joystick' : 'keys');
// a key is committed when the finger lifts, or after HOLD_MS still; moving MOVE_PX first cancels it
export const HOLD_MS = 100, MOVE_PX = 10;

// An on-screen key's touch, the same on the page's panel and the connector's view: a finger that lands on the key ARMS
// it (onArm; it shows pressed, class "down"); the key COMMITS (onCommit) when the finger lifts where it went down (a
// tap) or stays HOLD_MS (a hold, for games). A finger that moves more than MOVE_PX first, or a touch the browser takes
// away (pointercancel or lost capture: it scrolled), cancels it: onEnd(false), and the machine never sees the key.
// Once committed the key is held until the finger lifts, however it wobbles: then onEnd(true). A second finger on a
// key already down is ignored. -> the key's commit, for a caller that commits it early (a chord). No DOM beyond the
// button it is given.
export function armedKey(b, { onArm = () => {}, onCommit, onEnd }) {
  let armed = null;   // { pointerId, x, y, timer, committed }
  const commit = () => {
    clearTimeout(armed.timer);
    armed.committed = true;
    onCommit();
  };
  const end = () => {
    const was = armed;
    armed = null;
    clearTimeout(was.timer);
    b.classList.remove('down');
    onEnd(was.committed);
  };
  const mine = (e) => armed && e.pointerId === armed.pointerId;
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (armed) return;   // a second finger on a key already down
    try { b.setPointerCapture(e.pointerId); } catch (err) { /* not a pointer that can be captured */ }
    armed = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, committed: false, timer: setTimeout(commit, HOLD_MS) };
    b.classList.add('down');
    onArm();
  });
  b.addEventListener('pointermove', (e) => { if (mine(e) && !armed.committed && Math.hypot(e.clientX - armed.x, e.clientY - armed.y) > MOVE_PX) end(); });
  b.addEventListener('pointerup', (e) => { if (!mine(e)) return; if (!armed.committed) commit(); end(); });
  for (const ev of ['pointercancel', 'lostpointercapture']) b.addEventListener(ev, (e) => { if (mine(e)) end(); });
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  return commit;
}

// What a key sends: the machine key names (SHIFT first while SHIFT is on) and the code the no-ROM stub reads.
// label is a key's label ('_' is SPACE). -> { names, code }
export function keyPress(label, shift = false) {
  const t = label === '_' ? 'SPACE' : label;
  const sp = SPECIAL[t], name = sp ? sp[0] : t;
  let code = sp ? sp[1] : t.charCodeAt(0);
  if (shift && !sp && SHIFTED[name]) code = SHIFTED[name].charCodeAt(0);
  return { names: shift ? ['SHIFT', name] : [name], code };
}
