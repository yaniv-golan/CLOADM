// The tour's own files (examples/tour/, js/tour.js): the Assembler source it types and the BASIC listing it opens.
//  * nothing under examples/tour/ is a .json: the programs index takes every examples/**/*.json as a card, and
//    ?program= opens any card it lists, so a card there would make the tour's files a program of their own;
//  * neither file is in the programs index (js/program-index.js);
//  * tour.asm assembles for the 6809, in 16 lines or fewer of 32 characters or fewer (it is typed into the Assembler on
//    every width, a phone's included), and no .bin of it is committed (the tour assembles it as it plays);
//  * listing.bas is a Dragon BASIC program of fewer than 16 lines;
//  * both are kept for offline use (sw.js's file list).
// Run: node tests/tour-files.test.js
'use strict';
const fs = require('fs'), path = require('path');
const Emu = require('./load')();

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const J = JSON.stringify;
const { TOUR_FILES, PROGRAM_INDEX } = Emu;
const text = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

check('the tour\'s files are examples/tour/tour.asm and examples/tour/listing.bas', TOUR_FILES.asm === 'examples/tour/tour.asm' && TOUR_FILES.listing === 'examples/tour/listing.bas', J(TOUR_FILES));
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk(path.join(ROOT, 'examples', 'tour')).map((f) => path.relative(ROOT, f).split(path.sep).join('/'));
check('no .json under examples/tour/ (the programs index would make it a card ?program= opens)', !files.some((f) => /\.json$/i.test(f)), files.join(', '));
check('no .bin under examples/tour/ (the tour assembles tour.asm as it plays)', !files.some((f) => /\.bin$/i.test(f)), files.join(', '));
check('examples/tour/ holds the two files and nothing else', J(files.sort()) === J(['examples/tour/listing.bas', 'examples/tour/tour.asm']), files.join(', '));
const index = text('js/program-index.js');
check('neither file nor its folder is in the programs index', !PROGRAM_INDEX.some((e) => /^examples\/tour\//.test(e.path) || (e.files || []).some((f) => /tour\.asm|listing\.bas/.test(String(f))))
  && !/examples\/tour\//.test(index), PROGRAM_INDEX.map((e) => e.path).join(', '));

// ---------------- tour.asm ----------------
const asm = text(TOUR_FILES.asm), lines = asm.replace(/\n$/, '').split('\n');
check('tour.asm: 16 lines or fewer', lines.length <= 16, `${lines.length}`);
const long = lines.filter((l) => [...l].length > 32);
check('tour.asm: every line 32 characters or fewer', long.length === 0, J(long));
check('tour.asm: no tabs (the width counted is the width typed)', !/\t/.test(asm));
const res = Emu.assemble(asm, '6809');
check('tour.asm assembles for the 6809', res.ok, J(res.errors));
check('tour.asm: one block at $3000, started there (the built-in firmware runs it from the first frames)', res.ok && res.exec === 0x3000 && res.segments.length === 1 && res.segments[0].addr === 0x3000, res.ok ? J(res.segments.map((s) => [s.addr, s.data.length])) : '');
// it draws at once: two frames after it starts, the text screen ($0400-$05FF) is graphics blocks of every colour
const s = new Emu.Session();
s.switchMachine('dragon64', { ram: 64, cpu: '6809' }, { menu: false });
s.runAssembled(res);
s.runFrames(2);
const m = s.shownMachine, screen = Array.from({ length: 512 }, (_, i) => m.peek(0x0400 + i));
check('tour.asm draws at once: the whole text screen in lit graphics blocks of 8 colours', screen.every((b) => (b & 0x8F) === 0x8F) && new Set(screen).size === 8, J([...new Set(screen)]));

// ---------------- listing.bas ----------------
const bas = text(TOUR_FILES.listing);
let parsed = null, err = null;
try { parsed = Emu.parseProgram(bas, Emu.DIALECTS.dragon); } catch (e) { err = e.message; }
check('listing.bas parses as Dragon BASIC', !!parsed, err || '');
check('listing.bas: fewer than 16 lines', parsed && parsed.length < 16 && bas.replace(/\n$/, '').split('\n').length === parsed.length, parsed ? `${parsed.length}` : '');
check('listing.bas: the Session opens it as the tour\'s listing (its card counts its lines)', (() => {
  const t = new Emu.Session();
  t.switchMachine('dragon64', undefined, { menu: false });
  const r = t.openSharedProgram({ machine: 'dragon64', config: {}, text: bas, source: null, typeIn: false }, { kind: 'tour' });
  return r.state === 'needs-roms' && r.lines === parsed.length && t.arrivedFromLink.kind === 'tour' && t.arrivedFromLink.basic.lines === parsed.length;
})());

// ---------------- offline ----------------
const sw = text('sw.js');
for (const f of Object.values(TOUR_FILES)) check(`${f} is kept for offline use (sw.js)`, sw.includes(`'${f}'`) || sw.includes(`"${f}"`) || sw.includes(`/${f}'`));

console.log(fail ? `${fail} FAILED` : 'all passed');
process.exitCode = fail ? 1 : 0;
