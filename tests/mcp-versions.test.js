// The MCP protocol revisions CLOADM's two servers speak come from one list, js/mcp/protocol.js: the stdio server
// (cli/mcp.js) and the remote connector (connector/worker/src/server.js). This fails if they diverge:
//  * the lists hold the revisions both servers accepted when the list was made one (no behaviour change): stateless
//    2026-07-28; handshake 2025-11-25, 2025-06-18, 2025-03-26, and 2024-11-05 on stdio only (it predates Streamable
//    HTTP, the connector's transport);
//  * each server's server/discover answers exactly its list, and the connector's handshake revisions are the stdio
//    server's from 2025-03-26 on;
//  * each server's initialize takes every handshake revision of its list, and answers its newest for any other;
//  * neither server's source writes a revision list of its own (a date-string array), so one can't drift back in.
// Run: node tests/mcp-versions.test.js
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

let fail = 0, n = 0;
process.exitCode = 1;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const J = JSON.stringify;
const ROOT = path.join(__dirname, '..');
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-mcpv-')));
const ENV = Object.assign({}, process.env, { HOME: TMP, APPDATA: path.join(TMP, 'AppData') });
const P = 'io.modelcontextprotocol/';
const metaOf = (v) => ({ [`${P}protocolVersion`]: v, [`${P}clientInfo`]: { name: 'mcp-versions.test', version: '1' }, [`${P}clientCapabilities`]: {} });
let child = null;

// the stdio server: one request, one reply
function stdio() {
  child = spawn(process.execPath, [path.join(ROOT, 'cli', 'cloadm.js'), '--mcp', '--no-skills'], { cwd: ROOT, env: ENV, stdio: ['pipe', 'pipe', 'pipe'] });
  const waiters = new Map();
  let buf = '', id = 0;
  child.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) { const msg = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); const w = waiters.get(msg.id); if (w) { waiters.delete(msg.id); w(msg); } }
  });
  return (method, params) => new Promise((resolve, reject) => {
    const rid = ++id;
    waiters.set(rid, resolve);
    child.stdin.write(J({ jsonrpc: '2.0', id: rid, method, params }) + '\n');
    setTimeout(() => { if (waiters.delete(rid)) reject(new Error(`no reply to ${method}`)); }, 30000).unref();
  });
}

(async () => {
  const V = await imp('js/mcp/protocol.js');
  check('the lists: stateless 2026-07-28; handshake 2025-11-25, 2025-06-18, 2025-03-26, 2024-11-05; over HTTP from 2025-03-26',
    J(V.MODERN_VERSIONS) === J(['2026-07-28']) && J(V.HANDSHAKE_VERSIONS) === J(['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'])
      && J(V.HTTP_HANDSHAKE_VERSIONS) === J(['2025-11-25', '2025-06-18', '2025-03-26']), J(V));
  check('the lists are frozen (a server cannot change them for the other)', [V.MODERN_VERSIONS, V.HANDSHAKE_VERSIONS, V.HTTP_HANDSHAKE_VERSIONS].every(Object.isFrozen));

  // ---------------- the stdio server ----------------
  const req = stdio();
  const sDisc = await req('server/discover', { _meta: metaOf('2026-07-28') });
  const cliList = sDisc.result && sDisc.result.supportedVersions;
  check('stdio server/discover: exactly the stateless and handshake revisions', J(cliList) === J([...V.MODERN_VERSIONS, ...V.HANDSHAKE_VERSIONS]), J(sDisc).slice(0, 300));
  const sInit = [];
  for (const v of [...V.HANDSHAKE_VERSIONS, '1999-01-01']) sInit.push((await req('initialize', { protocolVersion: v, capabilities: {}, clientInfo: { name: 't', version: '1' } })).result.protocolVersion);
  check('stdio initialize: takes every handshake revision, and answers its newest for any other', J(sInit) === J([...V.HANDSHAKE_VERSIONS, V.HANDSHAKE_VERSIONS[0]]), J(sInit));
  const sOld = await req('tools/list', { _meta: metaOf('1999-01-01') });
  check('stdio: an unknown stateless revision is refused, naming the list', sOld.error && sOld.error.code === -32022 && J(sOld.error.data.supported) === J(cliList), J(sOld));

  // ---------------- the connector ----------------
  const { createServer } = await imp('connector/worker/src/server.js');
  const worker = createServer((await imp('connector/build.js')).views());
  const post = async (body, headers = {}) => {
    const r = await worker.fetch(new Request('https://mcp.cloadm.dev/mcp', { method: 'POST', body: J(body), headers: Object.assign({ 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, headers) }));
    return { status: r.status, body: await r.json() };
  };
  const wDisc = await post({ jsonrpc: '2.0', id: 1, method: 'server/discover', params: { _meta: metaOf('2026-07-28') } }, { 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': 'server/discover' });
  const wList = wDisc.body.result && wDisc.body.result.supportedVersions;
  check('connector server/discover: exactly the stateless revisions and the handshake ones over HTTP', J(wList) === J([...V.MODERN_VERSIONS, ...V.HTTP_HANDSHAKE_VERSIONS]), J(wDisc.body).slice(0, 300));
  check('the two servers agree: the connector\'s list is the stdio server\'s from 2025-03-26 (Streamable HTTP) on',
    Array.isArray(cliList) && J(wList) === J(cliList.filter((v) => v >= V.STREAMABLE_HTTP_SINCE)), `${J(cliList)} vs ${J(wList)}`);
  const wInit = [];
  for (const v of [...V.HTTP_HANDSHAKE_VERSIONS, '2024-11-05', '1999-01-01']) wInit.push((await post({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: v, capabilities: {}, clientInfo: { name: 't', version: '1' } } })).body.result.protocolVersion);
  check('connector initialize: takes every handshake revision over HTTP, and answers its newest for 2024-11-05 or any other',
    J(wInit) === J([...V.HTTP_HANDSHAKE_VERSIONS, V.HTTP_HANDSHAKE_VERSIONS[0], V.HTTP_HANDSHAKE_VERSIONS[0]]), J(wInit));
  const wOld = await post({ jsonrpc: '2.0', id: 3, method: 'tools/list', params: { _meta: metaOf('1999-01-01') } }, { 'MCP-Protocol-Version': '1999-01-01', 'Mcp-Method': 'tools/list' });
  check('connector: an unknown stateless revision is refused, naming the list', wOld.status === 400 && wOld.body.error.code === -32022 && J(wOld.body.error.data.supported) === J(wList), J(wOld));

  // ---------------- one source ----------------
  const ownList = /\[\s*['"]\d{4}-\d\d-\d\d['"]/;   // an array that starts with a revision date
  for (const f of ['cli/mcp.js', 'connector/worker/src/server.js']) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    check(`${f} takes its revisions from js/mcp/protocol.js and writes no list of its own`, /js\/mcp\/protocol\.js['"]/.test(src.replace(/^\s*\/\/.*$/gm, '')) && !ownList.test(src));
  }
  check('...and the one-source check sees a list written either way', ownList.test("const VERSIONS = ['2025-11-25'];") && ownList.test('x = [ "2026-07-28", y]') && !ownList.test("protocolVersion: '2026-01-26'"));
})().catch((e) => { check('the MCP versions suite ran to the end', false, e.stack); }).finally(() => {
  if (child && child.exitCode === null) child.kill();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fail ? `${fail} FAILED` : `${n}/${n} MCP version checks passed`);
  process.exitCode = fail ? 1 : 0;
});
