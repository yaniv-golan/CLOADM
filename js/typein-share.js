/*
 * Type-ins: a shared BASIC program (a link whose lines are typed into BASIC: js/media/link.js, type.into 'basic') that opens "as a
 * type-in": instead of being loaded at once (Session.openSharedProgram's load_basic and LIST), it is typed into BASIC
 * line by line, the way a listing from a magazine was, with where it is from on its arrival card (js/ui/arrival.js):
 *   "A type-in from <source> · N lines" [Type it in] [Skip to the end]      ("A type-in · N lines" without a source)
 *   "Typing line i of N… A key on the machine types the rest at once." [Skip to the end]
 *   "All N lines are in. Type RUN to start it."
 * Type it in types the program's lines at POSTCARD_CPS characters a second of the machine's time (the postcard
 * replay's speed, js/postcard.js), and never a key before the machine has taken the one before. Through the keyboard
 * (BASIC) every key, Enter included, is a paced key (Typist.typePaced): held until the machine has read it, and given
 * again if it was not, so the rate is the keyboard's (lower than POSTCARD_CPS: one key per few frames) and nothing
 * rests on a timing assumption. Each line starts only once BASIC is ready for it: the Enter before it was read, and
 * the machine is reading the keyboard again (Typist's PACE.resumeScans reads, the rule Claude's paced typing keeps
 * after an Enter): BASIC busy storing a line reads no keys, and a key pressed then would be lost. The built-in
 * firmware takes key codes from a queue of its own that loses nothing (its keys are queued, one when the last was
 * taken). Skip to the end (or a key on the machine, js/ui/arrival.js) drops the pace: the rest goes in as fast
 * as the machine takes it, still a line at a time; if the machine reads no key for PACE.timeoutFrames frames then, the
 * type-in ends (its card goes): Skip always ends it. After an Enter, a machine that has not read the keyboard again
 * within PACE.timeoutFrames frames ends it too, typing or skipping: nothing waits forever. The person's own input to the machine meanwhile (an on-screen key,
 * a gamepad, the embed API's typing: Session.personInput) is a skip too, not the end of the arrival; a tape, disk or
 * program loaded meanwhile ends it (Session.endTypeIn). Nothing is typed until the person asks: the card waits.
 * Nothing of this is machine state (no snapshot holds it): a snapshot, a switch or a Reset ends the arrival and it.
 * The source is shown as text, never as markup (arrival.js sets textContent).
 * Browser-free.
 */
import { SessionError } from './errors.js';
import { PACE } from './machines/typist.js';
import { POSTCARD_CPS } from './postcard.js';
import { LINK_CREDIT_MAX as PROGRAM_SOURCE_MAX, isLinkCredit } from './media/link.js';

// what the page says (fixed wordings, UX-approved)
export const TYPEIN_TEXT = Object.freeze({
  field: 'Where it\'s from (optional)',
  placeholder: 'Dragon User, June 1983, p. 34',
  badSource: 'Use plain letters, digits and punctuation.',
  checkbox: 'Open it as a type-in (typed in line by line)',
  arrival: (source, n) => `A type-in${source ? ` from ${source}` : ''} · ${n} line${n === 1 ? '' : 's'}`,
  typing: (i, n) => `Typing line ${i} of ${n}… A key on the machine types the rest at once.`,
  done: (n) => (n === 1 ? 'The line is in. Type RUN to start it.' : `All ${n} lines are in. Type RUN to start it.`),
});

// A shared BASIC program's arrival card (js/ui/arrival.js), loaded (listed: true) or waiting for the BASIC ROM, with
// where it is from when the link says: "Someone sent you a BASIC program from <source> (N lines). It's listed below;
// type RUN to start it." Without a source it is the card's words as they were before sources.
export const programArrivalText = (lines, listed, source = null) => `Someone sent you a BASIC program${source ? ` from ${source}` : ''} (${lines} line${lines === 1 ? '' : 's'}).${listed ? ' It\'s listed below; type RUN to start it.' : ''}`;

// "Where it's from" as the person typed it -> the source a link carries (null when empty), or SessionError with the
// field's message. Spaces at the ends are dropped; the field's maxlength keeps it to PROGRAM_SOURCE_MAX.
export function sourceFromField(value) {
  const v = String(value == null ? '' : value).trim();
  if (!v) return null;
  // (the field's maxlength keeps a person under the limit: the longer case is only an API caller's)
  if (v.length > PROGRAM_SOURCE_MAX) throw new SessionError(`The source is too long: at most ${PROGRAM_SOURCE_MAX} characters (this one has ${v.length}).`);
  if (!isLinkCredit(v)) throw new SessionError(TYPEIN_TEXT.badSource);
  return v;
}

export class TypeIns {
  constructor(session) {
    this.s = session;
    // the arrival's type-in: { m, lines, line, char, paced, due, phase: 'chars' | 'resume', base, job (a paced key not
    // yet read), given (the key given), waitStub }
    this.run = null;
  }
  // A type-in arrives on m (Session.openSharedProgram, BASIC at its prompt): it waits for Type it in or Skip.
  // lines: the program's lines as text, each "NUMBER TEXT". Also callable on the built-in firmware (its line editor
  // echoes what is typed: tests/typein-share.test.js times the pace there).
  begin(m, lines) {
    this.stop();
    this.run = { m, lines: lines.slice(), line: 0, char: 0, paced: false, due: 0, phase: 'chars', base: 0, job: null, given: null, waitStub: false, waited: 0 };
  }
  // the arrival's type-in record (arrivedFromLink.typeIn), or null
  get card() { const a = this.s.arrivedFromLink; return a && a.typeIn ? a.typeIn : null; }
  // is the type-in still to finish (its card asks, or it is typing)? A key on the machine goes to it then
  get pending() { const c = this.card; return !!this.run && !!c && c.state !== 'done'; }
  setState(state, line = null) {
    const c = this.card;
    if (!c) return;
    const at = line == null ? c.line : line;
    if (c.state !== state || c.line !== at) { c.state = state; c.line = at; this.s.emit('arrival'); }
  }
  // Type it in: the lines at POSTCARD_CPS
  play() { if (!this.pending || this.run.paced) return; this.run.paced = true; this.run.due = 0; this.setState('typing', this.run.line + 1); }
  // Skip to the end (or a key during it): the rest as fast as the machine takes it, a line at a time
  skip() { if (!this.pending) return; this.run.paced = false; this.run.fast = true; this.setState('typing', Math.min(this.run.line + 1, this.run.lines.length)); }
  // (a paced key still held goes with it: its job ends, and nothing of it is typed later)
  // The type-in ends without its lines all in: nothing more is typed and its card goes (Skip on a machine that
  // reads no key; a tape, disk or program loaded meanwhile: Session.endTypeIn). The machine keeps what was typed.
  end() {
    this.stop();
    const a = this.s.arrivedFromLink;
    if (a && a.typeIn) { this.s.arrivedFromLink = null; this.s.emit('arrival'); }
  }
  // is the type-in still to finish on machine m (the person's input there goes to it: Session.personInput)?
  pendingOn(m) { return this.pending && this.run.m === m; }
  stop() { if (this.run && this.run.job && this.run.job.status === 'typing') { this.run.job.end('stopped'); this.run.m.typist.dropJob(this.run.job); } this.run = null; }
  // Give machine m the next key. Through the keyboard (BASIC) it is a paced key (Typist.typePaced): held until the
  // machine has read it, so a key BASIC was too busy to read (storing a long line, scrolling) is never lost, and the
  // next is not given until this one was really taken. The built-in firmware takes key codes from a queue of its own,
  // which loses nothing: there the key is queued.
  give(m, ch) {
    const r = this.run;
    r.given = ch;
    if (m.useStub) { this.s.queueText(ch, m); this.taken(); }
    else r.job = m.typist.typePaced(ch);
  }
  // the key given was taken: the next character, or after an Enter, the wait for BASIC to read the keyboard again
  taken() {
    const r = this.run;
    if (r.given === '\n') { r.phase = 'resume'; r.base = r.m.keyScans; r.waitStub = r.m.useStub; r.waited = 0; } else r.char++;
    r.given = null;
  }
  // every frame of machine m (Session.oneFrame)
  step(m) {
    const r = this.run;
    if (!r) return;
    if (r.m !== this.s.personMachine) { this.stop(); return; }   // switched away, or a snapshot replaced it
    if (r.m !== m) return;
    if (!this.card) { this.stop(); return; }                     // the arrival is over (a Reset, a switch)
    if (!r.paced && !r.fast) return;                             // waiting for Type it in
    if (r.paced) r.due = Math.min(r.due + POSTCARD_CPS / m.fps, 2);
    for (let n = 0; n < 512 && r.line < r.lines.length; n++) {
      if (r.job) {                                               // a paced key: until the machine has read it
        if (r.job.status === 'typing') break;
        const ok = r.job.consumed === r.job.requested;
        r.job = null;
        if (ok) this.taken();
        else if (r.fast) { this.end(); return; }                 // skipping, and the machine reads no key: Skip ends it
        else r.given = null;                                     // (not read: the same key is given again)
      }
      if (r.phase === 'resume') {                                // after an Enter: BASIC reads the keyboard again
        // (a machine that does not, for PACE.timeoutFrames frames, will not: the type-in ends, paced or skipping.
        // 300 frames: 6 s on a 50 Hz Dragon, 5 s on a 60 Hz CoCo or MC-10, the longest the page holds a person's
        // keys for a type-in that cannot go on; an unread key while skipping is bounded the same: the paced job's own
        // timeout)
        if (n === 0 && ++r.waited > PACE.timeoutFrames) { this.end(); return; }
        if (r.waitStub && m.stubKeys.length) break;              // (the stub: once it has taken the Enter)
        if (r.waitStub) { r.waitStub = false; r.base = m.keyScans; }
        if (m.keyScans - r.base < PACE.resumeScans) break;
        r.phase = 'chars'; r.line++; r.char = 0;
        if (r.line < r.lines.length) this.setState('typing', r.line + 1);
        continue;
      }
      if (m.useStub && m.stubKeys.length) break;                 // (the stub has not taken the last key yet)
      if (r.paced && r.due < 1) break;
      const l = r.lines[r.line];
      this.give(m, r.char < l.length ? l[r.char] : '\n');
      if (r.paced) r.due -= 1;
      if (r.job) break;
    }
    if (r.line >= r.lines.length) { this.stop(); this.setState('done', r.lines.length); }
  }
}
