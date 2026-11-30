/*
 * A wait condition as the command line writes it (js/conditions.js has the model, the MCP server's object form and the
 * test): text:TEXT, text/i:TEXT, mem:ADDR=VALUE, pc:ADDR|LABEL, tape:stopped|end, screen:changed. In the text, \n is a
 * newline and \\ a backslash. Its own module, as only the command line (and Node scripts) read it: Claude's side panel
 * carries js/conditions.js and not this.
 */
import { ConditionError, SCREEN_STATES, TAPE_STATES, checkUntilText } from './conditions.js';

const fail = (message) => { throw new ConditionError(message); };

// the command line's \n and \\
const unescape = (t) => t.replace(/\\(\\|n)/g, (m, c) => (c === 'n' ? '\n' : '\\'));
const escape = (t) => t.replace(/\\/g, '\\\\').replace(/\n/g, '\\n');

// the command line's text -> a condition (byte: its number reader, for mem's value)
export function conditionFromText(text, { byte }) {
  const m = /^(text|text\/i|mem|pc|tape|screen):([\s\S]+)$/.exec(String(text));
  if (!m) fail(`a condition is text:TEXT, text/i:TEXT, mem:ADDRESS=VALUE, pc:ADDRESS (or a label), tape:stopped, tape:end or screen:changed, not "${text}"`);
  const [, kind, rest] = m;
  if (kind === 'text' || kind === 'text/i') return { kind: 'text', text: checkUntilText(unescape(rest), kind), ignoreCase: kind === 'text/i' };
  if (kind === 'mem') {
    const mv = /^([^=]+)=(.+)$/.exec(rest);
    if (!mv) fail(`mem: expected ADDRESS=VALUE, not "${rest}"`);
    return { kind: 'mem', ref: mv[1].trim(), name: 'mem', value: byte(mv[2].trim()) };
  }
  if (kind === 'pc') return { kind: 'pc', ref: rest.trim(), name: 'pc' };
  if (kind === 'tape') { if (!TAPE_STATES.includes(rest)) fail(`tape: is stopped or end, not "${rest}"`); return { kind: 'tape', tape: rest }; }
  if (!SCREEN_STATES.includes(rest)) fail(`screen: is changed, not "${rest}"`);
  return { kind: 'screen', screen: rest };
}

const hex = (v, d) => `$${v.toString(16).toUpperCase().padStart(d, '0')}`;
// the command line's form
export function conditionText(c) {
  if (c.kind === 'text') return `text${c.ignoreCase ? '/i' : ''}:${escape(c.text)}`;
  if (c.kind === 'mem') return `mem:${c.label || (c.address !== undefined ? hex(c.address, 4) : c.ref)}=${hex(c.value, 2)}`;
  if (c.kind === 'pc') return `pc:${c.label || (c.address !== undefined ? hex(c.address, 4) : c.ref)}`;
  return `${c.kind}:${c.kind === 'tape' ? c.tape : c.screen}`;
}
