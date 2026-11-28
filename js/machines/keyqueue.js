/*
 * Host key presses for the emulated keyboard matrix, in order and none lost.
 *
 * The host reports key changes at any moment, often several between two emulated frames when someone types
 * fast: a key pressed and released between two of the machine's keyboard scans would never be seen, and two
 * keys pressed in the same gap would reach the matrix together, in no order. So changes are queued and applied
 * at frame starts (step, called by the Session before each frame):
 *   - at most one new press a frame, in the order pressed;
 *   - a key stays down for at least `hold` frames, so the machine's scan (and BASIC's debounce) sees it;
 *   - a key pressed again is pressed only after it has been up for `gap` frames, so a double letter is two;
 *   - a press never overtakes an earlier change: keys overlap in the matrix only if they overlapped on the host
 *     (SHIFT is up before the next letter, a letter released before the next is pressed stays released);
 *     a release waits only for that key's own earlier changes, except a modifier's (SHIFT, CTRL, ALT): it waits
 *     until every earlier press has been down for `hold` frames, because those keys were pressed with it held
 *     (Shift held across "*+" and let go for the next ":" must not leave the "+" unshifted when the queue is
 *     behind the host).
 *   - a rolled character key is pressed alone: when a typed character (HostInput marks them: translated mode,
 *     a letter, digit, punctuation key, SPACE, ENTER or CLEAR; not the arrows, BREAK or a modifier) goes down while another typed
 *     character is still held, its press waits until that key is up and a frame has passed, for at most `roll`
 *     frames from when it could first have gone in; after that it goes down with the other still held, as a chord.
 *     Typing fast rolls one key into the next (A still down when D goes down), and BASIC's own keyboard scan can
 *     ignore a key that goes down while another is held: a Dragon 32 with its BASIC ROM lost the D of CLOAD
 *     typed that way, with D on the matrix for 5 frames and its column read 10 times. A key held longer than the
 *     window, as a game holds one, still chords, so a letter held with SPACE or another letter pressed (a game
 *     strafing and firing) goes down together after up to `roll` frames; SHIFT, CTRL, ALT, BREAK and the arrows (an
 *     arrow with SPACE) are never held back. A user's Dragon 32 also lost a rolled SPACE before SPACE was a typed
 *     character here, and the N of "typing" with a 4-frame window: a fast typist lets the earlier key go well after
 *     the next press. `roll` = 12 is the smallest window that keeps a roll apart when the earlier key is let go up
 *     to 200 ms after the next press at 60 Hz (a CoCo: 12 frames, 200 ms); at 50 Hz (a Dragon) 12 frames are 240 ms.
 * The no-ROM stub reads key codes from its own queue (Machine.stubKeys), not the matrix.
 * Not in snapshots: queued keys are host-side input, not machine state.
 */
const MODIFIERS = new Set(['SHIFT', 'CTRL', 'ALT']);

export class KeyQueue {
  constructor({ hold = 3, gap = 2, roll = 12 } = {}) {
    this.hold = hold;
    this.gap = gap;
    this.roll = roll;          // frames a rolled character key waits for the held one to go up (0: no waiting)
    this.want = new Set();     // keys the host holds now
    this.events = [];          // [name, down, rolls, frame a roll began waiting] not applied yet, in order
    this.down = new Map();     // key -> frame it went down in the matrix
    this.up = new Map();       // key -> frame it went up
    this.frame = 0;
    this.lastPress = -Infinity;   // the frame the latest press went into the matrix
    this.rollDown = new Set(); // typed character keys down in the matrix
    this.lastRollUp = -Infinity;  // the frame the latest of them went up
  }
  // the host now holds exactly these keys (matrix names, SHIFT included); rolls: those of them that are typed
  // characters, which a roll presses alone (HostInput, translated mode; nothing else names any)
  // (when several change at once: other keys go up before modifiers, and modifiers go down before other keys)
  set(names, rolls = null) {
    const next = new Set(names), mod = (k) => MODIFIERS.has(k);
    const ups = [...this.want].filter((k) => !next.has(k)), downs = [...next].filter((k) => !this.want.has(k));
    for (const k of [...ups.filter((k) => !mod(k)), ...ups.filter(mod)]) this.events.push([k, false, false]);
    for (const k of [...downs.filter(mod), ...downs.filter((k) => !mod(k))]) this.events.push([k, true, !mod(k) && !!rolls && rolls.has(k)]);
    this.want = next;
  }
  get pending() { return this.events.length; }
  // apply the changes that are due to machine m (setKey) at the start of a frame
  step(m) {
    this.frame++;
    const keep = [], blocked = new Set();
    let pressed = false, pressBlocked = false;
    for (const e of this.events) {
      const [k, down, rolls] = e;
      let ok;
      if (down) {
        ok = !pressBlocked && !pressed && !blocked.has(k) && !this.down.has(k) && !(this.frame - (this.up.get(k) ?? -Infinity) < this.gap);
        // a roll: another typed character still down, or one let go in this frame; wait for it, for at most `roll`
        // frames from the first frame the press could have gone in (e[3]), so a press behind another held back
        // gets the whole window too
        if (ok && rolls) {
          if (e[3] === undefined) e[3] = this.frame;
          if (this.frame - e[3] < this.roll) ok = this.lastRollUp !== this.frame && ![...this.rollDown].some((j) => j !== k);
        }
      } else {
        ok = !blocked.has(k) && this.down.has(k) && this.frame - this.down.get(k) >= this.hold
          && (!MODIFIERS.has(k) || (!pressBlocked && !pressed && this.frame - this.lastPress >= this.hold));
      }
      if (ok) {
        m.setKey(k, down);
        if (down) { this.down.set(k, this.frame); this.lastPress = this.frame; pressed = true; if (rolls) this.rollDown.add(k); }
        else { this.down.delete(k); this.up.set(k, this.frame); if (this.rollDown.delete(k)) this.lastRollUp = this.frame; }
      } else if (down || this.down.has(k) || blocked.has(k)) {
        keep.push(e);
        blocked.add(k);
        pressBlocked = true;     // later presses keep their place behind it
      }
    }
    this.events = keep;
  }
  // forget everything (machine reset or switch): the matrix is cleared by the machine
  clear() { this.want.clear(); this.events = []; this.down.clear(); this.up.clear(); this.lastPress = -Infinity; this.rollDown.clear(); this.lastRollUp = -Infinity; }
}
