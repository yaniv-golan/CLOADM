// Run: node tests/conditions.test.js
//
// Wait conditions (js/conditions.js): ONE model for the command line's --wait-for and --hold KEYS:until=COND (and the
// same steps in a script) and the MCP server's run_frames and hold `until`.
//  - the two forms read into the same condition: text:/text/i:, mem:, pc: (an address or a label), tape:, screen:
//    against { text, ignore_case }, { address, value }, { pc }, { tape }, { screen }; and back to the text form;
//  - text is a plain substring, never a pattern; \n in the command line's text is a newline;
//  - a pc: or mem: address is read by js/address.js, as every address on both surfaces: a loaded label wins, $ and 0x
//    are hex and never a label, bare digits are decimal, hex digits with no prefix are refused, an unknown name says
//    "no label";
//  - the same program waited on through the CLI and through MCP stops at the same frame and the same instruction:
//    a byte in memory, a label, the screen changing under a held key (hold until), the tape stopped;
//  - MCP `hold` (formerly press_keys) holds until a condition and says met or not-yet; the CLI gains tape: and screen:,
//    MCP gains labels.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const Emu = require('./load')();
const T = require('../js/mcp/tools.js'), LT = require('../js/mcp/local-tools.js');

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const J = JSON.stringify;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-conditions-'));
const cli = (args) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }); let json = null; try { json = JSON.parse(r.stdout); } catch (e) { /* none */ } return { code: r.status, json, err: r.stderr }; };
const FRAMECOUNT = path.join(ROOT, 'docs/examples/framecount.asm');
const num = (t) => { const m = /^(?:\$|0x)([0-9a-f]+)$/i.exec(t) || /^(\d+)$/.exec(t); if (!m) throw new Error(`not a number: ${t}`); return parseInt(m[1], m[0] === m[1] ? 10 : 16); };
const readers = { byte: num };
// a condition as it runs (its address read, labels looked up), without the name its messages give
const run = (c, labels = null) => { const r = Object.assign({}, Emu.resolveCondition(c, labels)); delete r.name; return r; };
const attempt = (fn) => { try { fn(); return null; } catch (e) { return e; } };

(async () => {
  // ---------------- the two forms, one condition ----------------
  const pairs = [
    ['text:OK', { text: 'OK' }, { kind: 'text', text: 'OK', ignoreCase: false }],
    ['text/i:why do you', { text: 'why do you', ignore_case: true }, { kind: 'text', text: 'why do you', ignoreCase: true }],
    ['text:\\n>', { text: '\n>' }, { kind: 'text', text: '\n>', ignoreCase: false }],
    ['mem:0x3100=3', { address: 0x3100, value: 3 }, { kind: 'mem', address: 0x3100, value: 3 }],
    ['pc:LOOP', { pc: 'LOOP' }, { kind: 'pc', address: 0x3020, label: 'LOOP' }],
    ['pc:12288', { pc: 12288 }, { kind: 'pc', address: 0x3000 }],
    ['mem:$3100=3', { address: '12544', value: 3 }, { kind: 'mem', address: 0x3100, value: 3 }],
    ['tape:end', { tape: 'end' }, { kind: 'tape', tape: 'end' }],
    ['tape:stopped', { tape: 'stopped' }, { kind: 'tape', tape: 'stopped' }],
    ['screen:changed', { screen: 'changed' }, { kind: 'screen', screen: 'changed' }],
  ];
  const LOOPS = new Map([['LOOP', 0x3020]]);
  for (const [text, obj, want] of pairs) {
    const a = run(Emu.conditionFromText(text, readers), LOOPS), b = run(Emu.conditionFromObject(obj), LOOPS);
    check(`${text} and ${J(obj)} are the same condition`, J(a) === J(want) && J(b) === J(want), `${J(a)} ${J(b)}`);
  }
  check('the text form, back: what a step\'s result and a message name', ['text:OK', 'text/i:why do you', 'text:\\n>', 'tape:end', 'screen:changed', 'pc:LOOP']
    .every((t) => Emu.conditionText(Emu.conditionFromText(t, readers)) === t) && Emu.conditionText(run(Emu.conditionFromText('mem:12544=3', readers))) === 'mem:$3100=$03'
    && Emu.conditionText(run(Emu.conditionFromText('pc:loop', readers), LOOPS)) === 'pc:loop');
  check('text is a plain substring: a pattern\'s characters are themselves', Emu.conditionFromText('text:WHY.*NEED', readers).text === 'WHY.*NEED');
  const refusals = [
    [() => Emu.conditionFromText('when:OK', readers), /a condition is text:TEXT, text\/i:TEXT, mem:ADDRESS=VALUE/],
    [() => Emu.conditionFromText('tape:rewound', readers), /tape: is stopped or end, not "rewound"/],
    [() => Emu.conditionFromText('screen:blank', readers), /screen: is changed, not "blank"/],
    [() => Emu.conditionFromText(`text:${'x'.repeat(101)}`, readers), /1 to 100 characters/],
    [() => Emu.conditionFromObject({ text: 'OK', pc: 3 }), /until takes one condition/],
    [() => Emu.conditionFromObject({ ignore_case: true, pc: 3 }), /ignore_case is true or false, and goes with until.text/],
    [() => Emu.conditionFromObject({ tape: 'rewound' }), /until.tape is "stopped" or "end"/],
    [() => Emu.conditionFromObject({ regex: 'x' }), /until has no "regex"/],
  ];
  check('a condition that cannot be read says why, on both forms', refusals.every(([f, re]) => { const e = attempt(f); return e instanceof Emu.ConditionError && re.test(e.message); }),
    refusals.map(([f]) => (attempt(f) || {}).message).join(' | '));

  // ---------------- a pc: a label, or an address ----------------
  const labels = new Map([['BEEF', 0x3010], ['LOOP', 0x3020]]);
  const pc = (ref, l = labels) => { try { return Emu.resolveCondition({ kind: 'pc', ref, name: 'pc' }, l); } catch (e) { return { error: e.message }; } };
  check('pc: a loaded label (any case) wins over bare hex; $ and 0x are always addresses; bare digits and a number are decimal',
    pc('beef').address === 0x3010 && pc('BEEF').label === 'BEEF' && pc('$BEEF').address === 0xBEEF && pc('0x3000').address === 0x3000 && pc('12288').address === 12288
    && pc('3000').address === 3000 && pc(0x3000).address === 0x3000 && !('label' in pc('$BEEF')));
  const nolabel = attempt(() => Emu.resolveCondition({ kind: 'pc', ref: 'NOPE', name: 'pc' }, null));
  check('pc: a name that is neither a label nor an address is "no label"', nolabel instanceof Emu.ConditionError && /^pc: no label NOPE \(none are loaded/.test(nolabel.message) && nolabel.addressError.label === 'NOPE', nolabel && nolabel.message);
  const bare = attempt(() => Emu.resolveCondition({ kind: 'mem', ref: 'C000', name: 'until.address', value: 1 }, labels));
  check('mem: hex digits with no prefix (and no such label) are refused, naming $C000 and 0xC000', bare instanceof Emu.ConditionError && bare.addressError.bareHex === 'C000' && /until\.address: .*\$C000 or 0xC000/.test(bare.message), bare && bare.message);

  // ---------------- hold until, with no frames: RUN_FRAMES_DEFAULT, as run_frames ----------------
  {
    const tb = LT.createLocalToolbox({ roms: () => [], png: () => new Uint8Array(0), program: () => null, now: () => 0, date: () => new Date(0), yield: () => new Promise(setImmediate) });
    await tb.call('boot', { model: 'coco', roms: false });
    const r = await tb.call('hold', { machine_id: 'm1', keys: ['SPACE'], until: { text: 'NEVER ON THIS SCREEN' } });
    check(`hold until a condition never met, no frames given: runs ${T.RUN_FRAMES_DEFAULT} frames (run_frames' default), not-yet`, r.ok && r.data.status === 'not-yet' && r.data.frames_run === T.RUN_FRAMES_DEFAULT && T.RUN_FRAMES_DEFAULT === 60, J(r.data));
  }

  // ---------------- the CLI and MCP, on the same program ----------------
  const source = fs.readFileSync(FRAMECOUNT, 'utf8');
  const host = { roms: () => [], png: () => new Uint8Array(0), program: () => new Uint8Array(0), now: () => 0, date: () => new Date(0), yield: () => new Promise(setImmediate),
    readMedia: (p) => ({ name: path.basename(p), bytes: new Uint8Array(fs.readFileSync(path.join(TMP, p))) }) };
  const mcp = async () => {
    const tb = LT.createLocalToolbox(host);
    const b = await tb.call('boot', { model: 'coco', roms: false });
    const id = b.data.machine.machine_id;
    await tb.call('run_frames', { machine_id: id, frames: 2 });
    const asm = await tb.call('assemble_and_load', { machine_id: id, source });
    await tb.call('run', { machine_id: id, target: '0x3000' });
    return { tb, id, asm };
  };
  // a byte in memory, then a label: the same frame and the same instruction on both
  {
    const c = cli(['-m', 'coco', '--asm', FRAMECOUNT, '--wait-for', 'mem:0x3100=3', '--wait-for', 'pc:noKey', '--registers']);
    const steps = c.json && c.json.steps, w = steps && steps.filter((x) => x.step === 'wait-for'), reg = steps && steps.find((x) => x.step === 'registers');
    const { tb, id, asm } = await mcp();
    const r1 = await tb.call('run_frames', { machine_id: id, frames: 60, until: { address: '$3100', value: 3 } });
    const r2 = await tb.call('run_frames', { machine_id: id, frames: 60, until: { pc: 'noKey' } });
    const regs = await tb.call('registers', { machine_id: id });
    const nokey = asm.ok && asm.data.symbols ? asm.data.symbols.NOKEY : undefined;
    check('MCP until.pc takes a label from assemble_and_load\'s source, in any case (noKey for NOKEY), and stops at it', asm.ok && r2.ok && r2.data.status === 'met'
      && regs.data.registers.pc === w[1].address, J({ r2: r2.data && r2.data.status, pc: regs.data && regs.data.registers.pc, nokey }));
    check('a byte in memory and a label: the CLI and MCP stop at the same frame and the same PC', c.code === 0 && w.length === 2 && reg.registers.pc === regs.data.registers.pc
      && w[0].frames === r1.data.frames_run && w[1].frames === r2.data.frames_run && r1.data.status === 'met', J({ cli: w, mcp: [r1.data.frames_run, r2.data.frames_run, regs.data.registers.pc] }));
  }
  // the screen changing under a held key: CLI --hold SPACE:until=screen:changed and MCP hold { until: { screen } }
  {
    const c = cli(['-m', 'coco', '--asm', FRAMECOUNT, '--wait-for', 'mem:0x3100=3', '--hold', 'SPACE:until=screen:changed', '--peek', '0x3101']);
    const h = c.json && c.json.steps.find((x) => x.step === 'hold'), pk = c.json && c.json.steps.find((x) => x.step === 'peek');
    const { tb, id } = await mcp();
    await tb.call('run_frames', { machine_id: id, frames: 60, until: { address: '$3100', value: 3 } });
    const held = await tb.call('hold', { machine_id: id, keys: ['SPACE'], until: { screen: 'changed' } });
    const seen = await tb.call('peek', { machine_id: id, address: 0x3101, length: 1 });
    check('hold until screen:changed (CLI) and hold { until: { screen: "changed" } } (MCP): met, the key seen, the same tick (MCP runs the extra frame a screen condition gets)',
      c.code === 0 && h.met === true && h.read === true && held.ok && held.data.status === 'met' && held.data.read === true
      && held.data.frames_run === h.frames + 1 && seen.data.machine_output.hex[0] === `$3101: ${pk.bytes[0].toString(16).toUpperCase().padStart(2, '0')}` && pk.bytes[0] > 3,
      J({ cli: h && { frames: h.frames, met: h.met }, peek: pk, mcp: held.data && { status: held.data.status, frames: held.data.frames_run }, seen: seen.data }).slice(0, 400));
    const notYet = await tb.call('hold', { machine_id: id, keys: ['SPACE'], frames: 3, until: { address: '$3100', value: 0 } });
    check('MCP hold with until that does not hold in its frames: not-yet, the keys let go', notYet.ok && notYet.data.status === 'not-yet' && notYet.data.frames_run === 3, J(notYet.data).slice(0, 200));
    const bad = await tb.call('hold', { machine_id: id, keys: ['SPACE'], until: { screen: 'blank' } });
    check('MCP hold with a condition that cannot be read: bad-argument, and nothing pressed', !bad.ok && bad.error.code === 'bad-argument' && /until.screen is "changed"/.test(bad.error.detail), J(bad));
    const old = await tb.call('press_keys', { machine_id: id, keys: ['SPACE'] });
    check('MCP press_keys is gone (it is hold): no alias', !old.ok, J(old).slice(0, 120));
  }
  // the tape: stopped at once when its motor is off; with no tape the condition is refused on both
  {
    const cas = Emu.buildCas([{ name: 'DATA', type: 'data', data: new Uint8Array(300).fill(0x55) }]);
    fs.writeFileSync(path.join(TMP, 'd.cas'), cas);
    const c = cli(['-m', 'coco', '--tape', path.join(TMP, 'd.cas'), '--wait-for', 'tape:stopped']);
    const w = c.json && c.json.steps.find((x) => x.step === 'wait-for');
    const none = cli(['-m', 'coco', '--wait-for', 'tape:end']);
    const { tb, id } = await mcp();
    const noTape = await tb.call('run_frames', { machine_id: id, until: { tape: 'end' } });
    const ins = await tb.call('insert_tape', { machine_id: id, path: 'd.cas' });
    const st = await tb.call('run_frames', { machine_id: id, until: { tape: 'stopped' } });
    check('tape:stopped holds at once with the motor off (CLI and MCP), and with no tape both refuse it (exit 3 rejected; rejected)', c.code === 0 && w.met === true && w.frames === 0
      && none.code === 3 && none.json.error.code === 'rejected' && /there is no tape in the deck/.test(none.json.error.message)
      && !noTape.ok && noTape.error.code === 'rejected' && ins.ok && st.ok && st.data.status === 'met', J({ w, none: none.json && none.json.error, noTape: noTape.error, st: st.data && st.data.status }));
  }
  // text: a substring, not a pattern, through the CLI
  {
    const lit = cli(['-m', 'coco', '--load', 'examples/liza.json', '--timeout', '1', '--wait-for', 'text:LIZA.*THERAPIST']);
    const sub = cli(['-m', 'coco', '--load', 'examples/liza.json', '--wait-for', 'text/i:liza - a dragon', '--wait-for', 'text:\\n>']);
    check('CLI text: is a substring, not a pattern ("LIZA.*THERAPIST" is never on the screen); text/i: whatever the case; \\n a newline',
      lit.code === 1 && lit.json.error.code === 'timeout' && sub.code === 0, J({ lit: lit.json && lit.json.error && lit.json.error.message, sub: sub.json && sub.json.steps.filter((x) => x.step === 'wait-for') }));
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  process.exitCode = fail ? 1 : 0;
  console.log(fail ? `\n${fail} FAILED` : '\nall conditions checks passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
