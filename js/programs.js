/*
 * The programs CLOADM brings, as the programs index lists them (js/program-index.js, written from their cards by
 * tools/program-index.js). Browser-free. A program is started BY PATH, through its card (Session.runProgram); these
 * only find an entry in the index:
 *   programAt(path)       the entry of the card at that path (from the site's root: 'examples/liza.json'), or null
 *   programById(id)       the entry whose card's catalog.id is `id`, or null: the frozen names (a link's start.program
 *                         and moment.program, a snapshot's program), the welcome menu's events, a program page
 *   programRunning(runs)  the entry whose card's catalog.runs is `runs` ('welcome', 'liza': one each), or null
 *   programBuild(entry, m) the entry's build for machine m ({ id, config: { cpu } }: a Machine, or a model and its CPU):
 *                         { files: [{ name, put, drive? }] (in entry.dir), needs } or null when it has none for m
 */
import { PROGRAM_INDEX } from './program-index.js';
import { variantMatches } from './media/link.js';

export { PROGRAM_INDEX };
export const programAt = (p) => PROGRAM_INDEX.find((e) => e.path === p) || null;
export const programById = (id) => (typeof id === 'string' && PROGRAM_INDEX.find((e) => e.id === id)) || null;
export const programRunning = (runs) => PROGRAM_INDEX.find((e) => e.runs === runs) || null;
export function programBuild(entry, m) {
  if (!entry || !m) return null;
  const b = entry.builds.find((x) => (x.when ? variantMatches(x.when, m.id, m.config.cpu) : x.machine === m.id));
  return b ? { files: b.files, needs: b.needs || entry.needs || null } : null;
}
// the file a build loads into memory (the program's binary), by its name in the card's folder, or null
export const programFile = (entry, m) => { const b = programBuild(entry, m), f = b && b.files.find((x) => x.put === 'memory'); return f ? f.name : null; };
