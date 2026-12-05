/*
 * The assembler panel: edit, assemble, run and save 6809 / 6803 source for the current machine.
 * INCLUDE reads from examples/ (the 6803 LIZA source pulls in the shared conversation data), so the
 * sources here keep the same one-copy-of-the-words arrangement the examples use. Nested includes are
 * loaded too (js/media/includes.js), so an included file may include another.
 */
import { assemble, toBinary } from '../asm/assembler.js';
import { binaryFormat, binaryFormatRefusal } from '../media/detect.js';
import { WriteError } from '../media/formats.js';
import { loadIncludes, describeError } from '../media/includes.js';
import { hex } from '../util.js';
import { exampleReader } from '../host/example-reader.js';
import { $ } from './page.js';

export function setupAssemblerPanel(page) {
  const { session, audio } = page;
  let lastAsm = null;
  let ranAsm = null;    // the build Assemble & run last started (Share…'s picture is its screen while it is that build)
  // Share… (the program with its source: js/ui/share.js's source mode) only after a successful assemble of the source
  // as it is now: an edit turns it off until the next one
  const syncShare = () => { $('btnAsmShare').disabled = !lastAsm; };
  $('asmSource').addEventListener('input', () => { lastAsm = null; syncShare(); });
  const message = (text, cls = '') => { const o = $('asmOut'); o.textContent = text; o.className = cls; };

  // INCLUDE "file" in a source read into the panel: the file comes from examples/, recursively. The
  // assembler is synchronous, so everything it names is fetched first and handed to it as text.
  const fetchInclude = exampleReader();
  async function assembleSource() {
    const src = $('asmSource').value;
    const include = await loadIncludes(src, fetchInclude);
    const t0 = performance.now();
    const res = assemble(src, session.personMachine.config.cpu, { include });
    const ms = (performance.now() - t0).toFixed(1);
    if (!res.ok) {
      // inline under the source, one row per error; an error in this source links to its line (one in an
      // included file names the file)
      const o = $('asmOut');
      o.className = 'error';
      o.replaceChildren(...res.errors.map((e) => {
        const row = document.createElement('div');
        row.className = 'asm-err';
        if (e.file) row.append(`${describeError(e)}`);
        else {
          const a = document.createElement('button');
          a.className = 'linkish'; a.textContent = `line ${e.line}`; a.dataset.line = e.line;
          a.title = 'Show this line in the source';
          a.onclick = () => goToLine(e.line);
          row.append(a, `: ${e.message}`);
        }
        row.append(`\n    ${e.src.trim()}`);
        return row;
      }));
      lastAsm = null;
      syncShare();
      return null;
    }
    const size = res.segments.reduce((n, sg) => n + sg.data.length, 0);
    const ranges = res.segments.map((s) => `${hex(s.addr)}-${hex((s.addr + s.data.length - 1) & 0xFFFF)}`).join(', ');
    message(`Assembled ${src.split('\n').length} lines in ${ms} ms: ${size} bytes, ${ranges}, exec ${hex(res.exec)}, ${res.symbols.size} symbols.`, 'ok');
    lastAsm = res;
    syncShare();
    return res;
  }
  // select line n of the source and scroll it into view
  function goToLine(n) {
    const ta = $('asmSource'), lines = ta.value.split('\n');
    const start = lines.slice(0, n - 1).reduce((a, l) => a + l.length + 1, 0);
    ta.focus();
    ta.setSelectionRange(start, start + (lines[n - 1] || '').length);
    ta.scrollTop = Math.max(0, (n - 4) * parseFloat(getComputedStyle(ta).lineHeight || '20'));
  }
  async function openExampleSource(url) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(res.statusText);
      $('asmSource').value = await res.text();
      $('asmName').textContent = url.split('/').pop();
      lastAsm = null; syncShare();
      message('');
    } catch (e) { message(`Could not fetch ${url}: ${e.message}`, 'error'); }
  }

  // LIZA has a build per CPU, and the 6803 source needs the shared data file it includes
  $('btnAsmLiza').onclick = () => openExampleSource(session.personMachine.config.cpu === '6803' ? 'examples/liza6803.asm' : 'examples/liza.asm');
  $('btnAsmOpen').onclick = () => $('fileAsm').click();
  $('fileAsm').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    $('asmSource').value = await f.text();
    $('asmName').textContent = f.name;
    lastAsm = null; syncShare();
  };
  // Assemble & run: the source in the box (or `source`, put there first), assembled, written and started -> the build,
  // or null when it did not assemble (the errors are under the source). The button's press, and the tour's Assembler
  // scene (js/ui/tour.js), which presses nothing: no sound started, no focus moved (sound: the button's own gesture)
  async function assembleAndRun(source = null, { sound = false } = {}) {
    if (source !== null && source !== $('asmSource').value) { $('asmSource').value = source; lastAsm = null; syncShare(); }
    const res = await assembleSource();
    if (!res) return null;
    if (sound) audio.start();
    page.status(session.runAssembled(res));
    ranAsm = res;
    return res;
  }
  $('btnAsmRun').onclick = async () => { if (await assembleAndRun(null, { sound: true })) page.focus(); };
  // Save writes the file the open machine loads: DragonDOS on a Dragon, DECB on a CoCo. The MC-10 and Alice load .c10 tapes and
  // have no such file, so Save is off there, and the note says why (the same words as the command line's --assemble)
  const syncSave = () => {
    const refusal = session.personMachine ? binaryFormatRefusal(session.personMachine.profile) : null;   // (no machine yet while the page starts)
    $('btnAsmSave').disabled = !!refusal;
    $('asmSaveNote').textContent = refusal || '';
    $('asmSaveNote').hidden = !refusal;
  };
  syncSave();
  session.on((ev) => { if (ev === 'machine') syncSave(); });
  $('btnAsmShare').onclick = () => {
    if (!lastAsm) return;
    page.share.openSource({ source: $('asmSource').value, name: $('asmName').textContent || 'program.asm', res: lastAsm,
      ran: ranAsm === lastAsm && session.shownMachine === session.personMachine });
  };
  $('btnAsmSave').onclick = async () => {
    const format = binaryFormat(session.personMachine.profile);
    if (!format) return;
    const res = lastAsm || await assembleSource();
    if (!res) return;
    const name = ($('asmName').textContent || 'program.asm').replace(/\.[^.]*$/, '') + '.bin';
    let bytes;
    try { bytes = toBinary(res, { format }); } catch (e) {
      if (!(e instanceof WriteError)) throw e;
      message(`Cannot save ${name}: ${e.message}`, 'error');
      return;
    }
    page.download(name, bytes);
    page.toast(`Saved ${name}`);
  };
  // a shared source arriving (js/ui/arrival.js): it is put here to read and build; nothing is assembled or run
  return {
    assembleAndRun,
    setSource(text, name) { $('asmSource').value = text; $('asmName').textContent = name; lastAsm = null; syncShare(); message(''); },
    // the INCLUDE reader the panel uses (examples/ only), for a shared source's build
    includesFor: (src) => loadIncludes(src, fetchInclude),
  };
}
