// Run: node tests/mcp-files.test.js
//
// The MCP server's record and compare_screenshot (js/mcp/local-tools.js), against the command line's --wav, --record
// and --expect-screenshot on the same program and the same frames: the files are byte for byte the same, as both go
// through the same recorder (js/media/recording.js) and the same comparison (js/media/picture-diff.js).
//  - record { sound } ... stop: the WAV --wav writes;
//  - record { video } ... stop: the AVI --record writes; every frame run in between (run_frames, hold) goes in;
//  - compare_screenshot: a picture the CLI saved matches the frame (0 differing); later it does not, the first pixel
//    and the count as --expect-screenshot reports them, and diff writes the same picture as --diff;
//  - refusals: two at once, a stop with none under way, a path of the wrong kind, a reference that is not a PNG;
//  - Claude's side panel lists neither.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const Emu = require('./load')();
const M = require('../cli/mcp.js'), LT = require('../js/mcp/local-tools.js'), { framePng, decodePng, rgbaPng } = require('../cli/cloadm.js');

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const J = JSON.stringify;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-mcp-files-'));
const cli = (args) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }); let json = null; try { json = JSON.parse(r.stdout); } catch (e) { /* none */ } return { code: r.status, json, out: r.stdout }; };
const at = (f) => path.join(TMP, f), same = (a, b) => fs.existsSync(at(a)) && fs.existsSync(at(b)) && Buffer.compare(fs.readFileSync(at(a)), fs.readFileSync(at(b))) === 0;
const D = { machine_id: 'm1' };

(async () => {
  // a program with sound and a moving picture: framecount (a key held draws a line, one byte a tick) as a .bin
  const asm = Emu.assemble(fs.readFileSync(path.join(ROOT, 'docs/examples/framecount.asm'), 'utf8'), '6809');
  fs.writeFileSync(at('fc.bin'), Emu.toBinary(asm, { format: 'decb' }));
  const tb = LT.createLocalToolbox(M.nodeHost({ mediaRoot: TMP, roms: [], png: framePng, decodePng: (b) => decodePng(b, 'the reference PNG'), rgbaPng: (w, h, rgba) => rgbaPng(w, h, Buffer.from(rgba)) }));
  const fresh = async () => { await tb.call('boot', { model: 'coco', roms: false }); await tb.call('load', Object.assign({ path: 'fc.bin' }, D)); };

  // ---------------- record { sound } and { video } ----------------
  {
    const c = cli(['-m', 'coco', '--load', at('fc.bin'), '--wav', at('cli.wav'), '--frames', '10', '--hold', 'SPACE:5', '--frames', '5', '--wav-stop',
      '--record', at('cli.avi'), '--frames', '8', '--hold', 'SPACE:4', '--record-stop']);
    await fresh();
    const s1 = await tb.call('record', Object.assign({ sound: 'mcp.wav' }, D));
    await tb.call('run_frames', Object.assign({ frames: 10 }, D));
    await tb.call('hold', Object.assign({ keys: ['SPACE'], frames: 5 }, D));
    await tb.call('run_frames', Object.assign({ frames: 5 }, D));
    const e1 = await tb.call('record', Object.assign({ stop: true }, D));
    const s2 = await tb.call('record', Object.assign({ video: 'mcp.avi' }, D));
    await tb.call('run_frames', Object.assign({ frames: 8 }, D));
    await tb.call('hold', Object.assign({ keys: ['SPACE'], frames: 4 }, D));
    const e2 = await tb.call('record', Object.assign({ stop: true }, D));
    check('record { sound } ... stop: the WAV --wav writes, byte for byte (20 frames, held keys too)', c.code === 0 && s1.ok && e1.ok && e1.data.written === 'mcp.wav' && same('cli.wav', 'mcp.wav'),
      J([c.code, s1.data || s1.error, e1.data || e1.error]));
    check('record { video } ... stop: the AVI --record writes, byte for byte (12 frames)', s2.ok && e2.ok && e2.data.frames === 12 && same('cli.avi', 'mcp.avi'), J([s2.data || s2.error, e2.data || e2.error]));
  }

  // ---------------- compare_screenshot ----------------
  {
    const c = cli(['-m', 'coco', '--load', at('fc.bin'), '--frames', '10', '--screenshot', at('ref.png'), '--hold', 'SPACE:3', '--diff', at('cli-diff.png'), '--expect-screenshot', at('ref.png')]);
    const exp = c.json && c.json.error && c.json.error.screenshot;
    await fresh();
    await tb.call('run_frames', Object.assign({ frames: 10 }, D));
    const m1 = await tb.call('compare_screenshot', Object.assign({ path: 'ref.png' }, D));
    await tb.call('hold', Object.assign({ keys: ['SPACE'], frames: 3 }, D));
    const m2 = await tb.call('compare_screenshot', Object.assign({ path: 'ref.png', diff: 'mcp-diff.png' }, D));
    const m3 = await tb.call('compare_screenshot', Object.assign({ path: 'ref.png', tolerance: m2.data ? m2.data.differing : 0 }, D));
    check('compare_screenshot: the frame the CLI saved matches (0 differing)', m1.ok && m1.data.matches && m1.data.differing === 0, J(m1.data || m1.error));
    check('after a held key it differs, as --expect-screenshot reports: the count and the first pixel; diff writes the picture --diff writes',
      c.code === 1 && exp && m2.ok && !m2.data.matches && m2.data.differing === exp.differing && J(m2.data.first) === J(exp.first) && same('cli-diff.png', 'mcp-diff.png'), J([m2.data, exp]));
    check('a tolerance that covers them: matches', m3.ok && m3.data.matches, J(m3.data));
  }

  // ---------------- pictureDiff on hand-built pictures (the expected values written out, not computed) ----------------
  {
    const pic = (px) => ({ width: 2, height: 2, rgba: Uint8Array.from(px.flat()) });
    const ref = pic([[0, 0, 0, 255], [10, 20, 30, 255], [1, 2, 3, 255], [9, 9, 9, 255]]);
    const got = pic([[255, 0, 0, 255], [10, 20, 30, 255], [1, 2, 3, 255], [9, 9, 9, 0]]);
    const r = Emu.pictureDiff(got, ref, { diff: true });
    check('pictureDiff: pixel (0,0) differing is the first; the alpha byte counts; the diff picture is red there and a third elsewhere',
      r.differing === 2 && J(r.first) === J({ x: 0, y: 0, expected: '#000000FF', actual: '#FF0000FF' })
      && J(Array.from(r.diff)) === J([255, 0, 0, 255, 3, 6, 10, 255, 0, 0, 1, 255, 255, 0, 0, 255]), J([r.differing, r.first, r.diff && Array.from(r.diff)]));
    // 3x3, only pixel 7 differs: x 1, y 2 (a row counted as width + 1 would put it at y 1)
    const grey = (n) => Array.from({ length: n }, () => [50, 50, 50, 255]);
    const ref3 = { width: 3, height: 3, rgba: Uint8Array.from(grey(9).flat()) }, got3 = { width: 3, height: 3, rgba: Uint8Array.from(grey(9).flat()) };
    got3.rgba[7 * 4] = 51;
    const r3 = Emu.pictureDiff(got3, ref3);
    check('pictureDiff: the first differing pixel away from the corner is at x 1, y 2', r3.differing === 1 && J(r3.first) === J({ x: 1, y: 2, expected: '#323232FF', actual: '#333232FF' }), J(r3.first));
  }

  // ---------------- refusals ----------------
  {
    await fresh();
    fs.writeFileSync(at('not.png'), 'not a picture');
    const both = await tb.call('record', Object.assign({ sound: 'a.wav', video: 'a.avi' }, D));
    const none = await tb.call('record', Object.assign({ stop: true }, D));
    const kind = await tb.call('record', Object.assign({ sound: 'a.avi' }, D));
    const notPng = await tb.call('compare_screenshot', Object.assign({ path: 'not.png' }, D));
    check('refused: two at once, a stop with none under way, a sound path that is not .wav (bad-argument); a reference that is not a PNG (bad-media)',
      !both.ok && both.error.code === 'bad-argument' && !none.ok && /no recording under way/.test(none.error.detail) && !kind.ok && kind.error.code === 'bad-argument'
      && !notPng.ok && notPng.error.code === 'bad-media' && /not a PNG/.test(notPng.error.detail), J([both.error, none.error, kind.error, notPng.error]));
  }

  // ---------------- a reference of another size: the same answer on both (pictureCompare) ----------------
  {
    await fresh();
    fs.writeFileSync(at('small.png'), rgbaPng(2, 2, Buffer.alloc(16, 255)));
    const m = await tb.call('compare_screenshot', Object.assign({ path: 'small.png' }, D));
    const c = cli(['-m', 'coco', '--load', at('fc.bin'), '--frames', '1', '--expect-screenshot', at('small.png')]);
    const cs = c.json && c.json.error && c.json.error.screenshot;
    check('a reference of another size: matches false with both sizes on MCP; the CLI fails the expectation with the same fields', m.ok && m.data.matches === false && J(m.data.reference) === J({ width: 2, height: 2 }) && /small\.png is 2x2/.test(m.data.note)
      && c.code === 1 && cs && J(cs.reference) === J(m.data.reference) && cs.width === m.data.width && cs.tolerance === 0, J([m.data, c.json && c.json.error]));
  }

  // ---------------- close_machine during a recording: finished and written, and said (the last use of m1) ----------------
  {
    await fresh();
    await tb.call('record', Object.assign({ sound: 'closing.wav' }, D));
    await tb.call('run_frames', Object.assign({ frames: 5 }, D));
    const c = await tb.call('close_machine', D);
    check('close_machine during a recording writes its file first and says so', c.ok && c.data.recording && c.data.recording.written === 'closing.wav' && fs.existsSync(at('closing.wav'))
      && fs.statSync(at('closing.wav')).size === c.data.recording.size, J(c.data));
  }
  // a recording whose file cannot be written (its folder gone): the machine is closed all the same, the failure said
  {
    const b = await tb.call('boot', { model: 'coco', roms: false }), E = { machine_id: b.data.machine.machine_id };
    fs.mkdirSync(at('gone'));
    const rec = await tb.call('record', Object.assign({ sound: 'gone/closing.wav' }, E));
    await tb.call('run_frames', Object.assign({ frames: 5 }, E));
    fs.rmSync(at('gone'), { recursive: true, force: true });
    const c = await tb.call('close_machine', E), after = await tb.call('machine_info', E);
    check('close_machine whose recording cannot be written: closed all the same (no-machine after), recording.error says why, no throw',
      rec.ok && c.ok && c.data.closed === E.machine_id && c.data.recording && c.data.recording.written === null && c.data.recording.path === 'gone/closing.wav'
      && typeof c.data.recording.error === 'string' && c.data.recording.error.length > 0 && !after.ok && after.error.code === 'no-machine', J([rec.error, c.ok ? c.data : c.error, after.error]));
  }

  // ---------------- not in the side panel ----------------
  {
    const panel = await import(path.join(ROOT, 'connector/view/tools.js'));
    const build = await import(path.join(ROOT, 'connector/build.js'));
    const offered = build.panelTools();
    check('the side panel lists neither (it has no files)', ['record', 'compare_screenshot'].every((n) => !offered.some((t) => t.name === n) && panel.LEFT_OUT.includes(n)));
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  process.exitCode = fail ? 1 : 0;
  console.log(fail ? `\n${fail} FAILED` : '\nall mcp-files checks passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
