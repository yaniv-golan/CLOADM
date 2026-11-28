// Run: node tests/keyboard-rollover.test.js
//
// Typing fast rolls one key into the next: the next key goes down before the last one comes up. A user's report:
// CLOAD typed that way on a Dragon 32 with its BASIC ROM, Shift held for the capitals, lost the D. Their key log
// (tests/fixtures/keyboard/cload-roll.json) shows D on the matrix for 5 frames with its column read 10 times, so the
// machine's own keyboard routine ignored a key pressed while another (A) was still down. The host now presses a
// rolled typed character alone (js/machines/keyqueue.js `roll`, js/host/input.js), keeping a held key a chord.
//
// No ROM may be used here (AGENTS.md section 1). The oracle is our key-echo firmware (tools/keyecho/gen-keyecho.js)
// in two forms: the plain scan, which takes every newly pressed key, and STRICT, our own model of a routine that
// ignores a key pressed while another key (SHIFT aside) is down. Strict is not the Dragon's ROM: it reproduces
// the failure the user saw, so the test can see the bug (checked below with the roll window off).
//
// On the Dragon 32 and the Dragon 64, through HostInput and the Session's KeyQueue, frame by frame:
//  * the user's events, replayed: both firmwares show CLOAD (in inverse: SHIFTed letters); with the roll window
//    off, the strict firmware shows CLOA, as the user's Dragon did;
//  * the same word typed without Shift, and 20 seeded human-like timings (each next key 40-150 ms after the last,
//    the last let go from 30 ms before to 200 ms after it, as a fast typist's long dwell does): the strict firmware
//    shows every letter;
//  * "A B" with SPACE rolled in from A and B from SPACE shows all three (with the window off, strict loses them), and so
//    does the user's CLOAD followed by a rolled SPACE and X (CLOAD X);
//  * "typing" with the I let go 150 ms after the N is pressed (a user's Dragon 32 lost that N with a 4-frame window),
//    and "this is a test of fast typing" with every key let go 100-200 ms after the next press, on the Dragons and
//    the CoCo; on the CoCo (60 Hz) an I let go exactly 200 ms after the N needs the whole 12-frame window;
//  * "RUN" with ENTER pressed while the N is still down keeps the ENTER (Dragon 32 and CoCo; lost with the window off);
//  * a held letter is still a chord: A held 600 ms with D pressed 100 ms in reaches the matrix with both down,
//    and the plain firmware shows AD.
const fs = require('fs');
const path = require('path');
const Emu = require('./load')();
const { HostInput } = require('../js/host/input.js');
const { keyechoBinary, expectedCodes } = require('../tools/keyecho/gen-keyecho.js');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };

const ROLL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/keyboard/cload-roll.json'), 'utf8')).events;
const SPACE = 0x60;
const show = (codes) => codes.map((v) => { const c = v & 0x3F, t = String.fromCharCode(c < 32 ? c + 64 : c); return v === SPACE ? '.' : v & 0x40 ? t : `[${t}]`; }).join('');

// a Session on `id` running key-echo (strict or plain) in place of BASIC, with a HostInput on it
function echo(id, strict, queue) {
  const s = new Emu.Session({ store: Emu.memoryStore() });
  s.switchMachine(id);
  if (queue) Object.assign(s.keys, queue);
  s.load('keyecho.bin', keyechoBinary(Emu, id, { strict }), { remember: false });
  // the firmware reads the matrix, as BASIC does: the host's keys go there, not into the no-ROM stub's queue
  Object.defineProperty(s.shownMachine, 'useStub', { value: false });
  s.runFrames(10);
  return { s, m: s.shownMachine, kb: new HostInput(s.shownMachine, s.keys) };
}
const hostEvent = (code, shift) => ({
  code, key: code === 'ShiftLeft' ? 'Shift' : code === 'Space' ? ' ' : code.startsWith('Key') ? (shift ? code[3] : code[3].toLowerCase()) : code,
  shiftKey: shift, repeat: false, ctrlKey: false, metaKey: false, altKey: false,
});
// play [frame, code, 'down'|'up'] events, one emulated frame per frame number, then let the queue drain
function play({ s, kb }, events) {
  let shift = false;
  const last = Math.max(...events.map((e) => e[0]));
  for (let f = 0; f <= last; f++) {
    for (const [at, code, t] of events) if (at === f) {
      if (code === 'ShiftLeft') shift = t === 'down';
      if (t === 'down') kb.keydown(hostEvent(code, shift)); else kb.keyup(hostEvent(code, shift));
    }
    s.runFrames(1);
  }
  for (let i = 0; i < 400 && s.keys.pending; i++) s.runFrames(1);
  s.runFrames(10);
}
const screen = (m, n) => [...m.ram.slice(m.profile.textScreen || 0x400, (m.profile.textScreen || 0x400) + n)];
// the screen must hold exactly `want` (VDG codes) and nothing after it
const shows = (m, want) => screen(m, want.length + 2).join() === [...want, SPACE, SPACE].join();

// A seeded generator (mulberry32) so the human-like timings are the same on every run
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// a word typed as frame events: key i goes down at the sum of gaps before it and comes up overlaps[i] ms after key
// i+1 goes down (negative: before it), at least a frame after its own press; the last is held `last` ms
function typed(word, fps, gaps, overlaps, last) {
  const ev = [], f = (ms) => Math.round(ms * fps / 1000), downs = [];
  let t = 0;
  for (let i = 0; i < word.length; i++) { downs.push(t); t += gaps[i]; }
  [...word].forEach((ch, i) => {
    const code = `Key${ch.toUpperCase()}`, up = i < word.length - 1 ? downs[i + 1] + overlaps[i] : downs[i] + last;
    ev.push([f(downs[i]), code, 'down'], [Math.max(f(downs[i]) + 1, f(up)), code, 'up']);
  });
  return ev.sort((a, b) => a[0] - b[0] || (a[2] === 'up' ? -1 : 1));
}

for (const id of ['dragon32', 'dragon64']) {
  const CLOAD = expectedCodes('CLOAD');   // typed with Shift: SHIFTed letters, inverse on the screen
  for (const strict of [true, false]) {
    const e = echo(id, strict);
    play(e, ROLL);
    check(`${id}, ${strict ? 'strict' : 'plain'} key-echo: the user's rolled CLOAD (Shift held) shows every letter`, shows(e.m, CLOAD), show(screen(e.m, 8)));
  }
  {
    const e = echo(id, true, { roll: 0 });
    play(e, ROLL);
    check(`${id}, strict key-echo, roll window off: the D is lost, as on the user's Dragon (the test sees the bug)`,
      shows(e.m, CLOAD.slice(0, 4)), show(screen(e.m, 8)));
  }
  {
    // "A B" typed fast: SPACE rolled in from A, B rolled in from SPACE (a user's Dragon 32 lost such a SPACE)
    const ab = [[0, 'KeyA', 'down'], [4, 'Space', 'down'], [5, 'KeyA', 'up'], [9, 'KeyB', 'down'], [10, 'Space', 'up'], [14, 'KeyB', 'up']];
    const e = echo(id, true);
    play(e, ab);
    check(`${id}, strict key-echo: "A B" with a rolled SPACE shows all three characters`, shows(e.m, expectedCodes('a b')), show(screen(e.m, 6)));
    const off = echo(id, true, { roll: 0 });
    play(off, ab);
    check(`${id}, strict key-echo, roll window off: the rolled SPACE and B are lost (the test sees the bug)`, shows(off.m, expectedCodes('a')), show(screen(off.m, 6)));
  }
  {
    // the user's case continued: CLOAD typed with Shift held, then SPACE rolled in from the D and X rolled in from SPACE
    // (CLOAD X, a name to load); the D, the SPACE and the X all arrive
    const word = ROLL.filter((x) => x[1] !== 'ShiftLeft' || x[2] === 'down')
      .concat([[51, 'Space', 'down'], [56, 'KeyX', 'down'], [57, 'Space', 'up'], [61, 'KeyX', 'up'], [70, 'ShiftLeft', 'up']]);
    const e = echo(id, true);
    play(e, word);
    check(`${id}, strict key-echo: CLOAD then a rolled SPACE and X (Shift held) shows CLOAD X`, shows(e.m, expectedCodes('CLOAD X')), show(screen(e.m, 9)));
    const off = echo(id, true, { roll: 0 });
    play(off, word);
    check(`${id}, strict key-echo, roll window off: the same typing loses keys (the test sees the bug)`, !shows(off.m, expectedCodes('CLOAD X')), show(screen(off.m, 9)));
  }
  {
    // the same timing without Shift: plain capitals
    const e = echo(id, true);
    play(e, ROLL.filter((x) => x[1] !== 'ShiftLeft'));
    check(`${id}, strict key-echo: the rolled CLOAD typed without Shift shows every letter`, shows(e.m, expectedCodes('cload')), show(screen(e.m, 8)));
  }
  {
    // 20 seeded human-like timings: each next key 40-150 ms after the last; the last let go 30 ms before to 200 ms after
    const r = rng(id === 'dragon32' ? 32 : 64), bad = [];
    let rolled = 0;
    for (let n = 0; n < 20; n++) {
      const gaps = [...'cload'].map(() => 40 + r() * 110), overlaps = [...'cload'].map(() => -30 + r() * 230);
      if (overlaps.slice(0, 4).some((o) => o > 20)) rolled++;   // a roll of at least a frame
      const e = echo(id, true);
      play(e, typed('cload', e.m.fps, gaps, overlaps, 40 + r() * 90));
      if (!shows(e.m, expectedCodes('cload'))) bad.push(show(screen(e.m, 8)));
    }
    check(`${id}, strict key-echo: 20 human-like timings (${rolled} with a roll of a frame or more) all show CLOAD`, rolled >= 10 && !bad.length, bad.join(' '));
  }
  {
    // a held letter still chords: A held 600 ms (30 frames), D pressed 100 ms (5 frames) in; after the 12-frame window
    // both are down together
    const e = echo(id, false), both = [];
    const orig = e.m.runFrame.bind(e.m), pos = e.m.keyPos;
    e.m.runFrame = (...a) => { if (e.m.keyCols[pos.A[1]] & (1 << pos.A[0]) && e.m.keyCols[pos.D[1]] & (1 << pos.D[0])) both.push(1); return orig(...a); };
    play(e, [[0, 'KeyA', 'down'], [5, 'KeyD', 'down'], [30, 'KeyA', 'up'], [35, 'KeyD', 'up']]);
    check(`${id}, plain key-echo: a letter held 600 ms with another pressed is a chord (both down together), and shows AD`,
      both.length >= 5 && shows(e.m, expectedCodes('ad')), `${both.length} frames both down; ${show(screen(e.m, 4))}`);
  }
}

// ---- long dwell: the earlier key let go well after the next press ----
// A user's Dragon 32 lost the N of "typing" typed fast with a 4-frame window: the I was still down 5 frames or more
// after the N was pressed, the window ran out, and the N went down with the I held. `roll` is now 12 frames.
// word typed with each next key `gap` ms after the last; key i let go overlaps[i] ms after key i+1 goes down, but at
// least 30 ms before the same key is pressed again (a finger lets a key go before pressing it again: "of fast")
const phrase = (word, fps, gap, overlaps) => {
  const ov = overlaps.map((o, i) => { const j = word.indexOf(word[i], i + 1); return j < 0 ? o : Math.min(o, (j - i - 1) * gap - 30); });
  return typed(word.replace(/ /g, '_'), fps, [...word].map(() => gap), ov, 90).map(([f, code, w]) => [f, code === 'Key_' ? 'Space' : code, w]);
};
for (const id of ['dragon32', 'dragon64', 'coco']) {
  // "typing": I let go 150 ms after N goes down, the rest 20 ms after the next press, 90 ms between presses
  const fps = Emu.profiles[id].fps || (id === 'coco' ? 60 : 50);
  const typing = phrase('typing', fps, 90, [20, 20, 20, 150, 20, 0]);
  for (const [roll, want] of [[undefined, true], [4, false]]) {
    const e = echo(id, true, roll === undefined ? null : { roll });
    play(e, typing);
    const ok = shows(e.m, expectedCodes('typing'));
    check(roll === undefined
      ? `${id}, strict key-echo: "typing" with the I let go 150 ms after the N is pressed shows every letter`
      : `${id}, strict key-echo, the old 4-frame window: the same "typing" loses a letter (the test sees the bug)`, ok === want, show(screen(e.m, 8)));
  }
  // the user's phrase, every key let go 100-200 ms (seeded) after the next press, 110 ms between presses
  const r = rng(fps * 7), text = 'this is a test of fast typing';
  const e = echo(id, true);
  play(e, phrase(text, fps, 110, [...text].map(() => 100 + r() * 100)));
  check(`${id}, strict key-echo: "${text}" with every key let go 100-200 ms after the next press shows exactly that`,
    shows(e.m, expectedCodes(text)), show(screen(e.m, text.length + 1)));
}
{
  // the window's own size: on the CoCo (60 Hz) an I let go exactly 200 ms after the N goes down needs all 12 frames;
  // with 11 the N goes down with the I still held and the strict scan loses it
  const fps = 60, typing = phrase('typing', fps, 90, [20, 20, 20, 200, 20, 0]);
  for (const [roll, want] of [[undefined, true], [11, false]]) {
    const e = echo('coco', true, roll === undefined ? null : { roll });
    play(e, typing);
    check(roll === undefined ? 'coco, strict key-echo: an I let go 200 ms after the N goes down: "typing" shows every letter'
      : 'coco, strict key-echo, an 11-frame window: the same "typing" loses the N (the threshold is tested)', shows(e.m, expectedCodes('typing')) === want, show(screen(e.m, 8)));
  }
}

// ---- ENTER rolls too: "RUN" typed fast with ENTER pressed while the N is still down (the reviewer's case) ----
// Key-echo starts a new line on ENTER, so an X typed after it lands on the second line when the ENTER arrived and right
// after RUN when it was lost.
for (const id of ['dragon32', 'coco']) {
  const run = [[0, 'KeyR', 'down'], [4, 'KeyR', 'up'], [6, 'KeyU', 'down'], [10, 'KeyU', 'up'], [12, 'KeyN', 'down'],
    [16, 'Enter', 'down'], [18, 'KeyN', 'up'], [22, 'Enter', 'up'], [30, 'KeyX', 'down'], [34, 'KeyX', 'up']];
  for (const [roll, kept] of [[undefined, true], [0, false]]) {
    const e = echo(id, true, roll === undefined ? null : { roll });
    play(e, run);
    const a = e.m.profile.textScreen || 0x400, line2 = e.m.ram[a + 32];
    const ok = shows(e.m, expectedCodes('run')) && line2 === expectedCodes('x')[0];
    check(roll === undefined ? `${id}, strict key-echo: RUN with a rolled ENTER keeps the ENTER (X on the next line)`
      : `${id}, strict key-echo, roll window off: the rolled ENTER is lost (the test sees the bug)`, ok === kept, `${show(screen(e.m, 5))} / line 2: ${show([line2])}`);
  }
}

console.log(fail ? `${fail} FAILED` : 'all passed');
process.exitCode = fail ? 1 : 0;
