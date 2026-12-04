/*
 * How the page starts, decided before it opens anything (js/ui/main.js): the link it was opened with, and whether it
 * runs ISOLATED. The tour (?demo=1, ?demo=social: js/tour.js) is isolated: it reads and writes nothing of the
 * person's, in this tab or any other. Browser-free, so Node tests both answers (tests/page-boot.test.js).
 *
 *   bootLink(search, hash, savedMachine)  parseUrlConfig's result for the page's address. savedMachine() reads the
 *                                         person's last machine from their settings: it is called only when the tour
 *                                         will not run (as tourWinner decides), so the tour reads none of them
 *   bootPlan(link, { framed })            which store and which service the page uses: BOOT_PLAN's shape
 *
 * Isolated, the page has (each a "memory" or a false below):
 *   settings    an in-memory store with localStore()'s interface: nothing read from or written to the person's
 *               settings (machine, visited, lastRun, config.*, display.settings, ...), and the Session's migration of
 *               pre-release localStorage ROM keys reads an empty store instead of moving theirs into one that is gone
 *               when the tab closes
 *   media       a MemoryMediaStore whatever settings.storage or ?storage= say: no OPFS, no folder, no IndexedDB read
 *               of a folder's handle. The Library, Recent, the quick slots, the ROMs and "Your game files" go with
 *               it, and with no ROMs to find the machine runs the built-in firmware
 *   mediaShare  none: no BroadcastChannel('cloadm-media'), so no other CLOADM tab is told anything changed
 *   keys        a MemoryKeyStore, and Claude off (claudeOffered's false: the page's no-claude class)
 *   serviceWorker, install, persist  none: no navigator.serviceWorker.register, no install offer (an in-memory
 *               store reads back what it was given, so install.js would think it could remember its answer), no
 *               navigator.storage.persist
 *   leaveGuard  the actions that would reach the person's storage, the network or another site ask to leave the
 *               tour first (js/ui/leave-guard.js)
 */
import { parseUrlConfig, claudeOffered } from './config.js';
import { TOUR_MACHINE } from './tour.js';

// the views a page opened on does not open on while isolated (each one is a Leave action: js/ui/leave-guard.js)
export const ISOLATED_HASHES = Object.freeze(['#share', '#library', '#add-roms', '#bug-report']);

export function bootLink(search, hash, savedMachine) {
  // the tour is the Dragon 64 whatever was used last: parsed against it, and the person's machine never read
  const probe = parseUrlConfig(search, TOUR_MACHINE.id, { hash });
  if (probe.demo) return probe;
  return parseUrlConfig(search, savedMachine() || 'dragon64', { hash });
}

export function bootPlan(link, { framed }) {
  const isolated = !!link.demo;
  const claude = !isolated && claudeOffered(link, framed);
  return Object.freeze({
    isolated,
    settings: isolated ? 'memory' : 'saved',
    media: isolated ? 'memory' : 'chosen',
    mediaShare: !isolated,
    keys: claude ? 'saved' : 'memory',
    claude,
    serviceWorker: !isolated && !link.embed,
    install: !isolated && !link.embed,
    persist: !isolated,
    leaveGuard: isolated,
  });
}
