/*
 * Claude's replies as Markdown, browser-free. Two uses:
 *   - parseMarkdown(text): a tree the side panel draws with createElement and textContent only (js/ui/ask.js,
 *     drawMarkdown). The tree holds text, never markup: raw HTML in a reply stays text, and a link stays the text it
 *     was typed as ([x](url) is not parsed), so nothing the model writes can become an element, an attribute or a URL.
 *   - plainText(text) and PlainStream: the same reply for the chat firmware's screen (full screen), where markers would
 *     print as they are: **x**, *x*, `x` become x; a heading's #s go; fence lines are dropped and the code under them
 *     is indented 2 spaces; list markers are kept. PlainStream does it to a reply as it streams, a line at a time (the
 *     firmware lays a line out only when it ends anyway).
 *
 * The tree:
 *   blocks: [{ type: 'p', children }, { type: 'heading', level, children }, { type: 'code', lang, text },
 *            { type: 'ul', items }, { type: 'ol', start, items }]     (an item is a list of blocks)
 *   inline: [{ type: 'text', text }, { type: 'code', text }, { type: 'strong', children }, { type: 'em', children }]
 * A fence that is not closed is code to the end (a reply still streaming draws its code block as it comes). Emphasis
 * that is not closed stays as the characters typed. A paragraph's line breaks stay in its text ('\n').
 */

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^`\s]*)[^`]*$/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const ITEM = /^( {0,3})([-*+]|\d{1,9}[.)])(?:[ \t]+(.*)|[ \t]*$)/;
const blank = (s) => !s.trim();

// the inline content of a run of text
export function parseInline(s) {
  const out = [];
  const text = (t) => { if (!t) return; const last = out[out.length - 1]; if (last && last.type === 'text') last.text += t; else out.push({ type: 'text', text: t }); };
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    // a backslash before punctuation is that character
    if (c === '\\' && i + 1 < s.length && /[!-/:-@[-`{-~]/.test(s[i + 1])) { text(s[i + 1]); i += 2; continue; }
    if (c === '`') {
      const run = runOf(s, i, '`'), close = codeClose(s, i + run, run);
      if (close < 0) { text(s.slice(i, i + run)); i += run; continue; }
      let code = s.slice(i + run, close).replace(/\n/g, ' ');
      if (code.length > 1 && code[0] === ' ' && code[code.length - 1] === ' ' && code.trim()) code = code.slice(1, -1);
      out.push({ type: 'code', text: code });
      i = close + run;
      continue;
    }
    if (c === '*' || c === '_') {
      const run = runOf(s, i, c);
      // (an underscore inside a word is a letter: snake_case stays as it is)
      const inWord = c === '_' && i > 0 && /[A-Za-z0-9]/.test(s[i - 1]);
      // (three: bold and italic at once, closed by three)
      if (run >= 3 && !inWord) {
        const e3 = emphasisClose(s, i + 3, c, 3);
        if (e3 >= 0) { out.push({ type: 'strong', children: [{ type: 'em', children: parseInline(s.slice(i + 3, e3)) }] }); i = e3 + 3; continue; }
      }
      const n = run >= 2 ? 2 : 1;
      const end = inWord ? -1 : emphasisClose(s, i + n, c, n);
      if (end >= 0) {
        out.push({ type: n === 2 ? 'strong' : 'em', children: parseInline(s.slice(i + n, end)) });
        i = end + n;
        continue;
      }
      // (no close for two: perhaps one closes; else the whole run is text)
      if (n === 2 && !inWord) {
        const one = emphasisClose(s, i + 1, c, 1);
        if (one >= 0) { out.push({ type: 'em', children: parseInline(s.slice(i + 1, one)) }); i = one + 1; continue; }
      }
      text(s.slice(i, i + run)); i += run;
      continue;
    }
    text(c); i++;
  }
  return out;
}
const runOf = (s, i, c) => { let n = 0; while (s[i + n] === c) n++; return n; };
// the start of the backtick run of exactly `run` that closes a code span opened before `from`, or -1
function codeClose(s, from, run) {
  for (let j = from; j < s.length;) {
    if (s[j] !== '`') { j++; continue; }
    const r = runOf(s, j, '`');
    if (r === run) return j;
    j += r;
  }
  return -1;
}
// the closing delimiter (n of c) for emphasis opened just before `from`: the content is not empty and does not start
// or end with a space; code spans and escapes inside it are skipped; for one *, a ** inside is a strong of its own
function emphasisClose(s, from, c, n) {
  if (from >= s.length || /\s/.test(s[from])) return -1;
  for (let j = from; j < s.length;) {
    const ch = s[j];
    if (ch === '\\') { j += 2; continue; }
    if (ch === '`') { const r = runOf(s, j, '`'), e = codeClose(s, j + r, r); j = e < 0 ? j + r : e + r; continue; }
    if (ch !== c) { j++; continue; }
    const r = runOf(s, j, c);
    if (j > from && !/\s/.test(s[j - 1])) {
      // (an underscore closes only at a word's end)
      const wordAfter = c === '_' && /[A-Za-z0-9]/.test(s[j + r] || '');
      if (!wordAfter) {
        if (n === 3 && r >= 3) return j;
        if (n === 2 && r >= 2) return j;
        if (n === 1 && r === 1) return j;
        if (n === 1 && r >= 3) return j;
      }
    }
    if (n !== 2 && r === 2) {
      // a strong inside the em: skip to its close
      const e = emphasisClose(s, j + 2, c, 2);
      j = e < 0 ? j + 2 : e + 2;
      continue;
    }
    j += r;
  }
  return -1;
}

// the blocks of a reply (or of a list item's lines)
export function parseMarkdown(src) {
  const lines = String(src == null ? '' : src).replace(/\r\n?/g, '\n').split('\n');
  return blocks(lines);
}
function blocks(lines) {
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (blank(line)) { i++; continue; }
    const f = FENCE.exec(line);
    if (f) {
      const mark = f[1], body = [];
      i++;
      while (i < lines.length) {
        const m = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(lines[i]);
        if (m && m[1][0] === mark[0] && m[1].length >= mark.length) { i++; break; }
        body.push(lines[i]); i++;
      }
      out.push({ type: 'code', lang: f[2] || '', text: body.join('\n') });
      continue;
    }
    const h = HEADING.exec(line);
    if (h) { out.push({ type: 'heading', level: h[1].length, children: parseInline((h[2] || '').trim()) }); i++; continue; }
    const it = ITEM.exec(line);
    if (it) { i = list(lines, i, out); continue; }
    // a paragraph: up to a blank line or the start of another block
    const para = [];
    while (i < lines.length && !blank(lines[i]) && !FENCE.test(lines[i]) && !HEADING.test(lines[i]) && !ITEM.test(lines[i])) { para.push(lines[i].trim()); i++; }
    out.push({ type: 'p', children: parseInline(para.join('\n')) });
  }
  return out;
}
const ordered = (marker) => /\d/.test(marker[0]);
// a list from lines[i]: its items while the markers are of one kind (- * + share one; 1. and 1) are each their own),
// an item's own lines being those indented under it; -> the index after the list
function list(lines, i, out) {
  const first = ITEM.exec(lines[i]), kind = ordered(first[2]) ? first[2].slice(-1) : '-';
  const node = ordered(first[2]) ? { type: 'ol', start: parseInt(first[2], 10), items: [] } : { type: 'ul', items: [] };
  while (i < lines.length) {
    const m = ITEM.exec(lines[i]);
    if (!m || (ordered(m[2]) ? m[2].slice(-1) : '-') !== kind) break;
    const indent = m[1].length + m[2].length + 1;
    const own = [m[3] || ''];
    i++;
    // the item's lines: indented under it, or (a lazy line) a paragraph's next line; a blank line goes on only if
    // what follows it is indented under the item
    while (i < lines.length) {
      const l = lines[i], lead = l.length - l.trimStart().length;
      if (blank(l)) {
        let k = i; while (k < lines.length && blank(lines[k])) k++;
        if (k < lines.length && lines[k].length - lines[k].trimStart().length >= indent) { while (i < k) { own.push(''); i++; } continue; }
        break;
      }
      if (lead >= indent) { own.push(l.slice(Math.min(lead, indent))); i++; continue; }
      if (ITEM.test(l) || FENCE.test(l) || HEADING.test(l)) break;
      // (a lazy continuation of the item's last paragraph)
      if (!blank(own[own.length - 1])) { own.push(l.trim()); i++; continue; }
      break;
    }
    node.items.push(blocks(own));
    // a blank line between items keeps the list going
    let k = i; while (k < lines.length && blank(lines[k])) k++;
    if (k > i && k < lines.length) { const n = ITEM.exec(lines[k]); if (n && (ordered(n[2]) ? n[2].slice(-1) : '-') === kind) i = k; }
  }
  out.push(node);
  return i;
}

// ---------------- plain text for the chat screen ----------------
// the text of inline content, markers gone
export function inlineText(nodes) {
  return nodes.map((n) => (n.type === 'text' || n.type === 'code' ? n.text : inlineText(n.children))).join('');
}
const stripInline = (s) => inlineText(parseInline(s));

// A reply, a line at a time, as the chat screen shows it. push(delta) -> the text of the lines it completed (each with
// the line ending it came with); flush() -> the line still open, converted (a turn ending, or a status line of the
// page's coming next). The state across lines is whether a fence is open.
export class PlainStream {
  constructor() { this.buf = ''; this.fence = null; }
  push(delta) {
    this.buf += String(delta);
    let out = '';
    for (let nl; (nl = this.buf.search(/\r\n|\n|\r(?!$)/)) >= 0;) {
      const end = this.buf.startsWith('\r\n', nl) ? 2 : 1;
      const line = this.line(this.buf.slice(0, nl));
      if (line != null) out += line + this.buf.slice(nl, nl + end);
      this.buf = this.buf.slice(nl + end);
    }
    return out;
  }
  flush() {
    const rest = this.buf;
    this.buf = '';
    if (!rest) return '';
    const line = this.line(rest.replace(/\r$/, ''));
    return line == null ? '' : line + (rest.endsWith('\r') ? '\r' : '');
  }
  // one line -> its text, or null for a line that is dropped (a fence)
  line(l) {
    if (this.fence) {
      const m = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(l);
      if (m && m[1][0] === this.fence[0] && m[1].length >= this.fence.length) { this.fence = null; return null; }
      return `  ${l}`;
    }
    const f = FENCE.exec(l);
    if (f) { this.fence = f[1]; return null; }
    const h = HEADING.exec(l);
    if (h) return stripInline((h[2] || '').trim());
    const it = ITEM.exec(l);
    if (it) return `${it[1]}${it[2]} ${stripInline(it[3] || '')}`;
    const lead = l.slice(0, l.length - l.trimStart().length);
    return lead + stripInline(l.trimStart());
  }
}
export function plainText(md) {
  const p = new PlainStream();
  return p.push(String(md == null ? '' : md)) + p.flush();
}
