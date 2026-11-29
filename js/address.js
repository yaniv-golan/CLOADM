/*
 * An address as a person or an agent writes it: ONE reader for the command line, the MCP server and the run tool.
 *   a JSON number        0-65535, as it is
 *   "$C000", "0xC000"    hexadecimal
 *   "49152"              bare digits: DECIMAL (the same as the number 49152)
 *   "LOOP"               a label, when a symbol table is loaded (an assembly's, or a symbol map's), in any letter case;
 *                        a label wins over every other reading ("BEEF" is the label BEEF when there is one)
 *   "C000"               hex digits with no prefix: refused, naming $C000 and 0xC000 (never guessed)
 *
 *   readAddress(v, { labels, max }) -> the address (max: the largest it may be, default 65535)
 * A refusal is an AddressError: `bareHex` is set for hex digits with no prefix (the command line says more: in a
 * shell, $C000 unquoted loses its $ and its first digit), `label` for a name that is no loaded label.
 */
export class AddressError extends Error {}

// a label in a symbol map (an assembly's, or one read from a file): its exact name, else the one name that matches
// whatever the case (the assembler upper-cases its labels); undefined when none does, or more than one
export function lookupSymbol(symbols, name) {
  if (!symbols) return undefined;
  if (symbols.has(name)) return symbols.get(name);
  const up = name.toUpperCase(), hits = [...symbols].filter(([k]) => k.toUpperCase() === up);
  return hits.length === 1 ? hits[0][1] : undefined;
}

export function readAddress(v, { labels = null, max = 0xFFFF } = {}) {
  const inRange = (n, shown) => {
    if (!Number.isInteger(n) || n < 0 || n > max) throw new AddressError(`${shown} is not an address from 0 to ${max} ($${max.toString(16).toUpperCase()})`);
    return n;
  };
  if (typeof v === 'number') return inRange(v, String(v));
  if (typeof v !== 'string' || !v.trim()) throw new AddressError(`${JSON.stringify(v)} is not an address`);
  const t = v.trim(), hex = /^(?:\$|0x)([0-9a-f]+)$/i.exec(t);
  if (hex) return inRange(parseInt(hex[1], 16), `"${t}"`);
  const at = lookupSymbol(labels, t);
  if (at !== undefined) return inRange(at, `the label ${t}`);
  if (/^\d+$/.test(t)) return inRange(parseInt(t, 10), `"${t}"`);
  if (/^[0-9a-f]+$/i.test(t)) throw Object.assign(new AddressError(`"${t}" is hex with no prefix: write $${t.toUpperCase()} or 0x${t.toUpperCase()} (bare digits are decimal)`), { bareHex: t });
  if (/^[A-Za-z_.@][\w.@$]*$/.test(t)) throw Object.assign(new AddressError(`no label ${t} (${labels && labels.size ? `${labels.size} are loaded` : 'none are loaded'}: an assembly or a symbol map gives them)`), { label: t });
  throw new AddressError(`"${t}" is not an address ($hex, 0xhex, decimal digits or a label)`);
}
