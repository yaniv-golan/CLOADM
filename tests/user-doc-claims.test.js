// The user-facing feature lists (README.md, docs/using.md) claim only what a user can reach. The CoCo Max Hi-Res input
// module (js/machines/cocomax.js) can be inserted only from the Node API (`insertCartridge(new Emu.CocoMax())`) or by a
// snapshot that holds one: no page control, CLI step or MCP tool inserts it. So the user docs must not list it, until one
// of those surfaces can (then this test says to document it). The CoCo Max 3 Hi-Res joystick interface (the `hires`
// option) is a different thing and stays.
// Run: node tests/user-doc-claims.test.js
const fs = require('fs'), path = require('path');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const files = (dir) => fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.js')).map((f) => `${dir}/${f}`);

// the user surfaces: the page (js/ui, js/session.js), the CLI (cli/) and the MCP tools (js/mcp)
const surfaces = [...files('js/ui'), 'js/session.js', ...files('cli'), ...files('js/mcp')];
const inserts = surfaces.filter((f) => /new\s+(?:Emu\.)?CocoMax\b|CocoMax\s*\(/.test(read(f)));
// "CoCo Max" not followed by " 3" (the Hi-Res interface): the module
const MODULE = /CoCo Max(?!\s*3)/i;
const claims = ['README.md', 'docs/using.md'].filter((f) => MODULE.test(read(f)));
if (inserts.length) {
  check('the CoCo Max module can be inserted from a user surface: list it in README.md or docs/using.md', claims.length > 0, inserts.join(', '));
} else {
  check('no page control, CLI step or MCP tool inserts the CoCo Max module...', inserts.length === 0);
  check('...so README.md and docs/using.md do not claim it', claims.length === 0,
    claims.map((f) => `${f}: "${read(f).split('\n').find((l) => MODULE.test(l)).match(/.{0,40}CoCo Max(?!\s*3).{0,30}/i)[0]}"`).join('; '));
}
// the Hi-Res interfaces themselves are still listed (this test must not push them out by accident)
check('docs/using.md still lists the Tandy and CoCo Max 3 Hi-Res interfaces', /the Tandy and CoCo Max 3 Hi-Res interfaces/.test(read('docs/using.md')));
// and the module still exists for the Node API, so the claim was removed for the right reason
check('the module is still in the Node API (Emu.CocoMax)', typeof require('./load')().CocoMax === 'function');

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
