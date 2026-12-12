// Check both limits on each recorded GET rectangle.
const { check, tally, judge, mutant, LABELS } = require('./basic/basic-timing-lib.js');

const { buildBasic } = require('../tools/build-basic.js');
const change = (s, before, after) => {
  if (!before || !s.includes(before)) throw Error('GET mutant source missing ' + before);
  return s.replace(before, after);
};
const section = (s, start, end) => {
  const i = s.indexOf(start), j = s.indexOf(end, i + start.length);
  if (i < 0 || j < 0) throw Error('GET mutant section missing ' + start + ' or ' + end);
  return s.slice(i, j);
};
// Restore the two rounded endpoints and run the ordinary bit loop.
const old = buildBasic({ edit(file, source) {
  if (file !== 'getput.inc') return source;
  let g = change(source, '#%10001100', '#%11100');
  g = change(g, section(g, '        TSTA\n        BPL     GQ5B', 'GQ5B    SUBB'), `        BITA    #$10
        BEQ     GQ5B            ; only GET without G widens the span to whole bytes
        PSHS    B
        LDB     #7
        LDA     3,U
        ASLA
        BPL     GQ5A
        LSRB                   ; seven becomes three
GQ5A    TFR     B,A
        ORB     ,S+
        COMA
        ANDA    <GXY+1
        STA     <GXY+1
`);
  g = change(g, section(g, '        LDU     <GPBUF', '        TST     <GPDIR\n        BNE     GQ9'), `        TFR     A,B
        LSRB
        PSHS    A
        ANDB    ,S
        EORB    ,S+             ; the pixel's first bit
        LDA     <GPRB
        LDU     <GPBUF
`);
  return change(g, section(g, 'GTGET   LDB', '* BITCPY:'), '');
}}).rom;
const fast = mutant('getput.inc', '        JSR     COLMN', '        NOP');
for (const [side, rom] of [['slow', old], ['fast', fast]]) {
  const name = 'time-gfx-get';
  const { want, got, upper, bad } = judge(rom, name);
  check(side + ' GET completes', got.length === 2, JSON.stringify(got));
  LABELS[name].forEach((label, i) => {
    const outside = side === 'slow' ? got[i] > upper[i] : got[i] < want[i];
    check(side + ' mutant rejected for ' + label, outside && bad.includes(label),
      `${got[i]} against ${want[i]}..${upper[i]}`);
  });
}
const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
