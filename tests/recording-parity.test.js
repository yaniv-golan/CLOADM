// Run: node tests/recording-parity.test.js
//
// One recording for the command line's --wav, --record and --record-dir and the MCP server's record
// (Session.startRecording / stopRecording): the Session hands each recording every frame it runs.
//  - a frame of another size (the Dragon 64 Plus switched to its 80-column screen) stops --record and record alike,
//    record-size-changed, and both write the frames before it: the same AVI, byte for byte;
//  - several recordings at once each take every frame: two sound recordings of one run are the same WAV, and the
//    --wav of a run that also records a clip is the --wav of the run alone;
//  - refusals: a clip no frame ran into (record-empty), a kind that is none of sound, video, frames.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const Emu = require('./load')();
const M = require('../cli/mcp.js'), LT = require('../js/mcp/local-tools.js');

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const J = JSON.stringify;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-recording-'));
const at = (f) => path.join(TMP, f);
const cli = (args) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }); let json = null; try { json = JSON.parse(r.stdout); } catch (e) { /* none */ } return { code: r.status, json }; };
const same = (a, b) => fs.existsSync(at(a)) && fs.existsSync(at(b)) && Buffer.compare(fs.readFileSync(at(a)), fs.readFileSync(at(b))) === 0;

(async () => {
  const tb = LT.createLocalToolbox(M.nodeHost({ mediaRoot: TMP, roms: [] }));

  // ---- a frame of another size ----
  {
    const c = cli(['--machine', 'd64plus', '--record', at('cli.avi'), '--frames', '3', '--view', 'plus', '--frames', '2']);
    const D = { machine_id: (await tb.call('boot', { model: 'd64plus', roms: false })).data.machine.machine_id };
    await tb.call('record', Object.assign({ video: 'mcp.avi' }, D));
    await tb.call('run_frames', Object.assign({ frames: 3 }, D));
    await tb.call('set_display', Object.assign({ screen: 'plus' }, D));
    const r = await tb.call('run_frames', Object.assign({ frames: 2 }, D));
    const after = await tb.call('record', Object.assign({ stop: true }, D));
    check('the 80-column screen mid-recording: --record exit 3 and record rejected, record-size-changed on both, the recording ended',
      c.code === 3 && c.json.error.code === 'record-size-changed' && !r.ok && r.error.code === 'rejected' && /^record-size-changed: mcp\.avi: frame 3 /.test(r.error.detail) && /3 frames before it/.test(r.error.detail)
      && !after.ok && /no recording under way/.test(after.error.detail), J([c.json && c.json.error, r.error]));
    check('both write the 3 frames before it: the same AVI, byte for byte', same('cli.avi', 'mcp.avi'), J([fs.existsSync(at('cli.avi')) && fs.statSync(at('cli.avi')).size, fs.existsSync(at('mcp.avi')) && fs.statSync(at('mcp.avi')).size]));
  }

  // ---- several at once ----
  {
    const s = new Emu.Session({ welcomeMenu: false });
    s.switchMachine('dragon64', {}, { menu: false });
    s.shownMachine.warmUp();
    const a = s.startRecording('sound'), b = s.startRecording('sound'), v = s.startRecording('video');
    s.runFrames(10);
    const wa = s.stopRecording(a), wb = s.stopRecording(b), cv = s.stopRecording(v);
    check('three recordings at once: each takes all 10 frames, the two sound recordings the same WAV', cv.frames === 10 && wa.samples > 0 && Buffer.compare(Buffer.from(wa.bytes), Buffer.from(wb.bytes)) === 0, J([wa.samples, wb.samples, cv.frames]));
    const alone = cli(['--wav', at('alone.wav'), '--frames', '20', '--wav-stop']), both = cli(['--wav', at('both.wav'), '--record', at('both.avi'), '--frames', '20', '--wav-stop']);
    check('--wav with --record beside it: the same WAV as --wav alone', alone.code === 0 && both.code === 0 && same('alone.wav', 'both.wav'), J([alone.json && alone.json.error, both.json && both.json.error]));
  }

  // ---- refusals ----
  {
    const s = new Emu.Session({ welcomeMenu: false });
    s.switchMachine('dragon64', {}, { menu: false });
    let empty = null, kind = null;
    try { s.stopRecording(s.startRecording('video')); } catch (e) { empty = e; }
    try { s.startRecording('picture'); } catch (e) { kind = e; }
    check('a clip no frame ran into: record-empty; a kind that is none: a SessionError naming the kinds', empty instanceof Emu.RecordingError && empty.code === 'record-empty'
      && kind instanceof Emu.SessionError && /"sound", "video" or "frames"/.test(kind.message), J([empty && empty.code, kind && kind.message]));
    // a recording stopped is no longer fed: runFrames after stopRecording leaves it as it was
    const r = s.startRecording('sound');
    s.runFrames(2);
    const one = s.stopRecording(r).samples;
    s.runFrames(3);
    check('a recording stopped takes no more frames', r.finish().samples === one, J([one, r.finish().samples]));
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  process.exitCode = fail ? 1 : 0;
  console.log(fail ? `\n${fail} FAILED` : '\nall recording-parity checks passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
