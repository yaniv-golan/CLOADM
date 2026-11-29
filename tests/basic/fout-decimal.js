// Decimal conversion of 5-byte Dragon MBF numbers. No emulator, ROM, or packages required.
// node tests/basic/fout-decimal.js --bytes 1,89,199,220,238 --trace
// node tests/basic/fout-decimal.js --literal 5E-39
'use strict';

const TOP = 1n << 31n;
const LIMIT = TOP << 1n;

function unpack(bytes) {
  if (!bytes || bytes.length !== 5 || !Array.from(bytes).every(n => Number.isInteger(n) && n >= 0 && n <= 255)) {
    throw new TypeError('expected five bytes');
  }
  const [e, a, b, c, d] = bytes;
  const m = (BigInt(a | 128) << 24n) | (BigInt(b) << 16n) | (BigInt(c) << 8n) | BigInt(d);
  return { e, m, negative: e !== 0 && (a & 128) !== 0 };
}

function pack({ e, m, negative = false }) {
  return [e, Number((m >> 24n) & 127n) | (negative && e ? 128 : 0),
    Number((m >> 16n) & 255n), Number((m >> 8n) & 255n), Number(m & 255n)];
}

// Round a positive rational to a 32-bit normalized mantissa. For a tie, round upwards.
// e=160 means the mantissa represents units. Below exponent byte 1 the value is zero,
// with the unrounded mantissa retained for FIN underflow.
function rounded(numerator, denominator = 1n) {
  if (numerator === 0n) return { e: 0, m: 0n };
  const candidate = numerator.toString(2).length - denominator.toString(2).length;
  const below = candidate >= 0 ? numerator < (denominator << BigInt(candidate))
    : (numerator << BigInt(-candidate)) < denominator;
  let e = 129 + candidate - Number(below);
  const shift = 160 - e;
  const n = shift >= 0 ? numerator << BigInt(shift) : numerator;
  const d = shift >= 0 ? denominator : denominator << BigInt(-shift);
  let m = n / d;
  if (e < 1) return { e: 0, m };
  if ((n % d) * 2n >= d) m++;
  if (m === LIMIT) { m = TOP; e++; }
  if (e > 255) throw new RangeError('OV');
  return { e, m };
}

function ratio({ e, m }) {
  const shift = e - 160;
  return shift >= 0 ? [m << BigInt(shift), 1n] : [m, 1n << BigInt(-shift)];
}

function scale(a, factor, divide = false) {
  const [n, d] = ratio(a);
  return divide ? rounded(n, d * factor) : rounded(n * factor, d);
}

// FIN model for a complete decimal literal. Keep the first digit that overflows a 32-bit
// integer and count later integer digits as places. Like the recorded BASIC, each exponent
// place then takes its own rounded ×10 or /10. FIN's signed exponent byte wraps.
function fromLiteral(text) {
  const t = String(text).toUpperCase().replace(/ /g, '');
  const parts = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d*))(?:E([+-]?)(\d*))?$/.exec(t);
  if (!parts) throw new TypeError('expected a BASIC decimal literal');
  const fraction = parts[3] || parts[4] || '';
  const digits = (parts[2] || '') + fraction;
  const point = (parts[2] || '').length;
  let m = 0n, places = 0, past = false;
  for (let i = 0; i < digits.length; i++) {
    if (!past) {
      m = 10n * m + BigInt(digits[i]);
      past = m >= LIMIT;
      if (i >= point) places--;
    } else if (i < point) places++;
  }
  let exp = 0;
  for (const digit of parts[6] || '') exp = (10 * exp + Number(digit)) & 255;
  if (exp >= 128) exp -= 256;
  places += parts[5] === '-' ? -exp : exp;
  if (m === 0n) return [0, 0, 0, 0, 0];
  let a = rounded(m);
  while (places > 0) { a = scale(a, 10n); places--; }
  while (places < 0) {
    // At very small exponents the divider leaves the divisor's mantissa behind on zero.
    a = a.e < 4 ? { e: 0, m: 0xA0000000n } : scale(a, 10n, true);
    places++;
  }
  return pack({ ...a, negative: parts[1] === '-' });
}

function render(digits, exponent, negative) {
  const d = digits.replace(/0+$/, '');
  const sign = negative ? '-' : ' ';
  if (exponent < -2 || exponent > 8) {
    const suffix = (exponent < 0 ? '-' : '+') + String(Math.abs(exponent)).padStart(2, '0');
    return sign + d[0] + (d.length > 1 ? '.' + d.slice(1) : '') + 'E' + suffix;
  }
  const point = exponent + 1;
  if (point <= 0) return sign + '.' + '0'.repeat(-point) + d;
  if (point >= d.length) return sign + d.padEnd(point, '0');
  return sign + d.slice(0, point) + '.' + d.slice(point);
}

// A trace array receives the rounded packed MBF value at every scaling step, plus the
// unrounded exact rational at that step. The observed model takes one optional large step
// before the single-place steps [BB bb15 num-tiny-print, bb12 num-small-mul].
function format(bytes, { largePower = 9, maxLargeSteps = 1, trace } = {}) {
  if (!Number.isInteger(largePower) || largePower < 1 || largePower > 38 ||
      (!Number.isInteger(maxLargeSteps) && maxLargeSteps !== Infinity) || maxLargeSteps < 0) {
    throw new RangeError('invalid scaling steps');
  }
  const input = unpack(bytes);
  if (trace) trace.push({ step: 'input', bytes: Array.from(bytes) });
  if (!input.e) {
    if (trace) trace.push({ step: 'zero', printed: ' 0' });
    return ' 0';
  }
  let a = input, places = 0;
  function step(power, divide) {
    const [n, d] = ratio(a);
    const factor = 10n ** BigInt(power);
    const numerator = divide ? n : n * factor, denominator = divide ? d * factor : d;
    a = rounded(numerator, denominator);
    places += divide ? power : -power;
    if (trace) trace.push({ step: (divide ? '/' : '*') + '1E' + power, bytes: pack(a),
      decimalPlaces: places, exact: [String(numerator), String(denominator)] });
  }
  // x < 1 iff the exponent byte is at most 128.
  for (let i = 0; i < maxLargeSteps && a.e <= 128; i++) step(largePower, false);
  const below = limit => { const [n, d] = ratio(a); return n < limit * d; };
  while (below(100000000n)) step(1, false);
  while (!below(1000000000n)) step(1, true);
  const [n, d] = ratio(a);
  const biased = rounded(2n * n + d, 2n * d);
  const [bn, bd] = ratio(biased);
  let integer = bn / bd;
  if (trace) trace.push({ step: 'add half and truncate', scaled: [String(n), String(d)],
    afterHalf: pack(biased), integer: String(integer) });
  if (integer === 1000000000n) { integer = 100000000n; places++; }
  return render(String(integer), places + 8, input.negative);
}

module.exports = { format, fromLiteral };

if (require.main === module) {
  const argv = process.argv.slice(2);
  try {
    if (argv.length < 2 || argv.length > 3 || (argv.length === 3 && argv[2] !== '--trace')) {
      throw new Error('usage: node fout-decimal.js (--bytes e,m1,m2,m3,m4 | --literal decimal) [--trace]');
    }
    let bytes;
    if (argv[0] === '--literal') bytes = fromLiteral(argv[1]);
    else if (argv[0] === '--bytes' && /^\d+(,\d+){4}$/.test(argv[1])) bytes = argv[1].split(',').map(Number);
    else throw new Error('expected --literal or --bytes with five comma-separated integers');
    const trace = argv.length === 3 ? [] : undefined;
    const printed = format(bytes, { trace });
    console.log(JSON.stringify({ bytes, printed, ...(trace ? { trace } : {}) }, null, 2));
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
