#!/usr/bin/env node
// cloadm: the emulator on the command line, for CI and coding agents. Plain Node (built-ins only), no build step:
// it drives the same Session the page does (js/session.js), headless, in emulated time only.
//
//   node cli/cloadm.js --machine coco --load examples/liza.json --type 'I need a holiday\n' --wait-for 'text:WHY DO YOU NEED' --screen
//
// Every option after the machine setup is a STEP, run in the order given; --script FILE reads the same steps from a
// file, one per line (`type I need a holiday\n`). --describe prints the whole interface as JSON (steps, exit and
// error codes). --mcp runs a Model Context Protocol server on stdio for coding agents, and --serve the same tools over
// JSON lines (cli/mcp.js, js/mcp/tools.js; docs/mcp.md). The
// guide is docs/automation.md. Exit codes: 0 success, 1 a condition failed (wait-for timed out, expect-* did not
// match), 2 usage error, 3 media or ROM error, 4 internal error; every error also has a stable `code`.
//
// Determinism: the machine runs whole emulated frames (Session.runFrames) with no wall clock anywhere (no turbo
// budget, no fast-tape pacing), as fast as the host can run them, so the same inputs give the same frames and sound.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const Emu = require('../js/emu.js');

const ROOT = path.join(__dirname, '..');
// The interface's version: it goes up when a step, a parameter, a result field or a code changes incompatibly.
const SCHEMA_VERSION = 1;
const EXIT = Object.freeze({ ok: 0, condition: 1, usage: 2, media: 3, internal: 4 });
const EXIT_TEXT = Object.freeze({ 0: 'success', 1: 'a condition failed', 2: 'usage error', 3: 'media or ROM error', 4: 'internal error' });
// error.code -> [kind (its exit code), what it means]. Stable: callers may branch on them.
const ERROR_CODES = Object.freeze({
  'bad-argument': ['usage', 'a step\'s argument is malformed or out of range'],
  'unknown-step': ['usage', 'no step or option of that name'],
  'setup-order': ['usage', 'a machine setup step after other steps'],
  'no-steps': ['usage', 'nothing to do'],
  'bad-option': ['usage', 'the model has no such option, or not that value'],
  untypable: ['usage', 'the machine\'s keyboard cannot type a character or key'],
  'cannot-read': ['media', 'a file could not be read'],
  'cannot-write': ['media', 'a file could not be written'],
  'bad-media': ['media', 'a file is not what the step needs (format, kind, assembly errors)'],
  'missing-roms': ['media', 'the ROMs given do not include what the model needs to boot'],
  'record-too-big': ['media', 'a record (AVI) recording reached the AVI 1.0 limit of 1 GiB (record-dir has none)'],
  'record-size-changed': ['media', 'the frame changed size during a recording (a CoCo 3 mode or monitor change)'],
  rejected: ['media', 'the machine refused the media or request (e.g. a BASIC program without BASIC, a disk on a machine with no drives)'],
  'bad-link': ['media', 'a share link that can\'t open: cut short, damaged, made by an older or a newer CLOADM, a short link removed, or no link at all (the message starts with which)'],
  'link-waiting': ['media', 'a link opened with open-link has not been run: type, hold and save-snapshot are refused until run-link, and while a moment or a file waits also frames, seconds, wait-for and step'],
  timeout: ['condition', 'a wait-for did not hold within its timeout'],
  'expect-failed': ['condition', 'an expect-* did not hold'],
  'keys-not-taken': ['condition', 'the machine did not read the typed keys within the timeout'],
  internal: ['internal', 'a bug in CLOADM: please report it'],
});
// The flags that are not steps, as data: --help, --describe and the parsers all read these tables, so a flag cannot be
// accepted without being documented (tests/cli-help.test.js holds every one to --help, --describe and docs/automation.md).
// The modes beside the steps: [flag, argument or null, what it does, apply(opts, value)]: parseArgs takes a mode only
// from this table, through its apply (a row without one, --mcp and --serve, is main()'s: it starts a server before the
// steps are parsed)
const MODE_FLAGS = [
  ['script', 'FILE', 'read steps from FILE (a .cloadmscript), one per line: "name argument" (# comments)', (o, file) => { o.steps.push(...readScript(file)); }],
  ['json', null, 'print one JSON object with every step\'s result instead of text', (o) => { o.json = true; }],
  ['describe', null, 'the whole interface as JSON: steps, the --assemble and server options, exit and error codes', (o) => { o.describe = true; }],
  ['mcp', null, 'a Model Context Protocol server on stdio for coding agents (docs/mcp.md)', null],
  ['serve', null, 'the same tools over JSON lines on stdin and stdout', null],
  ['list-machines', null, 'list the models and their options (with --json: as JSON)', (o) => { o.listMachines = true; }],
  ['help', null, 'this text', (o) => { o.help = true; }],
];
// the modes that start a server (main() runs them before any step is parsed): the rows with no apply
const SERVERS = MODE_FLAGS.filter((f) => !f[3]).map((f) => f[0]);
// --assemble FILE --out FILE [...]: assemble to a file and stop. [flag, argument or null (a switch), what it needs when
// the value is missing, what it does]
const ASSEMBLE_FORMATS = ['dragondos', 'decb', 'raw', 'cas', 'wav'];
const TAPE_FORMATS = ['cas', 'wav'];
const ASSEMBLE_FLAGS = [
  ['assemble', 'FILE', 'a file', 'the source to assemble to a file, then stop: no machine is built (--asm assembles and RUNS); INCLUDEs are read from its folder'],
  ['out', 'FILE', 'a file', 'where the binary or tape goes (required)'],
  ['cpu', '6809|6309|6803|7000', 'a CPU', 'the instruction set; with --machine, the model\'s default (and one the model has)'],
  ['machine', 'ID', 'a model id', 'the model to take the CPU and the format from'],
  ['format', ASSEMBLE_FORMATS.join('|'), 'a format', 'dragondos, decb (CoCo LOADM) or raw bytes, or a tape: cas or wav (default from --machine: Dragon dragondos, CoCo decb; required without --machine; the MC-10 and Alice take cas or wav only)'],
  ['map', 'FILE', 'a file', 'write "NAME $ADDR" lines, one per symbol, for --symbols'],
  ['name', 'NAME', 'a name', 'with --format cas or wav: the program\'s name on the tape (up to 8 printable ASCII characters; default the source\'s file name, upper case)'],
  ['square', null, null, 'with --format wav: a square wave instead of a sine'],
  ['json', null, null, 'print { ok, exit, assemble: { source, cpu, machine, format, out, size, load, exec, segments, map, tape } }'],
];
// --mcp | --serve [...]: [flag, argument or null, what it does, apply(o, value)]: parseServerArgs takes a flag only
// from this table (a value that says nothing, an unfilled launcher placeholder, comes in as null)
const SERVER_FLAGS = [
  ['roms', 'PATH', 'your ROM dumps: a file, a ROM pack .zip or a directory of them (repeatable)', (o, v) => { if (v) o.roms.push(v); }],
  ['media-root', 'DIR', 'the folder the tools read and write files under', (o, v) => { if (v) { if (o.mediaRoot) throw usage('one --media-root'); o.mediaRoot = v; } }],
  ['read-only', null, 'only the tools that leave input, memory and files alone', (o) => { o.readOnly = true; }],
  ['no-skills', null, 'serve no agent skill (--mcp; the plugin ships its own)', (o) => { o.skills = false; }],
];
// a help row: the flag column is 30 wide; a flag that fills it puts its text on the next line, so the two never run together
const HELP_COLUMN = 30;
const helpRow = (label, text) => (label.length <= HELP_COLUMN - 2 ? label.padEnd(HELP_COLUMN) : `${label}\n${' '.repeat(HELP_COLUMN)}`) + text;
const flagLabel = (indent, name, arg, optional = false) => `${indent}--${name}${arg ? ` ${optional ? `[${arg}]` : arg}` : ''}`;
const USAGE = ['node cli/cloadm.js [--json] [steps...]', 'node cli/cloadm.js [--json] --script FILE',
  'node cli/cloadm.js --assemble FILE --out FILE [--cpu C] [--machine ID] [--format dragondos|decb|raw|cas|wav] [--map FILE] [--name NAME] [--square] [--json]',
  'node cli/cloadm.js --describe', 'node cli/cloadm.js --list-machines [--json]', 'node cli/cloadm.js --help',
  `node cli/cloadm.js --mcp | --serve ${SERVER_FLAGS.map(([n, a]) => `[--${n}${a ? ` ${a}` : ''}]`).join(' ')}`];
// the 8-bit registers, as the debugger names them (js/debugger.js REGS); q is the 6309's 32, the rest are 16
const DEFAULT_TIMEOUT = 10;   // emulated seconds a wait-for (or the keys a type step queues) may take
const STEP_LIMIT = 100000;    // most instructions one `step` runs
const HOLD_LIMIT = 100000;    // most frames one `hold` runs
const TRACE_RING_LIMIT = Emu.DEBUG_LIMITS.trace; // most instructions trace-ring keeps
// --wav: 16-bit mono PCM at WAV_RATE. A sample is the machine's sound level averaged over the sample's time window
// (the page's own output stage, js/host/audio.js AudioOutput, without its DC-blocking filter), times WAV_SCALE: the
// 6-bit DAC's step is 320 (DAC value d is 320 x d, at most 20160) and the single-bit output adds 10240 (32 DAC steps).
const WAV_RATE = Emu.WAV_RATE;
const SERIAL_TRACE_LIMIT = 65536;   // --serial-trace: the events kept (the newest)
const DISK_TRACE_LIMIT = 65536;     // --disk-trace: the events kept (the newest)
const WAV_SCALE = Emu.RECORD_SCALE;
// --record: an AVI 1.0 file (js/media/avi.js) of every frame and its sound (the --wav samples); --record-dir: the
// same as PNGs, a WAV and an ffconcat list
const RECORD_LIMIT = Emu.AVI_LIMIT;

class CliError extends Error {
  constructor(code, message, extra = {}) {
    super(message);
    this.code = code;
    this.kind = ERROR_CODES[code][0];
    Object.assign(this, extra);
  }
}
const usage = (msg, code = 'bad-argument') => new CliError(code, msg);
const media = (msg, code = 'bad-media') => new CliError(code, msg);

// ---------------- argument values ----------------
// [N=]REST: a drive 0-3 (default 0) and what follows it
const drivePrefix = (t) => { const m = /^([0-3])=(.+)$/.exec(t); return m ? { drive: +m[1], rest: m[2] } : { drive: 0, rest: t }; };
// Hex digits with a letter and no prefix (no decimal number, and no $ or 0x hex): refused, naming both prefixes (bare
// digits are decimal: js/address.js). On the command line it is also what a shell leaves of $hex unquoted: "$4D24" is
// the variable $4 (one digit) and then D24, so the message there says to quote the $ and to check the whole value is
// there. In a script nothing shell-parses the line. -> the message for one or the other; parseArg and resolved pick
// by where the step came from (a --name or a script's file:line).
const bareHex = (t) => /^[0-9a-f]+$/i.test(t) && /[a-f]/i.test(t);
function bareHexMessage(t, what, script) {
  const T = t.toUpperCase(), said = `"${t}" is hex with no prefix: write $${T} or 0x${T} (bare digits are decimal).`;
  return script ? said : `${said} In a shell, quote the $ ('$${T}'): unquoted, the shell takes it and the digit after it, so check the ${what} is whole.`;
}
// the error number() throws for bare hex: the command line's message, and what parseArg needs to give a script's
function bareHexError(t, what) { return Object.assign(usage(bareHexMessage(t, what, false)), { bareHex: { text: t, what } }); }
// An address or byte: 0xhex, $hex or decimal (a number is taken as it is).
function number(text, what, max) {
  if (typeof text === 'number') {
    if (!Number.isInteger(text) || text < 0 || text > max) throw usage(`${what} ${text} is not a whole number from 0 to ${max}`);
    return text;
  }
  const t = String(text).trim();
  const m = /^(?:\$|0x)([0-9a-f]+)$/i.exec(t) || /^(\d+)$/.exec(t);
  const v = m ? parseInt(m[1], m[0] === m[1] ? 10 : 16) : NaN;
  if (!m && bareHex(t)) throw bareHexError(t, what);
  if (!Number.isInteger(v) || v < 0 || v > max) throw usage(`${what} "${text}" is not a number from 0 to ${max} (0xhex, '$hex' or decimal)`);
  return v;
}
// an address: js/address.js's reader, the MCP server's too ($hex, 0xhex, decimal digits, a label; hex with no prefix
// refused). The labels come from --asm and --symbols as the run goes, so a step whose address may be a label (a name, or
// hex digits with no prefix, which a label of that name would win over) is read again when it runs (Runner.run), with
// the labels it has then: until then LABELS is null and such an address is LATER
let LABELS = null;
const LATER = Symbol('read when the step runs');
function address(t) {
  try { return Emu.readAddress(typeof t === 'string' ? t.trim() : t, { labels: LABELS }); } catch (e) {
    if (!(e instanceof Emu.AddressError)) throw e;
    if (LABELS === null && (e.label || e.bareHex)) throw LATER;
    if (e.bareHex) throw bareHexError(e.bareHex, 'address');
    throw usage(`address: ${e.message.replace(/: an assembly or a symbol map gives them\)$/, '; --asm and --symbols give them)')}`);
  }
}
const byte = (t) => number(t, 'value', 0xFF);
function positive(text, what, { integer = false } = {}) {
  const v = Number(text);
  if (!(v > 0) || !Number.isFinite(v) || (integer && !Number.isInteger(v))) throw usage(`${what} must be a positive ${integer ? 'whole ' : ''}number, not "${text}"`);
  return v;
}
// /source/flags, or a plain regular expression source
function regex(text) {
  const m = /^\/([\s\S]*)\/([a-z]*)$/.exec(text);
  try { return m ? new RegExp(m[1], m[2]) : new RegExp(text); } catch (e) { throw usage(`not a regular expression: ${text} (${e.message})`); }
}
// ADDR=VALUE
function memTest(text) {
  const m = /^([^=]+)=(.+)$/.exec(text);
  if (!m) throw usage(`expected ADDRESS=VALUE, not "${text}"`);
  return { address: address(m[1]), value: byte(m[2]) };
}
// a wait condition (js/conditions.js, the MCP server's `until` in the command line's words): text:TEXT, text/i:TEXT,
// mem:ADDR=VALUE, pc:ADDR or pc:LABEL (looked up when the wait runs), tape:stopped|end, screen:changed
function condition(text) {
  try { return Emu.conditionFromText(text, { address, byte }); } catch (e) { if (e instanceof Emu.ConditionError) throw usage(e.message); throw e; }
}
// Text to type. \n (or \r) is ENTER, \\ a backslash, {NAME} a key that is no character: ENTER, BREAK, CLEAR, UP,
// DOWN, LEFT, RIGHT, SPACE. A real newline is ENTER too. Returns a list of characters and { key } items.
const KEY_NAMES = ['ENTER', 'BREAK', 'CLEAR', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'SPACE'];
function typed(text) {
  const out = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\' && i + 1 < text.length) {
      const n = text[++i];
      if (n === 'n' || n === 'r') out.push('\n');
      else if (n === '\\' || n === '{') out.push(n);
      else throw usage(`unknown escape \\${n} in typed text (\\n is ENTER, \\\\ a backslash, \\{ a brace)`);
      continue;
    }
    if (ch === '{') {
      const end = text.indexOf('}', i);
      const name = end > i ? text.slice(i + 1, end).toUpperCase() : '';
      if (!KEY_NAMES.includes(name)) throw usage(`unknown key {${text.slice(i + 1, end > i ? end : i + 12)}} in typed text (keys: ${KEY_NAMES.map((k) => `{${k}}`).join(' ')})`);
      out.push(name === 'ENTER' ? '\n' : name === 'SPACE' ? ' ' : { key: name });
      i = end;
      continue;
    }
    out.push(ch === '\r' ? '\n' : ch);
  }
  return out;
}

// ---------------- the steps ----------------
// name -> { arg: the argument's syntax (null: none), parse(text) -> value, setup: a machine setup step (before the
//   machine is built), help, example }
const STEPS = {
  machine: {
    arg: 'ID', setup: true, help: 'the model (default dragon64); list-machines lists them', example: '--machine coco3',
    parse: (t) => { if (!Emu.profiles[t]) throw usage(`no machine "${t}" (--list-machines lists them)`, 'bad-option'); return t; },
  },
  option: {
    arg: 'KEY=VALUE', setup: true, help: 'a machine option, e.g. ram=16, cpu=6309, becker=true (repeatable)', example: '--option ram=16',
    parse: (t) => { const m = /^([a-zA-Z0-9]+)=(.+)$/.exec(t); if (!m) throw usage(`an option is KEY=VALUE, not "${t}"`); return { key: m[1], value: m[2] }; },
  },
  roms: {
    arg: 'PATH', setup: true, help: 'your ROM dumps: a file, a ROM pack .zip or a directory of them (repeatable); never bundled', example: '--roms ~/roms',
    parse: (t) => t,
  },
  'no-roms': { arg: null, setup: true, help: 'run the built-in firmware (machine code only) even with ROMs given', example: '--no-roms' },
  'fast-cas': { arg: null, setup: true, help: 'load .cas programs straight into memory instead of through BASIC\'s CLOAD', example: '--fast-cas' },
  timeout: {
    arg: 'SECONDS', help: `emulated seconds the following wait-for and type steps may take (default ${DEFAULT_TIMEOUT})`, example: '--timeout 30',
    parse: (t) => positive(t, 'timeout'),
  },
  'load-snapshot': {
    arg: 'FILE', help: 'open a snapshot (.cloadm), switching machine if it was taken on another', example: '--load-snapshot mid.cloadm',
    parse: (t) => t,
  },
  load: {
    arg: 'FILE', help: `load and run a binary, .cas, .wav, cartridge or BASIC listing, as dropping it on the page; a disk image goes in drive 0. A program card (.json), or a file with one beside it (game.bin and game.json), runs as its card says. The programs CLOADM brings, by their card's path (from any folder; no ROMs needed): ${Emu.PROGRAM_INDEX.map((e) => e.path).join(', ')}`, example: '--load examples/liza.json',
    parse: (t) => t,
  },
  asm: {
    arg: 'FILE', help: 'assemble a source file with the bundled assembler (for this machine\'s CPU) and run it', example: '--asm hello.asm',
    parse: (t) => ({ file: t }),
  },
  symbols: {
    arg: 'FILE', help: 'read a symbol map (--assemble --map\'s "NAME $ADDR" lines, or an LWLINK or CMOC map) into the labels --disasm shows and --wait-for pc:LABEL reaches, replacing the ones --asm gave', example: '--symbols game.map',
    parse: (t) => t,
  },
  cart: { arg: 'FILE', help: 'plug in a cartridge ROM image (an error if the file is not one)', example: '--cart pak.rom', parse: (t) => t },
  tape: { arg: 'FILE', help: 'put a .cas or .wav in the cassette deck without loading it (then type CLOAD)', example: '--tape game.cas', parse: (t) => t },
  disk: {
    arg: '[N=]FILE[:wp]', help: 'mount a disk image (VDK, JVC/DSK, DMK) in drive N (default 0), write-protected with :wp; without your disk ROM, on the disk controller alone (for programs that read the disk directly). The file is never written: --save-disk writes what the machine wrote', example: '--disk 1=data.dsk:wp',
    parse: (t) => { const wp = /:wp$/.test(t), r = drivePrefix(wp ? t.slice(0, -3) : t); return { drive: r.drive, file: r.rest, writeProtected: wp }; },
  },
  'new-disk': {
    arg: '[N=]FORMAT[:TRACKS[:SIDES]]', help: 'put a new, empty disk in drive N (default 0): vdk, jvc or dmk, the tracks and sides the drive takes (default: the first size the page offers for the machine\'s disk system); the MCP server\'s new_disk', example: '--new-disk 1=vdk:40:2',
    parse: (t) => {
      const r = drivePrefix(t), m = /^(vdk|jvc|dmk)(?::(\d+)(?::([12]))?)?$/i.exec(r.rest);
      if (!m) throw usage(`new-disk is [N=]vdk|jvc|dmk[:TRACKS[:SIDES]], not "${t}"`);
      return { drive: r.drive, format: m[1].toLowerCase(), tracks: m[2] != null ? +m[2] : null, heads: m[3] != null ? +m[3] : null };
    },
  },
  'write-protect': {
    arg: 'N[:off]', help: 'write-protect the disk in drive N (:off lets the machine write it again); the MCP server\'s write_protect', example: '--write-protect 0',
    parse: (t) => { const m = /^([0-3])(:off)?$/.exec(t); if (!m) throw usage(`write-protect is N or N:off (a drive 0-3), not "${t}"`); return { drive: +m[1], on: !m[2] }; },
  },
  eject: {
    arg: 'N', help: 'take the disk out of drive N; the MCP server\'s eject_disk', example: '--eject 1',
    parse: (t) => { if (!/^[0-3]$/.test(t)) throw usage(`eject takes a drive 0-3, not "${t}"`); return +t; },
  },
  'save-disk': {
    arg: '[N=]FILE', help: 'write the disk in drive N (default 0) to FILE as it is now, what the machine wrote included; the MCP server\'s save_disk', example: '--save-disk 0=after.vdk',
    parse: (t) => { const r = drivePrefix(t); return { drive: r.drive, file: r.rest }; },
  },
  type: {
    arg: 'TEXT', help: 'type at the keyboard and run until the machine has taken the keys (with ROMs, paced by what the machine reads); \\n or {ENTER} is ENTER, also {BREAK} {CLEAR} {UP} {DOWN} {LEFT} {RIGHT} {SPACE}', example: '--type \'RUN\\n\'',
    parse: (t) => ({ text: t, items: typed(t) }),
  },
  frames: { arg: 'N', help: 'run N frames', example: '--frames 50', parse: (t) => positive(t, 'frames', { integer: true }) },
  seconds: { arg: 'S', help: 'run S seconds of emulated time', example: '--seconds 2', parse: (t) => positive(t, 'seconds') },
  'wait-for': {
    arg: 'COND', help: 'run until COND holds: text:TEXT is on the screen (a plain substring of its rows joined by \\n; text/i: whatever the case), mem:ADDR=VALUE holds, pc:ADDR or pc:LABEL is reached (stops at that instruction), tape:stopped or tape:end, or screen:changed (since the wait began); a timeout is exit 1', example: '--wait-for \'text:READY\'',
    parse: condition,
  },
  'expect-screen': { arg: 'REGEX', help: 'the screen text must match now, or exit 1', example: '--expect-screen \'OK\'', parse: regex },
  'expect-mem': { arg: 'ADDR=VALUE', help: 'the byte must hold the value now, or exit 1', example: '--expect-mem \'0x3100=5\'', parse: memTest },
  'expect-screenshot': {
    arg: 'FILE', help: 'the frame must match a reference PNG pixel for pixel (up to the tolerance), or exit 1; the result counts the differing pixels and gives the first', example: '--expect-screenshot ref.png',
    parse: (t) => ({ file: t }),
  },
  picture: {
    arg: 'whole|drawing', help: 'which frame later screenshot, screen-gfx and expect-screenshot steps take when the machine stopped inside one (a step, a stop at an instruction): whole (default) the last complete frame, drawing the frame being drawn, as far as it got (the MCP server\'s picture: "drawing")', example: '--picture drawing',
    parse: (t) => { if (t !== 'whole' && t !== 'drawing') throw usage(`picture is whole or drawing, not "${t}"`); return t; },
  },
  tolerance: {
    arg: 'N', help: 'how many pixels each later expect-screenshot may find different (default 0)', example: '--tolerance 4',
    parse: (t) => number(t, 'tolerance', Emu.TOLERANCE_MAX),
  },
  diff: {
    arg: 'FILE', help: 'each later expect-screenshot writes a picture of the differences here: differing pixels red, the rest the frame dimmed', example: '--diff diff.png',
    parse: (t) => t,
  },
  hold: {
    arg: 'KEYS[:N][:until=COND]', help: `hold keys down in the keyboard matrix for N frames (default ${Emu.HOLD_FRAMES_DEFAULT}, at most ${HOLD_LIMIT}), then let go: a key name (LEFT, RIGHT, UP, DOWN, SPACE, ENTER, SHIFT, ...) or character, at most ${Emu.HOLD_KEYS_MAX} joined with +; the joystick too, joy=X,Y (0-63, 32 the middle) and fire for the right one, ljoy= and lfire for the left, put back as they were after (a stick not given is left as it is). With until=COND (a wait-for condition) the keys are held until COND holds, N frames at most (default: the timeout's); not holding by then is exit 1`, example: '--hold RIGHT:until=mem:0x4D04=5',
    parse: holdKeys,
  },
  wav: {
    arg: 'FILE', help: `record the machine's sound from here to the end of the run (or a wav-stop) as a 16-bit ${WAV_RATE} Hz mono WAV (emulated time; DAC value d is ${WAV_SCALE / 63} x d)`, example: '--wav sound.wav',
    parse: (t) => ({ file: t }),
  },
  'wav-stop': { arg: null, help: 'end the sound recording here and write its file', example: '--wav-stop' },
  record: {
    arg: 'FILE', help: `record the picture and sound from here to the end of the run (or a record-stop) as an AVI: 8-bit palettized video at the machine's exact frame rate, ${WAV_RATE} Hz 16-bit mono PCM (the wav step's samples); at most 1 GiB (AVI 1.0), written even if the run fails`, example: '--record clip.avi',
    parse: (t) => ({ file: t }),
  },
  'record-dir': {
    arg: 'DIR', help: 'record as record does, into DIR: a PNG per frame (frame00000.png, ...), sound.wav and frames.ffconcat (each frame\'s duration, to the microsecond); no size limit', example: '--record-dir clip',
    parse: (t) => ({ dir: t }),
  },
  'record-stop': { arg: null, help: 'end the recording (record or record-dir) here and write it', example: '--record-stop' },
  'serial-trace': {
    arg: 'FILE', help: `trace the serial port from here to the end of the run, written as JSON Lines (one event a line: at, frame, pc, kind, ...) also when the run fails; the last ${SERIAL_TRACE_LIMIT} events are kept`, example: '--serial-trace serial.jsonl',
    parse: (t) => ({ file: t }),
  },
  'disk-trace': {
    arg: 'FILE', help: `trace the disk controller from here to the end of the run, written as JSON Lines (one event a line: at, frame, pc, kind, ...: command, done, reg-write) also when the run fails; the last ${DISK_TRACE_LIMIT} events are kept`, example: '--disk-trace disk.jsonl',
    parse: (t) => ({ file: t }),
  },
  profile: {
    arg: 'FILE[:cycles|samples]', help: 'profile where the CPU spends its time from here to a profile-stop or the end of the run, by symbol (from asm or symbols; 256-byte pages where none covers), with each range\'s share spent spinning on a poll; cycles (default) counts every cycle exactly, samples one PC every 1000 cycles; FILE gets a text table, or JSON with --json', example: '--profile prof.txt',
    parse: (t) => {
      const m = /^(.*?)(?::(cycles|samples))?$/.exec(t);
      if (!m[1]) throw usage(`profile is FILE[:cycles|samples], not "${t}"`);
      return { file: m[1], mode: m[2] || 'cycles' };
    },
  },
  'profile-stop': { arg: null, help: 'end the profile here and write its file', example: '--profile-stop' },
  screen: { arg: null, help: 'the text on the screen (the readers Claude\'s screen_text uses); a graphics screen has no text, and says so (screen-gfx shows its picture)', example: '--screen' },
  'screen-gfx': {
    arg: '[X,Y,W,H][/N]', help: `the picture on the screen as text, from the frame a screenshot saves: a header naming the mode, its size in its own pixels and a one-character legend of the colours, then a character a pixel with rulers (x every 8 columns, y on every row); a picture wider than ${Emu.PIXELS_COLS_MAX} pixels is shown in 2x2 (or larger) blocks, said in the header. X,Y,W,H shows that region of the picture's pixels, a pixel a character; /N sets the block (1, 2, 4 or 8)`, example: '--screen-gfx 0,0,64,48',
    parse: pixelsSpec,
  },
  screenshot: {
    arg: 'FILE', help: 'save the frame as a PNG (the frame\'s own pixels, unscaled)', example: '--screenshot out.png',
    parse: (t) => ({ file: t }),
  },
  peek: {
    arg: 'ADDR[:LEN]', help: 'LEN bytes (default 1) of memory as the CPU sees it, without side effects', example: '--peek \'0x0400:32\'',
    parse: (t) => { const m = /^([^:]+)(?::(.+))?$/.exec(t); if (!m) throw usage(`peek is ADDRESS[:LENGTH], not "${t}"`); return peekRange(address(m[1]), m[2] ? number(m[2], 'length', 0x10000) : 1, t); },
  },
  poke: {
    arg: 'ADDR=V[,V...]', help: 'write bytes through the memory map (ROM and I/O take nothing; the result says how many landed)', example: '--poke \'0x3100=1,2,3\'',
    parse: (t) => { const m = /^([^=]+)=(.+)$/.exec(t); if (!m) throw usage(`poke is ADDRESS=VALUE[,VALUE...], not "${t}"`); return pokeRange(address(m[1]), m[2].split(',').map(byte)); },
  },
  'poke-word': {
    arg: 'ADDR=W[,W...]', help: 'write 16-bit values through the memory map, high byte first (big-endian, as the 6809 and 6803 store them): 0x3100=0x1234 writes 0x12 at 0x3100 and 0x34 at 0x3101 (ROM and I/O take nothing; the result says how many bytes landed)', example: '--poke-word \'0x3100=0x1234\'',
    parse: (t) => {
      const m = /^([^=]+)=(.+)$/.exec(t);
      if (!m) throw usage(`poke-word is ADDRESS=WORD[,WORD...], not "${t}"`);
      const words = m[2].split(',').map((w) => number(w, 'word', 0xFFFF));
      return Object.assign(pokeRange(address(m[1]), words.flatMap((w) => [w >> 8, w & 0xFF])), { words });
    },
  },
  registers: { arg: null, help: 'the CPU\'s registers (pc, the accumulators, index and stack registers, cc, dp; the 6309\'s too)', example: '--registers' },
  'set-registers': {
    arg: 'NAME=VALUE[,NAME=VALUE...]', help: 'set CPU registers, e.g. pc=0x3000,a=5 (lower-case names as registers gives them; the MCP server\'s set_registers)', example: '--set-registers \'pc=0x3000,s=0x7F00\'',
    // NAME=VALUE pairs; the names and values are read where the step runs (Debugger.setRegisters, the MCP server's too)
    parse: (t) => t.split(',').map((part) => {
      const m = /^([a-z]+)=(.+)$/i.exec(part.trim());
      if (!m) throw usage(`set-registers is NAME=VALUE[,NAME=VALUE...], not "${t}"`);
      return [m[1], m[2]];
    }),
  },
  find: {
    arg: 'PATTERN[:LO-HI]', help: `search memory as the CPU sees it for hex bytes, ?? for any byte ("86 ?? 39"; spaces optional, at most ${Emu.DEBUG_LIMITS.findPattern} bytes), from LO to HI (default all of it; a match must fit inside): the addresses it starts at, at most ${Emu.DEBUG_LIMITS.findMatches} (the MCP server's find_bytes)`, example: '--find \'86 ?? 39:0x3000-0x3FFF\'',
    parse: (t) => {
      const m = /^([^:]+)(?::(.+))?$/.exec(t);
      let pattern;
      try { pattern = Emu.bytePattern(m ? m[1] : ''); } catch (e) { throw usage(e.message); }
      const r = m && m[2] != null ? range(m[2], 'find\'s range') : { start: 0, end: 0xFFFF };
      return { pattern, from: r.start, to: r.end };
    },
  },
  printout: {
    arg: 'FILE', help: 'what the machine has printed so far (the printer port), as text: on stdout, or written to FILE (the page\'s Printer box; the MCP server\'s printout)', example: '--printout listing.txt',
    parse: (t) => t,
  },
  disasm: {
    arg: '[ADDR][:COUNT]', help: 'disassemble COUNT instructions (default 8, at most 64) at ADDR (default: the PC), in the machine\'s own instruction set', example: '--disasm \'0x3000:16\'',
    parse: (t) => {
      const m = /^([^:]*)(?::(.+))?$/.exec(t);
      if (!m) throw usage(`disasm is [ADDRESS][:COUNT], not "${t}"`);
      const count = m[2] ? number(m[2], 'count', 0xFFFF) : 8;
      if (count < 1 || count > 64) throw usage(`disasm's count is 1 to 64, not ${m[2]}`);
      return { address: m[1] ? address(m[1]) : null, count };
    },
  },
  step: {
    arg: 'N', help: `run exactly N instructions (at most ${STEP_LIMIT}), then report the registers`, example: '--step 1',
    parse: (t) => { const n = positive(t, 'instructions', { integer: true }); if (n > STEP_LIMIT) throw usage(`step runs at most ${STEP_LIMIT} instructions`); return n; },
  },
  reset: { arg: null, help: 'press the reset button: with ROMs a warm reset (RAM kept); on the built-in firmware the program it ran starts again, as on the page', example: '--reset' },
  'power-cycle': { arg: null, help: 'switch the machine off and on (RAM cleared; what is inserted stays)', example: '--power-cycle' },
  view: {
    arg: 'main|plus', help: 'which of the Dragon 64 Plus\'s two screens is shown, and so read by screen and screenshot: main (the VDG) or plus (the 80-column HD6845S); the page\'s Display tab setting', example: '--view plus',
    parse: (t) => { if (t !== 'main' && t !== 'plus') throw usage(`view is main or plus, not "${t}"`); return t; },
  },
  watch: {
    arg: 'read|write|rw:LO[-HI]|none', help: `from here on, stop the machine at an access to LO-HI (both included): the step running then ends there, its result giving the accessing instruction's address, the address and the value (repeatable, at most ${Emu.DEBUG_LIMITS.watchpoints}; a later running step continues from the stop); none removes them`, example: '--watch write:0x4000-0x40FF',
    parse: watchSpec,
  },
  'stop-on': {
    arg: 'pc-outside:LO-HI|s-below:ADDR|illegal-opcode', help: 'from here on, stop the machine before the first instruction outside LO-HI after one inside it (the jump out), after the instruction that takes S below ADDR, or before an opcode the CPU does not define runs; the step running then ends there, as with watch (repeatable)', example: '--stop-on pc-outside:0x3000-0x3FFF',
    parse: stopSpec,
  },
  'trace-ring': {
    arg: 'N', help: `from here on, keep the last N instructions (at most ${TRACE_RING_LIMIT}; PC, bytes, disassembly, cycles and the registers before each) and give them with every stop (watch, stop-on) and with a failed run's error`, example: '--trace-ring 16',
    parse: (t) => { const n = positive(t, 'instructions', { integer: true }); if (n > TRACE_RING_LIMIT) throw usage(`trace-ring keeps at most ${TRACE_RING_LIMIT} instructions`); return n; },
  },
  'save-ram': { arg: 'NAME', help: `keep a copy of the 64K the CPU sees now, under NAME, for a later diff-ram (at most ${Emu.DEBUG_LIMITS.ramCopies} names; saving under one again replaces it)`, example: '--save-ram before', parse: ramName },
  'diff-ram': {
    arg: 'NAME[:WITH]', help: `the bytes that changed since save-ram NAME (or between it and save-ram WITH), as ranges with their old and new bytes (at most ${Emu.DEBUG_LIMITS.diffRanges} ranges listed, a range over ${Emu.DEBUG_LIMITS.diffBytes} bytes shown by its first and last ${Emu.DEBUG_LIMITS.diffBytes / 2}; the MCP server's memory_diff)`, example: '--diff-ram before',
    parse: (t) => { const [name, w, extra] = t.split(':'); if (extra != null) throw usage(`diff-ram is NAME or NAME:WITH, not "${t}"`); return { name: ramName(name), with: w == null ? null : ramName(w) }; },
  },
  'save-snapshot': { arg: 'FILE', help: 'save the machine as a snapshot file (the page opens it too): FILE ends .cloadm, and a file already there is replaced only if it is a snapshot', example: '--save-snapshot mid.cloadm',
    // the name refused when the arguments are read, so nothing runs first (Session.checkSnapshotSave's rule)
    parse: (t) => { const bad = Emu.snapshotNameError(t); if (bad) throw usage(bad.replace(/^path: /, ''), 'bad-argument'); return t; } },
  info: { arg: null, help: 'the machine, its options, whether it runs your ROMs, the frame count and the PC', example: '--info' },
  'make-link': {
    arg: 'KIND[=FILE][:short][:type-in][:no-autorun][:credit=TEXT]', help: 'a share link of the machine, as the page\'s Share screen makes one: moment (its state), program (the BASIC program in memory; :type-in typed in line by line; :credit=TEXT where it is from), postcard (the chat with LIZA), source=FILE (an assembly source, built here) or file=FILE (a tape, binary, disk or cartridge image for this model; :no-autorun places it without starting it). A long link sends nothing anywhere; :short uploads it, sealed, to the short-link server (not for a file). The MCP server\'s make_link', example: '--make-link file=game.cas',
    parse: linkRequest,
  },
  'read-link': { arg: 'LINK', help: 'what a share link holds, without opening it: its kind, machine, firmware and contents, or why it can\'t open (cut short, damaged, made by an older or a newer CLOADM, removed); a short link is fetched. The MCP server\'s read_link', example: '--read-link \'https://s.cloadm.dev/AbCdEfGh#...\'', parse: (t) => t },
  'open-link': { arg: 'LINK', help: 'open a share link as the page does, on the link\'s model: nothing it holds runs until run-link (frames, typing and holds are refused until then). The MCP server\'s open_link', example: '--open-link \'https://cloadm.dev/play/#z=...\'', parse: (t) => t },
  'run-link': { arg: null, help: 'run what open-link opened, as the arrival card\'s Run: a moment resumes, a file starts, RUN is typed (a type-in is typed in first), a postcard is replayed, a source is built and started. The MCP server\'s run_link', example: '--run-link' },
  'detect-setup': {
    arg: 'FILE[,FILE...]', help: 'what a link\'s setup should say for these files (a tape, binary, disk, cartridge, BASIC listing), as the page reads them: each field\'s value, how sure (sure, likely, ask) and why. The MCP server\'s detect_setup', example: '--detect-setup game.dsk',
    parse: (t) => { const files = t.split(',').filter(Boolean); if (!files.length || files.length > Emu.LINK_FILES_MAX) throw usage(`detect-setup takes 1 to ${Emu.LINK_FILES_MAX} files, separated by commas`); return files; },
  },
};
// --disasm with nothing after it: the PC; --screen-gfx with nothing after it: the whole picture; --printout with no
// FILE: on stdout
STEPS.disasm.optionalArg = true;
STEPS['screen-gfx'].optionalArg = true;
STEPS.printout.optionalArg = true;
// what the script and the command line also accept for these names
const ALIASES = { m: 'machine', o: 'option', h: 'help' };

// KIND[=FILE][:short][:type-in][:no-autorun][:credit=TEXT] -> make-link's request (js/link-tools.js make; the file is
// read when the step runs)
function linkRequest(t) {
  const m = /^([a-z]+)(?:=(.+?))?((?::(?:short|type-in|no-autorun))*)(?::credit=(.+))?$/.exec(t);
  if (!m || !Emu.LINK_KINDS.includes(m[1])) throw usage(`make-link is KIND[=FILE][:short][:type-in][:no-autorun][:credit=TEXT], KIND one of ${Emu.LINK_KINDS.join(', ')}, not "${t}"`);
  const kind = m[1], flags = m[3].split(':').filter(Boolean), r = { kind, file: m[2] || null, short: flags.includes('short'), typeIn: flags.includes('type-in'), autorun: !flags.includes('no-autorun'), credit: m[4] != null ? m[4] : null };
  if ((kind === 'file' || kind === 'source') !== !!r.file) throw usage(kind === 'file' || kind === 'source' ? `make-link ${kind} takes its FILE: ${kind}=FILE` : `make-link ${kind} takes no FILE`);
  if ((r.typeIn || r.credit != null) && kind !== 'program') throw usage(':type-in and :credit go with make-link program');
  if (!r.autorun && kind !== 'file') throw usage(':no-autorun goes with make-link file');
  return r;
}
// KEY[+KEY...][:FRAMES][:until=COND]: key names as the keyboard matrix has them (js/machines/keyboards.js), {NAME}
// too; COND is a wait-for condition, and FRAMES its cap then (null: the timeout's). The joystick joins the keys as the
// MCP server's hold takes it: joy=X,Y (the right stick; ljoy= the left, X and Y 0-63, 32 the middle), fire (lfire).
// -> { keys, joystick: { right?: { x?, y?, fire? }, left?: ... } | null, frames, until }
function holdKeys(t) {
  const m = /^(.+?)(?::(\d+))?(?::until=([\s\S]+))?$/.exec(t);
  const terms = m ? m[1].split(/\+(?=.)/).map((k) => k.replace(/^\{(.+)\}$/, '$1')) : [];
  if (!terms.length || terms.some((k) => !k)) throw usage(`hold is KEY[+KEY...][:FRAMES][:until=COND], not "${t}"`);
  const keys = [], sticks = {};
  const stick = (port) => sticks[port] || (sticks[port] = {});
  for (const term of terms) {
    const j = /^(l?)joy=(.*)$/i.exec(term), f = /^(l?)fire$/i.exec(term);
    if (j) {
      const xy = /^(\d+),(\d+)$/.exec(j[2]);
      if (!xy || +xy[1] > 63 || +xy[2] > 63) throw usage(`${term}: joy=X,Y takes X and Y from 0 to 63 (32 is the middle)`);
      Object.assign(stick(j[1] ? 'left' : 'right'), { x: +xy[1], y: +xy[2] });
    } else if (f) stick(f[1] ? 'left' : 'right').fire = true;
    else keys.push(term.toUpperCase());
  }
  const until = m[3] != null ? condition(m[3]) : null;
  const frames = m[2] != null ? positive(m[2], 'frames', { integer: true }) : until ? null : Emu.HOLD_FRAMES_DEFAULT;
  if (frames > HOLD_LIMIT) throw usage(`hold runs at most ${HOLD_LIMIT} frames`);
  return { keys, joystick: Object.keys(sticks).length ? sticks : null, frames, until };
}
// LO[-HI] -> { start, end } (both included)
function range(t, what) {
  const m = /^([^-]+)(?:-(.+))?$/.exec(t.trim());
  if (!m) throw usage(`${what} is LO-HI or one address, not "${t}"`);
  const start = address(m[1]), end = m[2] != null ? address(m[2]) : start;
  if (end < start) throw usage(`${what} ${t} ends before it starts`);
  return { start, end };
}
// read|write|rw:LO[-HI]
function watchSpec(t) {
  if (t === 'none') return { none: true };
  const m = /^(read|write|rw):(.+)$/.exec(t);
  if (!m) throw usage(`watch is read:LO-HI, write:LO-HI or rw:LO-HI, not "${t}"`);
  return Object.assign({ access: m[1] }, range(m[2], 'watch\'s range'));
}
// pc-outside:LO-HI | s-below:ADDR | illegal-opcode
function stopSpec(t) {
  if (t === 'illegal-opcode') return { illegalOpcode: true };
  const m = /^(pc-outside|s-below):(.+)$/.exec(t);
  if (!m) throw usage(`stop-on is pc-outside:LO-HI, s-below:ADDRESS or illegal-opcode, not "${t}"`);
  if (m[1] === 's-below') return { sBelow: address(m[2]) };
  const r = range(m[2], 'pc-outside\'s range');
  if (!m[2].includes('-')) throw usage(`pc-outside is a range LO-HI, not one address ("${t}")`);
  return { pcOutside: r };
}
// [X,Y,W,H][/N] -> { region: { x, y, width, height } | null, scale: N | null }
function pixelsSpec(t) {
  const m = /^(?:(\d+),(\d+),(\d+),(\d+))?(?:\/(\d+))?$/.exec(t.trim());
  if (!m) throw usage(`screen-gfx is [X,Y,WIDTH,HEIGHT][/N] (a region of the picture's pixels, and the block size 1, 2, 4 or 8), not "${t}"`);
  const scale = m[5] != null ? Number(m[5]) : null;
  if (scale != null && !Emu.PIXELS_SCALES.includes(scale)) throw usage(`screen-gfx's block size /N is ${Emu.PIXELS_SCALES.join(', ')}, not ${m[5]}`);
  return { region: m[1] != null ? { x: +m[1], y: +m[2], width: +m[3], height: +m[4] } : null, scale };
}
function ramName(t) { if (!Emu.RAM_NAME.test(t)) throw usage(`a save-ram name is 1 to 32 letters, digits, _ . or -, not "${t}"`); return t; }
// what a type step that timed out suggests: a program that reads the keyboard matrix itself (a game) never takes typed
// keys, which go through the firmware's or BASIC's keyboard routine; --hold presses the first key in the matrix
function holdHint(items) {
  const first = items[0];
  const key = first == null ? null : typeof first === 'object' ? first.key : first === '\n' ? 'ENTER' : first === ' ' ? 'SPACE' : first.toUpperCase();
  return key ? `; the program may read the keyboard directly, as games do: hold the key instead, e.g. --hold ${key}:10` : '';
}
// the held keys no keyboard scan saw, as a sentence
function unreadKeys(seen) {
  const none = Object.keys(seen).filter((k) => !seen[k]);
  return `no keyboard scan saw ${none.join(', ')} while ${none.length === 1 ? 'it was' : 'they were'} held: the program did not read ${none.length === 1 ? 'that key' : 'those keys'}`;
}
function peekRange(a, n, t) { if (!n || a + n > 0x10000) throw usage(`peek ${t} runs past $FFFF or is empty`); return { address: a, length: n }; }
function pokeRange(a, bytes) { if (a + bytes.length > 0x10000) throw usage('the bytes run past $FFFF'); return { address: a, bytes }; }

// one step from its name and the text after it; `where` says where it came from, for errors
function makeStep(name, text, where) {
  const real = ALIASES[name] || name, def = STEPS[real];
  if (!def) throw usage(`${where}: unknown step "${name}" (--help lists them)`, 'unknown-step');
  if (def.arg && !def.optionalArg && (text == null || text === '')) throw usage(`${where}: ${real} needs ${def.arg}`);
  if (!def.arg && text != null && text !== '') throw usage(`${where}: ${real} takes nothing, got "${text}"`);
  try { return { name: real, value: def.arg ? parseArg(def, text == null ? '' : text, where) : null, where }; } catch (e) {
    if (e === LATER) return { name: real, value: null, later: text, where };   // an address that may be a label
    throw e;
  }
}
// a step's argument -> its value; an error says where the step came from
function parseArg(def, text, where) {
  try { return def.parse(text); } catch (e) {
    if (e instanceof CliError) {
      if (e.bareHex && !where.startsWith('--')) e.message = bareHexMessage(e.bareHex.text, e.bareHex.what, true);   // a script: no shell
      e.message = `${where}: ${e.message}`;
    }
    throw e;
  }
}
// A script: one step per line, `name argument` (the rest of the line), # comments and blank lines skipped. A step
// whose argument starts and ends with a double quote has the quotes taken off (to keep leading or trailing spaces).
// A script is a .cloadmscript file; .cloadm is a snapshot's name and nothing else. A snapshot given to --script (by its
// name, or by what it holds: gzip, or a snapshot's JSON, whatever it is called) is refused with what to do instead,
// rather than read as lines of steps.
const SCRIPT_EXT = '.cloadmscript';
function readScript(file) {
  let bytes;
  try { bytes = fs.readFileSync(file); } catch (e) { throw media(`cannot read the script ${file}: ${e.code || e.message}`, 'cannot-read'); }
  // (the page's own sieve, looksLikeSnapshot: a snapshot's name, in any letter case, or a snapshot's first bytes)
  if (Emu.looksLikeSnapshot(file, new Uint8Array(bytes))) throw media(`${file} is a CLOADM snapshot, not a script: open it with --load-snapshot ${file}. A script of steps is a ${SCRIPT_EXT} file.`, 'bad-media');
  const text = bytes.toString('utf8');
  const out = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const t = line.trim();
    if (!t || t.startsWith('#')) return;
    const m = /^(\S+)(?:\s+([\s\S]*))?$/.exec(t);
    let arg = m[2] == null ? null : m[2];
    if (arg && arg.length >= 2 && arg.startsWith('"') && arg.endsWith('"')) arg = arg.slice(1, -1);
    if (m[1] === 'script') throw usage(`${file}:${i + 1}: a script cannot include another script`);
    out.push(makeStep(m[1], arg, `${file}:${i + 1}`));
  });
  return out;
}
// the command line -> { json, help, listMachines, describe, steps }
function parseArgs(argv) {
  const opts = { json: false, help: false, listMachines: false, describe: false, steps: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const m = /^--?([a-z][a-z0-9-]*)(?:=([\s\S]*))?$/.exec(a);
    if (!m) throw usage(`unexpected argument "${a}" (every step is an option: --load FILE, --type TEXT, ...)`, 'unknown-step');
    const name = ALIASES[m[1]] || m[1];
    const mode = MODE_FLAGS.find((f) => f[0] === name && f[3]);
    if (mode) {
      if (!mode[1]) { if (m[2] != null) throw usage(`--${name} takes nothing`); mode[3](opts); continue; }
      const value = m[2] != null ? m[2] : argv[++i];
      if (value == null) throw usage(`--${name} needs ${mode[1]}`);
      mode[3](opts, value);
      continue;
    }
    const def = STEPS[name];
    if (!def) throw usage(`unknown option ${a} (--help lists them)`, 'unknown-step');
    let arg = m[2];
    const next = argv[i + 1];
    if (def.arg && arg == null) {
      if (def.optionalArg && (next == null || /^--?[a-z]/.test(next))) arg = '';
      else { if (next == null) throw usage(`--${name} needs ${def.arg}`); arg = argv[++i]; }
    }
    opts.steps.push(makeStep(name, arg, `--${name}`));
  }
  return opts;
}

// ---------------- files ----------------
// A file --load is given -> its program card ({ path, read }: what Session.runProgram takes), or null when it has none.
// A program CLOADM brings is named by its card's path in the programs index (examples/liza.json), which is read from
// CLOADM's own folder whatever the working folder; any other .json is a card of the person's, and any other file has
// one when its sidecar (game.bin -> game.json, Emu.sidecarPath) is beside it. A card's files are read from its folder.
function programCardOf(file) {
  // (a path with its links followed: CLOADM's own card is the same card through a symbolic link to it or to its folder)
  const real = (p) => { try { return fs.realpathSync(p); } catch (e) { return path.resolve(p); } };
  // its index path, from any folder (a path starting ./ is the folder's own file). shadows: a file of that name is in
  // the working folder too, and is not CLOADM's own (the step's note says which was loaded)
  const named = !/^\.[/\\]/.test(file) && Emu.programAt(file.split(path.sep).join('/'));
  if (named) {
    const shadows = fs.existsSync(path.resolve(file)) && real(file) !== real(path.join(ROOT, named.path));
    return { path: named.path, read: (p) => readFile(path.join(ROOT, p), 'program file'), shadows };
  }
  const card = /\.json$/i.test(file) ? file : fs.existsSync(Emu.sidecarPath(file)) ? Emu.sidecarPath(file) : null;
  if (!card) return null;
  // CLOADM's own card named by where it is (an absolute path, one from inside CLOADM, a symbolic link to it; a bundled
  // program's binary whose card is beside it): its index entry, so it runs as CLOADM's own program. A COPY elsewhere is not.
  const own = Emu.PROGRAM_INDEX.find((e) => real(path.join(ROOT, e.path)) === real(card));
  if (own) return { path: own.path, read: (p) => readFile(path.join(ROOT, p), 'program file'), shadows: false };
  return { path: card.split(path.sep).join('/'), read: (p) => readFile(p, 'program file'), shadows: false };
}
function readFile(file, what) {
  try { return new Uint8Array(fs.readFileSync(file)); } catch (e) { throw media(`cannot read the ${what} ${file}: ${e.code || e.message}`, 'cannot-read'); }
}
// ROM files from a file or a directory (recursively); a ROM pack .zip gives its entries
function romFiles(p) {
  let st;
  try { st = fs.statSync(p); } catch (e) { throw media(`cannot read the ROMs ${p}: ${e.code || e.message}`, 'cannot-read'); }
  const files = st.isDirectory()
    ? fs.readdirSync(p, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e) => (e.isDirectory() || e.isFile() ? romFiles(path.join(p, e.name)) : []))
    : [{ name: path.basename(p), bytes: readFile(p, 'ROM') }];
  // read as the MCP server's add_roms reads them (romFilesFrom: sizes, ZIPs, a ROM pack restored)
  let r;
  try { r = Emu.romFilesFrom(files, Emu.romOwners()); } catch (e) { if (e instanceof Emu.RomFilesError) throw media(`${p}: ${e.message}`); throw e; }
  if (r.skipped.length) throw media(r.skipped.map((x) => `${x.name}: ${x.detail}`).join('; '));
  return r.files;
}
function writeFile(file, bytes) {
  try { fs.writeFileSync(file, bytes); } catch (e) { throw media(`cannot write ${file}: ${e.code || e.message}`, 'cannot-write'); }
}

// ---------------- PNG ----------------
// The picture's PNGs are js/media/png.js's (framePng, rgbaPng, decodePng), with Node's zlib: the command line's and
// the MCP server's local host's. These three are their Node bindings (cli/cloadm.js's public framePng(frame, scale)).
const PNG_ZLIB = { deflate: (raw) => zlib.deflateSync(raw, { level: 9 }), inflate: (b) => zlib.inflateSync(b) };
const asBuffer = (u) => Buffer.from(u.buffer, u.byteOffset, u.byteLength);
// a Frame (colour codes + table) as an RGBA PNG; scale: each pixel repeated that many times across and down
const framePng = (frame, scale = 1) => asBuffer(Emu.framePng(frame, { scale, deflate: PNG_ZLIB.deflate }));
// RGBA bytes as a PNG
const rgbaPng = (w, h, rgba) => asBuffer(Emu.rgbaPng(w, h, rgba, { deflate: PNG_ZLIB.deflate }));
// a PNG file -> { width, height, rgba: Buffer of R,G,B,A }; one it cannot read is bad-media, naming the file
function decodePng(bytes, file) {
  try { const r = Emu.decodePng(bytes, { inflate: PNG_ZLIB.inflate }); return Object.assign(r, { rgba: asBuffer(r.rgba) }); } catch (e) {
    if (e instanceof Emu.PngError) throw media(`${file}: ${e.message}`);
    throw e;
  }
}

// ---------------- running ----------------
// given: a --machine or --option was given (the caller's explicit setup, above a program card's own)
const DEFAULT_SETUP = () => ({ machine: 'dragon64', options: [], roms: [], noRoms: false, fastCas: false, given: false });
class Runner {
  constructor() {
    this.setup = DEFAULT_SETUP();
    this.s = null;
    this.timeout = DEFAULT_TIMEOUT;
    this.tolerance = 0;          // pixels an expect-screenshot may find different
    this.diffFile = null;        // where an expect-screenshot writes its difference picture
    this.wav = null;             // the sound recording under way: { file, out (AudioOutput), clock, chunks, result }
    this.rec = null;             // the picture and sound recording under way (recordStep)
    this.recordLimit = RECORD_LIMIT;
    this.serialTrace = null;     // the serial trace under way: { file, trace, result }
    this.diskTrace = null;       // the disk trace under way: { file, trace, result }
    this.prof = null;            // the profile under way: { file, p (Profiler), result }
    this.json = false;           // --json: a profile's file is JSON, else a text table
    this.traceRing = 0;          // trace-ring: the instructions given with a stop or a failure (0: none)
    this.watches = [];           // the watchpoints --watch set (watch none removes them)
    this.results = [];
    this.romReport = null;
    this.warnings = [];          // said once each: on stderr, and as `warnings` in --json
  }
  get m() { return this.s.shownMachine; }
  // the machine, built from the setup steps at the first step that needs it
  start() {
    if (this.s) return;
    const { machine: id, options, roms, noRoms, fastCas } = this.setup, p = Emu.profiles[id];
    // the MCP server's and the embed API's check (Session's checkedConfig)
    let config;
    try { ({ config } = Emu.checkedConfig(id, Object.fromEntries(options.map(({ key, value }) => [key, value])))); } catch (e) {
      if (e instanceof Emu.MachineConfigError) throw usage(e.message, e.code === 'unknown-model' ? 'bad-argument' : 'bad-option');
      throw e;
    }
    const files = roms.flatMap(romFiles);   // read before anything is built: a missing file changes nothing
    const s = new Emu.Session({ welcomeMenu: false, library: null });   // (the command line has no Library a person sees)
    s.fastTape = false;   // tape time is emulated time: no wall-clock pacing (see the header)
    s.turbo = false;
    s.fastCas = fastCas;
    s.switchMachine(id, config, { menu: false });
    this.romReport = null;
    if (files.length || roms.length) {
      const r = s.addRoms(files);
      this.romReport = r.files.map((f) => ({ name: f.name, result: f.result, machines: f.targets.map((t) => t.machine) }));
      if (!noRoms) {
        const mine = s.machineRoms();
        if (!mine.bootable) {
          this.s = s;
          throw media(`missing ROMs: the ${p.name} needs ${mine.sockets.filter((x) => x.status === 'missing-required').map((x) => x.label).join(' and ')}; none of the ${files.length} file(s) given fit (${r.files.map((f) => `${f.name}: ${f.result}`).join(', ')})`, 'missing-roms');
        }
      }
    }
    if (noRoms && s.shownMachine.hasRom) s.runWithoutRoms({ menu: false });
    // on the built-in firmware, the machine has run its start (Machine.warmUp: the PIAs and the SAM set up), as the
    // MCP server's boot gives one
    if (s.shownMachine.useStub) s.shownMachine.warmUp();
    this.s = s;
  }
  // `count` emulated frames through the Session's own frame path (Session.runFrames: keys, typing, printer, welcome
  // hooks; no clock) -> the frames run: fewer only when a debugger breakpoint stopped the machine part way. A machine
  // waiting for the store (m.stall: a DriveWire sector being read) is waited for, so the frames always run: the store
  // answers through the event loop, which is why this is async.
  // While a --wav or --record recording runs, the Session hands it each frame it runs (Session.startRecording), as
  // the MCP server's record has it: the frame's sound through the recording's output stage, as the page's screen loop
  // pushes it (js/ui/screen.js), sampleRate / fps samples a frame, the fraction carried exactly (sampleClock), so the
  // sound never drifts from the frames.
  async runFrames(count) {
    let ran = 0;
    while (ran < count) {
      let n;
      try { n = this.s.runFrames(count - ran); } catch (e) { if (e instanceof Emu.RecordingStoppedError) this.recordStopped(e); throw e; }
      ran += n;
      if (ran >= count) break;
      if (this.s.paused || !this.m.stall) break;
      await this.storeAnswer();
    }
    return ran;
  }
  async storeAnswer() {
    for (let i = 0; this.m.stall; i++) {
      if (i > 1e6) throw new CliError('internal', 'the media store never answered the machine\'s DriveWire request');
      await new Promise(setImmediate);
    }
  }
  // one frame -> false when a debugger breakpoint stopped it part way
  async frame() { return (await this.runFrames(1)) === 1; }
  framesFor(seconds) { return Math.max(1, Math.round(seconds * this.m.fps)); }
  // screenTextTool takes a TOOL TARGET (a machine and the reads on it), not a Session: the chat's tools get one from
  // Session.chatTarget(), and the CLI reads the machine on screen - the only one it has - the same way.
  screen() { return Emu.screenTextTool(this.s.chatTarget()); }
  // the failure of a condition: exit 1, with the screen for context
  failed(code, message, extra = {}) { return new CliError(code, message, Object.assign({ screen: this.screen() }, extra)); }
  // a wait that ran out: where the machine is, its serial port and its disk controller (session.diagnostics), for
  // finding out why
  stalled(code, message) {
    const d = this.s.diagnostics();
    return this.failed(code, message, { machine: { pc: d.pc, frame: d.frame, cycles: d.cycles }, serial: d.serial, disk: d.disk });
  }
  record(step, extra = {}) { const r = Object.assign({ step: step.name }, extra); this.results.push(r); return r; }

  // run one step -> its result (also recorded in this.results), or null for a setup step
  async run(step) {
    const def = STEPS[step.name];
    let v = step.value;
    if (def.setup) {
      if (this.s) throw usage(`${step.where}: ${step.name} sets up the machine, so it must come before every other step`, 'setup-order');
      if (step.name === 'machine') { this.setup.machine = v; this.setup.given = true; }
      else if (step.name === 'option') { this.setup.options.push(v); this.setup.given = true; }
      else if (step.name === 'roms') this.setup.roms.push(v);
      else if (step.name === 'no-roms') this.setup.noRoms = true;
      else if (step.name === 'fast-cas') this.setup.fastCas = true;
      return null;
    }
    if (step.name === 'timeout') { this.timeout = v; return this.record(step, { seconds: v }); }
    if (step.name === 'tolerance') { this.tolerance = v; return this.record(step, { pixels: v }); }
    if (step.name === 'picture') { this.drawing = v === 'drawing'; return this.record(step, { picture: v }); }
    if (step.name === 'diff') { this.diffFile = v; return this.record(step, { file: v }); }
    this.start();
    // an address that may be a label, read now with the labels --asm and --symbols have given so far
    if (step.later !== undefined) {
      LABELS = this.s.labels || new Map();
      try { step = Object.assign({}, step, { value: parseArg(def, step.later, step.where) }); } finally { LABELS = null; }
      v = step.value;
    }
    // a step that runs the machine continues it from a stop (watch, stop-on) an earlier step ended on; it may stop
    // inside a frame, so the last complete one is kept for the pictures (Session.keepWholeFrame)
    // THE CONSENT RULE: while a link open-link opened waits for run-link, nothing runs the machine (js/link-tools.js)
    // (typing, holding keys and saving a snapshot until --run-link has run it, whatever it opened; running frames and
    // stepping while a moment or a file waits)
    if (RUNNING.has(step.name) || step.name === 'save-snapshot') {
      const why = ['type', 'hold', 'save-snapshot'].includes(step.name) ? this.s.links.inputRefusal() : this.s.links.heldRefusal();
      if (why) throw media(`${step.where}: ${why}`, 'link-waiting');
    }
    if (RUNNING.has(step.name)) this.s.keepWholeFrame();
    if (RUNNING.has(step.name) && this.s.paused) this.s.resume();
    const d0 = this.s.debugger, before = d0 && d0.stopped ? d0.stopReason : null;
    try {
      const r = await this[STEP_METHODS[step.name]](step, v, this.s);
      // a stop this step ran into: where and why, with the instructions before it (trace-ring)
      const d = this.s.debugger;
      if (r && d && d.stopped && d.stopReason !== before) {
        r.stop = Object.assign({}, d.stopReason, { pc: d.pc });
        if (this.traceRing) r.trace = this.traceTail();
      }
      return r;
    } catch (e) {
      if (e instanceof Emu.SessionError) throw media(`${step.where}: ${e.message}`, sessionCode(e));
      throw e;
    }
  }
  async loadSnapshot(step, file, s) {
    const snap = await s.readSnapshot(readFile(file, 'snapshot'));
    if (!Emu.profiles[snap.machine]) throw media(`${file}: a snapshot of a machine this CLOADM does not have (${snap.machine})`);
    return this.record(step, { file, message: s.openSnapshot(snap) });
  }
  // the MCP server's load: a program card (Session.runProgram: a .json, or a file with its card beside it), or a file
  // (Session.loadFile: a disk image into drive 0, anything else as the Session loads it)
  async load(step, file, s) {
    const card = programCardOf(file);
    if (card) {
      // explicit arguments > the card > the machine as it is: a --machine or --option given is the caller's
      const given = new Set(this.setup.options.map((o) => o.key));
      const explicit = this.setup.given ? { machine: this.setup.machine, config: Object.fromEntries(Object.entries(Emu.checkedConfig(this.setup.machine, Object.fromEntries(this.setup.options.map((o) => [o.key, o.value]))).config).filter(([k]) => given.has(k))) } : {};
      let message;
      try { message = s.runProgram(card.path, card.read, { explicit }); } catch (e) {
        if (e instanceof Emu.SessionError) throw media(`${step.where}: ${e.message}`, sessionCode(e));
        throw e;
      }
      // a bundled program's path, with a file of that name in the working folder too: CLOADM's card is the one loaded
      // (documented: "from any folder"), and the note says so, once, beside the step
      return this.record(step, Object.assign({ file, program: card.path, message }, card.shadows ? { note: `${card.path} is one of the programs CLOADM brings: its own card is loaded, not the file of that name in this folder (load ./${card.path} for yours)` } : {}));
    }
    const { message } = await s.loadFile(path.basename(file), readFile(file, 'file'));
    return this.record(step, Object.assign({ file, message }, diskNote(message)));
  }
  // the page's assembler panel's Run and MCP's assemble_and_run: assembled for the machine's own CPU (the 6309's
  // instructions too), started fresh by Session.runAssembled
  async asm(step, { file }, s) {
    const res = assembleFile(file, this.m.config.cpu);
    const message = s.runAssembled(res);
    return this.record(step, Object.assign({ file }, Emu.assembledSummary(res), { message }));
  }
  // a symbol map (--assemble's --map, or a linker's) replaces the labels --disasm and --wait-for pc:LABEL use
  async symbols(step, file, s) {
    let count;
    try { count = s.loadSymbols(readFile(file, 'symbol map')); } catch (e) { if (e instanceof Emu.SymbolMapError) throw media(`${file}: ${e.message}`); throw e; }
    return this.record(step, { file, count });
  }
  async cart(step, file, s) {
    const { message } = await s.loadFile(path.basename(file), readFile(file, 'cartridge'), { as: 'cart' });
    return this.record(step, { file, message });
  }
  async tape(step, file, s) {
    return this.record(step, { file, message: s.insertTape(path.basename(file), readFile(file, 'tape'), { strict: true }) });   // (a file that is no tape: bad-media)
  }
  // the disks: the Session's drives (Drives), as the MCP server's insert_disk, new_disk, write_protect, eject_disk and
  // save_disk use them; a refusal is the machine's (exit 3)
  async disk(step, { drive, file, writeProtected }, s) {
    const message = await this.drives(step, () => s.drives.importImage(path.basename(file), readFile(file, 'disk image'), drive, { writeProtected }));
    // (the drive's own state, as the MCP server's insert_disk reports it: Drives.isWriteProtected)
    const wp = s.drives.isWriteProtected(drive);
    return this.record(step, Object.assign({ file, drive, message }, wp ? { writeProtected: true } : {}, diskNote(message)));
  }
  async newDisk(step, { drive, format, tracks, heads }, s) {
    const size = Emu.newDiskSize(s.drives, format, tracks, heads);
    const message = await this.drives(step, () => s.drives.newDisk(drive, size));
    return this.record(step, Object.assign({ drive }, size, { message }, diskNote(message)));
  }
  async writeProtect(step, { drive, on }, s) {
    await this.drives(step, () => s.drives.setWriteProtect(drive, on));
    return this.record(step, { drive, writeProtected: s.drives.isWriteProtected(drive) });   // (the drive's own state)
  }
  async eject(step, drive, s) {
    await this.drives(step, () => s.drives.eject(drive));
    return this.record(step, { drive });
  }
  async saveDisk(step, { drive, file }, s) {
    const { name, bytes } = await this.drives(step, () => s.drives.download(drive));
    writeFile(file, bytes);
    return this.record(step, { drive, file, image: name, size: bytes.length });
  }
  async drives(step, fn) {
    try { return await fn(); } catch (e) { if (e instanceof Emu.SessionError) throw media(`${step.where}: ${e.message}`, sessionCode(e)); throw e; }
  }
  async type(step, { text, items }, s) {
    const m = this.m;
    for (const it of items) {
      if (typeof it === 'string') {
        const bad = s.untypable(it);
        if (bad.length) throw usage(`${step.where}: the ${m.profile.name} has no key for "${bad.join('')}"${m.useStub ? '' : ' (BASIC reads the keyboard matrix)'}`, 'untypable');
        continue;
      }
      if (!m.useStub && !m.keyPos[it.key]) throw usage(`${step.where}: the ${m.profile.name}'s keyboard has no ${it.key} key`, 'untypable');
    }
    // the stub firmware takes key codes (its POLCAT), BASIC reads the matrix: keys that are no character are pressed
    const STUB = { BREAK: 3, CLEAR: 12, LEFT: 8, RIGHT: 9, DOWN: 10, UP: 94 };
    // With a ROM the text is typed paced by what the machine consumes (the typing Claude's type_text does): a key is held until the
    // machine has read it, and nothing is pressed after an ENTER until it reads the keyboard again, so a line editor busy storing a
    // line drops no key of the next. (Unpaced, back-to-back numbered lines lost the first digit of the next line's number.) The
    // built-in firmware takes key codes from its own queue at its own pace, so those go in as they were.
    // (the characters between two keys that are no character go in as one job: a job ends without waiting for its last key to come up,
    // so two jobs back to back would press a repeated key, the second 0 of 200, before the machine has seen the first one go)
    const jobs = [];
    let run = '';
    const flush = () => {
      if (!run) return;
      if (m.useStub || s.refuseTyping(m)) s.typeText(run);
      else { s.personInput(m); jobs.push(s.typeTextPaced(run, m)); }
      run = '';
    };
    for (const it of items) {
      if (typeof it === 'string') { run += it; continue; }
      flush();
      if (m.useStub) m.stubKeys.push(STUB[it.key]);
      else m.typist.press(it.key);
    }
    flush();
    const secs = this.timeout, limit = this.framesFor(secs);
    let n = 0;
    while (m.typist.busy || m.stubKeys.length) {
      if (s.paused) {   // a stop (watch, stop-on) ends the step there: what was not typed is dropped
        const left = m.stubKeys.length + m.typist.queue.length;
        m.typist.clear(); m.stubKeys.length = 0;
        return this.record(step, { text, frames: n, untyped: left });
      }
      if (n >= limit) {
        const left = m.stubKeys.length + m.typist.queue.length;
        m.typist.clear(); m.stubKeys.length = 0;   // what was not taken is dropped, so a later step starts clean
        throw this.stalled('keys-not-taken', `${step.where}: the machine did not take the typed keys within ${secs} s (${left} left)${holdHint(items)}`);
      }
      await this.frame(); n++;
    }
    // a paced job that ended without every key read (the machine stopped reading the keyboard, or was reset) is a step that failed
    const short = jobs.find((j) => j.status !== 'done');
    if (short) throw this.stalled('keys-not-taken', `${step.where}: the machine took ${short.consumed} of the ${short.requested} typed keys (${short.status})${holdHint(items)}`);
    return this.record(step, { text, frames: n });
  }
  async frames(step, n) { return this.record(step, { frames: await this.runFrames(n) }); }
  async seconds(step, sec) { return this.record(step, { seconds: sec, frames: await this.runFrames(this.framesFor(sec)) }); }
  // a condition as it runs now: a pc or mem condition with its address (js/address.js; a label from --asm or --symbols;
  // an unknown one is a usage error) and its test (js/conditions.js; a tape condition with no tape in the deck is refused)
  resolved(c, s, what, where) {
    try {
      const r = Emu.resolveCondition(c, s.labels);
      return Object.assign({}, r, { holds: Emu.conditionTest(s, r) });
    } catch (e) {
      if (!(e instanceof Emu.ConditionError)) throw e;
      // pc:D24 is a label to the parser, but no label and hex digits: most likely $4D24 with its $ taken by the shell
      if (e.addressError && e.addressError.bareHex) throw usage(`${what}: ${bareHexMessage(e.addressError.bareHex, 'address', !where.startsWith('--'))}`);
      if (e.addressError) throw usage(`${what}: ${e.message.replace(/: an assembly or a symbol map gives them\)$/, '; --asm and --symbols give them)')}`);
      throw media(`${what}: ${e.message}`, 'rejected');
    }
  }
  // Run until c holds, at most `limit` frames -> { frames, met }. met is false when the limit came first, or a stop of
  // the run's own (watch, stop-on) ended it: the machine stays stopped there.
  async runUntil(c, limit, s) {
    let n = 0;   // the frames THIS wait has run: the limit is counted from its start, never from power-on
    if (c.kind === 'pc') {
      // a breakpoint stops the machine at the instruction, not at the end of a frame
      const d = s.debug, had = d.breakpoints().includes(c.address);
      const own = () => d.stopped && !!d.stopReason && d.stopReason.kind === 'breakpoint' && this.m.cpu.pc === c.address;
      if (!had) d.addBreakpoint(c.address);
      try {
        while (this.m.cpu.pc !== c.address) {
          if (n >= limit) return { frames: n, met: false };
          if (await this.frame()) { n++; continue; }
          if (own()) break;
          if (s.paused) return { frames: n, met: false };
        }
      } finally {
        if (!had) d.removeBreakpoint(c.address);
        if (own()) d.resume();
      }
      return { frames: n, met: true };
    }
    while (!c.holds()) {
      if (n >= limit || s.paused) return { frames: n, met: false };
      await this.frame(); n++;
    }
    return { frames: n, met: true };
  }
  async waitFor(step, c, s) {
    const secs = this.timeout, limit = this.framesFor(secs);
    const what = step.where.startsWith('--') ? `wait-for ${condText(c)}` : `${step.where}: wait-for ${condText(c)}`;
    c = this.resolved(c, s, what, step.where);
    const from = this.m.frameCount, r = await this.runUntil(c, limit, s);
    if (!r.met && !s.paused) throw this.stalled('timeout', `${what} timed out after ${secs} s: ${r.frames} frames from the wait's start at machine frame ${from}${c.kind === 'pc' ? ` (the PC is ${Emu.hex(this.m.cpu.pc)})` : ''}`);
    return this.record(step, Object.assign({ condition: condText(c), frames: r.frames, from, met: r.met }, c.label ? { address: c.address } : {}));
  }
  async expectScreen(step, re) {
    const t = this.screen();
    if (!t.text) throw this.failed('expect-failed', `${step.where}: no text on the screen to match ${re} (${t.reason})`);
    if (!re.test(t.lines.join('\n'))) throw this.failed('expect-failed', `${step.where}: the screen does not match ${re}`);
    return this.record(step, { pattern: String(re), met: true });
  }
  async expectMem(step, { address: a, value }, s) {
    const got = s.readByte(a);
    if (got !== value) throw this.failed('expect-failed', `${step.where}: ${Emu.hex(a)} holds ${Emu.hex(got, 2)}, not ${Emu.hex(value, 2)}`);
    return this.record(step, { address: a, value, met: true });
  }
  // the frame against a reference PNG, pixel for pixel (all four bytes of each)
  async expectScreenshot(step, { file }) {
    const ref = decodePng(readFile(file, 'reference PNG'), file);
    // the comparison MCP's compare_screenshot makes (pictureCompare): a reference of another size does not match
    const c = Emu.pictureCompare(this.s.picture({ drawing: this.drawing }).frame, ref, { tolerance: this.tolerance, diff: !!this.diffFile });
    const { diff, matches, ...r } = Object.assign({ file }, c);
    if (diff) { writeFile(this.diffFile, rgbaPng(c.width, c.height, diff)); r.diff = this.diffFile; }
    if (c.reference) throw this.failed('expect-failed', `${step.where}: ${c.note.replace('the reference', file)}`, { screenshot: r });
    if (!matches) {
      const at = `first at (${c.first.x},${c.first.y}): expected ${c.first.expected}, got ${c.first.actual}`;
      throw this.failed('expect-failed', `${step.where}: ${c.differing} ${c.differing === 1 ? 'pixel differs' : 'pixels differ'} from ${file} (tolerance ${this.tolerance}); ${at}`, { screenshot: r });
    }
    return this.record(step, Object.assign(r, { met: true }));
  }
  // keys held down in the matrix (as a finger would) for some frames, then let go
  // (with until: held until the condition holds, at most `frames` frames, else exit 1 as a wait-for that timed out)
  async hold(step, { keys, joystick, frames, until }, s) {
    // the keys and the sticks: the MCP server's check and hold (Emu.checkedHold, Session.holdKeys), which let them go
    // and put each stick given back as it was after
    const m = this.m, hold = { keys, joystick };
    try { Emu.checkedHold(m, hold); } catch (e) {
      if (!(e instanceof Emu.HoldError)) throw e;
      if (e.code === 'no-joystick') throw media(`${step.where}: ${e.message}`, 'rejected');
      throw usage(`${step.where}: ${e.message}`, e.code === 'bad-key' ? 'untypable' : 'usage');
    }
    const what = `${step.where}: hold until ${until ? condText(until) : ''}`;
    const c = until && this.resolved(until, s, what, step.where);
    const limit = frames != null ? frames : Math.min(HOLD_LIMIT, this.framesFor(this.timeout));
    const h = await this.s.holdKeys(hold, async () => (c ? this.runUntil(c, limit, s) : { frames: await this.runFrames(frames) }), m);
    const r = h.result, read = h.read;
    const held = Object.assign({ keys: h.keys }, h.keys.length ? { seen: h.seen, read } : {}, joystick ? { joystick } : {});
    if (!c) return this.record(step, Object.assign(held, { frames: r.frames }));
    if (!r.met && !s.paused) throw this.stalled('timeout', `${what}: did not hold within ${limit} frames${read ? '' : ` (${unreadKeys(h.seen)})`}`);
    return this.record(step, Object.assign(held, { frames: r.frames, condition: condText(c), met: r.met }, c.label ? { address: c.address } : {}));
  }
  // the --wav output stage: the page's AudioOutput without its DC-blocking filter, at WAV_SCALE; write(chunk) takes
  // each frame's samples. Its frames' sample counts come from a sampleClock at the machine's exact frame rate.
  // start recording the sound (ending one under way): written by endWav, when the run ends (js/media/recording.js)
  async wavStep(step, { file }) {
    this.endWav();
    const result = this.record(step, { file, rate: WAV_RATE, bits: 16, dacStep: WAV_SCALE / 63 });
    this.wav = { file, rec: this.s.startRecording('sound'), result };
    return result;
  }
  async wavStop(step) {
    const w = this.wav;
    if (!w) throw usage(`${step.where}: no sound recording to stop (wav starts one)`);
    this.endWav();
    return this.record(step, { file: w.file, samples: w.result.samples });
  }
  endWav() {
    const w = this.wav;
    if (!w) return;
    this.wav = null;
    const r = this.s.stopRecording(w.rec);
    writeFile(w.file, r.bytes);
    Object.assign(w.result, { samples: r.samples, seconds: r.seconds });
  }
  // start recording the picture and sound (ending a recording under way): an AVI (record) or a directory of PNGs, a
  // WAV and an ffconcat list (record-dir), written by endRecord when the run ends, even when it fails
  async recordStep(step, { file, dir }) {
    this.endRecord();
    const m = this.m, rate = Emu.frameRate(m.tickHz, m.frameCycles);
    const rec = { file, dir, rate, startFrame: m.frameCount };
    if (file) rec.rec = this.s.startRecording('video', { maxBytes: this.recordLimit });
    else {
      try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { throw media(`${step.where}: cannot make ${dir}: ${e.code || e.message}`, 'cannot-write'); }
      rec.rec = this.s.startRecording('frames', { onFrame: (frame, i) => writeFile(path.join(dir, recordPng(i)), framePng(frame)) });
    }
    rec.result = this.record(step, Object.assign(file ? { file } : { dir }, { fps: `${rate.num}/${rate.den}`, rate: WAV_RATE, bits: 16 }));
    this.rec = rec;
    return rec.result;
  }
  async recordStop(step) {
    const r = this.rec;
    if (!r) throw usage(`${step.where}: no recording to stop (record or record-dir starts one)`);
    this.endRecord();
    return this.record(step, Object.assign(r.file ? { file: r.file } : { dir: r.dir }, { frames: r.result.frames }));
  }
  // a frame the --record recording could not take (the Session ended it: RecordingStoppedError) -> the run's error,
  // the recording written up to there by endRecord when the run ends
  recordStopped(e) {
    const r = this.rec;
    if (!r || e.recording !== r.rec) return;
    const c = e.cause;
    if (c.code === 'record-size-changed') throw media(`recording ${r.file || r.dir}: frame ${c.frame} of the recording (machine frame ${this.m.frameCount}) is ${c.width}x${c.height}, the frames before it ${c.was.width}x${c.was.height} (a mode or monitor change); record each part separately, with record-stop and a new record`, 'record-size-changed');
    throw media(`recording ${r.file}: frame ${c.frame} would take it past the AVI 1.0 limit of 1 GiB (${this.recordLimit} bytes); record a long run with --record-dir DIR (PNGs, a WAV and an ffconcat list), or end this one sooner with --record-stop`, 'record-too-big');
  }
  // write the recording under way (if any): what it holds so far, even when the run failed part way
  endRecord() {
    const r = this.rec;
    if (!r) return;
    this.rec = null;
    Object.assign(r.result, { frames: r.rec.frames, width: r.rec.width, height: r.rec.height });
    if (r.file) {
      let c;
      try { c = this.s.stopRecording(r.rec); } catch (e) { if (e instanceof Emu.RecordingError && e.code === 'record-empty') throw usage(`recording ${r.file}: no frames ran while it recorded`); throw e; }
      writeFile(r.file, c.bytes);
      Object.assign(r.result, { size: c.bytes.length, samples: c.samples });
      return;
    }
    const c = this.s.stopRecording(r.rec);
    writeFile(path.join(r.dir, 'sound.wav'), c.bytes);
    writeFile(path.join(r.dir, 'frames.ffconcat'), ffconcat(c.frames, r.rate));
    Object.assign(r.result, { samples: c.samples });
  }
  // trace the serial port (ending a trace under way): written by endSerialTrace, when the run ends
  async serialTraceStep(step, { file }) {
    this.start();
    this.endSerialTrace();
    const result = this.record(step, { file, limit: SERIAL_TRACE_LIMIT });
    this.serialTrace = { file, trace: this.s.serial.trace({ limit: SERIAL_TRACE_LIMIT }), result };
    return result;
  }
  endSerialTrace() {
    const t = this.serialTrace;
    if (!t) return;
    this.serialTrace = null;
    this.s.serial.flush();
    const events = t.trace.events;
    t.trace.stop();
    writeFile(t.file, Buffer.from(events.map((e) => JSON.stringify(e) + '\n').join('')));
    Object.assign(t.result, { events: events.length, dropped: t.trace.dropped });
  }
  // trace the disk controller (ending a trace under way): written by endDiskTrace, when the run ends
  async diskTraceStep(step, { file }) {
    this.start();
    this.endDiskTrace();
    const result = this.record(step, { file, limit: DISK_TRACE_LIMIT });
    this.diskTrace = { file, trace: this.s.disk.trace({ limit: DISK_TRACE_LIMIT }), result };
    return result;
  }
  endDiskTrace() {
    const t = this.diskTrace;
    if (!t) return;
    this.diskTrace = null;
    const events = t.trace.events;
    t.trace.stop();
    writeFile(t.file, Buffer.from(events.map((e) => JSON.stringify(e) + '\n').join('')));
    Object.assign(t.result, { events: events.length, dropped: t.trace.dropped });
  }
  // start a hot-spot profile (ending one under way): written by endProfile, at profile-stop or when the run ends
  async profileStep(step, { file, mode }, s) {
    this.endProfile();
    const p = s.profile({ mode });
    const result = this.record(step, { file, mode });
    this.prof = { file, p, result };
    return result;
  }
  async profileStop(step) {
    const pr = this.prof;
    if (!pr) throw usage(`${step.where}: no profile to stop (profile starts one)`);
    this.endProfile();
    const { total, halted, unattributed, rows, labels } = pr.result;
    return this.record(step, Object.assign({ file: pr.file, mode: pr.result.mode, total, halted, unattributed, rows }, labels ? { labels } : {}));
  }
  endProfile() {
    const pr = this.prof;
    if (!pr) return null;
    this.prof = null;
    // the MCP server's profile report (Session.stopProfile); with no labels (from --asm or --symbols) every row is a
    // 256-byte page, and it says so in labels: the counts are right, the names missing
    const { text, ...r } = this.s.stopProfile(pr.p, { howToLabel: '--symbols FILE (or --asm)' });
    writeFile(pr.file, this.json ? JSON.stringify(r, null, 2) : `${text}\n`);
    Object.assign(pr.result, { total: r.total, halted: r.halted, unattributed: r.unattributed, rows: r.rows.length }, r.labels ? { labels: r.labels } : {});
    return pr.result;
  }
  // (unchanged: the same picture as the last screen or screenshot step saw, frames later; Session.picture)
  async screenStep(step) { const { unchanged } = this.s.picture({ note: true, drawing: this.drawing }); return this.record(step, Object.assign(this.screen(), unchanged ? { unchanged } : {})); }
  // the picture as text (js/screen-pixels.js), from the frame screenshot saves
  async screenGfx(step, { region, scale }) {
    const { frame, midFrame } = this.s.picture({ drawing: this.drawing });
    let r;
    try { r = Object.assign({ mid_frame: midFrame }, Emu.screenPixels(this.m, frame, { region, scale })); } catch (e) { if (e instanceof Emu.PixelsError) throw usage(`${step.where}: ${e.message}`); throw e; }
    return this.record(step, r);
  }
  // the last whole frame (Session.picture, as the MCP server's screenshot): a machine stopped inside a frame (a step,
  // a stop at an instruction) gives the last complete one, mid_frame true. unchanged: the same picture as the last
  // screen or screenshot step saw, frames later ({ frames, since_frame }): a frozen program shows the same picture
  // again and again; so does one waiting for input, so this is a note, not a failure.
  async screenshot(step, { file }) {
    const { frame, midFrame, unchanged } = this.s.picture({ note: true, drawing: this.drawing });
    writeFile(file, framePng(frame));
    return this.record(step, Object.assign({ file, width: frame.width, height: frame.height, mid_frame: midFrame }, unchanged ? { unchanged } : {}));
  }
  async peek(step, { address: a, length }, s) {
    return this.record(step, { address: a, length, bytes: Array.from({ length }, (_, i) => s.readByte(a + i)) });
  }
  async poke(step, { address: a, bytes }, s) { return this.record(step, { address: a, bytes, landed: s.pokeBytes(a, bytes, this.m) }); }
  // 16-bit values, high byte first: the bytes poke would write for them
  async pokeWord(step, { address: a, words, bytes }, s) { return this.record(step, { address: a, words, bytes, landed: s.pokeBytes(a, bytes, this.m) }); }
  async registers(step, v, s) { return this.record(step, { cpu: this.m.config.cpu, registers: s.debug.registers() }); }
  async setRegisters(step, pairs, s) {
    const given = {};
    for (const [name, value] of pairs) {
      if (Object.hasOwn(given, name.toLowerCase())) throw usage(`${step.where}: ${name.toLowerCase()} is given twice`);
      given[name.toLowerCase()] = value;
    }
    let now;
    try { now = s.debug.setRegisters(given); } catch (e) { if (e instanceof Emu.RegisterError) throw usage(`${step.where}: ${e.message}`); throw e; }
    return this.record(step, { set: Object.fromEntries(Object.keys(given).map((n) => [n, now[n]])), registers: now });
  }
  async find(step, { pattern, from, to }, s) {
    const r = Emu.findBytes((a) => s.readByte(a), pattern, { from, to });
    return this.record(step, Object.assign({ pattern: Emu.patternText(pattern), from, to }, r));
  }
  async printout(step, file, s) {
    const { text, lines, bytes } = s.printoutReport();
    if (file) writeFile(file, text);
    return this.record(step, Object.assign(file ? { file } : { text }, { lines, bytes }));
  }
  async disasm(step, { address: a, count }, s) {
    // the page's disassemble, which names the session's labels (from --asm or --symbols), as MCP's does
    return this.record(step, Emu.disassembleTool(s.chatTarget(), { address: a == null ? this.m.cpu.pc : a, count }));
  }
  async stepInstructions(step, n, s) {
    const d = s.debug, mm = this.m;
    let fc = mm.frameCount;
    const { ran, cycles, halted } = d.stepN(n, { onStep: () => { if (mm.frameCount !== fc) { fc = mm.frameCount; s.frameClosed(); } } });
    // a watch or stop-on stop stays stopped there (the result's stop); otherwise the machine runs on
    if (!d.stopped || halted) d.resume();
    return this.record(step, Object.assign({ instructions: ran, cycles, registers: d.registers() }, halted ? { stopped: 'halted' } : {}));
  }
  async watch(step, { none, access, start, end }, s) {
    if (none) { for (const w of this.watches) s.debug.removeWatchpoint(w); this.watches = []; return this.record(step, { watchpoints: 0 }); }
    if (this.watches.length >= Emu.DEBUG_LIMITS.watchpoints) throw usage(`${step.where}: at most ${Emu.DEBUG_LIMITS.watchpoints} watchpoints (watch none removes them)`);
    this.watches.push(s.debug.addWatchpoint(start, end - start + 1, { read: access !== 'write', write: access !== 'read' }));
    return this.record(step, { access, start, end, watchpoints: this.watches.length });
  }
  async stopOn(step, cond, s) { return this.record(step, s.debug.setConditions(cond)); }
  async traceRingStep(step, n, s) {
    const d = s.debug;
    this.traceRing = n;
    d.traceSize = n;   // exactly N kept, as set_stop_conditions trace: N keeps
    d.tracing = true;
    return this.record(step, { instructions: n });
  }
  // the last trace-ring instructions (none when the debugger was never made)
  traceTail() { const d = this.s && this.s.debugger; return d ? d.traceTail(this.traceRing) : []; }
  // the Session's memory copies (Session.saveRam / diffRam), the page's Debugger's and MCP's memory_diff's
  async saveRam(step, name, s) {
    try { s.saveRam(name); } catch (e) { if (e instanceof Emu.MemoryCopyError) throw usage(`${step.where}: ${e.message}`); throw e; }
    return this.record(step, { name, bytes: 0x10000 });
  }
  async diffRam(step, { name, with: other }, s) {
    let r;
    try { r = s.diffRam(name, other); } catch (e) { if (e instanceof Emu.MemoryCopyError) throw usage(`${step.where}: ${e.message}`); throw e; }
    const { against, ...rest } = r;
    return this.record(step, Object.assign({ name: against }, rest));
  }
  async view(step, screen, s) {
    if (!s.hasTwoScreens) throw media(`${step.where}: the ${this.m.profile.name} has one screen; only the Dragon 64 Plus has a second (plus)`, 'rejected');
    s.setDisplay({ screen }, { remember: false });
    return this.record(step, { screen });
  }
  async resetStep(step, v, s) { s.reset(); return this.record(step, { machine: this.machineInfo() }); }
  async powerCycle(step, v, s) { s.powerCycle({ menu: false }); return this.record(step, { machine: this.machineInfo() }); }
  async saveSnapshot(step, file, s) {
    // SOURCE_DATE_EPOCH (seconds), the reproducible-builds convention, fixes the time the file records
    const epoch = process.env.SOURCE_DATE_EPOCH;
    const when = epoch && /^\d+$/.test(epoch) ? new Date(Number(epoch) * 1000) : new Date();
    // the MCP server's save_snapshot rule (Session.checkSnapshotSave): a name ending .cloadm, and a file already
    // there replaced only if it is a snapshot
    let old = null;
    try { old = fs.readFileSync(file); } catch (e) { if (e.code !== 'ENOENT') throw media(`${step.where}: cannot read ${file} to check it: ${e.code || e.message}`, 'cannot-read'); }
    // (its name was checked when the arguments were read: what is left is a file there that is no snapshot)
    try { await s.checkSnapshotSave(file, old); } catch (e) {
      if (e instanceof Emu.SnapshotSaveError) throw media(`${step.where}: ${e.message}`, 'cannot-write');
      throw e;
    }
    const { bytes } = await s.snapshotFile(when);
    writeFile(file, bytes);
    return this.record(step, { file, size: bytes.length });
  }
  async info(step) { return this.record(step, this.machineInfo()); }
  // ---- share links (js/link-tools.js, the MCP server's make_link, read_link, open_link, run_link, detect_setup) ----
  // the short-link server (cli/mcp.js shortLinkStore: CLOADM_SHORT_LINK_SERVER, else s.cloadm.dev) and the bundled
  // programs' files a link needs (LIZA's builds, the examples an INCLUDE names)
  linkStore() {
    try { return require('./mcp.js').shortLinkStore(); } catch (e) { throw usage(e.message); }
  }
  linkRead() { return (f) => readFile(path.join(ROOT, 'examples', path.basename(f)), 'program'); }
  async makeLink(step, req, s) {
    const r = Object.assign({}, req);
    if (req.kind === 'file') r.file = { name: path.basename(req.file), bytes: readFile(req.file, 'file') };
    else if (req.kind === 'source') { r.source = new TextDecoder().decode(readFile(req.file, 'source')); r.name = path.basename(req.file); r.file = null; }
    else r.file = null;
    return this.record(step, await s.links.make(r, { store: req.short ? this.linkStore() : null, read: this.linkRead() }));
  }
  async readLink(step, text) {
    // (read on a Session of its own: reading opens nothing, on no machine)
    return this.record(step, await new Emu.Session({ welcomeMenu: false }).links.read(text, { store: this.linkStore() }));
  }
  async openLink(step, text, s) {
    let r;
    try { r = await s.links.open(text, { store: this.linkStore(), read: this.linkRead() }); }
    catch (e) { if (e instanceof Emu.SessionError && e.linkReason) throw media(`${step.where}: ${e.linkReason}: ${e.message}`, 'bad-link'); throw e; }
    return this.record(step, r);
  }
  async runLink(step, v, s) { return this.record(step, await s.links.run({ read: this.linkRead() })); }
  async detectSetup(step, files, s) {
    return this.record(step, { files, setup: s.links.detect(files.map((f) => ({ name: path.basename(f), bytes: readFile(f, 'file') }))) });
  }
  machineInfo() {
    if (!this.s) return null;
    return Emu.machineSummary(this.m);   // the MCP server's and the embed API's summary
  }
}
const STEP_METHODS = {
  'load-snapshot': 'loadSnapshot', load: 'load', asm: 'asm', symbols: 'symbols', cart: 'cart', tape: 'tape', disk: 'disk',
  'new-disk': 'newDisk', 'write-protect': 'writeProtect', eject: 'eject', 'save-disk': 'saveDisk',
  type: 'type', frames: 'frames', seconds: 'seconds', 'wait-for': 'waitFor', 'expect-screen': 'expectScreen',
  'expect-mem': 'expectMem', 'expect-screenshot': 'expectScreenshot', hold: 'hold', wav: 'wavStep', 'wav-stop': 'wavStop', 'serial-trace': 'serialTraceStep', 'disk-trace': 'diskTraceStep', profile: 'profileStep', 'profile-stop': 'profileStop',
  record: 'recordStep', 'record-dir': 'recordStep', 'record-stop': 'recordStop', screen: 'screenStep', 'screen-gfx': 'screenGfx', screenshot: 'screenshot', peek: 'peek', poke: 'poke', 'poke-word': 'pokeWord',
  registers: 'registers', 'set-registers': 'setRegisters', find: 'find', printout: 'printout', disasm: 'disasm', step: 'stepInstructions', reset: 'resetStep',
  'power-cycle': 'powerCycle', view: 'view', 'save-snapshot': 'saveSnapshot', info: 'info',
  'make-link': 'makeLink', 'read-link': 'readLink', 'open-link': 'openLink', 'run-link': 'runLink', 'detect-setup': 'detectSetup',
  watch: 'watch', 'stop-on': 'stopOn', 'trace-ring': 'traceRingStep', 'save-ram': 'saveRam', 'diff-ram': 'diffRam',
};
// the steps that run the machine: each continues it from a stop an earlier step ended on
const RUNNING = new Set(['type', 'frames', 'seconds', 'wait-for', 'hold', 'step']);
// record-dir's files: frame k's PNG, and the ffconcat list that plays them at the exact frame rate. Frame k starts at
// k x den / num seconds; each duration is the difference of those starts rounded to the microsecond, so the list
// adds up to the run's length without drifting. The last file is listed twice (ffmpeg's concat demuxer ignores the
// last entry's duration otherwise).
const recordPng = (k) => `frame${String(k).padStart(5, '0')}.png`;
function ffconcat(frames, { num, den }) {
  const at = (k) => (BigInt(k) * BigInt(den) * 1000000n + BigInt(num) / 2n) / BigInt(num);   // microseconds, rounded
  const us = (d) => `${d / 1000000n}.${String(d % 1000000n).padStart(6, '0')}`;
  const lines = ['ffconcat version 1.0'];
  for (let k = 0; k < frames; k++) lines.push(`file ${recordPng(k)}`, `duration ${us(at(k + 1) - at(k))}`);
  if (frames) lines.push(`file ${recordPng(frames - 1)}`);
  return Buffer.from(lines.join('\n') + '\n');
}
const condText = (c) => Emu.conditionText(c);
// a Session's refusal's code: a file of a kind not taken is bad-media (Session.loadFile, insertTape, the drives), as
// the MCP server says it; any other is the machine's (rejected)
const sessionCode = (e) => (e instanceof Emu.FileLoadError && e.code === 'bad-media' ? 'bad-media' : 'rejected');
const hex2 = (b) => b.toString(16).toUpperCase().padStart(2, '0');

// a step's result as the human output prints it (null: the step prints nothing)
// a disk mounted without a disk ROM (on the disk controller alone): the step's result carries the page's note, which
// the command line also prints to stderr (an added field: the JSON's schemaVersion is unchanged)
const diskNote = (message) => (typeof message === 'string' && message.endsWith(Emu.BARE_NOTE) ? { note: message } : {});
function humanText(r) {
  switch (r.step) {
    case 'screen': return r.text ? r.lines.join('\n') : `(no text on the screen: ${r.mode}: ${r.reason})`;
    case 'screen-gfx': return r.text;
    case 'peek': {
      const lines = [];
      for (let i = 0; i < r.length; i += 16) lines.push(`${Emu.hex(r.address + i)}: ${r.bytes.slice(i, i + 16).map(hex2).join(' ')}`);
      return lines.join('\n');
    }
    case 'info': return `${r.name} (${r.machine}) ${Object.entries(r.config).map(([k, v]) => `${k}=${v}`).join(' ')} · ${r.roms ? 'your ROMs' : 'built-in firmware'} · frame ${r.frame} · PC ${Emu.hex(r.pc)}`;
    case 'registers': return regsText(r.registers);
    case 'find': return r.matches.length ? `${r.matches.map((a) => Emu.hex(a)).join(' ')}${r.truncated ? ` (more: narrow ${Emu.hex(r.from)}-${Emu.hex(r.to)})` : ''}` : `${r.pattern}: not found in ${Emu.hex(r.from)}-${Emu.hex(r.to)}`;
    case 'printout': return r.file ? null : r.text;
    case 'make-link': return r.url;
    case 'read-link': return r.opens ? `${r.kind} for the ${r.model} (${r.machine}), on ${r.firmware === 'roms' ? 'its ROMs' : 'the built-in firmware'}, a ${r.link} link: ${JSON.stringify(r.holds)}${r.link_content ? `\n${r.untrusted}:\n${JSON.stringify(r.link_content, null, 2)}` : ''}` : `can't open (${r.problem}): ${r.message}`;
    case 'open-link': return `${r.kind} opened on the ${r.model}: ${r.state}${r.run ? `; run-link ${r.run}` : ''}${r.message ? ` (${r.message})` : ''}`;
    case 'run-link': return r.what;
    case 'detect-setup': return Object.entries(r.setup).map(([k, f]) => `${k}: ${JSON.stringify(f.value)} (${f.level}) ${f.why.join('; ')}`).join('\n');
    case 'step': return regsText(r.registers);
    case 'diff-ram': return [`${r.changed} byte(s) changed ${r.with === 'now' ? 'since' : 'from'} save-ram ${r.name}${r.with === 'now' ? '' : ` to save-ram ${r.with}`}, in ${r.count} range(s)${r.more ? ` (${r.more} not listed)` : ''}`,
      ...r.ranges.map((g) => `${Emu.hex(g.start)}-${Emu.hex(g.end)} (${g.length}): ${g.old} -> ${g.new}`)].join('\n');
    case 'disasm': return r.instructions.map((i) => `${i.label ? `${i.label}:\n` : ''}${Emu.hex(i.address)}  ${i.bytes.padEnd(15)} ${i.text}${i.targetLabel ? `  ; ${i.targetLabel}` : ''}`).join('\n');
    default: return null;
  }
}
// a stop a step ran into (r.stop), and the trace before it (r.trace), as lines
function stopText(st) {
  const at = st.instruction != null ? ` by the instruction at ${Emu.hex(st.instruction)}` : '';
  const why = st.kind === 'watchpoint' ? `${st.access} of ${Emu.hex(st.address)} (value ${Emu.hex(st.value, 2)})${at}`
    : st.kind === 'pc-outside' ? `the PC left ${Emu.hex(st.start)}-${Emu.hex(st.end)}: the instruction at ${Emu.hex(st.from)} went to ${Emu.hex(st.pc)}`
      : st.kind === 's-below' ? `S went below ${Emu.hex(st.limit)} (to ${Emu.hex(st.s)})${at}`
        : st.kind === 'illegal-opcode' ? `an undefined opcode (${st.bytes.map(hex2).join(' ')}) is next`
          : st.kind;
  return `stopped: ${why}; PC ${Emu.hex(st.pc)}`;
}
const traceText = (trace) => trace.map((e) => `  ${Emu.hex(e.pc)}  ${e.bytes.padEnd(15)} ${e.text.padEnd(20)} ${Object.entries(e).filter(([k]) => !['pc', 'bytes', 'text', 'cycles'].includes(k)).map(([k, v]) => `${k.toUpperCase()}=${Emu.hex(v, Emu.REGISTER_VALUE_DIGITS[k] || 4)}`).join(' ')}`).join('\n');
const regsText = (regs) => Object.entries(regs).map(([k, v]) => `${k.toUpperCase()}=${Emu.hex(v, Emu.REGISTER_VALUE_DIGITS[k] || 4)}`).join(' ');

// A script whose steps (with the command line's) load nothing: no program, file, cartridge, tape, disk or snapshot. It then
// tests only the machine's own firmware, which is rarely what a script means (a run that should have failed passes, a
// bug "does not reproduce"): the warning, said once, or null. Steps from the command line alone are not warned about.
const LOADS = new Set(['load', 'asm', 'cart', 'tape', 'disk', 'load-snapshot']);
function loadsNothing(steps) {
  const scripts = [...new Set(steps.filter((st) => !st.where.startsWith('--')).map((st) => st.where.replace(/:\d+$/, '')))];
  if (!scripts.length || steps.some((st) => LOADS.has(st.name))) return null;
  return `${scripts.join(', ')} loads no program (no load, asm, cart, tape, disk or load-snapshot step, here or on the command line): it runs the machine's own firmware only${steps.some((st) => st.name === 'type') ? ', with what it types' : ''}`;
}

// ---------------- the interface, described ----------------
function describe() {
  return {
    name: 'cloadm',
    schemaVersion: SCHEMA_VERSION,
    description: 'Dragon 32/64/200, Tandy Color Computer 1/2/3 and MC-10 emulator, headless: run programs, type, wait for the screen, memory or PC, hold keys, read the screen as text, inspect and change memory and registers, save pictures and snapshots, compare the picture with a reference PNG, record the sound as a WAV, record picture and sound as an AVI. Emulated time only: the same inputs give the same results.',
    usage: USAGE,
    modes: {
      'command line': 'steps as options, run in order; --json prints one object { ok, exit, machine, steps, roms?, error? }',
      assemble: '--assemble FILE --out FILE: assemble to a file and stop; no machine is built (--asm assembles and runs). --cpu or --machine gives the CPU; --format dragondos, decb or raw, or a tape: cas or wav (default from --machine: Dragons dragondos, CoCos decb); --name and --square shape the tape; --map FILE writes "NAME $ADDR" lines; --json prints { ok, exit, assemble: { source, cpu, machine, format, out, size, load, exec, segments, map, tape } }. Its options: assembleOptions',
      script: '--script FILE: a .cloadmscript file, one step per line, "name argument" (the rest of the line; one surrounding pair of double quotes is taken off), # comments; a snapshot (.cloadm) is refused: --load-snapshot opens it',
      mcp: '--mcp: a Model Context Protocol server on stdio; its tools and their schemas come from tools/list (docs/mcp.md)',
      serve: '--serve: the MCP tools over JSON lines: { id, tool, arguments } in, { id, ok, result | error } out (docs/mcp.md)',
    },
    // the flags that are not steps (an added field: schemaVersion is unchanged)
    modeOptions: MODE_FLAGS.map(([name, arg, help]) => ({ name, cli: flagLabel('', name, arg), arg, help })),
    assembleOptions: ASSEMBLE_FLAGS.map(([name, arg, , help]) => ({ name, cli: flagLabel('', name, arg), arg, help })),
    serverOptions: SERVER_FLAGS.map(([name, arg, help]) => ({ name, cli: flagLabel('', name, arg), arg, help })),
    exitCodes: EXIT_TEXT,
    errorCodes: Object.fromEntries(Object.entries(ERROR_CODES).map(([c, [kind, text]]) => [c, { kind, exit: EXIT[kind], description: text }])),
    keys: KEY_NAMES,
    // the programs CLOADM brings, from the programs index (js/program-index.js, written from their cards): --load takes
    // each by its card's path (an added field: schemaVersion is unchanged)
    programs: Emu.PROGRAM_INDEX.map((e) => ({ path: e.path, title: e.title, description: e.description, firmware: e.firmware })),
    defaults: { machine: 'dragon64', timeoutSeconds: DEFAULT_TIMEOUT },
    steps: Object.entries(STEPS).map(([name, def]) => ({
      name, help: def.help,
      cli: `--${name}${def.arg ? ` ${def.optionalArg ? `[${def.arg}]` : def.arg}` : ''}`,
      arg: def.arg, argOptional: !!def.optionalArg, setup: !!def.setup, example: def.example,
    })),
  };
}
function helpText() {
  const rows = Object.entries(STEPS).map(([n, d]) => helpRow(flagLabel('  ', n, d.arg, d.optionalArg), d.help));
  // a table's rows and the index of each row's text in them (ASSEMBLE_FLAGS has what a missing value needs before it)
  const table = (flags, at) => flags.map((f) => helpRow(flagLabel('  ', f[0], f[1]), f[at])).join('\n');
  return `cloadm: run a Dragon, Tandy CoCo or MC-10 headless, for CI and coding agents

Usage: ${USAGE.join('\n       ')}

Steps run in the order given; machine, option, roms, no-roms and fast-cas come first.
${rows.join('\n')}
Short forms: ${Object.entries(ALIASES).map(([a, n]) => `-${a} is --${n}`).join(', ')}.

Modes:
${table(MODE_FLAGS, 2)}

Assemble to a file (--assemble FILE --out FILE; builds no machine):
${table(ASSEMBLE_FLAGS, 3)}

The servers (--mcp or --serve):
${table(SERVER_FLAGS, 2)}

Addresses and values are 0xhex, $hex or decimal: write 0x4D24, or quote '$4D24' (a shell reads $4 as a variable).
Time is emulated time; nothing depends on the wall clock.
Exit codes: 0 success, 1 a condition failed, 2 usage error, 3 media or ROM error, 4 internal error.
Error codes: ${Object.keys(ERROR_CODES).join(', ')} (--describe gives what each means).
Guide: docs/automation.md`;
}
function machineList() {
  return Object.values(Emu.profiles).map((p) => ({
    id: p.id, name: p.name, cpu: p.options.cpu.values,
    options: Object.fromEntries(Object.entries(p.options).map(([k, o]) => [k, { values: o.values, default: o.default }])),
    roms: p.roms.map((r) => ({ id: r.id, label: r.label, required: r.required, files: r.files })),
  }));
}
const errorJson = (e) => Object.assign({ kind: e.kind, code: e.code, message: e.message }, e.errors ? { errors: e.errors } : {}, e.screenshot ? { screenshot: e.screenshot } : {}, e.machine ? { machine: e.machine, serial: e.serial, disk: e.disk } : {}, e.screen ? { screen: e.screen } : {}, e.trace ? { trace: e.trace } : {});
// anything thrown -> a CliError (a bug becomes 'internal' with its stack)
const asCliError = (e) => (e instanceof CliError ? e : new CliError('internal', `internal error: ${e && e.stack || e}`));

// ---------------- --mcp and --serve ----------------
// node cli/cloadm.js --mcp|--serve [--roms PATH]... [--media-root DIR] [--read-only] [--no-skills]
// --no-skills: --mcp serves no agent skill (the plugin's own server: the plugin ships the skill itself)
// A value that says nothing: empty, or a placeholder a launcher did not fill in ("${user_config.roms}": plugin hosts
// pass unset settings through as written, or as "")
const unset = (v) => v === '' || /\$\{[^}]*\}/.test(v);
function parseServerArgs(argv) {
  const o = { mode: null, roms: [], mediaRoot: null, readOnly: false, skills: true };
  for (let i = 0; i < argv.length; i++) {
    const m = /^--([a-z-]+)(?:=([\s\S]*))?$/.exec(argv[i]);
    // --roms=VALUE or --roms VALUE; a value that says nothing counts as not given; --roms with nothing after it is an error
    const name = m && m[1];
    const flag = m && SERVER_FLAGS.find((f) => f[0] === name);
    const value = () => { const v = m[2] != null ? m[2] : argv[++i]; if (v == null) throw usage(`--${name} needs ${flag[1]}`); return unset(v) ? null : v; };
    // the two servers are the MODE_FLAGS rows main() runs itself (no apply)
    const server = m && MODE_FLAGS.find((f) => f[0] === name && !f[3]);
    if (server) { if (o.mode) throw usage(`${SERVERS.map((n) => `--${n}`).join(' or ')}, not both`); o.mode = name; }
    else if (flag && flag[1]) flag[3](o, value());
    else if (flag && m[2] == null) flag[3](o);
    else throw usage(`--${o.mode || 'mcp'} takes ${SERVER_FLAGS.map(([n, a]) => `--${n}${a ? ` ${a}` : ''}`).join(', ').replace(/, ([^,]*)$/, ' and $1')}, not ${argv[i]}`, 'unknown-step');
  }
  return o;
}
// The server's settings file: %APPDATA%\cloadm\config.json on Windows, ~/.config/cloadm/config.json elsewhere
function configPath() {
  return process.platform === 'win32' && process.env.APPDATA ? path.join(process.env.APPDATA, 'cloadm', 'config.json') : path.join(os.homedir(), '.config', 'cloadm', 'config.json');
}
// { roms: [path], mediaRoot: path | null } from the settings file (none: both unset). A path may be ~ or start with ~/ and is
// otherwise taken relative to the file's directory; empty values and unfilled placeholders count as unset.
function readConfig(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') return { roms: [], mediaRoot: null };
    throw usage(`cannot read the config file ${file}: ${e.code || e.message}`, 'cannot-read');
  }
  let c;
  try { c = JSON.parse(text); } catch (e) { throw usage(`the config file ${file} is not valid JSON (${e.message})`); }
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw usage(`the config file ${file} must hold an object: { "roms": ["/path/to/roms"], "mediaRoot": "/path/to/project" }`);
  const extra = Object.keys(c).filter((k) => k !== 'roms' && k !== 'mediaRoot');
  if (extra.length) throw usage(`the config file ${file} has ${extra.map((k) => `"${k}"`).join(', ')}: it takes "roms" and "mediaRoot"`);
  const where = (v) => (v === '~' ? os.homedir() : v.startsWith('~/') ? path.join(os.homedir(), v.slice(2)) : path.resolve(path.dirname(file), v));
  const roms = c.roms == null ? [] : typeof c.roms === 'string' ? [c.roms] : c.roms;
  if (!Array.isArray(roms) || roms.some((r) => typeof r !== 'string')) throw usage(`the config file ${file}: "roms" is a path or a list of paths`);
  if (c.mediaRoot != null && typeof c.mediaRoot !== 'string') throw usage(`the config file ${file}: "mediaRoot" is a path`);
  return { roms: roms.filter((r) => !unset(r)).map(where), mediaRoot: c.mediaRoot == null || unset(c.mediaRoot) ? null : where(c.mediaRoot) };
}
async function server(argv, { input, out, err }) {
  const o = parseServerArgs(argv);
  // each setting from the command line, else from the config file, else unset
  const file = configPath(), c = readConfig(file);
  const from = { roms: o.roms.length ? 'command line' : c.roms.length ? 'config file' : null, mediaRoot: o.mediaRoot ? 'command line' : c.mediaRoot ? 'config file' : 'default' };
  if (!o.roms.length) o.roms = c.roms;
  if (!o.mediaRoot) o.mediaRoot = c.mediaRoot;
  // neither: a folder the person can find, ~/CLOADM (%USERPROFILE%\CLOADM on Windows), made on the first write
  const createRoot = !o.mediaRoot;
  if (createRoot) o.mediaRoot = path.join(os.homedir(), 'CLOADM');
  // read once: the user's own files, never sent to a client; list_models says where each came from
  const roms = o.roms.flatMap(romFiles).map((f) => Object.assign(f, { source: from.roms === 'command line' ? 'cli' : 'config' }));
  // add_roms' store, next to the config file: merged with those at start-up (they win a socket both fill)
  const store = require('./rom-store.js').romStore(path.join(path.dirname(file), 'roms'), { warn: (t) => err(`cloadm ${o.mode}: ${t}`) });
  if (!createRoot) {
    let st;
    try { st = fs.statSync(o.mediaRoot); } catch (e) { throw media(`cannot read the media root ${o.mediaRoot}: ${e.code || e.message}`, 'cannot-read'); }
    if (!st.isDirectory()) throw media(`the media root ${o.mediaRoot} is not a directory`, 'cannot-read');
  }
  const M = require('./mcp.js');
  const T = require('../js/mcp/tools.js');
  const LT = require('../js/mcp/local-tools.js');
  const host = M.nodeHost({ mediaRoot: o.mediaRoot, createRoot, roms, png: framePng, decodePng: (bytes) => decodePng(bytes, 'the reference PNG'), rgbaPng, configPath: file, romStore: store });
  const toolbox = LT.createLocalToolbox(host, { readOnly: o.readOnly });
  const kept = host.roms().length - roms.length;
  err(`cloadm ${o.mode}: ${toolbox.tools().length} tools${o.readOnly ? ' (read-only)' : ''}, ${roms.length} ROM file(s)${from.roms ? ` (${from.roms})` : ''}${kept ? `, ${kept} stored (${store.dir})` : ''}, media root ${createRoot ? o.mediaRoot : fs.realpathSync(o.mediaRoot)} (${from.mediaRoot}); config file ${file}`);
  if (o.mode !== 'mcp') return M.serve({ toolbox, input, out });
  // the agent skill, skills/cloadm/, served over MCP (js/mcp/skills.js) unless --no-skills
  const skills = o.skills ? require('../js/mcp/skills.js').createSkillServer(require('./skill-files.js').servedSkills()) : null;
  return M.mcp({ toolbox, input, out, skills });
}

// ---------------- assembling ----------------
// a source file -> the assembler's result (INCLUDEs are read from the source's own folder); an unreadable file or an assembly error is thrown
function assembleFile(file, cpu) {
  let src;
  try { src = fs.readFileSync(file, 'utf8'); } catch (e) { throw media(`cannot read the source ${file}: ${e.code || e.message}`, 'cannot-read'); }
  const dir = path.dirname(file);
  const include = (n) => { const p = path.join(dir, n); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
  const res = Emu.assemble(src, cpu, { include });
  if (!res.ok) {
    const errors = res.errors.map((e) => ({ line: e.line || null, message: e.message || String(e) }));
    throw new CliError('bad-media', `${file}: ${errors.map((e) => (e.line ? `line ${e.line}: ${e.message}` : e.message)).join('; ')}`, { errors });
  }
  return res;
}
// --assemble FILE --out FILE [...] (ASSEMBLE_FLAGS): assemble to a file and stop. No machine is built.
function assembleOptions(argv) {
  const o = { json: false, square: false, source: null, cpu: null, machine: null, format: null, out: null, map: null, name: null };
  const valued = ASSEMBLE_FLAGS.filter((f) => f[1]).map((f) => f[0]), switches = ASSEMBLE_FLAGS.filter((f) => !f[1]).map((f) => f[0]);
  const takes = `${valued.map((n) => `--${n}`).join(', ')}, ${switches.slice(0, -1).map((n) => `--${n}`).join(', ')} and --${switches[switches.length - 1]}`;
  for (let i = 0; i < argv.length; i++) {
    const m = /^--([a-z][a-z0-9-]*)(?:=([\s\S]*))?$/.exec(argv[i]);
    if (!m) throw usage(`unexpected argument "${argv[i]}" (--assemble takes ${takes})`, 'unknown-step');
    if (switches.includes(m[1])) { if (m[2] != null) throw usage(`--${m[1]} takes nothing`); o[m[1]] = true; continue; }
    if (!valued.includes(m[1])) throw usage(`--assemble builds no machine, so it takes ${takes}, not --${m[1]}`, 'unknown-step');
    const value = m[2] != null ? m[2] : argv[++i];
    if (value == null || value === '') throw usage(`--${m[1]} needs ${ASSEMBLE_FLAGS.find((f) => f[0] === m[1])[2]}`);
    const key = m[1] === 'assemble' ? 'source' : m[1];
    if (o[key] != null) throw usage(`--${m[1]} given twice`);
    o[key] = value;
  }
  return o;
}
// the default name of a program on tape: the source's file name, up to 8 characters, upper case
const tapeName = (file) => path.basename(file).replace(/\.[^.]*$/, '').toUpperCase().replace(/[^ -~]/g, '').slice(0, 8) || 'PROGRAM';
function assembleRun(argv) {
  const o = assembleOptions(argv);
  if (!o.out) throw usage('--assemble needs --out FILE (where the binary goes)');
  let profile = null;
  if (o.machine != null) {
    profile = Emu.profiles[o.machine];
    if (!profile) throw usage(`no machine "${o.machine}" (--list-machines lists them)`, 'bad-option');
  }
  if (!profile && !o.cpu) throw usage('--assemble needs --cpu (6809, 6309, 6803 or 7000) or a --machine to take it from');
  if (!profile && !o.format) throw usage(`--assemble needs --format (${ASSEMBLE_FORMATS.join(', ')}) without a --machine to take it from`);
  if (o.format != null && !ASSEMBLE_FORMATS.includes(o.format)) throw usage(`--format is ${ASSEMBLE_FORMATS.join(', ')}, not "${o.format}"`);
  if (o.cpu != null && !Emu.ASSEMBLER_CPUS.includes(o.cpu)) throw usage(`--cpu is ${Emu.ASSEMBLER_CPUS.join(', ')}, not "${o.cpu}"`);
  if (profile && o.cpu != null && !profile.options.cpu.values.includes(o.cpu)) throw usage(`the ${profile.name} has a ${profile.options.cpu.values.join(' or ')}, not a ${o.cpu}`, 'bad-option');
  const cpu = o.cpu || profile.options.cpu.default;
  const format = o.format || Emu.binaryFormat(profile);
  // the MC-10 and Alice load .c10 tapes, not binary files: no binary format, with or without --format (a tape is another thing)
  const refusal = profile && Emu.binaryFormatRefusal(profile);
  if (refusal && !TAPE_FORMATS.includes(format)) throw usage(`${refusal} --format cas or wav writes a tape for it.`);
  const tape = TAPE_FORMATS.includes(format);
  if (!tape && o.name != null) throw usage('--name is the tape file\'s name: it goes with --format cas or wav');
  if (format !== 'wav' && o.square) throw usage('--square is the shape of a WAV\'s wave: it goes with --format wav');
  if (o.name != null && (o.name.length > 8 || ![...o.name].every((c) => c.charCodeAt(0) >= 0x20 && c.charCodeAt(0) < 0x7F))) throw usage(`--name is up to 8 printable ASCII characters, not "${o.name}"`);
  const res = assembleFile(o.source, cpu);
  if (!res.segments.some((g) => g.data.length)) throw media(`${o.source}: the program assembles to no bytes`);
  let bytes, tapeInfo = null;
  try {
    if (tape) {
      // a tape file is one contiguous range with its load and exec addresses (CLOADM and EXEC), as a DragonDOS file is
      const range = Emu.writeDragonDos(res.segments, res.exec), family = profile ? profile.lineage : cpu === '6803' ? 'mc10' : 'coco';
      const name = o.name != null ? o.name : tapeName(o.source), load = (range[2] << 8) | range[3];
      const cas = Emu.buildCas([{ name, type: 'binary', load, exec: res.exec, data: range.subarray(9) }], { family });
      const wave = o.square ? 'square' : 'sine';
      bytes = format === 'cas' ? cas : Emu.casToWav(cas, { family, wave, gaps: 'player' });
      tapeInfo = Object.assign({ name, family, cas: cas.length }, format === 'wav' ? { wave, sampleRate: 44100, seconds: Math.round((bytes.length - 44) / 2 / 44100 * 100) / 100 } : {});
    } else {
      bytes = format === 'decb' ? Emu.writeDecb(res.segments, res.exec)
        : format === 'dragondos' ? Emu.writeDragonDos(res.segments, res.exec)
          : Emu.writeDragonDos(res.segments, res.exec).subarray(9);
    }
  } catch (e) {
    if (!(e instanceof Emu.WriteError)) throw e;
    throw media(`${o.source}: ${e.message}${e.kind === 'gap' || e.kind === 'overlap' ? (tape ? '; a tape file holds one contiguous range' : '; use --format decb') : ''}`, 'bad-media');
  }
  writeFile(o.out, bytes);
  const symbols = [...res.symbols].filter(([, a]) => Number.isInteger(a) && a >= 0 && a <= 0xFFFF);
  if (o.map) writeFile(o.map, Emu.formatSymbols(res.symbols));
  const lo = Math.min(...res.segments.filter((g) => g.data.length).map((g) => g.addr));
  return {
    source: o.source, cpu, machine: o.machine, format, out: o.out, size: bytes.length, exec: res.exec, load: lo,
    segments: res.segments.map((g) => ({ address: g.addr, length: g.data.length })),
    map: o.map ? { file: o.map, symbols: symbols.length } : null,
    tape: tapeInfo,
    json: o.json,
  };
}

// ---------------- main ----------------
// recordLimit: the AVI size limit (tests set a small one to reach it quickly)
async function main(argv, { out = (t) => process.stdout.write(t + '\n'), err = (t) => process.stderr.write(t + '\n'), input = process.stdin, recordLimit = RECORD_LIMIT } = {}) {
  if (SERVERS.some((n) => argv.includes(`--${n}`))) {
    // stdout is the protocol's: an error starting the server goes to stderr only
    try { return await server(argv, { input, out, err }); } catch (e) { const error = asCliError(e); err(`cloadm: ${error.message}`); return EXIT[error.kind]; }
  }
  if (argv.some((a) => a === '--assemble' || a.startsWith('--assemble='))) {
    let json = argv.includes('--json');
    try {
      const r = assembleRun(argv);
      json = r.json;
      const result = { source: r.source, cpu: r.cpu, machine: r.machine, format: r.format, out: r.out, size: r.size, load: r.load, exec: r.exec, segments: r.segments, map: r.map, tape: r.tape };
      out(json ? JSON.stringify({ ok: true, exit: 0, assemble: result }, null, 2)
        : `${r.source}: ${r.cpu}, ${r.format}, ${r.size} bytes, load ${Emu.hex(r.load)}, exec ${Emu.hex(r.exec)}${r.tape ? `, tape ${r.tape.name} (${r.tape.family}${r.tape.seconds ? `, ${r.tape.seconds} s` : ''})` : ''} -> ${r.out}${r.map ? ` (${r.map.symbols} symbols -> ${r.map.file})` : ''}`);
      return 0;
    } catch (e) {
      const error = asCliError(e);
      if (json) out(JSON.stringify({ ok: false, exit: EXIT[error.kind], error: errorJson(error) }, null, 2));
      else err(`cloadm: ${error.message}`);
      return EXIT[error.kind];
    }
  }
  let opts = { json: argv.includes('--json') };
  const runner = new Runner();
  runner.recordLimit = recordLimit;
  const finish = (code, error = null) => {
    if (opts.json) {
      const o = { ok: code === 0, exit: code, machine: runner.machineInfo(), steps: runner.results };
      if (runner.romReport) o.roms = runner.romReport;
      if (runner.warnings.length) o.warnings = runner.warnings;
      if (error) o.error = errorJson(error);
      out(JSON.stringify(o, null, 2));
    } else if (error) {
      err(`cloadm: ${error.message}`);
      if (error.screen && error.screen.text) err(['screen:', ...error.screen.lines.map((l) => `  |${l}`)].join('\n'));
      if (error.trace && error.trace.length) err(`the last ${error.trace.length} instruction(s):\n${traceText(error.trace)}`);
    }
    return code;
  };
  try {
    opts = parseArgs(argv);
    if (opts.help) { out(helpText()); return 0; }
    if (opts.describe) { out(JSON.stringify(describe(), null, 2)); return 0; }
    if (opts.listMachines) {
      const list = machineList();
      out(opts.json ? JSON.stringify(list, null, 2) : list.map((p) => `${p.id.padEnd(12)}${p.name.padEnd(28)}${Object.entries(p.options).map(([k, o]) => `${k}=${o.values.join('|')}`).join(' ')}`).join('\n'));
      return 0;
    }
    if (!opts.steps.length) throw usage('nothing to do: give steps (--help lists them)', 'no-steps');
    runner.json = opts.json;
    const unloaded = loadsNothing(opts.steps);
    if (unloaded) { runner.warnings.push(unloaded); if (!opts.json) err(`cloadm: warning: ${unloaded}`); }
    for (const step of opts.steps) {
      const r = await runner.run(step);
      const text = r && !opts.json ? humanText(r) : null;
      if (text != null) out(text);
      if (r && r.stop && !opts.json) out(stopText(r.stop) + (r.trace && r.trace.length ? `\nthe last ${r.trace.length} instruction(s):\n${traceText(r.trace)}` : ''));
      if (r && r.note && r.step !== 'screen-gfx' && !opts.json) err(`cloadm: ${r.note}`);   // (screen-gfx's note is in its header)
      if (r && r.read === false && !opts.json) err(`cloadm: ${step.where}: ${unreadKeys(r.seen)}`);
      if (r && r.unchanged && !opts.json) err(`cloadm: ${step.where}: the picture is the same as at the last screen or screenshot, ${r.unchanged.frames} frame(s) ago (frame ${r.unchanged.since_frame}): the program may be stuck, or waiting for input`);
    }
    runner.start();   // a command line of setup steps only still builds the machine (and checks the ROMs)
    runner.endWav();
    runner.endRecord();
    runner.endSerialTrace();
    runner.endDiskTrace();
    const prof = runner.endProfile();
    if (prof && prof.labels && !opts.json) err(`cloadm: profile ${prof.file}: labels: ${prof.labels}`);
    return finish(0);
  } catch (e) {
    try { runner.endWav(); } catch (e2) { /* the run already failed: its own error is the one reported */ }
    try { runner.endRecord(); } catch (e2) { /* likewise */ }
    try { runner.endSerialTrace(); } catch (e2) { /* likewise */ }
    try { runner.endDiskTrace(); } catch (e2) { /* likewise */ }
    try { runner.endProfile(); } catch (e2) { /* likewise */ }
    const error = asCliError(e);
    // the instructions before the failure (trace-ring), as a stop gives them
    if (runner.traceRing && !error.trace) { try { error.trace = runner.traceTail(); } catch (e2) { /* the failure is the one reported */ } }
    return finish(EXIT[error.kind], error);
  }
}

module.exports = { main, parseArgs, parseServerArgs, ALIASES, framePng, decodePng, rgbaPng, describe, helpText, EXIT, ERROR_CODES, STEPS, MODE_FLAGS, ASSEMBLE_FLAGS, SERVER_FLAGS };
if (require.main === module) main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
