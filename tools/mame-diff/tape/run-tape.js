#!/usr/bin/env node
// Cassette comparison with MAME, with our own firmware in place of the BASIC ROM:
//  1. csave: MAME runs the writer and records its cassette output to a WAV; that WAV, decoded by
//     js/media/cassette.js, must be exactly the byte stream the firmware writes (tape/spec.js csaveStream).
//  2. cload: MAME reads files we export with the reader: the .CAS and WAV we capture from our machine running
//     the writer, and the WAV we export from that .CAS (Session.tapeWav's path). Every one must read back
//     3 blocks, 255 data bytes with their sum, and no bad checksum, in MAME as on our machine. Also the WAVs buildCas and casToWav make
//     for the same program (a sine and a square wave, with a player's gaps).
// Two firmware pairs: the Dragon/CoCo 6809 pair (csave.asm/cload.asm) and the MC-10 6803 pair
// (csave6803.asm/cload6803.asm), which reports its counts in memory (the 6803 has one 16-bit register).
//  3. (the 6809 profiles) a gapped DATA file, every block written and read with the motor stopped between blocks:
//     MAME records gapwrite.asm (each block after the motor-start wait, with an 8-byte leader, as BASIC writes one), and
//     that WAV must decode to exactly the stream it writes (spec.js gappedStream); then gapread.asm, which restarts the
//     motor with BASIC's half-second wait before each block, must read every block, with good checksums and the text's
//     sum, from our capture's WAV (its silences kept), the WAV we export from the captured .CAS (a player's gaps:
//     tapeGaps) and the WAV of buildCas's DATA file, in MAME as on our machine. The captured .CAS itself reads in full
//     on our machine (tapeGaps makes up the leaders); MAME's .CAS player makes up none in front of a gapped file's later
//     blocks, and loses the second data block: that is checked as MAME's behaviour (docs/verification.md, "Deviations
//     from MAME").
const fs = require('fs'), path = require('path');
const { firmware, csaveStream, gappedStream, gappedText, gapTable, showGapTable } = require('./spec');
const { loadEmu, writeRoms, mameConfigArgs } = require('../lib/firmware');
const { runMame } = require('../lib/mame');
const { workDir } = require('../lib/workdir');

const Emu = loadEmu();
const expected = csaveStream();
const dataSum = [...Array(255).keys()].reduce((s, i) => (s + ((11 + 37 * i) & 0xFF)) & 0xFFFF, 0);
const want = `X=255 Y=${dataSum} U=3 B=0`;
const want6803 = `X=255 A:B=${dataSum} NBLK=3 NBAD=0`;
const is6803 = (id) => Emu.profiles[id].family === 'mc10';
const pair = (id) => (is6803(id) ? { save: 'csave6803.asm', load: 'cload6803.asm' } : { save: 'csave.asm', load: 'cload.asm' });
let fail = 0;
const check = (name, ok, detail = '') => { if (!ok) fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${detail}`); };

// Registers in HALT, written by a Lua frame callback, then MAME exits. The 6803 has A, B, X only: the block
// count and bad checksums are 16-bit words in memory, high byte first, at $0088 and $008A.
//
// the halt test and the Lua that reports the reader's registers: ./halt.js (shared with run-program-tape.js)
const { haltLua } = require('./halt');

for (const id of process.argv.slice(2).length ? process.argv.slice(2) : ['dragon64', 'coco', 'mc10']) {
  const f = pair(id), mc10 = is6803(id);
  const wantLine = mc10 ? want6803 : want;
  // the MC-10 always has the base 4K; run the 6809 profiles with their defaults
  const config = mc10 ? { ram: 4 } : {};
  const work = workDir(`${id}-tape`);
  // 1. MAME records what the writer writes
  const w = firmware(id, f.save);
  writeRoms(path.join(work, 'csave'), w.system, w.files);
  const rec = path.join(work, 'mame-csave.wav');
  runMame({ work: path.join(work, 'csave'), system: w.system, seconds: 8, args: ['-ext', '', ...mameConfigArgs(config), '-cass', rec],
    lua: 'for tag, c in pairs(manager.machine.cassettes) do c:record() end' });
  const fromMame = fs.existsSync(rec) && fs.statSync(rec).size > 44 ? Emu.wavToCas(fs.readFileSync(rec)) : null;
  check(`${id}: MAME's recording of ${f.save} decodes to the bytes written`, !!fromMame && Buffer.from(fromMame.bytes).equals(Buffer.from(expected)),
    fromMame ? `(${fromMame.bytes.length} of ${expected.length} bytes, ${fromMame.blocks} blocks)` : '(no recording)');

  // our capture of the same firmware, and the files we export from it
  const m = w.machine(config);
  m.deck.startRecording();
  for (let fr = 0; fr < 50 * 40 && m.cpu.pc !== w.haltPc; fr++) m.runFrame();
  const samples = Emu.recordingToSamples(m.deck.stopRecording(), m.tickHz, 44100);
  const ours = Emu.samplesToCas(samples, 44100);
  check(`${id}: our capture of ${f.save} decodes to the bytes written`, Buffer.from(ours.bytes).equals(Buffer.from(expected)));
  // and the tape buildCas writes for the same program (CLOADM, load and exec $3000, the 255 bytes csave.asm writes) as a WAV a player
  // would play: a sine and a square wave, with the player's gaps (casToWav)
  const family = mc10 ? 'mc10' : 'dragon';
  const built = Emu.buildCas([{ name: 'CLOADM', type: 'binary', load: 0x3000, exec: 0x3000, data: Array.from({ length: 255 }, (_, i) => (11 + 37 * i) & 0xFF) }], { family });
  check(`${id}: buildCas writes exactly the stream ${f.save} writes`, Buffer.from(built).equals(Buffer.from(expected)));
  const exports = {
    'captured.cas': ours.bytes,
    'captured.wav': Emu.writeWav(samples, 44100),
    'exported.wav': Emu.casToWav(ours.bytes),
    'built.wav': Emu.casToWav(built, { family }),
    'built-square.wav': Emu.casToWav(built, { family, wave: 'square' }),
  };

  // 2. MAME (and our machine) read them with the reader
  const r = firmware(id, f.load);
  for (const [name, bytes] of Object.entries(exports)) {
    const dir = path.join(work, name.replace('.', '-'));
    writeRoms(dir, r.system, r.files);
    const file = path.join(dir, name), out = path.join(dir, 'regs.txt');
    fs.writeFileSync(file, bytes);
    // MAME's mc10 and alice load a .cas with the alice32 variant of the CoCo format, which puts 15 s of
    // silence before every block (src/lib/formats/coco_cas.cpp:46, applied at :205-217). Our 669-byte capture
    // is a 50.3 s tape there - 15 s header, 15 s before block 1, 15 s more before block 2 - so a 30 s run
    // cannot reach the data at all, and used to "finish" early on the halt test's false positive instead.
    // 70 s leaves room for the reader's own bit timing (it halts at ~36 s). The WAV files are the same signal
    // without that padding and finish in seconds.
    const seconds = mc10 && name.endsWith('.cas') ? 70 : 30;
    runMame({ work: dir, system: r.system, seconds, args: ['-ext', '', ...mameConfigArgs(config), '-cass', file], lua: haltLua(r.haltPc, out, mc10) });
    const got = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '(did not reach HALT)';
    check(`${id}: MAME reads our ${name} with ${f.load}`, got === wantLine, got);
    // the same file on our machine: a WAV goes through the decoder, as Session.insertTape does
    const om = r.machine(config), d = Emu.formats.identify(name, bytes);
    om.deck.insert(new Emu.Tape(d.bytes, om.tickHz, name, om.profile.tape));
    for (let fr = 0; fr < 50 * 40 && om.cpu.pc !== r.haltPc; fr++) om.runFrame();
    const c = om.cpu;
    // the same convention as the Lua above: A is the sum's low byte, so A | B << 8, and the counters are
    // 16-bit, high byte first
    const mine = om.cpu.pc === r.haltPc ? (mc10
      ? `X=${c.x} A:B=${c.a | (c.b << 8)} NBLK=${(c.iram[8] << 8) | c.iram[9]} NBAD=${(c.iram[10] << 8) | c.iram[11]}`
      : `X=${c.x} Y=${c.y} U=${c.u} B=${c.b}`) : '(did not reach HALT)';
    check(`${id}: our machine reads our ${name} with ${f.load}, as MAME does`, mine === wantLine, mine);
  }
  // 3. a gapped DATA file (6809 profiles)
  if (!mc10) {
    const gstream = gappedStream(), text = gappedText();
    const gw = firmware(id, 'gapwrite.asm'), grec = path.join(work, 'mame-gapwrite.wav');
    writeRoms(path.join(work, 'gapwrite'), gw.system, gw.files);
    runMame({ work: path.join(work, 'gapwrite'), system: gw.system, seconds: 16, args: ['-ext', '', ...mameConfigArgs(config), '-cass', grec],
      lua: 'for tag, c in pairs(manager.machine.cassettes) do c:record() end' });
    const gMame = fs.existsSync(grec) && fs.statSync(grec).size > 44 ? Emu.wavToCas(fs.readFileSync(grec)) : null;
    check(`${id}: MAME's recording of gapwrite.asm decodes to the bytes written`, !!gMame && Buffer.from(gMame.bytes).equals(Buffer.from(gstream)),
      gMame ? `(${gMame.bytes.length} of ${gstream.length} bytes, ${gMame.blocks} blocks)` : '(no recording)');
    const gm = gw.machine(config);
    gm.deck.startRecording();
    for (let fr = 0; fr < 50 * 30 && gm.cpu.pc !== gw.haltPc; fr++) gm.runFrame();
    const gSamples = Emu.recordingToSamples(gm.deck.stopRecording(), gm.tickHz, 44100), gOurs = Emu.samplesToCas(gSamples, 44100);
    check(`${id}: our capture of gapwrite.asm decodes to the bytes written`, Buffer.from(gOurs.bytes).equals(Buffer.from(gstream)));
    // gapread.asm's report: the data bytes' sum and the table of the 4 blocks
    const sum = text.reduce((t, v) => (t + v) & 0xFFFF, 0);
    const table = [[0x00, 15, 1, 0x44], [0x01, 255, 1, text[0]], [0x01, 237, 1, text[255]], [0xFF, 0, 1, 0]];
    const wantGap = `Y=${sum} T=${Buffer.from(table.flat()).toString('hex')}`;
    const gExports = {
      'gapped-captured.cas': gOurs.bytes,
      'gapped-captured.wav': Emu.writeWav(gSamples, 44100),
      'gapped-exported.wav': Emu.casToWav(gOurs.bytes),
      'gapped-built.wav': Emu.casToWav(Emu.buildCas([{ name: 'D', type: 'data', data: text }])),
    };
    const gr = firmware(id, 'gapread.asm');
    for (const [name, bytes] of Object.entries(gExports)) {
      const dir = path.join(work, name.replace('.', '-'));
      writeRoms(dir, gr.system, gr.files);
      const file = path.join(dir, name), out = path.join(dir, 'report.txt');
      fs.writeFileSync(file, bytes);
      runMame({ work: dir, system: gr.system, seconds: 40, args: ['-ext', '', ...mameConfigArgs(config), '-cass', file], lua: haltLua(gr.haltPc, out, false, { table: true }) });
      const got = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '(did not reach HALT)';
      const show = (line) => { const m = /T=([0-9a-f]*)/.exec(line); return m ? `${line.split(' ')[0]} ${showGapTable(gapTable(Buffer.from(m[1], 'hex')))}` : line; };
      // MAME plays the .CAS's own 8-byte leaders, which the reader's wait runs past: the second data block is lost
      const wantMame = name.endsWith('.cas') ? `Y=${text.slice(0, 255).reduce((t, v) => (t + v) & 0xFFFF, 0)} T=${Buffer.from([table[0], table[1], table[3]].flat()).toString('hex')}` : wantGap;
      check(`${id}: MAME reads our ${name} with gapread.asm${name.endsWith('.cas') ? ' (its player makes up no leaders: the second data block is lost)' : ''}`, got === wantMame, show(got));
      const om = gr.machine(config), d = Emu.formats.identify(name, bytes);
      om.deck.insert(new Emu.Tape(d.bytes, om.tickHz, name, om.profile.tape));
      for (let fr = 0; fr < 50 * 60 && om.cpu.pc !== gr.haltPc; fr++) om.runFrame();
      const mine = om.cpu.pc === gr.haltPc ? `Y=${om.cpu.y} T=${Buffer.from(om.ram.slice(0x1000, om.cpu.u)).toString('hex')}` : '(did not reach HALT)';
      check(`${id}: our machine reads our ${name} with gapread.asm${name.endsWith('.cas') ? ', every block' : ', as MAME does'}`, mine === wantGap, show(mine));
    }
  }
  fs.rmSync(work, { recursive: true, force: true });
}
console.log(fail ? `${fail} FAILED` : 'tape comparison with MAME passed');
process.exitCode = fail ? 1 : 0;
