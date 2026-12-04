/*
 * The arrival card's words (0.4.3): what a link brought, said once, beside the screen and never over it
 * (js/ui/arrival.js renders it; tests/arrival-text.test.js pins every string). Browser-free.
 *
 * A card is { tone, head, body, primary, secondary, minor }:
 *  - tone: 'arrival' (the panel, a phosphor edge) or 'problem' (the warning panel, an orange edge);
 *  - head: what arrived and that someone sent it (one line); body: its state and the one thing to know (one sentence);
 *  - primary: the one filled action, always first: { id, label }, or null; Run (▶) wherever something can start;
 *  - secondary: outlined actions after it, [{ id, label }];
 *  - minor: the 14 px line under the buttons: [{ id, label }] (Report this link, What are ROMs?, a real machine's files).
 * The action ids are the page's handlers (js/ui/arrival.js ACTIONS): run, start, roms, notNow, useWithout, copyListing,
 * typeIn, allAtOnce, replay, skipEnd, showSource, ok, reload, report, whatRoms, real:<ext>.
 *
 * The copy is the approved copy table of the 0.4.3 arrival review:
 * no card asks the person to type a command (Run does it), none offers to send the moment back, and the snapshot's
 * own toast stays silent while a card shows.
 */
import { programById } from './programs.js';

const RUN = Object.freeze({ id: 'run', label: 'Run' });
const ROMS = Object.freeze({ id: 'roms', label: 'Add ROMs…' });
const NOT_NOW = Object.freeze({ id: 'notNow', label: 'Not now' });
const WHAT_ROMS = Object.freeze({ id: 'whatRoms', label: 'What are ROMs?' });
const REPORT = Object.freeze({ id: 'report', label: 'Report this link' });
const hex4 = (v) => v.toString(16).toUpperCase().padStart(4, '0');
// "<n> lines", or "1 line" (the copy table writes the plural; one line is said as one)
const lines = (n) => `${n} line${n === 1 ? '' : 's'}`;
const A_KIND = Object.freeze({ tape: 'a tape', disk: 'a disk', program: 'a program', cartridge: 'a cartridge' });
const card = (head, body, primary = null, secondary = [], minor = [], tone = 'arrival') => ({ tone, head, body, primary, secondary, minor });
// "a Dragon 64", "an MC-10": the article by how the name is said (a vowel sound: a vowel, or MC, "em-see")
const aName = (machine) => `${/^(?:[AEIOU]|MC)/.test(machine) ? 'an' : 'a'} ${machine}`;

// a bundled program's name, from the id a moment carries (Session.momentProgramId): its card's title (LIZA, a game's)
export const programName = (id) => { const e = programById(id); return e ? e.title : null; };

export const ARRIVAL_TEXT = Object.freeze({
  momentHead: (machine, program = null) => (program ? `Someone sent you ${program} on ${aName(machine)}` : `Someone sent you ${aName(machine)}`),
  momentBody: "It's paused exactly where they left it. It's your copy: nothing you do here changes theirs.",
  momentRomsBody: (machine) => `It was made with the ${machine}'s BASIC, so it needs the ${machine} ROMs. Add them once and it opens here, paused where they left it.`,
  useWithout: (machine) => `Use the ${machine} without ROMs`,
  start: 'Start from the beginning',
  programHead: (source) => (source ? `Someone sent you a BASIC program from ${source}` : 'Someone sent you a BASIC program'),
  // the tour's listing (js/tour.js): the same card as a link's, and no one sent it
  tourProgramHead: 'A BASIC program, as a link brings it',
  programBody: (n) => `${lines(n)}, listed on the screen. It isn't running yet.`,
  programRomsBody: (n, machine) => `${lines(n)}. To run it, this ${machine} needs its BASIC ROM; here is the listing meanwhile.`,
  copyListing: 'Copy the listing',
  typeInHead: (source) => (source ? `A type-in from ${source}` : 'A type-in, sent to you'),
  typeInReady: (n) => `${lines(n)}, ready to be typed in for you, line by line, as from the magazine.`,
  typeInTyping: (i, n) => `Typing line ${i} of ${n}… A key on the machine types the rest at once.`,
  typeInDone: (n) => (n === 1 ? 'The line is in.' : `All ${n} lines are in.`),
  typeIn: 'Type it in',
  allAtOnce: 'All at once',
  postcardHead: 'A postcard from LIZA',
  postcardReady: (n) => `Someone's chat with LIZA, ${lines(n)}. Watch it again, then carry on the conversation.`,
  postcardDone: 'Your turn: type to LIZA.',
  replay: 'Replay',
  skipEnd: 'Skip to the end',
  sourceHead: 'Someone sent you a program with its source',
  sourceReady: (name, n) => `${name}, ${lines(n)}, is open in the Assembler. Nothing runs until you press Run.`,
  sourceMismatch: (name) => `${name} builds differently in this version of CLOADM, so it can't run here. You can still read it.`,
  showSource: 'Show source',
  fileHead: (name, kind) => `Someone sent you ${name}, ${A_KIND[kind]}`,
  fileTape: "It's in the tape deck, not started. Press Run to load and start it.",
  // a tape whose sender chose not to start it: Run types only CLOAD or CLOADM, and the card claims no more
  fileTapeLoad: "It's in the tape deck, not started. Press Run to load it.",
  // the first drive, by its DOS's number: DragonDOS counts drives from 1, RS-DOS (the CoCos) from 0
  fileDisk: (drive) => `It's in drive ${drive} for this visit only. It isn't added to your Library.`,
  fileProgram: (at) => `It's loaded at $${hex4(at)}, not started.`,
  fileCartridge: "It's in the cartridge port, not started.",
  listDisk: 'List the disk',
  fileRoms: (machine) => `It runs on Microsoft BASIC, so it needs the ${machine} ROMs. Add them once and it opens here.`,
  fileDos: (dos, rom) => `It runs on ${dos}, so it needs the ${rom} ROM. Add it once and it opens here.`,
  // the machine's BASIC ROMs and the disk ROM both missing: both named, never half of what is missing
  fileBoth: (dos, machine, rom) => `It runs on ${dos}, so it needs the ${machine} ROMs and the ${rom} ROM. Add them once and it opens here.`,
  real: (family) => `For a real ${family === 'coco' ? 'CoCo' : 'Dragon'}:`,
  // a link that can't open: the same card, in the warning colours, with one button
  damagedHead: "This link didn't arrive whole",
  damagedBody: 'Part of it is missing, usually because a message or post cut it short. Ask the sender for it again, or for a short link.',
  // a link that arrived cut short (the reader's 'truncated': its length head says more was sent than arrived)
  cutBody: 'The app it came through cut it short, so part of it is missing. Ask the sender for a short link, or to send the file instead.',
  goneHead: 'This short link no longer works',
  goneBody: 'The sender removed it, or it never existed. Ask them to share it again.',
  newerHead: 'This link was made by a newer CLOADM',
  newerBody: 'Reload to update CLOADM, and it opens.',
  olderHead: 'This link was made by an older CLOADM',
  olderBody: "It's from before 0.4.3, and doesn't open any more. Ask the sender for a new one.",
  ok: 'OK',
  reload: 'Reload',
});
const T = ARRIVAL_TEXT;

// The card for an arrival (Session.arrivedFromLink), or null when none shows: a moment or a program file goes on Run
// (the card says what to do before; after, the machine speaks for itself), a postcard and a type-in stay to their end.
// ctx: { exts (the real machine's files a placed file offers, js/file-share.js downloads) }
export function arrivalCard(a, ctx = {}) {
  if (!a) return null;
  const report = a.kind === 'short' && a.id ? [REPORT] : [];
  const fl = a.file, b = a.basic, pc = a.postcard, src = a.source, ti = a.typeIn;
  if (fl) {
    const head = T.fileHead(fl.name, fl.kind);
    if (fl.state === 'needs-roms') return card(head, T.fileRoms(fl.machineName), ROMS, [NOT_NOW], [WHAT_ROMS]);
    if (fl.state === 'needs-dos') return card(head, T.fileDos(fl.dos, fl.dosRom), ROMS, [NOT_NOW], [WHAT_ROMS]);
    if (fl.state === 'needs-both') return card(head, T.fileBoth(fl.dos, fl.machineName, fl.dosRom), ROMS, [NOT_NOW], [WHAT_ROMS]);
    if (fl.state !== 'ready' || a.run !== 'waiting') return null;
    const real = (ctx.exts || []).map((ext) => ({ id: `real:${ext}`, label: ext }));
    const minor = real.length ? [{ id: 'realLabel', label: T.real(fl.family), text: true }, ...real] : [];
    const body = fl.kind === 'tape' ? (fl.loadsOnly ? T.fileTapeLoad : T.fileTape) : fl.kind === 'disk' ? T.fileDisk((fl.drive || 0) + (fl.family === 'coco' ? 0 : 1))
      : fl.kind === 'cartridge' ? T.fileCartridge : T.fileProgram(fl.at);
    return card(head, body, fl.runLabel === 'list' ? { id: 'run', label: T.listDisk } : RUN, [], minor);
  }
  if (src) {
    if (src.state === 'mismatch') return card(T.sourceHead, T.sourceMismatch(src.name), { id: 'showSource', label: T.showSource }, [], report);
    return card(T.sourceHead, T.sourceReady(src.name, src.lines), RUN, [{ id: 'showSource', label: T.showSource }], report);
  }
  if (pc) {
    if (pc.state === 'done') return card(T.postcardHead, T.postcardDone, null, [], report);
    return card(T.postcardHead, T.postcardReady(pc.lines), pc.state === 'ready' ? { id: 'replay', label: T.replay } : null, [{ id: 'skipEnd', label: T.skipEnd }], report);
  }
  if (ti) {
    const head = T.typeInHead(ti.source);
    if (ti.state === 'done') return card(head, T.typeInDone(ti.lines), RUN, [], report);
    if (ti.state === 'typing') return card(head, T.typeInTyping(ti.line, ti.lines), null, [{ id: 'allAtOnce', label: T.allAtOnce }], report);
    return card(head, T.typeInReady(ti.lines), { id: 'typeIn', label: T.typeIn }, [{ id: 'allAtOnce', label: T.allAtOnce }], report);
  }
  if (b) {
    const head = a.kind === 'tour' ? T.tourProgramHead : T.programHead(b.source);
    if (!b.listed) return card(head, T.programRomsBody(b.lines, b.name), ROMS, [{ id: 'copyListing', label: T.copyListing }], [WHAT_ROMS]);
    return card(head, T.programBody(b.lines), RUN, [], report);
  }
  if (a.run !== 'waiting') return null;
  return card(T.momentHead(a.machine, programName(a.program)), T.momentBody, RUN, [{ id: 'start', label: T.start }], report);
}

// A link's moment that needs ROMs this browser doesn't have (Session SnapshotRomsError): the same card. differs: the
// moment's machine is not the one on screen (its secondary then switches to it without ROMs, else Not now). other: the
// error's own sentence when what is missing is not the machine's ROMs (another version of one, a cartridge's image)
export function momentRomsCard(machine, differs, other = null) {
  return card(T.momentHead(machine), other || T.momentRomsBody(machine), ROMS, [differs ? { id: 'useWithout', label: T.useWithout(machine) } : NOT_NOW], [WHAT_ROMS]);
}

// A link that can't open, by its reason (Session.readLink's SessionError `linkReason`): the warning card with its one
// button, or null for a reason with no card of its own (said as a status, as before). A link cut short on the way and
// a damaged one share the headline; the sentence says which
export function problemCard(reason) {
  const ok = { id: 'ok', label: T.ok };
  if (reason === 'truncated') return card(T.damagedHead, T.cutBody, ok, [], [], 'problem');
  if (reason === 'damaged') return card(T.damagedHead, T.damagedBody, ok, [], [], 'problem');
  if (reason === 'gone') return card(T.goneHead, T.goneBody, ok, [], [], 'problem');
  if (reason === 'newer') return card(T.newerHead, T.newerBody, { id: 'reload', label: T.reload }, [], [], 'problem');
  if (reason === 'old') return card(T.olderHead, T.olderBody, ok, [], [], 'problem');
  return null;
}
