// Each replacement still fills or copies the whole page. Check that the normal
// bb20 judge rejects each old or too-fast loop on the intended side of its range.
const { check, tally, judge, mutant, LABELS } = require('./basic/basic-timing-lib.js');

const copy = `PCOPY   BSR     PCPAGE
        CLRB
        PSHS    D
        LDB     #T_TO
        JSR     SYNCHR
        BSR     PCPAGE
        CLRB
        TFR     D,Y
        PULS    U
        LDD     #$BFD6
PCWORD  LDX     ,U++
        STX     ,Y++
        SUBD    #64
        BCC     PCWORD
        JMP     SD1`;
const oldCopy = `PCOPY   JSR     <ZGETBYT
        BSR     PGADR
        PSHS    A
        LDB     #T_TO
        JSR     SYNCHR
        JSR     <ZGETBYT
        BSR     PGADR
        CLRB
        TFR     D,X
        PULS    A
        TFR     D,U
        LDY     #$600
        BRA     BLKCPY`;
const fill = 'PCFILL  STA     ,X+\n        LEAY    ,-Y';
const probes = [
  ['PCLS old byte copy', 'time-gfx-pcls', '        BEQ     BLKCPY\nPCFILL', '        BRA     BLKCPY\nPCFILL', 'slow'],
  ['PCLS fast fill', 'time-gfx-pcls', fill, fill.replace(',-Y', '-1,Y'), 'fast'],
  ['PCOPY old byte copy', 'time-gfx-pcopy', copy, oldCopy, 'slow'],
  ['PCOPY fast word copy', 'time-gfx-pcopy', copy, copy.replace('JMP     SD1', 'RTS'), 'fast'],
];
for (const [what, name, from, to, side] of probes) {
  const { want, got, upper, bad } = judge(mutant('gfx.inc', from, to), name);
  check(what + ' completes both loops', got.length === 2, JSON.stringify(got));
  LABELS[name].forEach((label, i) => {
    if (name === 'time-gfx-pcls' && i === 0) {
      check(what + ' keeps the default PCLS reading', got[i] === 211, String(got[i]));
      return;
    }
    const outside = side === 'slow' ? got[i] > upper[i] : got[i] < want[i];
    check(what + ' rejected as ' + side + ' for ' + label, outside && bad.includes(label),
      `${got[i]} against ${want[i]}..${upper[i]}`);
  });
}
const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
