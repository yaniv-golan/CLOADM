// Run: node tests/chat-firmware.test.js
//
// The chat terminal firmware (examples/chat.asm): a 6809 program written for this
// project that replaces BASIC and draws onto a 256x192 two-colour VDG screen (GM7) with this project's own
// 6x8 font (examples/chat-font.inc): 42 columns by 24 rows, lowercase.
//
// It sends each typed line over the byte channel to the backend and displays the reply as it streams in. The
// DriveWire channel comes later; these tests drive the firmware through the same narrow channel the
// chat uses (js/claude/channel.js).
//
// The expected behaviour is written here from the chat terminal's specification, not read out of the program:
//  * the screen is 42 columns by 24 rows; text wraps at a word boundary, and a word longer than a whole line
//    is broken (a word that fits on a fresh line is never split);
//  * lowercase is shown as lowercase (the font has both cases, so no inverted-video trick);
//  * a reply longer than the screen scrolls, keeping the newest lines;
//  * a line typed at the keyboard reaches the backend byte for byte (no case change, no added characters), up to
//    1024 characters; it wraps as it is typed the way replies wrap: a word that
//    does not fit moves to the next line, a word with no space breaks at the character, and a space that falls at
//    the end of a full line ends it unseen (typedLayout below); a line longer than the screen scrolls it; BACKSPACE
//    goes back across the wraps, into rows scrolled off the top too, and a key past the limit is refused visibly: a
//    notice on the row under the line says the message is full, and the screen flashes (the VDG's CSS bit, green to
//    buff, for about a tenth of a second), instead of the key being dropped silently;
//  * "Thinking..." shows until the first byte of the reply arrives.
//  * keys typed while a reply comes (from ENTER until its $04) are kept, in order, and typed at the prompt once it is
//    back, so a line typed ahead arrives whole; BREAK typed then is not kept (on the page it stops the reply).
const fs = require('fs'), path = require('path');
const Emu = require('./load')();

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const ROOT = path.join(__dirname, '..');
const FONT = require('../tools/chat-font.js');

// ---- the firmware source and its committed binary ----
const src = fs.readFileSync(path.join(ROOT, 'examples/chat.asm'), 'utf8');
const include = (name) => { const p = path.join(ROOT, 'examples', name); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
const asm = Emu.assemble(src, '6809', { include });
check('chat.asm assembles', asm.ok, asm.ok ? '' : JSON.stringify(asm.errors).slice(0, 400));
const bin = fs.existsSync(path.join(ROOT, 'examples/chat.bin')) ? new Uint8Array(fs.readFileSync(path.join(ROOT, 'examples/chat.bin'))) : null;
check('the committed chat.bin is the source assembled', !!bin && Buffer.from(Emu.toBinary(asm, { format: 'dragondos', maxGap: 2048 })).equals(Buffer.from(bin)));

// the screen size from the firmware's own source, and the one the chat tells Claude (CHAT_SCREEN, the brief)
const equ = (name) => Number((new RegExp(`^${name}\\s+EQU\\s+(\\d+)`, 'm').exec(src) || [])[1]);
const COLS = equ('COLS'), ROWS = equ('ROWS'), GLYPH_W = 6, GLYPH_H = 8;
check('the chat tells Claude the screen size the firmware has (CHAT_SCREEN = COLS and ROWS in chat.asm)', COLS === 42 && ROWS === 24
  && Emu.CHAT_SCREEN.cols === COLS && Emu.CHAT_SCREEN.rows === ROWS
  && Emu.claudeBrief({ machine: 'Dragon 64', ram: 64, cpu: '6809', software: 'none', family: 'dragon', view: 'full', edition: 'cloadm.dev', tools: true }).includes(`${COLS} columns by ${ROWS} rows`),
  `firmware ${COLS}x${ROWS}, CHAT_SCREEN ${Emu.CHAT_SCREEN.cols}x${Emu.CHAT_SCREEN.rows}`);
// the two variables the page reads (Session.chatPromptEmpty) sit where CHAT_STATE says, in the assembled source
check('CHAT_STATE is where the firmware keeps BLEN and WAIT', asm.ok && asm.symbols.get('BLEN') === Emu.CHAT_STATE.blen && asm.symbols.get('WAIT') === Emu.CHAT_STATE.wait,
  `BLEN $${(asm.symbols.get('BLEN') || 0).toString(16)}, WAIT $${(asm.symbols.get('WAIT') || 0).toString(16)}`);
check('CHAT_CHANNEL.nokey is where the firmware keeps NOKEY', asm.ok && asm.symbols.get('NOKEY') === Emu.CHAT_CHANNEL.nokey, String(asm.symbols.get('NOKEY')));
const SCREEN = 0x400;

// Decode the GM7 bitmap into text, using the same font table the firmware draws with: for each cell
// (column c, row r) read the 6x8 pixel block at pixel (c*6, r*8) and find the glyph that matches.
const GLYPH_ROWS = [];
for (let code = FONT.FIRST; code <= FONT.LAST; code++) {
  const g = FONT.table().slice((code - FONT.FIRST) * 8, (code - FONT.FIRST) * 8 + 8);
  GLYPH_ROWS.push({ ch: String.fromCharCode(code), g });
}
const pix = (m, x, line) => (m.ram[SCREEN + line * 32 + (x >> 3)] >> (7 - (x & 7))) & 1;
function screenRows(m) {
  const out = [];
  for (let r = 0; r < ROWS; r++) {
    let line = '';
    for (let c = 0; c < COLS; c++) {
      // the cell's 8 rows of 6 bits, MSB = leftmost pixel
      const cell = [];
      for (let ry = 0; ry < GLYPH_H; ry++) {
        let bits = 0;
        for (let rx = 0; rx < GLYPH_W; rx++) bits = (bits << 1) | pix(m, c * GLYPH_W + rx, r * GLYPH_H + ry);
        cell.push(bits);
      }
      const hit = GLYPH_ROWS.find((g) => g.g.every((v, i) => v === cell[i]));
      line += hit ? hit.ch : (cell.every((v) => v === 0) ? ' ' : '?');
    }
    out.push(line);
  }
  return out;
}

// run the firmware on a stub machine with a channel; one frame runs the machine, then bytes cross the seam
function start() {
  const m = Emu.createMachine('dragon64');
  m.injectAndRun(asm.segments, asm.exec);
  const channel = new Emu.MemoryChannel();
  const toBackend = [];
  channel.onReceive = (bytes) => { if (bytes) toBackend.push(...bytes); };
  const rx = Emu.CHAT_CHANNEL.rx, tx = Emu.CHAT_CHANNEL.tx;
  // the seam, exactly as ChatSession.pump does it, without a chat backend in the way: either side can move a
  // byte, and the firmware clears RXSTAT when it takes one, so a reply can cross several bytes in a frame.
  const pump = () => {
    for (;;) {
      let moved = false;
      if (!(m.ram[rx] & 0x80)) {
        const b = channel.poll();
        if (b != null) { m.ram[rx + 1] = b; m.ram[rx] = 0x80; moved = true; }
      }
      if (m.ram[tx] & 0x80) { const b = m.ram[tx + 1]; m.ram[tx] = 0; channel.fromMachine(Uint8Array.of(b)); moved = true; }
      if (!moved) break;
    }
  };
  const s = { machine: m, channel, toBackend };
  s.run = (frames = 2) => { for (let i = 0; i < frames; i++) { pump(); m.runFrame(); pump(); } };
  s.type = (text) => { for (const ch of text) { m.stubKeys.push(ch.charCodeAt(0)); s.run(2); } };
  // ENTER: the keys before it taken, then the line queued (NEWLINE can scroll the whole screen, a few frames), then
  // sent: the mailbox carries one byte a frame, so a 1024-character line takes 1025 frames to go
  s.enter = () => {
    const before = toBackend.length;
    m.stubKeys.push(13);
    if (!m.ram[asm.symbols.get('WAIT')]) s.settle();   // (while a reply is awaited the keys stay in the ring)
    for (let i = 0; i < 30 && !pending() && toBackend.length === before; i++) s.run(1);
    for (let i = 0; i < 1200 && pending(); i++) s.run(1);
    s.run(3);
  };
  // while the firmware still has line bytes queued, keep stepping
  const pending = () => m.ram[asm.symbols.get('SPEND')] !== 0;
  s.screen = () => screenRows(m);
  // until every key typed has been taken: out of the stub's queue and out of the firmware's type-ahead ring (a key
  // that scrolls the whole screen takes a few frames)
  const ring = (sym) => m.ram[asm.symbols.get(sym)] * 256 + m.ram[asm.symbols.get(sym) + 1];
  s.settle = () => { for (let i = 0; i < 20000 && (m.stubKeys.length || ring('TAHEAD') !== ring('TATAIL')); i++) s.run(1); s.run(10); };
  return s;
}
// the wrap rule from the spec, as an oracle independent of the firmware
function wrap(text, width = COLS) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      if (!line) line = word;
      else if (line.length + 1 + word.length <= width) line += ' ' + word;
      else { out.push(line); line = word; }
      while (line.length > width) { out.push(line.slice(0, width)); line = line.slice(width); }
    }
    out.push(line);
  }
  return out;
}

// ---- 1. boots to a prompt on an empty screen ----
{
  const s = start();
  s.run(30);
  const screen = s.screen();
  check('the firmware boots to a prompt', screen[0].includes('>'), JSON.stringify(screen.slice(0, 2)));
  check('the rest of the screen is blank', screen.slice(1).every((l) => l.trim() === ''));
}

// ---- 2. a typed line reaches the backend byte for byte ----
{
  const s = start();
  s.run(30);
  s.type('Hello Claude 123');
  s.enter();
  const sent = s.toBackend.map((b) => String.fromCharCode(b)).join('');
  check('the typed line reaches the backend exactly, lowercase kept', sent.includes('Hello Claude 123'), JSON.stringify(sent));
  check('the line ends with CR', sent.endsWith('\r'), JSON.stringify(sent.slice(-2)));
}

// ---- 3. a reply is shown and wraps at word boundaries ----
{
  const s = start();
  s.run(30);
  s.type('hi'); s.enter();
  const reply = 'This is a fairly long sentence that must wrap at the words on a forty two column screen for sure.';
  s.channel.send(new TextEncoder().encode(reply + '\r'));
  s.run(150);              // the seam moves one byte per frame, so a 98-byte reply needs ~100 frames
  const want = wrap(reply).filter((l) => l.length);
  const got = s.screen().map((l) => l.replace(/\s+$/, '')).filter((l) => l.length);
  const missing = want.filter((w) => !got.includes(w));
  check('the reply is shown, wrapped exactly at word boundaries', missing.length === 0, JSON.stringify({ want, got: got.slice(0, 5), missing }));
}

// ---- 4. a word longer than the whole line is broken, nothing lost ----
{
  const s = start();
  s.run(30);
  s.type('hi'); s.enter();
  const long = 'A'.repeat(70);
  s.channel.send(new TextEncoder().encode(long + '\r'));
  s.run(120);              // 71 bytes through a one-byte-per-frame seam, then the second row is drawn
  const shown = s.screen().join('').split('A').length - 1;
  check('a 70-character word is broken across lines and none of it is lost', shown === 70, `(${shown} of 70)`);
}

// ---- 5. lowercase is shown as lowercase ----
{
  const s = start();
  s.run(30);
  s.type('hi'); s.enter();
  s.channel.send(new TextEncoder().encode('mixedCase Words here\r'));
  s.run(40);
  const text = s.screen().join('\n');
  check('lowercase letters show as lowercase', /mixedCase Words here/.test(text), JSON.stringify(text.split('\n').slice(0, 4)));
}

// ---- 5b. a line's leading spaces are drawn (a code block's indent, js/claude/markdown.js); a space where a wrap
// breaks a line is not ----
{
  const s = start();
  s.run(30);
  s.type('hi'); s.enter();
  const long = 'abcd '.repeat(8) + 'xy efgh';   // 47 characters: 42 fit, so the row breaks at the space before "efgh"
  s.channel.send(new TextEncoder().encode('Type:\r\n  10 PRINT "A"\r\n    20 END\r\n' + long + '\r\n'));
  s.run(250);   // (the mailbox carries a byte a frame)
  const rows = s.screen().map((r) => r.replace(/\s+$/, ''));
  check('leading spaces of a reply line are drawn (a code block indented 2 and 4)', rows.includes('  10 PRINT "A"') && rows.includes('    20 END'), JSON.stringify(rows.slice(0, 8)));
  const at = rows.findIndex((r) => r.startsWith('abcd'));
  check('a space where a line wraps is still not drawn at the start of the next row', at >= 0 && rows[at + 1] === 'efgh', JSON.stringify(rows.slice(0, 10)));
}

// ---- 5c. the rows a wrap starts and the line a reply starts (FRESH, LEAD in examples/chat.asm) ----
{
  // a full row, then two spaces: the row ends at the first, and the second (the start of a row a wrap began) is not
  // drawn either (SPACE0 clears FRESH)
  const s = start();
  s.run(30);
  s.type('hi'); s.enter();
  s.channel.send(new TextEncoder().encode('x'.repeat(42) + '  y\r\n' + 'w'.repeat(38) + ' abc  def\r\n'));
  s.run(300);
  const rows = s.screen().map((r) => r.replace(/\s+$/, ''));
  const at = rows.indexOf('x'.repeat(42)), at2 = rows.indexOf('w'.repeat(38) + ' abc');
  check('a full row then two spaces: the next row starts at "y", no space before it', at >= 0 && rows[at + 1] === 'y', JSON.stringify(rows.slice(at, at + 2)));
  check('a word wrap whose break is a doubled space: the next row starts at "def"', at2 >= 0 && rows[at2 + 1] === 'def', JSON.stringify(rows.slice(at2, at2 + 2)));
}
{
  // an indent then a word longer than the row: the indent is no break point, so the row breaks at its end, never
  // leaving a row of only the indent (LEAD)
  const s = start();
  s.run(30);
  s.type('hi'); s.enter();
  s.channel.send(new TextEncoder().encode('    ' + 'q'.repeat(45) + '\r\n'));
  s.run(200);
  const rows = s.screen().map((r) => r.replace(/\s+$/, ''));
  const at = rows.indexOf('    ' + 'q'.repeat(38));
  check('4 spaces then a 45-character word: the row breaks at 42 (the indent and 38), the rest on the next row', at >= 0 && rows[at + 1] === 'q'.repeat(7) && !rows.includes(''.padEnd(4)), JSON.stringify(rows.slice(1, 6)));
  // an indented line longer than a row breaks at a word as any line does: the indent ends at the first non-space
  // (OUTC2 clears LEAD), so the spaces after it are break points again
  const s2 = start();
  s2.run(30);
  s2.type('hi'); s2.enter();
  s2.channel.send(new TextEncoder().encode('  ' + 'abcde '.repeat(7) + 'fghij\r\n'));   // (column 42 falls inside the 7th word)
  s2.run(200);
  const rows2 = s2.screen().map((r) => r.replace(/\s+$/, ''));
  const at2 = rows2.indexOf('  ' + 'abcde '.repeat(6).trimEnd());
  check('an indented line longer than a row breaks at a word: "  abcde ... abcde" (6), then "abcde fghij"', at2 >= 0 && rows2[at2 + 1] === 'abcde fghij', JSON.stringify(rows2.slice(1, 6)));
}
{
  // a reply that ends right after a full row (its last space ended the row, so nothing was left to lay out): the next
  // reply still starts on a line of its own, its indent drawn (MAINEOT sets FRESH)
  const s = start();
  s.run(30);
  s.type('one'); s.enter();
  s.channel.send(new TextEncoder().encode('x'.repeat(42) + ' '));
  s.channel.send(Uint8Array.of(0x04));
  s.run(120);
  s.type('two'); s.enter();
  s.channel.send(new TextEncoder().encode('    20 END\r\n'));
  s.channel.send(Uint8Array.of(0x04));
  s.run(120);
  const rows = s.screen().map((r) => r.replace(/\s+$/, ''));
  check('after a reply that ended on a full row, the next reply\'s indent is drawn', rows.includes('    20 END'), JSON.stringify(rows.slice(0, 10)));
}

// ---- 6. a reply longer than the screen scrolls, keeping the newest lines ----
{
  const s = start();
  s.run(30);
  s.type('hi'); s.enter();
  const lines = Array.from({ length: 30 }, (_, i) => `line ${i}`);
  s.channel.send(new TextEncoder().encode(lines.join('\r') + '\r'));
  s.run(300);              // 211 bytes through a one-byte-per-frame seam, then ten scrolls
  const screen = s.screen().join('\n');
  check('scrolling keeps the newest line', /line 29/.test(screen), JSON.stringify(s.screen().slice(-3)));
  check('the oldest line has scrolled away', !/^line 0$/m.test(screen));
}

// ---- 7. "Thinking..." shows until the first reply byte ----
{
  const s = start();
  s.run(30);
  s.type('hi'); s.enter();
  check('"Thinking..." shows while waiting', /Thinking\.\.\./.test(s.screen().join(' ')), JSON.stringify(s.screen().slice(0, 3)));
  s.channel.send(new TextEncoder().encode('done\r'));
  s.run(40);
  check('the reply appears below it', /done/.test(s.screen().join(' ')));
}

// the typed-line wrap rule from the spec: rows of 40 characters after the prompt, then 42; a character that does not
// fit moves the row's last word (after its last space) to the next row; a space that does not fit ends the row and
// is not shown; a row with no space breaks at the character
function typedLayout(text, first = COLS - 2, width = COLS) {
  const rows = [];
  let row = '', cap = first;
  for (const ch of text) {
    if (row.length === cap) {
      if (ch === ' ') { rows.push(row); row = ''; cap = width; continue; }
      const k = row.lastIndexOf(' ');
      if (k >= 0) { rows.push(row.slice(0, k + 1)); row = row.slice(k + 1); } else { rows.push(row); row = ''; }
      cap = width;
    }
    row += ch;
  }
  rows.push(row);
  return rows;
}
const onScreen = (rows, layout) => layout.every((l, i) => rows[i].trimEnd() === (i === 0 ? `> ${l}` : l).trimEnd());

// ---- 8. a long prompt (69 characters) arrives intact, wrapped across two screen lines as it is typed ----
const POEM = 'Will you please write a short poem about how wonderful the Dragon is?';
{
  const s = start();
  s.run(30);
  s.type(POEM);
  const shown = s.screen();
  check('a 69-character prompt wraps as it is typed, at a word (the space at the full line is not carried over)', shown[0] === '> Will you please write a short poem about'
    && shown[1].trimEnd() === 'how wonderful the Dragon is?' && onScreen(shown, typedLayout(POEM)), JSON.stringify(shown.slice(0, 2)));
  s.enter();
  const sent = s.toBackend.map((b) => String.fromCharCode(b)).join('');
  check('the 69-character prompt reaches the backend byte for byte, then CR', sent === `${POEM}\r`, JSON.stringify(sent));
}

// ---- 9. long lines (256, 269, 1000 and 1024 characters), the limit, and BACKSPACE into rows scrolled away ----
// The line holds BMAX (1024) characters: lengths are 16-bit. A line longer than the screen scrolls it as it is typed;
// BACKSPACE back into a row that has scrolled off the top brings it back. Past the limit a key is refused: a notice
// on the row under the line says the message is full, and the screen flashes.
const CHARS = 'abcdefghijklmnopqrstuvwxyz ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789.,?!';
const textOf = (n, k = 7) => Array.from({ length: n }, (_, i) => CHARS[(i * k) % CHARS.length]).join('').replace(/ $/, '.');
const LONG = textOf(255);
const BMAX = asm.symbols.get('BMAX');
const word = (m, sym) => m.ram[asm.symbols.get(sym)] * 256 + m.ram[asm.symbols.get(sym) + 1];
// the rows of the typed line as the screen should show them: the layout's last rows, ending on the cursor's row
// (after the keys have been taken: a scroll of the whole screen takes a few frames)
const linesShown = (s, layout) => {
  s.settle();
  const rows = s.screen(), cur = s.machine.ram[asm.symbols.get('CURROW')];
  for (let j = 0; j <= cur && j < layout.length; j++) {
    const i = layout.length - 1 - j, want = (i === 0 ? `> ${layout[i]}` : layout[i]).trimEnd();
    if (rows[cur - j].trimEnd() !== want) return { ok: false, row: cur - j, got: rows[cur - j], want };
  }
  return { ok: true };
};
check('the line holds 1024 characters (BMAX)', BMAX === 1024);
for (const len of [256, 269, 1000]) {
  const s = start();
  s.run(30);
  const text = textOf(len, len === 269 ? 11 : 7);
  s.type(text);
  const shown = linesShown(s, typedLayout(text));
  s.enter();
  const sent = s.toBackend.map((b) => String.fromCharCode(b)).join('');
  check(`a ${len}-character line shows as typed (the screen scrolling under it) and reaches the backend byte for byte, then CR`,
    text.length === len && shown.ok && sent === `${text}\r`, `${JSON.stringify(shown)} sent ${sent.length} bytes`);
}
{
  const s = start();
  s.run(30);
  const full = textOf(BMAX);
  s.type(full);
  const layout = typedLayout(full);
  check('a 1024-character line shows as typed, its last rows on screen', linesShown(s, layout).ok && word(s.machine, 'BLEN') === BMAX, JSON.stringify(linesShown(s, layout)));
  // past the limit: the key is refused, a notice says so on the row under the line, and the screen flashes
  const lit = () => { const f = s.machine.render(); const seen = new Set(); for (let i = 0; i < f.data.length; i += 37) seen.add(f.table[f.data[i]]); return [...seen].sort().join(); };
  const normal = lit();
  s.machine.stubKeys.push('X'.charCodeAt(0));
  const during = [];
  for (let i = 0; i < 30; i++) { s.run(1); during.push(lit()); }   // (the notice's row can scroll the screen first)
  const cur = s.machine.ram[asm.symbols.get('CURROW')];
  const notice = s.screen()[cur + 1] || '';
  check('a key past 1024 is not taken: the line is unchanged', word(s.machine, 'BLEN') === BMAX && linesShown(s, layout).ok, JSON.stringify(linesShown(s, layout)));
  check('a key past 1024 shows a notice on the row under the line: the message is full, ENTER sends it',
    notice.trimEnd() === '[Full: 1024 characters. ENTER sends it.]', JSON.stringify(notice));
  check('a key past 1024 flashes the screen (CSS: green to buff) and it comes back', during.some((c) => c !== normal) && during[during.length - 1] === normal,
    JSON.stringify({ normal, during: during.slice(0, 3) }));
  s.enter();
  const sent = s.toBackend.map((b) => String.fromCharCode(b)).join('');
  check('the whole 1024-character line reaches the backend byte for byte, then CR (nothing past the limit)', sent === `${full}\r`, `${sent.length} bytes`);
  check('ENTER takes the notice away (the line and Thinking... follow on; no notice left)', !s.screen().some((l) => /\[Full:/.test(l)));
}
{
  // BACKSPACE into rows scrolled off the top: they come back, drawn again, the prompt with the first
  const s = start();
  s.run(30);
  const full = textOf(BMAX);
  s.type(full);
  s.machine.stubKeys.push('X'.charCodeAt(0)); s.run(30);              // the notice up...
  s.machine.stubKeys.push(8); s.run(2);                                // ...and BACKSPACE takes it away with a character
  const noNote = !s.screen().some((l) => /\[Full:/.test(l));
  // (BACKSPACE does not lay the line out again: a word that moved down stays down. So the oracle is the full line's
  // layout cut at a place where the shorter line lays out the same way: every row but the last as the full line's)
  const fullRows = typedLayout(full);
  // (inside the first row: the way back goes through every row that scrolled off, up to the prompt's)
  const keep = [...Array(20).keys()].map((i) => 30 - i).find((k) => {
    const r = typedLayout(full.slice(0, k));
    return r.length === 1 && fullRows[0].startsWith(r[0]) && !r[0].endsWith(' ');
  });
  for (let i = 0; i < BMAX - 1 - keep; i++) { s.machine.stubKeys.push(8); s.run(2); }
  s.settle();
  const left = full.slice(0, keep), shown = linesShown(s, typedLayout(left));
  check('(a place to cut the line where the oracle holds)', keep > 0, String(keep));
  check('BACKSPACE takes the notice away', noNote);
  check(`BACKSPACE from 1024 back to ${keep} characters brings the scrolled-off rows back, the prompt row too`,
    word(s.machine, 'BLEN') === keep && shown.ok && s.screen()[0].startsWith('> '), `${word(s.machine, 'BLEN')} ${JSON.stringify(shown)} ${JSON.stringify(s.screen().slice(0, 3))}`);
  s.type('Z');
  s.enter();
  const sent = s.toBackend.map((b) => String.fromCharCode(b)).join('');
  check('typing goes on from there, and the line sent is what is on screen', sent === `${left}Z\r`, JSON.stringify(sent.slice(-12)));
}

// ---- 10. BACKSPACE goes back across the wrap ----
{
  const s = start();
  s.run(30);
  const t = 'x'.repeat(COLS - 2) + 'abcde';           // row 0 full after the prompt, 5 characters on row 1
  s.type(t);
  for (let i = 0; i < 7; i++) { s.machine.stubKeys.push(8); s.run(2); }
  const rows = s.screen();
  check('BACKSPACE takes back across the wrap: row 1 is empty, row 0 ends two characters earlier', rows[1].trim() === '' && rows[0] === `> ${'x'.repeat(COLS - 4)}  `,
    JSON.stringify(rows.slice(0, 2)));
  s.type('YZ!');
  const after = s.screen();
  check('typing goes on from there, wrapping again', after[0] === `> ${'x'.repeat(COLS - 4)}YZ` && after[1].trimEnd() === '!', JSON.stringify(after.slice(0, 2)));
  s.enter();
  const sent = s.toBackend.map((b) => String.fromCharCode(b)).join('');
  check('the line sent is what is on screen', sent === `${'x'.repeat(COLS - 4)}YZ!\r`, JSON.stringify(sent));
}

// ---- 11. a word that does not fit moves to the next line; BACKSPACE follows it back ----
{
  const s = start();
  s.run(30);
  s.type(`${'x'.repeat(35)} hello`);                  // 'o' does not fit on the first row: "hello" moves down
  const moved = s.screen();
  check('a word that does not fit moves to the next line whole', moved[0] === `> ${'x'.repeat(35)}     ` && moved[1].trimEnd() === 'hello', JSON.stringify(moved.slice(0, 2)));
  for (let i = 0; i < 6; i++) { s.machine.stubKeys.push(8); s.run(2); }   // "hello", then the space before it
  const back = s.screen();
  check('BACKSPACE takes the moved word back, then the space before it on the row above', back[1].trim() === '' && back[0] === `> ${'x'.repeat(35)}     `, JSON.stringify(back.slice(0, 2)));
  s.type('Yz');
  const again = s.screen();
  check('typing goes on at that place', again[0] === `> ${'x'.repeat(35)}Yz   `, JSON.stringify(again.slice(0, 2)));
  s.enter();
  const sent = s.toBackend.map((b) => String.fromCharCode(b)).join('');
  check('the line sent is what was kept', sent === `${'x'.repeat(35)}Yz\r`, JSON.stringify(sent));
}

// ---- 12. keys typed while a reply comes are kept, and typed once the prompt is back ----
// A line typed before the reply has ended (a script, or a person typing ahead) used to lose every key until the
// $04: only the tail of the line was sent. Now the keys wait in the firmware's type-ahead ring.
const AHEAD = ('Tell me the top line before you answer. Then say what the CoCo is, and why a long line wraps across rows on its screen. ').repeat(2).slice(0, 200);
// (0x04: END_OF_REPLY, js/claude/chat.js: the reply has ended)
const endReply = (s, text) => { s.channel.send(new TextEncoder().encode(`${text}\r`)); s.channel.send(Uint8Array.of(0x04)); };
const sentText = (s) => s.toBackend.map((b) => String.fromCharCode(b)).join('');
{
  const s = start();
  s.run(30);
  s.type('first'); s.enter();
  const before = sentText(s);
  // the whole 200-character line and its ENTER, typed (one key every 2 frames) while the reply has not come yet
  s.type(AHEAD);
  s.machine.stubKeys.push(13); s.run(3);
  check('keys typed while the reply is awaited are not taken yet: nothing more is sent, the screen still waits',
    sentText(s) === before && /Thinking\.\.\./.test(s.screen().join(' ')) && s.machine.stubKeys.length === 0,
    JSON.stringify({ sent: sentText(s).slice(before.length), queue: s.machine.stubKeys.length }));
  endReply(s, 'ok');
  for (let i = 0; i < 800 && sentText(s).length < before.length + AHEAD.length + 1; i++) s.run(1);
  check('once the reply ends, the 200-character line typed ahead reaches the backend byte for byte, then CR',
    sentText(s) === `${before}${AHEAD}\r`, JSON.stringify(sentText(s).slice(before.length, before.length + 40)));
  const rows = s.screen(), at = rows.findIndex((r) => r.startsWith('> Tell'));
  check('and it was laid out on the screen as it is when typed at the prompt', at > 0 && onScreen(rows.slice(at), typedLayout(AHEAD)), JSON.stringify(rows.slice(at, at + 3)));
}
{
  // BREAK while a reply comes is the page's (Esc stops the reply): it is not kept for the next line
  const s = start();
  s.run(30);
  s.type('first'); s.enter();
  const before = sentText(s);
  s.type('abc'); s.machine.stubKeys.push(3); s.run(2); s.type('xyz');
  endReply(s, 'ok');
  s.run(80);
  s.enter();
  check('BREAK typed while the reply comes is not kept; the keys around it are', sentText(s) === `${before}abcxyz\r`, JSON.stringify(sentText(s).slice(before.length)));
}
{
  // the ring holds 2047 keys: the 2048th typed ahead is refused (the screen flashes), not kept; what the ring kept goes
  // into the line once the prompt is back, up to its 1024
  const s = start();
  s.run(30);
  s.type('first'); s.enter();
  const css = [];
  const m = s.machine, w = m.write.bind(m);
  m.write = (a, v) => { if (a === 0xFF22) css.push(v & 0x08); return w(a, v); };
  for (let i = 0; i < 2048; i++) m.stubKeys.push(0x61 + (i % 26));
  s.run(60);
  m.write = w;
  const flashed = css.includes(0x08);
  const ring = (word(m, 'TATAIL') - word(m, 'TAHEAD') + 2048) % 2048;
  endReply(s, 'ok');
  s.run(2400);
  check('2048 keys typed ahead: 2047 are kept, the screen flashes for the 2048th, and the line then holds its 1024',
    flashed && ring === 2047 && word(m, 'BLEN') === 1024, `flash ${flashed}, ring ${ring}, BLEN ${word(m, 'BLEN')}`);
}

console.log(`${n - fail}/${n} chat firmware checks passed`);
process.exitCode = fail ? 1 : 0;
