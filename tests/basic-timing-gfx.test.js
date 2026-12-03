// Run: node tests/basic-timing-gfx.test.js
//
// The other graphics statements against the original's speed (docs/clean-room-basic.md section 2): bb17's SCREEN
// 1,1 with the picture already shown (Spiralizer's main loop runs one a pass), and bb20's CIRCLE (radius, ratio and
// arc), DRAW (angle, moves, scale, X), GET, PUT, PAINT, PCLS, PCOPY and SCREEN.
// Every loop the original's count of fields or up to 8% more, never fewer, or listed open in
// tests/basic/basic-timing-lib.js (OPEN) with today's reading, faster or slower: the exact list of what is still to
// be matched. A mutant of the statement's speed must put a loop outside the range.
const { check, tally, cases, mutants, built, mutant } = require('./basic/basic-timing-lib.js');
const { runCase } = require('./basic/harness.js');

cases(['time-screen-11', 'time-gfx-c', 'time-gfx-c-ratio', 'time-gfx-c-arc', 'time-gfx-draw-angle', 'time-gfx-draw-move', 'time-gfx-draw-scale', 'time-gfx-draw-x', 'time-gfx-get', 'time-gfx-put', 'time-gfx-paint', 'time-gfx-pcls', 'time-gfx-pcopy', 'time-gfx-screen']);
mutants([
  ['CIRCLE with a wait of its own', 'time-gfx-c', 'circle.inc', 'CIRCLE  JSR     GXYRP', 'CIRCLE  LDX     #3000\n        JSR     DELAYX\n        JSR     GXYRP'],
  ['PAINT with a wait of its own', 'time-gfx-paint', 'paint.inc', 'PAINT   JSR     GXYRP', 'PAINT   LDX     #30000\n        JSR     DELAYX\n        JSR     GXYRP'],
]);

// Order checks with no record of their own: more work never costs fewer fields than less. A DRAW that changes its scale
// does what one repeating the scale does, so it takes at least as long (S's cost does not depend on the scale before
// it); a longer partial arc of a large circle takes at least as long as a shorter one (the setup cost every partial
// arc pays). Each pair is 100 passes a loop, timed as the bb20 cases are.
const ORDER = [
  ['DRAW "S2U8S4U8" (a scale change)', 'DRAW "S2U8S4U8"', 'DRAW "S4U8S4U8" (the same scale)', 'DRAW "S4U8S4U8"'],
  ['CIRCLE r 150 to .28', 'CIRCLE(128,96),150,1,1,0,.28', 'CIRCLE r 150 to .25', 'CIRCLE(128,96),150,1,1,0,.25'],
  ['CIRCLE r 255 to .28', 'CIRCLE(128,96),255,1,1,0,.28', 'CIRCLE r 255 to .25', 'CIRCLE(128,96),255,1,1,0,.25'],
];
const orderCase = (pairs) => ['#timeout 3600', '11 DIM T(9):P=100', '12 PMODE 4,1:PCLS:SCREEN 1,1',
  ...pairs.flatMap(([, a, , b], k) => [`${20 + 2 * k} GOSUB 300:FOR I=1 TO P:${a}:NEXT:T(${2 * k})=TIMER`, `${21 + 2 * k} GOSUB 300:FOR I=1 TO P:${b}:NEXT:T(${2 * k + 1})=TIMER`]),
  `90 CLS:FOR J=0 TO ${2 * pairs.length - 1}:PRINT T(J):NEXT:END`, '300 W=TIMER', '310 IF TIMER=W THEN 310', '320 TIMER=0:RETURN', 'RUN', ''].join('\n');
// the pairs (of ORDER) out of order on `rom` (their names), and the counts, two to a pair
function order(rom, pairs = ORDER) {
  const r = runCase(rom, orderCase(pairs)), t = r.transcript || [], end = t.lastIndexOf('OK');
  const got = r.status === 'ok' ? t.slice(Math.max(0, end - 2 * pairs.length), end).map((l) => +l.trim()) : [];
  const bad = pairs.filter((_, k) => !(got.length === 2 * pairs.length && got[2 * k] >= got[2 * k + 1])).map(([what]) => what);
  return { got, bad };
}
{
  const { got } = order(built.rom);
  ORDER.forEach(([a, , b], k) => check(`${a} takes at least as many fields as ${b}`, got.length === 2 * ORDER.length && got[2 * k] >= got[2 * k + 1], `${got[2 * k]} >= ${got[2 * k + 1]}`));
  for (const [what, file, from, to, pair] of [
    ['S waits only when the scale repeats', 'draw.inc', '        LDA     #50\nDRSWAIT DECA\n        BNE     DRSWAIT\n        STB     <DRSCL',
      '        CMPB    <DRSCL\n        BNE     DRSET\n        LDA     #50\nDRSWAIT DECA\n        BNE     DRSWAIT\nDRSET   STB     <DRSCL', 0],
    ['the arc setup cost only up to 16 chords', 'circle.inc', 'CIARC   LDA     1,S', 'CIARC   CMPB    #16\n        BHI     CI2\n        LDA     1,S', 2],
  ]) {
    const m = order(mutant(file, from, to), [ORDER[pair]]);
    check(`mutant "${what}": ${ORDER[pair][0]} faster than ${ORDER[pair][2]}`, m.bad.includes(ORDER[pair][0]), `${m.bad.join(', ')} ${JSON.stringify(m.got)}`);
  }
}

const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
