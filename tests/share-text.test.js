// Run: node tests/share-text.test.js
//
// The Share screen's words (js/share-text.js), on real moments from Session.shareFile:
//  - the approved copy table of the 0.4.3 Share review, word for word: each mode's heading and one sentence (a moment's
//    names what whoever opens it needs when it uses ROMs or a cartridge's image: needsPhrase; that it is TRUE is
//    tests/share-roms.test.js's and tests/short-link-roms.test.js's proof, no 16-byte window of a ROM in the link), the
//    link line under the buttons, the long-link warning (over 2,000 characters, with and without a short link to be
//    had), the "What to share" labels and the options; where each shows is tools/browser-check.js's;
//  - "Copy as text": Plain text (the link on its own line), BBCode and Markdown, each the link and one line saying what it
//    opens, and no image tag; program mode's (programText).
// The "ROMs" are stand-ins built from this project's own firmware (examples/*.bin), never real ROMs.
const fs = require('fs'), path = require('path');
const Emu = require('./load')();

let fail = 0;
const check = (name, cond, detail = '') => { if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name} ${detail}`); };
const OURS = fs.readFileSync(path.join(__dirname, '../examples/liza.bin'));
const standIn = (size, seed) => { const b = new Uint8Array(size); for (let i = 0; i < size; i++) b[i] = OURS[(i * 5 + seed) % OURS.length] ^ (i >> 8) & 0xFF; return b; };

(async () => {
  const { SHARE_TEXT, LINK_LINE, longWarning, needsPhrase, SHORT_ROM_TEXT, forumText, forumDescription, programText, fileSizeText } = await import('../js/share-text.js');
  const line = (l) => `${l.kind}${l.rest}`;

  // without ROMs: the built-in firmware, nothing needed, no line
  const bare = new Emu.Session({ store: Emu.memoryStore() });
  bare.switchMachine('dragon64');
  for (let i = 0; i < 5; i++) bare.shownMachine.runFrame();
  const bareFile = await bare.shareFile();
  check('no ROMs in use: the moment needs nothing, so the screen writes no ROM sentence', bareFile.needs.length === 0, JSON.stringify(bareFile.needs));

  // with ROMs (the Dragon 64's two BASIC sockets): the line names each, in the needs line's words
  const s = new Emu.Session({ store: Emu.memoryStore() });
  const p = Emu.profiles.dragon64;
  p.roms.forEach((r, k) => s.roms.put('dragon64', r.id, standIn(r.size || 0x4000, 11 + k * 31), `${r.id}.rom`));
  s.switchMachine('dragon64');
  for (let i = 0; i < 5; i++) s.shownMachine.runFrame();
  const file = await s.shareFile();
  check('ROMs in use: the moment needs them', file.needs.length === p.roms.length, JSON.stringify(file.needs.map((x) => x.label)));
  // what whoever opens it needs, said once in the moment's sentence
  const roms = file.needs, cart = [{ kind: 'cartridge', label: 'the cartridge' }];
  check('needs: ROMs, named by the machine and not by the slots; a cartridge, by its name; both; none', needsPhrase('Dragon 64', roms) === 'their own Dragon 64 ROMs'
    && needsPhrase('Dragon 64', cart, 'game.ccc') === 'the same cartridge (game.ccc)' && needsPhrase('Dragon 64', cart) === 'the same cartridge'
    && needsPhrase('Dragon 64', [...roms, ...cart], 'game.ccc') === 'their own Dragon 64 ROMs and the same cartridge (game.ccc)'
    && needsPhrase('Dragon 64', [{ kind: 'dos', label: 'the disk ROM' }]) === 'their own Dragon 64 ROMs' && needsPhrase('Dragon 64', []) === null, needsPhrase('Dragon 64', roms));
  // the copy table, every mode (the expected strings copied from it, not produced by the code)
  check('copy: a moment on the built-in firmware', SHARE_TEXT.momentHead === 'Share this moment'
    && SHARE_TEXT.momentBody('Dragon 64') === 'Opens a copy of this Dragon 64 exactly as it is now, including anything you typed.');
  check('copy: a moment on your ROMs', SHARE_TEXT.momentBody('Dragon 64', needsPhrase('Dragon 64', roms))
    === 'Opens a copy of this Dragon 64 exactly as it is now, including anything you typed. They\'ll need their own Dragon 64 ROMs; yours are left out.');
  check('copy: a program', SHARE_TEXT.programHead === 'Share your program' && SHARE_TEXT.programBody(8, 'Dragon 64') === 'Sends its 8 lines of BASIC. It opens listed on a fresh Dragon 64, ready to RUN.');
  check('copy: a bundled program, untouched', SHARE_TEXT.pageHead('2048') === 'Share 2048' && SHARE_TEXT.pageBody('2048', 'Dragon 64') === 'Opens 2048 from the start on a Dragon 64, for anyone.'
    && SHARE_TEXT.pageBody('LIZA', 'MC-10') === 'Opens LIZA from the start on an MC-10, for anyone.');
  check('copy: a postcard', SHARE_TEXT.postcardHead === 'Send a postcard from LIZA' && SHARE_TEXT.postcardBody(2) === 'Replays your 2 lines and LIZA\'s answers. Anyone with the link can read them.');
  check('copy: a source', SHARE_TEXT.sourceHead === 'Share your program and its source' && SHARE_TEXT.sourceBody('fill.asm', 9) === 'They get fill.asm (9 lines) and build it themselves. Nothing runs until they press Run.');
  check('copy: NitrOS-9', SHARE_TEXT.nitrosHead === 'Share this machine' && SHARE_TEXT.nitrosBody('CoCo 3') === 'Starts NitrOS-9 fresh on the CoCo 3; a link can\'t hold this exact moment.');
  check('copy: the link lines', line(LINK_LINE.short) === 'Short link. Stored sealed on cloadm.dev: only people with the link can open it.'
    && line(LINK_LINE.mixed) === 'Long link. ROM code is mixed into this moment, so it stays off our server.'
    && line(LINK_LINE.long) === 'Long link. Everything is inside it; nothing is uploaded.'
    && line(LINK_LINE.offline) === 'Long link (you\'re offline). Everything is inside it; nothing is uploaded.'
    && line(LINK_LINE.page) === 'Link to the program page. Nothing is uploaded.'
    && line(LINK_LINE.file(2107)) === 'Long link (2,107 characters). The file is inside it; nothing is uploaded.'
    && LINK_LINE.short.kind === 'Short link.' && LINK_LINE.offline.kind === 'Long link');
  check('copy: "What to share"', SHARE_TEXT.what.moment === 'This moment' && SHARE_TEXT.what.program(8) === 'The program (8 lines)' && SHARE_TEXT.what.postcard === 'The chat as a postcard'
    && SHARE_TEXT.what.source === 'Program and source' && SHARE_TEXT.what.page('2048') === '2048 from the start' && SHARE_TEXT.what.exact === 'This exact moment');
  check('copy: the labels and options', SHARE_TEXT.sendLabel === 'Send a link' && SHARE_TEXT.saveLabel === 'Save a file' && SHARE_TEXT.options === 'Link options'
    && SHARE_TEXT.preview === 'Preview picture in chat apps (public)' && SHARE_TEXT.alwaysLong === 'Always use long links' && SHARE_TEXT.howShort === 'How short links work'
    && SHARE_TEXT.useShort === 'Use a short link' && SHARE_TEXT.snapshot(2) === 'Snapshot (2 KB)');
  // "nothing is uploaded" at most once on a screen: no heading or sentence says it (only a link line does, once)
  const bodies = [SHARE_TEXT.momentBody('Dragon 64', 'x'), SHARE_TEXT.programBody(1, 'x'), SHARE_TEXT.pageBody('x', 'x'), SHARE_TEXT.postcardBody(1), SHARE_TEXT.sourceBody('x', 1), SHARE_TEXT.nitrosBody('x')];
  check('copy: no sentence says "nothing is uploaded" or "nothing leaves this device" (the link line says it, once)', bodies.every((b) => !/nothing is uploaded|nothing leaves/i.test(b)));
  // the copy that claimed more than the check can know never comes back, anywhere a person reads it
  {
    const OLD = ['This link holds none of your', 'none of your ROMs are in it', 'none of your cartridge is in it', 'never their bytes', 'No link holds a byte of your ROMs', 'Checked in this browser'];
    // (and the shown ROM line's full forms, exact: romLines above)
    const files = ['js/share-text.js', 'js/ui/share.js', 'js/session.js', 'play/index.html', 'help/index.html', 'faq/index.html', 'docs/using.md', 'README.md', 'CHANGELOG.md'];
    const found = [];
    // (the CHANGELOG's [Unreleased] section only: a released section is history and keeps its words)
    for (const f of files) { let t = fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); if (f === 'CHANGELOG.md') { const u = t.indexOf('## [Unreleased]'), next = t.slice(u + 5).search(/\n#{2,3} [^#]/); t = t.slice(u, next < 0 ? undefined : u + 5 + next); } t = t.replace(/\s+/g, ' '); for (const o of OLD) if (t.includes(o)) found.push(`${f}: ${o}`); }
    check('the old copy is gone: none of "none of your ROMs are in it", "none of your cartridge is in it", "never their bytes", "No link holds a byte of your ROMs", "Checked in this browser"', found.length === 0, found.join('; '));
    const help = fs.readFileSync(path.join(__dirname, '../help/index.html'), 'utf8').replace(/\s+/g, ' '), faq = fs.readFileSync(path.join(__dirname, '../faq/index.html'), 'utf8').replace(/\s+/g, ' ');
    check('help and FAQ: the softened sentences, exact', help.includes('takes out the copies of their code it finds, leaving references, and whoever opens it adds their own.')
      && faq.includes('No link holds a copy of your ROMs that this browser can find.'));
  }
  check('the check\'s label, exact', SHORT_ROM_TEXT.checking === 'Checking for ROM code…' && SHORT_ROM_TEXT.mixed === 'ROM code is mixed into this moment, so it stays off our server.');

  // a cartridge alone (no BASIC ROMs): its image is the person's too
  const c = new Emu.Session({ store: Emu.memoryStore() });
  c.switchMachine('coco');
  const pak = standIn(0x2000, 3); pak[0] = 0x20; pak[1] = 0xFE;
  c.load('game.ccc', pak);
  for (let i = 0; i < 5; i++) c.shownMachine.runFrame();
  const cf = await c.shareFile();
  check('a cartridge in use: its image is the person\'s too, so the moment needs something', cf.needs.length === 1 && cf.needs[0].label === 'the cartridge' && cf.needs[0].kind === 'cartridge', JSON.stringify(cf.needs));
  check('the cartridge is named by the file it came from (Session.cartridgeName), not by a checksum', c.cartridgeName() === 'game.ccc' && !/^[0-9a-f]{8}$/.test(c.cartridgeName()) && bare.cartridgeName() === null, String(c.cartridgeName()));

  // Copy for a forum
  const link = 'https://cloadm.dev/play/?machine=dragon64#s=H4sIAAAA_-x';
  const f = forumText(link, 'Dragon 64');
  const d = forumDescription('Dragon 64');
  check('forum: the description is one line naming the machine', d === 'The Dragon 64 in CLOADM, exactly as I left it. Opens in the browser.' && !/\n/.test(d));
  check('forum: BBCode is the link with the description', f.bbcode === `[url=${link}]${d}[/url]`, f.bbcode);
  check('forum: Markdown is the link with the description', f.markdown === `[${d}](${link})`, f.markdown);
  check('forum: a bundled program\'s own page says it opens from the start', forumDescription('2048', { program: true }) === '2048 in CLOADM, from the start. Opens in the browser.'
    && forumText('https://cloadm.dev/2048/', '2048', { program: true }).markdown === '[2048 in CLOADM, from the start. Opens in the browser.](https://cloadm.dev/2048/)');
  check('plain text: the description as it is, then the link on a line of its own', f.plain === `${d}\n${link}`, JSON.stringify(f.plain));
  check('forum: text only, no image tag in any form', !/\[img\]|!\[/i.test(f.bbcode + f.markdown + f.plain));
  const odd = forumText('https://x.test/a b)c', 'X [1]');
  check('forum: brackets in the name and ) or spaces in the link cannot break the markup', odd.markdown === '[The X 1 in CLOADM, exactly as I left it. Opens in the browser.](https://x.test/a%20b%29c)'
    && odd.bbcode.startsWith('[url=https://x.test/a b)c]The X 1 in'), JSON.stringify(odd));
  check('plain text keeps the brackets (only BBCode and Markdown leave them out)', odd.plain === 'The X [1] in CLOADM, exactly as I left it. Opens in the browser.\nhttps://x.test/a b)c', JSON.stringify(odd.plain));
  // a saved clip's size: MB to one decimal from 1 MB, whole KB below it, "under 1 KB" below that (never "0.0 MB")
  check('file sizes: 0 and 900 bytes are "under 1 KB", 655360 is "640 KB", 8178892 is "7.8 MB"',
    fileSizeText(0) === 'under 1 KB' && fileSizeText(900) === 'under 1 KB' && fileSizeText(655360) === '640 KB' && fileSizeText(8178892) === '7.8 MB'
    && fileSizeText(1048576) === '1.0 MB' && fileSizeText(1024) === '1 KB', [0, 900, 655360, 8178892].map(fileSizeText).join(', '));
  check('file sizes: never "1024 KB": 1,048,063 bytes is "1023 KB", 1,048,064 to 1,048,575 are "1.0 MB"',
    fileSizeText(1048063) === '1023 KB' && fileSizeText(1048064) === '1.0 MB' && fileSizeText(1048575) === '1.0 MB'
    && Array.from({ length: 2048 }, (_, i) => fileSizeText(1047000 + i)).every((t) => t !== '1024 KB'), [1048063, 1048064, 1048575].map(fileSizeText).join(', '));
  // program mode's "Copy as text": the listing and the link
  const listing = '10 PRINT "HI"\n20 GOTO 10', plink = 'https://s.cloadm.dev/abcd1234#k';
  check('program text, plain: the listing, a blank line, then the link', programText(listing, plink) === `${listing}\n\n${plink}\n` && programText(listing, plink, 'plain') === programText(listing, plink));
  check('program text, BBCode and Markdown: the code block, then the link', programText(listing, plink, 'bbcode') === `[code]\n${listing}\n[/code]\n${plink}\n`
    && programText(listing, plink, 'markdown') === `\`\`\`\n${listing}\n\`\`\`\n${plink}\n`);

  // the Share screen uses these, not copies of them
  const share = fs.readFileSync(path.join(__dirname, '../js/ui/share.js'), 'utf8');
  check('js/ui/share.js writes the sentence, the link line, the warning and the forum text from js/share-text.js', /from '\.\.\/share-text\.js'/.test(share) && /needsPhrase\(name, file\.needs, session\.cartridgeName\(\)\)/.test(share)
    && /SHARE_TEXT\.momentBody\(/.test(share) && /LINK_LINE\.short/.test(share) && /longWarning\(/.test(share) && /forumText\(/.test(share) && /const forumUrl = \(\) => \(short \? short\.url : captured\.untouched \? captured\.untouched\.page : captured\.link\)/.test(share)
    && /gifFromFrames\(/.test(share));
  // Save GIF follows the stage's WYRMFIRE rules (no recordingGuard of its own): setShots turns it off with the picture and
  // the clip, its click refuses the person's own WAD's level, and the Freedoom level's GIF carries the level's credit
  check('js/ui/share.js: Save GIF is off with the picture and the clip (setShots), refuses \'userdata\', and credits the Freedoom level',
    /gifBtn\.disabled = off; why\('shareGifWhy', off \? reason : ''\)/.test(share)
    && /gifBtn\.onclick = \(\) => \{\n    if \(session\.romCodeIn\(session\.shownMachine\) === 'userdata'\)/.test(share)
    && /freedoom \? `Recorded in CLOADM\. WYRMFIRE \$\{WYRM_TEXT\.level\}`/.test(share) && !/recordingGuard/.test(share));
  // a long link over LINK_CUT_RISK (2,000 characters) is warned of; at 2,000 it is not. Where a short link could be made
  // the warning has its button (Use a short link, this share only); where none can, it says to send the snapshot file
  check('longWarning: nothing at 2,000 characters (the threshold is "over")', Emu.LINK_CUT_RISK === 2000 && longWarning(2000, true) === '' && longWarning(2000, false) === '');
  check('longWarning: at 2,001 with a short link possible, word for word', longWarning(2001, true) === 'This link is 2,001 characters. Some apps cut long links short.', longWarning(2001, true));
  check('longWarning: at 2,001 with no short link possible, it says what to send instead',
    longWarning(2001, false) === 'This link is 2,001 characters. Some apps cut long links short. If it doesn\'t open for them, send the snapshot file instead.', longWarning(2001, false));
  check('js/ui/share.js: the warning is the long link\'s, its button only where a short link could be made, and "Use a short link" is this share\'s only (shortOnce: it never writes the switch)',
    /longWarning\(\(\$\('shareLink'\)\.value \|\| ''\)\.length, shortPossible\)/.test(share) && /\$\('btnUseShort'\)\.hidden = !shortPossible/.test(share)
    && /\$\('btnUseShort'\)\.onclick = \(\) => \{ shortOnce = true;/.test(share) && /const longChosen = \(\) => alwaysLong\(\) && !shortOnce/.test(share));
  check('js/ui/share.js: the page never changes "Always use long links": the only writer is the switch\'s own change handler',
    (share.match(/setAlwaysLong\(/g) || []).length === 1 && /const setAlwaysLong = \(on\) =>/.test(share) && /\$\('shareAlwaysLong'\)\.onchange = \(\) => \{ setAlwaysLong\(\$\('shareAlwaysLong'\)\.checked\)/.test(share)
    && (share.match(/localStorage\.(setItem|removeItem)\(ALWAYS_LONG/g) || []).length === 2);
  process.exitCode = fail ? 1 : 0;
  console.log(fail ? `${fail} FAILED` : 'all passed');
})();
