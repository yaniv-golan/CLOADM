// A file written to tape block by block, the motor stopped between blocks (a DATA file: OPEN "O",#-1 / PRINT#-1 /
// CLOSE#-1, its namefile's gap flag $FF), recorded and read back. Two layers had to hold for it:
//  - the recording: our writer (tools/mame-diff/tape/gapwrite.asm) sums each block's checksum before it writes the block, with
//    the output held, as BASIC's writer does, so the signal pauses for a few ms between the leader and the block. The decoder
//    must keep the leader in front of that pause, or each data block of the recording has 1-2 $55 bytes in front of it and a
//    reader that stops the motor between blocks misses them;
//  - playing a .CAS file (js/media/cassette.js tapeGaps, js/media/tape.js): every block of a gapped file gets a leader of at
//    least 128 bytes, as BASIC's half-second wait after restarting the motor needs, even where the file shortened them.
// The expected bytes are built from the format in tools/mame-diff/tape/spec.js (gappedStream), independently of the firmware
// and the decoder; gapread.asm reads the tape the way INPUT#-1 does. tools/mame-diff/tape/run-tape.js runs the pair in MAME.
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
check('gappedStream: namefile (gap flag $FF), 255 + 237 data bytes, end of file, 128 $55 bytes before each',
  JSON.stringify([...Emu.casBlocks(stream)].map((b) => [b.type, b.data.length, b.ok])) === JSON.stringify([[0, 15, true], [1, 255, true], [1, 237, true], [255, 0, true]])
  && leaders(stream).join(' ') === '128 129 129 129' && stream[[...Emu.casBlocks(stream)][0].start + 3 + 10] === 0xFF);
check('buildCas writes exactly that stream for the DATA file D', same(Emu.buildCas([{ name: 'D', type: 'data', data: text }]), stream));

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
  check('gapread.asm reads the expected .CAS: 4 blocks, every checksum good, the text\'s sum', readsAll(r), shown(r));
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
  check(`${id}: gapwrite.asm's recording decodes to exactly the bytes written, 128 $55 bytes before every block`, reached && same(r.bytes, stream),
    `(${r.bytes.length} of ${stream.length} bytes, leaders ${leaders(r.bytes).join(' ')})`);
  if (id !== 'dragon64' && id !== 'coco') continue;
  const wav = Emu.writeWav(samples, 44100);
  for (const [what, bytes, name] of [['the captured .CAS', r.bytes, 't.cas'], ['the captured WAV', wav, 't.wav'], ['the WAV exported from the captured .CAS', Emu.casToWav(r.bytes), 'x.wav']]) {
    const got = read(id, bytes, name);
    check(`${id}: gapread.asm reads ${what} back: every block, the text's sum`, readsAll(got), shown(got));
  }
}

// ---------------- the decoder: a pause with the output held, between a leader and its block ----------------
{
  const rate = 44100, bits = (v) => Array.from({ length: 8 }, (_, k) => (v >> k) & 1);
  // a signal of [bit...] runs with held levels between them: { bits } or { hold: seconds, level }
  const signal = (parts) => {
    const out = [];
    let t = 0;
    for (const p of parts) {
      if (p.hold) { const n = Math.round(p.hold * rate); for (let i = 0; i < n; i++) out.push(p.level); t += n; continue; }
      for (const b of p.bits) {
        const len = rate / (b ? 2400 : 1200), end = t + len;
        for (let i = Math.ceil(t); i < end; i++) out.push(0.7 * Math.sin(2 * Math.PI * (i - t) / len));
        t = end;
      }
    }
    return Float32Array.from(out);
  };
  const blk = [0x55, 0x3C, 0x01, 0x03, 0x10, 0x20, 0x30, 0x64, 0x55];
  for (const [what, hold, level] of [['a held level', 0.004, -0.6], ['silence', 0.004, 0], ['a long silence', 0.5, 0]]) {
    const x = signal([{ hold: 0.2, level: 0 }, { bits: new Array(127).fill(0x55).flatMap(bits) }, { hold, level }, { bits: blk.flatMap(bits) }, { hold: 0.2, level: 0 }]);
    const r = Emu.samplesToCas(x, rate);
    check(`decoder: a leader, then ${what} (${hold * 1000} ms), then $55 $3C and the block: the whole leader is kept`, r.blocks === 1 && leaders(r.bytes)[0] === 128, `(leader ${leaders(r.bytes)[0]})`);
  }
  // a run that is not a leader (fewer than 16 $55 bytes at its end, or none) adds nothing in front of the next block
  for (const [what, run] of [['15 $55 bytes', new Array(15).fill(0x55)], ['data bytes', [0x12, 0x34, 0x56, 0x78, 0x9A, 0xBC, 0xDE, 0xF0, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88, 0x99, 0xAA]]]) {
    const x = signal([{ hold: 0.2, level: 0 }, { bits: run.flatMap(bits) }, { hold: 0.01, level: 0 }, { bits: blk.flatMap(bits) }, { hold: 0.2, level: 0 }]);
    const r = Emu.samplesToCas(x, rate);
    check(`decoder: ${what} before a pause are not taken for a leader`, r.blocks === 1 && same(r.bytes, blk), `(${r.bytes.length} bytes)`);
  }
}

// ---------------- playing a gapped file whose leaders were shortened ----------------
// the stream as the decoder made it before the fix: 2 $55 bytes in front of each data block (the block's own and the trailing
// one of the block before), the namefile's and end-of-file's leaders as they were
{
  const blocks = [...Emu.casBlocks(stream)];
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
  const short = cut(stream, [128, 2, 2, 2]), oneByte = cut(stream, [1, 1, 1, 1]);
  check('the shortened images: leaders 128 2 2 2 and 1 1 1 1', leaders(short).join(' ') === '128 2 2 2' && leaders(oneByte).join(' ') === '1 1 1 1');
  for (const [what, bytes] of [['2-byte leaders before its data blocks (what the decoder used to make of the recording)', short], ['1-byte leaders before every block', oneByte]]) {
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
