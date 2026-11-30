// A suite that starts the command line's server (--mcp or --serve) must not read the person's own CLOADM settings:
// the server reads ~/.config/cloadm/config.json (%APPDATA%\cloadm\config.json on Windows) and the ROMs stored beside
// it, so a config naming a ROM file that is gone, or ROMs the person stored, would change what the suite sees on their
// machine and not on CI. isolateHome() points HOME (and USERPROFILE, APPDATA and XDG_CONFIG_HOME) at a new, empty
// directory for this process and every process it starts, removed when the suite ends. -> the directory.
// tests/user-config.test.js holds every suite that starts a server to this (or to a HOME of its own).
const fs = require('fs'), os = require('os'), path = require('path');

function isolateHome(tag = 'suite') {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), `cloadm-home-${tag}-`));
  Object.assign(process.env, { HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'AppData'), XDG_CONFIG_HOME: path.join(home, '.config') });
  process.on('exit', () => { try { fs.rmSync(home, { recursive: true, force: true }); } catch (e) { /* best effort */ } });
  return home;
}

module.exports = { isolateHome };
