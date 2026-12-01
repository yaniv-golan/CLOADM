// The shared part of tests/basic-timing*.test.js: the clean-room BASIC's speed against the original's, by the
// black-box timing probes (docs/clean-room-basic.md section 2, "The original's cost model"). Each case is run on ours
// as the original ran it, and every loop's count of fields must be the original's or more (ours is never to be
// faster: loops time games), and at most a few per cent more (TOL); mutants of the cost model must each put some loop
// outside that range.
const fs = require('fs'), path = require('path');
const { runCase } = require('./harness.js');
const { buildBasic } = require('../../tools/build-basic.js');
let n = 0, fail = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const tally = () => ({ n, fail });

// at most 8% more, or one field for the shortest counts (MOTOR's 25): the slowest loop is RND(.5), 7.4% (section 2)
const TOL = 0.08;
const within = (got, real) => got >= real && got <= Math.max(real * (1 + TOL), real + 1);

const real = new Map();
for (const f of ['bb9-real.jsonl', 'bb10-real.jsonl', 'bb12-real.jsonl', 'bb13c-real.jsonl', 'bb14-real.jsonl', 'bb14b-real.jsonl', 'time-math2-real.jsonl', 'bb17-real.jsonl', 'bb19-real.jsonl', 'bb20-real.jsonl']) {
  for (const l of fs.readFileSync(path.join(__dirname, 'bb', f), 'utf8').trim().split('\n')) { const r = JSON.parse(l); real.set(r.case, r); }
}
const caseText = (name) => fs.readFileSync(path.join(__dirname, 'cases', `${name}.bas`), 'utf8');

const GFX = new Set(['time-screen-11', 'time-line-h', 'time-line-v', 'time-line-d45', 'time-line-slope', 'time-line-preset',
  'time-line-box', 'time-line-bf', 'time-gfx-c', 'time-gfx-c-ratio', 'time-gfx-c-arc', 'time-gfx-draw-angle', 'time-gfx-draw-move',
  'time-gfx-draw-scale', 'time-gfx-draw-x', 'time-gfx-get', 'time-gfx-put', 'time-gfx-paint', 'time-gfx-pcls', 'time-gfx-pcopy',
  'time-gfx-screen', 'time-snd-play', 'time-snd-sound']);
// the counts a case printed, in order (its loops' fields)
function counts(name, transcript) {
  const t = transcript, runs = t.map((l, i) => (l === 'RUN' ? i : -1)).filter((i) => i >= 0);
  const after = (i) => t.slice(i + 1, t.indexOf('OK', i)).join('');
  const nums = (s) => s.replace(/[A-Z]/g, ' ').split(/\s+/).filter(Boolean).map(Number);
  if (name === 'time-ops') return [...nums(after(runs[0])), ...t.map((l) => /^DATA \d+ (\d+)$/.exec(l)).filter(Boolean).map((m) => +m[1])];
  if (name === 'time-motor') return [...t.slice(0, runs[0]).filter((l, i) => i > 0 && /^ ?\d+$/.test(l)).map(Number), ...nums(after(runs[0]))];
  if (name === 'time-screen' || name === 'time-math') return nums(t[t.lastIndexOf('OK') - 1] || '');   // (its counts on the last row, after a CLS)
  // time-math2 prints its eight counts over two rows (it has two more loops than time-math)
  if (name === 'time-math2') { const e = t.lastIndexOf('OK'); return nums(t.slice(Math.max(0, e - 2), e).join('')); }
  if (name === 'time-print-num') return nums(t.slice(t.lastIndexOf('OK') - 2, t.lastIndexOf('OK')).join(''));   // (two rows, one wrapped into the next)
  // the graphics and sound records (bb17, bb19, bb20): the counts printed at the end, after a CLS, one or more to a row
  if (GFX.has(name)) { const out = []; for (let i = t.lastIndexOf('OK') - 1; i >= 0 && /^[\s\d]+$/.test(t[i]) && t[i].trim(); i--) out.unshift(t[i]); return nums(out.join(' ')); }
  if (name === 'time-printer') return [...nums(after(runs[runs.length - 1])), ...nums(t[t.lastIndexOf('PRINT TIMER') + 1] || '')];
  return nums(after(runs[runs.length - 1]));
}
const LABELS = {
  'time-literals': ['empty', 'X=1', 'X=11', 'X=10', 'X=111', 'X=11111', 'X=105', 'X=1005', 'X=655361', 'X=1.1', 'X=11.1'],
  'time-ops': ['empty', 'X=I', 'X=PEEK(I AND 32767)', 'X=(I AND 32767)', 'X=I AND 1', 'X=I+1', 'A$=STR$(I)', 'L=LEN(STR$(I))', 'X=VAL("32767")', 'X=VAL("1")', 'READ 32767', 'READ 1'],
  'time-mul': ['X=Y', ...[['2', '2'], ['255', '255'], ['F', 'F'], ['.3', '.3'], ['M', 'M'], ['2', 'F'], ['F', '2'], ['255', 'F'], ['F', '255'], ['2', '.3'], ['.3', '2'], ['255', '.3'], ['.3', '255'], ['2', 'M'], ['M', '2'], ['F', 'M'], ['M', 'F']].map(([y, z]) => `${y}*${z}`)],
  'time-int': ['X=Y', 'INT(.5)', 'INT(3.5)', 'INT(1000.5)', 'INT(1E6+.5)', 'INT(1E9+.5)', 'INT(-1000.5)'],
  'time-motor': ['typed MOTOR ON:PRINT TIMER', 'typed MOTOR ON:MOTOR ON', 'typed MOTOR ON:T=TIMER:MOTOR OFF', 'MOTOR ON:A=TIMER', 'MOTOR ON:MOTOR ON:B=TIMER', 'MOTOR OFF (off):C=TIMER', '10 x MOTOR ON:MOTOR OFF', '10 empty passes'],
  'time-loopb': ['S=S+PEEK(28928+I AND 32767)', 'S=S+PEEK(I AND 32767)', 'S=S+1', 'X=28928+I AND 32767', 'empty', 'FOR D=1 TO 300'],
  'time-screen': ['empty', 'CLS', 'CLS and 32 letters', 'CLS and PRINT I;', 'CLS and PRINT', 'PRINT on the bottom row'],
  'time-math': ['empty', 'EXP(2)', 'LOG(.625)', 'SQR(3)', '3^.5', '2^10'],
  // time-math2: the other arguments, in the order its own T(0)..T(7) prints them
  'time-math2': ['empty', 'LOG(2)', 'LOG(1.5)', 'LOG(1.0001)', 'EXP(0)', 'EXP(-50)', 'SQR(2)', '2^.5'],
  'time-print-num': ['5;', '5', '55;', '55', '555;', '555', '5555;', '5555', '-5;', '-5', 'PRINT alone'],
  'time-printer': ['empty', '300 bytes through PRINT #-2', 'LLIST 1-9 and the typed PRINT TIMER'],
  // bb17: SCREEN 1,1 with the picture already shown (2000 passes)
  'time-screen-11': ['empty', 'SCREEN 1,1', 'SCREEN 1,1 again'],
  // bb19: LINE in PMODE 4 (200 passes each)
  'time-line-h': ['8 px across', '64 px across', '190 px across'],
  'time-line-v': ['8 px down', '64 px down', '180 px down'],
  'time-line-d45': ['6 px diagonal', '45 px diagonal', '133 px diagonal'],
  'time-line-slope': ['190 x 47 slope', '47 x 180 slope'],
  'time-line-preset': ['190 px PSET', '190 px PRESET'],
  'time-line-box': ['B 64 x 64', 'B 190 x 180'],
  'time-line-bf': ['BF 64 x 64', 'BF 190 x 180'],
  // bb20: the other graphics and sound statements
  'time-gfx-c': ['CIRCLE r 20', 'CIRCLE r 60', 'CIRCLE r 160'],
  'time-gfx-c-ratio': ['CIRCLE r 80 h .5', 'CIRCLE r 80 h 1', 'CIRCLE r 80 h 2'],
  'time-gfx-c-arc': ['CIRCLE r 80 to .25', 'CIRCLE r 80 to .5', 'CIRCLE r 80 to 1'],
  'time-gfx-draw-angle': ['DRAW "A0U8"', 'DRAW "A1U8"', 'DRAW "A2U8"'],
  'time-gfx-draw-move': ['DRAW D$', 'DRAW D$+D$', 'DRAW D$+D$+D$'],
  'time-gfx-draw-scale': ['DRAW "S2U8"', 'DRAW "S4U8"', 'DRAW "S8U8"'],
  'time-gfx-draw-x': ['DRAW "X N$;"', 'DRAW "X N$;" three times'],
  'time-gfx-get': ['GET 11 x 11', 'GET 41 x 41'],
  'time-gfx-put': ['PUT 11 x 11 PSET', 'PUT 11 x 11 PRESET'],
  'time-gfx-paint': ['PAINT the screen', 'PAINT with border 0'],
  'time-gfx-pcls': ['PCLS', 'PCLS 1'],
  'time-gfx-pcopy': ['PCOPY 1 TO 2', 'PCOPY 1 TO 3'],
  'time-gfx-screen': ['SCREEN 1,1', 'SCREEN 0,0'],
  'time-snd-play': ['PLAY "C"', 'PLAY "CDE"', 'PLAY "T1C"'],
  'time-snd-sound': ['SOUND 100,20', 'SOUND 200,20', 'SOUND 100,40'],
  'rnd-timing': ['RND(0)', 'RND(6)', 'RND(1E9)', 'RND(.5)', 'RND(-1)', 'RND(-3)', 'RND(-1.99999999)'],
};
// the loops of a case outside the range on `rom` (names), and their counts
function judge(rom, name) {
  const want = counts(name, real.get(name).transcript), r = runCase(rom, caseText(name));
  const got = r.status === 'ok' ? counts(name, r.transcript) : [];
  const bad = LABELS[name].filter((_, i) => !(got[i] != null && within(got[i], want[i])));
  return { want, got, bad };
}

const built = buildBasic();
// The loops still open: outside the range today, faster than the original (never allowed) or slower than the tolerance,
// with today's reading. A loop here must read exactly that (so the list stays exact: a fix takes it out, and any
// other change, better or worse, updates the reading).
const OPEN = new Map([
  ['time-math2 empty', 19],      // the hook dispatch on every statement (+3 cycles a loop pass), to be reworked with the hook records
  ['time-math2 EXP(0)', 59],
  ['time-math2 EXP(-50)', 191],
  // the graphics and sound records (bb17, bb19, bb20): every loop outside the range today, faster or slower; null: ours
  // stops with an error before the loop (DRAW "X N$;", the space after X, is ?FC ERROR on ours)
  ['time-screen-11 SCREEN 1,1', 543],
  ['time-screen-11 SCREEN 1,1 again', 543],
  ['time-line-bf BF 64 x 64', 890],
  ['time-line-bf BF 190 x 180', 4550],
  ['time-line-box B 64 x 64', 901],
  ['time-line-box B 190 x 180', 2286],
  ['time-line-h 8 px across', 163],
  ['time-line-h 64 px across', 327],
  ['time-line-h 190 px across', 708],
  ['time-line-preset 190 px PSET', 708],
  ['time-line-preset 190 px PRESET', 708],
  ['time-line-slope 190 x 47 slope', 745],
  ['time-line-slope 47 x 180 slope', 715],
  ['time-line-v 8 px down', 185],
  ['time-line-v 64 px down', 330],
  ['time-line-v 180 px down', 685],
  ['time-gfx-c-arc CIRCLE r 80 to .25', 414],
  ['time-gfx-c-ratio CIRCLE r 80 h .5', 1086],
  ['time-gfx-c-ratio CIRCLE r 80 h 2', 1466],
  ['time-gfx-c CIRCLE r 20', 690],
  ['time-gfx-c CIRCLE r 160', 1810],
  ['time-gfx-draw-angle DRAW "A0U8"', 24],
  ['time-gfx-draw-angle DRAW "A2U8"', 26],
  ['time-gfx-draw-move DRAW D$', 158],
  ['time-gfx-draw-move DRAW D$+D$', 311],
  ['time-gfx-draw-move DRAW D$+D$+D$', 467],
  ['time-gfx-draw-scale DRAW "S2U8"', 24],
  ['time-gfx-draw-scale DRAW "S4U8"', 22],
  ['time-gfx-draw-scale DRAW "S8U8"', 22],
  ['time-gfx-draw-x DRAW "X N$;"', null],
  ['time-gfx-draw-x DRAW "X N$;" three times', null],
  ['time-gfx-get GET 11 x 11', 638],
  ['time-gfx-get GET 41 x 41', 4220],
  ['time-gfx-paint PAINT with border 0', 146],
  ['time-gfx-pcls PCLS', 211],
  ['time-gfx-pcls PCLS 1', 214],
  ['time-gfx-pcopy PCOPY 1 TO 2', 798],
  ['time-gfx-pcopy PCOPY 1 TO 3', 798],
  ['time-gfx-put PUT 11 x 11 PRESET', 595],
  ['time-gfx-screen SCREEN 1,1', 8],
]);
// every loop of each case within the range on ours, or listed in OPEN with exactly its reading
function cases(names) {
  for (const name of names) {
    const { want, got } = judge(built.rom, name);
    check(`${name}: the record has its ${LABELS[name].length} counts`, want.length === LABELS[name].length, JSON.stringify(want));
    LABELS[name].forEach((label, i) => {
      const key = `${name} ${label}`, open = OPEN.get(key);
      if (open === undefined) {
        check(`${key}: the original's ${want[i]} fields or up to ${Math.round(TOL * 100)}% more`, got[i] != null && within(got[i], want[i]), `${got[i]}`);
      } else if (open === null) {
        check(`${key}: still open, ours stops with an error before it (the original's ${want[i]})`, got[i] == null, `${got[i]}`);
      } else {
        // exactly today's reading (any change, better or worse, updates the list), and that reading outside the range
        const fast = open < want[i];
        check(`${key}: still open at exactly today's ${open}, ${fast ? 'faster' : 'slower'} than the original's ${want[i]}; take it out when it comes within bounds, update it when it moves`,
          got[i] === open && !within(open, want[i]), `${got[i]}`);
      }
    });
    const stray = [...OPEN.keys()].filter((k) => k.startsWith(`${name} `) && !LABELS[name].some((l) => k === `${name} ${l}`));
    check(`${name}: every OPEN entry of the case names one of its loops`, stray.length === 0, stray.join(', '));
  }
}

// ---- mutants of the model ([what, case, file, from, to]): each must take some loop out of range that is a hard bound
// (not listed in OPEN: an open loop is out of range already, so it would show nothing) ----
const mutant = (file, from, to) => buildBasic({ edit: (f, t) => { if (f !== file) return t; if (!t.includes(from)) throw new Error(`mutant source not found: ${from}`); return t.replace(from, to); } }).rom;
function mutants(list) {
  for (const [what, name, file, from, to] of list) {
    const r = judge(mutant(file, from, to), name), got = r.got, bad = r.bad.filter((l) => !OPEN.has(`${name} ${l}`));
    check(`mutant "${what}": a ${name} loop outside the original's count .. +${Math.round(TOL * 100)}%`, bad.length > 0, `${bad.slice(0, 4).join(', ')} ${JSON.stringify(got)}`);
  }
}

module.exports = { check, tally, judge, built, cases, mutants, within, mutant, LABELS };
