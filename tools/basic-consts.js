// The clean-room BASIC's mathematical constants (basic/mathfn.inc), computed here from the constants' decimal
// expansions and exact rationals (BigInt), rounded to nearest in the 5-byte format: pi, ln 2 and sqrt 3 to 36
// digits, rational coefficients 1/(2k+1), and the fitted EXP, LOG and SIN series (below). tools/build-basic.js
// includes the result as "mathconst.inc"; the tables are the series' coefficients, highest power first (which
// ones a series takes is given where basic/mathfn.inc calls POLY).
function mathConstsInc(separateLimits = false) {
// packed MBF constants from high-precision decimal strings (round to nearest)
  const dec = (s) => { const neg = s[0]==='-'; if (neg) s=s.slice(1); const [i,f='']=s.split('.'); return { num: BigInt(i+f)*(neg?-1n:1n), den: 10n**BigInt(f.length) }; };
  function packed(num, den, bits=32) {
    const neg = num < 0n; if (neg) num = -num;
    let e = 128, d = den, v = num;
    while (v >= d) { d *= 2n; e++; }
    while (v * 2n < d) { v *= 2n; e--; }
    let m = (v << BigInt(bits+1)) / d; m = (m + 1n) >> 1n;
    if (m >= 1n << BigInt(bits)) { m >>= 1n; e++; }
    m <<= BigInt(32-bits);
    const k = Number(m);
    return [e, ((k >>> 24) & 0x7F) | (neg?0x80:0), (k >>> 16) & 255, (k >>> 8) & 255, k & 255];
  }
  const val = (b) => (b[0]===0?0:((b[1]&0x80)?-1:1)*Number(((BigInt(b[1]|0x80)<<24n)|(BigInt(b[2])<<16n)|(BigInt(b[3])<<8n)|BigInt(b[4])))*2**(b[0]-160));
  const fcb = (name, b, c) => `${name.padEnd(8)}FCB     ${b.map(x=>'$'+x.toString(16).toUpperCase().padStart(2,'0')).join(',')}   ; ${c}`;
  const PI='3.14159265358979323846264338327950288', LN2='0.69314718055994530941723212145817657', SQ3='1.73205080756887729352772935274463415', SQRH='0.70710678118654752440084436210484904';
  const out=[], expOut=[];
  // On [0,1], fit (2^f - 1)/f as a degree-six polynomial at 128 Chebyshev points.
  // Retain the fit's linear coefficient in 2^f. Adjust the six higher coefficients
  // within the intervals left by the rounded BB results (section 5). The constant is 1.
  // Emitted last (below), so that its final coefficient, 1, is not stored twice: it is POWTAB's first entry (FPONE,
  // basic/mathfn.inc), which follows the generated block.
  expOut.push('EXP2TAB');
  const exp2 = [[113,52,110,81,110], [116,22,127,102,250], [119,47,235,114,217], [122,29,132,233,152],
    [124,99,89,49,128], [126,117,253,234,241], [128,49,114,23,249], [129,0,0,0,0]];
  if (exp2[exp2.length - 1].join() !== '129,0,0,0,0') throw new Error('basic-consts: EXP2TAB must end in 1 (shared with POWTAB)');
  for (const b of exp2.slice(0, -1)) expOut.push(fcb('', b, `${val(b)}`));
  expOut.push('* (and 1: POWTAB\'s first entry, FPONE, right after this block)');
  // SIN's series, sin(pi v) = v (c1 + c3 v^2 + ... + c11 v^10) for v (half turns) from -1/2 to 1/2: our own
  // least-squares fit of sin(2 pi u) / u in u^2 at 400 Chebyshev points of u in [0, 1/4] (relative weight), six
  // terms, the coefficients rounded to the format and scaled to half turns (an exact power of two each). Then the
  // fourth (of v^5) is 9 units higher and the fifth (of v^3) 1: with the fit as it is COS(6) and TAN(6) are one
  // unit from the original's [BB bb10 fn-last-bit] and sin(pi/2), so COS(0), one unit below 1; with these every
  // SIN, COS and TAN value of fn-last-bit and fn-trig-big is the original's bit for bit, and COS(0) is 1 (our
  // choice: no record has it). Packed bytes, highest power first; the last is pi rounded to nearest
  out.push('SINSER');
  const sinT = [[121,230,79,213,12],[125,40,10,61,47],[128,153,104,154,109],[130,35,53,224,93],[131,165,93,231,43],[130,73,15,218,162]];
  for (const b of sinT) out.push(fcb('', b, `${val(b)}`));
  const sineEnd = out.length;
  // LOG's series, log2 m + 1/2 = t P(t^2) for t = 1 - sqrt 2 / (m + sqrt 1/2), m from 1/2 to 1 (t from -0.1716 to
  // 0.1716). The initial four-term least-squares fit is adjusted in all four coefficients.
  // Invert the final rounding steps to find the interval of P admitted by each BB result,
  // then fit in the scaled variable t^2 / .03. See docs/clean-room-basic.md section 5.
  out.push('LOGSER');
  const logT = [[127,93,248,40,141],[128,19,157,124,180],[128,118,56,138,46],[130,56,170,59,34]];
  for (const b of logT) out.push(fcb('', b, `${val(b)}`));
  out.push('ODDTAB');
  out.push('* 1/(2k+1), k = 9 down to 0. ATN: x x P(-x^2)');
  for (let k=9;k>=0;k--) out.push(fcb('', packed(1n,BigInt(2*k+1)), `1/${2*k+1}`));
  // the named constants, one block: basic/mathfn.inc numbers them from FPCON for FPRUN's steps
  // The final ATN coefficient is 1, whose packed fraction supplies four zero bytes.
  out.push('ZEROV   EQU     *-4', '        FCB     0');
  const zeroEnd = out.length;
  out.push('FPCON');
  const r=(s)=>dec(s);
  let p=r(PI); const pio2={num:p.num, den:p.den*2n};
  out.push(fcb('TWOPI', packed(p.num*2n,p.den), '2 pi'));
  out.push(fcb('QUARTR', packed(1n,4n), '1/4'));
  out.push(fcb('PIO2', packed(pio2.num,pio2.den), 'pi/2'));
  let l=r(LN2);
  out.push(fcb('LN2', packed(l.num,l.den), 'ln 2'));
  out.push(fcb('INVLN2', packed(l.den,l.num), '1/ln 2'));
  let s3=r(SQ3); out.push(fcb('SQRT3', packed(s3.num,s3.den), 'sqrt 3'));
  out.push(fcb('PIO6', packed(p.num,p.den*6n), 'pi/6'));
  out.push(fcb('TANP12', packed(2n*s3.den - s3.num, s3.den), 'tan(pi/12) = 2 - sqrt 3'));
  let sh=r(SQRH); out.push(fcb('SQRHLF', packed(sh.num,sh.den), 'sqrt 1/2'));
  out.push(fcb('SQRT2', packed(sh.num*2n,sh.den), 'sqrt 2'));
  const max = fcb('EXPMAX', packed(l.num*127n, l.den), '127 ln 2: above it EXP overflows');
  const min = fcb('EXPMIN', packed(-l.num*129n, l.den), '-129 ln 2: below it EXP is 0');
  if (!separateLimits) out.push(max, min);
  // FPRUN's -1 and 1/2, after FPCON's block (numbered from it: basic/mathfn.inc's K_M1, K_HALF)
  out.push(fcb('FPM1', packed(-1n, 1n), '-1'));
  out.push(fcb('FPHALF', packed(1n, 2n), '0.5'));
  const body = [...out, ...expOut].join('\n') + '\n';
  if (!separateLimits) return body;
  // The active table starts CIRCLE's first (zero) word on the last two bytes
  // of the packed zero. The frozen replay uses the earlier contiguous tables.
  const active = [...out.slice(sineEnd, zeroEnd), 'SINTAB  EQU     *-2', sineInc(true)].join('\n') + '\n';
  return { 'mathconst.inc': body, 'mathpacked.inc': active, 'mathscales.inc': [...out.slice(zeroEnd), ...expOut].join('\n') + '\n', 'sinser.inc': out.slice(0, sineEnd).join('\n'),
    'expmax.inc': max, 'expmin.inc': min };
  
}
// CIRCLE's quarter-wave sine table (basic/circle.inc, docs/clean-room-basic-p2.md section 5): sin(k/64 turn) for k =
// 0-15 as 16-bit fractions, rounded down (a radius times one, rounded down, is the original's corner offset: the
// gfx-circle black-box pictures); k = 16 (1 exactly) is not stored. Included as "sine.inc".
function sineInc(sharedZero = false) {
  const v = Array.from({ length: 16 }, (_, k) => Math.floor(65536 * Math.sin(k * Math.PI / 32)));
  if (sharedZero) return `SINTAIL FDB     ${v.slice(1).join(',')}`;
  return `SINTAB  FDB     ${v.join(',')}   ; sin(k/64 turn) x 65536, k = 0-15\n`;
}
module.exports = { mathConstsInc, sineInc };
if (require.main === module) process.stdout.write(mathConstsInc());
