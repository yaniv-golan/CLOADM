/*
 * A reply's Markdown drawn as elements (js/claude/markdown.js gives the tree). Built with createElement and
 * textContent only: no innerHTML, insertAdjacentHTML, outerHTML or DOMParser ever touches the model's text, so
 * whatever it writes (HTML, a script, a javascript: link) is shown as the characters it is. The tree has no link node:
 * a link is the text it was typed as, never an anchor.
 *   paragraph -> p; heading -> p.md-h (bold); ul / ol (its start kept) -> li; fenced code -> pre > code (scrolls
 *   sideways inside itself); inline code -> code; strong -> strong; em -> em.
 */
import { parseMarkdown } from '../claude/markdown.js';

const make = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };

function inline(parent, nodes) {
  for (const n of nodes) {
    if (n.type === 'text') parent.append(document.createTextNode(n.text));
    else if (n.type === 'code') { const c = make('code'); c.textContent = n.text; parent.append(c); }
    else if (n.type === 'strong' || n.type === 'em') { const e = make(n.type); inline(e, n.children); parent.append(e); }
  }
}
function blocks(parent, list) {
  for (const b of list) {
    if (b.type === 'p') { const p = make('p'); inline(p, b.children); parent.append(p); }
    else if (b.type === 'heading') { const p = make('p', 'md-h'); inline(p, b.children); parent.append(p); }
    else if (b.type === 'code') {
      const pre = make('pre'), code = make('code');
      code.textContent = b.text;
      // (a block wider than the panel scrolls inside itself; a keyboard user reaches it to scroll it)
      pre.tabIndex = 0;
      pre.append(code);
      parent.append(pre);
    } else if (b.type === 'ul' || b.type === 'ol') {
      const l = make(b.type);
      if (b.type === 'ol') l.start = b.start;
      for (const item of b.items) {
        const li = make('li');
        // (an item of one paragraph is its text, not a paragraph inside the item)
        if (item.length === 1 && item[0].type === 'p') inline(li, item[0].children); else blocks(li, item);
        l.append(li);
      }
      parent.append(l);
    }
  }
}

// box's contents become the reply's; drawn again only when the text changed (a reply re-parsed on each delta)
const drawn = new WeakMap();
export function drawMarkdown(box, text) {
  if (drawn.get(box) === text) return;
  drawn.set(box, text);
  const frag = document.createDocumentFragment();
  blocks(frag, parseMarkdown(text));
  box.replaceChildren(frag);
}
