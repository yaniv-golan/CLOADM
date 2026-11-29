// A file written to tape block by block, the motor stopped between blocks (a DATA file: OPEN "O",#-1 / PRINT#-1 /
// CLOSE#-1, its namefile's gap flag $FF), recorded and read back. As the maintainers measured in a recording of BASIC writing
// such a file, every block goes out after the motor starts and BASIC's half-second wait (silence on the tape), with a SHORT
// leader: a few $55 bytes. On a tape that works, as the reader waits as long after starting the motor. A .CAS file keeps the
// bytes and not the silence, and a recording put in the deck is decoded to one (Session.insertTape), so a player has to put a
// leader back in front of every block of such a file (js/media/cassette.js tapeGaps), or the reader, after its wait, finds
// itself inside the block and misses it (BASIC: ?IE / ?IO at the first block boundary).
// tools/mame-diff/tape/gapwrite.asm writes such a file (8-byte leaders) and gapread.asm reads it the way INPUT#-1 does. The
// expected bytes are built from the format in tools/mame-diff/tape/spec.js (gappedStream), independently of the firmware and
// the decoder; tools/mame-diff/tape/run-tape.js runs the pair in MAME (its recording of the writer has the same 8-byte leaders).
const Emu = require('./load')();
const spec = require('../tools/mame-diff/tape/spec.js');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const stream = spec.gappedStream(), text = spec.gappedText();
// the $55 bytes in front of each block's $3C (the trailing $55 of the block before included)
const leaders = (bytes) => [...Emu.casBlocks(bytes)].map((b) => { let n = 0; while (b.start - 1 - n >= 0 && bytes[b.start - 1 - n] === 0x55) n++; return n; });

// ---------------- the expected stream ----------------
check('the text is PRINT#-1,I for I = 1 to 100: 492 bytes, two data blocks', text.length === 492 && String.fromCharCode(...text.slice(0, 8)) === ' 1 \r 2 \r');
check('gappedStream: namefile (gap flag $FF), 255 + 237 data bytes, end of file, 8 $55 bytes before each',
  JSON.stringify([...Emu.casBlocks(stream)].map((b) => [b.type, b.data.length, b.ok])) === JSON.stringify([[0, 15, true], [1, 255, true], [1, 237, true], [255, 0, true]])
  && leaders(stream).join(' ') === '8 9 9 9' && stream[[...Emu.casBlocks(stream)][0].start + 3 + 10] === 0xFF);
check('buildCas writes exactly that stream with 128-byte leaders for the DATA file D', same(Emu.buildCas([{ name: 'D', type: 'data', data: text }]), spec.gappedStream(128)));

// ---------------- what the reader reads ----------------
const sumText = text.reduce((s, v) => (s + v) & 0xFFFF, 0);
const wantTable = [{ type: 0, len: 15, ok: 1, first: 0x44 }, { type: 1, len: 255, ok: 1, first: text[0] }, { type: 1, len: 237, ok: 1, first: text[255] }, { type: 0xFF, len: 0, ok: 1, first: 0 }];
const reader = spec.firmware('dragon64', 'gapread.asm');
// gapread.asm on a machine with this tape in the deck -> { table, sum } in HALT (null if it never got there)
function read(id, bytes, name = 't.cas') {
  const r = id === 'dragon64' ? reader : spec.firmware(id, 'gapread.asm'), m = r.machine();
  const d = Emu.formats.identify(name, bytes);
  m.deck.insert(new Emu.Tape(d.bytes, m.tickHz, name, m.profile.tape));
  for (let f = 0; f < 50 * 120 && m.cpu.pc !== r.haltPc; f++) m.runFrame();
  return m.cpu.pc === r.haltPc ? { table: spec.gapTable(m.ram.slice(0x1000, m.cpu.u)), sum: m.cpu.y } : null;
}
const readsAll = (r) => !!r && JSON.stringify(r.table) === JSON.stringify(wantTable) && r.sum === sumText;
const shown = (r) => (r ? `${spec.showGapTable(r.table)} sum ${r.sum}` : '(did not reach HALT)');

{
  const r = read('dragon64', stream);
  check('gapread.asm reads the expected .CAS (8-byte leaders): 4 blocks, every checksum good, the text\'s sum', readsAll(r), shown(r));
}

// ---------------- the recording ----------------
function capture(id) {
  const w = spec.firmware(id, 'gapwrite.asm'), m = w.machine();
  m.deck.startRecording();
  for (let f = 0; f < 50 * 30 && m.cpu.pc !== w.haltPc; f++) m.runFrame();
  return { reached: m.cpu.pc === w.haltPc, samples: Emu.recordingToSamples(m.deck.stopRecording(), m.tickHz, 44100) };
}
for (const id of ['dragon32', 'dragon64', 'coco', 'coco2b', 'coco3']) {
  const { reached, samples } = capture(id);
  const r = Emu.samplesToCas(samples, 44100);
  check(`${id}: gapwrite.asm's recording decodes to exactly the bytes written, its 8-byte leaders kept`, reached && same(r.bytes, stream),
    `(${r.bytes.length} of ${stream.length} bytes, leaders ${leaders(r.bytes).join(' ')})`);
  if (id !== 'dragon64' && id !== 'coco') continue;
  const wav = Emu.writeWav(samples, 44100);
  for (const [what, bytes, name] of [['the captured .CAS', r.bytes, 't.cas'], ['the captured WAV', wav, 't.wav'], ['the WAV exported from the captured .CAS', Emu.casToWav(r.bytes), 'x.wav']]) {
    const got = read(id, bytes, name);
    check(`${id}: gapread.asm reads ${what} back: every block, the text's sum`, readsAll(got), shown(got));
  }
}

// ---------------- playing a gapped file whose leaders are shorter still ----------------
// 2 $55 bytes in front of each data block (the block's own and the trailing one of the block before), and 1 in front of every
// block
{
  const full = spec.gappedStream(128), blocks = [...Emu.casBlocks(full)];
  const cut = (bytes, keep) => {   // shorten the leader in front of each block i to keep[i] bytes
    const out = [];
    let from = 0;
    blocks.forEach((b, i) => {
      let r = b.start; while (r > from && bytes[r - 1] === 0x55) r--;
      out.push(...bytes.slice(from, r), ...new Array(Math.min(keep[i], b.start - r)).fill(0x55));
      from = b.start;
    });
    return Uint8Array.from([...out, ...bytes.slice(from)]);
  };
  // (the trailing $55 of each block is part of the run in front of the next: keep counts it)
  const short = cut(full, [128, 2, 2, 2]), oneByte = cut(full, [1, 1, 1, 1]);
  check('the shortened images: leaders 128 2 2 2 and 1 1 1 1', leaders(short).join(' ') === '128 2 2 2' && leaders(oneByte).join(' ') === '1 1 1 1');
  for (const [what, bytes] of [['2-byte leaders before its data blocks', short], ['1-byte leaders before every block', oneByte]]) {
    const r = read('dragon64', bytes);
    check(`a gapped .CAS with ${what} reads back: every block`, readsAll(r), shown(r));
    // and as a WAV with a player's gaps (casToWav: the same layout)
    const w = read('dragon64', Emu.casToWav(bytes), 't.wav');
    check(`...and its WAV export reads back the same`, readsAll(w), shown(w));
  }
  // tapeGaps: a leader made up to 128 in front of every block of the gapped file, with silence only around the namefile (2 s at
  // the start, 1 s after it); each block's own leader is 1 byte (the trailing $55 of the block before is that block's)
  const sb = [...Emu.casBlocks(short)];
  const want = new Map([[0, { units: 2, lead: 0 }], [sb[1].start - 1, { units: 1, lead: 127 }], [sb[2].start - 1, { units: 0, lead: 127 }], [sb[3].start - 1, { units: 0, lead: 127 }]]);
  const g = Emu.tapeGaps(short);
  check('tapeGaps: every block of a gapped file is made up to 128 $55 bytes; silence only around the namefile',
    JSON.stringify([...g].sort((a, b) => a[0] - b[0])) === JSON.stringify([...want]), JSON.stringify([...g]));
  // a file without the gap flag (a CSAVEM-style tape: its data blocks follow each other with the motor running) is unchanged:
  // only the first block, the namefile and the block after it are padded
  const tapes = spec.playbackTapes(), sg = Emu.tapeGaps(tapes.short);
  check('tapeGaps: a file without the gap flag keeps the layout it had (namefile and the block after it only)', sg.size === 2 && [...sg.values()].every((v) => v.lead === 127));
  // a gapped file followed by one that is not: the gapped rule stops at the end-of-file block
  const two = Uint8Array.from([...short, ...tapes.short]), tg = Emu.tapeGaps(two);
  check('tapeGaps: the gapped rule ends with the gapped file\'s end-of-file block', [...tg.keys()].filter((k) => k >= short.length).length === 2, `(${[...tg.keys()].join(' ')})`);
}

// ---------------- tapeGaps: which flag, and where the gapped rule ends ----------------
// Hand-built tapes, every block behind a 1-byte leader: [type, data] blocks. The namefile is name (8), file type, the ASCII flag
// (byte 9) and the gap flag (byte 10), exec and load; only the gap flag says the blocks were written with the motor stopped.
{
  const blk = (type, data) => { let sum = (type + data.length) & 0xFF; for (const d of data) sum = (sum + d) & 0xFF; return [0x55, 0x3C, type, data.length, ...data, sum, 0x55]; };
  const nf = (ascii, gap) => [0x00, [...'F       '].map((c) => c.charCodeAt(0)).concat([0x01, ascii, gap, 0, 0, 0, 0])];
  const tape = (list) => Uint8Array.from(list.flatMap(([t, d]) => blk(t, d)));
  const data = (n, k) => [0x01, Array.from({ length: n }, (_, i) => (i * 7 + k) & 0xFF)];
  // the blocks a player puts a leader in front of: their index in the tape
  const padded = (bytes) => { const g = Emu.tapeGaps(bytes), bl = [...Emu.casBlocks(bytes)]; return bl.map((b, i) => [...g].some(([at, v]) => v.lead > 0 && at <= b.start && at >= b.start - 2) ? i : -1).filter((i) => i >= 0); };
  const four = (ascii, gap) => tape([nf(ascii, gap), data(30, 1), data(30, 2), [0xFF, []]]);
  check('tapeGaps: ASCII flag $FF and gap flag 0 (written without gaps): only the namefile and the block after it get a leader', JSON.stringify(padded(four(0xFF, 0x00))) === '[0,1]', JSON.stringify(padded(four(0xFF, 0x00))));
  check('tapeGaps: ASCII flag 0 and gap flag $FF: every block gets a leader', JSON.stringify(padded(four(0x00, 0xFF))) === '[0,1,2,3]', JSON.stringify(padded(four(0x00, 0xFF))));
  // a data block after the gapped file's end-of-file block, with no namefile of its own: not part of that file
  const after = tape([nf(0xFF, 0xFF), data(30, 1), data(30, 2), [0xFF, []], data(30, 3), data(30, 4)]);
  check('tapeGaps: blocks after a gapped file\'s end-of-file block, with no namefile, get no leader', JSON.stringify(padded(after)) === '[0,1,2,3]', JSON.stringify(padded(after)));
}

// ---------------- the Session: record, save, insert, read back ----------------
{
  const s = new Emu.Session();
  s.switchMachine('dragon64');
  const w = spec.firmware('dragon64', 'gapwrite.asm');
  s.shownMachine.setRoms(w.slots); s.shownMachine.reset(true);
  s.startTapeRecording();
  let t = 0;
  for (let i = 0; i < 600 && s.shownMachine.cpu.pc !== w.haltPc; i++) s.advance(20, { now: () => t });
  const rec = s.stopTapeRecording();
  check('Session: a recording of the gapped file gives exactly the bytes written, and its WAV decodes to them', same(rec.cas, stream) && rec.blocks === 4 && rec.badBlocks === 0 && same(Emu.wavToCas(rec.wav).bytes, stream),
    `(${rec.seconds.toFixed(1)} s, leaders ${leaders(rec.cas).join(' ')})`);
  check('Session: the recording is the DATA file D, the 492 bytes of text', JSON.stringify(Emu.formats.parseCas(rec.cas).map((f) => [f.name, f.typeName, f.data.length])) === JSON.stringify([['D', 'DATA', 492]])
    && same(Emu.formats.parseCas(rec.cas)[0].data, text));
  for (const [what, bytes, name] of [['.CAS', rec.cas, 'D.CAS'], ['.WAV', rec.wav, 'D.WAV']]) {
    s.shownMachine.setRoms(reader.slots); s.shownMachine.reset(true);
    s.insertTape(name, bytes);
    for (let i = 0; i < 600 && s.shownMachine.cpu.pc !== reader.haltPc; i++) s.advance(20, { now: () => t });
    const m = s.shownMachine, r = m.cpu.pc === reader.haltPc ? { table: spec.gapTable(m.ram.slice(0x1000, m.cpu.u)), sum: m.cpu.y } : null;
    check(`Session: the saved recording (${what}) put in the deck reads back: every block`, readsAll(r), shown(r));
  }
}

console.log(fail ? `${fail} FAILED` : 'all passed');
process.exitCode = fail ? 1 : 0;
