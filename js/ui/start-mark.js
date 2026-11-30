// main.js's FIRST import, and it imports nothing: so it is the first module of the page to run, and no module runs
// until every module of the graph has been fetched and linked. Running, it tells the start-up guard
// (js/ui/start-guard.js) that the scripts loaded: an error after this is the start-up's, never a script that failed to
// arrive, and the page never answers it with the "needs a web server" box.
if (globalThis.cloadmStart) globalThis.cloadmStart.loaded();
