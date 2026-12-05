/*
 * First visit and returning visitors.
 *  - First visit with no ROMs: the page opens on the welcome program (examples/welcome.asm) running on the
 *    stub, never an empty screen, with a strip of programs that run without ROMs (our own only) and the machine
 *    question, asked once and then remembered. The ROM requirement is said once, by the menu's key 3 ("3 ADD YOUR
 *    ROMS FOR BASIC"); the header's "Add ROMs…" (a phone: Menu's "Add ROMs…") is a plain way to the same screen. The welcome program's
 *    keys arrive as Session events: 1 runs LIZA, 2 the colour demo, 3 shows the ROM
 *    sockets, 4 the Claude chat, 5 PLAY A GAME, a games menu (NEW GAMES FOR AN OLD
 *    MACHINE: 2048, Minesweeper; 6809 machines). From the demo, "Back to
 *    the menu" returns; BREAK leaves a game. No DOM keys are read here: the machine gets every key (Esc is its BREAK).
 *  - Returning: without ROMs every visit boots the welcome menu, which
 *    says "WELCOME BACK" and, when something ran last time, offers it as its last option ("CARRY ON WITH LIZA"); with
 *    ROMs the machine boots BASIC as before. Either way the Media tab's "Last time" offers "Run again", and the
 *    welcome menu is the first of "Runs without ROMs". No separate welcome-back card.
 *  - Leaving a program goes back to the menu ("BYE FOR NOW. PICK ANOTHER?"): BYE in LIZA, BREAK in a game, a key
 *    once the colour demo is drawing (the Session watches and emits 'menu').
 *  - Without ROMs the machine is never left on the stub's bare screen: Switch off
 *    and on, "Run without ROMs" and "Remove ROMs" turn it on into the welcome menu ("WELCOME BACK", the Session
 *    emits ('menu', 'back')); Reset restarts what was running (the menu, LIZA, a binary), or the menu.
 *  - Sound: browsers only allow it after a click or key press, so a hint shows until then; the welcome
 *    program's tune plays once it is unlocked.
 */
import { $, ESC, touchPanel, el } from './page.js';
import { profiles } from '../machines/profiles.js';
import { WELCOME } from '../session.js';
import { PROGRAM_INDEX, programAt, programById, programBuild, programRunning } from '../programs.js';
import { buildUrl } from '../config.js';

// Programs that run without ROMs: our own only, each one a card in examples/ (the programs index, js/program-index.js,
// is written from them: the Programs list is the cards whose catalog says menu). Third-party homebrew is not bundled:
// the stub provides only POLCAT and CHROUT, so most homebrew (which calls other ROM routines) wouldn't run, and
// anything listed here is redistributed by the project, wherever CLOADM is hosted. A title could join only with its
// author's written permission, recorded in CREDITS.md, and only if it runs on the stub.
// A program is one entry for every machine its card has a build for (LIZA: the 6809 build, or the MC-10's or the
// Alice's own 6803 build, which needs the 20K RAM option: the card says so, and the 20K switch is offered); a card of
// one machine (WYRMFIRE: the Dragon 64) is offered everywhere, and switches to it.
// The chat's second line (it is not a program card: it opens the chat, ?app=claude)
export const CLAUDE_LINE = 'Claude, on the machine\'s screen';
// the welcome menu's key for LIZA ("1 TALK TO LIZA": the number whose event is 'liza', both builds)
export const LIZA_KEY = WELCOME.events.indexOf(programRunning('liza').id) + 1;
// how long a program's "how to play" toast stays at most (howTo, below)
export const HINT_MS = 4000;
// the machine question: one button per family people are likely to have had
const ASK = [['dragon64', 'Dragon 32 / 64'], ['coco', 'CoCo 1 / 2'], ['coco3', 'CoCo 3'], ['mc10', 'MC-10']];

// ask: the machine menu's question box for another question (js/ui/machine-panel.js ask)
export function setupWelcome(page, { showRoms, openClaude, ask }) {
  const { session, audio } = page;
  const box = $('welcome');
  const back = $('btnWelcomeBack');   // shown while the colour demo started from the menu runs
  const showBack = (on) => { back.hidden = !on; };
  back.onclick = () => { showBack(false); runWelcome({}, { reason: 'return' }); };

  // greeting: 'first', 'back' or 'bye'; on a returning visit the menu offers what ran last as option 5
  // ifIdle: only if nothing else started while the menu's bytes were fetched (the Session asked for it, then a
  // program was loaded or a snapshot opened: that wins). `running` is the stub program that was there when the
  // fetch began: anything that started or stopped one since (a Power cycle, a Reset, a program, a snapshot,
  // `stubPrompt` in the browser check) changes `stubRun`, and the start is dropped. `welcomeRunning` alone is not
  // enough: it is FALSE both before the menu starts and after something cleared it, so a fetch that lands after
  // the page wiped the menu (stubPrompt does) would put the menu back over what the page started.
  // byMachine: the program on the machine asked for it (the 'welcome:*' events, 'menu' after LIZA's BYE or the
  // demo): the start itself runs in Session.asMachine, so keys Claude typed that asked for it do not stop Claude
  // (the fetch before it is outside: what the person does meanwhile still stops Claude)
  // (byMachine: the ticket the Session gave when the program asked, Session.machineTicket; null: the person asked)
  const startAs = (byMachine, fn) => (byMachine ? session.asMachine(fn, byMachine) : fn());
  // A program's "how to play" toast (a game, the colour demo): it says what the first key does, so that key ends it, or
  // HINT_MS, whichever comes first; it does not wait out a hover as other toasts do (on a touch panel the tap on a key
  // is a press on the page, which ends any toast already)
  let endHowTo = () => {};
  const howTo = (text) => {
    endHowTo();
    const t = page.toast(text);
    const key = (e) => { if (page.toMachine(e)) end(); };
    const timer = setTimeout(() => end(), HINT_MS);
    const end = () => { removeEventListener('keydown', key, true); clearTimeout(timer); page.feedback.dismiss(t); };
    addEventListener('keydown', key, true);
    endHowTo = end;
  };
  // A key on the welcome menu that is not one of its numbers (a first-time visitor typing PRINT, or LIST, as on the
  // real machine): the menu takes only numbers, and BASIC needs its ROM. Said once a visit. The menu's numbers, BREAK
  // (Esc: the games menu's way back), Tab (it moves the focus) and keys held with Ctrl, Alt or Cmd are not such keys,
  // and only while the menu is the screen the keys go to (not the chat, full screen in front of it).
  let menuToldOnce = false;
  const OTHER = new Set(['Enter', 'Backspace', 'Delete', 'Home', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  addEventListener('keydown', (e) => {
    if (menuToldOnce || e.repeat || e.ctrlKey || e.altKey || e.metaKey || !session.welcomeRunning || !session.welcomeRunningOn || !page.toMachine(e)) return;
    if (!(e.key.length === 1 ? !/[0-9]/.test(e.key) : OTHER.has(e.key))) return;
    menuToldOnce = true;
    page.toast(`This is CLOADM's welcome menu: press a number to choose. Typing BASIC needs your BASIC ROM: {action}. Or press ${LIZA_KEY} for LIZA, a program you can type to.`,
      { action: { label: 'Add ROMs', run: showRoms } });
  });
  // reason: why it starts (Session WELCOME_REASONS: the tune plays only for 'visit' and 'shelf'); the menu the Session
  // offered (a switch, a Reset, a return: the 'menu' event) comes without one and the Session knows why
  async function runWelcome({ greeting = 'first', carryOn = null } = {}, { ifIdle = false, byMachine = null, reason = undefined } = {}) {
    const m = session.personMachine, running = session.stubRun, gen = session.welcomeGenNow();
    try {
      const bytes = await page.fetchBytes(`${programRunning('welcome').dir}/${session.welcomeFile}`);   // this machine's build (its card's: 6809, or its own 6803 one)
      if (ifIdle && (session.personMachine !== m || session.stubRun !== running || session.welcomeRunning)) return;
      // gen: a start whose fetch was overtaken (the menu cleared, a program loaded, a machine switch) is refused
      // in the Session itself, for every caller, so a late start cannot take the screen from what was started then
      startAs(byMachine, () => session.startWelcome(bytes, { greeting, carryOn: carryOn && carryOn.name, gen, reason }));   // (the menu says "PRESS 1 TO 5" itself: not repeated)
    } catch (e) { page.status(`Welcome: ${e.message}`, true); }
    page.focus();
    shelf();
    lastTime();
  }
  session.on(async (ev, arg) => {
    if (ev === 'machine' || ev === 'loaded') { showBack(false); lastTime(); return; }
    if (ev === 'lastrun') { lastTime(); return; }   // (recorded after 'loaded': the card names what Run again runs)
    // another tab loaded a program: the recent list changes but not this tab's lastRun. The drawer redraws its list on
    // 'recent'; the "Last time" card must follow too, or its NAME lags the list it sits above (naming the previous file).
    if (ev === 'recent') { lastTime(); return; }
    // (what the menu or a program asks for: byMachine, so a key Claude typed does not stop Claude)
    const asked = session.machineTicket();   // (taken now, when the program asks: whose keys they were)
    // the menu's choices: 'roms', 'claude' and 'carryon' are the page's; every other is a program, by its card's id
    // (WELCOME.events: the firmware's numbers), started by its card's path
    if (ev === 'welcome:roms') showRoms();   // option 3, in both its readings: add them, or use the ones it has
    else if (ev === 'welcome:claude') await openClaude();
    else if (ev === 'welcome:carryon') await runAgain({ byMachine: asked });
    // WYRMFIRE: the 6809 build's games menu (3) or the 6803 build's option 5. No switch question: the menu is all the
    // machine has, so a switch loses nothing (js/ui/wyrmfire.js says that it switched)
    else if (typeof ev === 'string' && ev.startsWith('welcome:') && programById(ev.slice(8))) {
      const e = programById(ev.slice(8));
      if (e.runs === 'wyrmfire') await page.wyrmfire.start({ fromMenu: true });
      else await run(e, { byMachine: asked, fromMenu: true });
    }
    // back from a program ('bye'), or the machine turned on, or reset with nothing to restart, without ROMs ('back')
    else if (ev === 'menu') {
      showBack(false);
      // 'none': the machine question's switch, which starts the menu without a carry-on -- the person chose the
      // machine, not what ran on the old one. The question is asked on a FIRST visit only, so the menu greets a
      // first-time visitor: greeting 'first' (the title screen), as main's handler did with runWelcome's default.
      // 'back'/'bye' as before.
      // the greeting is the Session's decision (Session.greetingFor), so the page and the Node tests share it
      const greeting = arg === 'none' || arg === 'back' ? session.greetingFor(arg) : 'bye';
      // the ticket, by what asked for the menu, in ONE place (Session.menuTicketFor): a machine question is always
      // the person's own act and never takes a ticket left over from an earlier LIZA BYE.
      await runWelcome({ greeting, carryOn: arg === 'back' ? session.carryOn : null },
        { ifIdle: true, byMachine: session.menuTicketFor(arg, asked) });
    }
  });
  // what ran last, again: a program (by its card's path) or the file (from the recent list)
  async function runAgain({ byMachine = null } = {}) {
    const last = session.lastRun;
    if (!last) return;
    if (last.kind === 'program') await run(programAt(last.path), { byMachine });
    else { page.attempt(() => startAs(byMachine, () => session.library.loadRecent(0))); page.focus(); }
  }
  // the Media tab's "Last time": the name (and the machine, for a file) and "Run again"
  function lastTime() {
    const last = session.lastRun, recent = session.library.recentMedia()[0];
    const file = last && last.kind === 'recent' ? recent : null;
    // (no "Run again" for what is running now: it is marked in its list instead)
    const shown = !!last && (last.kind !== 'recent' || (!!file && file.stored)) && !page.runningNow();
    $('lastTime').hidden = !shown;
    if (!shown) return;
    $('lastName').textContent = file ? `${file.name}${profiles[file.machine] ? ` · ${profiles[file.machine].name.replace(/^Tandy /, '')}` : ''}` : last.name;
  }
  $('btnRunAgain').onclick = () => runAgain();

  // A program the person picks from a list (the Media tab's, the Programs sheet, the Library's) starts on the built-in
  // firmware and restarts the machine, so a BASIC program in memory would be lost: asked first (the question box of the
  // machine menu), only then. No program in memory, no question. The welcome menu's own keys do not ask.
  // e: the program's entry in the programs index
  function start1(e) {
    const prog = session.sharedProgram(session.personMachine);
    if (!prog || !ask) { run(e); return; }
    ask({ text: `Starting ${e.title} restarts the ${session.personMachine.profile.name}, and the BASIC program in memory (${prog.lines} line${prog.lines === 1 ? '' : 's'}) will be lost.`,
      label: `Start ${e.title}`, onYes: () => run(e) });
  }
  // The program whose index entry is e, started BY ITS CARD'S PATH (Session.runProgram): the card and the files it names
  // for this machine are fetched first, then it starts at once (synchronous, so byMachine covers only the start).
  // What the machine lacks is said before anything is fetched (Session.checkProgram): another CPU, or too little RAM,
  // which the RAM offer above the screen switches (LIZA's 20K on a 4K MC-10 or Alice, a game's 32K on a 16K CoCo).
  // fromMenu: the welcome menu's own key started it (the colour demo then says how it goes back to the menu)
  async function run(e, { byMachine = null, fromMenu = false } = {}) {
    // with the person's ROMs in the machine the program still runs without them: the status line says so
    const withRoms = !session.personMachine.useStub;
    const loaded = (name) => `${name} loaded${withRoms ? ' · runs without ROMs; yours are untouched' : ''}`;
    if (e.runs === 'welcome') { await runWelcome({ greeting: session.greetingFor('back'), carryOn: session.carryOn }, { reason: 'shelf', byMachine }); return; }
    if (e.runs === 'wyrmfire') { await page.wyrmfire.start(); return; }
    if (session.programNeeds(e.path)) return offerRam(e, { fromMenu });
    try {
      session.checkProgram(e.path);
      const files = new Map([[e.path, await page.fetchBytes(e.path)]]);
      for (const f of programBuild(e, session.personMachine).files) files.set(`${e.dir}/${f.name}`, await page.fetchBytes(`${e.dir}/${f.name}`));
      startAs(byMachine, () => session.runProgram(e.path, (p) => files.get(p), { noRoms: true }));
      if (e.runs === 'game') {
        // (held sideways the keys stand round the screen and the toast lies over the picture's top: one short line there,
        // "2048: tap a key to play"; the BREAK hint, said upright, is the keys' own label)
        howTo(touchPanel() ? (matchMedia('(orientation: landscape) and (max-height: 500px)').matches ? `${e.title}: tap a key to play` : `${e.title}: tap a key to play; tap BREAK for the menu`)
          : `${e.title}: press a key to start; BREAK (Esc) goes back to the menu`);
        if (withRoms) page.status(loaded(e.title));
      } else {
        page.status(loaded(e.title));   // (our own program: no addresses; those are for files the visitor brings)
        if (e.runs === 'demo' && fromMenu) {
          showBack(true);
          howTo(touchPanel() ? `${e.title}: tap a key to start it; another tap goes back to the menu`
            : `${e.title}: press a key to start it; another key goes back to the menu`);
        }
      }
    } catch (err) { page.status(`${e.title}: ${err.message}`, true); }
    page.focus();
  }
  // the one-click switch: a card above the screen (the pattern of the other offers there), shown only
  // when the RAM option is what stands between the machine and a program its card says needs more (a 4K MC-10 or
  // Alice and LIZA's 20K). Taking it switches (the machine restarts, as any RAM change does) and starts the program;
  // "Not now" leaves the machine as it is.
  const offer = $('ramOffer');
  function offerRam(e, { fromMenu = false } = {}) {
    const need = session.programNeeds(e.path), name = session.personMachine.profile.name;
    $('ramOfferText').textContent = `${e.title} needs the ${need.ram}K RAM option. This ${name} has ${need.have}K.`;
    $('btnRamSwitch').textContent = `Switch to ${need.ram}K and run ${e.title}`;
    $('ramOfferNote').textContent = `One click switches the RAM option (the machine restarts, as with any RAM change) and starts ${e.title}.`;
    // (taken in a phone's sheet, where the card is a guest: the sheet closes so the screen shows the program, as the
    // Programs sheet does when it starts one)
    $('btnRamSwitch').onclick = async () => { offer.hidden = true; if (page.sheets) page.sheets.close(false); session.switchForProgram(e.path); await run(e, { fromMenu }); };
    offer.hidden = false;
    $('btnRamSwitch').focus();
  }
  $('btnRamCancel').onclick = () => { offer.hidden = true; page.focus(); };
  page.onEscape(ESC.card, () => !offer.hidden, () => $('btnRamCancel').click());
  // "Runs without ROMs" in the drawer's Media tab: the programs index's cards whose catalog says menu, in its order (the
  // welcome menu first: "on screen now" while it runs and is drawn, onScreen below), each where its card has a build
  // for this machine (a card of one machine everywhere: it switches), and the Claude chat. Each is a real link to it
  // (?program=<its card's path> on this machine; a card of one machine names its own; the chat: ?app=claude), so "Copy
  // link" gives the direct link; a plain click runs it here, as a button would (a click with a modifier is left to the
  // browser).
  const linkTo = (params) => buildUrl(location.href, Object.assign({ machine: session.personMachine.id, config: session.personMachine.config }, params));
  // every row two lines: its name, and under it one short muted line saying what it is (its tag, if any, on the right)
  const lines = (b, text, desc) => { const t = el('span', null, 'txt'); t.append(el('span', text, 'name'), el('span', desc, 'desc')); b.append(t); return b; };
  const entry = (text, desc, href, onclick) => {
    const a = lines(el('a'), text, desc); a.href = href;
    a.onclick = (ev) => { if (ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return; ev.preventDefault(); onclick(); };
    return a;
  };
  const fixedMachine = (e) => (e.builds.find((b) => b.machine) || {}).machine;
  function shelf() {
    const row = $('shelf');
    // the shelf is rebuilt whenever its marks change ("on screen now", what runs), and a rebuild drops
    // the node that had the focus - to the body, losing the keyboard with it (openPrograms had put it
    // there). The item that had focus gets it back - BY IDENTITY (its dataset.shelf key: the card's path), not by
    // place: a redraw happens because the contents changed, and the item at the same place can be a different
    // one, which would move the keyboard to it silently. An item that is gone (a program the machine's
    // CPU does not run, after a switch) leaves the focus where the browser put it, on the body: the
    // keyboard was on something that no longer exists, and no silent jump to a neighbour is made.
    const had = document.activeElement && row.contains(document.activeElement) ? document.activeElement.dataset.shelf : null;
    row.replaceChildren();
    const running = page.runningNow(), m = session.personMachine;
    tagged = onScreen();
    shownRun = running ? `${running.kind}:${running.name}` : '';
    for (const e of PROGRAM_INDEX.filter((x) => x.menu)) {
      const fixed = fixedMachine(e);
      if (!fixed && !programBuild(e, m)) continue;
      const b = entry(e.title, e.line, fixed ? buildUrl(location.href, { program: e.path }) : linkTo({ program: e.path }), () => (e.runs === 'welcome' || fixed ? run(e) : start1(e)));
      b.dataset.shelf = e.path;   // the focus key: the redraw restores by it
      b.title = e.description;
      const need = session.programNeeds(e.path);
      if (need) { b.append(' ', el('span', `needs ${need.ram}K`, 'tag')); b.dataset.needs = String(need.ram); b.title += ` It needs the ${need.ram}K RAM option.`; }
      const now = e.runs === 'welcome' ? tagged : !!running && running.kind === 'program' && running.path === e.path;
      if (now) { b.append(' ', el('span', 'on screen now', 'tag now')); b.setAttribute('aria-current', 'true'); }
      row.append(b);
    }
    const c = entry('Chat with Claude', CLAUDE_LINE, linkTo({ app: 'claude' }), () => openClaude()); c.dataset.shelf = 'claude';
    row.append(c);
    const back = had !== null && row.querySelector(`[data-shelf="${CSS.escape(had)}"]`);
    if (back) back.focus({ preventScroll: true });
    lastTime();   // (the "Last time" card hides while its program runs: it follows what the shelf marks)
  }
  // the card says what the machine is NOW, so a ROM drop, "Run without ROMs", Remove ROMs and a machine switch all
  // reach it: 'roms' after every change to the sockets, 'firmware' when the machine starts running its ROMs (or the
  // stub) again, 'machine' on a switch. (firstVisit above draws the first visit's, with the machine question.)
  session.on((ev) => { if (['roms', 'firmware', 'machine', 'reset'].includes(ev)) refreshCard(); });
  // the shelf follows the machine, every load, a Reset, a firmware change and what last ran ('lastrun': its card
  // names it); the 20K offer belongs to the machine that was on
  session.on((ev) => { if (ev === 'machine') offer.hidden = true; if (['machine', 'loaded', 'reset', 'firmware', 'lastrun'].includes(ev)) shelf(); });
  // "on screen now" is what the screen shows, not what was loaded: the welcome program executing and drawn
  // (Session.welcomeOnScreen) while the page's Pause is off. That changes without an event (the menu's first frame,
  // a Debugger stop or step, Pause), so the frame loop compares it with the tag shown and redraws the shelf only
  // when they differ: one getter read per animation frame.
  // The same for the program last run (Session.lastRunOnScreen): marked on the shelf and in the Recent list, and its
  // "Last time" card is hidden while it runs; shownRun is what the shelf drew.
  let tagged = false, shownRun = '';
  const onScreen = () => session.welcomeOnScreen && !page.paused;
  // What the side card says follows the machine, in three states that used to read the same:
  //   no ROMs at all            -> the machine question once (the first visit), else no card: the welcome menu's
  //                                "3 ADD YOUR ROMS FOR BASIC" and the header's Add ROMs… say the rest
  //   ROMs in, running the stub -> "Running without your ROMs." (nothing is missing; the way back is what the person
  //                                needs), and no machine question (they told us the machine by adding them)
  //   the ROMs running          -> no card at all: BASIC is on screen and there is nothing to explain
  // The first visit draws it once; `refreshCard` keeps it true as ROMs arrive, the stub is chosen and a machine
  // switch changes what is in the sockets. It never takes over the box while a machine question waits unanswered.
  //
  // The 'empty' state ("no ROMs at all") is the FIRST VISIT's card, and only the first visit draws it: a returning
  // visitor who chose the stub has the menu and the header pill, and a card over their page would be new. So
  // refreshCard never DRAWS 'empty' -- but it must also never take a 'first' card away, because a machine picked in
  // the question, or a Reset, fires the events this listens to while the first visit's card is what should stay.
  let dismissed = false;   // the person dismissed THIS card; a later state that needs one shows it again
  const cardState = () => {
    const m = session.personMachine;
    if (!m) return 'none';
    if (!m.useStub) return 'none';                              // the ROMs run: nothing to say
    return session.romsReadyButOff(m) ? 'off' : 'empty';        // stub by choice with the ROMs in, or nothing to run
  };
  function refreshCard() {
    const wasAsking = !!box.querySelector('#askMachine');
    const state = cardState();
    // the first visit's own card stands until the machine's state actually changes: a machine picked in the question
    // or a Reset must not wipe it ('empty' is what it is already showing)
    if (box.dataset.kind === 'first' && state === 'empty') return;
    if (state === 'none') { dismissed = false; box.hidden = true; box.replaceChildren(); return; }
    if (wasAsking && state === 'empty') return;                 // the question still waits: leave it up as it is
    if (!box.hidden && box.dataset.kind === state && box.childElementCount && !wasAsking) return;   // already right
    if (dismissed && state === 'off' && box.dataset.kind === 'off') return;   // dismissed: stays dismissed
    box.dataset.kind = state;
    box.replaceChildren();
    if (state === 'empty') { box.hidden = true; box.replaceChildren(); return; }   // never DRAWN after a first visit
    box.append(el('div', 'Running without your ROMs.', 'lead'),
      el('div', `The ${session.personMachine.profile.name}'s ROMs are in the sockets. Use them to get BASIC, or keep running programs that need none.`, 'muted'));
    box.appendChild(switchOnButton());
    box.appendChild(dismiss());
    box.hidden = false;
  }
  // the way back from "Run without ROMs": the same thing the ROM page's button does, from the card that explains it
  function switchOnButton() {
    const b = el('button', 'Use my ROMs', 'primary');
    b.dataset.cardSwitch = '1';
    b.onclick = () => {
      const m = session.personMachine;
      session.stubChosen.delete(m.id);
      session.switchMachine(m.id);
      page.status(`${m.profile.name}: switched on with its ROMs`);
      box.hidden = true;
    };
    return b;
  }
  const runKey = () => { const r = page.runningNow(); return r ? `${r.kind}:${r.name}` : ''; };
  page.onFrame(() => { if (onScreen() !== tagged || runKey() !== shownRun) shelf(); });
  // The first visit's card is the machine question alone (the welcome menu's "3 ADD YOUR ROMS FOR BASIC" says what
  // ROMs are for; the card does not repeat it): no question to ask, no card; once answered or dismissed, none either
  function firstVisit(askMachine) {
    box.replaceChildren();
    box.dataset.kind = 'first';
    if (!askMachine) { box.hidden = true; return; }
    const ask = el('div', null, 'ask'); ask.id = 'askMachine';
    ask.append(el('span', 'Which computer did you have? '));
    for (const [id, label] of ASK) {
      const b = el('button', label); b.dataset.machine = id;
      // the welcome menu on every machine: 6809 models run the 6809 build, the MC-10 and Alice their own.
      // The switch starts the menu itself, ONCE, without a carry-on (Session.chooseMachine passes offer 'none'):
      // the page starts nothing here, because two starts in one turn only worked while the later overwrote the
      // earlier, and after the generation ticket that depended on which one arrived first.
      b.onclick = () => { answered(); session.chooseMachine(id, { offer: 'none' }); page.focus(); };
      ask.append(b);
    }
    box.append(ask, dismiss());
    box.hidden = false;
  }
  // the question answered (here or in the header's machine menu): the first visit's card goes with it
  function answered() { const a = $('askMachine'); if (!a) return; a.remove(); if (box.dataset.kind === 'first') box.hidden = true; }
  // (the header menu's pick of the machine already on: an answer too, though nothing switches -- js/ui/machine-panel.js)
  page.machineAnswered = () => { session.store.set('machineChosen', '1'); answered(); };
  function dismiss() { const b = el('button', 'Dismiss', 'close'); b.onclick = () => { dismissed = true; box.hidden = true; }; return b; }
  // arriving on a shared moment that runs without ROMs (Session.sharedMoment), the card stands back: the person came
  // to see that moment. It comes back (unless dismissed) once they leave it: Reset, Switch off and on, a switch.
  const quiet = () => box.classList.toggle('quiet', session.sharedMoment);
  session.on((ev) => { if (ev === 'machine' || ev === 'arrival') quiet(); });

  // sound: unlock on the first user activation anywhere (a tap on Menu or Open… included, not only the screen); the hint
  // (a pointer) and the chip (a touch screen) show until then. The events are the ones a browser counts as an activation:
  // pointerup and touchend (a touch's pointerdown is not one on iOS, where the file picker's change is none either),
  // keydown.
  const hint = $('soundHint'), chip = $('soundChip'), touch = matchMedia('(pointer: coarse)');
  let unlocked = false;   // sound has been running: the chip does not come back
  const showHint = () => {
    if (audio.running) unlocked = true;
    // (neither the hint nor the chip while the arrival card shows: one thing speaks at a time, and its Run starts the
    // sound anyway)
    // (nor while the tour plays, js/ui/tour.js: its sound is off until the hand-over, which starts it)
    hint.hidden = audio.running || !audio.enabled || !$('arrival').hidden || !!page.tourPlaying;
    chip.hidden = unlocked || !touch.matches || !audio.enabled || !$('arrival').hidden || !!page.tourPlaying;
  };
  session.on((ev) => { if (ev === 'arrival') showHint(); });
  // Unlocking is a one-time job, so the listeners remove themselves once the audio context is running rather
  // than sitting in the capture phase of every pointer and key event for the life of the page.
  const UNLOCK_EVENTS = ['pointerup', 'touchend', 'keydown'];
  const stopUnlock = () => { for (const e of UNLOCK_EVENTS) document.removeEventListener(e, unlock, { capture: true }); };
  const unlock = () => {
    audio.unlock();
    if (audio.enabled) session.welcomeSound();
    setTimeout(showHint, 100);
    // start() may leave the context suspended until the browser allows it (it resumes on the next gesture,
    // which this listener still catches); once it is running, let it go
    if (audio.running) stopUnlock(); else setTimeout(() => { if (audio.running) stopUnlock(); }, 250);
  };
  for (const e of UNLOCK_EVENTS) document.addEventListener(e, unlock, { capture: true });
  showHint();
  // The hint hides when sound starts, which happens on the first pointer or key press: unlock() calls
  // showHint() 100 ms later, and again 250 ms later if the context was still suspended. The one thing that can
  // change with no event at all is the browser's own audio state settling on its own, which is why a 1 s check
  // remains rather than nothing: it is cheap, it stops mattering once sound is running, and it is the only
  // correct way to notice a state the page is not told about. It is NOT a per-frame watcher.
  setInterval(showHint, 1000);

  // start: v = session.visit() before anything else is stored
  // program: a card's path from the URL (?program=, as the program pages link; the programs index has it), run
  // whatever the visit.
  // Resolves once the program it starts (if any) is running.
  // fromLink: the URL names a machine, ROMs or media; withMedia: ROMs or media (they decide what runs, not the menu)
  async function start(v, { fromLink, withMedia = false, program = null }) {
    // a machine picked in the header menu (Session.chooseMachine) counts as the answer to the question
    session.on((ev) => { if (ev === 'machine' && session.store.get('machineChosen')) answered(); });
    // the carry-on line only for what runs on the machine in use (Session.carryOn: another machine's file is not offered)
    const menu = v.first ? {} : { greeting: session.greetingFor('back'), carryOn: session.carryOn };
    const e = program && programAt(program);
    if (e) {
      if (v.first && !session.hasAnyRoms) firstVisit(!v.machineChosen && !page.isolated);
      // it runs where its card has a build (the RAM question comes first on a 4K MC-10 or Alice for LIZA); elsewhere the
      // status line says why. WYRMFIRE comes from a link with no question (js/ui/wyrmfire.js); a link that named
      // another machine than its card's is told so (explicit > the card)
      if (e.runs === 'welcome') await runWelcome(menu, { reason: 'visit' });
      else if (e.runs === 'wyrmfire') {
        try { session.checkProgram(e.path); await page.wyrmfire.start({ fromLink: true }); } catch (err) { page.status(err.message, true); }
      } else await run(e);
      // As ?app=claude is the address while the chat is open (js/ui/page.js), ?program= is while the program it
      // started runs: a reload starts it again. Once something else takes the machine (the program is left for the
      // menu, a switch, a load, the menu or another program started) the address drops it, so a reload or Back to
      // this entry opens what a plain visit would, not the program left behind.
      const drop = (ev) => {
        if (!['menu', 'machine', 'loaded', 'welcome', 'firmware'].includes(ev)) return;
        const u = new URL(location.href);
        if (u.searchParams.has('program')) { u.searchParams.delete('program'); history.replaceState(history.state, '', u.href); }
      };
      session.on(drop);
    } else if (!withMedia && session.personMachine.useStub && session.welcomeMenu) {
      // Without this machine's ROMs the visit opens on the welcome menu, never the stub's bare screen: the
      // first visit's, or greeting a returning visitor back. A link that only names the machine (the landing page's
      // machine cards) does the same; the machine question is not asked then, the link answered it.
      // (not in the tour, page.isolated: its machine is the tour's Dragon 64, and an answer would switch it)
      if (v.first && !session.hasAnyRoms) firstVisit(!v.machineChosen && !fromLink && !page.isolated);
      await runWelcome(menu, { reason: 'visit' });
    }
    shelf();
    lastTime();
  }
  // a program of the no-ROM shelf by its card's path (the Library's empty state)
  function runShelf(path) {
    const e = programAt(path);
    if (!e) return;
    if (!fixedMachine(e) && !programBuild(e, session.personMachine)) { page.status(`${e.title} has no version for the ${session.personMachine.profile.name}; pick another machine from the machine menu.`, true); return; }
    if (e.runs === 'welcome' || fixedMachine(e)) run(e); else start1(e);
  }
  // a bundled program, by the id a moment carries, started from its beginning, as its program page starts it (the
  // arrival card's and the snapshot toast's Start over) -> false when there is no such program (the caller power cycles
  // instead)
  function runProgram(id) {
    const e = programById(id);
    if (!e) return false;
    run(e);
    return true;
  }
  return { start, runShelf, runProgram };
}
