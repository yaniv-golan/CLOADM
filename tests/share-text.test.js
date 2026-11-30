// Run: node tests/share-text.test.js
//
// The Share screen's words (js/share-text.js), on real moments from Session.shareFile:
//  - the ROM line "This browser took out the copies of your ROMs it found. Whoever opens it needs their own <machine> ROMs." (and its
//    compact form) is what the screen writes exactly when the moment uses ROMs (or a cartridge's image), and the note
//    under Copy link is the short link's (shortRomNote: before the tap, once the check passed, and the long link when
//    ROM code is mixed in; that the line is TRUE is tests/share-roms.test.js's and tests/short-link-roms.test.js's
//    proof: no 16-byte window of a ROM is in the link; where each shows is tools/browser-check.js's);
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
  const { romLines, shortRomNote, SHORT_ROM_TEXT, forumText, forumDescription, programText, fileSizeText, longLinkRisk } = await import('../js/share-text.js');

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
  const mine = romLines('Dragon 64', file.needs);
  check('ROMs in use: the line is the one exact sentence, naming the machine and not the slots', mine.full === 'This browser took out the copies of your ROMs it found. Whoever opens it needs their own Dragon 64 ROMs.'
    && !/32K|64K/.test(mine.full), mine.full);
  check('...and its compact form, for where space is short', mine.brief === 'Needs your Dragon 64 ROMs to open.' && romLines('CoCo 3', file.needs).brief === 'Needs your CoCo 3 ROMs to open.');
  check('no needs: no line', romLines('Dragon 64', []) === null && romLines('Dragon 64', bareFile.needs) === null);
  // a cartridge, alone and with ROMs, named the way the Library names it (never a checksum), or not named when it is not known
  const cart = [{ crc: 'aaaa', kind: 'cartridge', label: 'the cartridge' }], roms = [{ crc: 'bbbb', kind: 'rom', label: '32K-mode BASIC' }];
  check('a cartridge alone: its own sentence, with its name', romLines('Dragon 64', cart, 'my copy.ccc').full === 'This browser took out the copies of your cartridge it found. Whoever opens it needs the same cartridge: my copy.ccc.');
  check('a cartridge alone, no name known: the sentence ends at "the same cartridge."', romLines('Dragon 64', cart).full === 'This browser took out the copies of your cartridge it found. Whoever opens it needs the same cartridge.');
  check('ROMs and a cartridge: the combined sentence, with the name', romLines('Dragon 64', [...roms, ...cart], 'my copy.ccc').full === 'This browser took out the copies of your ROMs and cartridge it found. Whoever opens it needs their own Dragon 64 ROMs and the same cartridge: my copy.ccc.');
  check('ROMs and a cartridge, no name known: "...and the same cartridge."', romLines('Dragon 64', [...roms, ...cart]).full === 'This browser took out the copies of your ROMs and cartridge it found. Whoever opens it needs their own Dragon 64 ROMs and the same cartridge.');
  check('the disk ROM counts as a ROM', romLines('Dragon 64', [{ kind: 'dos', label: 'the disk ROM' }]).full === mine.full);
  check('...and compact forms for a cartridge and for both', romLines('Dragon 64', cart).brief === 'Needs the same cartridge to open.' && romLines('Dragon 64', [...roms, ...cart]).brief === 'Needs your Dragon 64 ROMs and the same cartridge to open.');
  // the short link of a moment on ROMs, a cartridge or both (Session.shortLinkFile): the note under Copy link, exact.
  // It says what the browser took out, never that nothing is left (the check finds only copies it can recognise)
  const both = [...roms, ...cart];
  check('short link, after the check: ROMs, a cartridge and both, exact', shortRomNote('Dragon 64', file.needs, null, true)
    === 'Short link. This browser took out the copies of your ROMs it found; whoever opens it adds their own Dragon 64 ROMs.'
    && shortRomNote('Dragon 64', cart, 'stand-in.ccc', true) === 'Short link. This browser took out the copies of your cartridge it found; whoever opens it needs the same cartridge: stand-in.ccc.'
    && shortRomNote('Dragon 64', both, 'stand-in.ccc', true) === 'Short link. This browser took out the copies of your ROMs and cartridge it found; whoever opens it adds their own Dragon 64 ROMs and needs the same cartridge: stand-in.ccc.',
    [shortRomNote('Dragon 64', file.needs, null, true), shortRomNote('Dragon 64', cart, 'stand-in.ccc', true), shortRomNote('Dragon 64', both, 'stand-in.ccc', true)].join(' | '));
  check('short link, before the tap: ROMs, a cartridge and both, exact', shortRomNote('Dragon 64', file.needs)
    === 'Short link, made after your ROMs\' code is taken out. Whoever opens it adds their own Dragon 64 ROMs.'
    && shortRomNote('Dragon 64', cart, 'stand-in.ccc') === 'Short link, made after your cartridge\'s code is taken out. Whoever opens it needs the same cartridge: stand-in.ccc.'
    && shortRomNote('Dragon 64', both, 'stand-in.ccc') === 'Short link, made after your ROMs\' and cartridge\'s code is taken out. Whoever opens it adds their own Dragon 64 ROMs and needs the same cartridge: stand-in.ccc.',
    [shortRomNote('Dragon 64', file.needs), shortRomNote('Dragon 64', cart, 'stand-in.ccc'), shortRomNote('Dragon 64', both, 'stand-in.ccc')].join(' | '));
  check('short link: a cartridge whose name is not known is "the same cartridge."', shortRomNote('Dragon 64', cart) === 'Short link, made after your cartridge\'s code is taken out. Whoever opens it needs the same cartridge.');
  check('the check\'s label and the mixed-in note, exact', SHORT_ROM_TEXT.checking === 'Checking for ROM code…'
    && SHORT_ROM_TEXT.mixed === 'Long link: ROM code is mixed into this moment\'s memory, so it stays off our server. The long link is never uploaded.');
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
  check('short link: nothing needed, no note', shortRomNote('Dragon 64', []) === null);
  check('the check\'s label and the mixed-in note, exact', SHORT_ROM_TEXT.checking === 'Checking for ROM code…'
    && SHORT_ROM_TEXT.mixed === 'Long link: ROM code is mixed into this moment\'s memory, so it stays off our server. The long link is never uploaded.');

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
  check('js/ui/share.js writes the ROM line and the forum text from js/share-text.js', /from '\.\.\/share-text\.js'/.test(share) && /romLines\(name, file\.needs, session\.cartridgeName\(\)\)/.test(share) && /shortRomNote\(/.test(share) && !/longLinkNote/.test(share) && /forumText\(/.test(share) && /const forumUrl = \(\) => \(short \? short\.url : captured\.untouched \? captured\.untouched\.page : captured\.link\)/.test(share)
    && /gifFromFrames\(/.test(share));
  // Save GIF follows the stage's WYRMFIRE rules (no recordingGuard of its own): setShots turns it off with the picture and
  // the clip, its click refuses the person's own WAD's level, and the Freedoom level's GIF carries the level's credit
  check('js/ui/share.js: Save GIF is off with the picture and the clip (setShots), refuses \'userdata\', and credits the Freedoom level',
    /gifBtn\.disabled = off; why\('shareGifWhy', off \? reason : ''\)/.test(share)
    && /gifBtn\.onclick = \(\) => \{\n    if \(session\.romCodeIn\(session\.shownMachine\) === 'userdata'\)/.test(share)
    && /freedoom \? `Recorded in CLOADM\. WYRMFIRE \$\{WYRM_TEXT\.level\}`/.test(share) && !/recordingGuard/.test(share));
  // a long link over LINK_CUT_RISK (2,000 characters) is warned of; at 2,000 it is not. The fix (the short link, with
  // the switch off) is named only when a short link could be made; the page never changes the switch itself
  check('longLinkRisk: nothing at 2,000 characters (the threshold is "over")', Emu.LINK_CUT_RISK === 2000 && longLinkRisk(2000) === '' && longLinkRisk(2000, true) === '');
  check('longLinkRisk: at 2,001 the risk, word for word, with no fix named when no short link could be made',
    longLinkRisk(2001) === 'It is 2,001 characters, and some apps cut links over 2,000.', longLinkRisk(2001));
  check('longLinkRisk: at 2,001 with a short link possible (Always use long links is why), the fix named',
    longLinkRisk(2001, true) === 'It is 2,001 characters, and some apps cut links over 2,000: the short link avoids that (switch off Always use long links).', longLinkRisk(2001, true));
  check('js/ui/share.js: the note comes from longLinkRisk, its fix only when the switch is why and a short link could be made (shortWhy null)',
    /longLinkRisk\(\(\$\('shareLink'\)\.value \|\| ''\)\.length, alwaysLong\(\) && !shortWhy\(\)\)/.test(share));
  check('js/ui/share.js: the page never changes "Always use long links": the only writer is the switch\'s own change handler',
    (share.match(/setAlwaysLong\(/g) || []).length === 1 && /const setAlwaysLong = \(on\) =>/.test(share) && /\$\('shareAlwaysLong'\)\.onchange = \(\) => \{ setAlwaysLong\(\$\('shareAlwaysLong'\)\.checked\)/.test(share)
    && (share.match(/localStorage\.(setItem|removeItem)\(ALWAYS_LONG/g) || []).length === 2);
  process.exitCode = fail ? 1 : 0;
  console.log(fail ? `${fail} FAILED` : 'all passed');
})();
