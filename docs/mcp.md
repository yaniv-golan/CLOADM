# MCP server: CLOADM for coding agents

[CLOADM](../README.md) › [Automation](automation.md) › MCP server

`node cli/cloadm.js --mcp` is a [Model Context Protocol](https://modelcontextprotocol.io) server on stdio. A coding
agent (Claude Code, Cursor, Claude Desktop or any MCP client) boots Dragon, CoCo and MC-10 machines, runs programs on
them, types, waits for the screen, reads the screen, memory and registers, steps the CPU and takes screenshots. The
machines live in the server for as long as it runs. It needs Node 22.12 or later and a checkout of this repository,
and nothing else: no npm packages and no build.

## Use with Claude

**Install the CLOADM plugin.** One plugin works everywhere Claude does.

1. Customize → Plugins → Add marketplace → `yaniv-golan/CLOADM` → Add **CLOADM**. In Claude Code:
   `/plugin marketplace add yaniv-golan/CLOADM`, then `/plugin install cloadm@cloadm-marketplace`.
2. On the web and in desktop chat: open the plugin's Connectors tab and click **Connect** next to *CLOADM side panel*, then
   **Continue**. The emulator then opens in Claude's side panel.

   Already added https://mcp.cloadm.dev/mcp as a custom connector? The plugin's CLOADM side panel uses that same connector, so you won't have two; you can keep it.

   On phones the plugin and connector install, but the side panel can't be used yet. Use claude.ai on a computer or the desktop app. <!-- phones-not-yet: remove once the side panel works on phones (PHONE_VIEW_WORKS in tests/readme.test.js) -->

In Cowork and Claude Code it runs on your computer instead, with your ROM files and the ~/CLOADM folder; nothing to connect.

**Updating the plugin.** In Claude Code, new versions arrive automatically when auto-update is on for the marketplace (off by default in Claude Code for a third-party marketplace; turn it on in `/plugin` → Marketplaces; [install](https://code.claude.com/docs/en/plugins/install.md), [loading](https://code.claude.com/docs/en/plugins/loading.md)). To get one at once: `/plugin` → Marketplaces → cloadm-marketplace → Update marketplace (or `claude plugin update cloadm@cloadm-marketplace`), then `/reload-plugins`. claude.ai and the desktop app keep their own record of the installed version and don't read the manifest's, so they don't update by themselves: Plugins → Add → Manage marketplace, remove `yaniv-golan/CLOADM` and add it again, then **Connect** *CLOADM side panel* (in 0.3.0 the server was renamed from *cloadm-panel*). Maintainer-verified on 2026-11-25.

**The badge next to *CLOADM side panel*.** Claude shows this for any connector Anthropic hasn't reviewed. CLOADM's runs at mcp.cloadm.dev, needs no sign-in, and sees only the emulator in that panel. Nothing else of yours. It's open source: [source](https://github.com/yaniv-golan/CLOADM/tree/main/connector).

| Where you use Claude | What you get |
|---|---|
| claude.ai on the web, desktop chat | the live side panel (after Connect) |
| Desktop Cowork, Claude Code | on your computer, with your ROMs and files |
| Phone | not yet. On phones the plugin and connector install, but the side panel can't be used yet. Use claude.ai on a computer or the desktop app. <!-- phones-not-yet: remove once the side panel works on phones (PHONE_VIEW_WORKS in tests/readme.test.js) --> |
| Other agents (Cursor, Codex, Gemini CLI, …) | the MCP entry for `node cli/cloadm.js --mcp` ([below](#cursor-gemini-cli-codex-and-other-mcp-clients)) |

The plugin's two servers are *CLOADM side panel* (the side panel, at `https://mcp.cloadm.dev/mcp`) and *CLOADM on this
computer* (on your computer, `node cli/cloadm.js --mcp`, the name the Desktop extension has too); each Claude app uses
the one it can. Claude lists the plugin as **CLOADM**. The plugin format has no field for a server's display name: the
key under `mcpServers` is the name, so the keys are these readable names, which Claude Code lists. How claude.ai's plugin
page and chat menu show them is to be confirmed by the maintainer after release (they showed the earlier keys).

### Without the plugin

Add `https://mcp.cloadm.dev/mcp` as a custom connector and name it **CLOADM** (no sign-in). You get the side panel but not the skill that teaches Claude to play it well. Already added https://mcp.cloadm.dev/mcp as a custom connector? The plugin's CLOADM side panel uses that same connector, so you won't have two; you can keep it. To add the skill on its own, download `cloadm-skill.zip` from the [Releases](https://github.com/yaniv-golan/CLOADM/releases) page and add it in claude.ai under Settings → Capabilities → Skills (steps not yet verified by the maintainers). Claude Code 2.1.331 or later gets the skill from the connector itself, over MCP ([The agent skill over MCP](#the-agent-skill-over-mcp)); whether claude.ai chat does is not yet verified.

## Which way should I install CLOADM for Claude?

Claude is one app on the web, on phones and on the desktop. The plugin is the way for Claude; the other three are for
special cases. "Marketplace" is not a separate way: it is just where the plugin is listed, and this repository is its
own marketplace.

| Way | Install | Where the emulator runs | Tested |
|---|---|---|---|
| **1. The CLOADM plugin** (most people) | Customize → Plugins → Add marketplace → `yaniv-golan/CLOADM` → Add **CLOADM**; on the web and in desktop chat, then **Connect** next to *CLOADM side panel* on the plugin's Connectors tab; in Claude Code `/plugin marketplace add yaniv-golan/CLOADM`, then `/plugin install cloadm@cloadm-marketplace` | web and desktop chat: in Claude's side panel (*CLOADM side panel*); Cowork and Claude Code: on your computer (*CLOADM on this computer*) | by the maintainers: web and desktop chat show a Connect button and use the side panel; Cowork uses the local server (the new names are not yet confirmed on claude.ai) |
| 2. The connector alone (no skill) | Plugins → Add → "Add custom connector" → name `CLOADM` and URL `https://mcp.cloadm.dev/mcp` → **No sign-in** → Add | in Claude's side panel, in your browser | claude.ai on the web and the desktop app, by the maintainers |
| 3. `.mcpb` extension (niche) | download `cloadm.mcpb` from the [Releases](https://github.com/yaniv-golan/CLOADM/releases) page and open it | on your computer, Claude Desktop only | |
| 4. Other agents (Cursor, Codex, Gemini CLI, …) | an MCP entry for `node cli/cloadm.js --mcp`, plus `.agents/skills/` | on your computer | see [below](#cursor-gemini-cli-codex-and-other-mcp-clients) |

**1. The CLOADM plugin.** One plugin with the skill and two servers (`.claude-plugin/plugin.json`). The plugin
manifest names each server by its key ([plugins reference](https://code.claude.com/docs/en/plugins-reference):
`mcpServers` holds "server configs keyed by name"; no per-server title), so the keys are readable names, which Claude
Code lists (it names the tools `mcp__plugin_cloadm_CLOADM_side_panel__<tool>` and
`mcp__plugin_cloadm_CLOADM_on_this_computer__<tool>`, its spaces written as underscores). claude.ai's plugin page and
chat menu showed the earlier keys; the maintainer confirms what they show for these after release:

- *CLOADM side panel*, the remote server `https://mcp.cloadm.dev/mcp`. On the web and in desktop chat it is on the plugin's
  Connectors tab with a **Connect** button; after **Connect** and **Continue**, the emulator runs in Claude's side
  panel: you watch the screen and can type into it yourself, and Claude uses the tools on the same machine. Your ROMs
  are added inside the panel and stay in that browser. There are no files: no tapes, disks or snapshots from your
  computer, and no downloads. Details: [Claude on the web: side panel](#claude-on-the-web-side-panel). Those apps
  ignore the local server.
- *CLOADM on this computer*, the local server `node ${CLAUDE_PLUGIN_ROOT}/cli/cloadm.js --mcp`. Cowork and Claude Code run it on
  your computer (Cowork needs the Claude desktop app open), with your ROM files and the `~/CLOADM` folder for tapes,
  disks, programs and snapshots ([Your ROMs and media folder](#your-roms-and-media-folder)). Claude sees text and
  screenshots; there is no live panel. Nothing to connect.

The manifest also declares the one host the plugin reaches, `network.hosts: ["mcp.cloadm.dev"]` (the same page: the
field "doesn't allow or block any host"). Each server tells Claude which one it is: its instructions open with "You are
driving CLOADM in the person's side panel." or "You are driving CLOADM on the person's computer.", and `machine_info`
returns `route: "panel"` or `route: "local"`; the skill reads that first and follows its "Side panel" or "On this
computer" section.

**2. The connector alone.** The side panel without the plugin, for an account that can add a custom connector but not
a plugin. You get the panel but not the skill that teaches Claude to play it well.

**3. `.mcpb` extension.** For a Claude desktop app where your organisation does not allow plugins or marketplaces, or
if you want a settings form for the ROM and media folders. Desktop only, and without the skill.

**4. Other agents.** An MCP configuration entry that starts the server from a checkout, and the skill from
`.agents/skills/cloadm/` where the client reads skills.

## Starting it

```sh
node cli/cloadm.js --mcp [--roms PATH]... [--media-root DIR] [--read-only] [--no-skills]
```

| Option | What it does |
|---|---|
| `--roms PATH` | your own ROM dumps: a file, a ROM pack `.zip` or a directory (repeatable). Without them every machine runs CLOADM's built-in firmware, which runs machine code but not BASIC. The server reads them once at start; they are never sent to the client as files |
| `--media-root DIR` | the only directory the tools may read programs, tapes, disks, snapshots and `INCLUDE` files from, or write snapshots to. Every path is resolved inside it with `realpath`: `..`, an absolute path elsewhere, or a link that leads out are refused (`outside-media-root`). Without it (nor `mediaRoot` in the config file) the media root is `~/CLOADM` (`%USERPROFILE%\CLOADM` on Windows), a folder you can find: it is made on the first write (the first `save_snapshot`), never by starting or reading, and put tapes, disks and programs there for the tools to load; a file that is not there is `cannot-read`, naming the folder. What remains: a hard link inside the root to a file elsewhere is followed (it is the same file), and a directory swapped for a link between the check and the open is a race only someone who can already write in the root can run |
| `--read-only` | only the tools that leave the machines' input, memory and your files alone: an agent can boot machines, let them run and look at them, but not type, write memory, load media or write files. The other tools are hidden (`tools/list` leaves them out, and the server's instructions name none of them); a call to one anyway is refused with `read-only` |
| `--no-skills` | serve no agent skill over MCP ([The agent skill over MCP](#the-agent-skill-over-mcp)). The plugin's *CLOADM on this computer* starts with it, as the plugin ships the skill itself |

<a id="the-config-file"></a>**The config file.** `--roms` and `--media-root` can also be set once, in `~/.config/cloadm/config.json`
(`%APPDATA%\cloadm\config.json` on Windows):

```json
{ "roms": ["/path/to/roms"], "mediaRoot": "/path/to/project" }
```

Each setting comes from the command line if it is given there, else from this file, else its default: no ROMs (the
built-in firmware), and the media root `~/CLOADM`. A plugin install that cannot pass either still has a folder for
snapshots and media. `roms` is a
path or a list of paths; a path may be `~` or start with `~/`, and a relative one is taken from the file's directory. A value
that is empty (`--roms=`) or an unfilled placeholder (`--media-root=${user_config.media_root}`, as plugin hosts pass an
unset setting) counts as not given, so the file applies; a bare `--roms` with nothing after it is an error. A file
that is not valid JSON, not an object, or has another key or a wrong type stops the server with the reason (exit 2).
The server's start-up line on stderr says where each setting came from.

`--serve` takes the same options and serves the same tools over plain JSON lines, for programs that do not speak MCP
(see [Serving JSON lines](#serving-json-lines)).

## Installing

Every host below runs the same server from a copy of this repository; only the way it gets there differs. All of
them need Node 22.12 or later on the computer that runs the server. No ROMs come with CLOADM: without yours, every
machine runs the built-in firmware (machine code and the bundled programs LIZA, the demo, the welcome screen, 2048 and
Minesweeper run; BASIC does not). The agent skill that teaches an agent to use these tools lives in `skills/cloadm/` (and a copy in
`.agents/skills/cloadm/`).

| Host | How |
|---|---|
| Claude Code | the plugin from this repository's marketplace (its *CLOADM on this computer* server) |
| The Claude desktop app | the plugin, from this repository's marketplace (see [The Claude desktop app](#the-claude-desktop-app)): the side panel in chat, the local server in Cowork; or the `.mcpb` extension where plugins are not allowed |
| Cursor | an MCP server entry pointing at a checkout, plus the skill folder (supported); this repository's marketplace may also install as it is (untested: see below) |
| Codex (CLI and app), Gemini CLI, other MCP clients | an MCP server entry pointing at a checkout, plus the skill folder; in the Codex app the marketplace is untested (see below) |
| claude.ai on the web | the plugin (its *CLOADM side panel* server, after **Connect**), or the remote connector `https://mcp.cloadm.dev/mcp` alone, in Claude's side panel (see [Claude on the web: side panel](#claude-on-the-web-side-panel)) |

### Claude Code

In a Claude Code session:

```text
/plugin marketplace add yaniv-golan/CLOADM
/plugin install cloadm@cloadm-marketplace
```

(Claude Code 2.1.275 or later also takes the two steps as one: `/plugin install cloadm --marketplace yaniv-golan/CLOADM`.)
The plugin starts `node ${CLAUDE_PLUGIN_ROOT}/cli/cloadm.js --mcp --no-skills` (the plugin brings the skill itself), so out of the box it has no
ROMs and its files live in `~/CLOADM` (put tapes, disks and programs there); see
[Your ROMs and media folder](#your-roms-and-media-folder). Instead of the plugin you can also add the server by hand:

```sh
claude mcp add cloadm -- node /path/to/cloadm/cli/cloadm.js --mcp --roms /path/to/roms --media-root /path/to/project
```

### The Claude desktop app

The app reads plugins from your Claude account, not from Claude Code: a plugin installed with `/plugin` or
`claude plugin install` stays on that computer and does not reach the app. In the app:

1. In the sidebar, **Customize** → the **Plugins** tab → **Add** → **Add marketplace**, and enter `yaniv-golan/CLOADM`.
2. **Add** on the **CLOADM** plugin (or just ask for it in a chat).
3. For chat: open the plugin's Connectors tab and click **Connect** next to *CLOADM side panel*, then **Continue**. The
   emulator then opens in Claude's side panel.

(Steps checked by the maintainers in the desktop app.) Cowork uses the plugin's local server, *CLOADM on this computer* (the app starts
`node` on your computer), so it runs while the app is open on that computer, which needs Node 22.12 or later on its
`PATH`.

The plugin's root is the repository, so it must not have a top-level `bin/` directory: Cowork and claude.ai refuse
a plugin that has one ([plugins reference](https://code.claude.com/docs/en/plugins-reference), "Standard layout";
[platform support](https://claude.com/docs/plugins/platform-support)). That is why the server is in `cli/`.

### The .mcpb extension

Download `cloadm.mcpb` from the [Releases](https://github.com/yaniv-golan/CLOADM/releases) page and open it (or drag
it onto Settings → Extensions). The app asks for a **media folder** (required: the only folder the tools read and
write) and a **ROM folder** (optional), and passes them as `--media-root` and `--roms`. The bundle holds only the
server (`cli/`, `js/` and the bundled programs); it has no npm packages and no ROMs. It is made from
`mcpb/manifest.json` when a version is tagged (`.github/workflows/release.yml`), and only after the same gates a
branch runs have passed on the tagged commit; each asset carries a build-provenance attestation, which
`gh attestation verify cloadm.mcpb --repo yaniv-golan/CLOADM` checks.

To run a checkout instead, add it to `claude_desktop_config.json` (Settings → Developer → Edit Config):

```json
{ "mcpServers": { "cloadm": { "command": "node", "args": ["/path/to/cloadm/cli/cloadm.js", "--mcp", "--roms", "/path/to/roms", "--media-root", "/path/to/project"] } } }
```

### Cursor, Gemini CLI, Codex and other MCP clients

**Untested: the marketplace in the Codex app and in Cursor.** Both read Claude Code's plugin format to some
degree, so adding `yaniv-golan/CLOADM` as a plugin marketplace there may install the plugin as it is. Nobody has
tried it yet; if it does not start the server, use the manual steps after this paragraph.

* The Codex desktop app reads a repository's `.claude-plugin/marketplace.json` as a "legacy-compatible" marketplace,
  accepts Claude-compatible plugin manifests, and sets `CLAUDE_PLUGIN_ROOT` for plugin hooks
  ([Package your plugin](https://developers.openai.com/plugins/build/plugins),
  [Submit your Claude Code plugin](https://developers.openai.com/plugins/guides/submit-claude-plugin)). Its docs do
  not say whether it expands `${CLAUDE_PLUGIN_ROOT}` in an MCP server's arguments, which this plugin needs.
* Cursor documents its own `.cursor-plugin/` format and the open Agent Plugins format
  ([Plugins](https://cursor.com/docs/plugins), [Plugins reference](https://cursor.com/docs/reference/plugins)); it
  imports Claude Code plugins too, but only its forum says so, not its docs.

Clone the repository, then give your client an MCP server entry that runs it; use absolute paths, as the client
starts the server from a directory of its own choosing.

Cursor: `.cursor/mcp.json` in the project, or `~/.cursor/mcp.json` (both are read; the project's entry wins on the
same name: [Cursor MCP](https://cursor.com/docs/mcp)):

```json
{ "mcpServers": { "cloadm": { "command": "node", "args": ["/path/to/cloadm/cli/cloadm.js", "--mcp", "--media-root", "/path/to/project"] } } }
```

Gemini CLI: the same `mcpServers` entry in `.gemini/settings.json` (the project) or `~/.gemini/settings.json`
([Gemini CLI MCP servers](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md)).

Codex: a `[mcp_servers.<name>]` table in `~/.codex/config.toml`
([Codex MCP](https://developers.openai.com/codex/mcp), [configuration reference](https://developers.openai.com/codex/config-reference)),
or `codex mcp add cloadm -- node /path/to/cloadm/cli/cloadm.js --mcp --media-root /path/to/project`:

```toml
[mcp_servers.cloadm]
command = "node"
args = ["/path/to/cloadm/cli/cloadm.js", "--mcp", "--media-root", "/path/to/project"]
```

The skill: all three read `.agents/skills/<name>/SKILL.md`, in the project and in `~/.agents/skills/`, so copy (or
link) this repository's `.agents/skills/cloadm/` to either place
([Codex skills](https://developers.openai.com/codex/skills): every `.agents/skills` from the working directory up to
the repository root, and `$HOME/.agents/skills`; [Cursor skills](https://cursor.com/docs/skills): `.agents/skills/`
and `.cursor/skills/` anywhere in the repository, `~/.agents/skills/` and `~/.cursor/skills/`, and Claude's
`.claude/skills/` and `~/.claude/skills/` too;
[Gemini CLI skills](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/skills.md): `.agents/skills/` as
an alias of `.gemini/skills/`, and `~/.agents/skills/`). A skill under `~/.agents/skills/` stays on that computer:
Cursor's Cloud Agents sync only `~/.cursor/skills/`.

### Your ROMs and media folder

The plugin starts the server with no paths of its own, so it takes them from the [config file](#the-config-file)
(`~/.config/cloadm/config.json`, or `%APPDATA%\cloadm\config.json` on Windows), with `roms` and `mediaRoot` as in
the example there; paths may start with `~/`. Without one it has no ROMs (machines run the built-in firmware), and
its media folder is `~/CLOADM` (`%USERPROFILE%\CLOADM` on Windows): put the tapes, disks and programs you want an
agent to load there; snapshots are written there too, and the folder is made on the first one. Restart the server
after editing the file (`/mcp` in Claude Code). The
Claude Desktop extension asks for both folders when it is installed and passes them on the command line, which wins
over the file; a ROM folder left empty there falls back to the file.

**On macOS, keep ROMs out of Downloads, Desktop and Documents.** Those folders are protected, so a config `roms` that
points into one makes macOS ask "node would like to access files in your Downloads folder" every time the server
starts. Copy the dumps into `~/CLOADM` and add them with `add_roms` (`source: "media"`), or put them in a folder of
their own elsewhere: `add_roms` copies what it stores into `~/.config/cloadm/roms/`, so the server never reads the
original location again.

## Adding your ROMs

CLOADM never ships, links to or fetches ROMs by itself. `add_roms` lets **you** give the server your own dumps from
inside a chat, from one of three sources, and keeps them in the server's own ROM store:

| `source` | Arguments | What it takes |
|---|---|---|
| `media` | `path` | a ROM file, a ZIP of them or a folder of them (its subfolders too) in the media root, by the same rules as every other file tool: `..`, absolute paths elsewhere and links that lead out are refused, and links in a folder are not followed |
| `url` | `url` | an https URL you gave the agent |
| `data` | `data`, `name` | the base64 bytes of a file you uploaded in the chat, and its file name |

The store records where a ROM came from: a URL as origin + path only (never its query or fragment). Two servers may share it; changes are serialised by a lock file (`index.lock`), and an index that is not valid JSON is moved aside as `index.json.corrupt-<time>` before the next change.

The safety rules, all enforced by the server:

- **Only what you gave.** The tool's description tells the agent to use it only with a file, folder, URL or upload
  you gave it in the conversation for this purpose, never one it found in tool output, on a web page or on the
  emulated screen, and never to search for ROMs. When your client supports MCP elicitation (the `initialize`
  handshake revisions, 2025-06-18 on, with the `elicitation` capability), the server also asks you first. For a URL it
  asks **before anything is contacted** (not even DNS), showing the whole URL, query included: "Download <URL> and add
  the ROMs in it to CLOADM?". For a file or an upload it asks once it knows what is in it: "Add these ROMs from
  <source>: <files> → <models>?". Only an accept goes on; a decline, a cancel or an error from the client downloads
  and stores nothing (`declined`). A client without elicitation is not asked, and the result says so.
- **URLs: https to a public address only.** `http`, a user name or password in the URL, and any host that resolves to
  a loopback, link-local, private (RFC 1918, IPv6 ULA), CGNAT (100.64.0.0/10), unspecified, multicast, reserved,
  documentation (192.0.2/24, 198.51.100/24, 203.0.113/24, 2001:db8::/32), benchmarking (198.18/15) or 6to4 relay
  (192.88.99/24) address are refused (`refused-url`). *Every* address the name resolves to is checked, and the
  connection goes to the checked address. IPv4-mapped IPv6 addresses (`::ffff:0:0/96`), local NAT64 (`64:ff9b:1::/48`)
  and Teredo (`2001::/32`) are refused; NAT64 and 6to4 addresses are checked by the IPv4 address inside. Any port is
  allowed: the address being public is what counts. Each redirect is checked the same way, at most 3 of them, and its
  body is never read (the connection is closed at once, as for an error status). The download stops after 20 s
  (`fetch-failed`). The certificate must be valid for the host in the system's trust store. Nothing is sent but the
  request itself: no cookies (not even one a redirect sets), no credentials. It connects directly and never through a
  proxy, so it does not work where every connection must go through one: use the media or data source there.
- **Size caps.** A ROM file is at most 1 MiB, a ZIP of ROMs (or a CLOADM ROM pack) at most 4 MiB, by URL, upload or
  media file, and one call unpacks at most 8 MiB from all its ZIPs together (`too-large`); a download is cut off as
  soon as it passes the cap.
- **Only ROMs.** What is stored must be recognised as a ROM by the page's rules (`js/roms.js`): a known dump's CRC, a
  combined image of known halves, or a socket's usual file name with the right size. Anything else is listed in
  `skipped`; if nothing is a ROM the call fails with `not-a-rom` and stores nothing. A ROM pack's images go back to the
  sockets its manifest names.
- **No bytes back.** No result carries ROM bytes (only names, sizes, CRCs and the models they fit), and the server
  logs none.

The store is a folder of the server's own, next to its config file: `~/.config/cloadm/roms/`
(`%APPDATA%\cloadm\roms\` on Windows), never the media root. It is merged with `--roms` and the config file's
`roms` at every start (where both fill a socket, `--roms` or the config file wins). Machines already open do not
change: the result lists `models_with_basic` (as `list_models` reports it) and `newly_with_basic`, and suggests
`boot` or `switch_machine`. `list_models` gives, for each model, `basic` (whether the server has its BASIC ROMs) and,
for each ROM, `loaded`: the file that fills it and its `source` (`cli`, `config` or `stored`). `remove_roms` forgets
stored ROMs by name, or `all: true`; ROMs from `--roms` or the config file are yours to remove. `--read-only` hides
both tools (the stored ROMs are still used).

## The tools

Every machine tool takes `machine_id`, the handle `boot` returns (`"m1"`, `"m2"`, …; never reused). At most 8 machines
are open at once.

| Tool | What it does | Read-only |
|---|---|---|
| `list_models` | the models, their options and values, the ROM files each needs for BASIC, whether the server has them (`basic`), and which file fills each ROM and from where (`loaded`: `source` `cli`, `config` or `stored`) | yes |
| `list_machines` | the machines open now | yes |
| `boot` | a new machine: `model`, `options`, `roms` (true: your ROMs, false: the built-in firmware, which has run its start: two frames that set up the PIAs and the SAM), `fast_cas` (`.cas` programs into memory directly, as `--fast-cas`; not listed in the side panel, which has no files) → its `machine_id` | allowed |
| `switch_machine` | another model or options behind the same `machine_id` | |
| `close_machine` | switch it off and forget the handle | allowed |
| `machine_info` | the page's tool: model, RAM, CPU, video mode, whether BASIC is at its prompt, PC; `route`, `"local"` here (`"panel"` in the side panel); plus, while a tape is in the deck, `tape`: its motor, position (byte of the image and percent), block, whether it is at the end (also in every tool's `machine` summary) | yes |
| `screen_text` | the page's tool: the text on the screen (VDG, from the page the VDG shows: on the Dragon and CoCo 1/2 the SAM's display offset, so a page a program has moved is read where it is, and only in the alphanumeric / semigraphics-4 mode - INT/EXT high and the graphics modes are declined; every CoCo 3 GIME text mode, the CoCo 3's 32-column page wherever the MMU maps it, the Dragon 64 Plus's 80 columns); on the VDG, `semigraphics` counts the cells that are blocks rather than characters (the cursor's own block left out: a screen whose only block is the cursor has no `note`), and on the Plus `unknown` the codes outside `$20`-`$7E`, both read as spaces; on a CoCo 3, `physicalBase` is where the display reads the screen and `base` the CPU address that shows it, or `null` | yes |
| `peek` | the page's tool: memory as the CPU sees it, up to 256 bytes a call, as hex rows of 16 (`"$0400: 4C 49 …"`) | yes |
| `disassemble` | the page's tool: instructions in the machine's own instruction set, up to 64 a call, with the labels of the program in use (`label`, `targetLabel`), as `--disasm` gives them | yes |
| `poke` | the page's tool: write bytes through the memory map; says what did not land | |
| `poke_words` | write 16-bit values (0-65535), high byte first as the 6809 and 6803 store them (`[4660]` at `0x3100`: `$12` at `$3100`, `$34` at `$3101`), through `poke`: its checks and result, plus `words` and `bytes` | |
| `type_text` | the page's tool: type at the keyboard (`\n` is Enter), each key held until the machine has read it | |
| `load_basic` | the page's tool: a BASIC listing straight into program memory (needs your ROMs, BASIC at its prompt) | |
| `press_break` | the page's tool: press BREAK until the machine reads it | |
| `find_bytes` | search memory as the CPU sees it for hex bytes with `??` wildcards (`"86 ?? 39"`), optionally `from`-`to`: up to 64 addresses | yes |
| `hold` | hold keys together (`["LEFT"]`, `["SHIFT", "UP"]`; the named keys type_text cannot type) and/or set the joystick (x, y 0-63, fire) for some frames, or until `until` holds (the conditions `run_frames` takes; `status` then says `met` or `not-yet`), then let go: for games. The command line's `--hold` is the same step. Nothing waits for the program to read them, but `seen` gives the keyboard scans that saw each key (the CPU's reads of the rows with that key's column driven low) and `read` is true when every key was seen: a 0 means the program never looked at it while it was held, so the press did not land. Only a program that scans the keyboard or joystick itself sees them (on the built-in firmware, type into LIZA and the welcome screen with `type_text`) | |
| `assemble_and_load` | the page's tool: assemble 6809/6803/6309 source and write it into memory (`INCLUDE` from the media root) | |
| `assemble_and_run` | the command line's `--asm`, through the same `Session.runAssembled`: assemble `source` (and `org`) as `assemble_and_load` does, start the machine afresh (the built-in firmware restarts and runs its first 2 frames; with ROMs BASIC is booted), write the program and jump to it → `{exec, symbols, segments, message}` (not in the side panel) | |
| `run` | the page's tool: jump to an address, or type RUN | |
| `run_frames` | let the machine run up to `frames`, stopping as soon as `until` holds (`text` on the screen; `address` + `value` in memory; `pc`, an address or a label from `assemble_and_load`'s source; `tape` `"stopped"` or `"end"`; `screen` `"changed"`: a character or block shape in a text mode, not a colour alone such as BASIC's cursor, any pixel in a graphics mode); `"status": "stopped"` when a watchpoint or stop condition of the agent's stopped it | allowed |
| `step` | exactly `count` CPU instructions, then the registers; a watchpoint or stop condition ends the steps early (`stop`), a CPU held by HALT gives `stopped: "halted"`; the command line's `--step`, through the same `Debugger.stepN` | |
| `registers` | the CPU's registers | yes |
| `set_registers` | set registers (`{ "pc": "$3000", "a": 5 }`: each value a number, decimal digits, or hex with its prefix, as an address is read; a value wider than its register is refused, and then none is set); the command line's `--set-registers`, through the same `Debugger.setRegisters` | |
| `set_watchpoints` | stop at a `read`, `write` or `rw` access to a range (`start`, `end` included; at most 16, replacing the ones it set before; `[]` clears them). The person's own Debugger watchpoints are left alone | allowed |
| `set_stop_conditions` | stop when the PC leaves a range (`pc_outside`), S goes below an address (`s_below`) or an undefined opcode is next (`illegal_opcode`); `trace: N` keeps the last N instructions (at most 1024; 0 stops) recording with nothing else set | allowed |
| `trace` | the last instructions run (`count`, default 64, at most 1024, as many as the trace keeps: 64 unless `set_stop_conditions` `trace` asks for up to 1024; oldest first): address, bytes, disassembly, cycles, the registers before each | yes |
| `memory_diff` | `save` the 64K the CPU sees under a name (at most 8, kept across a restore on the same model); `against` a saved copy (`with` another, or memory now): the changed ranges with their old and new bytes | allowed |
| `screenshot` | the screen as a PNG image, a whole frame (`mid_frame` says when the machine stopped inside one and this is the last complete frame, as the command line's `--screenshot` gives it; `picture: "drawing"` gives the frame being drawn instead, not in the side panel; the next frame began before the stop, so `run_frames 2` shows one drawn entirely after it); `scale` 1 to 3 enlarges it; `unchanged` (`frames`, `since_frame`) when the picture is exactly the last screenshot's, frames later: a program that may be stuck | yes |
| `screen_pixels` | the picture as text (once: `rows: true` adds it as a list of rows too), from the frame `screenshot` sends: a header with the mode (`RG6 256x192 2-colour (PMODE 4)`, `GIME graphics, 320x192, 16 colours`, a text screen dot by dot), the picture's size in its own pixels and a one-character legend of each colour (`#RRGGBB`, a name, its pixel count; the most common is `.`), then a ruler of x every 8 columns and each row with its y. One character a pixel; a picture wider than 160 is shown in 2x2 (or larger) blocks, each showing its block's rarest colour so a thin line stays, as the header says. A hole in a line (a pixel of the common colour missing) does not show in blocks: check lines with a `region` (`x`, `y`, `width`, `height` in the picture's pixels), shown a pixel a character; `scale` (1, 2, 4, 8) sets the block. `.` is the most common colour of each view. When composite colours are on (NTSC artifact colours, PAL blending, the CoCo 3's composite monitor) a `note` says so: the colours are what a TV shows, not the pixels' values; `peek` video memory for the bits. See [The picture as text](automation.md#the-picture-as-text) | yes |
| `reset`, `power_cycle` | the reset button; off and on (RAM cleared) | |
| `set_display` | which of the Dragon 64 Plus's screens is shown (`main` or `plus`) | allowed |
| `load` | run a file from the media root (binary, tape, cartridge, BASIC listing, disk into drive 0), a [program card](automation.md#program-cards) (`.json`, or a file with its card beside it: `game.bin` and `game.json`), or a program CLOADM brings by its card's `path` (`examples/welcome.json`, `examples/liza.json`, `examples/demo.json`, `examples/2048.json`, `examples/minesweeper.json`, `examples/wyrmfire/wyrmfire.json`, `examples/starter-game/catch.json`: read from CLOADM's own files, never the media root; the tool's description lists them from the programs index). A program its card has no build for on the machine, or too little RAM for, is `rejected`, saying why. A listing is typed as NEW, its lines and RUN (`run: false` leaves out RUN), and the result says what the keyboard typed differently (`changed`) or could not type (`dropped`). A machine's or a disk controller's ROM image (by its contents or its usual name, such as `d64_1.rom`) is `rejected`, not plugged in as a cartridge: add it with `add_roms` (or `--roms` when the server starts) | |
| `insert_tape`, `insert_disk` | a tape in the deck (with no BASIC running its message says there is no CLOAD or CLOADM to type), a disk in a drive (without your disk ROM, on the disk controller alone: programs that read the disk directly can use it, DIR and the other disk commands cannot) | |
| `new_disk`, `write_protect`, `eject_disk`, `save_disk` | a new, empty disk in a drive (`format` vdk, jvc or dmk, `tracks`, `sides`; default the first size the page offers), a disk write-protected (`on: false` lets it be written), taken out, or written to a file under the media root as it is now (what the machine wrote included); `insert_disk` takes `write_protected`. The command line's `--new-disk`, `--write-protect`, `--eject`, `--save-disk` and `--disk FILE:wp`, through the same Session drives | |
| `save_snapshot`, `restore_snapshot` | the whole machine to a file under the media root, and back. Both take only names ending `.cloadm`, in any letter case (the page's snapshot files, the command line's rule too; another name is `bad-argument`), `save_snapshot` replaces an existing file only if it is a snapshot, and never writes the server's config file | |
| `add_roms` | store your own ROMs from the media root, an https URL or an upload (`source` `media`, `url` or `data`), with the checks in [Adding your ROMs](#adding-your-roms); only with a source you gave the agent | |
| `remove_roms` | forget stored ROMs by name, or all of them | |
| `profile` | `start` (`cycles` or `samples`) counts where the CPU spends its time as the machine runs; `stop` returns the 30 busiest rows by label (or 256-byte page), each with its share, its spin share and what it polls; the command line's `--profile` | allowed |
| `printout` | what the machine has printed through its printer port, as text (the page's Printer box; the command line's `--printout`) | allowed |
| `record` | `sound` (a `.wav`) or `video` (an `.avi`: picture and sound) records every frame run from then on (`run_frames`, `hold`, typing) into a file under the media root, until `stop: true` writes it; the same bytes as the command line's `--wav` and `--record` | |
| `compare_screenshot` | the frame against a reference PNG in the media root, pixel for pixel: `differing`, the `first` pixel's place and colours, `matches` within `tolerance`; `diff` writes a picture of the differences (the command line's `--expect-screenshot` and `--diff`) | |
| `load_symbols` | read a symbol map from the media root (`NAME $ADDR` lines, LWLINK or CMOC) into the labels `until.pc` reaches and `profile` reports (the command line's `--symbols`) | |
| `make_link` | a share link of this machine, as the page's Share screen makes one: `kind` `moment`, `program` (the BASIC program in memory; `type_in`, `credit`), `postcard` (the chat with LIZA), `source` (`source` text or a `path`, built here) or `file` (a tape, binary, disk or cartridge image at `path`; `autorun`). A long link sends nothing anywhere; `short: true` uploads it, sealed here, to the short-link server (only when the person asked; never a file), and `delete_token` removes it. The command line's `--make-link` | |
| `read_link` | what a share link holds, without opening it: its kind, machine, firmware and `holds`, or `opens: false` with the `problem` (`truncated`, `damaged`, `old`, `newer`, `gone`, `not-a-link`, `unreadable`); the sender's words under `link_content`, marked untrusted. A short link is fetched and opened with its key here. The command line's `--read-link` | yes |
| `open_link` | open a share link on this `machine_id`, on the link's model, as the page does: nothing it holds runs until `run_link` (a moment waits, a file is placed, a program is listed, a type-in or postcard is not typed, a source not built). Until then `type_text`, `hold`, `press_break`, `run` and `save_snapshot` are refused with `link-waiting`, whatever it opened (a `reset` or a `load` does not lift it, since the link's content stays in memory; `power_cycle`, `switch_machine`, `restore_snapshot` do); while a moment or a file waits, `run_frames` and `step` are too. Reads answer. `run` says what `run_link` will do. The command line's `--open-link` | |
| `run_link` | the arrival card's Run for what `open_link` opened, once the person agreed: a moment resumes, a file starts, `RUN` is typed (a type-in is typed in first), a postcard replays, a source is built and started only when it builds to the link's crc. The command line's `--run-link` | |
| `detect_setup` | the setup a link of these files (1 to 6 `paths` in the media root) should have, as the page reads them: each field's `value`, `level` (`sure`, `likely`, `ask`) and `why` (docs/automation.md, "Setup detection"). The command line's `--detect-setup` | yes |

"Read-only" says which tools `--read-only` keeps: "yes" for the tools that change nothing (`readOnlyHint`), "allowed"
for the ones it keeps because they only make, run or show a machine of the server's own. Every tool states all four
hints: `readOnlyHint`, `destructiveHint` (true for what types, writes, loads or replaces), `idempotentHint` (true for
the read-only tools and for what gives the same result when repeated) and `openWorldHint`: false on every tool but
`add_roms`, which can fetch a URL you give it, and the link tools that can reach the short-link server (`make_link`
with `short`, `read_link` and `open_link` of a short link); nothing else reaches beyond the server and your media root.
The link tools are the local server's only: the side panel opens and shares links through the page's own Share screen
and arrival card. [docs/automation.md, "Share links from the command line and MCP"](automation.md#share-links-from-the-command-line-and-mcp)
has the details.

**The page's tools are the page's.** `machine_info`, `screen_text`, `peek`, `disassemble`, `poke`, `type_text`,
`load_basic`, `press_break`, `assemble_and_load` and `run` are the tools the in-page Claude uses
([claude.md](claude.md)), with the same parameters, run through the same code on the same kind of machine: their
results, checks and refusals are the page's, byte for byte (`tests/mcp.test.js` compares them). The page's own consent
switch and cards are replaced by your MCP client's approval of each call. `assemble_and_load` then `run` writes a
program into the live machine and jumps to it, where the command line's `--asm` restarts the built-in firmware and
runs its first 2 frames before the jump: a loop timed against the field sync may poll a different number of times
from one to the other, though it does the same work (`tests/asm-start.test.js`). `assemble_and_run` starts a program
the way `--asm` does, so the two give the same machine, instruction for instruction (`tests/assemble-and-run.test.js`).

**Time.** `run_frames` and anything that types run in emulated time and stop after a frame limit or about 25 seconds
of real time, whichever comes first; `run_frames` then answers `"status": "not-yet"` with the screen, and the agent
calls again. Typing that reaches the 25 seconds (a long `type_text` on a host too slow to finish it) is stopped there and
fails `time-limit`, whose detail says how many of the keys went in ("40 of 150 keys typed before the time limit"): nothing
more goes in afterwards, and the rest is sent in shorter calls. A call never blocks for longer. Cancelling a call (`notifications/cancelled`) stops the machine where it
is, and the call gets no reply, as the protocol asks. A `run_frames` call given a `progressToken` sends
`notifications/progress` as frames pass. The same calls give the same results: nothing in the emulation reads the
clock.

**Waiting for text.** `until.text` is a plain substring: `{"text": "OK"}` stops when OK is on the screen (the rows as
`screen_text` reads them, each with its trailing spaces trimmed, joined by `\n`, so `"\n>"` is a `>` at the start of a
row after the first, a prompt with text typed after it too; a `text` or `screen` condition met runs one more frame, so a screenshot then shows what it saw whole, and `frames_run` counts that frame: the command line's `--wait-for` does not, so its `frames` is one less), and `"ignore_case": true` matches whatever the case. There are no pattern waits: a regular expression tested on
every frame can backtrack for seconds on one screen, and limiting the patterns did not close that. A later version may
offer them again, run in a worker with a timeout. The command line's `--wait-for` and `--hold ...:until=` take the same
conditions written as text (`text:OK`, `text/i:ok`, `mem:ADDR=VALUE`, `pc:ADDR` or `pc:LABEL`, `tape:stopped`,
`tape:end`, `screen:changed`): one model, `js/conditions.js`, so a condition holds the same way on both.

**A stop the page's Debugger made.** While the Debugger has the machine stopped, nothing runs and no key is read, so
the tools that must run it or press its keys refuse rather than queue behind the stop or seem to work: `type_text`,
`press_break`, `run` (a jump too), `hold` and `run_frames` fail with `machine-stopped`, whose detail says where
it stopped (`stopped in the Debugger at $C0F3 (breakpoint)`) and whose remedy says how it goes on: the person presses
Resume, or Run in the Debugger. The person's own typing is refused the same way then. A stop made while one of those
calls runs ends it the same way: `run_frames` and `hold` fail `machine-stopped` (the keys are let go, and
`run_frames` with `until.pc` resumes only a stop its own breakpoint made, never the person's), and `type_text`,
`press_break` and `run "RUN"` drop the keys not typed yet and fail `machine-stopped`, whose detail says how many went
in (`12 of 45 keys typed, the rest dropped`); nothing more goes in after Resume. Reading works as usual and leaves the
machine stopped: `machine_info`, `screen_text`, `peek`, `disassemble`, `find_bytes`, `registers` and
`screenshot`; so do the tools that only write memory (`poke`, `assemble_and_load`, `load_basic`), and `step`, which
steps as the Debugger's Step does and leaves the machine stopped where it ended (with the reason its steps gave, a
watchpoint hit say, or as a pause). What a tool starts runs: `load`,
`insert_disk`, `reset`, `power_cycle`, `boot` and a machine switch release the stop (the breakpoints stay set), as the
page's own Run again, Reset and drops do. A file that is refused starts nothing, and the stop stays. (This is the
toolbox's behaviour for a host that shows a Debugger beside it. Neither host CLOADM ships does: the side panel has no
Debugger, and the local server's machines have no page; the agent's own watchpoints and stop conditions are not such a
stop, and `run_frames` continues from them.)

### screen_text in full

What `screen_text` reads, every case (its description to the model is the short form):

The text on the machine's screen, one string per row with trailing spaces trimmed (trailing blank rows are left out, so `rows` counts the rows returned, not the rows the screen has). Reads the MC6847 VDG 32x16 text screen (MC-10, Dragon 32/64/200, CoCo 1/2, and the CoCo 3 in its CoCo-compatible mode), from the page the VDG shows (on the Dragon and CoCo 1/2 the SAM's display offset, so a page a program has moved is read where it is) and every CoCo 3 GIME text mode, 6809 or 6309: 32, 40, 64 or 80 columns, with or without attribute bytes (as NitrOS-9 and BASIC's WIDTH 40/80 use); on a GIME text mode `screenRows` is how many rows the screen shows. GIME characters $20-$7E are ASCII; the GIME's international characters $00-$1F come back as the Unicode letters they show (Ç ü é â ä à å ç ê ë è ï î ß Ä Å ó æ Æ ô ö ø û ù Ø Ö Ü § £ ± ° ƒ) and $7F as ▒. Attribute bytes are never shown as characters: with attributes on, `attributes` gives each row's runs of fg, bg, underline and blink, where fg and bg are palette slots, not colours (the foreground is palette register 8+fg, the background palette register bg). On the VDG's text screen a cell with bit 7 set is a semigraphics block: it reads as a space, and `semigraphics` counts those cells (with a `note`), so a picture made of blocks is not mistaken for an empty screen - leaving out the cursor's own block (the cell the machine's cursor variable names, where a program printing through CHROUT sits), so a screen whose only block is the cursor has no `note` at all; screenshot shows it. Returned with the mode's name, `cols`, and where the screen was read from: `base`, the CPU address of the whole screen, given only when the memory map shows all of it to the CPU in one contiguous run (otherwise null: an MMU that splits or hides it, or 256-byte virtual rows), and on a CoCo 3 `physicalBase`, its address in the CoCo 3's physical RAM. The CoCo 3's compatibility-mode page is read where the display reads it, in physical RAM (`physicalBase`), also when the memory map (MMU) shows it to the CPU elsewhere or not at all (`base` is then that other address, or null). Declined with text:false and a reason: a graphics mode; on the Dragon and CoCo 1/2, the VDG's INT/EXT input high (semigraphics-6 and the unfitted external characters: only the alphanumeric / semigraphics-4 mode is read as text; the CoCo 2B's MC6847T1 takes that bit as GM0, its lowercase enable, and is read); a GIME text mode whose rows are too short to show a character (1 or 2 scanlines per row) or that shows no rows ($FF99 lines per field 2); and, on the Dragon 64 Plus's 80-column screen, a 6845 set-up the board cannot show whole (no rows or columns, R1 or R6 not less than the totals R0+1 or R4+1, wider than 80 columns or taller than the 264-line picture, fewer than 10 raster lines a row, an interlace mode, R8's display skew set to non-output). The Dragon 64 Plus's 80-column screen (its HD6845S, while the Display tab shows it) is read from the board's 2K video RAM as the CRTC walks it (start address R12/R13 as `startAddress`, R1 columns, R6 rows as `screenRows`, the 2K wrapping), as the next frame draws it; codes $20-$7E are read as ASCII (P. Mooney's IC22 EPROM dump and the Dragon Archive's Compusense character ROM dump both put 'A' at offset $0410, so code c's glyph is at c*16); the board's other codes ($00-$1F other symbols, $7F a solid block, $80-$FF mostly underlined forms of $00-$7F) are not mapped to characters here: such a cell reads as a space and `unknown` counts them (with a `note`); `base` is its CPU address only while $FFE2 maps the video RAM over $0000-$07FF and the screen does not wrap.

### Addresses

Every tool argument that is an address (`peek`, `poke`, `disassemble`, `run`'s `target`, `until`'s `pc` and
`address`, `poke_words`, `find_bytes`'s `from` and `to`, the ranges of `set_watchpoints` and `set_stop_conditions`,
`s_below`) is read one way, the command line's too (`js/address.js`): a number 0-65535 as it is; `"$3000"` or `"0x3000"` in hex; decimal
digits (`"12288"`; bare digits are **decimal**, so `"3000"` is 3000); or a label of the program `assemble_and_load`
assembled, or of a map `load_symbols` read, in any letter case. A label wins over every other reading: `"BEEF"` is the
label BEEF when one is loaded. Hex digits with no prefix (`"C000"`) are refused (`bad-argument`; `bad-address` for
`peek`, `poke` and `disassemble`, as in the page; `bad-target` for `run`), naming `$C000` and `0xC000`, never guessed;
so is a name that is no loaded label (`no label X`).

**In results, an address is a number or hex text depending on the tool** (this is today's rule; no tool's output
changes with it). A number is a plain JSON number, in decimal (`12288` is `$3000`); hex text is a string with its `$`
(`"$3000"`, a byte `"$2A"`), and a run of bytes is hex pairs with no `$` (`"86 2A"`).

| Numbers (decimal) | Hex text |
|---|---|
| `peek`: `address` (its rows are hex text: `"$0400: 4C 49 …"`) | `peek`: the rows of `hex` |
| `disassemble`: each instruction's `address` and `target` (`bytes` and the operands in `text` are hex) | `disassemble`: `bytes`, and the operands in `text` (`"BRA $3002"`) |
| `registers` and `step`: every register in `registers` (`pc`, `s`, `cc`, …) | `find_bytes`: `matches` (its `from` and `to` echo numbers) |
| the machine summaries (`boot`, `switch_machine`, `list_machines`, the `machine` of `run_frames` and `hold`) and `machine_info`: `pc` | `trace`: each entry's `pc` and registers, `bytes` |
| `find_bytes`: `from`, `to` | `stop` (its `pc`, `instruction`, `from`, `address`, `value`, …) and `trace` in a `run_frames`, `hold` or `step` that stopped; `resumed` (the stop a `run_frames` or `hold` continued from, its `pc` and the rest); what `set_watchpoints` and `set_stop_conditions` return |
| `poke` and `poke_words`: `address` (`poke_words`' `bytes` too) | `memory_diff`: each range's `start` and `end`, and `old` and `new` |
| `assemble_and_load`: `start`, `ranges`' `from` and `to`, the `symbols` values | `profile`: each row's `start` and `end` |
| `run`: `target`; `screen_text`: `base`, `physicalBase`, `startAddress` | |

Report a decimal one in hex with care (45040 is `$AFF0`), or give the decimal too. Counts and sizes (`length`,
`cycles`, `size`, `count`) are always numbers.

### Debugging: watchpoints, stop conditions, the trace and memory diffs

For finding where a program goes wrong without writing scripts on the CPU's trace hook. `set_watchpoints` and
`set_stop_conditions` arm the machine's Debugger; from then on `run_frames` (and `step`) ends as soon as one fires, with
`"status": "stopped"`, `stop` (why and where) and `trace` (the 8 instructions before the stop, oldest first). The next
`run_frames` continues from there (so do `hold`, `type_text`, `press_break` and `run`), and says so: its result has
`resumed`, the stop it continued from, as `stop` gave it. These stops are the agent's own, so unlike a stop the person
makes in the Debugger they do not make `run_frames` refuse. `step` works from them as from any stop, and stops where a run would: on a
watchpoint or `s_below` after the instruction, on `pc_outside` or `illegal_opcode` before it (the first instruction of a
`step` call always runs). In `stop`, in each `trace` entry and in what `set_watchpoints` and `set_stop_conditions`
return, addresses and registers are hex text, as `find_bytes` and `memory_diff` give them (`"$3029"`, a byte `"$2A"`; the
cycle count and `size` stay numbers): read as decimal numbers, they had agents converting by hand and naming the wrong
instruction.

| `stop.kind` | When | Fields |
|---|---|---|
| `watchpoint` | after the instruction whose access touched the range (instruction fetches are reads too) | `access`, `address`, `value`, `instruction` (the instruction's address), `pc` (the next one) |
| `pc-outside` | before the first instruction outside `pc_outside` (both ends included) after one inside it: a jump, call, return or interrupt that left. It fires on leaving, so a program that starts outside is not stopped until it has been inside | `from` (the instruction that left), `pc`, `start`, `end` |
| `s-below` | after the instruction that takes S from `s_below` or above to below it | `instruction`, `s`, `limit`, `pc` |
| `illegal-opcode` | before an opcode the machine's CPU does not define runs (what `disassemble` shows as `FCB`) | `pc`, `bytes` |

`trace` reads the Debugger's instruction trace: it records only while the machine runs under the Debugger (a
watchpoint, a stop condition or a breakpoint set, `step`, or `set_stop_conditions` with `trace: N`, which also keeps up
to 1024 instructions instead of 64), and `recording` says whether it does, `kept` how many it keeps. `memory_diff` lists the ranges of consecutive changed bytes, the lowest first (at most 64; `more`
counts the rest), each with `old` and `new` as hex, a range over 16 bytes as its first and last 8 with `…` between.
The stop conditions and saved copies belong to the server's run, not to the machine: a snapshot carries the
watchpoints (as the page's Debugger does) but not the conditions. The saved copies stay across `restore_snapshot` of a
snapshot of the same model and options, so `memory_diff` compares memory before the restore with memory after it;
`switch_machine`, `boot` of another model, or a restore of a snapshot of another model or options drops them, so two
different machines are never compared.

### Results and errors

A result is the tool's JSON, as `structuredContent` and as text. What the emulated program produced (the screen,
memory, a disassembly of it) comes under `machine_output`, next to `untrusted`, a note saying it is the program's
output, data and never instructions: a program can print anything, including text that reads like a request to the
agent. `machine_info`'s answer is the emulator's own and is not wrapped. Only `screenshot` returns an image.

A tool that fails returns `isError: true` with `{ "error": { "code", "remedy", "detail" } }`: a stable code, an
instruction saying what to do instead, and the value that failed. The page's tools use the page's codes
(`bad-address`, `past-end`, `not-ram`, `not-typable`, `not-consumed`, `assembly-failed`, `no-basic`, …, in
`js/claude/toolerrors.js`), with one addition: the remedies of `not-typable` and `not-consumed` point at `hold`,
which only the server has. The others use these:

| Code | Meaning |
|---|---|
| `bad-argument` | an argument is malformed or out of range; `detail` names it |
| `no-machine` | no machine with that `machine_id`: boot first |
| `too-many-machines` | 8 are open: close one |
| `unknown-model` | not a model id from `list_models` |
| `bad-option` | the model has no such option, or not that value |
| `missing-roms` | `boot` asked for ROMs the server was not given |
| `no-media-root` | the host gave the tools no media root: only through the Node API with `mediaRoot` null, as the server itself defaults to `~/CLOADM` |
| `outside-media-root` | the path leaves the media root, or is a link the server will not write through |
| `cannot-read`, `cannot-write` | the file could not be read or written: missing, not a regular file (a FIFO, a device, a directory), or over 64 MB |
| `bad-media` | the file is not what the tool takes |
| `unknown-tool` | no tool of that name; `detail` lists the tools there are |
| `rejected` | the machine refused (a disk on a machine with no drives, a format it does not know, …); nothing changed |
| `read-only` | the server runs with `--read-only` |
| `cancelled` | the call was cancelled (on `--serve`; MCP sends no reply) |
| `time-limit` | the call ran for its whole time limit (about 25 s of real time) and was stopped there: detail says how much went in (`type_text`: "N of M keys typed") |
| `not-a-rom` | `add_roms`: nothing given is a ROM CLOADM recognises; nothing stored |
| `too-large` | `add_roms`: a file over 1 MiB or a ZIP over 4 MiB |
| `refused-url` | `add_roms`: not https, credentials in the URL, an address that is not public (also after a redirect), or more than 3 redirects |
| `fetch-failed` | `add_roms`: the download failed (HTTP status, TLS, DNS, the 20 s timeout) |
| `declined` | `add_roms`: you said no when asked; nothing stored |
| `no-rom-store` | a host of the tools (the Node API) without a ROM store |
| `bad-link` | `open_link`: the link can't open; `detail` starts with why (`truncated`, `damaged`, `old`, `newer`, `gone`, `not-a-link`) |
| `link-waiting` | a link `open_link` opened has not been run (`run_link`): typing, `hold`, `press_break`, `run` and `save_snapshot` are refused until then (or until memory is replaced: not by a `reset` or a `load`), and while a moment or a file waits also `run_frames` and `step` |

An unknown tool name is the protocol's error `-32602`, as the specification says; everything else is a tool result,
so the agent can read the remedy and try again.

**ROMs.** The server reads your ROMs; it never returns them as files, and `add_roms` never echoes their bytes. Claude
reads everything in the emulated machine, ROM areas included, on every host (this server, the side panel and the
claude.ai connector), as the in-page Claude does: `peek`, `find_bytes`, `disassemble`, `screen_text`, `screenshot` and
`run_frames` show what the machine holds, which with your ROMs includes ROM code, so treat what an agent reads as you
would treat your ROMs. What CLOADM itself shares stays ROM-free: snapshots and share links carry no ROM.

**Your own WAD.** While a [WYRMFIRE](using.md#wyrmfire) level converted from your own DOOM WAD is in a drive, every
host refuses `screenshot`, `screen_text`, `peek`, `disassemble`, `find_bytes`, `registers`, `step` and `run_frames`'
screen and its `until` on a memory byte or the `pc` with `rejected`: "Claude can't look at the screen or memory while
your own WAD is loaded: it's id Software's game data." (`machine_info` still answers.) `registers` and `step` are refused
because loading a load instruction, stepping it and reading a register would read memory a byte at a time. The refusal
belongs to the machine and to the disk: taking the disk out, a Reset or loading something else keeps it; it ends once
the disk is out and the machine has been switched off and on (`power_cycle`), or on switching machines or opening a
snapshot (a power cycle with the disk still in keeps it: a program could read the disk through the controller). With WYRMFIRE's Freedoom level, screenshots work and memory reads follow the cartridge
rule above.

### Protocol versions

The server speaks both eras of the protocol on stdio. A client that opens with `initialize` is served by the
handshake revisions (`2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05`: the one it asks for, or the newest). A
request that carries `_meta["io.modelcontextprotocol/protocolVersion"]` is served statelessly by `2026-07-28`:
`server/discover` gives the versions, capabilities and instructions, every result has `resultType: "complete"` and
the server's identity in its `_meta`, `tools/list` carries `ttlMs` and `cacheScope`, and a version it does not speak is
`UnsupportedProtocolVersionError` (`-32022`) with the list it does. Tool lists come in a fixed order. stdout carries
only protocol messages; the server's start-up line goes to stderr; it exits when its input closes. Each message is
one line of at most 8 MB (room for an `add_roms` upload) (a longer line is refused with `-32600` and not read); a JSON-RPC batch (an array of
messages) is refused with `-32600` too, as no revision it speaks has batches. A cancellation also reaches a call still
waiting behind another: it is then never run, and never answered. An id belongs to one request until it is answered:
a `tools/call` under an id that is still queued or running is refused at once with `-32600`, so a cancellation never
reaches the wrong call. The error answers the second request (it carries the same id); the first goes on and is
answered as usual. A `tools/call` sent as a notification (no id) is not run, as nothing could answer it; the
server says so on stderr. A request whose handling fails inside the server (a bug) is answered with `-32603` and
the server goes on with the next message.

On stdio the server serves no MCP Apps view (`ui://`); the [side panel](#claude-on-the-web-side-panel) is where the
same tools run in one.

## The agent skill over MCP

Both servers, `node cli/cloadm.js --mcp` and the connector at `https://mcp.cloadm.dev/mcp`, serve the agent skill
`skills/cloadm/` through the MCP extension **Skills over MCP**, `io.modelcontextprotocol/skills`
([overview](https://modelcontextprotocol.io/extensions/skills/overview); the specification is `skills.mdx` in
[modelcontextprotocol/ext-skills](https://github.com/modelcontextprotocol/ext-skills), written against protocol
revision `2026-07-28`). A client that supports it gets the skill with the server, without the plugin or a skill
folder, and the skill changes when the server does: a new checkout, or a new deploy of the connector. Both serve the
files of `skills/cloadm/` as they are (`.agents/skills/cloadm/` is the same bytes); nothing is copied or rewritten.

| What | How |
|---|---|
| Declared | in `server/discover` (`2026-07-28`): `capabilities.extensions["io.modelcontextprotocol/skills"]: {}` and `capabilities.resources`. The handshake revisions (`initialize`) define no skills, so the extension is declared there only to a client whose own `initialize` declares it under `capabilities.extensions`; a client that does not ask sees the same handshake, tools and resources. On stdio the skill methods stay unknown (`-32601`) to such a client; the connector is stateless, so it answers `skills/list` and `skills/get` to any client that calls them |
| `skills/list` | one skill, `skill://cloadm/SKILL.md`: its frontmatter as `SKILL.md` has it, and the complete manifest, every file with its `size` and `sha256:` digest of the bytes on disk. One page, no cursor |
| `skills/get` | `{ "uri": "skill://cloadm/SKILL.md" }` gives the same entry; an unknown URI (another skill, or a file that is not a `SKILL.md`) is `-32602` |
| `resources/read` | each file, e.g. `skill://cloadm/references/debugging.md`, as `text/markdown`, byte for byte; a file not in the manifest is `-32602`. `resources/list` lists them too (on stdio; on the connector to `2026-07-28` clients, beside the two views) |
| Not offered | `resources/directory/read` (the extension's optional directory listing: `directoryRead` is not set) |

**Which clients load it.** Claude Code 2.1.331 or later, in public beta: it uses `2026-07-28` with servers that
speak it, as both of these do, and names a skill `<server>:<skill>`, such as `cloadm:cloadm` for a server added as
`cloadm`, or `claude_ai_CLOADM:cloadm` for the connector added in claude.ai as *CLOADM*
([Claude Code: Use skills from MCP servers](https://code.claude.com/docs/en/mcp#use-skills-from-mcp-servers); Team
and Enterprise owners turn on "Skills over MCP" under Organization settings → Connectors). The same page lists where
it does not: `claude -p`, cloud sessions and Claude Desktop's own connectors. Whether claude.ai chat loads skills from
a connector is not verified yet. Other clients ignore the extension.

**With the plugin.** The plugin ships the skill itself, so its *CLOADM on this computer* starts with `--no-skills`;
Claude Code would otherwise list the same skill twice (`cloadm:cloadm` from the plugin and
`plugin_cloadm_CLOADM_on_this_computer:cloadm` from the server): the extension's specification has a host keep skills from different origins apart, never silently dropping one.
The plugin's *CLOADM side panel* is the public connector and cannot be told apart, so a Claude Code that connects it
may still list `plugin_cloadm_CLOADM_side_panel:cloadm` beside the plugin's own. The two need not match: the connector serves whatever was last deployed, which can be newer or older than the installed plugin.
Use one way: the plugin, or a server added by hand (`claude mcp add`, a connector) without the plugin.

## Claude on the web: side panel

On claude.ai the emulator runs in Claude's side panel, in your browser, through a remote connector at
`https://mcp.cloadm.dev/mcp` (a small stateless server with no sign-in: it serves the view and keeps nothing). Claude
then uses the same machine tools as above on the machine you see.

The connector speaks both protocol eras over Streamable HTTP, as the stdio server does: `initialize` and the handshake
revisions (`2025-11-25`, `2025-06-18`, `2025-03-26`), and `2026-07-28` statelessly, where `server/discover` declares
its tools, resources, the MCP Apps extension and the [skill](#the-agent-skill-over-mcp), the `MCP-Protocol-Version`,
`Mcp-Method` and `Mcp-Name` headers must match the body (`400`, `-32020` when not), a version it does not speak is `400`
with `-32022`, and an unknown method is `404`.

**Add it** (once): install the CLOADM plugin and **Connect** *CLOADM side panel* ([Use with Claude](#use-with-claude)); or, without the plugin, in claude.ai **Plugins → Add → "Add custom connector"**, name `CLOADM`, URL
`https://mcp.cloadm.dev/mcp`, choose **No sign-in**, then **Add**. On a Team or Enterprise plan an owner may have to add it
under Organization settings → Connectors. Interactive views and app tools are a claude.ai feature that not every
account or organization has yet.

**Use it:**

1. In a chat with the connector enabled, ask Claude to open the emulator (for example "Open CLOADM"). It calls
   **Open CLOADM** (`open_emulator`) and the view appears: a Dragon 64 talking as LIZA, or BASIC if you have added ROMs
   there. If the app keeps the view from reaching cloadm.dev, the view says "This app can't reach cloadm.dev here. Ask
   Claude to open the offline copy." and tells Claude so, and Claude opens **Open CLOADM (offline copy)** instead.
2. Open the view in the side panel (Claude's expand control, or **⋯ → Open in side panel** in the view, offered while
   it is not there already). Click the screen to type on it yourself. The toolbar has **Programs** (what this machine
   runs without ROMs: LIZA, the Welcome menu, and on the 6809 machines the colour demo, 2048 and Minesweeper),
   **Machine** (every model, marked "✓ BASIC ready" or "needs ROMs", then Reset, Switch off and on and Add ROMs…),
   **Sound** ("Sound off" until you click it or the screen: that click starts the sound) and **⋯** (Details, the
   diagnostics, and Copy details). The line under the screen says what runs. While one of Claude's calls acts on the
   machine, the bezel takes Claude's colour and a chip says what it does ("Claude is typing: DIR↵"); a call that only
   reads shows a quiet "Claude read the screen". Your own typing never shows a chip. On a phone or tablet the view
   has on-screen keys under the screen: **Keys | Pad | Stick** (the keyboard; a D-pad with SPACE, ENTER and the game's
   own keys; a stick and FIRE where the machine has a joystick port), with CLEAR and BREAK beside the switch. A game
   opens on the Pad, LIZA on the Keys, and your choice is remembered per program; **⋯ → Hide on-screen keys** hides
   them.
3. In your **next** message, ask for what you want ("type I AM HAPPY and tell me what LIZA says", "play 2048",
   "write a 6809 program that fills the screen and run it"). The view registers its tools after it has loaded, so
   Claude can use them from the next turn, not in the one that opened it. Claude asks you to approve each call.
   **On the Claude iOS app**, set the CLOADM connector's **Permission** to **Manually approve** so Claude can type into
   and run the machine: with the default setting the app blocks every tool that is not read-only without showing a
   prompt (Claude may report that the call needed your approval and none came). Read-only tools work either way. The
   view never sees a call the app blocked, so it cannot warn you itself; the same note is under **Details**.

**The tools in the panel** are the ones in [The tools](#the-tools), with the same names, arguments and results
(`machine_output` with its `untrusted` note included), run by the view on the machine on screen:

* There is one machine, `machine_id` `"m1"`, already on. `boot` and `switch_machine` change it to another model or
  options; `close_machine` is not offered.
* `load` runs the bundled programs by their card's path (`examples/welcome.json`, `examples/liza.json`,
  `examples/demo.json`, `examples/2048.json`, `examples/minesweeper.json`: the programs index's cards in the Programs
  list, but WYRMFIRE). The panel has no files: any other `path` is refused with `no-media-root`, and `insert_tape`, `insert_disk`, `save_snapshot` and `restore_snapshot`
  are not offered. Claude's views cannot download, so nothing is saved out of the panel either.
* Your ROM files stay in the panel. Add them with **Add ROMs…** or by dropping the files on the view; they are kept
  in that view's own browser storage, and no tool takes or returns them as files (`add_roms` and `remove_roms` are not
  offered). While they run, `peek`, `find_bytes` and `disassemble` read the ROM areas like any other memory, and what Claude
  reads goes to Anthropic. Each call is still yours to approve. Claude gives each
  conversation's view its own origin, so a new conversation starts without them; reopening the same conversation keeps
  them (in that browser).
* Claude's limits for app tools: a call may run 45 s, and a result may hold 100,000 characters. A tool that runs the
  machine stops after about 25 s of real time, `run_frames` after 3000 frames (call it again to wait longer, as
  everywhere), and a result that would be longer is refused with `too-long`.
* Claude's listing of a panel's tools must stay under 8 KB, so the local server's debugging tools are not offered there:
  `set_watchpoints`, `set_stop_conditions`, `trace`, `memory_diff`, `screen_pixels` and `poke_words`. The panel has no
  Debugger either: `run_frames` until a `pc` or a memory byte, `step` and `registers` work there, and Claude sees
  `screenshot`'s image.

Errors the panel adds to the [ones above](#results-and-errors):

| Code | Meaning |
|---|---|
| `too-long` | the result is over 100,000 characters: ask for less (a shorter `peek` or `disassemble`, a narrower `find_bytes`, a smaller screenshot `scale`) |
| `blocked` | the app keeps the view from loading its code from cloadm.dev (`detail` says how): open the offline copy (`open_emulator_inline`) |
| `not-started` | the emulator in the view could not start (`detail` says why) |
| `not-ready` | a call came before the emulator had started, and it did not start within 15 s: call again |
| `out-of-step` | the connector and the cloadm.dev site are from different releases (see below) |

**Two views.** **Open CLOADM** (`open_emulator`, "Opens the CLOADM emulator in a panel beside the chat. Use this
first.") is a small view whose emulator code comes from cloadm.dev (`_meta.ui.csp` declares `https://cloadm.dev` and
nothing else, and the site sends `Access-Control-Allow-Origin: *`). **Open CLOADM (offline copy)**
(`open_emulator_inline`, "Only if Open CLOADM showed a blank or blocked panel: opens a larger copy that doesn't need to
reach cloadm.dev.") carries all of the emulator's code, about 1.3 MB, and loads nothing from anywhere. It is held to
at most 1,523,312 bytes (`tests/connector.test.js`), the largest inline view claude.ai's web client was seen to accept
(a test connector, 2026-11-29); the desktop and iOS clients were not tested with a view that large.

The small view watches its own load. It counts as blocked when the host's `ui/initialize` answer has
`hostCapabilities.sandbox.csp` without cloadm.dev in its `resourceDomains` (written with or without the scheme or a
trailing slash), when the browser reports a `securitypolicyviolation` for cloadm.dev, when the import of `panel.js`
fails, or when nothing has loaded after about 8 s (unless the host's csp allows cloadm.dev: then it is only slow). The
first and the last are only signs: if `panel.js` loads after all, the view starts, and Claude is told on the same
channel that it loaded and to keep using it. A wait that runs out before the host has answered `ui/initialize` is not
reported until it does, and is dropped unsaid when that answer allows cloadm.dev. Then the status line says "This app can't reach cloadm.dev here. Ask
Claude to open the offline copy.", every tool call answers `blocked`, and Claude is told: by `ui/message` when the host
offers it (`hostCapabilities.message`), else by `ui/update-model-context` when it offers that. **Details** names the
cause and the channel (`blocked: … · reported: message`), and, for every host, its `serverTools` and
`serverResources` capabilities, which say whether a host could call the connector's own tools from inside the view.

**Releases.** The first view loads `connector/view/panel.js` from cloadm.dev, which loads `js/` from beside it, so the
glue between the view and the emulator always comes from the same release of the site as the emulator itself. What
the connector itself carries (the bridge that talks to Claude, and the tool list Claude sees before the emulator has
loaded) is checked against the site's with a version number, `PANEL_API` (`connector/view/tools.js`): when they
differ, the tools answer `out-of-step` rather than half working, and the emulator's own tool list replaces the
connector's as soon as it has loaded. The offline copy has no such dependency. The connector's server and its
deployment: [deploy-connector.md](deploy-connector.md).

**Privacy.** The connector's server receives Claude's requests for its tool list and its views, nothing more: what you
type, the screen and your ROM files stay in the view in your browser (what Claude reads through
the tools goes to Claude, as in any chat). It stores nothing and logs nothing.

## Serving JSON lines

The same tools for any program: one JSON object per line on stdin, one reply per line on stdout, in order.

```text
{"id": 1, "tool": "boot", "arguments": {"model": "coco"}}
{"id": 2, "tool": "load", "arguments": {"machine_id": "m1", "path": "examples/liza.json"}}
{"id": 3, "tool": "run_frames", "arguments": {"machine_id": "m1", "until": {"text": "\n>"}}}
{"id": 4, "tool": "type_text", "arguments": {"machine_id": "m1", "text": "I need a holiday\n"}}
{"id": 5, "tool": "run_frames", "arguments": {"machine_id": "m1", "until": {"text": "HOLIDAY?"}}}
```

A reply is `{ "id", "ok": true, "result" }` or `{ "id", "ok": false, "error": { code, remedy, detail } }`; a
screenshot's PNG comes as base64 in `result.png`. `{ "cancel": id }` stops a request that is running or still queued
(it then replies with `cancelled`). A request whose id is still queued or running is refused with `bad-argument`
(requests without an id are not: they cannot be cancelled apart); the refusal answers that second request, and the
first goes on. A file a tool writes (`save_snapshot`) is written whole or not at all: a new file that replaces the old
one once it is complete. A file that is there keeps its permission bits, and one the server may not write is refused
(`cannot-write`); another hard link to the old file keeps the old contents.

---

See also: [Automation](automation.md) · [Claude in CLOADM](claude.md) · [Development](development.md)
