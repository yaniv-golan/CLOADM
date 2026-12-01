// Run: node tests/basic-timing-gfx.test.js
//
// The other graphics statements against the original's speed (docs/clean-room-basic.md section 2): bb17's SCREEN
// 1,1 with the picture already shown (Spiralizer's main loop runs one a pass), and bb20's CIRCLE (radius, ratio and
// arc), DRAW (angle, moves, scale, X), GET, PUT, PAINT, PCLS, PCOPY and SCREEN.
// Every loop the original's count of fields or up to 8% more, never fewer, or listed open in
// tests/basic/basic-timing-lib.js (OPEN) with today's reading, faster or slower: the exact list of what is still to
// be matched. A mutant of the statement's speed must put a loop outside the range.
const { check, tally, cases, mutants } = require('./basic/basic-timing-lib.js');

cases(['time-screen-11', 'time-gfx-c', 'time-gfx-c-ratio', 'time-gfx-c-arc', 'time-gfx-draw-angle', 'time-gfx-draw-move', 'time-gfx-draw-scale', 'time-gfx-draw-x', 'time-gfx-get', 'time-gfx-put', 'time-gfx-paint', 'time-gfx-pcls', 'time-gfx-pcopy', 'time-gfx-screen']);
mutants([
  ['CIRCLE with a wait of its own', 'time-gfx-c', 'circle.inc', 'CIRCLE  JSR     GXYRP', 'CIRCLE  LDX     #3000\n        JSR     DELAYX\n        JSR     GXYRP'],
  ['PAINT with a wait of its own', 'time-gfx-paint', 'paint.inc', 'PAINT   JSR     GXYRP', 'PAINT   LDX     #30000\n        JSR     DELAYX\n        JSR     GXYRP'],
]);

const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
