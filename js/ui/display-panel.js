/*
 * The Display tab: CRT · composite or Sharp · RGB, the CRT's curvature
 * and phosphor glow, the NTSC artifact colours, integer scaling and the picture's shape. The settings live in
 * the Session (Session.display, setDisplay); this panel shows them and changes them.
 */
import { $ } from './page.js';

export function setupDisplayPanel(page) {
  const { session } = page;
  function show() {
    const d = session.display;
    $('btnCrt').setAttribute('aria-pressed', String(d.view === 'crt'));
    $('btnSharp').setAttribute('aria-pressed', String(d.view === 'sharp'));
    $('monitor').classList.toggle('crt', d.view === 'crt');
    for (const k of ['curvature', 'glow']) {
      const input = $(`rng-${k}`);
      input.value = d[k];
      $(`val-${k}`).textContent = `${d[k]}%`;
      input.disabled = d.view !== 'crt' || !page.crtAvailable;
    }
    $('selPhase').value = String(d.phase);
    $('lblPhase').hidden = !session.shownMachine || !session.hasArtifactPhase;
    $('selPhase').disabled = d.view !== 'crt';
    $('chkInteger').checked = d.integer;
    $('selAspect').value = d.aspect;
    // the second screen (the Dragon 64 Plus's 80-column board); hidden on a machine with only one
    $('lblScreen').hidden = !session.hasTwoScreens;
    showScreen();
    $('crtNote').hidden = page.crtAvailable;
  }
  function showScreen() {
    const sel = $('selScreen');
    sel.querySelector('[value="v9958"]').hidden = !session.hasV9958;
    sel.querySelector('[value="plus"]').hidden = session.hasV9958;
    sel.disabled = session.screenLocked;
    if (sel.value !== session.screenChoice) sel.value = session.screenChoice;
  }
  // Guest writes to FF7E change the selector without a settings event.
  page.onFrame(() => {
    if (session.hasV9958 && $('selScreen').value !== session.screenChoice) $('selScreen').value = session.screenChoice;
  });
  // (an error is said; the settings setDisplay returns are not a message: page.attempt would toast "[object Object]")
  const set = (changes) => { page.attempt(() => { session.setDisplay(changes); return null; }); };
  $('btnCrt').onclick = () => set({ view: 'crt' });
  $('btnSharp').onclick = () => set({ view: 'sharp' });
  for (const k of ['curvature', 'glow']) $(`rng-${k}`).oninput = (e) => set({ [k]: Number(e.target.value) });
  $('selPhase').onchange = (e) => set({ phase: Number(e.target.value) });
  $('chkInteger').onchange = (e) => set({ integer: e.target.checked });
  $('selAspect').onchange = (e) => set({ aspect: e.target.value });
  $('selScreen').onchange = (e) => page.attempt(() => session.selectScreen(e.target.value));
  session.on((ev) => { if (ev === 'display' || ev === 'machine' || ev === 'loaded' || ev === 'disks') show(); });
  show();
  // set({ view: 'sharp' }): what the panel's buttons do, for the tour's Display scene (js/ui/tour.js)
  return { set };
}
