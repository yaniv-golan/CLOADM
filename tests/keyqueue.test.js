// Host typing reaches the machine with no keystroke lost and in order (js/machines/keyqueue.js, the Session's
// KeyQueue, fed by js/host/input.js). Keys are typed in bursts much faster than the machine scans: several
// key changes between two frames, presses overlapping the previous key, double letters, shifted characters.
//  - KeyQueue on its own: the hold, the re-press gap, one press a frame, order, SHIFT before its letter.
//  - The matrix on every family: after each frame start, the keys a program reads through the keyboard
//    rows (Machine.keyRowsForCols, what the PIA returns) are decoded back to text; it must be the text typed,
//    every key down for at least `hold` frames, with SHIFT already in its state when the key goes down.
//  - LIZA on the no-ROM stub (the case visitors meet first) on each 6809 family: the reply line holds exactly what was typed.
//    These checks are end to end only: on the stub, HostInput puts key codes straight into Machine.stubKeys,
//    which POLCAT reads, so the stub path doesn't go through the queue.
// Queued keys are not in snapshots: they are host-side input, not machine state (the matrix they set is).
const fs = require('fs');
const path = require('path');
const Emu = require('./load')();
const { HostInput } = require('../js/host/input.js');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };

// ---- KeyQueue alone, against a recording machine ----
{
  const log = [];
  const rec = { setKey: (k, d) => log.push(`${q.frame}:${k}${d ? '+' : '-'}`) };
  const q = new Emu.KeyQueue({ hold: 3, gap: 2 });
  // A down, A up, B down, B up, A down, A up, all before the first frame
  q.set(['A']); q.set([]); q.set(['B']); q.set([]); q.set(['A']); q.set([]);
  for (let i = 0; i < 20; i++) q.step(rec);
  check('a burst between two frames is applied in order, each key held 3 frames',
    log.join() === '1:A+,4:A-,4:B+,7:B-,7:A+,10:A-', log.join());
  check('nothing left pending', q.pending === 0);

  log.length = 0;
  const q2 = new Emu.KeyQueue({ hold: 3, gap: 2 });
  q2.set(['L']); q2.set([]); q2.set(['L']); q2.set([]);
  for (let i = 0; i < 20; i++) q2.step({ setKey: (k, d) => log.push(`${q2.frame}:${k}${d ? '+' : '-'}`) });
  check('a double letter is two presses, with the key up for the gap between them', log.join() === '1:L+,4:L-,6:L+,9:L-', log.join());

  log.length = 0;
  const q3 = new Emu.KeyQueue({ hold: 3, gap: 2 });
  q3.set(['H']); q3.set(['H', 'I']); q3.set(['I']); q3.set([]);   // rollover: I pressed before H released
  for (let i = 0; i < 20; i++) q3.step({ setKey: (k, d) => log.push(`${q3.frame}:${k}${d ? '+' : '-'}`) });
  check('keys that overlapped on the host overlap in the matrix, one press a frame', log.join() === '1:H+,2:I+,4:H-,5:I-', log.join());

  log.length = 0;
  const q4 = new Emu.KeyQueue({ hold: 3, gap: 2 });
  q4.set(['1', 'SHIFT']); q4.set([]); q4.set(['2']); q4.set([]);   // '!' then '2'
  for (let i = 0; i < 20; i++) q4.step({ setKey: (k, d) => log.push(`${q4.frame}:${k}${d ? '+' : '-'}`) });
  check('SHIFT goes down before its key and up after it, before the next key', log.join() === '1:SHIFT+,2:1+,4:SHIFT-,5:1-,5:2+,8:2-' || log.join() === '1:SHIFT+,2:1+,5:1-,5:SHIFT-,5:2+,8:2-', log.join());

  // a modifier let go in the frame right after a press made with it held stays down until that press has been
  // down `hold` frames: Shift held for a while, '2' pressed (") and Shift released straight after
  log.length = 0;
  const q6 = new Emu.KeyQueue({ hold: 3, gap: 2 });
  q6.set(['SHIFT']);
  for (let i = 0; i < 5; i++) q6.step({ setKey: (k, d) => log.push(`${q6.frame}:${k}${d ? '+' : '-'}`) });
  q6.set(['SHIFT', '2']);
  q6.step({ setKey: (k, d) => log.push(`${q6.frame}:${k}${d ? '+' : '-'}`) });
  q6.set(['2']);
  for (let i = 0; i < 10; i++) q6.step({ setKey: (k, d) => log.push(`${q6.frame}:${k}${d ? '+' : '-'}`) });
  check('SHIFT released right after a press made with it stays down `hold` frames after that press', log.join() === '1:SHIFT+,6:2+,9:SHIFT-', log.join());

  const q5 = new Emu.KeyQueue();
  q5.set(['A'], new Set(['A'])); q5.step({ setKey() {} }); q5.set([]); q5.set(['B']);   // A pressed as a typed character
  const rolledBefore = q5.rollDown.size;
  q5.clear();
  check('clear forgets pending changes and keys held, typed characters included', rolledBefore === 1 && q5.pending === 0 && q5.want.size === 0 && q5.down.size === 0 && q5.rollDown.size === 0, `rollDown ${rolledBefore} -> ${q5.rollDown.size}`);
}

// ---- a rolled typed character is pressed alone (KeyQueue `roll`, HostInput marks typed characters) ----
// A user's report: CLOAD typed fast on a Dragon 32 with its BASIC ROM, Shift held, lost the D, which went down
// one frame before A came up (tests/fixtures/keyboard/cload-roll.json, their key log). Through HostInput and the
// KeyQueue, frame by frame, against a recording machine: the matrix must have A up a frame before D goes down.
const ROLL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/keyboard/cload-roll.json'), 'utf8')).events;
// a host key event for a KeyboardEvent.code, with the host's Shift as given (the key a US layout gives)
const codeEvent = (code, shift) => {
  const key = code === 'ShiftLeft' ? 'Shift' : code === 'Space' ? ' ' : code === 'Enter' ? 'Enter' : code.startsWith('Arrow') ? code : code.startsWith('Key') ? (shift ? code[3] : code[3].toLowerCase()) : code;
  return { code, key, shiftKey: shift, repeat: false, ctrlKey: false, metaKey: false, altKey: false };
};
// play [frame, code, 'down'|'up'] events (frame numbers relative) into a HostInput on a recording machine; returns
// the matrix changes as { k, d, f } (f: the frame they went in, relative to the first event) and the host frame of each press
function rollPlay(events, { mode = 'translated', touch = false, queue = {}, joyKeys = false, onFrame = null } = {}) {
  const q = new Emu.KeyQueue(queue), log = [];
  const m = { profile: { keyboard: 'dragon' }, useStub: false, joy: [[32, 32], [32, 32]], fire: [false, false], setKey: (k, d) => log.push({ k, d, f: q.frame - 1 }) };
  const kb = new HostInput(m, q);
  kb.mode = mode;
  kb.joyKeys = joyKeys;
  let shift = false;
  const last = Math.max(...events.map((e) => e[0]));
  for (let f = 0; f <= last + 20; f++) {
    for (const [at, code, t] of events) if (at === f) {
      if (touch) { kb.touch(code, [code.replace(/^Key/, '')], 0, t === 'down'); continue; }
      if (code === 'ShiftLeft') shift = t === 'down';
      const e = codeEvent(code, shift);
      if (t === 'down') kb.keydown(e); else kb.keyup(e);
    }
    q.step(m);
    if (onFrame) onFrame(f, m);
  }
  return log;
}
const at = (log, k, d) => (log.find((e) => e.k === k && e.d === d) || { f: NaN }).f;
const bothDown = (log, a, b) => {   // a frame when keys a and b were both down in the matrix
  const down = new Set();
  for (let f = 0; f <= Math.max(...log.map((e) => e.f)); f++) {
    for (const e of log.filter((x) => x.f === f)) if (e.d) down.add(e.k); else down.delete(e.k);
    if (down.has(a) && down.has(b)) return true;
  }
  return false;
};
{
  const log = rollPlay(ROLL);
  const show = log.map((e) => `${e.f}:${e.k}${e.d ? '+' : '-'}`).join(' ');
  check('rolled CLOAD (the user\'s log): A is up before D goes down, D a frame after A', at(log, 'A', false) === 49 && at(log, 'D', true) === 50, show);
  check('rolled CLOAD: A and D are never down together', !bothDown(log, 'A', 'D'), show);
  check('rolled CLOAD: every letter in order, once, and SHIFT down from the first to the last',
    log.filter((e) => e.d && e.k !== 'SHIFT').map((e) => e.k).join('') === 'CLOAD'
      && log.filter((e) => e.k === 'SHIFT').map((e) => `${e.k}${e.d ? '+' : '-'}`).join() === 'SHIFT+,SHIFT-'
      && at(log, 'SHIFT', false) > at(log, 'D', false), show);
  check('rolled CLOAD: a letter typed with nothing else held goes down the frame after its press (SHIFT never makes it wait)',
    at(log, 'C', true) === 10 && at(log, 'L', true) === 21 && at(log, 'O', true) === 31 && at(log, 'A', true) === 43, show);
  const old = rollPlay(ROLL, { queue: { roll: 0 } });
  check('without the roll window (roll: 0) the same events overlap A and D, as the user\'s matrix did: the fixture shows the bug',
    bothDown(old, 'A', 'D') && at(old, 'D', true) === 48, old.map((e) => `${e.f}:${e.k}${e.d ? '+' : '-'}`).join(' '));
}
{
  // a held key is a chord after the window: A held 30 frames, D pressed 5 frames in
  const log = rollPlay([[0, 'KeyA', 'down'], [5, 'KeyD', 'down'], [30, 'KeyA', 'up'], [35, 'KeyD', 'up']]);
  check('a letter held past the window chords: D waits 12 frames, then goes down with A still held',
    at(log, 'D', true) === 17 && bothDown(log, 'A', 'D'), log.map((e) => `${e.f}:${e.k}${e.d ? '+' : '-'}`).join(' '));
}
{
  // let go just before the next key goes down, both inside A's hold: A goes up, a frame passes, D goes down
  const log = rollPlay([[0, 'KeyA', 'down'], [1, 'KeyA', 'up'], [1, 'KeyD', 'down'], [2, 'KeyD', 'up']]);
  check('a letter let go just before the next is up a full frame before the next goes down',
    at(log, 'A', false) === 3 && at(log, 'D', true) === 4, log.map((e) => `${e.f}:${e.k}${e.d ? '+' : '-'}`).join(' '));
}
{
  // the named keys never roll: an arrow held and SPACE pressed (a game moving and firing) go together at once
  const log = rollPlay([[0, 'ArrowLeft', 'down'], [3, 'Space', 'down'], [20, 'Space', 'up'], [22, 'ArrowLeft', 'up']]);
  check('an arrow held and SPACE pressed: SPACE goes down the next frame, with the arrow held', at(log, 'SPACE', true) === 3 && bothDown(log, 'LEFT', 'SPACE'), log.map((e) => `${e.f}:${e.k}${e.d ? '+' : '-'}`).join(' '));
  // SPACE is a typed character: with a letter held past the window it chords after waiting the window's 12 frames
  const log2 = rollPlay([[0, 'KeyA', 'down'], [3, 'Space', 'down'], [30, 'Space', 'up'], [32, 'KeyA', 'up']]);
  check('a letter held and SPACE pressed: SPACE waits 12 frames, then goes down with the letter held', at(log2, 'SPACE', true) === 15 && bothDown(log2, 'A', 'SPACE'), log2.map((e) => `${e.f}:${e.k}${e.d ? '+' : '-'}`).join(' '));
  // ENTER rolls like a typed character: RUN typed fast, ENTER pressed with the N still down, goes in a frame after
  // the N is up; an arrow held with ENTER (a named key that does not roll) still goes down at once
  const log5 = rollPlay([[0, 'KeyR', 'down'], [3, 'KeyR', 'up'], [5, 'KeyU', 'down'], [8, 'KeyU', 'up'], [10, 'KeyN', 'down'], [14, 'Enter', 'down'], [17, 'KeyN', 'up'], [20, 'Enter', 'up']]);
  check('RUN with a rolled ENTER: ENTER goes down alone, a frame after the N is up',
    !bothDown(log5, 'N', 'ENTER') && at(log5, 'ENTER', true) === at(log5, 'N', false) + 1, log5.map((e) => `${e.f}:${e.k}${e.d ? '+' : '-'}`).join(' '));
  // CLEAR (Home) rolls too: a letter held, CLEAR pressed before it is let go, goes in a frame after the letter is up
  const log7 = rollPlay([[0, 'KeyA', 'down'], [4, 'Home', 'down'], [7, 'KeyA', 'up'], [10, 'Home', 'up']]);
  check('a letter held and CLEAR rolled in: CLEAR goes down alone, a frame after the letter is up',
    !bothDown(log7, 'A', 'CLEAR') && at(log7, 'CLEAR', true) === at(log7, 'A', false) + 1, log7.map((e) => `${e.f}:${e.k}${e.d ? '+' : '-'}`).join(' '));
  const log6 = rollPlay([[0, 'ArrowLeft', 'down'], [3, 'Enter', 'down'], [8, 'Enter', 'up'], [10, 'ArrowLeft', 'up']]);
  check('an arrow held and ENTER pressed: ENTER goes down the next frame with the arrow held (arrows do not roll)', at(log6, 'ENTER', true) === 3 && bothDown(log6, 'LEFT', 'ENTER'), log6.map((e) => `${e.f}:${e.k}${e.d ? '+' : '-'}`).join(' '));
  // the keyboard joystick owns Space (the left joystick's fire button): with it on, Space pressed while a letter is
  // held fires on the frame it goes down and never reaches the matrix, rolled or not
  const fires = [];
  const log4 = rollPlay([[0, 'KeyL', 'down'], [3, 'Space', 'down'], [5, 'KeyL', 'up'], [8, 'Space', 'up']], { joyKeys: true, onFrame: (f, m) => { if (m.fire[1]) fires.push(f); } });
  check('keyboard joystick on: Space held over a typed L is fire at once (frames 3-7) and never a matrix key; L still types',
    fires.join() === '3,4,5,6,7' && !log4.some((e) => e.k === 'SPACE') && at(log4, 'L', true) === 0, `fire ${fires.join()}; ${log4.map((e) => `${e.f}:${e.k}${e.d ? '+' : '-'}`).join(' ')}`);
  // "A B" typed fast, SPACE rolled in from A and B rolled in from SPACE: each goes down alone, a frame after the one before is up
  const log3 = rollPlay([[0, 'KeyA', 'down'], [4, 'Space', 'down'], [5, 'KeyA', 'up'], [9, 'KeyB', 'down'], [10, 'Space', 'up'], [14, 'KeyB', 'up']]);
  check('"A B" with a rolled SPACE: A, SPACE and B each go down alone, a frame after the key before is up',
    !bothDown(log3, 'A', 'SPACE') && !bothDown(log3, 'SPACE', 'B') && at(log3, 'SPACE', true) === at(log3, 'A', false) + 1 && at(log3, 'B', true) === at(log3, 'SPACE', false) + 1
      && log3.filter((e) => e.d).map((e) => e.k).join() === 'A,SPACE,B', log3.map((e) => `${e.f}:${e.k}${e.d ? '+' : '-'}`).join(' '));
}
{
  // positional mode and the on-screen keys keep the host's overlap: only translated typing rolls
  const pos = rollPlay(ROLL, { mode: 'positional' });
  check('positional mode: the same events keep A and D overlapping (no roll)', at(pos, 'D', true) === 48 && bothDown(pos, 'A', 'D'), pos.map((e) => `${e.f}:${e.k}${e.d ? '+' : '-'}`).join(' '));
  const touch = rollPlay(ROLL.filter((e) => e[1] !== 'ShiftLeft'), { touch: true });
  check('on-screen keys: the same presses keep A and D overlapping (no roll)', at(touch, 'D', true) === 48 && bothDown(touch, 'A', 'D'), touch.map((e) => `${e.f}:${e.k}${e.d ? '+' : '-'}`).join(' '));
}

// ---- the matrix as programs read it, on every family ----
// press, release, next press ... with a few changes in each 1/300 s; `overlap` presses the next key first
function hostEventsFor(text, overlap) {
  const ev = [];
  const chars = [...text];
  let i = 0;
  while (i < chars.length) {
    const a = chars[i], b = chars[i + 1];
    const shiftA = !!(Emu.charToKeys(a) || {}).shift;
    if (overlap && b && a.toUpperCase() !== b.toUpperCase() && !shiftA && !(Emu.charToKeys(b) || {}).shift) {
      ev.push(['down', a], ['down', b], ['up', a], ['up', b]); i += 2;
    } else { ev.push(['down', a], ['up', a]); i++; }
  }
  return ev;
}
const keyEvent = (ch) => ({ key: ch === '\n' ? 'Enter' : ch, code: ch === '\n' ? 'Enter' : `Key${ch.charCodeAt(0)}`, repeat: false, ctrlKey: false, metaKey: false, altKey: false });

function typeFast(s, kb, text, overlap, perAdvance = 5) {
  const ev = hostEventsFor(text, overlap);
  const frameMs = 1000 / s.shownMachine.fps;
  for (let i = 0; i < ev.length; i += perAdvance) {
    for (const [what, ch] of ev.slice(i, i + perAdvance)) { if (what === 'down') kb.keydown(keyEvent(ch)); else kb.keyup(keyEvent(ch)); }
    s.advance(frameMs + 0.001);
  }
}

// run frames until the queue is empty and a few more
function drain(s) {
  for (let i = 0; i < 2000 && s.keys.pending; i++) s.advance(1000 / s.shownMachine.fps + 0.001);
  for (let i = 0; i < 10; i++) s.advance(1000 / s.shownMachine.fps + 0.001);
}

// the keys a program reads now: for each column driven low on its own, the rows pulled low
function matrixKeys(m) {
  const down = new Set();
  for (const [name, [r, c]] of Object.entries(m.keyPos)) if (m.keyRowsForCols(0xFF & ~(1 << c)) & (1 << r)) down.add(name);
  return down;
}
const PLAIN = new Set('0123456789:;,-./@ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''));
const SHIFTED = {};
for (let c = 32; c < 127; c++) { const ch = String.fromCharCode(c); const k = Emu.charToKeys(ch); if (k && k.shift && !SHIFTED[k.key]) SHIFTED[k.key] = ch; }

for (const id of ['dragon64', 'coco', 'coco3', 'mc10']) {
  for (const overlap of [false, true]) {
    const s = new Emu.Session();
    s.switchMachine(id);
    const m = s.shownMachine;
    const kb = new HostInput(m, s.keys);
    const text = 'HELLO, WORLD! I TYPE "FAST" 1122 TOO\n';
    // watch the matrix at every frame start, after the queue has run
    let prev = new Set(), decoded = '', minHold = Infinity, frame = 0;
    const since = new Map(), orig = m.runFrame.bind(m);
    m.runFrame = () => {
      frame++;
      const now = matrixKeys(m);
      for (const k of prev) if (!now.has(k) && k !== 'SHIFT') minHold = Math.min(minHold, frame - since.get(k));
      for (const k of now) if (!prev.has(k)) {
        since.set(k, frame);
        if (k === 'SHIFT') continue;
        const sh = now.has('SHIFT');
        decoded += k === 'ENTER' ? '\n' : k === 'SPACE' ? ' ' : sh && SHIFTED[k] ? SHIFTED[k] : PLAIN.has(k) ? k : `<${k}>`;
      }
      prev = now;
      return orig();
    };
    typeFast(s, kb, text, overlap);
    drain(s);
    const tag = `${id}${overlap ? ', overlapping presses' : ''}`;
    check(`${tag}: the matrix spells exactly what was typed`, decoded === text, JSON.stringify(decoded));
    check(`${tag}: every key stays down at least 3 frames`, minHold >= 3, `min ${minHold}`);
    check(`${tag}: all keys up at the end, nothing pending`, matrixKeys(m).size === 0 && s.keys.pending === 0);
  }
}

// ---- LIZA on the no-ROM stub, each 6809 family (end to end; the stub's key codes bypass the queue) ----
const liza = new Uint8Array(fs.readFileSync(path.join(__dirname, '../examples/liza.bin')));
for (const id of ['dragon64', 'coco', 'coco3']) {
  const s = new Emu.Session();
  s.switchMachine(id);
  s.load('liza.bin', liza, { remember: false });
  const kb = new HostInput(s.shownMachine, s.keys);
  for (let i = 0; i < 120; i++) s.advance(1000 / s.shownMachine.fps + 0.001);
  const typed = 'I feel happy, really';
  typeFast(s, kb, typed, true, 8);
  drain(s);
  const line = s.screenText().find((l) => l.includes('I FEEL')) || '';
  check(`${id}: LIZA shows a fast burst exactly`, line.includes(typed.toUpperCase()) && !line.includes(typed.toUpperCase() + typed[typed.length - 1].toUpperCase()), JSON.stringify(line));
}

// ---- reset and machine switch forget queued keys ----
{
  const s = new Emu.Session();
  s.switchMachine('dragon64');
  const kb = new HostInput(s.shownMachine, s.keys);
  kb.keydown(keyEvent('A')); kb.keyup(keyEvent('A')); kb.keydown(keyEvent('B'));
  s.reset();
  check('reset drops queued keys', s.keys.pending === 0);
  kb.keyup(keyEvent('B'));
  s.advance(1000 / s.shownMachine.fps + 0.001);
  check('a release after the reset does not press anything', matrixKeys(s.shownMachine).size === 0 && s.keys.pending === 0);
  kb.keydown(keyEvent('A'));
  s.switchMachine('coco');
  check('a machine switch drops them', s.keys.pending === 0 && s.keys.down.size === 0);
}

console.log(fail ? `${fail} FAILED` : 'all passed');
process.exitCode = fail ? 1 : 0;
