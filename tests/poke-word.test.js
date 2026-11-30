// 16-bit pokes: the CLI's --poke-word and the MCP tool poke_words write each value high byte first (big-endian, as
// the 6809 and 6803 store a word: the 6809 data sheet's LDD/STD, the 6803's LDD/STD, put A, the high byte, at the lower
// address). Checked against bytes read back with peek, and against the CPU itself: LDD of the poked word must load
// the value. A word into ROM does not land (the result says so), a word past $FFFF or over 65535 is refused. Mutants
// that write the low byte first must fail, in the CLI and in the MCP tool.
// Run: node tests/poke-word.test.js
const fs = require('fs'), os = require('os'), path = require('path'), url = require('url');
const { spawnSync } = require('child_process');
const Emu = require('./load')();
const { mutantCli, mutantModule } = require('./mutant-copy.js');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-pokeword-'));
const run = (cli, args, machine = 'dragon64') => {
  const r = spawnSync(process.execPath, [cli, '--json', '--machine', machine, ...args], { encoding: 'utf8' });
  let json = null; try { json = JSON.parse(r.stdout); } catch (e) { json = { unparsable: r.stdout + r.stderr }; }
  return { code: r.status, json };
};
// a program that loads D from $3100 and stores it, swapped into bytes the test reads: A (high) at $3110, B at $3111
const LDD = { '6809': ' ORG $3000\nGO LDD $3100\n STA $3110\n STB $3111\nH BRA H\n END GO\n', '6803': ' ORG $5000\nGO LDD $5100\n STAA $5110\n STAB $5111\nH BRA H\n END GO\n' };
function cliChecks(cli) {
  const bad = [];
  for (const [machine, cpu, at] of [['dragon64', '6809', 0x3100], ['mc10', '6803', 0x5100]]) {
    const src = path.join(TMP, `ldd-${cpu}.asm`);
    fs.writeFileSync(src, LDD[cpu]);
    const r = run(cli, ['--asm', src, '--frames', '1', '--poke-word', `0x${at.toString(16)}=0x1234,513`, '--peek', `0x${at.toString(16)}:4`, '--set-registers', `pc=0x${(at - 0x100).toString(16)}`, '--step', '3', '--peek', `0x${(at + 0x10).toString(16)}:2`], machine);
    const st = (r.json.steps || []).filter((s) => s.step === 'peek'), pw = (r.json.steps || []).find((s) => s.step === 'poke-word');
    if (!(r.code === 0 && pw && JSON.stringify(pw.words) === '[4660,513]' && JSON.stringify(pw.bytes) === '[18,52,2,1]' && pw.landed === 4)) bad.push(`${machine}: the step's result ${JSON.stringify(pw || r.json.error)}`);
    if (!(st[0] && JSON.stringify(st[0].bytes) === '[18,52,2,1]')) bad.push(`${machine}: peek after poke-word ${JSON.stringify(st[0])}`);
    // the CPU agrees: LDD loads $1234 (A = $12, B = $34)
    if (!(st[1] && JSON.stringify(st[1].bytes) === '[18,52]')) bad.push(`${machine}: LDD of the poked word gave ${JSON.stringify(st[1])}`);
  }
  return bad;
}
const real = cliChecks(path.join(ROOT, 'cli', 'cloadm.js'));
check('--poke-word writes each word high byte first (6809 and 6803): peek reads $12 $34 $02 $01 for 0x1234,513, and LDD loads $1234', !real.length, real.join('\n'));
{
  const cli = path.join(ROOT, 'cli', 'cloadm.js');
  const rom = run(cli, ['--poke-word', '0x8000=0xBEEF', '--peek', '0x8000:2']);
  const pw = rom.json.steps && rom.json.steps.find((s) => s.step === 'poke-word');
  check('--poke-word into ROM: nothing lands, and the result says so (landed 0)', rom.code === 0 && pw && pw.landed === 0, JSON.stringify(pw));
  const past = run(cli, ['--poke-word', '0xFFFF=1']), big = run(cli, ['--poke-word', '0x3000=65536']), bare = run(cli, ['--poke-word', '0x3000']);
  check('--poke-word past $FFFF, over 65535, or with no value: exit 2, bad-argument', [past, big, bare].every((r) => r.code === 2 && r.json.error.code === 'bad-argument'),
    [past, big, bare].map((r) => r.json.error && r.json.error.message).join(' | '));
  const mutant = mutantCli(TMP, 'words.flatMap((w) => [w >> 8, w & 0xFF])', 'words.flatMap((w) => [w & 0xFF, w >> 8])');
  check('mutant (low byte first) is in the CLI', !!mutant);
  if (mutant) check('mutant: the CLI writing the low byte first fails these checks', cliChecks(mutant).length > 0);
}
// ---------------- MCP poke_words ----------------
async function mcpChecks(modFile) {
  const T = await import(url.pathToFileURL(modFile).href), bad = [];
  const own = new Emu.Session({ welcomeMenu: false });
  own.switchMachine('dragon64', {}, { menu: false });
  own.runFrames(2);
  const tb = T.createLocalToolbox({ roms: () => [], png: () => new Uint8Array(0), program: () => null, now: () => 0, date: () => new Date(0), yield: () => new Promise(setImmediate) }, { session: own });
  const r = await tb.call('poke_words', { machine_id: 'm1', address: '0x3100', words: [0x1234, 513] });
  const bytes = [0, 1, 2, 3].map((i) => own.readByte(0x3100 + i));
  if (!(r.ok && JSON.stringify(bytes) === '[18,52,2,1]' && r.data.written === 4 && r.data.length === 4 && JSON.stringify(r.data.words) === '[4660,513]' && JSON.stringify(r.data.bytes) === '[18,52,2,1]')) bad.push(`poke_words: ${JSON.stringify([r, bytes])}`);
  return { bad, tb };
}
(async () => {
  const { bad, tb } = await mcpChecks(path.join(ROOT, 'js', 'mcp', 'local-tools.js'));
  check('MCP poke_words: 0x1234 and 513 at $3100 are $12 $34 $02 $01 in memory, through poke (written 4), with words and bytes', !bad.length, bad.join('\n'));
  const big = await tb.call('poke_words', { machine_id: 'm1', address: 0x3000, words: [65536] });
  const empty = await tb.call('poke_words', { machine_id: 'm1', address: 0x3000, words: [] });
  const past = await tb.call('poke_words', { machine_id: 'm1', address: 0xFFFF, words: [1] });
  const rom = await tb.call('poke_words', { machine_id: 'm1', address: 0x8000, words: [0xBEEF] });
  check('MCP poke_words: over 65535 or none is bad-argument; past $FFFF is the page poke\'s past-end; into ROM its not-ram',
    !big.ok && big.error.code === 'bad-argument' && !empty.ok && empty.error.code === 'bad-argument' && !past.ok && past.error.code === 'past-end' && !rom.ok && rom.error.code === 'not-ram',
    JSON.stringify([big.error, empty.error, past.error, rom.error]));
  const mutant = mutantModule(TMP, 'js/mcp/local-tools.js', 'bytes = words.flatMap((w) => [w >> 8, w & 0xFF])', 'bytes = words.flatMap((w) => [w & 0xFF, w >> 8])');
  check('mutant (low byte first) is in local-tools.js', !!mutant);
  if (mutant) check('mutant: poke_words writing the low byte first fails', (await mcpChecks(mutant)).bad.length > 0);
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fail ? `${fail} FAILED` : `${n}/${n} poke-word checks passed`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log(`FAIL ${e.stack}`); process.exitCode = 1; });
