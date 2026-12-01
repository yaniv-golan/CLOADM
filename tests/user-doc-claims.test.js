// The user-facing feature lists (README.md, docs/using.md) claim only what a user can reach. The CoCo Max Hi-Res input
// module (js/machines/cocomax.js) can be inserted only from the Node API (`insertCartridge(new Emu.CocoMax())`) or by a
// snapshot that holds one: no page control, CLI step or MCP tool inserts it. So the user docs must not list it, until one
// of those surfaces can (then this test says to document it). The CoCo Max 3 Hi-Res joystick interface (the `hires`
// option) is a different thing and stays.
// Also: statements about the share-link format and the file names that were true while a change was on its way and
// wrong once it landed (the format "being introduced", the long link's old layout, the long link for a moment on your
// ROMs, a ".cloadm script"), each tied to the code that makes it wrong.
// Run: node tests/user-doc-claims.test.js
const fs = require('fs'), path = require('path');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const files = (dir) => fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.js')).map((f) => `${dir}/${f}`);

// the user surfaces: the page (js/ui, js/session.js), the CLI (cli/) and the MCP tools (js/mcp)
const surfaces = [...files('js/ui'), 'js/session.js', ...files('cli'), ...files('js/mcp')];
const inserts = surfaces.filter((f) => /new\s+(?:Emu\.)?CocoMax\b|CocoMax\s*\(/.test(read(f)));
// "CoCo Max" not followed by " 3" (the Hi-Res interface): the module
const MODULE = /CoCo Max(?!\s*3)/i;
const claims = ['README.md', 'docs/using.md'].filter((f) => MODULE.test(read(f)));
if (inserts.length) {
  check('the CoCo Max module can be inserted from a user surface: list it in README.md or docs/using.md', claims.length > 0, inserts.join(', '));
} else {
  check('no page control, CLI step or MCP tool inserts the CoCo Max module...', inserts.length === 0);
  check('...so README.md and docs/using.md do not claim it', claims.length === 0,
    claims.map((f) => `${f}: "${read(f).split('\n').find((l) => MODULE.test(l)).match(/.{0,40}CoCo Max(?!\s*3).{0,30}/i)[0]}"`).join('; '));
}
// the Hi-Res interfaces themselves are still listed (this test must not push them out by accident)
check('docs/using.md still lists the Tandy and CoCo Max 3 Hi-Res interfaces', /the Tandy and CoCo Max 3 Hi-Res interfaces/.test(read('docs/using.md')));
// and the module still exists for the Node API, so the claim was removed for the right reason
check('the module is still in the Node API (Emu.CocoMax)', typeof require('./load')().CocoMax === 'function');

// ---- the share-link format and the file names, as the code has them ----
// Statements that were true while a change was on its way and wrong once it landed. Each is tied to the code that
// makes it wrong, so the check says what to update if the code ever goes back.
const docs = ['README.md', 'docs/using.md', 'docs/automation.md', 'docs/mcp.md', 'docs/game-development.md', 'docs/verification.md'];
const said = (re) => docs.filter((f) => re.test(read(f))).map((f) => `${f}: "${read(f).match(new RegExp(`.{0,30}(?:${re.source}).{0,30}`, re.flags.replace('g', '')))[0].replace(/\n/g, ' ')}"`);
const session = read('js/session.js'), link = read('js/media/link.js');
// the page makes and reads the 0.4.3 format (the Session's one writer and one reader), so it is not "being introduced"
const shipped = /import \{[^}]*\bencodeLink\b[^}]*\bdecodeLinkText\b[^}]*\} from '\.\/media\/link\.js'/.test(session) && /export const LINK_FORMAT = 6\b/.test(link);
check('the page makes and reads the 0.4.3 link format (js/session.js imports encodeLink and decodeLinkText; LINK_FORMAT is 6)', shipped);
// a section's own text: from its heading to the next heading (a subsection, such as Link format's Setup detection, is
// its own section and says its own state)
const section = (f, heading) => { const t = read(f), at = t.indexOf(heading); if (at < 0) return null;
  const rest = t.slice(at + heading.length), end = rest.search(/^#+ /m); return end < 0 ? rest : rest.slice(0, end); };
const ON_ITS_WAY = /being introduced|Node-only so far|switches to it in the next change|uses it in a later change/i;
const linkFormat = section('docs/automation.md', '### Link format (0.4.3)');
check('...so docs/automation.md\'s "Link format (0.4.3)" does not say it is still on its way ("being introduced", "Node-only so far", "the page switches to it in the next change")',
  linkFormat !== null && !(shipped && ON_ITS_WAY.test(linkFormat)), linkFormat === null ? 'no such section' : (linkFormat.match(/.{0,40}(?:being introduced|Node-only so far|next change).{0,40}/i) || [''])[0]);
// every file of a tree (for the scans below: js/ with its subfolders, play/, cli/), relative to ROOT
const tree = (dir, keep) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? tree(`${dir}/${e.name}`, keep) : keep(e.name) ? [`${dir}/${e.name}`] : []));
// setup detection (js/media/setup-detect.js) is on its way until something beyond its own module calls detectSetup:
// anything under js/ (the Session, the page's panels, js/embed-api.js, js/host/...), play/ or cli/
const code = [...tree('js', (n) => n.endsWith('.js')), ...tree('play', (n) => /\.(js|html)$/.test(n)), ...tree('cli', (n) => n.endsWith('.js'))];
const callers = code.filter((f) => f !== 'js/media/setup-detect.js' && /\bdetectSetup\(/.test(read(f)));
const setup = section('docs/automation.md', '#### Setup detection');
check(`docs/automation.md's "Setup detection" says it is on its way exactly while nothing calls detectSetup (${callers.length ? callers.join(', ') : 'no caller yet'})`,
  setup !== null && ON_ITS_WAY.test(setup) === (callers.length === 0), setup === null ? 'no such section' : (setup.match(/.{0,40}being introduced.{0,60}/i) || ['(not said)'])[0]);
// the command line and the MCP server make or read share links only once something under cli/ or js/mcp/ imports
// js/media/link.js; until then no doc says they do (a clause naming them with make or read, and no "no", "not",
// "never" or "yet" in it). The docs read: docs/automation.md's two link sections, docs/mcp.md, and the user docs
// (docs/using.md and README.md, where a reader looks for what the command line and Claude can do)
const linkUsers = [...tree('cli', (n) => n.endsWith('.js')), ...tree('js/mcp', (n) => n.endsWith('.js'))].filter((f) => /from ['"][./]*(?:js\/)?media\/link\.js['"]|require\(['"][./]*(?:js\/)?media\/link\.js['"]\)/.test(read(f)));
const linkText = [section('docs/automation.md', '### Link format (0.4.3)'), section('docs/automation.md', '### Share links: what each one holds'), read('docs/mcp.md'),
  read('docs/using.md'), read('README.md')].join('\n');
// clause by clause (split at . ; , and parentheses), so a "no" elsewhere in the sentence ("links made before 0.4.3 no
// longer open") does not excuse the clause that names them
const cliClaims = linkText.replace(/\n/g, ' ').split(/[.;,()]\s*/).filter((t) => /\b(command line|command-line tool|CLI|MCP server|MCP tools?)\b/.test(t)
  && /\b(makes?|reads?|opens?)\b[^.]*\b(links?|this format|only this)\b|\b(makes?|reads?)\b[^.]*\bonly this\b/i.test(t) && !/\b(no|not|never|yet)\b/i.test(t));
check(`no doc (automation.md's link sections, mcp.md, using.md, README.md) says the command line or the MCP server makes or reads share links while nothing under cli/ or js/mcp/ imports js/media/link.js (${linkUsers.length ? linkUsers.join(', ') : 'none does'})`,
  linkUsers.length > 0 || cliClaims.length === 0, cliClaims.map((t) => `"${t.slice(0, 140)}"`).join('; '));
// a long link is the format byte, the packed length and its CRC, then deflate of a header and blobs: never "a version
// byte, then the snapshot packed with deflate" (the layout before 0.4.3)
check('no doc describes the long link as the layout before 0.4.3 ("a version byte, then the snapshot packed with deflate")',
  said(/version byte, then the snapshot packed/i).length === 0, said(/version byte, then the snapshot packed/i).join('; '));
// links made before 0.4.3 do not open (LINK_OLD_TEXT), so no link is one "every CLOADM opens"
check('links from before 0.4.3 are refused (LINK_OLD_TEXT), so no doc says a link is one "every CLOADM opens"',
  /doesn't open any more/.test(link.match(/LINK_OLD_TEXT = '.*'/)[0].replace(/\\'/g, "'")) && said(/which every CLOADM opens/i).length === 0, said(/which every CLOADM opens/i).join('; '));
// a moment on the person's own ROMs or a cartridge has a short link (Session.shortLinkFile strips it against every image
// the browser holds), so the list of when the long link is given must not name it
const romShort = /\bshortLinkFile\(/.test(session) && /\bshareImages\(/.test(session);
const longWhen = (read('docs/using.md').match(/\*\*The long link where a short one can't be made\*\*:[^.]*/) || [''])[0];
check('a moment on your own ROMs or a cartridge has a short link (Session.shortLinkFile over shareImages)...', romShort);
check('...so docs/using.md\'s list of when the long link is given does not name it', longWhen !== '' && !(romShort && /a moment on your ROMs, a cartridge|on your (own )?ROMs, a cartridge or/i.test(longWhen)), longWhen.slice(0, 160));
// a command-line script is a .cloadmscript; .cloadm is a snapshot (--script refuses one): the CHANGELOG's coming
// release and the docs never call a script a ".cloadm script"
// The release being made: CHANGELOG.md's "Next version: X" (read as tests/plugin.test.js reads it). Until the release
// is cut its entries are [Unreleased], from that heading to the first released section ("### 0.4.2"); the cut moves
// them under "### X" (as the 0.4.2 cut did), and [Unreleased] is then empty. So the release's own section is read:
// "### X" when it exists, up to the next released section, else [Unreleased]. A released section older than X is
// history and never read here.
const changelog = read('CHANGELOG.md'), from = changelog.indexOf('## [Unreleased]');
const headEnd = from < 0 ? -1 : changelog.slice(from).search(/^### \d/m);
const head = headEnd < 0 ? '' : changelog.slice(from, from + headEnd);
const next = (/^Next version: (\S+?)\.? /m.exec(head) || /^Next version: (\S+)$/m.exec(head) || [])[1];
const sectionOf = (version) => {
  const at = changelog.search(new RegExp(`^### ${version.replace(/\./g, '\\.')}\\s*$`, 'm'));
  if (at < 0) return null;
  const body = changelog.slice(at).replace(/^.*\n/, ''), end = body.search(/^### \d/m);
  return end < 0 ? '' : body.slice(0, end);   // no released section after it: nothing ends it, read as empty
};
const cut = next ? sectionOf(next) : null;
const unreleased = cut !== null ? cut : head;
const releaseName = cut !== null ? `the ${next} section` : '[Unreleased]';
check(`(CHANGELOG.md names the next version (${next}), and the release's entries (${releaseName}) are there, ended by the newest released section)`,
  !!next && unreleased.length > 1000 && !/^### \d/m.test(unreleased));
check(`--script refuses a snapshot (cli/cloadm.js), and neither the docs nor ${releaseName} call a script a \`.cloadm\` script`,
  /--load-snapshot/.test(read('cli/cloadm.js')) && !/`\.cloadm` script/.test(unreleased) && said(/`\.cloadm` script/).length === 0, said(/`\.cloadm` script/).join('; '));
// one story, one entry: what .cloadm means (a snapshot, and .cloadm-state retired) is told in one entry of the release
const entries = unreleased.split(/^- /m).slice(1);
const cloadmState = entries.filter((e) => /\.cloadm-state/.test(e));
check(`${releaseName} tells what \`.cloadm\` means (a snapshot; \`.cloadm-state\` retired; scripts are \`.cloadmscript\`) in one entry`, cloadmState.length === 1 && /\.cloadmscript/.test(cloadmState[0]),
  `${cloadmState.length} entries name .cloadm-state`);

console.log(`\n${n - fail}/${n} passed`);
process.exitCode = fail ? 1 : 0;
