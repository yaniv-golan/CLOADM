/*
 * Wait conditions, one model for every surface: the command line's --wait-for and --hold ...:until= (and scripts) as
 * text, the MCP server's `until` as an object (docs/automation.md, docs/mcp.md):
 *   text:TEXT, text/i:TEXT   { text, ignore_case }  a plain substring of the screen's rows joined by "\n" (no patterns: a
 *                                                   regular expression tested every frame can backtrack for seconds)
 *   mem:ADDR=VALUE           { address, value }     a byte holds a value
 *   pc:ADDR, pc:LABEL        { pc }                 the PC reaches it; a label loaded now wins over bare hex
 *   tape:stopped, tape:end   { tape }               the motor is off, or the last byte has played
 *   screen:changed           { screen: "changed" }  the screen differs from when the wait began
 * Addresses are read by the surface's own reader, passed in.
 */
import { screenTextTool } from './claude/readtools.js';

export const UNTIL_TEXT_MAX = 100;   // characters of text a text condition takes
export const TAPE_STATES = Object.freeze(['stopped', 'end']);
export const SCREEN_STATES = Object.freeze(['changed']);

export const UNTIL_KEYS = Object.freeze(['text', 'ignore_case', 'address', 'value', 'pc', 'screen', 'tape']);

// a condition that cannot be read: each surface says it its own way
export class ConditionError extends Error {}
const fail = (message) => { throw new ConditionError(message); };

const textIn = (t, what) => {
  if (typeof t !== 'string' || !t || t.length > UNTIL_TEXT_MAX) fail(`${what}: 1 to ${UNTIL_TEXT_MAX} characters of text`);
  return t;
};
// the command line's \n and \\
const unescape = (t) => t.replace(/\\(\\|n)/g, (m, c) => (c === 'n' ? '\n' : '\\'));
const escape = (t) => t.replace(/\\/g, '\\\\').replace(/\n/g, '\\n');

// the command line's text -> a condition (address and byte: its number readers)
export function conditionFromText(text, { address, byte }) {
  const m = /^(text|text\/i|mem|pc|tape|screen):([\s\S]+)$/.exec(String(text));
  if (!m) fail(`a condition is text:TEXT, text/i:TEXT, mem:ADDRESS=VALUE, pc:ADDRESS (or a label), tape:stopped, tape:end or screen:changed, not "${text}"`);
  const [, kind, rest] = m;
  if (kind === 'text' || kind === 'text/i') return { kind: 'text', text: textIn(unescape(rest), kind), ignoreCase: kind === 'text/i' };
  if (kind === 'mem') {
    const mv = /^([^=]+)=(.+)$/.exec(rest);
    if (!mv) fail(`mem: expected ADDRESS=VALUE, not "${rest}"`);
    return { kind: 'mem', address: address(mv[1].trim()), value: byte(mv[2].trim()) };
  }
  if (kind === 'pc') return { kind: 'pc', ref: rest.trim() };
  if (kind === 'tape') { if (!TAPE_STATES.includes(rest)) fail(`tape: is stopped or end, not "${rest}"`); return { kind: 'tape', tape: rest }; }
  if (!SCREEN_STATES.includes(rest)) fail(`screen: is changed, not "${rest}"`);
  return { kind: 'screen', screen: rest };
}

// the MCP server's object -> a condition (address(v, name): its address reader)
export function conditionFromObject(u, { address }) {
  if (typeof u !== 'object' || u === null || Array.isArray(u)) fail('until must be an object');
  const extra = Object.keys(u).filter((k) => !UNTIL_KEYS.includes(k));
  if (extra.length) fail(`until has no ${extra.map((k) => `"${k}"`).join(', ')} (it takes ${UNTIL_KEYS.join(', ')})`);
  const kinds = [u.text != null, u.address != null || u.value != null, u.pc != null, u.tape != null, u.screen != null].filter(Boolean).length;
  if (kinds !== 1) fail('until takes one condition: text, address with value, pc, tape, or screen');
  if (u.ignore_case != null && (u.text == null || typeof u.ignore_case !== 'boolean')) fail('until.ignore_case is true or false, and goes with until.text');
  if (u.text != null) return { kind: 'text', text: textIn(u.text, 'until.text'), ignoreCase: u.ignore_case === true };
  if (u.screen != null) { if (!SCREEN_STATES.includes(u.screen)) fail(`until.screen is "changed", not ${JSON.stringify(u.screen)}`); return { kind: 'screen', screen: u.screen }; }
  if (u.tape != null) { if (!TAPE_STATES.includes(u.tape)) fail(`until.tape is "stopped" or "end", not ${JSON.stringify(u.tape)}`); return { kind: 'tape', tape: u.tape }; }
  if (u.pc != null) {
    if (typeof u.pc !== 'number' && (typeof u.pc !== 'string' || !u.pc.trim())) fail(`until.pc: ${JSON.stringify(u.pc)} is not an address or a label`);
    return { kind: 'pc', ref: typeof u.pc === 'number' ? address(u.pc, 'until.pc') : u.pc.trim() };
  }
  if (u.address == null || u.value == null) fail('a memory condition needs address and value');
  if (!Number.isInteger(u.value) || u.value < 0 || u.value > 255) fail(`until.value: ${JSON.stringify(u.value)} is not a whole number from 0 to 255`);
  return { kind: 'mem', address: address(u.address, 'until.address'), value: u.value };
}

// a pc condition with its address, when the wait starts (a label loaded now, in any case, else address()); others as they are
export function resolvePc(c, labels, address) {
  if (c.kind !== 'pc' || c.address !== undefined) return c;
  if (typeof c.ref === 'number') return { kind: 'pc', address: c.ref };
  const prefixed = /^(\$|0x)/i.test(c.ref), at = prefixed ? undefined : lookupSymbol(labels, c.ref);
  if (at !== undefined) return { kind: 'pc', address: at, label: c.ref };
  try { return { kind: 'pc', address: address(c.ref) }; } catch (e) {
    if (prefixed || !/^[A-Za-z_.@][\w.@$]*$/.test(c.ref)) throw e;
    throw Object.assign(new ConditionError(`no label ${c.ref} (${labels && labels.size ? `${labels.size} are loaded` : 'none are loaded'}: an assembly or a symbol map gives them)`), { addressError: e });
  }
}

// a label in a symbol map (an assembly's, or one --symbols read): its exact name, else the one name that matches whatever
// the case (the assembler upper-cases its labels); undefined when none does, or more than one
export function lookupSymbol(symbols, name) {
  if (!symbols) return undefined;
  if (symbols.has(name)) return symbols.get(name);
  const up = name.toUpperCase(), hits = [...symbols].filter(([k]) => k.toUpperCase() === up);
  return hits.length === 1 ? hits[0][1] : undefined;
}
const hex = (v, d) => `$${v.toString(16).toUpperCase().padStart(d, '0')}`;
// the command line's form
export function conditionText(c) {
  if (c.kind === 'text') return `text${c.ignoreCase ? '/i' : ''}:${escape(c.text)}`;
  if (c.kind === 'mem') return `mem:${hex(c.address, 4)}=${hex(c.value, 2)}`;
  if (c.kind === 'pc') return `pc:${c.label || (c.address !== undefined ? hex(c.address, 4) : c.ref)}`;
  return `${c.kind}:${c.kind === 'tape' ? c.tape : c.screen}`;
}

// what screen:changed compares: a text screen's characters (a VDG semigraphics block by its shape, not its colour, so
// BASIC's blinking cursor is no change), or a graphics screen's pixels and palette
function screenSignature(s, picture) {
  const r = screenTextTool(s.chatTarget());
  if (r.text) {
    if (!/6847/.test(r.mode) || r.base == null) return JSON.stringify([r.mode, r.lines, r.attributes || null]);
    let cells = r.mode;
    for (let i = 0; i < r.cols * 16; i++) { const b = s.readByte((r.base + i) & 0xFFFF); cells += String.fromCharCode(b & 0x80 ? b & 0x8F : b); }
    return cells;
  }
  const f = picture();
  return { data: f.data.slice(), table: f.table.slice() };
}
const sameArray = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const sameSignature = (a, b) => (typeof a === 'string' || typeof b === 'string' ? a === b : sameArray(a.data, b.data) && sameArray(a.table, b.table));

// condition c (pc resolved) on Session s from now -> holds(); picture(): the frame a screenshot shows
export function conditionTest(s, c, { picture = () => s.shownMachine.render() } = {}) {
  if (c.kind === 'text') {
    const fold = c.ignoreCase ? (t) => t.toUpperCase() : (t) => t, want = fold(c.text);
    return () => { const r = screenTextTool(s.chatTarget()); return !!r.text && fold(r.lines.join('\n')).includes(want); };
  }
  if (c.kind === 'mem') return () => s.readByte(c.address) === c.value;
  if (c.kind === 'pc') return () => s.shownMachine.cpu.pc === c.address;
  if (c.kind === 'tape') {
    if (!s.shownMachine.deck.tape) fail('there is no tape in the deck');
    const end = c.tape === 'end';
    return () => { const st = s.tapeStatus(); return !!st && (end ? st.atEnd : !st.motor); };
  }
  const was = screenSignature(s, picture);
  return () => !sameSignature(was, screenSignature(s, picture));
}
// read from the screen (the picture is a frame behind video memory)
export const onScreen = (c) => c.kind === 'text' || c.kind === 'screen';
