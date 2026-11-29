// Independent formatter witnesses in the committed black-box records. Run from the repo root:
// node tests/basic/fout-records.js [--expressions] [--jsonl]       --jsonl lists the provenance, bytes and expected text per observation.
// The default uses only the archived text, BASIC case sources and standalone formatter. --expressions also
// builds the clean-room BASIC to reconstruct FAC for pure typed expressions; keep that evidence class distinct.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { format, fromLiteral } = require('./fout-decimal.js');
const dir = path.resolve('tests/basic');
const number = /(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:E[+-]?[0-9]+)?/.source;
const field = '([ -]' + number + ')';   // The PRINT prefix on this value, including its space.
const bytes = '((?:[0-9]{1,3},){5})';
const sameLine = new RegExp('(?:^| )' + field + ' ' + bytes + '(?:/' + bytes + ')?$');
const following = new RegExp('^' + bytes + '/' + bytes + '$');
const fieldAtEnd = new RegExp(field + '$');
const results = [];

// Lines scroll at 32 columns. The capture trims trailing spaces, even on a line wrapped between two fields.
// Try successively longer physical spans; a match consumes its whole logical row.
function matchRow(lines, index, regex, maxLines = 3) {
  let text = '';
  for (let i = index; i < Math.min(lines.length, index + maxLines); i++) {
    text += lines[i];
    const match = regex.exec(text);
    if (match) return { match, next: i + 1 };
    text = text.padEnd((i - index + 1) * 32, ' ');
  }
  return null;
}

function windowAfter(lines, cmd, start = 0) {
  const i = lines.indexOf(cmd, start);
  assert.ok(i >= 0, cmd);
  const end = lines.indexOf('OK', i + 1);
  return { lines: lines.slice(i + 1, end), first: i + 1 };
}

function add(context, at, origin, input, wanted, source) {
  assert.equal(input.length, 5);
  assert.ok(input.every(n => Number.isInteger(n) && n >= 0 && n <= 255));
  results.push({ ...context, row: at + 1, origin, source, bytes: input, expected: wanted });
}

function printedBytes(context, w, source, windowName) {
  let count = 0, previousValue = null;
  for (let i = 0; i < w.lines.length;) {
    const line = w.lines[i], at = w.first + i;
    if (context.case === 'rnd-seq' && line.startsWith('SIN CHANGES')) break;
    if (context.case === 'num-tiny-print' && /^ 1  /.test(line)) break;
    if (context.case === 'rnd-state' && /^ADDR 4/.test(line)) break;
    const together = matchRow(w.lines, i, sameLine);
    const separate = /^(?:rnd-args|rnd-neg|rnd-state)$/.test(context.case) && matchRow(w.lines, i, following);
    if (together || separate) {
      const { match, next } = together || separate;
      const data = (together ? match[2] : match[1]).split(',').slice(0, -1).map(Number);
      assert.ok(together || previousValue, 'Missing printed R before the byte row at ' + at);
      const target = together ? { value: match[1], row: at } : previousValue;
      add(context, target.row, 'packed', data, target.value, packedSource(context.case, source, windowName, count));
      count++;
      previousValue = null;
      i = next;
    } else {
      // In rnd-args / -neg / -state PRINT R ends a line and its packed bytes start a separate PRINT.
      if (/^(?:rnd-args|rnd-neg|rnd-state)$/.test(context.case)) {
        const header = matchRow(w.lines, i, fieldAtEnd, 1);
        if (header) previousValue = { value: header.match[1], row: at };
        // A RND argument and a big result can wrap inside the result; its digits can fill the last column.
        if (header && line.length >= 30 && i + 1 < w.lines.length && /^[\dE.+-]+$/.test(w.lines[i + 1])) {
          const full = line.padEnd(32, ' ') + w.lines[i + 1];
          const m = fieldAtEnd.exec(full);
          if (m) { previousValue = { value: m[1], row: at }; i++; }
        }
      }
      i++;
    }
  }
  return count;
}

// Expected counts from each probe’s DATA statements and bounded loops. Enforce these to catch dropped screen wraps.
const printedCounts = { 'rnd-seq': 434, 'rnd-args': 171, 'rnd-neg': 63, 'rnd-state': 6,
  'num-literal-bytes': 30, 'num-print-big': 29, 'num-small-mul': 40, 'num-tiny-print': 31 };

function pokeSweep(context, w, source) {
  const masks = /^60 DATA ([\d,]+)$/m.exec(source)[1].split(',').map(Number);
  const rows = w.lines.map((l, i) => ({ m: /^ (\d+) ([ -]\S+)$/.exec(l), i })).filter(r => r.m);
  assert.equal(rows.length, 120);
  for (const [j, { m, i }] of rows.entries()) {
    const exponent = j % 40 + 1, mask = masks.slice((j / 40 | 0) * 4, (j / 40 | 0) * 4 + 4);
    assert.equal(+m[1], exponent);
    add(context, w.first + i, 'poke', [exponent, ...mask], m[2], 'POKE exponent ' + exponent + ', mantissa ' + mask);
  }
}

function packedSource(caseName, source, windowName, index) {
  const data = dataRows(source);
  switch (caseName) {
    case 'num-literal-bytes': {
      const which = windowName === 'RUN' ? index : Number(/^S=(\d+)/.exec(windowName)[1]);
      return 'READ R from DATA ' + data.flat()[which];
    }
    case 'num-print-big':
      if (index < 22) return 'READ R from DATA ' + data.flat()[index];
      return ['1E17*3', '8E37/1E20*1E20', '2^60', '2^66', '2^126', 'RND(1E38)', 'POKE R from DATA line 85'][index - 22];
    case 'num-tiny-print': {
      if (index < 4) return ['5E-39', '2.9E-39', '3E-39', '1E-38'][index];
      const i = index - 4;
      return [1,3,7][i % 3] + '*VAL("1E-' + (30 + Math.floor(i / 3)) + '")';
    }
    case 'num-small-mul': {
      const k = Math.floor(index / 5);
      const operand = data.flat().slice(5 * k, 5 * k + 5).join(',');
      return ['X','X*1E9','X*10','X*1E8','X*1E4'][index % 5] + ' with X POKEd [' + operand + ']';
    }
    case 'rnd-args': return 'RND(' + data[0][index % data[0].length] + '), seed ' + (1 + Math.floor(index / data[0].length));
    default: return 'PRINT R and five PEEKs of R';
  }
}

function usingOverflow(context, transcript, source) {
  // Direct negative operands have already lost their sign on this field-overflow path.
  const syntax = new RegExp('^PRINT USING "[^"^]*";(-?' + number + ')$');
  for (const line of source.split(/\r?\n/)) {
    const input = syntax.exec(line);
    if (!input) continue;
    const echo = line.match(/.{1,32}/g).map(s => s.trimEnd());
    const i = transcript.findIndex((_, j) => echo.every((e, k) => e === transcript[j + k]));
    if (i < 0) continue;
    let at = i + echo.length;
    if (!transcript[at]) at++;
    const match = /^%( [\d.]+E[+]\d\d)$/.exec(transcript[at] || '');
    if (match) add(context, at, 'USING overflow', fromLiteral(input[1].replace(/^-/, '')), match[1], line);
  }
}

function dataRows(source) {
  return [...source.matchAll(/^\d+ DATA ([^\n]+)$/gm)].map(m => m[1].trim().split(','));
}

// fn-last-bit and fn-log-pow print their function arguments alongside bytes of the RESULT.
// Read the typed input for those fields from DATA; never interpret the result bytes as inputs to their formatting.
function dataArguments(context, w, source) {
  const groups = dataRows(source);
  let expected, rowPattern;
  const arg = text => ({ text, origin: 'DATA' });
  const index = n => ({ text: String(n), origin: 'loop' });
  switch (context.case) {
    case 'fn-last-bit':
      expected = groups.slice(0, -1).flatMap(([f, n, ...args]) => {
        assert.equal(args.length, +n);
        return args.map(a => [arg(f), arg(a)]);
      });
      rowPattern = new RegExp('^' + field + ' ' + field + ' ' + bytes + '$');
      break;
    case 'fn-log-pow': {
      const data = groups.flat();
      const divider = data.indexOf('-9'), pow = data.slice(divider + 1, -2);
      expected = data.slice(0, divider).map(a => [arg(a)]);
      for (let j = 0; j < pow.length; j += 2) expected.push([arg(pow[j]), arg(pow[j + 1])]);
      // Handle the L prefix separately so capture group one is always a numeric field.
      rowPattern = new RegExp('^(?:L)?' + field + '(?: ' + field + ')? ' + bytes + '$');
      break;
    }
    case 'rnd-args':
      expected = Array.from({ length: 9 }, (_, j) => groups[0].map(a => [index(j + 1), arg(a)])).flat();
      rowPattern = new RegExp('^' + field + ' ' + field + ' [ -]' + number + '$');
      break;
    case 'rnd-neg':
      expected = groups[0].map(a => [arg(a)]);
      rowPattern = new RegExp('^' + field + ' [ -]' + number + '$');
      break;
    case 'num-literal-bytes':
      expected = Array.from({ length: 30 }, (_, i) => [index(i + 1)]);
      rowPattern = new RegExp('^' + field + ' [ -]' + number + ' ' + bytes + '$');
      break;
    case 'num-tiny-print':
      expected = Array.from({ length: 120 }, (_, i) => [index(i % 40 + 1)]);
      rowPattern = new RegExp('^' + field + ' [ -]' + number + '$');
      break;
    default: return;
  }
  let done = 0;
  for (let i = 0; i < w.lines.length && done < expected.length;) {
    // An argument row starts at column 0; a lookahead must not glue two complete short rows together.
    const next = matchRow(w.lines, i, rowPattern, w.lines[i].length >= 30 ? 3 : 1);
    if (!next) { i++; continue; }
    for (const [j, item] of expected[done].entries()) {
      add(context, w.first + i, item.origin, fromLiteral(item.text), next.match[j + 1], item.origin + ' ' + item.text);
    }
    done++;
    i = next.next;
  }
  assert.equal(done, expected.length, context.case + ' argument rows');
}

// Optional extension for archived direct PRINTs of pure expressions. Evaluate the ORIGINAL operands in our
// independently assembled BASIC; collect the FAC just before FOUT, without reading its output as input.
// Keep this category separate: these computed FAC bytes were not dumped by the original.
function expressionReader() {
  const { Basic } = require(path.resolve('tests/basic/harness.js'));
  const { pack } = require(path.resolve('tests/basic/fpmodel.js'));
  const { rom, symbols } = require(path.resolve('tools/build-basic.js')).buildBasic();
  const basic = new Basic(rom), ram = basic.m.ram;
  assert.ok(basic.waitOk());
  const result = [], saved = new Map(), entry = symbols.get('FOUT'), fac = symbols.get('FACEXP');
  basic.m.addProbe(pc => {
    if (pc !== entry || !basic.m.cpu.willExecute()) return;
    const m = ram.slice(fac + 1, fac + 5).reduce((word, byte) => (word << 8n) + BigInt(byte), 0n);
    result.push(pack({ e: ram[fac], m, x: ram[fac + 5], s: !!(ram[fac + 6] & 128) }));
  });
  return command => {
    if (!saved.has(command)) {
      result.length = 0;
      basic.type(command + '\n');
      assert.ok(basic.waitOk(), command);
      saved.set(command, result.slice());
    }
    return saved.get(command);
  };
}
const expressionValues = process.argv.includes('--expressions') ? expressionReader() : null;
function isPureExpr(s) {
  // Refuse variables, mutable/external state, strings as results, colon-separated commands and I/O.
  if (!s || !s.trim() || /[:;]/.test(s)) return false;
  const rest = s.replace(/"[^"]*"|&H[0-9A-F]*|&O?[0-9]*|(?:\d+(?:\.\d*)?|\.\d+)(?:E[+-]?\d+)?|\b(?:ABS|SGN|INT|FIX|SIN|COS|TAN|ATN|LOG|EXP|SQR|AND|OR|NOT|VAL|LEN|ASC)\b|[-+*/^()=<> ]/g, '');
  return rest === '';
}

function statementFields(context, transcript, source) {
  const literals = new RegExp('^[+-]?' + number + '$');
  for (const command of new Set(source.split(/\r?\n/).filter(l => /^PRINT /.test(l)))) {
    const items = command.slice(6).split(';');
    const literalOnly = items.every(s => literals.test(s.trim()));
    if (!literalOnly && (!expressionValues || !items.every(isPureExpr))) continue;
    // Match each complete echoed command at its physical location and read only its output to the prompt.
    const echo = command.match(/.{1,32}/g).map(l => l.trimEnd());
    for (let i = 0; i < transcript.length; i++) {
      if (!echo.every((l, k) => transcript[i + k] === l)) continue;
      let start = i + echo.length;
      if (transcript[start] === '' && command.length % 32 === 0) start++;
      const next = transcript.indexOf('OK', start);
      if (next < 0) continue;
      const physical = transcript.slice(start, next);
      const text = physical.map((l, j) => j < physical.length - 1 ? l.padEnd(32, ' ') : l).join('').trimEnd();
      if (/\?/.test(text)) continue; // a rejected expression produces no complete series of numeric fields
      const m = new RegExp('^' + items.map(() => field).join(' ') + '$').exec(text);
      if (!m) continue; // e.g. a recording from which only part of the screen survives
      const operands = literalOnly ? items.map(fromLiteral) : expressionValues(command);
      assert.equal(operands.length, items.length, command);
      for (const [j, item] of items.entries()) {
        add(context, start, literalOnly ? 'literal' : 'expression', operands[j], m[j + 1], command + ' [item ' + (j + 1) + ']');
      }
    }
  }
}

// Archived DATA, typed INPUT and FOR programs whose numeric results can be derived
// entirely from their case sources. Use the transcript only for the observed field.
function programFields(context, transcript, source, add, fromLiteral) {
  let inputs = [], origin, row;
  if (context.case === 'io-data') {
    const data = /^10 DATA ([^\n]*)$/m.exec(source)[1].split(',');
    const last = /^20 DATA (\d+)$/m.exec(source)[1];
    inputs = [...data, data[0], last]; // READ A,B,C; RESTORE:READ X; new program's READ A.
    origin = 'DATA';
    row = /^[ -][\d.]/;
  } else if (context.case === 'io-input') {
    const typed = Array.from(source.matchAll(/^#type (.*)\\n$/gm), m => m[1]);
    // PRINT A*2; numeric B before the string; two adjacent entered values; successful
    // retry after REDO; first value of the final INPUT before EXTRA IGNORED.
    inputs = [Number(typed[0]) * 2, typed[1].split(',')[0], typed[2], typed[3],
      typed[5], typed[7].split(',')[0]];
    origin = 'INPUT';
    row = /^[ -][\d.]/;
  } else if (context.case === 'flow-for') {
    // All values and steps here are exactly representable. BASIC always enters the
    // FOR body once and leaves the variable one step beyond its last iteration.
    const header = /FOR ([A-Z])=(-?[\d.]+) TO (-?[\d.]+)(?: STEP (-?[\d.]+))?/g;
    const ranges = Array.from(source.matchAll(header), m => {
      const values = [], stop = Number(m[3]), step = Number(m[4] || 1);
      let v = Number(m[2]);
      do { values.push(v); v += step; } while (step > 0 ? v <= stop : v >= stop);
      return { values, after: v };
    });
    assert.equal(ranges.length, 8);
    const [ascending, descending, fractions, outer, inner, once, final, k] = ranges;
    inputs = [...ascending.values, ...descending.values, ...fractions.values,
      ...outer.values.flatMap(i => inner.values.map(j => i * 10 + j)),
      ...once.values, once.after, final.after, ...k.values, k.after];
    origin = 'loop';
    row = /^(?:[ -][\d.]|(?:ONCE|K|DONE) [\d.])/;
  } else return;
  let i = 0;
  transcript.forEach((line, at) => {
    if (!row.test(line)) return;
    for (const m of line.matchAll(new RegExp(field, 'g'))) {
      const input = inputs[i++];
      assert.notEqual(input, undefined, context.case);
      add(context, at, origin, fromLiteral(String(input)), m[1], context.case + ' ' + origin + ' ' + input);
    }
  });
  assert.equal(i, inputs.length, context.case + ' numeric fields');
}

// Printer records include listings and literal strings. Pair only the numeric output fields of the two programs
// that send numeric values to #-2. Locations here are printer line numbers, specified by the origin.
function printerFields(context, printer, source) {
  if (!printer || !['stmt-printer','stmt-printer2'].includes(context.case)) return;
  const lines = Buffer.from(printer.hex, 'hex').toString('latin1').split('\r');
  const commands = source.split(/\r?\n/).filter(l => l.startsWith('PRINT #-2,'));
  for (const command of commands) {
    const args = command.slice('PRINT #-2,'.length).replace(/;$/, '').split(';');
    const literals = args.filter(s => /^-?\d+$/.test(s));
    if (!literals.length) continue;
    const pattern = new RegExp('^' + args.map(a => /^-?\d+$/.test(a) ? field + ' ' : a.slice(1,-1)).join('') + '$');
    const at = lines.findIndex(l => pattern.test(l));
    assert.notEqual(at, -1, command);
    const found = pattern.exec(lines[at]);
    for (const [i, literal] of literals.entries()) {
      add(context, at, 'printer', fromLiteral(literal), found[i+1], command);
    }
  }
}

// The numeric arrays of bb10 gfx-put-inexact are defined by the case's arithmetic.
// Rebuild their packed inputs with the repository's documented MBF arithmetic model.
function graphicsFields(context, transcript, source) {
  if (context.case !== 'gfx-put-inexact') return;
  const F = require(path.resolve('tests/basic/fpmodel.js'));
  assert.ok(source.includes('F(I)=(I+1)/10:G(I)=I+1:E(I)=F(I)*10'));
  assert.ok(source.includes('F(10)=.1+.2'));
  const whole = Array.from({length: 11}, (_, i) => F.fromNumber(i + 1));
  const ten = F.fromNumber(10);
  const fractions = whole.map(a => F.round(F.div(a, ten)));
  const products = fractions.map(a => F.round(F.mul(a, ten)));
  const diffs = products.map((a, i) => F.sub(a, whole[i]));
  fractions[10] = F.add(F.unpack(fromLiteral('.1')), F.unpack(fromLiteral('.2')));
  for (const [name, inputs] of [['F(I)', fractions], ['G(I)', whole], ['E(I)', products], ['E(I)-G(I)', diffs]]) {
    const command = 'FOR I=0 TO 10:PRINT ' + name + ';:NEXT';
    const start = transcript.indexOf(command.slice(0,32).trimEnd());
    assert.ok(start >= 0);
    const first = start + Math.ceil(command.length/32), end = transcript.indexOf('OK', first);
    assert.ok(end > first);
    const output = transcript.slice(first, end).map(l => l.padEnd(32,' ')).join('');
    const matches = [...output.matchAll(new RegExp(field, 'g'))];
    assert.equal(matches.length, inputs.length);
    matches.forEach((m,i) => add(context, first + Math.floor(m.index/32), 'arithmetic', F.pack(inputs[i]),
      m[1], name + ' at I=' + i + ' from the case arithmetic'));
  }
}

function collect() {
  const counts = new Map();
  for (const f of fs.readdirSync(path.join(dir, 'bb')).filter(f => f.endsWith('.jsonl'))) {
    for (const record of fs.readFileSync(path.join(dir, 'bb', f), 'utf8').trim().split('\n').map(JSON.parse)) {
      const context = { batch: f.split('-')[0], case: record.case };
      const source = fs.readFileSync(path.join(dir, 'cases', record.case + '.bas'), 'utf8');
      const start = results.length;
      if (Object.hasOwn(printedCounts, record.case)) {
        const w = windowAfter(record.transcript, 'RUN');
        const count = printedBytes(context, w, source, 'RUN');
        assert.equal(count, printedCounts[record.case], JSON.stringify(context));
        if (record.case === 'num-literal-bytes') {
          // Four boundary values after RUN, each printed before the five bytes (RUN 30 prints bytes alone).
          for (const n of [30,31,32,33]) assert.equal(printedBytes(context, windowAfter(record.transcript, 'S=' + n + ':GOTO 200'), source, 'S=' + n), 1);
        }
        if (record.case === 'num-tiny-print') pokeSweep(context, w, source);
      }
      if (['fn-last-bit', 'fn-log-pow', 'rnd-args', 'rnd-neg', 'num-literal-bytes', 'num-tiny-print'].includes(record.case)) {
        dataArguments(context, windowAfter(record.transcript, 'RUN'), source);
      }
      printerFields(context, record.printer, source);
      graphicsFields(context, record.transcript, source);
      programFields(context, record.transcript, source, add, fromLiteral);
      usingOverflow(context, record.transcript, source);
      statementFields(context, record.transcript, source);
      counts.set(context.batch + '/' + context.case, results.length - start);
    }
  }
  return counts;
}

const counts = collect();
let mismatches = 0;
for (const row of results) {
  const actual = format(row.bytes);
  if (process.argv.includes('--jsonl')) console.log(JSON.stringify({ ...row, actual }));
  if (actual !== row.expected) {
    if (mismatches < 25) console.error({ ...row, actual });
    mismatches++;
  }
}
if (!process.argv.includes('--jsonl')) {
  for (const [record, n] of counts) if (n) console.log(record, n);
  console.log(results.length - mismatches + '/' + results.length + ' original value/text witnesses; ' + counts.size + ' archived records examined');
}
if (mismatches) process.exitCode = 1;
