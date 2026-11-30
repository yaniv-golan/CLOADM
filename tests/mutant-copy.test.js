// tests/mutant-copy.test.js: the mutant helper must hand back a file that PARSES. A copy that does not parse dies
// of a SyntaxError, and a suite that counts any failure as "the mutant was caught" would pass while proving
// nothing - exactly what the quote bug in mutantCli did (it built require(".../js/emu.js') and every mutant CLI
// failed to load). The helper now parses each copy; this test pins both halves: the real mutation parses and runs,
// and the old quote splice makes the helper throw.
// Run: node tests/mutant-copy.test.js
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const { mutantCli, mutantModule } = require('./mutant-copy.js');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-mutantcopy-'));

// 1. A real mutant CLI parses and runs: its requires point at the repository with MATCHING quotes.
{
  const m = mutantCli(TMP, 'words.flatMap((w) => [w >> 8, w & 0xFF])', 'words.flatMap((w) => [w & 0xFF, w >> 8])');
  check('mutantCli writes its copy', !!m && fs.existsSync(m));
  const src = m && fs.readFileSync(m, 'utf8');
  // the old bug's signature: an opening double quote closed by a single one, or the reverse
  const mismatched = src && /require\(\s*"[^"']*'\s*\)|require\(\s*'[^"']*"\s*\)/.test(src);
  check('the copy\'s requires use matching quotes', !!src && !mismatched, mismatched ? (src.match(/require\([^\n]*/) || [''])[0] : '');
  const r = cp.spawnSync(process.execPath, ['--check', m], { encoding: 'utf8' });
  check('the copy parses (node --check)', r.status === 0, (r.stderr || '').split('\n')[0]);
}

// 2. A module mutant parses too (its imports are rewritten to file URLs, which vm.Script cannot parse).
{
  const m = mutantModule(TMP, 'js/mcp/local-tools.js', 'bytes = words.flatMap((w) => [w >> 8, w & 0xFF])', 'bytes = words.flatMap((w) => [w & 0xFF, w >> 8])');
  check('mutantModule writes its copy', !!m && fs.existsSync(m));
  const r = m ? cp.spawnSync(process.execPath, ['--check', m], { encoding: 'utf8' }) : { status: 1 };
  check('the module copy parses (node --check)', r.status === 0);
}

// 3. A mutation that does not parse makes the helper THROW, rather than handing back a file that dies with a
//    SyntaxError (which a suite would read as "caught").
{
  let threw = null;
  try { mutantCli(TMP, 'const fs = require(\'fs\');', 'const fs = require(\'fs\';'); } catch (e) { threw = e; }
  check('a mutation that does not parse throws, and names the reason', !!threw && /does not parse/.test(threw.message),
    threw ? threw.message.slice(0, 120) : 'it returned a file');
}

fs.rmSync(TMP, { recursive: true, force: true });
console.log(fail ? `${fail} FAILED` : `${n}/${n} mutant-copy checks passed`);
process.exitCode = fail ? 1 : 0;
