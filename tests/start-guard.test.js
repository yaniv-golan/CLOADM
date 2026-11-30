// The page's start-up guard (js/ui/start-guard.js, a classic script run here in a vm with a stand-in document) and the
// link-address repair (js/config.js repairLinkAddress):
//  * the "needs a web server" box (the only one with server instructions) is shown ONLY for a page opened from file://;
//  * a served page whose main.js <script> fires `error` before the module graph loaded (js/ui/start-mark.js never ran)
//    reloads itself once; a second failure gets the visitor's box: reload, or open the link in the device's own
//    browser - no server instructions;
//  * an `error` once the graph loaded (WebKit fires it for more than a failed fetch) is the start-up's: its own box,
//    naming the error; once main.js's start-up ran to its end, nothing is shown at all;
//  * a link an app changed on the way ('#' as %23, an encoded fragment, &amp;) is put back so its reader reads it.
const fs = require('fs'), path = require('path'), vm = require('vm');

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const SRC = fs.readFileSync(path.join(__dirname, '../js/ui/start-guard.js'), 'utf8');

// a page with the box's elements and two others the box must hide; the guard run in it
function pageWith(protocol, { storage = new Map(), noStorage = false, started = Date.now(), navType = 'navigate' } = {}) {
  const el = (id, hidden = false) => ({ id, hidden, textContent: '', style: {} });
  const els = { startError: el('startError', true), startErrorTitle: el('startErrorTitle'), startErrorWhy: el('startErrorWhy'),
    startErrorDetail: el('startErrorDetail', true), startErrorServe: el('startErrorServe'), startErrorReload: el('startErrorReload', true) };
  const others = [el('appbar'), el('main')];
  const listeners = {}, docListeners = {};
  const document = { baseURI: 'https://cloadm.dev/',
    getElementById: (id) => els[id] || null,
    querySelectorAll: (sel) => (sel === 'body > :not(#startError):not(script)' ? others : []),
    addEventListener: (t, fn) => { docListeners[t] = fn; },
  };
  const reloads = [];
  const sessionStorage = { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) };
  const ctx = { location: { protocol, reload: () => reloads.push(1) }, document, URL, addEventListener: (t, fn) => { listeners[t] = fn; },
    // (the guard reads neither: a skewed clock or any navigation type must make no difference)
    performance: { timeOrigin: started, getEntriesByType: (t) => (t === 'navigation' ? [{ type: navType }] : []) } };
  if (noStorage) Object.defineProperty(ctx, 'sessionStorage', { get() { throw new Error('SecurityError'); } });
  else ctx.sessionStorage = sessionStorage;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return { g: ctx.cloadmStart, els, reloads, storage, others, fire: (t, e) => listeners[t] && listeners[t](e), ready: () => docListeners.DOMContentLoaded && docListeners.DOMContentLoaded() };
}
const shownBox = (p) => ({ shown: !p.els.startError.hidden, title: p.els.startErrorTitle.textContent, why: p.els.startErrorWhy.textContent,
  detail: p.els.startErrorDetail.hidden ? '' : p.els.startErrorDetail.textContent, serve: !p.els.startErrorServe.hidden, reload: !p.els.startErrorReload.hidden, othersHidden: p.others.every((o) => o.style.display === 'none') });

(async () => {
  // ---------------- the decision, every combination ----------------
  {
    const { g } = pageWith('https:');
    const want = (s) => (s.protocol === 'file:' ? 'file' : !s.scriptError || s.ran ? null : s.loaded ? 'start' : 'load');
    let all = true;
    for (const protocol of ['file:', 'https:', 'http:']) for (const scriptError of [false, true]) for (const loaded of [false, true]) for (const ran of [false, true]) {
      if (ran && !loaded) continue;   // main.js runs only after its first import, start-mark.js
      const s = { protocol, scriptError, loaded, ran };
      if (g.startProblem(s) !== want(s)) { all = false; console.log('   ', JSON.stringify(s), g.startProblem(s)); }
    }
    check('decision: file:// -> the server box; served: an error before the graph loaded -> load, after -> start, after the start-up -> nothing; no error -> nothing', all);
    check('decision: a served page whose scripts loaded never gets the server box, whatever fires', ['https:', 'http:'].every((protocol) => [false, true].every((ran) => g.startProblem({ protocol, scriptError: true, loaded: true, ran }) !== 'file')));
  }

  // ---------------- file:// ----------------
  {
    const p = pageWith('file:');
    p.ready();
    const b = shownBox(p);
    check('file://: the box is shown once the document is parsed, with the server instructions (and no Reload)', b.shown && b.serve && !b.reload && b.title === 'The emulator needs to be opened through a web server'
      && b.why === "Browsers don't run this page's scripts when it is opened straight from a file." && b.othersHidden, JSON.stringify(b));
  }

  // ---------------- https: the scripts did not load: one reload by itself, then the box ----------------
  // An automatic reload leaves a mark; a failing page that finds it shows the box. No clock or navigation type is read.
  {
    const storage = new Map();
    const p = pageWith('https:', { storage });
    check('https: nothing shown before anything fails', !shownBox(p).shown && p.g.shown() === null);
    const first = p.g.scriptError();
    check('https, a script that did not load the first time: the page reloads itself once (address kept), and shows no box', first === 'retry' && p.reloads.length === 1 && !shownBox(p).shown && storage.has(p.g.RETRY_KEY));
    check('https, the same failure reported again on that page (its error event and a window error): no second reload, still no box', p.g.scriptError() === 'retry' && p.reloads.length === 1 && !shownBox(p).shown);
    const again = pageWith('https:', { storage, navType: 'reload' });
    const kind = again.g.scriptError();
    const b = shownBox(again);
    check('https, the reloaded page fails too: the visitor\'s box ("didn\'t finish loading": the files didn\'t arrive or this browser couldn\'t run them; reload, or the device\'s own browser), a Reload button, no server instructions, no second automatic reload',
      kind === 'load' && again.reloads.length === 0 && b.shown && !b.serve && b.reload && b.title === "CLOADM didn't finish loading"
      && b.why === "Some of the emulator's files didn't arrive, or this browser couldn't run them. Reload the page. If that doesn't help, open the link in your device's own browser (Safari, Chrome, Firefox) rather than inside the app it was sent in."
      && !/server|python|localhost/i.test(b.why + b.title) && b.othersHidden && !storage.has(again.g.RETRY_KEY), JSON.stringify(b));
    const ok = pageWith('https:', { storage: new Map([[p.g.RETRY_KEY, '1']]) });
    ok.g.loaded();
    check('https, the reload loaded: the mark is cleared, so a later failure gets its own reload', !ok.storage.has(ok.g.RETRY_KEY));
    const none = pageWith('https:', { noStorage: true });
    check('https, no session storage (a reload could loop): the box at once, no reload', none.g.scriptError() === 'load' && none.reloads.length === 0 && shownBox(none).shown);
  }
  // A page that keeps failing, ten loads in a row, under every clock and every navigation type a browser might report
  // (the automatic reload's own type among them, which some browsers may give as 'navigate'): exactly one automatic
  // reload, then the box; the person's Reload from the box (load 3) again exactly one, then the box; and so on.
  {
    let all = true;
    const runs = [];
    for (const skew of [-60000, 0, 60000]) for (const navType of ['reload', 'navigate', 'back_forward', undefined]) {
      const storage = new Map();
      const seq = [];
      for (let load = 0; load < 10; load++) {
        const pg = pageWith('https:', { storage, started: Date.now() + skew + load * 70000, navType });
        const kind = pg.g.scriptError();
        seq.push(kind === 'retry' ? `R${pg.reloads.length}` : shownBox(pg).shown ? 'B' : '?');
      }
      const want = 'R1,B,R1,B,R1,B,R1,B,R1,B';
      if (seq.join() !== want) { all = false; runs.push(`${skew}/${navType}: ${seq.join()}`); }
    }
    check('https, a page that keeps failing, clock skewed -60 s / 0 / +60 s, any navigation type: one automatic reload, then the box, every time (never a loop)', all, runs.join(' | '));
  }

  // ---------------- a module that arrived but does not parse (Chromium: a window error only) ----------------
  {
    const p = pageWith('https:', { started: Date.now() });
    p.fire('error', { message: 'SyntaxError: Unexpected end of input', filename: 'https://cloadm.dev/js/version.js' });
    check('a window error from one of the page\'s own js/ files before the graph loaded is a load failure: the one automatic reload', p.reloads.length === 1 && p.g.state.scriptError);
    const q = pageWith('https:', { started: Date.now() });
    q.fire('error', { message: 'x', filename: 'chrome-extension://abc/content.js' });
    q.fire('error', { message: 'x', filename: 'https://cloadm.dev/play/index.html' });
    q.fire('error', { message: 'x', filename: 'https://elsewhere.org/js/a.js' });
    check('a window error from anything else (an extension, the page itself, another site) before the graph loaded: nothing', q.reloads.length === 0 && !q.g.state.scriptError && !shownBox(q).shown);
    const r = pageWith('https:', { started: Date.now() });
    r.g.loaded();
    r.fire('error', { message: 'TypeError: late', filename: 'https://cloadm.dev/js/ui/main.js' });
    check('a window error from js/ after the graph loaded is the start-up\'s: kept for its box, no reload, no box by itself', r.reloads.length === 0 && r.g.state.error === 'TypeError: late' && !shownBox(r).shown);
  }

  // ---------------- https: the scripts loaded, the start-up threw ----------------
  {
    const p = pageWith('https:');
    p.g.loaded();
    p.fire('error', { message: 'TypeError: x is not a function' });
    const kind = p.g.scriptError();
    const b = shownBox(p);
    check('https, the graph loaded and the start-up threw (WebKit fires the element\'s error event): the start-up\'s box, naming the error, no server instructions',
      kind === 'start' && b.shown && !b.serve && b.title === "CLOADM couldn't start"
      && b.why === "The emulator stopped while starting. Reload the page. If that doesn't help, open the link in your device's own browser (Safari, Chrome, Firefox) rather than inside the app it was sent in."
      && b.detail === 'The error: TypeError: x is not a function' && b.reload && p.reloads.length === 0, JSON.stringify(b));
  }
  {
    const p = pageWith('https:');
    p.g.loaded();
    const kind = p.g.scriptError();
    check('https, the start-up failed with no error text: the box shows no empty "The error:" line', kind === 'start' && shownBox(p).detail === '' && p.els.startErrorDetail.hidden);
  }
  {
    const p = pageWith('https:');
    p.g.loaded(); p.g.ran();
    p.fire('error', { message: 'later' });
    const kind = p.g.scriptError();
    check('https, after the start-up ran to its end (a link read, a panel used): an error shows no box, and the page stays', kind === null && !shownBox(p).shown && p.others.every((o) => o.style.display !== 'none'));
  }

  // ---------------- the marks are where the guard needs them ----------------
  {
    const root = path.join(__dirname, '..');
    const main = fs.readFileSync(path.join(root, 'js/ui/main.js'), 'utf8');
    const mark = fs.readFileSync(path.join(root, 'js/ui/start-mark.js'), 'utf8');
    const firstImport = /^import\s+(?:[^'"]*from\s+)?['"]([^'"]+)['"]/m.exec(main);
    check('start-mark.js is main.js\'s first import, and imports nothing (so it is the first module to run)', firstImport && firstImport[1] === './start-mark.js' && !/^\s*(import|export)\s/m.test(mark) && /cloadmStart\.loaded\(\)/.test(mark));
    const lastLine = main.trimEnd().split('\n').pop();
    check('main.js\'s last top-level statement marks the start-up as run', /cloadmStart\.ran\(\)/.test(lastLine), lastLine);
    const html = fs.readFileSync(path.join(root, 'play/index.html'), 'utf8');
    const tag = /<script type="module" src="js\/ui\/main\.js"[^>]*>/.exec(html);
    check('play/index.html: main.js\'s error event goes to the guard, and to nothing that decides by protocol alone', tag && /onerror="window\.cloadmStart && cloadmStart\.scriptError\(\)"/.test(tag[0]) && !/protocol/.test(tag[0]), tag && tag[0]);
    check('play/index.html: the guard is a classic script, loaded before main.js', html.indexOf('<script src="js/ui/start-guard.js"></script>') > 0 && html.indexOf('<script src="js/ui/start-guard.js"></script>') < html.indexOf('src="js/ui/main.js"'));
  }

  // ---------------- a link changed on the way, put back ----------------
  {
    const { repairLinkAddress } = await import(path.join(__dirname, '../js/config.js'));
    const z = '#z=Ae3cXWzbxgEHcCaW2mHdhgB7KYoNZS-pvK1MIuorFj_eg';
    const q = '?machine=dragon64&cpu=6809&ram=64&ssc=none';
    const same = (got, want) => JSON.stringify(got) === JSON.stringify(want);
    check('repair: an untouched link needs nothing', repairLinkAddress(q, z) === null && repairLinkAddress('', '') === null && repairLinkAddress('?machine=coco', '#share') === null);
    check('repair: "#" sent as %23 -> the share link is the fragment again, the settings before it kept', same(repairLinkAddress(`${q}%23${z.slice(1)}`, ''), { search: q, hash: z }));
    check('repair: "#" sent as lower-case %23 and "=" as %3D', same(repairLinkAddress(`${q}%23z%3d${z.slice(3)}`, ''), { search: q, hash: z }));
    check('repair: %23 with no share link after it (a value of its own) is left alone', repairLinkAddress('?rom=https://x.org/a%23b', '') === null);
    check('repair: a %23 in a ROM URL followed by another name and "=" stays in the query (only z= and l= are share links)', repairLinkAddress('?rom=https://x.org/a%23s%3D1', '') === null && repairLinkAddress('?rom=https://x.org/a%23share=1', '') === null && repairLinkAddress('?rom=https://x.org/a%23Z=1', '') === null);
    check('repair: a short link\'s #l= sent as %23 comes back too', same(repairLinkAddress('?machine=coco%23l=abc.def', ''), { search: '?machine=coco', hash: '#l=abc.def' }));
    check('repair: %23 is not moved over a fragment the link already has', repairLinkAddress(`${q}%23${z.slice(1)}`, '#l=abc.def') === null);
    check('repair: a percent-encoded share-link fragment is decoded', same(repairLinkAddress(q, `#z%3D${z.slice(3).replace(/-/g, '%2D')}`), { search: q, hash: z }));
    check('repair: a fragment that is not a share link (a view) is never decoded', repairLinkAddress(q, '#a%20view') === null);
    check('repair: a broken escape is left as it is, for the reader to refuse', repairLinkAddress(q, '#z%3D%E2%80') === null);
    check('repair: &amp; between settings -> &', same(repairLinkAddress(q.replace(/&/g, '&amp;'), z), { search: q, hash: z }));
    check('repair: &amp; with no setting name after it is left alone', repairLinkAddress('?a=1&amp;', z) === null && repairLinkAddress('?a=1&amp;1=2', z) === null && repairLinkAddress('?a=1&amp;&b=2', z) === null);
    check('repair: %26 is left alone (a ROM URL may hold one)', repairLinkAddress('?machine=dragon64%26cpu=6809', z) === null);
  }

  console.log(fail ? `\n${fail} FAILED` : '\nall passed');
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL the suite threw:', e.stack); process.exitCode = 1; });
