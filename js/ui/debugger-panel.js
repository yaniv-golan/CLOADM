/*
 * The Debugger screen, at /play/#debugger instead of the
 * emulator: the assembler's source, the registers (editable) with the condition codes, the machine's screen
 * (live while running and after every step), the disassembly around the program counter (click a line for a
 * breakpoint), the breakpoint and watchpoint list with a form to add one by address or label, the memory view
 * (click a byte to edit it or watch it) and the trace of the last instructions. Run F5 (Pause while running),
 * Step F11, Over F10, Out Shift+F11. Everything goes through Session.debug (js/debugger.js); a breakpoint or
 * watchpoint stops the running machine through the frame loop (Session.advance).
 *
 * Not built: "Step back" (snapshot rewind needs a per-frame history the debugger doesn't
 * keep), source-line breakpoints (the assembler gives no line-to-address map), hit counts, the beam line, and
 * the per-frame IRQ chart (the trace here is the instruction trace the debugger keeps).
 */
import { CanvasPresenter } from '../video/canvas.js';
import { REGISTER_ORDER, REGISTER_DIGITS, FLAGS } from '../debugger.js';
import { lookupSymbol } from '../address.js';
import { $, showView, el } from './page.js';

const hex2 = (v) => '$' + (v & 0xFF).toString(16).toUpperCase().padStart(2, '0');
const hex4 = (v) => '$' + (v & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
// v in `digits` hex digits with a $ (a register field: 2 for a byte, 4 for a word, 8 for the 6309's Q)
const hexOf = (v, digits) => '$' + (digits === 8 ? (v >>> 0) : (v & ((1 << (digits * 4)) - 1))).toString(16).toUpperCase().padStart(digits, '0');
const bare4 = (v) => (v & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
const bare2 = (v) => (v & 0xFF).toString(16).toUpperCase().padStart(2, '0');
const DIS_LINES = 16, MEM_ROWS = 8, TRACE_LINES = 12;
// a byte as the VDG shows it on the text screen (the memory view's right-hand column)
const vdgChar = (v) => { if (v & 0x80) return '▒'; const c = v & 0x3F; return String.fromCharCode(c < 32 ? c + 64 : c); };

export function setupDebuggerPanel(page) {
  const { session } = page;
  const view = $('debugView'), screen = new CanvasPresenter($('dbgScreen'));
  let disStart = null, memAddr = 0x400, selected = null, lastRegs = null, lastAction = null;

  // ---------------- open and close (#debugger) ----------------
  const isOpen = () => location.hash === '#debugger';
  function show() {
    const open = isOpen();
    document.body.classList.toggle('debug-open', open);
    showView(view, open);
    if (open) refresh();
  }
  page.onView(show);
  const close = () => page.closeView();
  $('btnDbgBack').onclick = (e) => { e.preventDefault(); close(); };
  $('navDebugger').onclick = (e) => { e.preventDefault(); page.openView('#debugger'); };

  // ---------------- addresses: $3000, 3000, 0x3000, &H3000 or a label of the assembled program ----------------
  const labels = () => session.labels || new Map();
  // a hex value the field can hold: an address elsewhere, but up to 8 digits for a register (the 6309's Q is 32
  // bits). The register field passes its own width; everything else is an address.
  function parseHex(text, digits = 4) {
    const t = String(text).trim();
    const re = digits === 8 ? /^(?:\$|0x|&h)?([0-9a-f]{1,8})$/i : /^(?:\$|0x|&h)?([0-9a-f]{1,4})$/i;
    const m = re.exec(t);
    if (!m) throw new Error(digits === 8 ? `"${t}" is not a 32-bit hex value` : `"${t}" is not an address ($0000 to $FFFF) or a label of the assembled program`);
    return parseInt(m[1], 16) >>> 0;
  }
  // (a label as every address reader looks it up, js/address.js lookupSymbol; the field is hex first, a "$" field)
  function parseAddr(text) {
    const t = String(text).trim(), at = lookupSymbol(labels(), t);
    return at !== undefined ? at : parseHex(t, 4);
  }
  // LABEL or LABEL+$06 for an address near a label (within 256 bytes after it), else $3006
  function where(addr) {
    let best = null;
    for (const [name, a] of labels()) if (a <= addr && addr - a < 0x100 && (!best || a > best[1])) best = [name, a];
    return best ? (best[1] === addr ? best[0] : `${best[0]}+${hex2(addr - best[1])}`) : hex4(addr);
  }

  // ---------------- what the screen shows ----------------
  function status() {
    const d = session.debug, m = session.shownMachine, cyc = Math.floor(m.cpu.totalCycles).toLocaleString('en-US');
    const st = $('dbgStatus');
    st.classList.toggle('stopped', d.stopped);
    if (!d.stopped) { st.textContent = page.paused ? `● Paused (the page's Pause) · cycle ${cyc}` : `● Running · cycle ${cyc}`; return; }
    const r = d.stopReason || {}, at = where(d.pc);
    st.textContent = r.kind === 'breakpoint' ? `● Stopped at breakpoint · ${at} · cycle ${cyc}`
      : r.kind === 'watchpoint' ? `● Stopped by a ${r.access} of ${hex4(r.address)} (${hex2(r.value)}) · at ${at} · cycle ${cyc}`
      : r.kind === 'write' ? `● Paused at a write to ${hex4(r.address)} (${hex2(r.value)}) · at ${at} · cycle ${cyc}`
        : r.kind === 'until' ? `● Stopped at ${at} (${lastAction === 'out' ? 'returned' : 'stepped over'}) · cycle ${cyc}`
          : r.kind === 'halted' ? `● Halted at ${at}: the CPU waits for HALT's release (no instruction ran in a ${lastAction === 'step' ? 'frame' : '2 seconds'}) · cycle ${cyc}`
          : r.kind === 'pc-outside' ? `● Stopped: the PC left ${hex4(r.start)}-${hex4(r.end)}, from ${where(r.from)} to ${at} · cycle ${cyc}`
          : r.kind === 's-below' ? `● Stopped: S went below ${hex4(r.limit)} (S=${hex4(r.s)}) after ${where(r.instruction)} · at ${at} · cycle ${cyc}`
          : r.kind === 'illegal-opcode' ? `● Stopped before an undefined opcode (${r.bytes ? [...r.bytes].map((b) => hex2(b).slice(1)).join(' ') : '?'}) at ${at} · cycle ${cyc}`
          : r.kind === 'limit' ? `● Stopped after ${r.instructions.toLocaleString('en-US')} instructions without ${lastAction === 'out' ? 'returning' : 'coming back'} · at ${at} · cycle ${cyc}`
          : lastAction === 'step' ? `● Stepped to ${at} · cycle ${cyc}` : `● Paused at ${at} · cycle ${cyc}`;
  }
  function runButton() {
    // The F5 key mirrors the page's one Pause/Resume state: Run while stopped here or held by the page's Pause
    const b = $('btnDbgRun'), stopped = session.debug.stopped || page.paused;
    b.replaceChildren(stopped ? 'Run ' : 'Pause ', el('kbd', 'F5'));
    b.classList.toggle('primary', stopped);
  }
  function registers() {
    const d = session.debug, cpu = session.shownMachine.config.cpu, regs = d.registers(), box = $('dbgRegs');
    box.replaceChildren();
    for (const r of REGISTER_ORDER[cpu]) {
      const cell = el('label', null, 'reg');
      const name = el('span', r.toUpperCase(), 'name');
      const input = el('input'); input.dataset.reg = r; input.spellcheck = false;
      // the field's width comes from the register table: 2 digits for a byte, 4 for a word, 8 for Q. A
      // register with no entry is a wiring error, not a four-digit field by default.
      const digits = REGISTER_DIGITS[r];
      if (!digits) throw new Error(`the Debugger has no field width for register ${r}; add it to REGISTER_DIGITS`);
      input.value = hexOf(regs[r], digits);
      input.setAttribute('aria-label', `Register ${r.toUpperCase()}`);
      if (lastRegs && lastRegs[r] !== regs[r]) input.classList.add('changed');
      // Every register but Q takes the same input it always has: hex first, or a label of the assembled program
      // (parseAddr). Q, the 6309's 32-bit accumulator, is not an address, so it takes a plain 8-digit value instead.
      // The number is set through Debugger.setRegisters, the command line's --set-registers and MCP's set_registers:
      // a value wider than the register (1234 into A) is refused with its message, never cut down to $34.
      // (An edit in the Debugger is the person's input to the machine: Claude acting on it pauses first.)
      input.onchange = () => {
        page.attempt(() => {
          const v = r === 'q' ? parseHex(input.value, 8) : parseAddr(input.value);
          session.personInput();
          d.setRegisters({ [r]: v });
        });
        refresh();
      };
      cell.append(name, input);
      box.append(cell);
    }
    const cc = el('div', null, 'cc'); cc.append(el('span', 'CC', 'name'));
    const flags = FLAGS[cpu];
    flags.forEach((f, i) => {
      const bit = flags.length - 1 - i, on = !!((regs.cc >> bit) & 1);
      const b = el('button', f, on ? 'flag on' : 'flag'); b.setAttribute('aria-pressed', String(on)); b.dataset.flag = f;
      b.title = `${f}: ${on ? 'set' : 'clear'} (click to ${on ? 'clear' : 'set'})`;
      b.onclick = () => { session.personInput(); d.setRegister('cc', regs.cc ^ (1 << bit)); refresh(); };
      cc.append(b);
    });
    box.append(cc);
    lastRegs = regs;
  }
  // pin: { lines, pcLine } while the tour's phone layout shows `lines` lines of the disassembly with the PC held on line
  // pcLine (setPin; null: the listing as it always is, from the counter down)
  let pin = null;
  // an address `n` instructions before pc that disassembles into pc (the nearest such start: what comes before an
  // instruction is not known for certain, so this is a reading of the bytes before it, as a listing shows them)
  function startBefore(pc, n) {
    for (let k = n; k <= 5 * n; k++) {
      const a = pc - k;
      if (a < 0) break;
      const ls = session.debug.disassemble(a, n + 1);
      if (ls[n] && ls[n].addr === pc) return a;
    }
    return pc;
  }
  function disassembly() {
    const d = session.debug, pc = d.pc, before = pin ? pin.pcLine - 1 : 0, after = pin ? pin.lines - pin.pcLine : 0;
    // keep the listing still while the program counter moves inside it; otherwise start at the counter (pinned: the
    // lines before it too)
    const at = () => (before ? startBefore(pc, before) : pc);
    if (disStart === null || pc < disStart || pc >= disStart + 3 * DIS_LINES) disStart = at();
    let lines = d.disassemble(disStart, DIS_LINES), i = lines.findIndex((l) => l.addr === pc);
    if (i < before || i > DIS_LINES - 1 - after) { disStart = at(); lines = d.disassemble(disStart, DIS_LINES); }
    const bps = new Set(d.breakpoints()), labelAt = new Map([...labels()].map(([n, a]) => [a, n]));
    $('dbgDis').replaceChildren(...lines.map((l) => {
      const row = el('button', null, 'dis'); row.dataset.addr = l.addr;
      if (l.addr === pc) row.classList.add('pc');
      row.append(el('span', bare4(l.addr), 'addr'), el('span', l.bytes.map(bare2).join(' ').padEnd(12), 'bytes'),
        el('span', bps.has(l.addr) ? '●' : ' ', 'bp'), el('span', (labelAt.get(l.addr) || '').padEnd(7), 'label'), el('span', l.text, 'text'));
      row.title = `${hex4(l.addr)}: click to ${bps.has(l.addr) ? 'remove the' : 'set a'} breakpoint`;
      row.onclick = () => { if (bps.has(l.addr)) d.removeBreakpoint(l.addr); else d.addBreakpoint(l.addr); refresh(); };
      return row;
    }));
    $('dbgCpu').textContent = session.shownMachine.config.cpu;
    // pinned: the PC's line on line pcLine, set at once (never a smooth scroll: the line would arrive late, or not at
    // all when the next step comes first). Only while pinned: the Debugger's own listing is never scrolled from here
    // (setPin(null) puts it back at its top once)
    const box = $('dbgDis'), row = box.querySelector('.dis.pc');
    if (pin && row) box.scrollTop = row.offsetTop - box.firstElementChild.offsetTop - before * row.offsetHeight;
  }
  function breakpoints() {
    const d = session.debug, rows = [];
    for (const a of d.breakpoints()) {
      const r = el('div', null, 'bprow'); r.dataset.bp = a;
      const x = el('button', '×', 'x'); x.setAttribute('aria-label', `Remove the breakpoint at ${hex4(a)}`);
      x.onclick = () => { d.removeBreakpoint(a); refresh(); };
      r.append(el('span', '●', 'mark exec'), el('span', `exec  ${where(a)}`), x);
      rows.push(r);
    }
    d.watchpoints().forEach((w, i) => {
      const kind = w.read && w.write ? 'read/write' : w.write ? 'write' : 'read';
      const r = el('div', null, 'bprow'); r.dataset.wp = w.start;
      const x = el('button', '×', 'x'); x.setAttribute('aria-label', `Remove the watchpoint on ${hex4(w.start)}`);
      x.onclick = () => { d.removeWatchpoint(d.wps[i]); refresh(); };
      r.append(el('span', w.write ? '◆' : '▲', `mark ${w.write ? 'write' : 'read'}`), el('span', `${kind}  ${hex4(w.start)}${w.size > 1 ? `-${hex4(w.start + w.size - 1)}` : ''}${labelAtName(w.start)}`), x);
      rows.push(r);
    });
    if (!rows.length) rows.push(el('div', 'None. Click a line of the disassembly, or add one below.', 'muted'));
    $('dbgBps').replaceChildren(...rows);
  }
  // the stop conditions as set now (Debugger.setConditions), in one line under their form
  function conditions() {
    const c = session.debug.conditions, parts = [];
    if (c.pcOutside) parts.push(`the PC leaves ${hex4(c.pcOutside.start)}-${hex4(c.pcOutside.end)}`);
    if (c.sBelow !== null) parts.push(`S goes below ${hex4(c.sBelow)}`);
    if (c.illegalOpcode) parts.push('an undefined opcode is next');
    $('dbgCondsNow').textContent = parts.length ? `Stops when ${parts.join(' · ')}.` : 'No stop conditions set.';
  }
  // what changed since Save memory (Session.saveRam / diffRam, the command line's --diff-ram and MCP's memory_diff)
  let ramSaved = null;   // the cycle the copy was saved at, on the machine it was saved on
  function ramChanges(r) {
    const rows = r.ranges.map((g) => {
      const b = el('button', `${hex4(g.start)}${g.length > 1 ? `-${hex4(g.end)}` : ''}${labelAtName(g.start)}  ${g.old} → ${g.new}`, 'chg');
      b.dataset.addr = g.start;
      b.onclick = () => { memAddr = g.start & 0xFFF0; $('dbgMemAddr').value = hex4(memAddr); selected = g.start; memory(); };
      return b;
    });
    if (!rows.length) rows.push(el('div', 'Nothing changed since the copy was saved.', 'muted'));
    if (r.more) rows.push(el('div', `…and ${r.more} more ${r.more === 1 ? 'range' : 'ranges'}.`, 'muted'));
    $('dbgRamChanges').replaceChildren(...rows);
  }
  const labelAtName = (a) => { for (const [n, v] of labels()) if (v === a) return ` ${n}`; return ''; };
  function memory() {
    const d = session.debug, rows = [];
    for (let r = 0; r < MEM_ROWS; r++) {
      const base = (memAddr + r * 16) & 0xFFFF, row = el('div', null, 'memrow');
      row.append(el('span', bare4(base), 'addr'));
      const bytes = d.peekBytes(base, 16), cells = el('span', null, 'cells');
      bytes.forEach((v, i) => {
        const a = (base + i) & 0xFFFF, b = el('button', bare2(v), 'byte'); b.dataset.addr = a;
        if (a === selected) b.classList.add('sel');
        b.onclick = () => { selected = a; memory(); $('dbgByteValue').focus(); };
        cells.append(b);
      });
      row.append(cells, el('span', bytes.map(vdgChar).join(''), 'text'));
      rows.push(row);
    }
    $('dbgMem').replaceChildren(...rows);
    $('dbgByte').hidden = selected === null;
    if (selected !== null) {
      $('dbgByteAddr').textContent = `${hex4(selected)}${labelAtName(selected)}`;
      $('dbgByteValue').value = bare2(d.peek(selected));
    }
  }
  function trace() {
    const t = session.debug.trace().slice(-TRACE_LINES);
    $('dbgTrace').replaceChildren(...(t.length ? t.map((e) => {
      const row = el('div', null, 'trow');
      row.append(el('span', bare4(e.pc), 'addr'), el('span', e.text, 'text'), el('span', `${e.cycles}`, 'cyc'));
      return row;
    }) : [el('div', 'Step or stop at a breakpoint: the instructions the debugger ran appear here.', 'muted')]));
  }
  function refresh() {
    if (!isOpen() || !session.shownMachine) return;
    status(); runButton(); registers(); disassembly(); breakpoints(); conditions(); memory(); trace();
    $('dbgRamDiff').disabled = !(ramSaved && ramSaved.machine === session.shownMachine);
  }

  // ---------------- commands ----------------
  const d = () => session.debug;
  // after a step command the machine stays stopped (a step leaves it running otherwise)
  const hold = () => { if (!d().stopped) d().halt(); };
  function command(kind) {
    lastAction = kind;
    try {
      if (kind === 'run') { if (d().stopped || page.paused) page.resumeAll(); else d().halt(); }
      else if (kind === 'step') { if (!d().stopped) d().halt(); d().step(); hold(); }
      else if (kind === 'over') { if (!d().stopped) d().halt(); d().stepOver(); hold(); }
      else if (kind === 'out') { if (!d().stopped) d().halt(); d().runToReturn(); hold(); }
    } catch (e) { page.status(e.message, true); }
    refresh();
  }
  $('btnDbgRun').onclick = () => command('run');
  $('btnDbgStep').onclick = () => command('step');
  $('btnDbgOver').onclick = () => command('over');
  $('btnDbgOut').onclick = () => command('out');
  addEventListener('keydown', (e) => {
    if (!isOpen() || e.target.closest('input, textarea, select')) return;
    const k = e.key === 'F5' ? 'run' : e.key === 'F10' ? 'over' : e.key === 'F11' ? (e.shiftKey ? 'out' : 'step') : null;
    if (!k) return;
    e.preventDefault(); e.stopPropagation();
    command(k);
  }, { capture: true });

  $('dbgAddBp').onsubmit = (e) => {
    e.preventDefault();
    try {
      const a = parseAddr($('dbgBpAddr').value), kind = $('dbgBpKind').value;
      if (kind === 'exec') d().addBreakpoint(a);
      else d().addWatchpoint(a, 1, { read: kind !== 'write', write: kind !== 'read' });
      $('dbgBpAddr').value = '';
    } catch (err) { page.status(err.message, true); }
    refresh();
  };
  $('dbgConds').onsubmit = (e) => {
    e.preventDefault();
    try {
      const lo = $('dbgPcLo').value.trim(), hi = $('dbgPcHi').value.trim(), s = $('dbgSBelow').value.trim();
      if (!lo !== !hi) throw new Error('The PC range needs both ends (or neither)');
      d().setConditions({ pcOutside: lo ? { start: parseAddr(lo), end: parseAddr(hi) } : null, sBelow: s ? parseAddr(s) : null, illegalOpcode: $('dbgIllegal').checked });
    } catch (err) { page.status(err.message, true); }
    refresh();
  };
  $('dbgCondsClear').onclick = () => {
    d().setConditions({ pcOutside: null, sBelow: null, illegalOpcode: false });
    for (const id of ['dbgPcLo', 'dbgPcHi', 'dbgSBelow']) $(id).value = '';
    $('dbgIllegal').checked = false;
    refresh();
  };
  $('dbgRamSave').onclick = () => {
    try {
      session.saveRam('debugger');
      ramSaved = { machine: session.shownMachine, cycle: Math.floor(session.shownMachine.cpu.totalCycles) };
      $('dbgRamSaved').textContent = `Saved at cycle ${ramSaved.cycle.toLocaleString('en-US')}.`;
      $('dbgRamChanges').replaceChildren();
    } catch (err) { page.status(err.message, true); }
    refresh();
  };
  $('dbgRamDiff').onclick = () => {
    try { ramChanges(session.diffRam('debugger')); } catch (err) { page.status(err.message, true); }
  };
  $('dbgMemAddr').onchange = () => {
    try { memAddr = parseAddr($('dbgMemAddr').value) & 0xFFF0; $('dbgMemAddr').value = hex4(memAddr); } catch (err) { page.status(err.message, true); }
    memory();
  };
  $('dbgByteSet').onclick = () => {
    try {
      const v = parseInt($('dbgByteValue').value.replace(/^\$/, ''), 16);
      if (!(v >= 0 && v <= 0xFF)) throw new Error('A byte is $00 to $FF');
      session.personInput();
      d().write(selected, [v]);
    } catch (err) { page.status(err.message, true); }
    refresh();
  };
  $('dbgByteValue').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('dbgByteSet').click(); } };
  $('dbgByteWatch').onclick = () => { d().addWatchpoint(selected, 1, { read: false, write: true }); refresh(); };
  $('dbgByteWatchRead').onclick = () => { d().addWatchpoint(selected, 1, { read: true, write: false }); refresh(); };

  // ---------------- keeping it current ----------------
  session.on((ev, arg) => {
    if (ev === 'machine') { disStart = null; lastRegs = null; selected = null; ramSaved = null; $('dbgRamSaved').textContent = ''; $('dbgRamChanges').replaceChildren(); }
    if (ev === 'debug' || ev === 'machine' || ev === 'loaded') refresh();
    // a watchWrites 'stop' on your machine while the full-screen chat is on screen: it waits, frozen, for you to come back
    if (ev === 'writeStop') page.toast(`Your machine stopped on a write to ${hex4(arg.address)}; return to it to debug.`);
  });
  // live while running: the screen every frame, the rest a few times a second
  let lastSlow = 0;
  const loop = (now) => {
    requestAnimationFrame(loop);
    if (!isOpen() || !session.shownMachine) return;
    screen.present(session.shownMachine.render());
    // (the registers only while none is being edited)
    if (!session.debug.stopped && now - lastSlow > 250) { lastSlow = now; status(); runButton(); if (!view.contains(document.activeElement) || !document.activeElement.dataset.reg) registers(); }
  };
  requestAnimationFrame(loop);
  show();
  return {
    refresh,
    // the tour's phone layout (js/ui/tour.js): the PC held on line pcLine of `lines` ({ lines, pcLine }), or null
    // (unpinned, the listing goes back to its top once. Nothing can see that today: outside the tour's phone layout
    // #dbgDis has no height of its own, so its scrollTop is always 0. It guards a future height, where the tour's last
    // pinned scroll would otherwise stay behind in the Debugger's own listing, which no refresh scrolls)
    setPin(p) { pin = p ? { lines: p.lines, pcLine: p.pcLine } : null; disStart = null; if (!pin) $('dbgDis').scrollTop = 0; refresh(); },
  };
}
