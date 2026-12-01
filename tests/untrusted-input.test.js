// Run: node tests/untrusted-input.test.js
//
// Names and requests that come from callers are untrusted input. This suite holds the fixes of an audit that found
// some reaching inherited object keys or stopping a server:
//  * a caller's option, tool or resource name that is an inherited key ("constructor", "__proto__", "toString")
//    is unknown, with the message for any unknown name: the CLI's --option, the MCP server's boot options and a
//    --read-only server's tool names, the embed API's switchMachine, resolveConfig, the URL's parameters, and the
//    connector Worker's resources/read;
//  * a stdio server whose message handler throws answers that request with an internal error and goes on
//    handling the next ones;
//  * a tools/call sent as a notification (no id) is not run;
//  * a second tools/call under an id that is still queued or running is refused, so a cancel reaches its own;
//  * the MCP server's media writes are whole or not at all (a failed write leaves the old file);
//  * a folder walk that cannot read a folder is cannot-read with the path, not tool-failed;
//  * a link's file (?tape= ...) and the short-link Worker's request body are read up to a limit, counted as they
//    stream, never whole first.
// (The snapshot side of the same audit is tests/snapshot-fuzz.test.js.)
const fs = require('fs'), path = require('path'), os = require('os');
const { spawnSync } = require('child_process');
const { PassThrough } = require('stream');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..'), CLI = path.join(ROOT, 'cli/cloadm.js');
const Emu = require('./load')();
const M = require('../cli/mcp.js'), T = require('../js/mcp/tools.js'), LT = require('../js/mcp/local-tools.js');
let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const J = JSON.stringify;
const INHERITED = ['constructor', '__proto__', 'toString', 'hasOwnProperty'];

// an MCP (or --serve) server in this process over a stream: write lines, then end, and read every reply
async function stdio(kind, toolbox, lines, { keepOpen = null } = {}) {
  const input = new PassThrough(), outLines = [], logged = [];
  const out = (text) => outLines.push(JSON.parse(text));
  const done = M[kind]({ toolbox, input, out, log: (t) => logged.push(t) });
  for (const l of lines) input.write((typeof l === 'string' ? l : J(l)) + '\n');
  if (keepOpen) await keepOpen(input, outLines);
  input.end();
  await done;
  return { out: outLines, logged };
}
// a toolbox the test controls: calls named here run their function; any other name is unknown
const fakeToolbox = (calls) => ({
  tools: () => Object.keys(calls).map((name) => ({ name, inputSchema: { type: 'object', properties: {} } })),
  has: (name) => Object.hasOwn(calls, name),
  refusedReadOnly: () => false,
  call: async (name, args, opts) => calls[name](args, opts),
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // ================= inherited names =================
  // ---- the CLI's --option ----
  for (const key of INHERITED) {
    const r = spawnSync(process.execPath, [CLI, '--machine', 'dragon64', '--option', `${key}=1`, '--frames', '1'], { cwd: ROOT, encoding: 'utf8' });
    // (__proto__ is refused earlier, by the KEY=VALUE rule: a key is a letter and then letters or digits)
    const said = key === '__proto__' ? /an option is KEY=VALUE/ : new RegExp(`has no option "${key}"`);
    check(`cli --option ${key}=1: refused as a usage error, exit 2 (not an internal error)`, r.status === 2 && said.test(r.stderr), `exit ${r.status}: ${r.stderr.trim().slice(0, 160)}`);
  }
  // ---- resolveConfig, the profiles' options and the config rules ----
  for (const key of INHERITED) {
    let e = null;
    try { Emu.resolveConfig('dragon64', JSON.parse(`{"${key}":1}`)); } catch (x) { e = x; }
    check(`resolveConfig({ ${key}: 1 }): unknown option`, e && new RegExp(`unknown option "${key}"`).test(e.message), e ? e.message : 'accepted');
    check(`a profile's options: ${key} is no option`, Emu.profiles.dragon64.options[key] === undefined);
  }
  // ---- the URL's parameters ----
  {
    const cfg = Emu.parseUrlConfig('?machine=dragon64&constructor=1&toString=1');
    check('?constructor=1&toString=1: each reported as no CLOADM setting, not taken as an option',
      cfg.errors.some((x) => /^constructor: not a CLOADM setting/.test(x)) && cfg.errors.some((x) => /^toString: not a CLOADM setting/.test(x)) && !Object.hasOwn(cfg.config, 'constructor'), J(cfg.errors));
  }
  // ---- the embed API ----
  {
    const s = new Emu.Session({ store: Emu.memoryStore() });
    s.switchMachine('dragon64', undefined, { menu: false });
    const api = new Emu.EmbedApi(s);
    for (const key of INHERITED) {
      let e = null;
      try { api.switchMachine('coco', JSON.parse(`{"${key}":1}`)); } catch (x) { e = x; }
      check(`embed switchMachine("coco", { ${key}: 1 }): the no-option message`, e instanceof Emu.SessionError && new RegExp(`has no option "${key}"`).test(e.message), e ? `${e.constructor.name}: ${e.message}` : 'accepted');
    }
    let e = null;
    try { api.switchMachine('constructor'); } catch (x) { e = x; }
    check('embed switchMachine("constructor"): no such machine (the one model check, checkedConfig)', e instanceof Emu.SessionError && /no model "constructor"/.test(e.message), e && e.message);
  }
  // ---- the MCP toolbox: boot options and tool names ----
  {
    const host = M.nodeHost({ mediaRoot: null, roms: [], png: () => new Uint8Array(0) });
    const tb = T.createToolbox(host, {});
    for (const key of INHERITED) {
      const r = await tb.call('boot', { model: 'dragon64', options: JSON.parse(`{"${key}":1}`) });
      check(`boot with options { ${key}: 1 }: bad-option`, !r.ok && r.error.code === 'bad-option', J(r.error || r.data).slice(0, 200));
    }
    const ro = T.createToolbox(host, { readOnly: true });
    for (const key of INHERITED) {
      check(`--read-only: "${key}" is not a tool, and not one refused as read-only`, !ro.has(key) && !ro.refusedReadOnly(key));
      const r = await ro.call(key, {});
      check(`--read-only: calling "${key}" is unknown-tool (no tool), not read-only`, !r.ok && r.error.code === 'unknown-tool', J(r.error));
    }
    // and through the stdio server: an unknown tool, -32602
    const { out } = await stdio('mcp', ro, INHERITED.map((name, i) => ({ jsonrpc: '2.0', id: i + 1, method: 'tools/call', params: { name, arguments: {} } })));
    check('--read-only server: tools/call of each inherited name answers "unknown tool"', out.length === INHERITED.length && out.every((m) => m.error && m.error.code === -32602 && /unknown tool/.test(m.error.message)), J(out).slice(0, 300));
  }
  // ---- the connector Worker's resources/read ----
  {
    const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
    const build = await imp('connector/build.js');
    const { createServer } = await imp('connector/worker/src/server.js');
    const saved = {};
    for (const k of ['log', 'info', 'warn', 'error', 'debug']) { saved[k] = console[k]; console[k] = () => {}; }
    const worker = createServer(build.views());
    const post = async (body) => {
      const r = await worker.fetch(new Request('https://mcp.cloadm.dev/mcp', { method: 'POST', body: J(body), headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' } }));
      const t = await r.text();
      return { status: r.status, body: t ? JSON.parse(t) : null };
    };
    const got = [];
    for (const uri of INHERITED) got.push([uri, await post({ jsonrpc: '2.0', id: 1, method: 'resources/read', params: { uri } })]);
    const real = await post({ jsonrpc: '2.0', id: 1, method: 'resources/read', params: { uri: 'ui://cloadm/panel.html' } });
    for (const k of Object.keys(saved)) console[k] = saved[k];
    for (const [uri, r] of got) check(`connector resources/read "${uri}": unknown resource (an error, no empty contents)`, r.body && r.body.error && /unknown resource/.test(r.body.error.message) && !r.body.result, J(r.body).slice(0, 200));
    check('connector resources/read of a real view still answers it', real.body && real.body.result && real.body.result.contents[0].text.length > 1000);
  }

  // ================= a handler that throws =================
  {
    let n = 0;
    const tb = fakeToolbox({ ok: async () => ({ ok: true, data: { n: ++n } }) });
    const throwing = Object.assign({}, tb, { tools: () => { throw new Error('a bug in tools/list'); } });
    const { out, logged } = await stdio('mcp', throwing, [
      { jsonrpc: '2.0', id: 1, method: 'tools/list' },
      { jsonrpc: '2.0', id: 2, method: 'ping' },
      { jsonrpc: '2.0', id: 3, method: 'tools/list' },
      { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'ok', arguments: {} } },
    ]);
    const by = (id) => out.find((m) => m.id === id);
    check('mcp: a handler that throws answers its request with an internal error (-32603)', by(1) && by(1).error && by(1).error.code === -32603, J(by(1)));
    check('mcp: the server goes on after it: the next ping is answered', by(2) && by(2).result && !by(2).error, J(by(2)));
    check('mcp: and the next tools/list throws and is answered again, and a tool call after it runs', by(3) && by(3).error && by(4) && by(4).result && !by(4).error, J([by(3), by(4)]));
    check('mcp: the failure is logged', logged.some((t) => /internal error handling tools\/list: a bug in tools\/list/.test(t)), J(logged));
    // --serve: the same, its own reply shape
    const bad = Object.assign({}, tb, { call: async (name) => { if (name === 'boom') throw new Error('a bug in the tool'); return { ok: true, data: {} }; } });
    const s = await stdio('serve', bad, [{ id: 1, tool: 'boom' }, { id: 2, tool: 'fine' }]);
    const s1 = s.out.find((m) => m.id === 1), s2 = s.out.find((m) => m.id === 2);
    check('--serve: a handler that throws answers tool-failed and the next request runs', s1 && !s1.ok && s1.error.code === 'tool-failed' && /a bug in the tool/.test(s1.error.detail) && s2 && s2.ok, J(s.out));
  }

  // ================= tools/call as a notification =================
  {
    let ran = 0;
    const tb = fakeToolbox({ poke: async () => { ran++; return { ok: true, data: {} }; } });
    const { out, logged } = await stdio('mcp', tb, [
      { jsonrpc: '2.0', method: 'tools/call', params: { name: 'poke', arguments: {} } },
      { jsonrpc: '2.0', id: null, method: 'tools/call', params: { name: 'poke', arguments: {} } },
      { jsonrpc: '2.0', id: 7, method: 'ping' },
    ]);
    check('mcp: a tools/call without an id (a notification) is not run, and nothing answers it', ran === 0 && out.length === 1 && out[0].id === 7, `ran ${ran}, ${J(out)}`);
    check('mcp: the ignored notification is logged with the tool it named', logged.filter((t) => /ignored a tools\/call sent as a notification \(no id\): poke/.test(t)).length === 2, J(logged));
    const again = await stdio('mcp', tb, [{ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'poke', arguments: {} } }]);
    check('mcp: the same call with an id runs and is answered', ran === 1 && again.out[0].id === 1 && again.out[0].result, J(again.out));
  }

  // ================= an id reused while its request is queued or running =================
  {
    const started = [];
    let release;
    const gate = new Promise((r) => { release = r; });
    const tb = fakeToolbox({
      slow: async (args, { signal }) => {
        started.push(args.tag);
        await Promise.race([gate, new Promise((r) => signal.addEventListener('abort', r, { once: true }))]);
        return signal.aborted ? { ok: false, error: { code: 'cancelled' } } : { ok: true, data: { tag: args.tag } };
      },
    });
    const call = (id, tag) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'slow', arguments: { tag } } });
    const { out } = await stdio('mcp', tb, [call(1, 'a'), call(1, 'b'), call(2, 'c'), call(2, 'd')], {
      keepOpen: async (input) => {
        await wait(50);
        // id 1 runs, id 2 waits; cancelling 2 must stop the queued one, not anything else
        input.write(J({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 2 } }) + '\n');
        await wait(20);
        release();
        await wait(50);
      },
    });
    const ones = out.filter((m) => m.id === 1), twos = out.filter((m) => m.id === 2);
    check('mcp: a second tools/call under a running id is refused at once (-32600), and only the first runs', ones.length === 2 && ones.some((m) => m.error && m.error.code === -32600 && /already in use/.test(m.error.message)) && ones.some((m) => m.result) && !started.includes('b'), J(out));
    check('mcp: a second tools/call under a queued id is refused, and the cancel reaches the queued one (no reply for it, never run)', twos.length === 1 && twos[0].error && twos[0].error.code === -32600 && !started.includes('c') && !started.includes('d'), `${J(twos)} started ${J(started)}`);
    // once answered, the id is free again
    const free = await stdio('mcp', fakeToolbox({ quick: async () => ({ ok: true, data: {} }) }), [
      { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'quick', arguments: {} } },
    ], { keepOpen: async (input, o) => { await wait(30); input.write(J({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'quick', arguments: {} } }) + '\n'); await wait(30); } });
    check('mcp: an id answered is free for the next request', free.out.length === 2 && free.out.every((m) => m.id === 5 && m.result), J(free.out));
    // --serve: the same rule, and requests without an id are not refused
    const s = await stdio('serve', fakeToolbox({ quick: async () => { await wait(20); return { ok: true, data: {} }; } }), [
      { id: 9, tool: 'quick' }, { id: 9, tool: 'quick' }, { tool: 'quick' }, { tool: 'quick' },
    ]);
    const nines = s.out.filter((m) => m.id === 9), nulls = s.out.filter((m) => m.id === null);
    check('--serve: a reused queued id is refused (bad-argument), the first answers', nines.length === 2 && nines.filter((m) => m.ok).length === 1 && nines.some((m) => !m.ok && m.error.code === 'bad-argument' && /already in use/.test(m.error.detail)), J(nines));
    check('--serve: requests without an id all run', nulls.length === 2 && nulls.every((m) => m.ok), J(nulls));
  }

  // ================= the MCP server's media files =================
  {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cloadm-untrusted-'));
    const host = M.nodeHost({ mediaRoot: root, roms: [], png: () => new Uint8Array(0) });
    fs.writeFileSync(path.join(root, 'moment.cloadm'), 'the old snapshot');
    host.writeMedia('moment.cloadm', new Uint8Array(Buffer.from('a new snapshot, longer')));
    check('writeMedia: the file holds the new bytes', fs.readFileSync(path.join(root, 'moment.cloadm'), 'utf8') === 'a new snapshot, longer');
    check('writeMedia: no temporary file is left beside it', fs.readdirSync(root).join() === 'moment.cloadm', fs.readdirSync(root).join());
    // a write that fails part way (the disk fills): the bytes are written, then the step that puts them in place fails
    const realWrite = fs.writeFileSync;
    fs.writeFileSync = (f, data, o) => { realWrite(f, Buffer.from(data).subarray(0, 3), o); const x = new Error('no space left'); x.code = 'ENOSPC'; throw x; };
    let e = null;
    try { host.writeMedia('moment.cloadm', new Uint8Array(1024)); } catch (x) { e = x; } finally { fs.writeFileSync = realWrite; }
    check('writeMedia: a write that fails is cannot-write, with the reason', e && e.code === 'cannot-write' && /ENOSPC/.test(e.message), e && `${e.code}: ${e.message}`);
    check('writeMedia: and leaves the old file whole (not truncated)', fs.readFileSync(path.join(root, 'moment.cloadm'), 'utf8') === 'a new snapshot, longer');
    check('writeMedia: and no temporary file', fs.readdirSync(root).join() === 'moment.cloadm', fs.readdirSync(root).join());
    // the file keeps its permission bits, and a file this process may not write is refused as before
    fs.chmodSync(path.join(root, 'moment.cloadm'), 0o600);
    host.writeMedia('moment.cloadm', new Uint8Array([1, 2, 3]));
    const mode = fs.statSync(path.join(root, 'moment.cloadm')).mode & 0o777;
    check('writeMedia: a file that is there keeps its mode (0600 stays 0600)', mode === 0o600, mode.toString(8));
    fs.writeFileSync(path.join(root, 'locked.cloadm'), 'keep me');
    fs.chmodSync(path.join(root, 'locked.cloadm'), 0o444);
    // (root may write a read-only file, so the refusal the system gives others is given here by a stand-in access)
    const asRoot = process.getuid && process.getuid() === 0, realAccess = fs.accessSync;
    if (asRoot) fs.accessSync = (f, m) => { if (String(f).endsWith('locked.cloadm') && m & fs.constants.W_OK) { const x = new Error('denied'); x.code = 'EACCES'; throw x; } return realAccess(f, m); };
    e = null;
    try { host.writeMedia('locked.cloadm', new Uint8Array([9])); } catch (x) { e = x; } finally { fs.accessSync = realAccess; }
    check(`writeMedia: a read-only file is refused (cannot-write, EACCES) and left as it was${asRoot ? ' (as root: a stand-in access answers for the system)' : ''}`,
      e && e.code === 'cannot-write' && /EACCES/.test(e.message) && fs.readFileSync(path.join(root, 'locked.cloadm'), 'utf8') === 'keep me', e && e.message);
    fs.chmodSync(path.join(root, 'locked.cloadm'), 0o644); fs.rmSync(path.join(root, 'locked.cloadm'));
    fs.mkdirSync(path.join(root, 'adir'));
    e = null;
    try { host.writeMedia('adir', new Uint8Array(4)); } catch (x) { e = x; }
    check('writeMedia: a folder of that name is refused (cannot-write, not a file)', e && e.code === 'cannot-write' && /not a file/.test(e.message), e && e.message);
    // a folder the walk cannot read (permissions; root ignores them, so it is checked where they hold)
    const shut = path.join(root, 'roms', 'locked');
    fs.mkdirSync(shut, { recursive: true });
    fs.writeFileSync(path.join(root, 'roms', 'a.rom'), Buffer.alloc(16));
    fs.chmodSync(shut, 0);
    let canRead = true;
    try { fs.readdirSync(shut); } catch (x) { canRead = false; }
    if (canRead) {
      // (running as root: a folder that vanishes between the listing and the stat stands in for it)
      const real = fs.statSync;
      fs.statSync = (p, ...a) => { if (String(p).endsWith('a.rom')) { const x = new Error('gone'); x.code = 'ENOENT'; throw x; } return real(p, ...a); };
      try { host.readMediaFiles('roms'); e = null; } catch (x) { e = x; } finally { fs.statSync = real; }
      check('readMediaFiles: a file the walk cannot stat is cannot-read with its path (stat failed; run as root, so permissions are not tested)', e && e.code === 'cannot-read' && /roms\/a\.rom: ENOENT/.test(e.message), e && `${e.code}: ${e.message}`);
      const realDir = fs.readdirSync;
      fs.readdirSync = (p, ...a) => { if (String(p).endsWith('locked')) { const x = new Error('denied'); x.code = 'EACCES'; throw x; } return realDir(p, ...a); };
      try { host.readMediaFiles('roms'); e = null; } catch (x) { e = x; } finally { fs.readdirSync = realDir; }
    } else {
      try { host.readMediaFiles('roms'); e = null; } catch (x) { e = x; }
    }
    check('readMediaFiles: a folder the walk cannot read is cannot-read with its path', e && e.code === 'cannot-read' && /roms\/locked: EACCES/.test(e.message), e && `${e.code}: ${e.message}`);
    // and through the toolbox: add_roms (the local server's, js/mcp/local-tools.js) says cannot-read, not tool-failed
    const tb = LT.createLocalToolbox(Object.assign({}, host, { storeRoms() {}, removeRoms() { return []; }, storedRoms: () => [], checkUrl() {}, fetchUrl() {} }), {});
    const realDir = fs.readdirSync;
    fs.readdirSync = (p, ...a) => { if (String(p).endsWith('locked')) { const x = new Error('denied'); x.code = 'EACCES'; throw x; } return realDir(p, ...a); };
    let r;
    try { r = await tb.call('add_roms', { source: 'media', path: 'roms' }); } finally { fs.readdirSync = realDir; }
    check('add_roms on a folder with an unreadable folder in it: cannot-read with the path (not tool-failed)', r && !r.ok && r.error.code === 'cannot-read' && /locked/.test(r.error.detail), J(r && r.error));
    fs.chmodSync(shut, 0o755);
    fs.rmSync(root, { recursive: true, force: true });
  }

  // ================= sizes of a link's file and the short-link body =================
  {
    const max = 1000;
    const stream = (chunks) => new ReadableStream({ pull(c) { if (!chunks.length) c.close(); else c.enqueue(chunks.shift()); } });
    let pulled = 0;
    // (finite, so a reader that does not stop fails the check below rather than filling memory)
    const endless = new ReadableStream({ pull(c) { if (pulled++ >= 2000) c.close(); else c.enqueue(new Uint8Array(300)); } });
    let e = null;
    try { await Emu.responseBytes(new Response(endless), max); } catch (x) { e = x; }
    check('responseBytes: a body without a length that passes the limit is refused with a message', e && /^This file is over/.test(e.message), e && e.message);
    check('responseBytes: it stopped reading just past the limit (counted as it streamed)', pulled >= 4 && pulled <= 6, `${pulled} chunks`);
    e = null;
    try { await Emu.responseBytes(new Response(stream([new Uint8Array(10)]), { headers: { 'Content-Length': String(max + 1) } }), max); } catch (x) { e = x; }
    check('responseBytes: a Content-Length over the limit is refused before reading', e && /^This file is over/.test(e.message), e && e.message);
    const ok = await Emu.responseBytes(new Response(stream([new Uint8Array([1, 2]), new Uint8Array([3])])), max);
    check('responseBytes: a body within the limit comes back whole', J([...ok]) === J([1, 2, 3]));
    const exact = await Emu.responseBytes(new Response(stream([new Uint8Array(max)])), max);
    check('responseBytes: exactly the limit is taken', exact.length === max);
    check('the link limit is the media limit, 64 MB', Emu.LINK_FILE_MAX === 64 << 20 && Emu.LINK_FILE_MAX === Emu.SNAPSHOT_MAX_BYTES && Emu.LINK_FILE_MAX === Emu.ZIP_LIMITS.maxTotal);
    let over = null;
    try { await Emu.responseBytes(new Response(stream([new Uint8Array(10)]), { headers: { 'Content-Length': String(Emu.LINK_FILE_MAX + 1) } })); } catch (x) { over = x; }
    check('the page\'s message for a file over the limit names 64 MB (linkFetchError passes it on)', over && /over 64 MB, more than any file CLOADM opens/.test(Emu.linkFetchError(over)), over && Emu.linkFetchError(over));
    // the page's fetchBytes reads through it
    const page = fs.readFileSync(path.join(ROOT, 'js/ui/page.js'), 'utf8');
    check('the page\'s fetchBytes reads through responseBytes (not arrayBuffer)', /async fetchBytes[\s\S]{0,400}return responseBytes\(res\);/.test(page) && !/async fetchBytes[\s\S]{0,400}arrayBuffer/.test(page));

    // the short-link Worker: a POST without a Content-Length that streams past the limit
    const W = require('../shortlink/worker.js');
    const { MemoryBucket, memoryLimiter } = require('../shortlink/memory-bucket.js');
    const env = { LINKS: new MemoryBucket(), RATE_IP: memoryLimiter(100), RATE_ALL: memoryLimiter(1000), ALLOWED_ORIGINS: 'https://cloadm.dev' };
    let sent = 0;
    const big = new ReadableStream({ pull(c) { if (sent > 4 << 20) { c.close(); return; } sent += 65536; c.enqueue(new Uint8Array(65536)); } });
    const req = new Request('https://s.cloadm.dev/api/new', { method: 'POST', body: big, duplex: 'half', headers: { Origin: 'https://cloadm.dev' } });
    check('(the test request carries no Content-Length)', req.headers.get('Content-Length') === null);
    const res = await W.default.fetch(req, env, {}, new Date('2026-11-30T10:00:00Z'));
    const body = await res.text();
    check('short-link Worker: a body with no Content-Length that streams past the limit is refused, 413', res.status === 413 && /too large/.test(body), `${res.status} ${body.slice(0, 120)}`);
    check('short-link Worker: it stopped reading near the limit, not at the end of the stream', sent < 4 << 20, `${sent} bytes sent`);
  }

  console.log(fail ? `${fail} FAILED` : 'all passed');
  process.exitCode = fail ? 1 : 0;
})();
