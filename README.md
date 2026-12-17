<div align="center">

<h1>📦 Sandbox Manager</h1>

<p><b>Run AI coding agents in a sandbox, without typing commands.</b></p>

<p>A desktop app for <a href="https://docs.docker.com/ai/sandboxes/">Docker Sandboxes</a>: create a sandbox, pick Claude Code, Codex or another agent,<br>and let it work in an isolated microVM instead of on your whole computer.</p>

[![Release](https://img.shields.io/github/v/release/D3rAmigo/sandbox-manager?label=release&color=44cc11)](https://github.com/D3rAmigo/sandbox-manager/releases/latest)
[![platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-007ec6)](https://github.com/D3rAmigo/sandbox-manager/releases/latest)
[![license](https://img.shields.io/badge/license-MIT-9f9f9f)](LICENSE)

<img src="docs/icon.png" width="150" alt="Sandbox Manager icon">

<a href="https://d3ramigo.github.io/sandbox-manager/">Website</a> · <a href="https://d3ramigo.github.io/sandbox-manager/guide.html">Guide</a> · <a href="https://github.com/D3rAmigo/sandbox-manager/releases/latest">Download</a> · <a href="README.de.md">Deutsch</a>

<img src="docs/images/demo.gif" width="880" alt="Creating a sandbox and starting a coding agent in it (demo data)">

<p><sub>Demo with sample data; the agent output is simulated.</sub></p>

</div>

> **Not affiliated with Docker, Inc.** Sandbox Manager is an independent open-source project. It is
> not made, endorsed or supported by Docker, Inc. "Docker" and "Docker Sandboxes" are trademarks of
> Docker, Inc. and are used here only to say which software this app works with.

## Why?

AI agents are great until one of them runs `rm -rf` in the wrong folder.
So give it its own little computer to play in. **It gets your project. It doesn't get your PC.**

<table>
<tr>
<td align="center" width="25%"><h3>🛡️</h3><b>Locked in</b><br><sub>The agent works in its own microVM, with the folders you pick.</sub></td>
<td align="center" width="25%"><h3>🤖</h3><b>Your agent</b><br><sub>Claude Code, Codex, Copilot, Cursor, OpenCode and more.</sub></td>
<td align="center" width="25%"><h3>🔑</h3><b>Your keys stay yours</b><br><sub>API keys are added by the proxy. The agent never sees them.</sub></td>
<td align="center" width="25%"><h3>🖱️</h3><b>Just click</b><br><sub>No sbx commands to learn. Create, pick an agent, go.</sub></td>
</tr>
</table>

## Take a look

<table>
<tr>
<td align="center" width="50%"><img src="docs/images/changes.png" width="420" alt="See what the agent did"><br><b>See what the agent did</b><br><sub>Every changed file, as a colored diff.</sub></td>
<td align="center" width="50%"><img src="docs/images/network.png" width="420" alt="Decide who it talks to"><br><b>Decide who it talks to</b><br><sub>It wants to reach a new host? You allow it, or you don’t.</sub></td>
</tr>
</table>

## Up and running in 3 steps

1. **Download** the app for your system and open it.
2. **Follow the setup guide.** It helps you install Docker Sandboxes and sign in.
3. **Click "New sandbox"**, pick an agent and a folder. That's it.

## Everything it can do

<details>
<summary><b>Setup and updates</b></summary>

- **Setup guide** on first start (and any time from the sidebar or Settings). It walks through
  installing Docker Sandboxes, signing in to Docker and choosing a network policy, checks each step
  live with `sbx diagnose`, then gives a short tour of the app. "Show me" jumps to the page being
  explained; the guide waits as a small button and comes back when an install or sign-in tab ends.
- **Setup checklist**: if something is still missing, the overview shows what and offers one button
  per step:
  - Windows hypervisor: checked first (read-only). If it is not running, the app explains why and offers
    to switch on the Windows Hypervisor Platform (after a question; Windows asks for administrator rights,
    then restart). If the firmware has virtualization off, it points to the BIOS/UEFI setting instead.
  - Install (the app asks first and shows the command): on Windows `winget install --id Docker.sbx --exact --source winget` in a terminal tab
    (winget asks there before accepting Docker's license); on macOS `brew trust docker/tap` and
    `brew install docker/tap/sbx`; on Linux the guide shows Docker's install commands to run yourself.
  - Sign in: `sbx login` in a terminal tab. Links in terminals are clickable and open your browser.
  - Network policy: `sbx policy init balanced|allow-all|deny-all`. Only offered while no global policy
    exists; an existing policy is never overwritten.
- **Status menu** in the title bar: Docker sign-in, sbx version and daemon, and whether a newer
  Docker Sandboxes is available (asked from winget on Windows, from Docker's GitHub releases on macOS
  and Linux; the update runs visibly in a terminal tab with winget, Homebrew or apt).
- **App updates**: a new release on GitHub shows up in the status menu. The Windows installer and the
  Linux deb install it on a click ("Install update": download, checksum check, install, restart);
  the portable exe and macOS get a link to the release page. Nothing is downloaded before you click;
  the check can be switched off in the settings.
- **Repair on Windows**: if sbx cannot start because Windows blocks a socket file left from the last
  run (`containerd.sock.ttrpc`), the app moves it aside on a click, or by itself if you turn that on.
  Everything else in the folder is only renamed, never copied or deleted.

</details>

<details>
<summary><b>Sandboxes and agents</b></summary>

- **Overview** of all sandboxes as cards or a list (name, agent, status, workspaces, ports, created,
  last used), refreshed every 4 seconds without flicker, with search.
- **New sandbox** dialog: first choose a coding agent, a shell or a Linux desktop, then name, agent, workspace folder, extra workspaces (read-only or with a target
  path), CPUs, memory, ports and an optional template.
- **All sbx agents**, not just Claude: Codex (OpenAI), GitHub Copilot, Cursor, Devin, Docker Agent,
  Droid (Factory), Kiro, OpenCode and a plain shell. The new-sandbox dialog explains each agent, which
  access it needs and whether that access is already stored. **Start agent with options** passes
  arguments after `--`, for example `--model opus` for Claude Code.
- **Lifecycle**: start, stop, delete (type the name to confirm) and recreate (reads the current
  settings and rules, shows the plan, then `sbx rm` + `sbx create` and re-adds the rules).
- **Linux desktop** sandboxes: an Xfce desktop in its own window, for programs with a graphical
  interface. Reachable from this computer only, with a new password every time it opens. The first
  one builds a template once (about 300 MB from Debian).
- **Storage** page: disk usage (`sbx df`), cleanup of stopped sandboxes you pick one by one, and
  volumes. It never runs `sbx prune`.

</details>

<details>
<summary><b>Working in them</b></summary>

- **Terminals**, as many tabs as you like, for different sandboxes: start or continue the agent,
  bash shell (also as root), or your own command. Closing a tab never stops the sandbox. Two tabs
  side by side, search with Ctrl+F, and the last tabs can be reopened after a restart.
- **Files** tab per sandbox: browse folders inside the sandbox, upload files and folders (button or
  drag and drop) and download them (`sbx cp`).
- **Changes** tab per sandbox: what the agent changed in the workspace, as a list of files and a
  colored diff. git runs inside the sandbox, so hooks or filters in the repository never run on your
  computer.
- **Notifications** when a sandbox waits for a network approval, an agent rings the bell or asks for
  attention (OSC 9/777), or an agent ends, plus an optional counter on the taskbar or dock icon (off by default).
- **Search** in the title bar (or Ctrl+K / Cmd+K), opening right on the field: jump to pages, sandboxes and terminals; open agents and
  shells; start and stop.
- **Activity**: every `sbx` command the app ran, with output, duration and exit code.

</details>

<details>
<summary><b>Network, keys and safety</b></summary>

- **Network**: per-sandbox and global policy rules, port publishing, pending approvals and the
  policy log. Global changes need an extra confirmation.
- **Access** page: store, replace and remove API keys and tokens with `sbx secret` (for all sandboxes
  or one), and sign in to OpenAI for Codex in the browser. Keys go to sbx on stdin; the app never
  stores, shows or logs them.
- **MCP servers**: list, remove, load into or unload from a running sandbox, and add remote servers
  (https or `dhi.io/…`) with the sign-in in a terminal tab.
- **Warnings** before mounting a whole drive, the user folder, system folders or folders such as
  `.ssh`, and before publishing a port on all network interfaces.
- **Hardened** Electron setup; see [SECURITY.md](SECURITY.md) for the security model.

</details>

<details>
<summary><b>And the small stuff</b></summary>

- **Licenses** of the app and its third-party packages, shown in the app.
- English and German (follows the system, switchable in Settings), dark and light theme.

</details>

## Install

<div align="center">

<a href="https://github.com/D3rAmigo/sandbox-manager/releases/latest"><img src="https://img.shields.io/badge/Download-Windows-0078D4?style=for-the-badge" alt="Download Windows"></a>
<a href="https://github.com/D3rAmigo/sandbox-manager/releases/latest"><img src="https://img.shields.io/badge/Download-macOS-555555?style=for-the-badge&logo=apple&logoColor=white" alt="Download macOS"></a>
<a href="https://github.com/D3rAmigo/sandbox-manager/releases/latest"><img src="https://img.shields.io/badge/Download-Linux-E95420?style=for-the-badge&logo=linux&logoColor=white" alt="Download Linux"></a>

</div>

Download from the [releases](https://github.com/D3rAmigo/sandbox-manager/releases). The app needs
Docker Sandboxes (`sbx`) and runs where it runs: Windows 11 x64, macOS 14+ on Apple silicon, and
Linux (Ubuntu 24.04+ and other Debian-based systems such as Debian or Kali; x64 or arm64). Signing in needs a Docker account.

<details>
<summary><b>Windows</b></summary>

- `SandboxManager-Setup-<version>.exe`: installer, per user, no admin rights. If Docker Sandboxes is
  missing, it offers to install it with winget (you accept Docker's license there).
- `SandboxManager-<version>-portable.exe`: runs without installing.
- Before it installs anything with winget, the app asks and shows the command.

The executables are not code-signed yet, so SmartScreen may warn on first start ("More info", then
"Run anyway").

</details>

<details>
<summary><b>macOS (Apple silicon)</b></summary>

Open `SandboxManager-<version>-mac-arm64.dmg` and drag the app to Applications. It is signed ad hoc
but not notarized by Apple (that needs a paid Apple Developer ID), so macOS refuses the first start:
open System Settings → Privacy & Security and click "Open Anyway" next to Sandbox Manager. The app
can install Docker Sandboxes with Homebrew if it is missing.

</details>

<details>
<summary><b>Linux (Ubuntu 24.04+, Debian, Kali …)</b></summary>

```sh
sudo apt install ./SandboxManager-<version>-linux-<arch>.deb
```

Portable instead: `SandboxManager-<version>-linux-<arch>.AppImage` (built on Debian 13, x64 and arm64) needs no
installation. `chmod +x` it and run it; on Debian 13 and Ubuntu 24.04 it needs `sudo apt install libfuse2t64`
(or start it with `--appimage-extract-and-run`). It does not update itself; the app points to new releases.

The package sets up Electron's sandbox (an AppArmor profile on Ubuntu 24.04). Install Docker
Sandboxes as Docker describes it (`curl -fsSL https://get.docker.com | sudo REPO_ONLY=1 sh`, then
`sudo apt update` and `sudo apt install docker-sbx`; Ubuntu 24.04 or later). On other distributions such as Debian or Kali that script
often sets up the wrong repository: install the matching `DockerSandboxes-linux-<arch>-ubuntu2604.deb` from the
[Docker Sandboxes releases](https://github.com/docker/sbx-releases/releases/latest) with `sudo apt install ./<file>.deb`
instead. Local sandboxes need KVM and your user in the `kvm` group.

</details>

**Where sbx is looked up:** the documented install location first (Windows
`%LOCALAPPDATA%\DockerSandboxes\bin\sbx.exe`, macOS `/opt/homebrew/bin/sbx` or
`/usr/local/bin/sbx`, Linux `/usr/bin/sbx` or `/usr/local/bin/sbx`), then `PATH`.

## For the curious

<details>
<summary><b>Security model</b></summary>

- Every `sbx` call goes through `execFile` with an argument array, never a shell. Every value that
  becomes an argument is validated first (`src/main/validate.ts`), and values that could be read as a
  flag are refused.
- The renderer runs with `contextIsolation`, without Node integration, in Chromium's sandbox, and
  cannot navigate or open windows. It only sees the small `window.sbxm` API from the preload script,
  and the main process ignores IPC from any other sender.
- Links open in the default browser only for `https:` URLs.
- The app never runs `sbx logout` and never overwrites an existing global network policy.
- Desktop sandboxes: the VNC server listens only inside the sandbox; noVNC is published on
  127.0.0.1 only and opens in a window with its own empty session, no preload and no permissions.
  Each opening sets a new random password, passed on stdin and kept in the page's fragment.
  Building the template allows `deb.debian.org` for the build sandbox only.
- git for the Changes tab and `ls` for the Files tab run inside the sandbox through `sbx exec`,
  never on the host. MCP servers can only be added by address; servers that run as a local command
  would run on your computer with your rights and are not offered.

See [SECURITY.md](SECURITY.md) for reporting vulnerabilities.

</details>

<details>
<summary><b>Build it yourself</b></summary>

Requires Node.js 22 or newer and npm. No build tools or admin rights are needed; `@lydell/node-pty`
ships prebuilt ConPTY binaries.

```powershell
npm install
npm run dev              # development mode with hot reload
npm run check            # typecheck, lint (Biome) and tests (Vitest)
npm run build            # check, compile, portable EXE + installer into dist\
npm run build:portable   # only the portable EXE
npm run icon             # rebuild build\icon.png and build\icon.ico from build\icon.svg
npm run site             # rebuild the web site in docs/ from scripts/build-site.mjs
```

`scripts/package.js` runs electron-builder with its download caches under `.cache\` so packaging
installs nothing outside the project. `scripts/notices.js` writes `THIRD_PARTY_NOTICES.txt` (licenses
of all bundled packages), which ships with the app and opens from Settings.

| Path | Contents |
| --- | --- |
| `src/main/sbx.ts` | Service layer: all non-interactive sbx calls, JSON parsing, activity log |
| `src/main/validate.ts` | Validation of every value that becomes an sbx argument |
| `src/main/pty.ts` | Terminals: `sbx run` / `sbx exec` in ConPTY via node-pty |
| `src/main/index.ts` | Window, IPC, security settings |
| `src/preload/index.ts` | The `window.sbxm` API |
| `src/renderer/` | React UI; `components/Guide.tsx` is the setup guide |
| `src/shared/i18n/` | Translations: `de.ts` is the reference, `en.ts` must have the same keys |
| `build/installer.nsh` | Installer page "Docker Sandboxes" (German and English) |
| `test/` | Vitest tests |

### Translations

Add a key to `src/shared/i18n/de.ts` and `en.ts` (TypeScript and a test fail if one is missing or the
`{placeholders}` differ). `**bold**` and `` `code` `` are rendered in the UI. To add a language, add a
dictionary, register it in `src/shared/i18n/index.ts` and extend `resolveLang`.

### Test hooks

For testing the setup flow without touching a real installation, start the app with
`SBXM_TEST_HOOKS=1` and any of:

| Variable | Effect |
| --- | --- |
| `SBXM_SBX_PATH` | Path to the sbx executable, e.g. a missing file to simulate "not installed" |
| `SBXM_INSTALLER_PATH` | A stand-in for winget or Homebrew (for example a `.cmd` that only prints) |
| `SBXM_DIAG_FILE` | A saved `sbx diagnose --format json` report used instead of running diagnose; `sbx policy init` is refused in this mode |
| `SBXM_SBX_STATE_DIR` | A stand-in for sandboxd's state folder, to try the socket repair without touching the real one |

</details>

<details>
<summary><b>Known limitations</b></summary>

- Model choice through sbx itself (`sbx run --model/--provider`, including local models) is an
  experimental sbx feature that needs global `sbx settings` and recreates the container; the app does
  not use it. Choose the model inside the agent or with **Start agent with options**.

- **sbx auto-stop**: a sandbox started by an attached session stops 30 seconds after the last session
  disconnects. The app therefore starts a stopped sandbox detached (`sbx run -d`) before opening a
  terminal, so closing the tab keeps it running. If it was already running because of a session
  outside the app, it stops when that session ends. This is sbx behavior.
- **Recreate** keeps agent, workspaces, ports, CPUs/memory (when sbx reports them) and hand-made VM
  network rules. It does not keep environment variables, secrets, kits/mixins, clone mode, template
  or protocol details of rules. The dialog shows what it will use.
- Local sandboxes only; cloud sandboxes are not supported.
- Rules can only be removed as a whole. Default and organization rules are read-only.
- The real first-time install of sbx via winget and `sbx login` from the app were tested only with
  stand-ins (see Test hooks), not end to end.
- macOS and Linux builds are built and start-tested on GitHub's runners (without sbx); working with
  real sandboxes there has not been tested yet. Intel Macs are not supported, because Docker
  Sandboxes needs Apple silicon.

</details>

---

<div align="center">

**Like it? A star helps other people find it. Something annoys you? [Tell me](https://github.com/D3rAmigo/sandbox-manager/issues).**

<sub><a href="LICENSE">MIT</a>. Docker Sandboxes itself is not part of this project and has its own license from Docker, Inc.</sub>

</div>
