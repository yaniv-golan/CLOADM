// Run: node tests/ssfm-screenshot.test.js
//
// A picture on the SuperSprite FM+'s own V9958 screen, checked end to end through the two REAL surfaces that show it:
//
//  1. the command line's screenshot step: `node cli/cloadm.js --load-snapshot X --screenshot out.png`, a subprocess
//     opening the snapshot file and encoding with its own host `png` (cli/cloadm.js framePng: zlib level 9);
//  2. the MCP server's `screenshot` tool, driven through js/mcp/tools.js with the server's own host (cli/mcp.js
//     nodeHost, exactly as cli/cloadm.js --mcp builds it) over a fresh Session that boots and restores the same file.
//
// Each surface has its own Session, its own restored machine and its own encoder, so this compares two real screenshots
// rather than one function with itself. The PNGs are compared BYTE for byte — both hosts bind the same encoder with the
// same zlib, so identical pixels give identical files (measured: 2340 = 2340 bytes on this card picture) — and both are
// DECODED and compared as RGBA as well, so a difference in the image is reported as pixels, not as a byte count.
//
// The picture is made NON-BLANK by running a small program that writes the card's VDP registers, fills VRAM through the
// data port, and selects the card's screen through the card's own video switch (the writes tools/browser-check.js's
// SSFM case uses): a blank frame would let a wrong-screen bug pass for a blank frame.
//
// An indexed frame whose ONLY its colour table changes must change debugger.frameHash, the fingerprint the command
// line and the MCP server use to say "the same picture as the last screenshot": a frame's colours live in its table, so
// a fingerprint over the codes alone would call two different pictures the same.
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), { spawnSync } = require('child_process');
const Emu = require('./load')();
const M = require('../cli/mcp.js'), LT = require('../js/mcp/local-tools.js');
const { framePng } = require('../cli/cloadm.js');   // the server host's encoder (cli/cloadm.js --mcp passes this)
const { frameHash } = require('../js/debugger.js');

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const J = JSON.stringify;
const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-ssfm-shot-')));
const at = (n) => path.join(TMP, n);
const decode = (bytes) => Emu.decodePng(bytes, { inflate: zlib.inflateSync });
const sameRgba = (a, b) => !!a && !!b && a.width === b.width && a.height === b.height && a.rgba.length === b.rgba.length && a.rgba.every((v, i) => v === b.rgba[i]);
// non-black colour bytes (RGBA: skip every alpha byte, which a drawn picture leaves at 255)
const nonBlack = (img) => img.rgba.reduce((n, v, i) => n + ((i % 4 !== 3 && v !== 0) ? 1 : 0), 0);

// A Dragon 64 with the card in, its V9958 screen shown, and a program that fills VRAM so the picture is not blank.
// The writes are tools/browser-check.js's SSFM case: PAL G4, an 8 KiB block of colour 6, then the card's own video
// switch ($FF7E = 0 selects the V9958) — without that last write the card keeps showing the motherboard (view "main")
// and a "screenshot" of it would be a VDG frame, which is the bug this test exists to catch.
function drawnCard() {
  const s = new Emu.Session({ store: Emu.memoryStore(), media: Emu.memoryStore() });
  s.switchMachine('dragon64', { ssfmPort: 'native' }, { menu: false });
  s.insertSsfm();
  const m = s.personMachine;
  const writes = [[0xff79, 6], [0xff79, 128], [0xff79, 64], [0xff79, 129], [0xff79, 2], [0xff79, 137],
    [0xff79, 1], [0xff79, 135], [0xff79, 0], [0xff79, 64], [0xff78, 0x66], [0xff7e, 0]];
  const src = [' ORG $3000', ...writes.flatMap(([a, v]) => a === 0xff78
    ? [' LDX #8192', ' LDA #102', 'FILL STA 65400', ' LEAX -1,X', ' BNE FILL'] : [' LDA #' + v, ' STA ' + a]),
    'H BRA H', ' END $3000'].join('\n');
  const asm = Emu.assemble(src, '6809');
  if (!asm.ok) throw new Error('the card program did not assemble: ' + J(asm.errors));
  s.inject(asm.segments, 0x3000, m);
  for (let i = 0; i < 40 && m.screenCard.view !== 'v9958'; i++) m.runFrame();
  for (let i = 0; i < 3; i++) m.runFrame();
  if (m.screenCard.view !== 'v9958') throw new Error(`the card did not switch to its V9958 screen (view ${m.screenCard.view})`);
  return { session: s, machine: m };
}

// The MCP server's screenshot tool on a fresh Session, booting the card model and restoring the snapshot file.
async function mcpScreenshot(snapshotName) {
  const host = M.nodeHost({ mediaRoot: TMP, roms: [], png: framePng });
  const tb = LT.createLocalToolbox(host);
  const b = await tb.call('boot', { model: 'dragon64', roms: false, options: { ssfmPort: 'native' } });
  if (!b.ok) throw new Error('boot: ' + b.error.code + ' ' + (b.error.detail || ''));
  const D = { machine_id: b.data.machine.machine_id };
  const rs = await tb.call('restore_snapshot', Object.assign({ path: snapshotName }, D));
  if (!rs.ok) throw new Error('restore_snapshot: ' + rs.error.code + ' ' + (rs.error.detail || ''));
  const shot = await tb.call('screenshot', D);
  if (!shot.ok) throw new Error('screenshot: ' + shot.error.code + ' ' + (shot.error.detail || ''));
  return { image: Buffer.from(shot.image), data: shot.data };
}

(async () => {
  const { session } = drawnCard();
  fs.writeFileSync(at('card.cloadm'), (await session.snapshotFile(new Date(0))).bytes);
  const orig = decode(framePng(session.picture().frame));
  check('the drawn V9958 picture is real: the card\'s own size, not blank',
    orig.width === 544 && orig.height === 568 && nonBlack(orig) > 1000, `${orig.width}x${orig.height}, ${nonBlack(orig)} non-black colour bytes`);

  // ---- surface 1: the command line, as a subprocess opening the snapshot file ----
  const cliPng = at('cli.png');
  const cli = spawnSync(process.execPath, [path.join(ROOT, 'cli', 'cloadm.js'),
    '--load-snapshot', at('card.cloadm'), '--screenshot', cliPng, '--json'], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const cliBytes = fs.existsSync(cliPng) ? fs.readFileSync(cliPng) : null;
  const cliImg = cliBytes && decode(cliBytes);
  check('the command line\'s --load-snapshot --screenshot wrote a PNG of the V9958 picture',
    cli.status === 0 && !!cliImg && cliImg.width === 544 && nonBlack(cliImg) > 1000,
    cli.status ? cli.stderr.slice(-300) : cliImg ? `${cliImg.width}x${cliImg.height}, ${nonBlack(cliImg)} non-black` : 'no png');

  // ---- surface 2: the MCP screenshot tool, through the server's own host ----
  let mcp;
  try { mcp = await mcpScreenshot('card.cloadm'); } catch (e) { mcp = { error: e.message }; }
  const mcpImg = mcp.image ? decode(mcp.image) : null;
  check('the MCP screenshot tool: the same size as the card\'s screen, not blank',
    !!mcpImg && mcpImg.width === 544 && mcpImg.height === 568 && nonBlack(mcpImg) > 1000,
    mcp.error || `${mcpImg.width}x${mcpImg.height}, ${nonBlack(mcpImg)} non-black`);

  // The comparison: identical PNG bytes (same encoder and zlib on both hosts) AND identical decoded pixels.
  check('the two real surfaces produce the SAME PNG bytes for the V9958 picture',
    !!cliBytes && !!mcp.image && cliBytes.equals(mcp.image),
    cliBytes && mcp.image ? `${cliBytes.length} vs ${mcp.image.length} bytes` : 'one is missing');
  check('...and the same decoded pixels (RGBA), so a difference would be an image difference',
    sameRgba(cliImg, mcpImg), cliImg && mcpImg ? `${cliImg.width}x${cliImg.height} vs ${mcpImg.width}x${mcpImg.height}` : 'one is missing');
  // the card's screen, specifically: the frame carries the block's colour, which only the card draws
  const cardColour = Emu.frameToRGBA(session.picture().frame).includes(0xff2424b6);
  check('the picture really is the card\'s (its VRAM block colour is in the frame)', cardColour);

  // framePng draws a table-less (direct-colour) frame from its RGBA: the card's frame is RGBA in `data`, with no
  // code->colour table, and the PNG must be those pixels. A build that assumed a table (indexing data as codes into a
  // missing palette) would draw something else here.
  {
    const f = { width: 2, height: 1, data: new Uint32Array([0xff2424b6, 0xff00ff00]) };
    const img = decode(Emu.framePng(f, { deflate: zlib.deflateSync }));
    check('framePng draws a table-less (direct-colour) frame from its RGBA, pixel for pixel',
      !f.table && img.width === 2 && img.height === 1 && Array.from(img.rgba).join(',') === [0xb6, 0x24, 0x24, 0xff, 0x00, 0xff, 0x00, 0xff].join(','),
      `${img.width}x${img.height}, ${Array.from(img.rgba).map((v) => v.toString(16).padStart(2, '0')).join(' ')}`);
  }

  // ---- the mutants this test is built to catch ----
  // Both are applied to a COPY of the tree (js/ and cli/), the command line's screenshot step edited in the copy, so
  // the mutant runs as a real subprocess from a real file — not a rigged closure. Each is the same shape as a real
  // bug: the surface shows a different picture at the SAME size (the wrong screen, a colour table misread), or at a
  // different size (a scale).
  const shotStep = '    const { frame, midFrame, unchanged } = this.s.picture({ note: true, drawing: this.drawing });\n    writeFile(file, framePng(frame));';
  const mutant = (to) => {
    const root = fs.mkdtempSync(path.join(TMP, 'mutant-'));
    for (const d of ['js', 'cli']) fs.cpSync(path.join(ROOT, d), path.join(root, d), { recursive: true });
    const f = path.join(root, 'cli', 'cloadm.js'), text = fs.readFileSync(f, 'utf8');
    if (text.split(shotStep).length !== 2) return null;
    fs.writeFileSync(f, text.replace(shotStep, to));
    return f;
  };
  const runMutant = (f) => {
    const p = at('mutant.png');
    const r = spawnSync(process.execPath, [f, '--load-snapshot', at('card.cloadm'), '--screenshot', p, '--json'], { encoding: 'utf8', maxBuffer: 64 << 20 });
    return { r, bytes: fs.existsSync(p) ? fs.readFileSync(p) : null };
  };
  // (a) the MOTHERBOARD screen's pixels, stretched into the card's size: a same-size, different picture. This is the
  //     class where one surface draws the wrong screen — a size-only guard would pass it, a pixel comparison does not.
  {
    const f = mutant(`    const { frame, midFrame, unchanged } = this.s.picture({ note: true, drawing: this.drawing });
    // mutant: the motherboard screen's pixels stretched into the card's size (same size, wrong picture)
    const main = Emu.frameToRGBA(this.s.shownMachine.snapshotPicture());
    const wrong = new Uint32Array(frame.width * frame.height);
    for (let i = 0; i < wrong.length; i++) wrong[i] = main[i % main.length];
    writeFile(file, framePng({ width: frame.width, height: frame.height, data: wrong }));`);
    check('mutant (a screenshot draws the motherboard screen at the card\'s size) is applicable', !!f);
    if (f) {
      const { r, bytes } = runMutant(f);
      const img = bytes && decode(bytes);
      check('mutant (wrong screen, same size): the byte and pixel comparisons fail it, the size check alone would not',
        r.status === 0 && !!img && img.width === cliImg.width && img.height === cliImg.height && !sameRgba(img, cliImg) && !bytes.equals(cliBytes),
        r.status ? r.stderr.slice(-300) : `${img.width}x${img.height} same size ${img.width === cliImg.width}; same pixels ${sameRgba(img, cliImg)}`);
    }
  }
  // (b) a different scale: the card picture at scale 2, the size every screenshot check trips on first
  {
    const f = mutant(shotStep.replace('framePng(frame)', 'framePng(frame, 2)'));
    check('mutant (a screenshot at scale 2) is applicable', !!f);
    if (f) {
      const { r, bytes } = runMutant(f);
      const img = bytes && decode(bytes);
      check('mutant (scale 2): the size differs, so it is not the same picture',
        r.status === 0 && !!img && img.width === cliImg.width * 2 && !sameRgba(img, cliImg) && !bytes.equals(cliBytes),
        r.status ? r.stderr.slice(-300) : `${img.width}x${img.height} vs ${cliImg.width}x${cliImg.height}`);
    }
  }
  // An indexed frame whose ONLY its colour table changes must change frameHash — the fingerprint the "same
  // picture as the last screenshot" note is built on. The mutant is the real bug: a hash over the codes alone, which
  // calls two different pictures the same.
  {
    const data = new Uint8Array(64).fill(3);                        // an indexed frame: codes, no direct colour
    const tableA = new Uint32Array(256).map((_, i) => (0xff000000 | i) >>> 0);
    const tableB = tableA.slice(); tableB[3] = 0xff00ff00;           // only the colour of code 3 changes (palette/CSS)
    const a = { width: 8, height: 8, data, table: tableA };
    const b = { width: 8, height: 8, data: data.slice(), table: tableB };
    check('an indexed frame with only its colour table changed changes frameHash', frameHash(a) !== frameHash(b), `${frameHash(a)} vs ${frameHash(b)}`);
    // the mutant: frameHash without its table loop, imported from a copy of the tree — as a real edit, not a proxy
    const root = fs.mkdtempSync(path.join(TMP, 'mutant-hash-'));
    fs.cpSync(path.join(ROOT, 'js'), path.join(root, 'js'), { recursive: true });
    // debugger.js imports './asm/...' etc. by relative path, so a copy under <root>/js resolves its own siblings
    const f = path.join(root, 'js', 'debugger.js'), text = fs.readFileSync(f, 'utf8');
    const loop = '  if (f.table) for (let i = 0; i < f.table.length; i++) { const v = f.table[i]; mix(v); mix(v >> 8); mix(v >> 16); mix(v >> 24); }\n';
    check('mutant (frameHash without its table loop) is applicable', text.split(loop).length === 2);
    if (text.split(loop).length === 2) {
      fs.writeFileSync(f, text.replace(loop, '  // mutant: the table is not mixed\n'));
      const Mutant = await import(require('url').pathToFileURL(f).href);
      check('mutant (frameHash ignores the table): the two frames compare equal, so the check above is what catches it',
        Mutant.frameHash(a) === Mutant.frameHash(b), `${Mutant.frameHash(a)} vs ${Mutant.frameHash(b)}`);
    }
  }

  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* none */ }
  console.log(fail ? `${fail} SuperSprite screenshot checks FAILED` : 'all SuperSprite screenshot checks passed');
  if (fail) process.exitCode = 1;
})().catch((e) => {
  console.log('FAIL the test threw: ' + e.stack);
  process.exitCode = 1;
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e2) { /* none */ }
});
