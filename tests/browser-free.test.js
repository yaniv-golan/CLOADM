// AGENTS.md rule 1.6: nothing under js/ except js/host/, js/ui/ and js/video/canvas.js touches window, document or the
// browser's other globals (navigator, localStorage, indexedDB, the WebSocket class). The page hands what the core needs
// through js/host/ (hostWebSocket, hostWebSerial) or as an argument (the self-test's browser name). Comments may name
// them. Also: js/selftest.js names the browser it was given, and Node's own default.
// Run: node tests/browser-free.test.js
const fs = require('fs'), path = require('path');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..');
const ALLOWED = (f) => f.startsWith('js/host/') || f.startsWith('js/ui/') || f === 'js/video/canvas.js';
const GLOBAL = /\b(navigator|window|document|localStorage|indexedDB)\.|globalThis\.(navigator|window|document|WebSocket|localStorage|indexedDB)\b|typeof (navigator|window|document)\b/;

(async () => {
  const files = [];
  const walk = (dir) => { for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) { const f = `${dir}/${e.name}`; if (e.isDirectory()) walk(f); else if (f.endsWith('.js')) files.push(f); } };
  walk('js');
  const hits = [];
  for (const f of files.filter((x) => !ALLOWED(x))) {
    fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, '');
      if (/^\s*\*/.test(line) || !GLOBAL.test(code)) return;
      hits.push(`${f}:${i + 1}: ${line.trim().slice(0, 100)}`);
    });
  }
  check(`no js/ module outside js/host/, js/ui/ and js/video/canvas.js reads the browser's globals (${files.length} files)`, files.length > 100 && hits.length === 0, '\n  ' + hits.join('\n  '));
  // the Session takes the WebSocket class and Web Serial from js/host/
  const session = fs.readFileSync(path.join(ROOT, 'js', 'session.js'), 'utf8');
  check('js/session.js takes the WebSocket class and Web Serial from js/host/ (hostWebSocket, hostWebSerial)', /this\.WebSocket = hostWebSocket\(\)/.test(session) && /this\.webSerial = hostWebSerial\(\)/.test(session));
  const { hostWebSocket } = await import('../js/host/drivewire-ws.js');
  const { hostWebSerial } = await import('../js/host/web-serial.js');
  check('...which in Node are its WebSocket (Node 22 has one) and no Web Serial, as before', hostWebSocket() === globalThis.WebSocket && hostWebSerial() === undefined);
  // the self-test's report names the browser it was given; in Node, node
  const { SelfTest } = await import('../js/selftest.js');
  const said = (opts) => (/^browser: (.*)$/m.exec(new SelfTest('dragon32', {}, () => {}, {}, opts).report()) || [])[1];
  check('the self-test report says the browser it was given, and node by default', said({ browser: 'Mozilla/5.0 (Test)' }) === 'Mozilla/5.0 (Test)' && said(undefined) === 'node', JSON.stringify([said({ browser: 'X' }), said()]));

  console.log(`\n${n - fail}/${n} passed`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL', e.stack); process.exitCode = 1; });
