// AGENTS.md rule 1.6: nothing under js/ except js/host/, js/ui/ and js/video/canvas.js touches window, document or the
// browser's other globals (navigator, localStorage, indexedDB, the WebSocket class). The page hands what the core needs
// through js/host/ (hostWebSocket, hostWebSerial) or as an argument (the self-test's browser name). Comments may name
// them; the scan strips only real comments (a // in a string or a regex is code). Also: js/selftest.js names the
// browser it was given, and Node's own default.
// Run: node tests/browser-free.test.js
const fs = require('fs'), path = require('path');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..');
const ALLOWED = (f) => f.startsWith('js/host/') || f.startsWith('js/ui/') || f === 'js/video/canvas.js';
// a browser global read in any form: navigator.x and navigator?.x, window['x'], typeof WebSocket, new WebSocket(...),
// globalThis.document, and the bare names on their own
const GLOBAL = /\b(navigator|window|document|localStorage|sessionStorage|indexedDB)\s*(\?\.|\.|\[)|globalThis\s*(\?\.|\.)\s*(navigator|window|document|WebSocket|localStorage|sessionStorage|indexedDB)\b|\btypeof\s+(navigator|window|document|WebSocket|localStorage|sessionStorage|indexedDB)\b|\bnew\s+WebSocket\b/;
// the code of a file with its comments taken out and nothing else: strings, template literals and regex literals are
// kept as they are, so a "//" inside a URL or a regex hides nothing after it (lines are kept, so line numbers hold)
function code(src) {
  let out = '', i = 0, last = '';
  const regexAllowed = () => /^$|[(,=:[!&|?{};+\-*%<>~^]$|\breturn$|\btypeof$/.test(last);
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const end = src.indexOf('*/', i + 2), stop = end < 0 ? src.length : end + 2; out += src.slice(i, stop).replace(/[^\n]/g, ''); i = stop; continue; }
    if (c === '"' || c === "'" || c === '`' || (c === '/' && regexAllowed())) {
      let j = i + 1, inClass = false;
      for (; j < src.length; j++) {
        if (src[j] === '\\') { j++; continue; }
        if (c === '/' && src[j] === '[') inClass = true;
        else if (c === '/' && src[j] === ']') inClass = false;
        else if (src[j] === c && !inClass) break;
        else if (c !== '`' && src[j] === '\n') break;
      }
      out += src.slice(i, j + 1); i = j + 1; last = c; continue;
    }
    out += c;
    if (!/\s/.test(c)) last = (/\w/.test(c) ? (last.match(/\w+$/) || [''])[0] : '') + c;
    i++;
  }
  return out;
}

(async () => {
  const files = [];
  const walk = (dir) => { for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) { const f = `${dir}/${e.name}`; if (e.isDirectory()) walk(f); else if (f.endsWith('.js')) files.push(f); } };
  walk('js');
  const hits = [];
  for (const f of files.filter((x) => !ALLOWED(x))) {
    code(fs.readFileSync(path.join(ROOT, f), 'utf8')).split('\n').forEach((line, i) => {
      if (GLOBAL.test(line)) hits.push(`${f}:${i + 1}: ${line.trim().slice(0, 100)}`);
    });
  }
  check(`no js/ module outside js/host/, js/ui/ and js/video/canvas.js reads the browser's globals (${files.length} files)`, files.length > 100 && hits.length === 0, '\n  ' + hits.join('\n  '));
  // the scanner itself, on hand-made lines: each form of a read is found, a comment is not code, and a // inside a
  // string or a regex hides nothing after it
  const found = (src) => code(src).split('\n').some((l) => GLOBAL.test(l));
  const forms = ['const n = navigator?.serial;', "const w = window['x'];", "if (typeof WebSocket !== 'undefined') x();", 'const s = new WebSocket(u);',
    'const d = globalThis?.document;', "const u = 'https://cloadm.dev/'; const s = navigator.serial;", 'const r = /a\\/\\/b/; const s = navigator.serial;'];
  const quiet = ['// navigator.serial is the host\'s', '/* window.x */ const a = 1;', "const msg = 'the page passes navigator.userAgent';".replace('navigator.userAgent', 'its agent'), 'const t = typeofWebSocket;'];
  check('the scanner finds every form of a read (?. , [ ], typeof, new, globalThis?.), also after a URL or a regex with //',
    forms.every(found), JSON.stringify(forms.filter((f) => !found(f))));
  check('...and a comment, an inline block comment or a look-alike name is not a read', quiet.every((q) => !found(q)), JSON.stringify(quiet.filter(found)));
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
