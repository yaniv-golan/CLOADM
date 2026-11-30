// The success paths that had only failure tests: what each of these does when it works, checked by what it does to the
// machine and not only by its message.
//  * the MCP tool insert_disk: a disk in drive 0 and one in drive 1, each read back by a guest that drives the disk
//    controller itself (docs/examples/diskread.asm), sector by sector against the pattern the disks were built with;
//  * the MCP tool set_stop_conditions with trace: true and nothing else set: the trace records, run_frames is not
//    stopped by it, and trace: false stops the recording;
//  * --fast-cas: with a ROM that boots, a .cas program goes straight into memory and runs (without it, the same tape
//    is loaded through BASIC's CLOADM, and does not run here);
//  * --cart: the cartridge's code runs from $C000; --tape: the tape is in the deck, untouched, and nothing is loaded;
//  * --assemble --cpu 7000: TMS7000 machine code, the bytes checked against the TMS7000 Family Data Manual's opcodes.
// Only this project's own code and firmware (tools/selftest/ok-rom.js is the ROM that boots). Run: node tests/success-paths.test.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn, spawnSync } = require('child_process');
const Emu = require('./load')();
const { okRom } = require('../tools/selftest/ok-rom.js');
require('./home.js').isolateHome('success-paths');   // the server must not read the person's own CLOADM settings (tests/home.js)

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const J = JSON.stringify;
const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'cli', 'cloadm.js');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-success-'));
const tmp = (...p) => path.join(TMP, ...p);
const cli = (args) => { const r = spawnSync(process.execPath, [CLI, '--json', ...args], { cwd: TMP, encoding: 'utf8' }); let json = null; try { json = JSON.parse(r.stdout); } catch (e) { /* below */ } return { code: r.status, json, err: r.stderr }; };
const stepOf = (json, name) => json && json.steps.find((s) => s.step === name);

// the MCP tools over --serve's JSON lines: call(tool, args) -> { ok, result | error }
function serve(args) {
  const p = spawn(process.execPath, [CLI, '--serve', ...args], { cwd: TMP, stdio: ['pipe', 'pipe', 'pipe'] });
  const pending = new Map();
  let buf = '', id = 0, stderr = '';
  p.stderr.on('data', (d) => { stderr += d; });
  p.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      const msg = JSON.parse(line);
      if (pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    }
  });
  p.on('close', () => { for (const r of pending.values()) r({ ok: false, error: { code: 'server-exited', detail: stderr.slice(-300) } }); pending.clear(); });
  return {
    call: (tool, a = {}) => new Promise((resolve) => { const k = ++id; pending.set(k, resolve); p.stdin.write(J({ id: k, tool, arguments: a }) + '\n'); }),
    close: () => p.stdin.end(),
  };
}

(async () => {
  // ---------------- MCP insert_disk: drive 0 and drive 1, read back by the guest ----------------
  {
    fs.mkdirSync(tmp('media'));
    // two VDKs whose every byte says where it is: (track, sector, offset) and the disk's own number
    const disk = (which) => {
      const vdk = Emu.blankDisk('vdk', 40, 1), g = Emu.diskGeometry(vdk, 'vdk');
      for (let t = 0; t < g.tracks; t++) for (let k = 0; k < g.sectors; k++) for (let i = 0; i < g.sectorSize; i++) {
        vdk[g.headerSize + (t * g.sectors + k) * g.sectorSize + i] = (which * 0x40 + t * 7 + (k + g.firstSector) * 13 + i) & 0xFF;
      }
      return vdk;
    };
    const want = (which, t, s) => Array.from({ length: 256 }, (_, i) => (which * 0x40 + t * 7 + s * 13 + i) & 0xFF);
    fs.writeFileSync(tmp('media', 'zero.vdk'), disk(0));
    fs.writeFileSync(tmp('media', 'one.vdk'), disk(1));
    // the guest reads track 0 sector 1 and track 2 sector 5 of drive 0; for drive 1, its control byte selects drive 1
    const guest = fs.readFileSync(path.join(ROOT, 'docs/examples/diskread.asm'), 'utf8');
    const drive1 = guest.replace(/LDA\s+#\$04(\s+; drive 0)/, 'LDA     #$05$1');
    const s = serve(['--media-root', tmp('media')]);
    const M = { machine_id: (await s.call('boot', { model: 'dragon64' })).result.machine.machine_id };
    const read = async (source) => {
      // the done byte, the statuses and both buffers cleared first, so what is there afterwards is this read's
      await s.call('poke', Object.assign({ address: 0x3100, bytes: Array(8).fill(0) }, M));
      for (const a of [0x3200, 0x3300]) await s.call('poke', Object.assign({ address: a, bytes: Array(256).fill(0) }, M));
      await s.call('assemble_and_load', Object.assign({ source }, M));
      await s.call('run', Object.assign({ target: 0x3000 }, M));
      const done = await s.call('run_frames', Object.assign({ frames: 600, until: { address: 0x3100, value: 0xA5 } }, M));
      const bytes = async (a) => (await s.call('peek', Object.assign({ address: a, length: 256 }, M))).result;
      return { status: done.result && done.result.status, one: await bytes(0x3200), two: await bytes(0x3300) };
    };
    const hexOf = (r) => r.machine_output.hex.join(' ').replace(/\$[0-9A-F]{4}:/g, '').trim().split(/\s+/).map((h) => parseInt(h, 16));
    // Plugging in the controller switches the machine off and on, and that restart takes effect on the next frame: a
    // program loaded and started before any frame has run is restarted away (an open issue of insert_disk's, outside
    // what this test is for), so each insertion is followed by a frame before the guest is loaded, as docs/mcp.md's
    // insert_disk row tells agents to do.
    const settle = () => s.call('run_frames', Object.assign({ frames: 1 }, M));
    const ins0 = await s.call('insert_disk', Object.assign({ path: 'zero.vdk' }, M));
    await settle();
    check('insert_disk zero.vdk: in drive 0 (the default), on the disk controller alone (no DOS ROM)', ins0.ok && ins0.result.inserted === 'zero.vdk' && ins0.result.drive === 0
      && /zero\.vdk is in drive 0/.test(ins0.result.message), J(ins0));
    const r0 = await read(guest);
    check('...and the guest reads drive 0: track 0 sector 1 and track 2 sector 5, every byte the disk\'s', r0.status === 'met'
      && J(hexOf(r0.one)) === J(want(0, 0, 1)) && J(hexOf(r0.two)) === J(want(0, 2, 5)), J([r0.status, hexOf(r0.one).slice(0, 4), hexOf(r0.two).slice(0, 4)]));
    const ins1 = await s.call('insert_disk', Object.assign({ path: 'one.vdk', drive: 1 }, M));
    await settle();
    check('insert_disk one.vdk drive 1: in drive 1', ins1.ok && ins1.result.drive === 1 && /one\.vdk is in drive 1/.test(ins1.result.message), J(ins1));
    const r1 = await read(drive1);
    check('...and the guest selecting drive 1 reads one.vdk, not zero.vdk', drive1 !== guest && r1.status === 'met'
      && J(hexOf(r1.one)) === J(want(1, 0, 1)) && J(hexOf(r1.two)) === J(want(1, 2, 5)), J([r1.status, hexOf(r1.one).slice(0, 4)]));
    const r0again = await read(guest);
    check('...and drive 0 still holds zero.vdk', J(hexOf(r0again.one)) === J(want(0, 0, 1)), J(hexOf(r0again.one).slice(0, 4)));

    // ---------------- MCP set_stop_conditions trace: true ----------------
    const LOOP = '        ORG     $3000\nSTART   LDA     #1\nLOOP    INCA\n        STA     $3100\n        BRA     LOOP\n';
    const T = { machine_id: (await s.call('boot', { model: 'coco' })).result.machine.machine_id };
    const sy = (await s.call('assemble_and_load', Object.assign({ source: LOOP }, T))).result.symbols;
    await s.call('run', Object.assign({ target: 0x3000 }, T));
    await s.call('run_frames', Object.assign({ frames: 1 }, T));
    const before = await s.call('trace', Object.assign({ count: 8 }, T));
    check('with nothing set the trace does not record', before.ok && before.result.recording === false && before.result.instructions.length === 0, J(before.result));
    const on = await s.call('set_stop_conditions', Object.assign({ trace: true }, T));
    check('set_stop_conditions trace: true: returns trace true and no condition', on.ok && J(on.result) === J({ pc_outside: null, s_below: null, illegal_opcode: false, trace: true }), J(on));
    const ran = await s.call('run_frames', Object.assign({ frames: 2 }, T));
    const tr = await s.call('trace', Object.assign({ count: 6 }, T));
    const loop = new Set([sy.LOOP, sy.LOOP + 1, sy.LOOP + 4].map((a) => `$${a.toString(16).toUpperCase().padStart(4, '0')}`));
    check('...the machine runs (trace stops nothing), and the trace holds the last 6 instructions, all in the loop, recording',
      ran.ok && ran.result.status === 'done' && tr.ok && tr.result.recording === true && tr.result.instructions.length === 6 && tr.result.instructions.every((x) => loop.has(x.pc)),
      J([ran.result && ran.result.status, tr.result]));
    const off = await s.call('set_stop_conditions', Object.assign({ trace: false }, T));
    const tr2 = await s.call('trace', Object.assign({ count: 6 }, T));
    check('set_stop_conditions trace: false: recording stops', off.ok && off.result.trace === false && tr2.result.recording === false, J([off.result, tr2.result]));
    s.close();
  }

  // ---------------- the CLI: --fast-cas, --cart, --tape, --assemble --cpu 7000 ----------------
  const prog = Emu.assemble('        ORG     $3000\nSTART   LDA     #$5A\n        STA     $3100\nL       BRA     L\n        END     START\n', '6809');
  const cas = Emu.buildCas([{ name: 'PROG', type: 'binary', load: 0x3000, exec: 0x3000, data: Array.from(prog.segments[0].data) }], { family: 'coco' });
  fs.writeFileSync(tmp('prog.cas'), cas);
  fs.writeFileSync(tmp('bas12.rom'), okRom(Emu));
  {
    const fast = cli(['-m', 'coco', '--roms', tmp('bas12.rom'), '--fast-cas', '--load', tmp('prog.cas'), '--frames', '5', '--expect-mem', '0x3100=0x5A']);
    check('--fast-cas with a ROM that boots: the .cas program goes straight into memory and runs', fast.code === 0 && fast.json.machine.roms === true
      && /^PROG loaded and started\. \$3000.\$3006, started at \$3000$/.test(stepOf(fast.json, 'load').message), fast.err + J(fast.json && fast.json.steps));
    const slow = cli(['-m', 'coco', '--roms', tmp('bas12.rom'), '--load', tmp('prog.cas'), '--frames', '5', '--peek', '0x3100']);
    check('...without it the same tape is loaded through BASIC (CLOADM typed), and here nothing runs', slow.code === 0
      && /through BASIC \(CLOADM\)/.test(stepOf(slow.json, 'load').message) && stepOf(slow.json, 'peek').bytes[0] === 0, J(slow.json && slow.json.steps));
  }
  {
    const code = Emu.assemble('        ORG     $C000\nSTART   LDA     #$C7\n        STA     $3100\nL       BRA     L\n', '6809');
    const rom = new Uint8Array(0x2000).fill(0x12);
    rom.set(code.segments[0].data, 0);
    fs.writeFileSync(tmp('pak.ccc'), rom);
    const c = cli(['-m', 'coco', '--cart', tmp('pak.ccc'), '--frames', '5', '--expect-mem', '0x3100=0xC7', '--peek', '0xC000:3']);
    check('--cart: the cartridge is plugged in, mapped at $C000, and its code runs', c.code === 0 && /^pak\.ccc: Program Pak inserted, running at \$C000$/.test(stepOf(c.json, 'cart').message)
      && J(stepOf(c.json, 'peek').bytes) === J([0x86, 0xC7, 0xB7]), c.err + J(c.json && c.json.steps));
  }
  {
    const snap = tmp('tape.cloadm');
    const t = cli(['-m', 'coco', '--tape', tmp('prog.cas'), '--frames', '5', '--peek', '0x3100', '--save-snapshot', snap]);
    const st = t.code === 0 ? (await Emu.decodeSnapshot(fs.readFileSync(snap))).state.deck : null;
    check('--tape: the tape is in the deck, at its start with the motor off, and nothing is loaded', t.code === 0 && /^PROG is in the deck\./.test(stepOf(t.json, 'tape').message)
      && stepOf(t.json, 'peek').bytes[0] === 0 && st && st.tape && st.tape.name === 'prog.cas' && st.tape.idx === 0 && st.motor === false
      && J(Array.from(Buffer.from(st.tape.bytes.data || st.tape.bytes, typeof st.tape.bytes === 'string' ? 'base64' : undefined))) === J(Array.from(cas)), t.err + J(st && { name: st.tape && st.tape.name, idx: st.tape && st.tape.idx, motor: st.motor }));
  }
  {
    // TMS7000 Family Data Manual (SPND001B), Table 6-3: MOV %iop,A is $22 iop; NOP is $00; JMP is $E0 offset, the
    // offset counted from the address after it (START - $F005 = -5 = $FB)
    fs.writeFileSync(tmp('pic.asm'), '        ORG     $F000\nSTART   MOV     %$5A,A\n        NOP\n        JMP     START\n        END     START\n');
    const a = spawnSync(process.execPath, [CLI, '--assemble', tmp('pic.asm'), '--cpu', '7000', '--format', 'raw', '--out', tmp('pic.bin'), '--json'], { cwd: TMP, encoding: 'utf8' });
    let res = null;
    try { res = JSON.parse(a.stdout).assemble; } catch (e) { /* below */ }
    check('--assemble --cpu 7000 --format raw: TMS7000 code, the manual\'s bytes ($22 $5A, $00, $E0 $FB) at $F000', a.status === 0 && res && res.cpu === '7000' && res.load === 0xF000 && res.exec === 0xF000
      && J(Array.from(fs.readFileSync(tmp('pic.bin')))) === J([0x22, 0x5A, 0x00, 0xE0, 0xFB]), a.stdout + a.stderr);
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(`\n${n - fail}/${n} passed`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL', e.stack); process.exitCode = 1; });
