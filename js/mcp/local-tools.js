/*
 * The tools only the local MCP server offers (cli/mcp.js, and the command line's --mcp): they read or write files in
 * the media root, or debug in ways Claude's side panel has no room to list. Kept out of js/mcp/tools.js so the side
 * panel, which folds that file and everything it imports into its own view (connector/build.js), never carries them:
 * the view has a size limit. createLocalToolbox is createToolbox with these added, listed after its own.
 */
import { createToolbox } from './tools.js';
import { REGISTER_DIGITS } from '../debugger.js';
import { SymbolsError, parseSymbols } from '../asm/symbols.js';

export const PROFILE_ROWS = 30;          // rows profile's stop returns (the busiest)

export function addLocalTools({ add, get, fail, host, intIn, addressOf, hexAddr, str, PATH, withMachine, objectSchema, userDataGuard, untrusted }) {
  add('set_registers', {
    title: 'Set CPU registers',
    description: 'Set CPU registers (the command line\'s --set-registers): registers is { name: value }, names as registers gives them (pc, a, b, d, x, y, u, s, dp, cc; the 6309\'s too), values decimal or hex text ("$3000"). A value wider than its register is refused, never cut down. Returns the registers after.',
    inputSchema: withMachine(objectSchema({
      registers: { type: 'object', minProperties: 1, additionalProperties: { anyOf: [{ type: 'integer', minimum: 0 }, { type: 'string', pattern: '^(\\$|0x)?[0-9A-Fa-f]{1,8}$' }] }, description: 'register name -> value, e.g. { "pc": "$3000", "a": 5 }' },
    }, ['registers'])),
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    handler: (args) => {
      const m = get(args);
      userDataGuard(m);
      const regs = args.registers, d = m.session.debug, cpu = m.session.shownMachine.config.cpu;
      if (!regs || typeof regs !== 'object' || Array.isArray(regs) || !Object.keys(regs).length) throw fail('bad-argument', 'registers is an object of name: value, e.g. { "pc": "$3000" }');
      const values = {};
      for (const [k, v] of Object.entries(regs)) {
        const name = k.toLowerCase(), digits = name === 'cc' ? 2 : REGISTER_DIGITS[name];
        if (!digits || !Object.hasOwn(d.registers(), name)) throw fail('bad-argument', `the ${cpu} has no register "${k}" (it has ${Object.keys(d.registers()).join(', ')})`);
        const max = 16 ** digits - 1;
        const n = typeof v === 'number' ? v : typeof v === 'string' && /^(\$|0x)?[0-9a-f]{1,8}$/i.test(v.trim()) ? parseInt(v.trim().replace(/^(\$|0x)/i, ''), 16) : NaN;
        if (!Number.isInteger(n) || n < 0 || n > max) throw fail('bad-argument', `${name}: ${JSON.stringify(v)} is not a value from 0 to ${max} (decimal, or "$hex")`);
        values[name] = n;
      }
      for (const [name, n] of Object.entries(values)) d.setRegister(name, n);
      return { cpu, registers: d.registers() };
    },
  });
  add('profile', {
    title: 'Profile where the CPU spends its time',
    description: `Where the CPU spends its time (the command line's --profile): start begins counting (mode "cycles", exact, or "samples", a PC every 1000 cycles) from now on as the machine runs; stop ends it and returns the ${PROFILE_ROWS} busiest rows, by label (assemble_and_load's or load_symbols') or by 256-byte page without labels, each with its share and how much of it is spin (a loop waiting on I/O or one byte) and what it polls. Returns {mode, total, halted, unattributed, rows, note}.`,
    inputSchema: withMachine(objectSchema({
      start: { type: 'string', enum: ['cycles', 'samples'], description: 'begin a profile in this mode (ends one under way)' },
      stop: { type: 'boolean', description: 'true: end the profile and return it' },
    })),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, readOnlyOk: true,
    handler: (args) => {
      const m = get(args);
      userDataGuard(m);
      if ((args.start == null) === (args.stop == null)) throw fail('bad-argument', 'give start (a mode) or stop: true, one of them');
      if (args.stop != null) {
        if (args.stop !== true) throw fail('bad-argument', 'stop is true');
        if (!m.profile) throw fail('bad-argument', 'no profile under way (start one first)');
        const r = m.profile.stop();
        m.profile = null;
        return Object.assign({ mode: r.mode, total: r.total, halted: r.halted, unattributed: r.unattributed, rows: r.rows.slice(0, PROFILE_ROWS).map((x) => Object.assign({}, x, { start: hexAddr(x.start), end: hexAddr(x.end) })) },
          r.rows.length > PROFILE_ROWS ? { more: r.rows.length - PROFILE_ROWS } : {}, r.note ? { note: r.note } : {}, (m.session.labels && m.session.labels.size) ? {} : { labels: 'none: rows are 256-byte pages; assemble_and_load or load_symbols gives labels' });
      }
      if (!['cycles', 'samples'].includes(args.start)) throw fail('bad-argument', `start is "cycles" or "samples", not ${JSON.stringify(args.start)}`);
      if (m.profile) m.profile.stop();
      m.profile = m.session.profile({ mode: args.start });
      return { profiling: args.start };
    },
  });
  add('printout', {
    title: 'Read what was printed',
    description: 'What the machine has printed so far through its printer port, as text (the page\'s Printer box; the command line\'s --printout). Returns {text, lines, bytes}.',
    inputSchema: withMachine(objectSchema({})),
    annotations: { readOnlyHint: true, openWorldHint: false }, readOnlyOk: true, untrustedOut: true,
    handler: (args) => {
      const m = get(args), s = m.session, text = s.printoutText();
      return Object.assign(untrusted({ text }), { lines: s.printoutLines(), bytes: text.length });
    },
  });
  add('load_symbols', {
    title: 'Load a symbol map',
    description: 'Read a symbol map from the media root (the lines assemble writes with a map, "NAME $ADDR", or an LWLINK or CMOC map) into the labels run_frames until.pc reaches by name and profile reports, in place of the ones assemble_and_load gave (the command line\'s --symbols). Returns {count}.',
    inputSchema: withMachine(objectSchema({ path: PATH('symbol map') }, ['path'])),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    handler: (args) => {
      const m = get(args), { name, bytes } = host.readMedia(str(args.path, 'path'));
      let map;
      try { map = parseSymbols(new TextDecoder().decode(bytes)); } catch (e) { if (e instanceof SymbolsError) throw fail('bad-media', `${name}: ${e.message}`); throw e; }
      m.session.setLabels(map);
      return { loaded: name, count: map.size };
    },
  });
}

// the local server's toolbox: createToolbox's tools and these (opts as createToolbox takes them)
export const createLocalToolbox = (host, opts = {}) => createToolbox(host, Object.assign({}, opts, { extend: addLocalTools }));
