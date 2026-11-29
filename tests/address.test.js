// Run: node tests/address.test.js
//
// One reader of addresses (js/address.js) for the command line, the MCP server and the run tool:
//  - a JSON number is the address; "$hex" and "0xhex" are hex; bare digits are DECIMAL ("3000" is 3000, not $3000);
//  - hex digits with no prefix ("C000") are refused, naming $C000 and 0xC000 (on the command line: and the shell's $);
//  - a label (an assembly's, or a symbol map's) wins over every other reading: "BEEF" is the label BEEF when there is
//    one, in any letter case; a name that is no loaded label says "no label";
//  - the same strings give the same address on the CLI (--poke-word, read back with --peek) and on MCP (poke_words,
//    read back with peek), and the same refusals; a label of the program assembled before it works on both (the
//    command line reads such an address when its step runs, with the labels --asm has given by then);
//  - MCP run's target and until.pc / until.address read the same way.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const Emu = require('./load')();
const T = require('../js/mcp/tools.js'), LT = require('../js/mcp/local-tools.js');

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const J = JSON.stringify;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-address-'));
const cli = (args) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }); let json = null; try { json = JSON.parse(r.stdout); } catch (e) { /* none */ } return { code: r.status, json }; };
const attempt = (fn) => { try { return { value: fn() }; } catch (e) { return { error: e }; } };

// a program with labels: BEEF looks like hex, BUF is a plain name
const SOURCE = [
  '        ORG $3000',
  'START   LDA #1',
  'LOOP    BRA LOOP',
  '        ORG $3010',
  'BEEF    FCB 0,0',
  'BUF     FCB 0,0',
].join('\n');
fs.writeFileSync(path.join(TMP, 'p.asm'), SOURCE + '\n');
const BEEF = 0x3010, BUF = 0x3012;

(async () => {
  // ---------------- the reader itself ----------------
  {
    const labels = new Map([['BEEF', BEEF], ['BUF', BUF]]);
    const read = (v, l = labels) => attempt(() => Emu.readAddress(v, { labels: l }));
    const ok = [[12288, 0x3000], ['$3000', 0x3000], ['0x3000', 0x3000], ['0X3000', 0x3000], ['12288', 0x3000], ['3000', 3000], [' 0x10 ', 16], ['65535', 0xFFFF],
      ['BEEF', BEEF], ['beef', BEEF], ['buf', BUF], ['$BEEF', 0xBEEF], ['0xBEEF', 0xBEEF]];
    const bad = ok.filter(([v, want]) => read(v).value !== want);
    check('read: a number, $hex, 0xhex, decimal digits (3000 is 3000), a label in any case; $ and 0x are never a label', !bad.length, J(bad.map(([v]) => [v, read(v).value, read(v).error && read(v).error.message])));
    const c000 = read('C000'), unl = read('BEEF', null), nol = read('zz'), big = read('65536'), bigHex = read('$10000'), junk = read('1+2'), neg = read(-1);
    check('read: "C000" is refused, naming $C000 and 0xC000; with no label BEEF, "BEEF" is refused the same way', c000.error instanceof Emu.AddressError && c000.error.bareHex === 'C000' && /\$C000 or 0xC000/.test(c000.error.message)
      && unl.error && unl.error.bareHex === 'BEEF', J([c000.error && c000.error.message, unl.error && unl.error.message]));
    check('read: a name that is no label is "no label" (saying how many are loaded); out of range and junk refused', nol.error instanceof Emu.AddressError && nol.error.label === 'zz' && /^no label zz \(2 are loaded/.test(nol.error.message)
      && big.error && bigHex.error && /not an address from 0 to 65535/.test(bigHex.error.message) && junk.error && neg.error, J([nol, big, bigHex, junk, neg].map((r) => r.error && r.error.message)));
  }

  // ---------------- the CLI and MCP, the same strings ----------------
  const host = { roms: () => [], png: () => new Uint8Array(0), program: () => new Uint8Array(0), now: () => 0, date: () => new Date(0), yield: () => new Promise(setImmediate) };
  const tb = LT.createLocalToolbox(host);
  const b = await tb.call('boot', { model: 'coco', roms: false });
  const D = { machine_id: b.data.machine.machine_id };
  const asm = await tb.call('assemble_and_load', Object.assign({ source: SOURCE }, D));
  check('MCP: the program assembled, its labels loaded', asm.ok && asm.data.symbols.BEEF === BEEF, J(asm.error));

  // where a word lands: MCP poke_words then peek; the CLI --poke-word then --peek (both of the absolute address)
  const mcpAt = async (ref) => {
    const r = await tb.call('poke_words', Object.assign({ address: ref, words: [0xA55A] }, D));
    return r.ok ? r.data.address : { error: r.error.code, detail: r.error.detail };
  };
  const cliAt = (ref) => {
    const r = cli(['-m', 'coco', '--asm', path.join(TMP, 'p.asm'), '--poke-word', `${ref}=0xA55A`]);
    if (r.code !== 0) return { error: r.code, detail: r.json && r.json.error.message };
    return r.json.steps.find((x) => x.step === 'poke-word').address;
  };
  const SAME = [['$3100', 0x3100], ['0x3100', 0x3100], ['12544', 0x3100], ['3000', 3000], ['BEEF', BEEF], ['beef', BEEF], ['BUF', BUF], ['0x0BB8', 3000]];
  const rows = [];
  for (const [ref, want] of SAME) rows.push([ref, want, await mcpAt(ref), cliAt(ref)]);
  check('the same strings give the same address on the CLI and MCP: $hex, 0xhex, decimal digits, labels in any case (BEEF the label)', rows.every(([, want, m, c]) => m === want && c === want), J(rows));
  const p = await tb.call('peek', Object.assign({ address: 3000, length: 2 }, D)), cp = cli(['-m', 'coco', '--poke-word', '3000=0xA55A', '--peek', '3000:2']);
  check('bare "3000" is decimal 3000 on both: the word lands at 3000 ($0BB8), read back there', p.ok && J(p.data.machine_output.hex) === J(['$0BB8: A5 5A']) && J(cp.json.steps.find((x) => x.step === 'peek').bytes) === J([0xA5, 0x5A]), J([p.data, cp.json && cp.json.steps]));

  // refusals, the same on both: hex with no prefix, a name that is no label
  const mc = await mcpAt('C000'), cc = cliAt('C000'), mz = await mcpAt('NOPE'), cz = cliAt('NOPE');
  check('"C000" is refused on both, naming $C000 and 0xC000 (MCP bad-argument; the CLI exit 2)', mc.error === 'bad-argument' && /\$C000 or 0xC000/.test(mc.detail) && cc.error === 2 && /\$C000 or 0xC000/.test(cc.detail), J([mc, cc]));
  check('a name that is no label is "no label" on both', mz.error === 'bad-argument' && /no label NOPE/.test(mz.detail) && cz.error === 2 && /no label NOPE/.test(cz.detail), J([mz, cz]));

  // a label beats a number-looking string, with no program too: a symbol map that names a label C000
  fs.writeFileSync(path.join(TMP, 'c.map'), 'C000 $3020\n');
  const mapped = cli(['-m', 'coco', '--symbols', path.join(TMP, 'c.map'), '--poke-word', 'C000=1']), unmapped = cli(['-m', 'coco', '--poke-word', 'C000=1']);
  check('a label wins: with a map naming C000, "C000" is that label ($3020); without one it is refused', mapped.code === 0 && mapped.json.steps.find((x) => x.step === 'poke-word').address === 0x3020 && unmapped.code === 2, J([mapped.json && mapped.json.error, unmapped.code]));
  // ...and a label defined AFTER the step's place on the command line is not read: the step runs with the labels it has then
  const before = cli(['-m', 'coco', '--poke-word', 'BUF=1', '--asm', path.join(TMP, 'p.asm')]);
  check('the CLI reads a label when its step runs: --poke-word BUF before --asm is "no label BUF"', before.code === 2 && /--poke-word: address: no label BUF \(none are loaded/.test(before.json.error.message), J(before.json && before.json.error));

  // ---------------- peek, poke and disassemble (the page's own tools) read the same way ----------------
  {
    const at = (r) => (r.ok ? (r.data.machine_output || r.data).address : { error: r.error.code, detail: r.error.detail });
    const out = [];
    for (const ref of ['$3012', '0x3012', '12306', 'BUF', 'buf', '3000']) {
      // poke the byte that is already there (BUF holds 0; 3000 holds $A5 from poke_words), so later checks see the same memory
      const mp = at(await tb.call('peek', Object.assign({ address: ref }, D))), mo = at(await tb.call('poke', Object.assign({ address: ref, bytes: [ref === '3000' ? 0xA5 : 0] }, D))), md = at(await tb.call('disassemble', Object.assign({ address: ref, count: 1 }, D)));
      const c = cli(['-m', 'coco', '--asm', path.join(TMP, 'p.asm'), '--peek', ref, '--poke', `${ref}=0`, '--disasm', `${ref}:1`]);
      const step = (n) => (c.code === 0 ? c.json.steps.find((x) => x.step === n).address : c.code);
      out.push([ref, mp, mo, md, step('peek'), step('poke'), step('disasm')]);
    }
    check('peek, poke and disassemble give the same address as --peek, --poke and --disasm for the same strings ($hex, 0xhex, decimal, a label in any case; "3000" is 3000)',
      out.every(([ref, ...got]) => got.every((a) => a === (ref === '3000' ? 3000 : BUF))), J(out));
    const refused = [];
    for (const ref of ['C000', 'NOPE']) {
      for (const [tool, args] of [['peek', {}], ['poke', { bytes: [1] }], ['disassemble', {}]]) {
        const r = await tb.call(tool, Object.assign({ address: ref }, args, D));
        refused.push([ref, tool, r.ok ? 'ok' : r.error.code, r.ok ? '' : r.error.detail]);
      }
    }
    check('peek, poke and disassemble refuse "C000" (naming $C000 and 0xC000) and a name that is no label, as bad-address',
      refused.every(([ref, , code, detail]) => code === 'bad-address' && (ref === 'C000' ? /\$C000 or 0xC000/.test(detail) : /no label NOPE/.test(detail))), J(refused));
  }

  // ---------------- MCP run's target and until read the same way ----------------
  {
    const r1 = await tb.call('run', Object.assign({ target: 'loop' }, D));
    const r2 = await tb.call('run_frames', Object.assign({ frames: 2, until: { pc: 'LOOP' } }, D));
    const r3 = await tb.call('run', Object.assign({ target: 'C000' }, D));
    const r4 = await tb.call('run_frames', Object.assign({ frames: 2, until: { address: 'BEEF', value: 0xA5 } }, D));
    const r5 = await tb.call('run_frames', Object.assign({ frames: 1, until: { address: '3000', value: 0xA5 } }, D));
    check('run takes a label ("loop"), until.pc a label; run "C000" is bad-target', r1.ok && r1.data.target === 0x3002 && r2.ok && r2.data.status === 'met' && r2.data.machine.pc === 0x3002
      && !r3.ok && r3.error.code === 'bad-target' && /\$C000 or 0xC000/.test(r3.error.detail), J([r1.data || r1.error, r2.data && r2.data.status, r3.error]));
    check('until.address reads a label and decimal digits (BEEF holds $A5 from the poke above; so does 3000)', r4.ok && r4.data.status === 'met' && r5.ok && r5.data.status === 'met', J([r4.data && r4.data.status, r4.error, r5.data && r5.data.status, r5.error]));
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  process.exitCode = fail ? 1 : 0;
  console.log(fail ? `\n${fail} FAILED` : '\nall address checks passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
