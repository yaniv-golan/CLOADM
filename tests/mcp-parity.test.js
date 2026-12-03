// Run: node tests/mcp-parity.test.js
//
// What the command line could do and the MCP server could not, now on both (js/mcp/local-tools.js: the local server's
// own tools, which Claude's side panel never carries), checked against the CLI on the same program:
//  - set_registers sets several registers at once, as --set-registers; a value wider than its register is refused;
//  - printout gives what a program printed, as --printout;
//  - profile start/stop gives the busiest rows by label, as --profile's report, the same counts;
//  - load_symbols reads a symbol map: until.pc reaches its labels and profile reports by them, as --symbols;
//  - the trace keeps up to 1024 instructions (set_stop_conditions trace: N; trace count up to 1024), as --trace-ring;
//    a smaller N gives at most N at once, before anything runs again;
//  - boot fast_cas loads a .cas program into memory directly instead of through CLOAD, as --fast-cas;
//  - the side panel lists none of them, nor boot's fast_cas.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const Emu = require('./load')();
const LT = require('../js/mcp/local-tools.js');

const ROOT = path.join(__dirname, '..');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const J = JSON.stringify;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-mcp-parity-'));
const cli = (args) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'cli/cloadm.js'), '--json', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }); let json = null; try { json = JSON.parse(r.stdout); } catch (e) { /* none */ } return { code: r.status, json, out: r.stdout }; };
const step = (r, name, i = 0) => (r.json ? r.json.steps.filter((x) => x.step === name)[i] : undefined);
const host = (roms = []) => ({ roms: () => roms, png: () => new Uint8Array(0), program: () => new Uint8Array(0), now: () => 0, date: () => new Date(0), yield: () => new Promise(setImmediate),
  readMedia: (p) => ({ name: path.basename(p), bytes: new Uint8Array(fs.readFileSync(path.join(TMP, p))) }) });
const FRAMECOUNT = path.join(ROOT, 'docs/examples/framecount.asm'), SOURCE = fs.readFileSync(FRAMECOUNT, 'utf8');
const booted = async (opts = {}, roms = []) => {
  const tb = LT.createLocalToolbox(host(roms));
  await tb.call('boot', Object.assign({ model: 'coco', roms: false }, opts));
  return tb;
};
const D = { machine_id: 'm1' };

(async () => {
  // ---------------- set_registers ----------------
  {
    const c = cli(['-m', 'coco', '--set-registers', 'pc=0x3000,a=5,x=$1234', '--registers']);
    const tb = await booted();
    const r = await tb.call('set_registers', Object.assign({ registers: { pc: '$3000', a: 5, x: '0x1234' } }, D));
    check('set_registers sets several at once, the same registers as --set-registers', r.ok && J(r.data.registers) === J(step(c, 'registers').registers), J([r.data && r.data.registers, step(c, 'registers')]));
    const wide = await tb.call('set_registers', Object.assign({ registers: { a: 256 } }, D)), none = await tb.call('set_registers', Object.assign({ registers: { zz: 1 } }, D));
    check('a value wider than its register, or a register the CPU has not: bad-argument, nothing cut down', !wide.ok && wide.error.code === 'bad-argument' && /a: 256 is not a value from 0 to 255/.test(wide.error.detail)
      && !none.ok && /has no register "zz"/.test(none.error.detail), J([wide.error, none.error]));
    // one reader on both (Debugger.setRegisters): bare digits are decimal, hex needs its prefix, nothing set on a refusal
    const both = async (v) => {
      const c2 = cli(['-m', 'coco', '--set-registers', `x=${v}`, '--registers']);
      const t2 = await booted(), r2 = await t2.call('set_registers', Object.assign({ registers: { x: v } }, D));
      return [c2.code === 0 ? step(c2, 'registers').registers.x : `exit ${c2.code}`, r2.ok ? r2.data.registers.x : r2.error.code];
    };
    const seen = {};
    for (const v of ['100', '3000', '$100', '0x100', 'C0', 'C000', '70000']) seen[v] = await both(v);
    check('set_registers and --set-registers read a value the same way: "100" is 100, "3000" is 3000, "$100" and "0x100" are 256, "C0", "C000" and a value too wide are refused',
      J(seen) === J({ 100: [100, 100], 3000: [3000, 3000], $100: [256, 256], '0x100': [256, 256], C0: ['exit 2', 'bad-argument'], C000: ['exit 2', 'bad-argument'], 70000: ['exit 2', 'bad-argument'] }), J(seen));
    const t3 = await booted(), before = (await t3.call('registers', D)).data.registers;
    const half = await t3.call('set_registers', Object.assign({ registers: { a: 1, b: 300 } }, D)), after = (await t3.call('registers', D)).data.registers;
    check('a refusal sets nothing: a stays as it was when b is too wide', !half.ok && after.a === before.a, J([half.error, before.a, after.a]));
  }

  // ---------------- printout ----------------
  {
    // "OK" and then a BEL ($07): a byte the printout's text leaves out, so bytes (what the machine sent) is 3
    const src = fs.readFileSync(path.join(__dirname, 'stub-printer.test.js'), 'utf8').match(/const PRINT_OK = `([\s\S]*?)`;/)[1]
      .replace("        LDA     #$FF\n", "        LDA     #$07\n        BSR     SEND\n        LDA     #$FF\n");
    fs.writeFileSync(path.join(TMP, 'print.asm'), src);
    fs.writeFileSync(path.join(TMP, 'print.bin'), Emu.toBinary(Emu.assemble(src, '6809'), { format: 'decb' }));
    const c = cli(['-m', 'coco', '--load', path.join(TMP, 'print.bin'), '--wait-for', 'mem:0x3100=255', '--printout']);
    const tb = await booted();
    await tb.call('load', Object.assign({ path: 'print.bin' }, D));
    await tb.call('run_frames', Object.assign({ until: { address: '$3100', value: 255 }, frames: 600 }, D));
    const p = await tb.call('printout', D);
    check('printout: what the program printed, as --printout gives it', p.ok && p.data.machine_output.text === 'OK' && p.data.lines === 1 && step(c, 'printout').text === p.data.machine_output.text, J([p.data, step(c, 'printout')]));
    check('printout and --printout count the same bytes: what the machine sent, the BEL the text leaves out too', p.data.bytes === step(c, 'printout').bytes && p.data.bytes === 3 && p.data.machine_output.text === 'OK', J([p.data.bytes, step(c, 'printout').bytes]));
  }

  // ---------------- profile ----------------
  {
    // (both start the program the same way: a load of the same file, with the same symbol map)
    const asm = Emu.assemble(SOURCE, '6809');
    fs.writeFileSync(path.join(TMP, 'fc.bin'), Emu.toBinary(asm, { format: 'decb' }));
    fs.writeFileSync(path.join(TMP, 'fc.map'), Emu.formatSymbols(asm.symbols));
    const c = cli(['-m', 'coco', '--load', path.join(TMP, 'fc.bin'), '--symbols', path.join(TMP, 'fc.map'), '--profile', path.join(TMP, 'p.json'), '--frames', '20', '--profile-stop']);
    const rep = JSON.parse(fs.readFileSync(path.join(TMP, 'p.json'), 'utf8'));
    const tb = await booted();
    await tb.call('load', Object.assign({ path: 'fc.bin' }, D));
    await tb.call('load_symbols', Object.assign({ path: 'fc.map' }, D));
    await tb.call('profile', Object.assign({ start: 'cycles' }, D));
    await tb.call('run_frames', Object.assign({ frames: 20 }, D));
    const p = await tb.call('profile', Object.assign({ stop: true }, D));
    const top = (rows) => rows.slice(0, 4).map((r) => `${r.symbol}:${r.count}`).join();
    check('profile start/stop: the busiest rows by label, the same counts as --profile', c.code === 0 && p.ok && p.data.total === rep.total && top(p.data.rows) === top(rep.rows) && p.data.rows[0].symbol === 'WAITFS',
      J({ mcp: p.data && top(p.data.rows), cli: top(rep.rows) }));
    const again = await tb.call('profile', Object.assign({ stop: true }, D)), both = await tb.call('profile', Object.assign({ start: 'cycles', stop: true }, D));
    // with no labels: the same report on both (profileReport), the same sentence, each naming its own way to labels
    const cn = cli(['-m', 'coco', '--load', path.join(TMP, 'fc.bin'), '--profile', path.join(TMP, 'pn.json'), '--frames', '20', '--profile-stop']);
    const repn = JSON.parse(fs.readFileSync(path.join(TMP, 'pn.json'), 'utf8'));
    const tbn = await booted();
    await tbn.call('load', Object.assign({ path: 'fc.bin' }, D));
    await tbn.call('profile', Object.assign({ start: 'cycles' }, D));
    await tbn.call('run_frames', Object.assign({ frames: 20 }, D));
    const pn = await tbn.call('profile', Object.assign({ stop: true }, D));
    const said = (t, how) => t === `none: the rows are 256-byte pages, not routines; ${how} names them. The totals are right either way.`;
    check('profile with no labels: labels on both, the same sentence (--symbols FILE on the command line, load_symbols here), the same counts and note',
      cn.code === 0 && pn.ok && said(repn.labels, '--symbols FILE (or --asm)') && said(pn.data.labels, 'assemble_and_load or load_symbols') && step(cn, 'profile-stop').labels === repn.labels
      && pn.data.total === repn.total && top(pn.data.rows) === top(repn.rows) && pn.data.note === repn.note && !('labels' in rep) && !('labels' in p.data), J([repn.labels, pn.data && pn.data.labels]));
    check('profile stop with none under way, or start and stop together: bad-argument', !again.ok && /no profile under way/.test(again.error.detail) && !both.ok && both.error.code === 'bad-argument', J([again.error, both.error]));
  }

  // ---------------- the programs CLOADM brings, by their card's path (Session.runProgram) ----------------
  {
    const refused = async (model, options, program) => {
      const c = cli(['-m', model, ...Object.entries(options).flatMap(([k, v]) => ['-o', `${k}=${v}`]), '--load', program]);
      const t = LT.createLocalToolbox(Object.assign(host([]), { program: (f) => new Uint8Array(fs.readFileSync(path.join(ROOT, f))) }));
      const id = (await t.call('boot', { model, options, roms: false })).data.machine.machine_id;
      const r = await t.call('load', { machine_id: id, path: program });
      return { c, r, same: c.code === 3 && c.json.error.code === 'rejected' && !r.ok && r.error.code === 'rejected' && c.json.error.message === `--load: ${r.error.detail}` };
    };
    const demo = await refused('mc10', {}, 'examples/demo.json'), game = await refused('coco', { ram: 16 }, 'examples/2048.json');
    check('a program the machine cannot run: --load and load of its card refuse it alike, rejected, the same words (the demo on the MC-10, 2048 on a 16K CoCo)',
      demo.same && demo.r.error.detail === 'Colour demo has no version for the MC-10.' && game.same && /2048 needs 32K RAM or more/.test(game.r.error.detail), J([demo.c.json && demo.c.json.error, demo.r.error, game.c.json && game.c.json.error, game.r.error]));
    const c = cli(['-m', 'coco', '--load', 'examples/2048.json', '--frames', '30', '--screen']);
    const t = LT.createLocalToolbox(Object.assign(host([]), { program: (f) => new Uint8Array(fs.readFileSync(path.join(ROOT, f))) }));
    await t.call('boot', { model: 'coco', roms: false });
    const r = await t.call('load', Object.assign({ path: 'examples/2048.json' }, D));
    await t.call('run_frames', Object.assign({ frames: 30 }, D));
    const text = (await t.call('screen_text', D)).data.machine_output.lines;
    check('--load examples/2048.json and load of it: the same message, the same screen 30 frames later', c.code === 0 && r.ok && step(c, 'load').message === r.data.message && J(step(c, 'screen').lines) === J(text), J([step(c, 'load'), r.data || r.error]));
  }

  // ---------------- load_symbols ----------------
  {
    fs.writeFileSync(path.join(TMP, 'f.map'), 'START $3000\nTICK $3043\nNOKEY $3069\n');
    const asm = Emu.assemble(SOURCE, '6809');
    fs.writeFileSync(path.join(TMP, 'f.bin'), Emu.toBinary(asm, { format: 'decb' }));
    const tb = await booted();
    await tb.call('load', Object.assign({ path: 'f.bin' }, D));
    const ls = await tb.call('load_symbols', Object.assign({ path: 'f.map' }, D));
    const until = await tb.call('run_frames', Object.assign({ until: { pc: 'nokey' }, frames: 60 }, D));
    const c = cli(['-m', 'coco', '--load', path.join(TMP, 'f.bin'), '--symbols', path.join(TMP, 'f.map'), '--wait-for', 'pc:nokey', '--registers']);
    check('load_symbols: the labels a map gives, reached by until.pc (any case), as --symbols', ls.ok && ls.data.count === 3 && until.ok && until.data.status === 'met' && until.data.machine.pc === 0x3069
      && step(c, 'registers').registers.pc === 0x3069, J([ls.data, until.data && until.data.status]));
    fs.writeFileSync(path.join(TMP, 'bad.map'), 'this is not a map\n');
    const bad = await tb.call('load_symbols', Object.assign({ path: 'bad.map' }, D));
    const badc = cli(['-m', 'coco', '--symbols', path.join(TMP, 'bad.map')]);
    // (one reader, Session.loadSymbols: the same words after the file's name)
    const why = (t) => String(t).replace(/^.*bad\.map: /, '');
    check('load_symbols and --symbols with a file that is not a map: bad-media and exit 3, the same words naming the line', !bad.ok && bad.error.code === 'bad-media' && /bad\.map: /.test(bad.error.detail)
      && badc.code === 3 && /bad\.map: /.test(badc.json.error.message) && why(badc.json.error.message) === why(bad.error.detail), J([bad.error, badc.json && badc.json.error]));
    // disassemble names them as --disasm does (one function: the page's disassembleTool reads the session's labels)
    const dm = await tb.call('disassemble', Object.assign({ address: '$3040', count: 12 }, D));
    const dc = cli(['-m', 'coco', '--load', path.join(TMP, 'f.bin'), '--symbols', path.join(TMP, 'f.map'), '--disasm', '0x3040:12']);
    const ins = dm.ok ? dm.data.machine_output.instructions : [];
    check('disassemble names labels as --disasm does: label on TICK, targetLabel where an operand points at one', ins.some((i) => i.label === 'TICK') && ins.some((i) => i.targetLabel === 'NOKEY')
      && J(ins) === J(step(dc, 'disasm').instructions), J([ins.filter((i) => i.label || i.targetLabel), step(dc, 'disasm') && step(dc, 'disasm').instructions.filter((i) => i.label || i.targetLabel)]));
  }

  // ---------------- step N: one stepper (Debugger.stepN) ----------------
  {
    // three instructions, a jump out of $3000-$30FF, and CWAI with interrupts masked (stepping goes on through the wait)
    const src = ' ORG $3000\nGO ORCC #$50\n LDA #1\n LDB #2\n JMP $3100\n ORG $3100\nOUT CWAI #$FF\n END GO\n';
    fs.writeFileSync(path.join(TMP, 'st.asm'), src);
    const viaCli = (extra) => { const r = cli(['-m', 'coco', '--asm', path.join(TMP, 'st.asm'), ...extra, '--step', '10']); return step(r, 'step'); };
    const viaMcp = async (conds) => {
      const tb = await booted();
      await tb.call('assemble_and_run', Object.assign({ source: src }, D));
      if (conds) await tb.call('set_stop_conditions', Object.assign(conds, D));
      return (await tb.call('step', Object.assign({ count: 10 }, D))).data;
    };
    const ch = viaCli([]), mh = await viaMcp(null);
    check('step 10 through a jump and a CWAI: the same instructions, cycles and registers on both', ch && mh && ch.stopped === mh.stopped
      && ch.instructions === mh.instructions && ch.cycles === mh.cycles && J(ch.registers) === J(mh.registers), J([ch, mh]));
    const co = viaCli(['--stop-on', 'pc-outside:0x3000-0x30FF']), mo = await viaMcp({ pc_outside: { start: '$3000', end: '$30FF' } });
    check('step with pc_outside: both stop before the first instruction outside, after the same 4', co && mo && co.instructions === 4 && mo.instructions === 4 && co.stop.kind === 'pc-outside' && mo.stop.kind === 'pc-outside'
      && J(co.registers) === J(mo.registers), J([co, mo]));
  }

  // ---------------- the trace: up to 1024 ----------------
  {
    const tb = await booted();
    await tb.call('assemble_and_load', Object.assign({ source: SOURCE }, D));
    await tb.call('run', Object.assign({ target: '$3000' }, D));
    const set = await tb.call('set_stop_conditions', Object.assign({ trace: 1024 }, D));
    await tb.call('run_frames', Object.assign({ frames: 3 }, D));
    const t = await tb.call('trace', Object.assign({ count: 1024 }, D)), t64 = await tb.call('trace', D);
    const c = cli(['-m', 'coco', '--asm', FRAMECOUNT, '--trace-ring', '1024', '--stop-on', 's-below:0', '--frames', '3']);
    check('set_stop_conditions trace: 1024 keeps 1024 instructions; trace gives them (64 by default), as --trace-ring 1024 keeps', set.ok && set.data.trace === 1024 && t.ok && t.data.instructions.length === 1024 && t.data.kept === 1024
      && t64.data.instructions.length === 64 && J(t64.data.instructions) === J(t.data.instructions.slice(-64)) && c.code === 0, J([set.data, t.data && t.data.instructions.length, t64.data && t64.data.instructions.length]));
    const ten = await tb.call('set_stop_conditions', Object.assign({ trace: 10 }, D));
    await tb.call('run_frames', Object.assign({ frames: 1 }, D));
    const t10 = await tb.call('trace', D);
    check('trace: 10 keeps exactly 10, so trace gives 10 though it asks 64 by default', ten.ok && ten.data.trace === 10 && t10.ok && t10.data.kept === 10 && t10.data.instructions.length === 10, J([ten.data, t10.data && t10.data.kept]));
    const off = await tb.call('set_stop_conditions', Object.assign({ trace: 0 }, D)), over = await tb.call('trace', Object.assign({ count: 1025 }, D));
    // a smaller size with the log already full: trace read straight after (nothing ran since) gives the new size
    const t2 = await booted();
    await t2.call('assemble_and_load', Object.assign({ source: SOURCE }, D));
    await t2.call('run', Object.assign({ target: '$3000' }, D));
    await t2.call('set_stop_conditions', Object.assign({ trace: 64 }, D));
    await t2.call('run_frames', Object.assign({ frames: 1 }, D));
    const full = await t2.call('trace', D);
    await t2.call('set_stop_conditions', Object.assign({ trace: 5 }, D));
    const five = await t2.call('trace', D);
    check('trace: 5 on a full 64-entry log, then trace at once (nothing run since): 5 entries, the last 5 of the 64, kept 5',
      full.ok && full.data.instructions.length === 64 && five.ok && five.data.kept === 5 && five.data.instructions.length === 5 && J(five.data.instructions) === J(full.data.instructions.slice(-5)),
      J([full.data && full.data.instructions.length, five.data && five.data.instructions.length]));
    check('trace 0 stops it; a count over 1024 is bad-argument', off.ok && off.data.trace === 0 && !over.ok && over.error.code === 'bad-argument', J([off.data, over.error]));
  }

  // ---------------- boot fast_cas, with stand-in ROMs ----------------
  {
    const OURS = new Uint8Array(fs.readFileSync(path.join(ROOT, 'examples/liza.bin')));
    const standIn = (size, seed) => Uint8Array.from({ length: size }, (_, i) => OURS[(i * 5 + seed) % OURS.length] ^ (i >> 8) & 0xFF);
    const roms = Emu.profiles.coco.roms.filter((r) => r.required).map((r, k) => ({ name: r.files[0], bytes: standIn(r.size || 0x2000, 7 + k * 13) }));
    const asm = Emu.assemble(SOURCE, '6809');
    fs.writeFileSync(path.join(TMP, 'f.cas'), Emu.buildCas([{ name: 'FRAMES', type: 'binary', data: asm.segments[0].data, load: 0x3000, exec: 0x3000 }]));
    const slow = await booted({ roms: true }, roms), fast = await booted({ roms: true, fast_cas: true }, roms);
    const ls = await slow.call('load', Object.assign({ path: 'f.cas' }, D)), lf = await fast.call('load', Object.assign({ path: 'f.cas' }, D));
    check('boot fast_cas: a .cas program goes into memory directly (as --fast-cas); without it, through BASIC\'s CLOAD', ls.ok && lf.ok && /CLOAD/.test(ls.data.message) && !/CLOAD/.test(lf.data.message) && /loaded and started/.test(lf.data.message),
      J([ls.data && ls.data.message, lf.data && lf.data.message, ls.error, lf.error]));
  }

  // ---------------- not in the side panel ----------------
  {
    const panel = await import(path.join(ROOT, 'connector/view/tools.js'));
    const build = await import(path.join(ROOT, 'connector/build.js'));
    const offered = build.panelTools();
    // every tool the panel leaves out lives in js/mcp/local-tools.js only: the toolbox the panel folds has none of them
    // (so its view carries none of their code), the local server's has all, each where the list had it when they were
    // one file (a local tool right after the toolbox tool it follows)
    const T = require('../js/mcp/tools.js');
    const own = T.createToolbox(host()).tools().map((t) => t.name), local = LT.createLocalToolbox(host()).tools().map((t) => t.name);
    check('the tools the panel leaves out are local-tools.js\'s only, listed where they were', panel.LEFT_OUT.every((n) => !own.includes(n) && local.includes(n))
      && local.indexOf('close_machine') === local.indexOf('switch_machine') + 1 && local.indexOf('poke_words') === local.indexOf('run') + 1
      && local.slice(local.indexOf('registers') + 1, local.indexOf('registers') + 5).join() === 'set_watchpoints,set_stop_conditions,trace,memory_diff'
      && local.indexOf('screen_pixels') === local.indexOf('screenshot') + 1 && local.slice(local.indexOf('load') + 1, local.indexOf('load') + 9).join() === 'insert_tape,insert_disk,new_disk,write_protect,eject_disk,save_disk,save_snapshot,restore_snapshot',
    J({ own, local }));
    check('the side panel lists none of them, nor boot\'s fast_cas',['set_registers', 'profile', 'printout', 'load_symbols'].every((n) => !offered.some((t) => t.name === n) && panel.LEFT_OUT.includes(n))
      && !('fast_cas' in offered.find((t) => t.name === 'boot').inputSchema.properties));
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  process.exitCode = fail ? 1 : 0;
  console.log(fail ? `\n${fail} FAILED` : '\nall mcp-parity checks passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
