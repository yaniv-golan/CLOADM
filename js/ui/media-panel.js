/* Programs, tapes and the examples menu; snapshot files go to the snapshot panel. */
import { $, ESC } from './page.js';
import { inspectOs9Disk } from '../media/os9.js';
import { pickedFiles } from './files.js';

const parseHex = (s) => {
  if (s == null) return null;
  const v = parseInt(s.trim().replace(/^(\$|&h|0x)/i, ''), 16);
  return isNaN(v) ? null : v & 0xFFFF;
};
// raw data of unknown format: ask where it goes
const askAddresses = (name, size) => {
  const load = parseHex(prompt(`${name}: unknown format (${size} bytes).\nLoad address (hex):`, '0E00'));
  if (load == null) return null;
  return { load, exec: parseHex(prompt('Execution address (hex), blank for none:', load.toString(16).toUpperCase())) };
};

// snapshots: the snapshot panel (snapshot files open there); disks: the disk panel (disk images go into a drive);
// keep(name, bytes): a file the user loaded, to keep in the Library
// "name loaded and started. DragonDOS binary $3000-$3FE6, exec $3000" -> the sentence for the toast, the rest for Details
// ("HELLO loaded. Type RUN to start it." is one message: only addresses go under Details)
const loadedParts = (msg) => { const m = /^(.+? loaded(?: and started)?\.) (.*\$.*)$/.exec(msg); return m && [m[1], m[2]]; };

export function setupMediaPanel(page, { snapshots, disks, nitros9, keep, roms }) {
  const { session, audio } = page;
  session.fastCas = $('chkFastCas').checked;
  $('chkFastCas').onchange = (e) => { session.fastCas = e.target.checked; };

  const offer = $('mediaOffer');
  const load = (name, bytes) => { audio.start(); if (page.attempt(() => session.load(name, bytes, { askAddresses }), { split: loadedParts })) keep(name, bytes); };
  // A tape load that would lose the BASIC program in memory (Session.tapeLoadLoses) is asked first, on the offer card
  // ([Load anyway] [Cancel], the keyboard on Cancel; Esc cancels too): one through BASIC switches the machine off and on
  // first (Session.loadMedia's clean load), and a BASIC tape loaded into memory directly takes the program's place
  const doLoad = (name, bytes) => {
    const loses = session.tapeLoadLoses(name, bytes);
    if (!loses) { load(name, bytes); return; }
    if ($('btnMediaAnyway').dataset.label) $('btnMediaAnyway').textContent = $('btnMediaAnyway').dataset.label;
    $('mediaOfferText').textContent = loses.restart
      ? `Loading ${loses.name || loses.file} switches the machine off and on, and the BASIC program in memory is lost.`
      : `Loading ${loses.name || 'this tape'} replaces the BASIC program in memory (${loses.lines} line${loses.lines === 1 ? '' : 's'}).`;
    $('btnMediaSwitch').textContent = 'Load anyway';
    $('btnMediaSwitch').onclick = () => { offer.hidden = true; load(name, bytes); page.focus(); };
    $('btnMediaAnyway').dataset.label = $('btnMediaAnyway').dataset.label || $('btnMediaAnyway').textContent;
    $('btnMediaAnyway').textContent = 'Cancel';
    $('btnMediaAnyway').onclick = () => { offer.hidden = true; page.focus(); };
    offer.hidden = false;
    $('btnMediaAnyway').focus();
  };
  // media for another machine: offer to open it there or load it anyway; disk images go into a drive
  async function loadProgram(name, bytes) {
    if (await snapshots.take(name, bytes)) return;
    const media = session.inspect(name, bytes), mm = media.mismatch;
    offer.hidden = true;
    // none of the kinds CLOADM opens: said, with the list in its Details (no raw-load prompt for a photo or a PDF), and
    // a way in all the same for a memory dump under another name: the raw-load address prompt
    const no = session.unopenable(name, bytes);
    if (no) {
      page.toast(no.text, { error: true, details: no.details,
        also: no.cut ? undefined : { text: 'A memory dump?', action: { label: 'Load as raw data at an address…', run: () => doLoad(name, bytes) } } });
      return;
    }
    // a NitrOS-9 boot disk (DriveWire or floppy): boot it (on the CoCo 3), or put it in a floppy drive all the same
    const n9 = media.kind === 'disk' ? inspectOs9Disk(bytes) : null;
    if (n9 && !n9.reason) {
      $('mediaOfferText').textContent = `${name} is a NitrOS-9${n9.cpu ? '/' + n9.cpu : ''} ${n9.boot === 'floppy' ? 'floppy' : 'DriveWire'} boot disk.` +
        (session.constructor.NITROS9_MACHINES.includes(session.personMachine.id) ? '' : ' It boots on the CoCo 3.');
      $('btnMediaSwitch').textContent = 'Boot NitrOS-9';
      $('btnMediaSwitch').onclick = () => { offer.hidden = true; nitros9.bootFile(name, bytes); };
      $('btnMediaAnyway').onclick = () => { offer.hidden = true; disks.insert(name, bytes); page.focus(); };
      $('btnMediaAnyway').dataset.label = $('btnMediaAnyway').dataset.label || $('btnMediaAnyway').textContent;
      $('btnMediaAnyway').textContent = 'Put it in a floppy drive';
      offer.hidden = false;
      $('btnMediaSwitch').focus();
      return;
    }
    if ($('btnMediaAnyway').dataset.label) $('btnMediaAnyway').textContent = $('btnMediaAnyway').dataset.label;
    if (media.kind === 'disk' && !mm) { audio.start(); await disks.insert(name, bytes); return; }
    if (!mm) { doLoad(name, bytes); return; }
    const m = session.personMachine;
    // said once: "dgame.dgn is a Dragon cartridge; the CoCo 1/2 may not run it." The family is named only where
    // the format doesn't name it, and the reason only where it adds something
    const what = media.format.includes(mm.familyName) ? media.format : `${media.format} for a ${mm.familyName}`;
    const why = media.reason && !media.reason.toLowerCase().includes(media.format.toLowerCase()) ? ` (${media.reason})` : '';
    $('mediaOfferText').textContent = `${name} is a ${what}${why}; the ${m.profile.name} may not run it.`;
    $('btnMediaSwitch').textContent = `Open on ${mm.suggestName}`;
    $('btnMediaSwitch').onclick = () => { offer.hidden = true; session.switchMachine(mm.suggest); if (media.kind === 'disk') disks.insert(name, bytes); else doLoad(name, bytes); page.focus(); };
    $('btnMediaAnyway').onclick = () => { offer.hidden = true; if (media.kind === 'disk') disks.insert(name, bytes); else doLoad(name, bytes); page.focus(); };
    offer.hidden = false;
    $('btnMediaSwitch').focus();   // the offer has the keyboard (Esc dismisses it), as the other cards above the screen
  }
  // Esc dismisses the offer: nothing is loaded
  page.onEscape(ESC.card, () => !offer.hidden, () => { offer.hidden = true; page.focus(); });
  // items: [{ name, bytes }]
  async function loadPrograms(items) {
    for (const f of items) await loadProgram(f.name, f.bytes);
    if (offer.hidden) page.focus();
  }

  // the deck's Load (the cassette card's, and page.insertTape's toast) opens its tape through this same loader
  page.loadProgram = loadProgram;
  page.loadDeckTape = () => { const f = session.deckTapeFile(); if (!f) return; page.sheets.closeTape(); loadProgram(f.name, f.bytes); };

  $('btnLoad').onclick = () => $('fileProgram').click();
  // Open… sorts what it is given as a drop on the screen does (js/ui/screen.js): a ROM image goes to Your ROMs, the
  // rest to the program loader. On a phone Open… is the only way in, and a ROM taken as a program was a cartridge
  // (.rom), which the Library then also added as the machine's ROM: BASIC came up with itself in the cartridge slot
  $('fileProgram').onchange = async (e) => {
    const list = pickedFiles(e.target); e.target.value = '';
    await roms.take(list, { onPrograms: loadPrograms });
  };
  // the cassette card's two ways in, one tape picker: Load a tape… loads and starts it as Open… does (its loader);
  // Insert only… puts it in the deck, for typing CLOAD or CLOADM yourself (page.insertTape)
  // (the picker's mode is set by the button that opened it and spent by the file it gives: a file set on the input any
  // other way goes into the deck)
  let tapeLoads = false;
  page.pickTape = (loads) => { tapeLoads = loads; $('fileTape').click(); };
  $('btnTape').onclick = () => page.pickTape(true);
  $('btnTapeInsert').onclick = () => page.pickTape(false);
  $('fileTape').onchange = async (e) => {
    const f = e.target.files[0], loads = tapeLoads; e.target.value = ''; tapeLoads = false;
    if (!f) return;
    const bytes = await page.readFile(f);
    if (loads) { page.sheets.closeTape(); await loadProgram(f.name, bytes); if (offer.hidden) page.focus(); return; }
    if (page.insertTape(f.name, bytes)) keep(f.name, bytes);
    page.focus();
  };
  // the card shows the position: no message (and Rewind is hidden while the deck is empty)
  $('btnRewind').onclick = () => { session.rewindTape(); page.focus(); };
  // Eject: the card's tape controls hide with the tape, so the focus goes to its Load a tape…; on a phone with its Tape
  // sheet closed (Eject from the palette), to the Tape chip that opens it
  $('btnEjectTape').onclick = () => {
    if (!session.ejectTape()) return;
    if (page.tapeCard) page.tapeCard.update();
    const to = [$('btnTape'), $('chipTape')].find((e) => e.checkVisibility());
    if (to) to.focus(); else page.focus();
    page.status('Tape ejected.');
  };

  // recording what the machine writes (CSAVE, CSAVEM): Record arms the deck, a second click saves the .CAS
  const download = (name, bytes, type) => page.download(name, bytes, type);
  let lastRecording = null;
  // (the command box asks whether there is a recording to save as WAV when no tape is in)
  page.tape = { recorded: () => !!lastRecording };
  const showRecording = () => {
    const on = session.tapeRecording;
    $('btnRecord').setAttribute('aria-pressed', String(on));
    $('btnRecord').textContent = on ? 'Stop and save .CAS' : 'Record';
  };
  $('btnRecord').onclick = () => {
    if (!session.tapeRecording) { page.status(session.startTapeRecording()); showRecording(); page.focus(); return; }
    const r = session.stopTapeRecording();
    showRecording();
    lastRecording = r;
    if (!r.cas.length) { page.status('Nothing was written to tape (no blocks found in the recording).', true); return; }
    saveRecording(r);
    page.focus();
  };
  // A recording goes into the Library, named after the first file on it (Session.recordingName; a name already taken
  // gets " (2)"), with Download in its toast; where the browser keeps nothing ("Download and open files") it is
  // downloaded under that name instead
  async function saveRecording(r) {
    const named = session.constructor.recordingName(r.cas), wanted = named.name;
    const count = named.files > 1 ? ` (${named.files} files)` : '';
    if (session.media.kind === 'fallback') {
      download(wanted, r.cas, 'application/octet-stream');
      page.status(`Saved ${wanted}${count}.`);
      return;
    }
    let name = wanted;
    try {
      name = await session.library.uniqueName(wanted);
      await session.library.importMedia(name, r.cas);
    } catch (e) { page.status(`${name} wasn't saved to your Library: ${e.message}`, true); return; }
    page.toast(`Saved ${name} to your Library${count}.`, { action: { label: 'Download', run: () => download(name, r.cas, 'application/octet-stream') } });
  }
  // the tape in the deck as WAV; with no tape, the last recording as it was written
  $('btnTapeWav').onclick = () => {
    if (!session.personMachine.deck.tape && lastRecording) { download('recording.wav', lastRecording.wav, 'audio/wav'); page.status('Saved recording.wav'); return; }
    page.attempt(() => { const w = session.tapeWav(); download(w.name, w.bytes, 'audio/wav'); return `Saved ${w.name}`; });
  };
  session.on((ev) => { if (ev === 'machine') { lastRecording = null; showRecording(); } });
  // a recording still running when its machine goes (a switch, a snapshot opened): offer it before it is gone
  session.on((ev) => {
    if (ev !== 'recording' || !session.unsavedRecording) return;
    const r = session.unsavedRecording;
    session.unsavedRecording = null;
    const name = session.constructor.recordingName(r.cas).name;
    if (window.confirm(`The tape recording on the ${r.machine} was not saved (${r.blocks} blocks). Save ${name} before it is gone?`)) saveRecording(r);
  });

  return { loadProgram, loadPrograms };
}
