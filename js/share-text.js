/*
 * The Share screen's words that need no page (tests/share-text.test.js runs them in Node):
 *  - romLines: the Share screen's one ROM line when the moment uses ROMs, a cartridge's image or both: what the strip
 *    took out (Session.shareFile and, for a short link, Session.shortLinkFile take out the copies of them they find, as
 *    references: tests/share-roms.test.js, tests/short-link-roms.test.js), never that none is left (copies the strip
 *    can't recognise are not found: js/media/romrefs.js), and what whoever opens it needs; and its compact form.
 *  - shortRomNote, SHORT_ROM_TEXT: the note under Copy link for a moment on the person's own ROMs or a cartridge, whose
 *    short link is checked on the tap (Session.shortLinkFile);
 *  - forumText: "Copy as text", the link with a one-line description as plain text (the link on its own line), BBCode
 *    and Markdown; programText, program mode's. Text only: no image tag, as nothing serves a picture for a link yet.
 */
import { LINK_CUT_RISK } from './media/link.js';
// machine: the name the Share screen shows ("Dragon 64"); needs: Session.shareFile's `needs` ([{ kind, label, ... }]: 'rom' and
// 'dos' are ROMs, 'cartridge' the cartridge); cartridge: the cartridge's file or label name as the Library shows it, or
// null when it is not known (never a checksum) -> { full, brief }, or null when the moment needs nothing; the brief form is
// for where space is short. ROMs alone, a cartridge alone and both each have their own sentence.
export const romLines = (machine, needs, cartridge = null) => {
  const list = needs || [];
  const roms = list.some((x) => x.kind !== 'cartridge'), cart = list.some((x) => x.kind === 'cartridge');
  const same = cartridge ? `the same cartridge: ${cartridge}` : 'the same cartridge';
  if (roms && cart) return { full: `This browser took out the copies of your ROMs and cartridge it found. Whoever opens it needs their own ${machine} ROMs and ${same}.`,
    brief: `Needs your ${machine} ROMs and the same cartridge to open.` };
  if (cart) return { full: `This browser took out the copies of your cartridge it found. Whoever opens it needs ${same}.`, brief: 'Needs the same cartridge to open.' };
  if (roms) return { full: `This browser took out the copies of your ROMs it found. Whoever opens it needs their own ${machine} ROMs.`, brief: `Needs your ${machine} ROMs to open.` };
  return null;
};
// The short link of a moment on the person's own ROMs or a cartridge (Session.shortLinkFile): the note under Copy link.
// shortRomNote(machine, needs, cartridge, checked): what the browser does with their code and what whoever opens it
// needs (the cartridge named as romLines names it); before the tap the check has not run (checked false). It says what
// the browser took out, never that nothing is left: the check finds only copies it can recognise (js/media/romrefs.js).
// null when the moment needs nothing. mixed: the check found code it can't take out, so the tap gave the long link
// (neutral, not a warning).
// The Share screen's warning when what a tap gives is the long link and it is over LINK_CUT_RISK characters (some apps
// cut a link that long on the way): '' at or under it. shortAvoids: the person's "Always use long links" is why it is
// the long link, and a short link could be made -- the note then names the fix (the page never changes the switch).
export function longLinkRisk(n, shortAvoids = false) {
  if (!(n > LINK_CUT_RISK)) return '';
  const fmt = (x) => x.toLocaleString('en-US');
  return `It is ${fmt(n)} characters, and some apps cut links over ${fmt(LINK_CUT_RISK)}${shortAvoids ? ': the short link avoids that (switch off Always use long links).' : '.'}`;
}
export const SHORT_ROM_TEXT = Object.freeze({
  checking: 'Checking for ROM code…',
  mixed: 'Long link: ROM code is mixed into this moment\'s memory, so it stays off our server. The long link is never uploaded.',
});
export const shortRomNote = (machine, needs, cartridge = null, checked = false) => {
  const list = needs || [];
  const roms = list.some((x) => x.kind !== 'cartridge'), cart = list.some((x) => x.kind === 'cartridge');
  if (!roms && !cart) return null;
  const same = cartridge ? `the same cartridge: ${cartridge}` : 'the same cartridge';
  const need = roms && cart ? `adds their own ${machine} ROMs and needs ${same}` : roms ? `adds their own ${machine} ROMs` : `needs ${same}`;
  if (checked) return `Short link. This browser took out the copies of your ${roms && cart ? 'ROMs and cartridge' : roms ? 'ROMs' : 'cartridge'} it found; whoever opens it ${need}.`;
  return `Short link, made after your ${roms && cart ? "ROMs' and cartridge's" : roms ? "ROMs'" : "cartridge's"} code is taken out. Whoever opens it ${need}.`;
};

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
