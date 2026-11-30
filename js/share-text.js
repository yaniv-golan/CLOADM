/*
 * The Share screen's words that need no page (tests/share-text.test.js runs them in Node):
 *  - SHARE_TEXT: the heading and the one sentence of each mode (a moment's names what whoever opens it needs:
 *    needsPhrase; Session.shareFile and, for a short link, Session.shortLinkFile take the copies of the ROMs and the
 *    cartridge they find out of the link, as references: tests/share-roms.test.js, tests/short-link-roms.test.js), the
 *    "What to share" labels, the section labels and the options;
 *  - LINK_LINE: the one line under the buttons that says which link it is; longWarning, the warning when it is a long
 *    link some apps would cut; SHORT_ROM_TEXT, the check of a moment on the person's own ROMs (Session.shortLinkFile);
 *  - forumText: "Copy as text", the link with a one-line description as plain text (the link on its own line), BBCode
 *    and Markdown; programText, program mode's. Text only: no image tag, as nothing serves a picture for a link yet.
 */
import { LINK_CUT_RISK } from './media/link.js';
// The Share screen's words (0.4.3: the approved copy table of the Share review). One heading and one sentence say
// what is shared and what the recipient gets; the link line under the buttons says which link it is; a long link over
// LINK_CUT_RISK characters gets the warning. "Nothing is uploaded" is said once at most.
const lines = (n) => `${n} line${n === 1 ? '' : 's'}`;
const aName = (machine) => `${/^(?:[AEIOU]|MC)/.test(machine) ? 'an' : 'a'} ${machine}`;
// what whoever opens a moment needs that the link doesn't hold (Session.shareFile's `needs`: 'rom' and 'dos' are ROMs,
// 'cartridge' the cartridge), named by the machine and the cartridge as the Library shows it -> a phrase, or null when
// it needs nothing: "their own Dragon 64 ROMs", "the same cartridge (game.ccc)", "their own Dragon 64 ROMs and the same
// cartridge (game.ccc)"
export function needsPhrase(machine, needs, cartridge = null) {
  const list = needs || [];
  const roms = list.some((x) => x.kind !== 'cartridge'), cart = list.some((x) => x.kind === 'cartridge');
  const same = cartridge ? `the same cartridge (${cartridge})` : 'the same cartridge';
  return roms && cart ? `their own ${machine} ROMs and ${same}` : roms ? `their own ${machine} ROMs` : cart ? same : null;
}
export const SHARE_TEXT = Object.freeze({
  momentHead: 'Share this moment',
  // needs: needsPhrase's, or null
  momentBody: (machine, needs = null) => `Opens a copy of this ${machine} exactly as it is now, including anything you typed.${needs ? ` They'll need ${needs}; yours are left out.` : ''}`,
  programHead: 'Share your program',
  programBody: (n, machine) => `Sends its ${lines(n)} of BASIC. It opens listed on a fresh ${machine}, ready to RUN.`,
  pageHead: (program) => `Share ${program}`,
  pageBody: (program, machine) => `Opens ${program} from the start on ${aName(machine)}, for anyone.`,
  postcardHead: 'Send a postcard from LIZA',
  postcardBody: (n) => `Replays your ${lines(n)} and LIZA's answers. Anyone with the link can read them.`,
  sourceHead: 'Share your program and its source',
  sourceBody: (name, n) => `They get ${name} (${lines(n)}) and build it themselves. Nothing runs until they press Run.`,
  nitrosHead: 'Share this machine',
  nitrosBody: (machine) => `Starts NitrOS-9 fresh on the ${machine}; a link can't hold this exact moment.`,
  // "What to share": [the first segment, the second], shown only where there is a choice
  what: Object.freeze({ moment: 'This moment', program: (n) => `The program (${lines(n)})`, postcard: 'The chat as a postcard', source: 'Program and source',
    page: (program) => `${program} from the start`, exact: 'This exact moment' }),
  sendLabel: 'Send a link',
  saveLabel: 'Save a file',
  options: 'Link options',
  preview: 'Preview picture in chat apps (public)',
  alwaysLong: 'Always use long links',
  howShort: 'How short links work',
  useShort: 'Use a short link',
  picture: 'Picture', clip: 'Clip', gif: 'GIF',
  snapshot: (kb) => (kb == null ? 'Snapshot' : `Snapshot (${kb} KB)`),
});
// the link line under the buttons: { kind (said in bold), rest } -- its words are kind + rest
export const LINK_LINE = Object.freeze({
  short: Object.freeze({ kind: 'Short link.', rest: ' Stored sealed on cloadm.dev: only people with the link can open it.' }),
  mixed: Object.freeze({ kind: 'Long link.', rest: ' ROM code is mixed into this moment, so it stays off our server.' }),
  long: Object.freeze({ kind: 'Long link.', rest: ' Everything is inside it; nothing is uploaded.' }),
  offline: Object.freeze({ kind: 'Long link', rest: " (you're offline). Everything is inside it; nothing is uploaded." }),
  page: Object.freeze({ kind: 'Link to the program page.', rest: ' Nothing is uploaded.' }),
  // a program file's sheet: n, the link's length
  file: (n) => ({ kind: 'Long link', rest: ` (${n.toLocaleString('en-US')} characters). The file is inside it; nothing is uploaded.` }),
});
// The warning under the link line when what is given is a long link over LINK_CUT_RISK characters ('' at or under it):
// shortPossible, a short link could be made for this share (its button, Use a short link, makes one for this share
// only); without one, it says what to send instead
export function longWarning(n, shortPossible) {
  if (!(n > LINK_CUT_RISK)) return '';
  return `This link is ${n.toLocaleString('en-US')} characters. Some apps cut long links short.${shortPossible ? '' : " If it doesn't open for them, send the snapshot file instead."}`;
}
// the Copy button's words while a moment on ROMs is checked for their code (Session.shortLinkFile), and the error that
// check throws when code is mixed in that can't be taken out (the tap gives the long link: LINK_LINE.mixed)
export const SHORT_ROM_TEXT = Object.freeze({
  checking: 'Checking for ROM code…',
  mixed: 'ROM code is mixed into this moment, so it stays off our server.',
});

// the description a forum post carries: what the link opens
// (a bundled program's own page is the program from its start, not a moment: it says so)
export const forumDescription = (name, { program = false } = {}) => (program ? `${name} in CLOADM, from the start. Opens in the browser.`
  : `The ${name} in CLOADM, exactly as I left it. Opens in the browser.`);
// [ and ] in the text would end BBCode's tag early, and Markdown's link text: they are left out of the description
const plain = (t) => String(t).replace(/[[\]]/g, '');
// three forms: plain (the description as it is, then the link on a line of its own, so a post shows its preview), BBCode
// and Markdown
export function forumText(link, name, opts = {}) {
  const d = plain(forumDescription(name, opts));
  return {
    plain: `${forumDescription(name, opts)}\n${link}`,
    bbcode: `[url=${link}]${d}[/url]`,
    markdown: `[${d}](${link.replace(/\)/g, '%29').replace(/ /g, '%20')})`,
  };
}

// a saved file's size, as the clip's status says it: 1 MB or more in MB to one decimal ("7.8 MB"), under 1 MB in whole
// KB ("640 KB"), under 1 KB "under 1 KB" (never "0.0 MB"); 1 KB is 1024 bytes. MB from what would round to 1024 KB
// (1023.5 KB, 1,048,064 bytes), so "1024 KB" is never said
export const fileSizeText = (bytes) => (bytes >= 1048064 ? `${(bytes / 1048576).toFixed(1)} MB` : bytes >= 1024 ? `${Math.round(bytes / 1024)} KB` : 'under 1 KB');

// "Copy as text" in program mode: the program's listing and its link, in the format chosen: plain (the listing, a blank
// line, the link), BBCode ([code] block) or Markdown (``` block)
export const TEXT_FORMATS = Object.freeze(['plain', 'bbcode', 'markdown']);
export function programText(text, link, format = 'plain') {
  if (format === 'bbcode') return `[code]\n${text}\n[/code]\n${link}\n`;
  if (format === 'markdown') return `\`\`\`\n${text}\n\`\`\`\n${link}\n`;
  return `${text}\n\n${link}\n`;
}
