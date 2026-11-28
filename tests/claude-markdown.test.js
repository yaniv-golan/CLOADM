// Run: node tests/claude-markdown.test.js
//
// Claude's replies as Markdown (js/claude/markdown.js): the tree the side panel draws, and the plain text the chat
// firmware's screen shows. No oracle but the expected trees below, written by hand from the rules in the module's
// header (CommonMark's for the constructs it keeps), never produced by running the code under test.
//   - every construct: paragraph, heading, ol keeping its start, ul, nested lists, fenced code (with and without a
//     language, ``` and ~~~), inline code, strong, em, strong+em, escapes;
//   - a fence not closed is code to the end, every line of it (mutant M10: the parser dropping text after it);
//   - <, &, raw HTML, an HTML comment and a link are text, never anything else (no 'a', 'html' or url node exists);
//   - empty input, blank input, a long line, Windows line endings, emphasis that never closes, snake_case;
//   - the plain text: markers stripped, fence lines dropped, code indented 2, list markers kept; streamed in any
//     split it gives exactly what the whole reply gives.
const path = require('path');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log('ok   ', name); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const eq = (name, got, want) => check(name, same(got, want), `\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);

const T = (text) => ({ type: 'text', text });
const C = (text) => ({ type: 'code', text });
const B = (...children) => ({ type: 'strong', children });
const I = (...children) => ({ type: 'em', children });
const P = (...children) => ({ type: 'p', children });
const H = (level, ...children) => ({ type: 'heading', level, children });
const CODE = (lang, text) => ({ type: 'code', lang, text });
const UL = (...items) => ({ type: 'ul', items });
const OL = (start, ...items) => ({ type: 'ol', start, items });

(async () => {
  const { parseMarkdown, parseInline, plainText, PlainStream } = await import(path.join(__dirname, '..', 'js', 'claude', 'markdown.js'));
  const md = (name, src, want) => eq(`tree: ${name}`, parseMarkdown(src), want);

  // ---- inline ----
  md('plain text is one paragraph', 'Hello there.', [P(T('Hello there.'))]);
  md('bold, italic and inline code', 'Use **RUN** then *wait* for `OK`.', [P(T('Use '), B(T('RUN')), T(' then '), I(T('wait')), T(' for '), C('OK'), T('.'))]);
  md('underscores: __bold__ and _italic_', '__b__ and _i_', [P(B(T('b')), T(' and '), I(T('i')))]);
  md('italic inside bold', '**a *b* c**', [P(B(T('a '), I(T('b')), T(' c')))]);
  md('bold inside italic', '*a **b** c*', [P(I(T('a '), B(T('b')), T(' c')))]);
  md('three stars: bold and italic', '***both***', [P(B(I(T('both'))))]);
  md('code inside bold', '**`PEEK`**', [P(B(C('PEEK')))]);
  md('markers inside code stay text', '`**not bold**`', [P(C('**not bold**'))]);
  md('a double-backtick span holds a backtick', '``a ` b``', [P(C('a ` b'))]);
  md('an unclosed backtick is text', 'say `hi', [P(T('say `hi'))]);
  md('unclosed bold is text', '**open and never closed', [P(T('**open and never closed'))]);
  md('a lone star with spaces is text', '2 * 3 = 6', [P(T('2 * 3 = 6'))]);
  md('snake_case stays a word', 'call my_var_name now', [P(T('call my_var_name now'))]);
  md('escaped markers are the characters', '\\*not em\\* and \\`x\\`', [P(T('*not em* and `x`'))]);
  eq('inline: empty', parseInline(''), []);

  // ---- text that must stay text ----
  md('< and & are text', 'if A<B & C>D then', [P(T('if A<B & C>D then'))]);
  const html = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';
  md('raw HTML is text', html, [P(T(html))]);
  md('an HTML comment is text', 'a <!-- hidden --> b', [P(T('a <!-- hidden --> b'))]);
  md('a link is its text as typed', 'see [x](javascript:alert(1)) and <https://example.com>', [P(T('see [x](javascript:alert(1)) and <https://example.com>'))]);
  md('HTML in a code block is the code', '```html\n<b onclick="x()">hi</b>\n```', [CODE('html', '<b onclick="x()">hi</b>')]);
  const kinds = new Set();
  const walk = (nodes) => { for (const x of nodes) { kinds.add(x.type); if (x.children) walk(x.children); if (x.items) x.items.forEach(walk); } };
  walk(parseMarkdown(`${html}\n\n# [a](b)\n\n- <i>x</i>\n\n1. [y](javascript:z)\n\n\`\`\`\n<a href="q">\n\`\`\``));
  check('no node but the listed kinds is ever made (no link, html or image node)', [...kinds].every((k) => ['p', 'heading', 'code', 'ul', 'ol', 'text', 'strong', 'em'].includes(k)), [...kinds].join());

  // ---- blocks ----
  md('two paragraphs', 'one\n\ntwo', [P(T('one')), P(T('two'))]);
  md('a paragraph keeps its line breaks', 'one\ntwo', [P(T('one\ntwo'))]);
  md('headings, their level kept, closing #s dropped', '# One\n### Three ###', [H(1, T('One')), H(3, T('Three'))]);
  md('a heading with markers', '## The **PRINT** command', [H(2, T('The '), B(T('PRINT')), T(' command'))]);
  md('#hashtag is not a heading', '#5 is the channel', [P(T('#5 is the channel'))]);
  md('ul with - * +', '- a\n- b\n\n* c', [UL([P(T('a'))], [P(T('b'))], [P(T('c'))])]);
  md('ol keeps its start number', '3. three\n4. four', [OL(3, [P(T('three'))], [P(T('four'))])]);
  md('ol from 1', '1. one\n2. **two**', [OL(1, [P(T('one'))], [P(B(T('two')))])]);
  md('1) is a list too', '1) a\n2) b', [OL(1, [P(T('a'))], [P(T('b'))])]);
  md('a nested list', '- a\n  - a1\n  - a2\n- b', [UL([P(T('a')), UL([P(T('a1'))], [P(T('a2'))])], [P(T('b'))])]);
  md('an item\'s indented line goes with it', '1. Type:\n   RUN\n2. Wait', [OL(1, [P(T('Type:\nRUN'))], [P(T('Wait'))])]);
  md('a code block inside an item', '1. Type this:\n   ```\n   10 PRINT\n   ```\n2. Run it', [OL(1, [P(T('Type this:')), CODE('', '10 PRINT')], [P(T('Run it'))])]);
  md('a list then a paragraph', '- a\n\nAfter.', [UL([P(T('a'))]), P(T('After.'))]);
  md('a paragraph then a list', 'Steps:\n1. a\n2. b', [P(T('Steps:')), OL(1, [P(T('a'))], [P(T('b'))])]);
  md('ol then ul are two lists', '1. a\n- b', [OL(1, [P(T('a'))]), UL([P(T('b'))])]);
  md('a fenced block with a language', 'Try:\n```basic\n10 PRINT "HI"\n20 GOTO 10\n```\nDone.', [P(T('Try:')), CODE('basic', '10 PRINT "HI"\n20 GOTO 10'), P(T('Done.'))]);
  md('a tilde fence', '~~~\nx\n~~~', [CODE('', 'x')]);
  md('a fence keeps blank lines and indentation', '```\na\n\n    b\n```', [CODE('', 'a\n\n    b')]);
  md('a ``` inside a ~~~ fence is code', '~~~\n```\n~~~', [CODE('', '```')]);
  md('a longer fence closes only with as long a one', '````\n```\n````', [CODE('', '```')]);
  // the parser must keep every line after a fence that is not closed
  md('an unclosed fence is code to the end', 'Here:\n```basic\n10 PRINT "A"\n20 PRINT "B"\n\n30 END', [P(T('Here:')), CODE('basic', '10 PRINT "A"\n20 PRINT "B"\n\n30 END')]);
  md('an unclosed fence that has just opened is an empty code block', 'x\n```', [P(T('x')), CODE('', '')]);
  md('empty input', '', []);
  md('blank input', '  \n\n \t\n', []);
  md('null input', null, []);
  md('Windows line endings', 'a\r\n\r\n- b\r\n', [P(T('a')), UL([P(T('b'))])]);
  const long = 'X'.repeat(5000) + ' **y** ' + 'Z'.repeat(5000);
  md('a long line', long, [P(T('X'.repeat(5000) + ' '), B(T('y')), T(' ' + 'Z'.repeat(5000)))]);
  md('a long line of code', '```\n' + 'A'.repeat(3000) + '\n```', [CODE('', 'A'.repeat(3000))]);

  // ---- the plain text for the chat screen ----
  const pt = (name, src, want) => eq(`plain: ${name}`, plainText(src), want);
  pt('markers stripped', 'Use **RUN**, *then* `LIST`.', 'Use RUN, then LIST.');
  pt('fence lines dropped, code indented 2', 'Type:\n```basic\n10 PRINT "HI"\n  20 END\n```\nThen RUN.', 'Type:\n  10 PRINT "HI"\n    20 END\nThen RUN.');
  pt('code keeps its markers', '```\nPRINT 2**3\n```', '  PRINT 2**3\n');
  pt('list markers kept', '1. **one**\n2. two\n- `x`\n  - y', '1. one\n2. two\n- x\n  - y');
  pt('heading marks go', '## The *end*', 'The end');
  pt('an unclosed fence: code to the end', 'a\n```\nb\nc', 'a\n  b\n  c');
  pt('HTML and links are kept as typed', '<b>x</b> [y](z)', '<b>x</b> [y](z)');
  pt('CR LF kept', 'a **b**\r\nc\r\n', 'a b\r\nc\r\n');
  pt('empty', '', '');
  const reply = 'Here is **the** fix:\n\n```basic\n10 PRINT "HELLO"\n20 GOTO 10\n```\n\n1. Type it\n2. Press *ENTER*\n\nDone `now`.';
  const whole = plainText(reply);
  check('plain: no marker of the reply is left', !/\*\*|```|`|\*ENTER/.test(whole), whole);
  let splitsOk = true;
  for (const size of [1, 2, 3, 5, 7, 11, 64]) {
    const s = new PlainStream();
    let got = '';
    for (let i = 0; i < reply.length; i += size) got += s.push(reply.slice(i, i + size));
    got += s.flush();
    if (got !== whole) { splitsOk = false; console.log(`  split ${size}: ${JSON.stringify(got)}`); }
  }
  check('plain: streamed in pieces of 1, 2, 3, 5, 7, 11 and 64 characters it is the whole reply\'s text', splitsOk);
  {
    const s = new PlainStream();
    const a = s.push('**Hal'), b = s.push('f** a line\n'), c = s.push('and the rest');
    check('plain: a stream gives a line only once it ends; the open line comes with flush', a === '' && b === 'Half a line\n' && c === '' && s.flush() === 'and the rest' && s.flush() === '', JSON.stringify([a, b, c]));
  }
  {
    const s = new PlainStream();
    const got = s.push('a\r') + s.push('\nb\n');
    check('plain: a CR at the end of a piece waits for its LF', got === 'a\r\nb\n', JSON.stringify(got));
  }

  // ---- through a ChatSession: the views get the reply as it is, the chat screen's channel its plain text ----
  {
    const { ChatSession, END_OF_REPLY } = await import(path.join(__dirname, '..', 'js', 'claude', 'chat.js'));
    const { MemoryChannel } = await import(path.join(__dirname, '..', 'js', 'claude', 'channel.js'));
    const pieces = ['Here is **the', '** fix:\n``', '`basic\n10 PRINT "HI"\n', '```\n1. Type *it*', '\nDone `now`.'];
    const full = pieces.join('');
    const backend = { send: async ({ messages, onText }) => { for (const p of pieces) onText(p); return { text: full, lastText: full, messages, stopReason: 'end_turn' }; } };
    const channel = new MemoryChannel();
    const views = [];
    const chat = new ChatSession({ backend, channel, onText: (t) => views.push(t) });
    await chat.sendLine('fix it');
    const bytes = [];
    for (let b; (b = channel.poll()) != null;) bytes.push(b);
    const end = bytes.lastIndexOf(END_OF_REPLY);
    const screen = Buffer.from(bytes.slice(0, end)).toString('latin1');
    check('chat: the views get the reply exactly as it streamed', views.join('') === full + '\r\n', JSON.stringify(views.join('')));
    check('chat: the chat screen gets its plain text, then the end of the reply', screen === plainText(full) + '\r\n' && end === bytes.length - 1, JSON.stringify(screen));
    check('chat: no ``` , ** or ` reaches the chat screen', !/```|\*\*|`/.test(screen), screen);
    check('chat: the conversation keeps the Markdown (it is what Claude wrote)', chat.messages[1] && chat.messages[1].content === full, JSON.stringify(chat.messages));
  }

  // ---- the turn's end lays out a last line the stream still holds (ChatSession.sendLine's finally: flushReply) ----
  {
    const { ChatSession, END_OF_REPLY } = await import(path.join(__dirname, '..', 'js', 'claude', 'chat.js'));
    const { MemoryChannel } = await import(path.join(__dirname, '..', 'js', 'claude', 'channel.js'));
    // a reply whose last line ends in a bare CR: no newline is added after it (it ends in one), and the stream holds the
    // line until it knows the CR is not half of a CR LF; only the turn's end lets it go
    const full = 'First line\nLast **line**\r';
    const backend = { send: async ({ messages, onText }) => { onText(full); return { text: full, lastText: full, messages, stopReason: 'end_turn' }; } };
    const channel = new MemoryChannel();
    const chat = new ChatSession({ backend, channel });
    await chat.sendLine('go');
    const bytes = [];
    for (let b; (b = channel.poll()) != null;) bytes.push(b);
    const screen = Buffer.from(bytes.slice(0, -1)).toString('latin1');
    check('chat: a reply\'s last line, held by the stream, reaches the chat screen when the turn ends, before the end of the reply',
      screen === 'First line\nLast line\r' && bytes[bytes.length - 1] === END_OF_REPLY, JSON.stringify(screen));
  }

  // ---- a tool call lays out the reply's open line first (ChatSession.emitTool: flushReply), so the line comes before
  // the tool's "[name]" line, never after it ----
  {
    const { ChatSession } = await import(path.join(__dirname, '..', 'js', 'claude', 'chat.js'));
    const { MemoryChannel } = await import(path.join(__dirname, '..', 'js', 'claude', 'channel.js'));
    const backend = { send: async ({ messages, onText, onToolUse }) => {
      onText('Let me **look**');
      onToolUse('screen_text', {}, '{}', false, {});
      onText(' done.\n');
      return { text: 'Let me **look** done.\n', lastText: ' done.\n', messages, stopReason: 'end_turn' };
    } };
    const channel = new MemoryChannel();
    const chat = new ChatSession({ backend, channel });
    await chat.sendLine('go');
    const bytes = [];
    for (let b; (b = channel.poll()) != null;) bytes.push(b);
    const screen = Buffer.from(bytes.slice(0, -1)).toString('latin1');
    check('chat: a partial line before a tool call reaches the chat screen before the tool\'s "[screen_text]" line',
      screen.startsWith('Let me look[screen_text]\r\n') && screen.indexOf('Let me look') < screen.indexOf('[screen_text]'), JSON.stringify(screen));
  }

  // ---- a conversation moved to the full screen: its replay on the chat screen is plain text (Session.startChat) ----
  {
    const Emu = require('./load')();
    const fs = require('fs');
    const FIRMWARE = new Uint8Array(fs.readFileSync(path.join(__dirname, '..', 'examples', 'chat.bin')));
    const s = new Emu.Session({ store: Emu.memoryStore() });
    s.switchMachine('dragon64');
    const REPLY = '## Fix\n\nUse **RUN** and *then* `LIST`:\n\n```basic\n10 PRINT "A"\n```\n\n1. one';
    const backend = { send: async ({ messages, onText }) => { onText(REPLY); return { text: REPLY, lastText: REPLY, messages, stopReason: 'end_turn' }; } };
    const chat = s.startAsk({ backend });
    await chat.sendLine('How?');
    const channel = new Emu.MemoryChannel();
    s.startChat({ backend, channel, firmware: FIRMWARE });
    const bytes = [];
    for (let b; (b = channel.poll()) != null;) bytes.push(b);
    const shown = Buffer.from(bytes).toString('latin1');
    check('full screen: the replayed conversation reaches the chat screen as plain text (no **, #, ` or fence)',
      shown.includes('> How?\r\n') && shown.includes('Fix\r\n') && shown.includes('Use RUN and then LIST:') && shown.includes('  10 PRINT "A"') && shown.includes('1. one')
      && !/\*\*|#|`/.test(shown), JSON.stringify(shown));
  }

  console.log(`\n${n - fail}/${n} markdown checks passed`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.error('test crashed:', e); process.exitCode = 1; });
