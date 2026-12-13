# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.6.1] - 2026-12-13

### Added
- Online guide on the website, in German and English: setup, every page of the app, Linux desktop,
  network rules, updates and troubleshooting, with current screenshots.
- "Help" in the sidebar opens the guide in the app's language, right at the section for the page
  you are on. The search also has "Open the guide".

### Changed
- "New sandbox" first asks what to create (coding agent, shell or Linux desktop) as large cards,
  then shows the settings for that choice.
- The search field in the title bar is wider, and the search opens right on it instead of in the
  middle of the window.
- Website: all screenshots are new, the home page links the guide, and there is a German version
  (/de/) with a DE | EN switch on every page that keeps the section you are reading.

## [1.6.0] - 2026-12-13

### Added
- Linux desktop sandboxes: tick "Linux desktop" when creating a sandbox to get an Xfce desktop in
  its own window. VNC listens only inside the sandbox, noVNC is published on 127.0.0.1 only, and
  every opening sets a new random password. The first one builds a template once (about 300 MB
  from Debian, a few minutes) in a throwaway sandbox that is the only one allowed to reach Debian
  and is deleted afterwards.

### Fixed
- Windows: the app did not find winget, so it showed "Not installed with winget" for sbx and could
  not update it. winget.exe is an app execution alias that Node cannot stat; the link now counts.

## [1.5.1] - 2026-12-13

### Fixed
- "Install update" failed with "Cannot set properties of undefined (setting 'autoDownload')" in
  1.4.0 and 1.5.0. Those versions have to be updated once by hand from the release page.
- Windows: the sbx update check reported "Not installed with winget" whenever winget failed for
  another reason. Now only winget's "no package found" means that; other failures show the error.

## [1.5.0] - 2026-12-13

### Added
- Files tab per sandbox: browse folders inside the sandbox, upload files and folders (button or drag
  and drop) and download them with `sbx cp`.
- Changes tab per sandbox: changed files and a colored diff of the workspace. git runs inside the
  sandbox, never on your computer.
- Notifications for pending network approvals, agents that ring the bell or ask for attention
  (OSC 9/777) and agents that end, with a counter on the taskbar or dock icon. Can be switched off in
  the settings.
- Terminals: two tabs side by side, search with Ctrl+F, and "Open last terminals" after a restart.
- Command palette (Ctrl+K / Cmd+K).
- Storage page: `sbx df`, cleanup of stopped sandboxes you pick one by one, volumes.
- MCP page: list, remove, load and unload servers, add remote servers with the sign-in in a terminal.
- Windows: repair for sbx failing to start because Windows blocks the socket file
  `containerd.sock.ttrpc` left from the last run. On a click, or automatically if turned on.
- Settings: a note that cloud sandboxes are not supported.

### Fixed
- Licenses now open inside the app instead of in a text editor.

## [1.4.0] - 2026-12-12

### Added
- "Install update" in the status menu: the Windows installer and the Linux deb download a new
  release, check it and install it on a click, then restart (electron-updater). The portable exe and
  macOS keep the link to the release page. 1.3.0 and older do not have this yet: install 1.4.0 from
  the release page once, later versions then install from the app.

## [1.3.0] - 2026-12-12

### Added
- macOS (Apple silicon) and Linux (Ubuntu 24.04+, x64 and arm64) versions: a dmg/zip and a deb,
  built and start-tested on GitHub's runners. On macOS the app installs and updates Docker Sandboxes
  with Homebrew; on Linux it updates the docker-sbx package with apt and shows Docker's install
  commands. Updates of Docker Sandboxes are checked against Docker's GitHub releases there.
- Path checks and warnings for macOS and Linux paths (`/`, home folder, system folders, `~/.config`,
  `~/Library` …), texts per system and a native macOS menu (Quit, Hide, copy and paste).

### Fixed
- Setup guide: steps you have moved past now turn green, not only the three setup checks. The guide
  remembers how far you got.

### Changed
- Test switch `SBXM_WINGET_PATH` is now `SBXM_INSTALLER_PATH` (winget or Homebrew).

## [1.2.0] - 2026-12-12

### Added
- Agent picker with notes for every sbx agent (Codex, Copilot, Cursor, Devin, Docker Agent, Droid,
  Kiro, OpenCode, Shell): maker, models, required access and whether it is stored.
- Access page for `sbx secret`: store, replace and remove keys (global or per sandbox), OpenAI sign-in.
- "Start agent with options" passes arguments to the agent, for example `--model`.
- Status menu in the title bar: Docker sign-in, sbx version and daemon, and sbx updates from
  winget with an "Update" button; sign-in is checked again when the window gets focus.
- The status menu also shows new releases of the app itself (GitHub), with a link to the release
  page; can be switched off in the settings.
- Release workflow (draft release with SHA256 checksums, optional code signing), Dependabot.
- Warnings for risky workspaces (drive, user folder, system or credential folders) and for ports
  published on all network interfaces.
- Guide step "Agents & access"; recreate warns about access stored for that sandbox.

### Fixed
- The agent list is no longer stuck on a fallback when sbx was installed after the app started.
- A slow background refresh can no longer overwrite newer sandbox data.
- Errors thrown by an action now show a message instead of failing silently.
- Late output of closed terminal tabs is dropped instead of kept in memory.

### Security
- Test switches (`SBXM_*`) are ignored by the installed app; `sbx` is no longer looked up in
  relative `PATH` entries.
- Network and device paths are refused before they are touched.
- Electron fuses, no remote debugging, developer tools or app menu in the installed app; all
  permissions except the clipboard are refused; no webviews, new windows or redirects.
- Stricter Content Security Policy and one link check for buttons, window requests and terminal
  links (https, or http to a local port, without credentials).
- `sbx secret ls` output no longer appears in the activity log.
- The UI is served from a private `app://` origin; the `file://` fuse is off.
- CI fails on known vulnerabilities in shipped dependencies.

Note: language, theme and guide progress are stored per origin, so they are asked again once after
this update.

### Changed
- A second start focuses the running window instead of opening another one.
- The built app's Content Security Policy allows no network connections from the UI.
- Dialogs and terminal tabs are announced correctly to screen readers; longer active-page marker.

## [1.1.0] - 2026-12-12

### Added
- Setup guide: installs Docker Sandboxes, signs in, sets the network policy and tours the app.
  Opens on first start; available from the sidebar and Settings.
- English and German user interface, following the Windows language and switchable in Settings.
- Settings page: language, theme, guide, Docker Sandboxes path and version, license, third-party notices.
- Installer page "Docker Sandboxes" in English and German; the installer language follows Windows.
- MIT license, third-party notices, tests (Vitest), linting (Biome) and a CI workflow.

### Changed
- Portable executable renamed to `SandboxManager-<version>-portable.exe`; app id `dev.sandboxmanager.app`.
- Test-only environment variables `SBXM_DIAG_FILE` and `SBXM_WINGET_PATH` now require `SBXM_TEST_HOOKS=1`.

## [1.0.0] - 2026-12-12

### Added
- First version: overview, terminals, lifecycle, recreate, network rules, ports, approvals, policy
  log, activity log, setup checklist and installer step for Docker Sandboxes.

[Unreleased]: https://github.com/D3rAmigo/sandbox-manager/compare/v1.6.1...HEAD
[1.6.1]: https://github.com/D3rAmigo/sandbox-manager/releases/tag/v1.6.1
[1.6.0]: https://github.com/D3rAmigo/sandbox-manager/releases/tag/v1.6.0
[1.5.1]: https://github.com/D3rAmigo/sandbox-manager/releases/tag/v1.5.1
[1.5.0]: https://github.com/D3rAmigo/sandbox-manager/releases/tag/v1.5.0
[1.4.0]: https://github.com/D3rAmigo/sandbox-manager/releases/tag/v1.4.0
[1.3.0]: https://github.com/D3rAmigo/sandbox-manager/releases/tag/v1.3.0
[1.2.0]: https://github.com/D3rAmigo/sandbox-manager/releases/tag/v1.2.0
