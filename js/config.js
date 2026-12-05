/*
 * URL configuration: every setting a link can carry, read and checked here without a browser,
 * and written back the same way (share links, the embed snippet). Every link points at /play.
 *
 *   parseUrlConfig(search, fallbackMachine, { hash }) -> { machine, config, display, media, autorun, roms, program, app, nitros9, embed, demo,
 *                                                askClaude, sound, joy, fastTape, turbo, selftest, record, recordAspect, errors }
 *   buildUrl(base, cfg) -> the link for cfg (parseUrlConfig of it gives cfg back)
 *
 * Parameters (URL_PARAMS lists them):
 *   machine=ID              a model of profiles.js (unknown: the fallback machine, and an error)
 *   <option>=VALUE          the model's options (profile.options: ram, cpu, ...), each checked against its values
 *   program=PATH            run one of the programs CLOADM brings, by its card's path (the programs index,
 *                           js/program-index.js: examples/liza.json, examples/2048.json, ...), with no welcome menu
 *                           first. Only a path the index lists: never a URL. It runs where its card has a build (the
 *                           games on 6809 machines; elsewhere the status line says why); it stays in the address while
 *                           the program runs and goes once it is left, as app=claude does for the chat
 *                           (js/ui/welcome.js). A card of one machine (WYRMFIRE: the Dragon 64) opens that machine
 *                           when the link names none (explicit > the card)
 *   nitros9=1|NAME          CoCo 3: boot NitrOS-9 over DriveWire from the user's own image in the library (1: the
 *                           one in DriveWire drive 0, else the bootable one for the link's CPU; NAME: that image).
 *                           The image itself is never in a link (Session.bootNitros9)
 *   app=claude              open the Claude chat (with program= too: the chat, and program= is ignored, saying so): the chat firmware on a 6809 machine, and the
 *                           chat's panel (API key, machine tools) beside the screen (js/ui/claude.js)
 *   load=URL                load and run a program, tape or cartridge, as a dropped file would
 *   tape=URL                put a tape in the deck; with autorun it loads and runs (CLOAD/RUN, or CLOADM then EXEC)
 *   cart=URL                plug in a cartridge (it starts by itself)
 *   disk=URL                put a disk image in the first free drive (without a disk ROM, on the disk controller alone);
 *                           mounted before the link's other media, so load=game.bin&disk=level.vdk runs the game
 *                           with its disk already in
 *   autorun[=1|0]           with tape=
 *   rom=URL (repeatable)    a ROM image to fetch (never from the Color Computer Archive; js/ui/rom-panel.js)
 *   selftest=1              with rom=: run the ROM self-test
 *   display=crt|sharp, phase=1|2, aspect=4:3|fill, integer=1|0, curvature=0..100, glow=0..100
 *                           the Display tab's settings, for this visit only (never stored)
 *   joy=mouse|off           the mouse as the right joystick
 *   touch=joystick|pad|keys the on-screen panel's mode on a touch screen (joystick: the touch stick, pad: Arrows, the
 *                           D-pad, keys: the keyboard alone); not for embeds (a page the site puts in an iframe has no touch panel)
 *   sound=1|0, fasttape=1|0, turbo=1|0
 *   embed=1                 embed mode: the screen only, driven by the page around it (js/embed-api.js)
 *   askclaude=1             with embed=1: draw a small "Ask Claude ↗" chip in the screen's corner, a link that opens
 *                           this moment in a new tab with the chat (js/ui/ask-popout.js). Off by default
 *   record=1                for recording a video of the screen: no page chrome, the picture integer-scaled in a fixed 4:3
 *                           frame, or with aspect=16:9 a 16:9 frame with the picture pillarboxed (js/ui/record.js)
 *   storage=opfs|fsa|fallback  where ROMs and programs are kept (js/host/media-store-open.js)
 *   demo=1|social           the tour (js/tour.js): 1 the two-minute loop, social the thirty-second cut played once. Only
 *                           on a plain visit: a share link (#z=, #l=), program=, app=, nitros9=, embed=1 and the
 *                           link's files and ROMs (load=, tape=, cart=, disk=, rom=) each open instead, and demo= is
 *                           ignored, saying so. While the tour runs, machine=, the model's options, the Display
 *                           settings and sound=, turbo=, fasttape=, autorun=, selftest=, joy=, touch= and storage=
 *                           are ignored, each saying so (the tour is its own Dragon 64); record=1 (and aspect=16:9
 *                           with it) stays
 * Errors are messages for the status line; a bad value is ignored, the rest of the link still applies.
 */
import { profiles } from './machines/profiles.js';
import { readAtMost } from './util.js';
import { programAt } from './programs.js';
import { tourMode, tourWinner, TOUR_MACHINE, TOUR_MODES } from './tour.js';

// the machines NitrOS-9 boots on from a link (the Session's Session.NITROS9_MACHINES)
export const NITROS9_MACHINES = ['coco3'];

export const DISPLAY_PARAMS = {
  display: { key: 'view', values: ['crt', 'sharp'] },
  phase: { key: 'phase', values: [1, 2] },
  aspect: { key: 'aspect', values: ['4:3', 'fill'] },
  integer: { key: 'integer', flag: true },
  curvature: { key: 'curvature', range: [0, 100] },
  glow: { key: 'glow', range: [0, 100] },
};
const FLAGS = { sound: 'sound', fasttape: 'fastTape', turbo: 'turbo', embed: 'embed', selftest: 'selftest', askclaude: 'askClaude', record: 'record' };
const MEDIA = ['load', 'tape', 'cart', 'disk'];
export const URL_PARAMS = ['machine', 'program', 'app', 'nitros9', ...MEDIA, 'autorun', 'rom', ...Object.keys(DISPLAY_PARAMS), 'joy', 'touch', ...Object.keys(FLAGS), 'storage', 'demo'];
const STORAGE = ['opfs', 'fsa', 'fallback'];
const APPS = ['claude'];
const TOUCH_MODES = ['joystick', 'pad', 'keys'];

// '' (present without a value), 1/0, true/false -> boolean; anything else -> null
const flag = (v) => (v === '' || v === '1' || v === 'true' ? true : v === '0' || v === 'false' ? false : null);
const isUrl = (v) => { try { return !!new URL(v, 'https://cloadm.dev/'); } catch (e) { return false; } };

// The consent rule's part here: beside a share link's fragment (#z=, #l=) the query's media, ROMs and NitrOS-9 boot never
// act (a link opens only what it holds); they are dropped, and errors says so in these words. (nitros9= would boot the
// person's own image onto the machine the link's file is held on, its file still placed for Run to start on top.)
export const LINK_QUERY_REFUSAL = 'load=, tape=, disk=, cart=, rom= and nitros9= are not used beside a share link: it opens only what it holds';
export function parseUrlConfig(search, fallbackMachine = 'dragon64', { hash = '' } = {}) {
  const p = new URLSearchParams(search), errors = [];
  const cfg = { machine: null, config: {}, display: {}, media: [], autorun: false, roms: [], program: null, app: null, nitros9: null, joy: null, touch: null, storage: null, recordAspect: null, demo: null, errors };
  for (const k of Object.values(FLAGS)) cfg[k] = null;

  // program=: a card of the programs index, by its path; a card of one machine opens that machine when machine= names
  // none (explicit > the card; unless app= takes the screen instead: below)
  const program = p.has('program') ? programAt(p.get('program')) : null;
  const fixed = program && !APPS.includes(p.get('app')) ? (program.builds.find((b) => b.machine) || {}).machine : undefined;
  const asked = p.get('machine');
  // a NitrOS-9 link without a machine means the CoCo 3, where it boots
  const id = asked ?? fixed ?? (p.has('nitros9') ? NITROS9_MACHINES[0] : null);
  // (the fallback machine opens, and the message says which: the list of every machine made a toast of a whole paragraph)
  cfg.machine = id !== null && profiles[id] ? id : null;
  const profile = profiles[cfg.machine || fallbackMachine] || profiles.dragon64;
  if (id !== null && !profiles[id]) errors.push(`machine=${id}: no such machine (opened ${profile.name} instead)`);

  // the model's options, checked against its values
  const options = profile.options || {};
  for (const [k, o] of Object.entries(options)) {
    if (!p.has(k)) continue;
    const raw = p.get(k), t = typeof o.values[0];
    const v = t === 'number' ? Number(raw) : t === 'boolean' ? flag(raw) : raw;
    if (o.values.includes(v)) cfg.config[k] = v;
    else errors.push(`${k}=${raw}: the ${profile.name} has ${o.values.map((x) => `${x}${o.unit || ''}`).join(' or ')}`);
  }
  // known parameters that aren't options of this model
  for (const k of new Set(p.keys())) {
    if (URL_PARAMS.includes(k) || options[k]) continue;
    const other = Object.values(profiles).some((pr) => pr.options && pr.options[k]);
    errors.push(other ? `${k}: the ${profile.name} has no such option` : `${k}: not a CLOADM setting (ignored)`);
  }

  if (p.has('program')) {
    if (program) cfg.program = program.path;
    // (one short line, as every link error is: the Programs list shows what there is)
    else errors.push(`program=${p.get('program')} isn't one of the programs CLOADM brings`);
  }
  const app = p.get('app');
  if (app !== null) { if (APPS.includes(app)) cfg.app = app; else errors.push(`app=${app} isn't an app CLOADM has (${APPS.join(', ')})`); }
  // both: the app wins (it takes the screen), and program= is not run behind it
  if (cfg.app && cfg.program) { errors.push(`program=${cfg.program} is ignored: app=${cfg.app} opens instead`); cfg.program = null; }
  // nitros9: true (the image the user has) or an image's name; only where NitrOS-9 boots (the CoCo 3)
  if (p.has('nitros9')) {
    const v = p.get('nitros9');
    if (!NITROS9_MACHINES.includes(profile.id)) errors.push(`nitros9: NitrOS-9 boots on the CoCo 3 (machine=coco3), not the ${profile.name}`);
    else if (v === '' || v === '1') cfg.nitros9 = true;
    else if (v === '0') cfg.nitros9 = null;
    else if (/^[^\\/\x00-\x1F]{1,200}$/.test(v)) cfg.nitros9 = v;
    else errors.push(`nitros9=${v}: 1 or the name of a DriveWire image in your library`);
  }
  // media in the order they load in: disks first (a program the link loads finds its disk in the drive), then the
  // rest in the order the link gives them
  for (const [kind, url] of p) {
    if (!MEDIA.includes(kind)) continue;
    if (url && isUrl(url)) cfg.media.push({ kind, url });
    else errors.push(`${kind}=${url}: not a link to a file`);
  }
  cfg.media.sort((a, b) => (b.kind === 'disk') - (a.kind === 'disk'));
  if (p.has('autorun')) { const f = flag(p.get('autorun')); if (f === null) errors.push(`autorun=${p.get('autorun')}: 1 or 0`); else cfg.autorun = f; }
  for (const url of p.getAll('rom')) { if (url && isUrl(url)) cfg.roms.push(url); else errors.push(`rom=${url}: not a link to a file`); }
  if (/^#[zl]=/.test(hash || '') && (MEDIA.some((k) => p.has(k)) || p.has('rom') || p.has('nitros9'))) {
    cfg.media = []; cfg.roms = []; cfg.nitros9 = null;
    for (let i = errors.length - 1; i >= 0; i--) if (/^(load|tape|disk|cart|rom|nitros9)[=:]/.test(errors[i])) errors.splice(i, 1);
    errors.push(LINK_QUERY_REFUSAL);
  }

  // record=1's frame: 4:3, or 16:9 with the picture pillarboxed (aspect=16:9, which only record=1 takes)
  const recording = flag(p.get('record')) === true;
  if (recording) cfg.recordAspect = p.get('aspect') === '16:9' ? '16:9' : '4:3';
  for (const [name, d] of Object.entries(DISPLAY_PARAMS)) {
    if (!p.has(name)) continue;
    const raw = p.get(name);
    if (name === 'aspect' && raw === '16:9') { if (!recording) errors.push('aspect=16:9: only with record=1 (4:3 or fill otherwise)'); continue; }
    let v = null;
    if (d.flag) v = flag(raw);
    else if (d.range) { const n = Number(raw); v = raw !== '' && Number.isInteger(n) && n >= d.range[0] && n <= d.range[1] ? n : null; }
    else { const c = typeof d.values[0] === 'number' ? Number(raw) : raw; v = d.values.includes(c) ? c : null; }
    if (v === null) errors.push(`${name}=${raw}: ${d.flag ? '1 or 0' : d.range ? `a whole number from ${d.range[0]} to ${d.range[1]}` : d.values.join(' or ')}`);
    else cfg.display[d.key] = v;
  }
  if (p.has('joy')) { const j = p.get('joy'); if (j === 'mouse' || j === 'off') cfg.joy = j; else errors.push(`joy=${j}: mouse or off`); }
  // touch: the on-screen panel's mode. An embed has no touch panel of its own (the page around it drives the
  // machine), so a link that embeds is told it does not apply rather than silently carrying a setting nothing reads.
  if (p.has('touch')) {
    const t = p.get('touch');
    if (!TOUCH_MODES.includes(t)) errors.push(`touch=${t}: joystick, pad or keys`);
    else if (flag(p.get('embed')) === true) errors.push(`touch=${t}: an embedded page has no on-screen panel`);
    else cfg.touch = t;
  }
  if (p.has('storage')) { const st = p.get('storage'); if (STORAGE.includes(st)) cfg.storage = st; else errors.push(`storage=${st}: ${STORAGE.join(', ')}`); }
  for (const [name, key] of Object.entries(FLAGS)) {
    if (!p.has(name)) continue;
    const f = flag(p.get(name));
    if (f === null) errors.push(`${name}=${p.get(name)}: 1 or 0`); else cfg[key] = f;
  }
  // the corner chip is the embed's: the full page has Ask Claude in its app bar (a link to a new tab when framed)
  if (cfg.askClaude && cfg.embed !== true) { errors.push('askclaude=1: only with embed=1 (the full page has Ask Claude in its app bar)'); cfg.askClaude = null; }
  if (p.has('demo')) tourConfig(p, cfg, hash);
  return cfg;
}
// demo=: the tour, when nothing else the link opens wins over it (tourWinner); then the settings it plays without are
// taken out, each with its line. The rest of the link's errors stand as they are.
function tourConfig(p, cfg, hash) {
  const raw = p.get('demo'), mode = tourMode(raw);
  if (!mode) { cfg.errors.push(`demo=${raw} isn't a tour CLOADM has (1, social)`); return; }
  const winner = tourWinner(cfg, hash);
  if (winner) { cfg.errors.push(`demo=${raw} is ignored: ${winner} opens instead`); return; }
  cfg.demo = mode;
  const ignored = (k) => cfg.errors.push(`${k}=${p.get(k)} is ignored: the tour has its own settings`);
  // (a machine= that is no machine has said so already: one line for it, not two)
  if (p.has('machine') && profiles[p.get('machine')]) cfg.errors.push(`machine=${p.get('machine')} is ignored: the tour is the ${profiles[TOUR_MACHINE.id].name}`);
  cfg.machine = null;
  for (const k of Object.keys(cfg.config)) ignored(k);
  cfg.config = {};
  for (const [name, d] of Object.entries(DISPLAY_PARAMS)) if (cfg.display[d.key] !== undefined) { ignored(name); delete cfg.display[d.key]; }
  for (const [name, key] of [['sound', 'sound'], ['turbo', 'turbo'], ['fasttape', 'fastTape'], ['joy', 'joy'], ['touch', 'touch'], ['storage', 'storage']]) {
    if (cfg[key] !== null) { ignored(name); cfg[key] = null; }
  }
  if (p.has('autorun')) { ignored('autorun'); cfg.autorun = false; }
  // selftest= tests a ROM a link fetches (rom=, which wins over the tour): with no rom= it has nothing to test, and the
  // tour plays on the built-in firmware, so it is ignored like the other settings rather than winning
  if (cfg.selftest !== null) { ignored('selftest'); cfg.selftest = null; }
}

// What a failed fetch of a link's file (load=, tape=, cart=, disk=, rom=) says. The browser reports a network failure and a
// cross-origin refusal alike as a TypeError ("Failed to fetch", "Load failed"), which tells a person nothing; the usual
// cause for a link to another site is that the site doesn't allow other sites to load its files (CORS). An HTTP error
// status is not a TypeError and keeps its own words.
// The most a file a link names (?load= ?tape= ?disk= ?cart=, and the page's own downloads) may be: 64 MB, the
// limit every file CLOADM opens is held to (a snapshot's SNAPSHOT_MAX_BYTES, a zip's ZIP_LIMITS.maxTotal, the MCP
// server's MEDIA_MAX). A link is untrusted: a server that sends more is refused, not kept in memory.
export const LINK_FILE_MAX = 64 << 20;
// a fetch Response's body -> Uint8Array, reading at most max bytes: a Content-Length over it is refused before any is
// read, and a body without one is counted as it streams and cancelled once it passes max (an Error saying so)
export async function responseBytes(res, max = LINK_FILE_MAX) {
  const out = Number(res.headers.get('Content-Length')) > max ? null : res.body ? await readAtMost(res.body, max) : new Uint8Array(0);
  if (!out) { res.body?.cancel().catch(() => {}); throw new Error(`This file is over ${max >> 20} MB, more than any file CLOADM opens: not loaded.`); }
  return out;
}
export const linkFetchError = (e) => (e instanceof TypeError ? "Couldn't download it: the site may not allow other sites to load its files." : e.message);

// the link for cfg (the shape parseUrlConfig returns; missing parts are left out), parameters in a fixed order
export function buildUrl(base, cfg) {
  const u = new URL(base);
  u.search = '';
  const s = u.searchParams;
  if (cfg.machine) s.set('machine', cfg.machine);
  const options = (profiles[cfg.machine] || {}).options || {};
  for (const [k, o] of Object.entries(options)) {
    const v = cfg.config && cfg.config[k];
    if (v !== undefined) s.set(k, typeof o.values[0] === 'boolean' ? (v ? '1' : '0') : String(v));
  }
  if (cfg.program) s.set('program', cfg.program);
  if (cfg.app) s.set('app', cfg.app);
  if (cfg.nitros9) s.set('nitros9', cfg.nitros9 === true ? '1' : cfg.nitros9);
  for (const m of cfg.media || []) s.append(m.kind, m.url);
  if (cfg.autorun) s.set('autorun', '1');
  for (const r of cfg.roms || []) s.append('rom', r);
  for (const [name, d] of Object.entries(DISPLAY_PARAMS)) {
    const v = cfg.display && cfg.display[d.key];
    if (v !== undefined) s.set(name, d.flag ? (v ? '1' : '0') : String(v));
  }
  if (cfg.joy) s.set('joy', cfg.joy);
  if (cfg.touch) s.set('touch', cfg.touch);
  for (const [name, key] of Object.entries(FLAGS)) if (cfg[key] === true || cfg[key] === false) s.set(name, cfg[key] ? '1' : '0');
  if (cfg.storage) s.set('storage', cfg.storage);
  if (cfg.record === true && cfg.recordAspect === '16:9') s.set('aspect', '16:9');
  if (cfg.demo) s.set('demo', Object.keys(TOUR_MODES).find((k) => TOUR_MODES[k] === cfg.demo));
  // program='s value is a card's path: its '/' kept as it is (a query may hold one, RFC 3986 3.4), so the link reads as
  // the path it names (?program=examples/liza.json); URLSearchParams would write each as %2F
  if (cfg.program) u.search = u.search.replace(/([?&]program=)([^&]*)/, (m, k, v) => k + v.replace(/%2F/g, '/'));
  return u.toString();
}

// A link's address as an app may hand it over, put back as it was written -> { search, hash }, or null when it needs
// nothing. Only changes that leave no doubt what the link was are undone, so the share link reaches its own reader
// (which answers a damaged, cut short, older or newer link in its own words) rather than being read as a setting. A
// share link's fragment is '#z=' (a long link) or '#l=' (a short link's, from its arrival page); nothing else is moved:
//  * the fragment's '#' sent as %23 (the whole share link then sits in the query, inside the last setting's value):
//    from the first %23 followed by z= or l= (either '=' sent as %3D too), the rest is the fragment again. A %23 in a
//    setting's own value (a ROM's URL, ?rom=https://x.org/a%23s%3D1) is followed by neither and stays where it is;
//  * a share-link fragment percent-encoded ('#z%3D...'): decoded. A share link's own characters (base64url, '.', '=')
//    are never escaped, so a '%' in one is always the app's;
//  * '&' written as the HTML entity '&amp;' between settings (a link copied out of a web page's source): '&' again,
//    where a setting's name (a letter) follows it.
// '&' sent as %26 is left alone: a setting's value (a ROM's URL) may hold a %26 of its own. The fragment is untouched
// by that change, so its link still opens, and the page names the setting it could not use.
export function repairLinkAddress(search, hash) {
  let s = search || '', h = hash || '';
  const shareLink = /^#[zl](?:=|%3[Dd])/;
  if (h.length <= 1) {
    const m = /%23([zl](?:=|%3[Dd]).*)$/.exec(s);
    if (m) { s = s.slice(0, m.index); h = `#${m[1]}`; }
  }
  if (shareLink.test(h) && /%[0-9A-Fa-f]{2}/.test(h)) { try { h = decodeURIComponent(h); } catch (e) { /* not decodable: the reader refuses it */ } }
  s = s.replace(/&amp;(?=[A-Za-z])/g, '&');
  return s === (search || '') && h === (hash || '') ? null : { search: s, hash: h };
}

// Whether the in-page Claude chat may be offered. A page shown inside someone else's page is not the person's own visit:
// the chat puts an API key card on screen, and the page around it would see and drive that. So the chat needs BOTH a
// top-level page and no embed flag. `framed` is the page's answer to "is this shown inside another page" (in a browser:
// window.self !== window.top). It fails CLOSED: only a page that says plainly it is top-level gets the chat, so `true`,
// `undefined`, or anything else means framed - a page that cannot tell is treated as shown inside another page.
// (The claude.ai connector view is unaffected: it is its own document, not this page, and it never sets up the chat.)
export const claudeOffered = (link, framed) => !(link && link.embed) && framed === false;
