// Run: node tests/picture.test.js
//
// One picture (Session.picture) for every screenshot path: the command line's --screenshot, --screen-gfx and
// --expect-screenshot, and the MCP server's screenshot, screen_pixels and compare_screenshot.
//  - stopped inside a frame (a step), the picture is the last whole frame, mid_frame true, on both: the same PNG, byte
//    for byte; --picture drawing / picture: "drawing" gives the frame being drawn instead, the same on both, and not
//    the whole one;
//  - a frame that ends makes the frame on the screen the picture again (mid_frame false);
//  - the same picture frames later says unchanged { frames, since_frame } on both;
//  - a step that crosses a frame's end makes the frame it closed the picture, the same on both;
//  - --picture drawing --screen-gfx reads the rows screen_pixels picture "drawing" reads; --screen notes the drawing.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const M = require('../cli/mcp.js'), LT = require('../js/mcp/local-tools.js'), { framePng } = require('../cli/cloadm.js');

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const J = JSON.stringify;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-picture-'));
const at = (f) => path.join(TMP, f);
const cli = (args) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }); let json = null; try { json = JSON.parse(r.stdout); } catch (e) { /* none */ } return { code: r.status, json }; };
const steps = (r, name) => (r.json ? r.json.steps.filter((x) => x.step === name) : []);
const same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;

// a screen that changes all the time: two characters of the text screen counted up as fast as the CPU can
const SRC = ' ORG $3000\nSTART ORCC #$50\nLOOP INC $0400\n INC $0420\n INC $0440\n BRA LOOP\n END START\n';
fs.writeFileSync(at('anim.asm'), SRC);
// a picture that does not change: the program stops at HALT
const STILL = ' ORG $3000\nSTART ORCC #$50\n INC $0400\nH BRA H\n END START\n';
fs.writeFileSync(at('still.asm'), STILL);

(async () => {
  const tb = LT.createLocalToolbox(M.nodeHost({ mediaRoot: TMP, roms: [], png: framePng }));
  const fresh = async (source) => {
    const b = await tb.call('boot', { model: 'coco', roms: false }), D = { machine_id: b.data.machine.machine_id };
    await tb.call('assemble_and_run', Object.assign({ source }, D));
    return D;
  };

  // ---- inside a frame: the whole one, or the one being drawn ----
  {
    const c = cli(['-m', 'coco', '--asm', at('anim.asm'), '--frames', '3', '--step', '700', '--screenshot', at('whole.png'), '--picture', 'drawing', '--screenshot', at('drawing.png'), '--picture', 'whole', '--frames', '1', '--screenshot', at('after.png')]);
    const D = await fresh(SRC);
    await tb.call('run_frames', Object.assign({ frames: 3 }, D));
    await tb.call('step', Object.assign({ count: 700 }, D));
    const whole = await tb.call('screenshot', D), drawing = await tb.call('screenshot', Object.assign({ picture: 'drawing' }, D));
    await tb.call('run_frames', Object.assign({ frames: 1 }, D));
    const after = await tb.call('screenshot', D);
    const [cw, cd, ca] = steps(c, 'screenshot');
    check('stopped inside a frame: --screenshot and screenshot give the last whole frame, the same PNG, mid_frame true on both',
      c.code === 0 && whole.ok && cw.mid_frame === true && whole.data.mid_frame === true && same(whole.image, fs.readFileSync(at('whole.png'))), J([c.json && c.json.error, cw, whole.data]));
    check('--picture drawing and picture "drawing" give the frame being drawn, the same PNG on both, not the whole one',
      drawing.ok && cd.mid_frame === false && drawing.data.mid_frame === false && same(drawing.image, fs.readFileSync(at('drawing.png'))) && !same(drawing.image, whole.image), J([cd, drawing.data]));
    check('a frame that ends makes the frame on the screen the picture again: mid_frame false, the same PNG on both',
      after.ok && ca.mid_frame === false && after.data.mid_frame === false && same(after.image, fs.readFileSync(at('after.png'))), J([ca, after.data]));
    const gfx = cli(['-m', 'coco', '--asm', at('anim.asm'), '--frames', '3', '--step', '700', '--screen-gfx', '0,0,16,8']);
    const D2 = await fresh(SRC);
    await tb.call('run_frames', Object.assign({ frames: 3 }, D2));
    await tb.call('step', Object.assign({ count: 700 }, D2));
    const px = await tb.call('screen_pixels', Object.assign({ region: { x: 0, y: 0, width: 16, height: 8 }, rows: true }, D2));
    check('--screen-gfx and screen_pixels read the same whole frame, mid_frame true on both', gfx.code === 0 && px.ok && steps(gfx, 'screen-gfx')[0].mid_frame === true && px.data.mid_frame === true
      && J(steps(gfx, 'screen-gfx')[0].rows) === J(px.data.rows), J([steps(gfx, 'screen-gfx')[0] && steps(gfx, 'screen-gfx')[0].mid_frame, px.data && px.data.mid_frame]));
  }

  // ---- a step that crosses a frame's end: the frame it closed is the picture (Session.frameClosed), on both ----
  {
    const c = cli(['-m', 'coco', '--asm', at('anim.asm'), '--frames', '3', '--step', '700', '--step', '3000', '--screenshot', at('crossed.png'), '--picture', 'drawing', '--screenshot', at('crossed-drawing.png')]);
    const D = await fresh(SRC);
    await tb.call('run_frames', Object.assign({ frames: 3 }, D));
    await tb.call('step', Object.assign({ count: 700 }, D));
    const st = await tb.call('step', Object.assign({ count: 3000 }, D));
    const shot = await tb.call('screenshot', D), [cc, cd] = steps(c, 'screenshot'), cs = steps(c, 'step')[1];
    check('--step crossing a frame end and MCP step: the same cycles and registers, the same picture (the frame it closed), mid_frame true on both, not the frame being drawn',
      c.code === 0 && st.ok && shot.ok && cs && cs.cycles === st.data.cycles && cs.cycles > 14000 && J(cs.registers) === J(st.data.registers) && cc.mid_frame === true && shot.data.mid_frame === true
      && same(shot.image, fs.readFileSync(at('crossed.png'))) && !same(fs.readFileSync(at('crossed.png')), fs.readFileSync(at('crossed-drawing.png'))) && cd.mid_frame === false,
      J([c.json && c.json.error, cs && cs.cycles, st.data && st.data.cycles, cc && cc.mid_frame, shot.data && shot.data.mid_frame]));
  }

  // ---- --picture drawing: --screen-gfx and screen_pixels picture "drawing" read the same frame being drawn ----
  {
    const gfx = cli(['-m', 'coco', '--asm', at('anim.asm'), '--frames', '3', '--step', '700', '--picture', 'drawing', '--screen-gfx', '0,0,16,8', '--picture', 'whole', '--screen-gfx', '0,0,16,8']);
    const D = await fresh(SRC);
    await tb.call('run_frames', Object.assign({ frames: 3 }, D));
    await tb.call('step', Object.assign({ count: 700 }, D));
    const px = await tb.call('screen_pixels', Object.assign({ region: { x: 0, y: 0, width: 16, height: 8 }, rows: true, picture: 'drawing' }, D));
    const [gd, gw] = steps(gfx, 'screen-gfx');
    check('--picture drawing --screen-gfx and screen_pixels picture "drawing": the same rows, mid_frame false on both, not the whole frame\'s rows',
      gfx.code === 0 && px.ok && gd && gd.mid_frame === false && px.data.mid_frame === false && J(gd.rows) === J(px.data.rows) && gw && gw.mid_frame === true && J(gw.rows) !== J(gd.rows),
      J([gfx.json && gfx.json.error, gd && gd.mid_frame, px.data && px.data.mid_frame, px.error]));
  }

  // ---- --screen under --picture drawing notes the frame being drawn, as --screenshot then compares ----
  {
    // the top row poked after a whole frame, then a step inside the next frame past it: the frame being drawn shows the
    // poke, the last whole frame does not. Five frames later the picture is the same as the one --screen saw.
    const c = cli(['-m', 'coco', '--asm', at('still.asm'), '--frames', '5', '--picture', 'drawing', '--poke', '0x0400=0x41,0x41,0x41', '--step', '2000', '--screen', '--frames', '5', '--screenshot', at('noted.png')]);
    const shot = steps(c, 'screenshot')[0];
    check('--picture drawing: --screen notes the frame being drawn, so --screenshot 5 frames later says unchanged { frames: 5 }',
      c.code === 0 && shot && shot.unchanged && shot.unchanged.frames === 5, J([c.json && c.json.error, shot && shot.unchanged]));
  }

  // ---- the same picture frames later ----
  {
    const c = cli(['-m', 'coco', '--asm', at('still.asm'), '--frames', '5', '--screenshot', at('s1.png'), '--frames', '20', '--screenshot', at('s2.png')]);
    const D = await fresh(STILL);
    await tb.call('run_frames', Object.assign({ frames: 5 }, D));
    await tb.call('screenshot', D);
    await tb.call('run_frames', Object.assign({ frames: 20 }, D));
    const s2 = await tb.call('screenshot', D), c2 = steps(c, 'screenshot')[1];
    check('the same picture 20 frames later: unchanged { frames: 20, since_frame } on both, the same frame numbers', c2 && c2.unchanged && s2.ok && s2.data.unchanged
      && c2.unchanged.frames === 20 && s2.data.unchanged.frames === 20 && c2.unchanged.since_frame === s2.data.unchanged.since_frame, J([c2 && c2.unchanged, s2.data && s2.data.unchanged]));
  }

  const bad = cli(['-m', 'coco', '--picture', 'half']);
  const D = await fresh(STILL), badm = await tb.call('screenshot', Object.assign({ picture: 'half' }, D));
  check('a picture that is neither whole nor drawing: exit 2 and bad-argument', bad.code === 2 && !badm.ok && badm.error.code === 'bad-argument', J([bad.json && bad.json.error, badm.error]));

  fs.rmSync(TMP, { recursive: true, force: true });
  process.exitCode = fail ? 1 : 0;
  console.log(fail ? `\n${fail} FAILED` : '\nall picture checks passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
