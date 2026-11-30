// The page's start-up guard (play/index.html). A CLASSIC script, not a module: it must run where modules don't, from
// file://, and before the module graph has arrived. It decides whether the page shows its "can't start" box, and which
// one, from three facts:
//  * the protocol: from file:// the browser never runs the page's modules, so the box says how to serve the folder;
//  * whether the module graph LOADED: js/ui/start-mark.js is main.js's first import and imports nothing, so it is the
//    first module to run, and no module runs before every module of the graph has been fetched and linked. Once it
//    has run, nothing failed to load;
//  * whether main.js's start-up RAN to its end (its last top-level statement says so).
// The main.js <script> element's `error` event alone says neither: WebKit (Safari, and every iPhone app's own browser)
// fires it for a module that fails to parse or link as well as for one that fails to arrive, so an error event is a
// load failure only when the graph never loaded. A link that is damaged, cut short or changed on the way never reaches
// this box at all: main.js reads links after its start-up, and every reader answers with its own message.
//
// startProblem({ protocol, scriptError, loaded, ran }) -> null | 'file' | 'load' | 'start'
//   'file'  opened straight from disk: the server instructions (the only box that has them)
//   'load'  served, and the scripts did not load (a fetch or parse error before the graph loaded): reload, or open the
//           page in the device's own browser. Before it is shown the page reloads by itself ONCE (a first visit asks
//           for some 200 files at once, and an app's own browser has been seen to lose one): the address, link and all,
//           is kept. An automatic reload leaves a mark in session storage; a page that fails and finds the mark shows
//           the box (and clears it) instead of reloading again, however long it took to fail. No clock and no
//           navigation type is read, so nothing a browser reports can make it loop: never more than one automatic
//           reload until a load works (start-mark.js clears the mark) or the box clears it, so the person's own
//           Reload from the box gets its one retry. A slow load is never a failure: nothing here counts how long a
//           load takes. What says the scripts did not arrive: the script's error event, or (Chromium, which fires
//           none for a module that does not parse, such as one cut short on the way) a window error from one of this
//           page's own js/ files before the graph loaded.
//   'start' the scripts loaded and the start-up failed before its end: the same advice, and the error's text
(function (root) {
  'use strict';
  var TEXT = {
    file: {
      title: 'The emulator needs to be opened through a web server',
      why: "Browsers don't run this page's scripts when it is opened straight from a file.",
    },
    load: {
      title: "CLOADM didn't finish loading",
      why: "Some of the emulator's files didn't arrive, or this browser couldn't run them. Reload the page. If that doesn't help, open the link in your device's own browser (Safari, Chrome, Firefox) rather than inside the app it was sent in.",
    },
    start: {
      title: "CLOADM couldn't start",
      why: "The emulator stopped while starting. Reload the page. If that doesn't help, open the link in your device's own browser (Safari, Chrome, Firefox) rather than inside the app it was sent in.",
    },
  };
  function startProblem(s) {
    if (s.protocol === 'file:') return 'file';
    if (!s.scriptError || s.ran) return null;
    return s.loaded ? 'start' : 'load';
  }
  var RETRY_KEY = 'cloadm.startRetry';
  var retrying = false;
  function retryOnce() {
    if (retrying) return true;   // (a second report of the same failure while the reload is under way)
    try {
      var store = root.sessionStorage;
      // the automatic reload was made already: the box, never a second one
      if (store.getItem(RETRY_KEY) !== null) { store.removeItem(RETRY_KEY); return false; }
      store.setItem(RETRY_KEY, '1');
      retrying = true;
      root.location.reload();
      return true;
    } catch (e) { return false; }
  }
  // a script URL under this page's own js/ folder (the page's <base> is the site's root)
  function ownScript(url) {
    try {
      if (!url || !root.document) return false;
      var js = new URL('js/', root.document.baseURI).href;
      return String(url).indexOf(js) === 0;
    } catch (e) { return false; }
  }
  var state = { protocol: root.location ? root.location.protocol : '', scriptError: false, loaded: false, ran: false, error: '' };
  var shown = null;
  function show() {
    var kind = startProblem(state);
    if (!kind || kind === shown) return kind;
    if (kind === 'load' && retryOnce()) return 'retry';
    var doc = root.document, box = doc.getElementById('startError');
    if (!box) return kind;
    shown = kind;
    doc.getElementById('startErrorTitle').textContent = TEXT[kind].title;
    doc.getElementById('startErrorWhy').textContent = TEXT[kind].why;
    doc.getElementById('startErrorDetail').textContent = kind === 'start' && state.error ? 'The error: ' + state.error : '';
    doc.getElementById('startErrorDetail').hidden = !(kind === 'start' && state.error);
    doc.getElementById('startErrorServe').hidden = kind !== 'file';
    doc.getElementById('startErrorReload').hidden = kind === 'file';
    box.hidden = false;
    doc.querySelectorAll('body > :not(#startError):not(script)').forEach(function (el) { el.style.display = 'none'; });
    return kind;
  }
  var guard = {
    TEXT: TEXT, RETRY_KEY: RETRY_KEY, ownScript: ownScript,
    startProblem: startProblem,
    state: state,
    // js/ui/start-mark.js: the module graph is in (every module fetched and linked)
    // (a load that worked forgets the automatic reload, so a later visit's failure gets its own)
    loaded: function () { state.loaded = true; try { root.sessionStorage.removeItem(RETRY_KEY); } catch (e) { /* none kept */ } },
    // main.js's last top-level statement: the start-up ran to its end
    ran: function () { state.ran = true; },
    // the main.js <script> element's error event -> the problem shown ('retry' while the page reloads itself), or null
    scriptError: function () { state.scriptError = true; return show(); },
    // the problem shown, or null
    shown: function () { return shown; },
  };
  root.cloadmStart = guard;
  // A window error before the graph loaded, from one of this page's own scripts under js/, is a module that did not
  // parse or link (no module runs before the whole graph is in): the scripts did not arrive whole. Chromium reports it
  // only here, with no error event on the script element. After the graph loaded, an error is the start-up's: kept,
  // so the 'start' box can name it (the element's error event carries none).
  if (root.addEventListener) root.addEventListener('error', function (e) {
    if (!e || state.ran) return;
    if (!state.loaded) { if (ownScript(e.filename)) guard.scriptError(); return; }
    if (!state.error && e.message) state.error = String(e.message);
  });
  if (state.protocol === 'file:' && root.document) root.document.addEventListener('DOMContentLoaded', show);
})(this);
