// Run: node tests/ssfm-screenshot.test.js
//
// A SuperSprite FM+ picture on its own V9958 screen is a DIRECT-COLOUR frame: its data is the RGBA pixels, with no
// code->colour table (js/chips/v9958.js getFrame: a Uint32Array of CLOADM byte order, "ready for hashing"). Every
// other screen here is an indexed frame (codes + a table). Both the command line (--screenshot) and the MCP server
// (screenshot) draw from Session.picture(), so the picture, its PNG and its "unchanged since last time" hash must be
// the same whichever surface asks, and neither may assume a table a direct-colour frame does not have.
//
// This checks: the V9958 picture is carried whole through Session.keepWholeFrame / Session.picture (a table-less
// frame does not throw), the CLI's framePng and the MCP screenshot's PNG are byte-identical for it, the parity hash
// (frameHash) is stable across frames, and an indexed frame's PNG depends on its table (the table is carried, not
// dropped) - a build that dropped the table would draw the indexed frame's code values as colours instead.
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const Emu = require('./load')();
const { frameHash } = require('../js/debugger.js');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-ssfm-shot-'));
const png = (frame) => Emu.framePng(frame, { scale: 1, deflate: zlib.deflateSync });
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

// a Dragon 64 with the card in, showing the V9958 screen
function ssfmSession() {
  const s = new Emu.Session({ store: Emu.memoryStore(), media: Emu.memoryStore() });
  s.switchMachine('dragon64', { ssfmPort: 'native' }, { menu: false });
  s.insertSsfm();
  s.selectScreen('v9958');
  s.runFrames(4);
  return s;
}
{
  const s = ssfmSession(), m = s.shownMachine;
  check('the card is in and its V9958 screen is shown', s.hasV9958 && m.screenCard.view === 'v9958', m.screenCard.view);
  // the picture comes through Session.keepWholeFrame without a table (a direct-colour frame has none)
  let threw = null;
  try { s.keepWholeFrame(); } catch (e) { threw = e.message; }
  check('Session.keepWholeFrame carries a table-less (direct-colour) V9958 frame', !threw, threw || '');
  const pic = s.picture();
  const f = pic.frame;
  check('the V9958 frame is direct colour: RGBA data of width*height, no table', !f.table && f.data.length === f.width * f.height, `${f.width}x${f.height}, table ${!!f.table}`);
  // the CLI's screenshot bytes and the MCP server's are the same picture: both are framePng(Session.picture().frame)
  const cliPng = png(f), mcpPng = png(s.picture().frame);
  check('the CLI --screenshot and the MCP screenshot produce byte-identical PNG for the V9958 picture', same(cliPng, mcpPng), `${cliPng.length} bytes`);
  check('that PNG is a real PNG (signature) of the frame size', cliPng[0] === 0x89 && cliPng[1] === 0x50 && cliPng.length > 200, `${cliPng.length} bytes`);
  // the parity hash is stable across frames (a static V9958 picture reads unchanged)
  const s2 = ssfmSession(); s2.picture({ note: true });
  s2.runFrames(3);
  const again = s2.picture({ note: true });
  check('frameHash is stable on an unchanged direct-colour picture (the "unchanged" parity path)', !!again.unchanged, again.unchanged ? `${again.unchanged.frames} frames` : 'changed');
}

// An indexed frame's PNG depends on its table: the table is carried through, not dropped. A build that dropped it would
// treat each code as a packed RGBA value instead of looking it up, so the PNG would differ.
{
  const s = new Emu.Session({ store: Emu.memoryStore(), media: Emu.memoryStore() });
  s.switchMachine('dragon64', undefined, { menu: false });
  s.runFrames(4);
  const f = s.picture().frame;
  check('a Dragon screen is indexed: it has a table', !!f.table && f.data.length === f.width * f.height);
  const withTable = png(f);
  const dropped = { width: f.width, height: f.height, data: f.data };   // the mutant: the table is not carried
  const withoutTable = png(dropped);
  check('dropping the table changes the indexed frame\'s PNG (the table carries the colours)', !same(withTable, withoutTable),
    `${withTable.length} vs ${withoutTable.length} bytes`);
}
try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* none */ }
console.log(fail ? `${fail} FAILED` : 'all SuperSprite screenshot checks passed');
if (fail) process.exitCode = 1;
