/*
 * Type-ins: a shared BASIC program (the program link, js/media/snapshot.js, format version 2) that opens "as a
 * type-in": instead of being loaded at once (Session.openSharedProgram's load_basic and LIST), it is typed into BASIC
 * line by line, the way a listing from a magazine was, with where it is from on its arrival card (js/ui/arrival.js):
 *   "A type-in from <source> · N lines" [Type it in] [Skip to the end]      ("A type-in · N lines" without a source)
 *   "Typing line i of N… A key on the machine types the rest at once." [Skip to the end]
 *   "All N lines are in. Type RUN to start it."
 * Type it in types the program's lines at POSTCARD_CPS characters a second of the machine's time (the postcard
 * replay's speed, js/postcard.js), and never ahead of what the machine has taken (the keyboard's own rate, through the
 * matrix, is lower: Typist, one key per few frames); each line only once BASIC is ready for it, that is once every key
 * of the line before has been taken and the machine is reading the keyboard again (Typist's PACE.resumeScans reads,
 * the rule Claude's paced typing keeps after an Enter): BASIC busy storing a line reads no keys, and a key pressed
 * then is lost. Skip to the end (or a key on the machine, js/ui/arrival.js) drops the pace: the rest goes in as fast
 * as the machine takes it, still a line at a time. Nothing is typed until the person asks: the card waits.
 * Nothing of this is machine state (no snapshot holds it): a snapshot, a switch or a Reset ends the arrival and it.
 * The source is shown as text, never as markup (arrival.js sets textContent).
 * Browser-free.
 */
import { SessionError } from './errors.js';
import { PACE } from './machines/typist.js';
import { POSTCARD_CPS } from './postcard.js';
import { PROGRAM_SOURCE_MAX, isProgramSource } from './media/snapshot.js';

// what the page says (fixed wordings, UX-approved)
export const TYPEIN_TEXT = Object.freeze({
  field: 'Where it\'s from (optional)',
  placeholder: 'Dragon User, June 1983, p. 34',
  badSource: 'Use plain letters, digits and punctuation.',
  checkbox: 'Open it as a type-in (typed in line by line)',
  arrival: (source, n) => `A type-in${source ? ` from ${source}` : ''} · ${n} line${n === 1 ? '' : 's'}`,
  typing: (i, n) => `Typing line ${i} of ${n}… A key on the machine types the rest at once.`,
  done: (n) => `All ${n} line${n === 1 ? '' : 's'} are in. Type RUN to start it.`,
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
  if (v.length > PROGRAM_SOURCE_MAX) throw new SessionError(`A program's source is at most ${PROGRAM_SOURCE_MAX} characters.`);
  if (!isProgramSource(v)) throw new SessionError(TYPEIN_TEXT.badSource);
  return v;
}

export class TypeIns {
  constructor(session) {
    this.s = session;
    // the arrival's type-in: { m, lines, line, char, paced, due, phase: 'chars' | 'enter' | 'resume', base }
    this.run = null;
  }
  // A type-in arrives on m (Session.openSharedProgram, BASIC at its prompt): it waits for Type it in or Skip.
  // lines: the program's lines as text, each "NUMBER TEXT". Also callable on the built-in firmware (its line editor
  // echoes what is typed: tests/typein-share.test.js times the pace there).
  begin(m, lines) {
    this.stop();
    this.run = { m, lines: lines.slice(), line: 0, char: 0, paced: false, due: 0, phase: 'chars', base: 0 };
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
  stop() { this.run = null; }
  // has the machine taken every key given to it? (the stub's queue, or the typist's: a key being held is taken)
  static taken(m) { return m.useStub ? m.stubKeys.length === 0 : m.typist.queue.length === 0; }
  static idle(m) { return m.useStub ? m.stubKeys.length === 0 : !m.typist.busy; }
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
      if (r.phase === 'enter') {                                 // the Enter given: wait until it has been taken
        if (!TypeIns.idle(m)) break;
        r.phase = 'resume'; r.base = m.keyScans;
      }
      if (r.phase === 'resume') {                                // and until BASIC reads the keyboard again
        if (m.keyScans - r.base < PACE.resumeScans) break;
        r.phase = 'chars'; r.line++; r.char = 0;
        if (r.line < r.lines.length) this.setState('typing', r.line + 1);
        continue;
      }
      if (!TypeIns.taken(m) || (r.paced && r.due < 1)) break;
      const l = r.lines[r.line];
      if (r.char < l.length) { this.s.queueText(l[r.char], m); r.char++; } else { this.s.queueText('\n', m); r.phase = 'enter'; }
      if (r.paced) r.due -= 1;
    }
    if (r.line >= r.lines.length) { this.stop(); this.setState('done', r.lines.length); }
  }
}
