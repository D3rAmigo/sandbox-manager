# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [2.1.5] - 2027-01-02

### Added
- Opening saved sandbox settings now shows everything the file would set up before anything is created: extra folders,
  template and desktop, plus the same warnings as the new-sandbox dialog for risky folders and for ports open to the network.

### Changed
- Very long diffs in the “Changes” tab first show 3,000 lines; a button shows the rest. This keeps the window responsive.

### Fixed
- Opening the desktop of a sandbox again while its window was still open kept the old page with the old password. The
  window now loads the page anew, and a page that cannot be loaded is reported.
- The network page groups rules by the sandbox's name instead of its internal ID, so “Go to sandbox” and removing a
  rule work there.
- macOS and Linux: folders with a very short path, such as `/w:/work`, are split correctly, and folder names that differ
  only in upper and lower case are no longer mixed up when recreating a sandbox.
- New sandbox: a name that is already taken is also noticed when it has spaces around it.

### Security
- A template name in a settings file is checked before anything is created or deleted, and only known fields of the file
  are used.
- Pages in a desktop window can no longer open links in your browser, and the window gets no access to devices.

## [2.1.4] - 2026-12-18

### Added
- If the window hits an error while drawing, it now shows a short message with a **Reload** button instead of staying
  blank. Your sandboxes keep running; they live in sbx, not in the window.

## [2.1.3] - 2026-12-18

### Changed
- The agent list in the new-sandbox dialog and the service list under “Access” no longer offer Cursor, Devin, Droid
  and Kiro. sbx still supports them, and existing sandboxes with these agents keep working; stored keys for them
  stay visible and can be removed.

## [2.1.2] - 2026-12-14

### Added
- New sandbox: a checkbox “Allow installing packages (apt)” right under the name. When ticked, the app allows the Debian
  package source for that one sandbox after creating it, so `sudo apt install` works from the start. It is ticked by
  default for desktop sandboxes only.

## [2.1.1] - 2026-12-14

### Added
- Network tab of a sandbox: a new “Install software (apt)” card. `sudo` works without a password in a sandbox, but the
  network policy blocks the Debian package source (`deb.debian.org`), so `apt install` failed with 403. The card says
  whether the source is reachable and, after a question, allows it for that one sandbox. This applies to desktop
  sandboxes as well.
- Opening a desktop sandbox shows a progress bar with the current step (sandbox starting, preparing the desktop, waiting
  for the screen). sbx reports nothing between its steps, so the bar is an estimate that creeps towards the end of each step.

### Changed
- The three status chips in the title bar are one field, “Status and actions”. Its dot shows how things stand (ready,
  notice, update, problem) and the tooltip says it in words; a click opens the same details and actions as before.
- A failed update check in `sbx diagnose` (“could not check for updates”, usually GitHub's limit of 60 anonymous requests
  an hour) is no longer shown as an unfinished setup; Settings says it in plain words.
- While everything is fine, the setup check on window focus runs at most every 10 minutes instead of every minute (each run
  asks GitHub for the newest sbx version). With something open it stays at one minute.
- A plain shell sandbox no longer shows the Agent button, the agent entries in its menu or the agent command in the search.

## [2.1.0] - 2026-12-14

### Added
- Local MCP server: on the MCP page, “Add → Local” registers an MCP server that runs on this PC (`http://127.0.0.1:<port>/mcp`)
  and wants a bearer token. Step 1 stores the token in the sbx secret store (typed in the terminal tab, never seen by the
  app), step 2 registers the server with a header that only refers to that secret. Plain http is allowed for this one
  address form only; the general address check (https / dhi.io) is unchanged. Removing a server also removes its token secrets.
- Setup (Windows): the guide and the checklist check whether the Windows hypervisor is running (read-only). If it is not,
  they offer to switch on the Windows Hypervisor Platform after a question (PowerShell with UAC, then a restart); if the
  firmware has virtualization off, they point to the BIOS/UEFI setting.
- Linux: a portable AppImage (x64 and arm64), built on Debian 13 in the release workflow. It does not update itself; the
  app points to the release page.

### Changed
- Installing or updating Docker Sandboxes with winget or Homebrew now asks first and shows the exact command.
- MCP page redesigned: the target sandbox sits on top of the server list, servers are shown as tiles with type and status,
  and adding a server has a Remote/Local switch with numbered steps.
- Drop-down lists (and the template suggestions) follow the theme instead of the blue system popup.
- Storage: when sbx cannot measure the images (it prints “unknown”), the page says so and no longer draws an empty bar.

## [2.0.7] - 2026-12-14

### Added
- Terminal: new “Copy output” button in the terminal bar. It copies the selection, or the whole output including the
  scrollback when nothing is selected. It also works when a program such as Claude Code has taken over the mouse and
  text cannot be selected.

## [2.0.6] - 2026-12-14

### Added
- Network mode per sandbox: on a sandbox's Network & ports tab you choose “Like global”, “Allow all” or “Block all”.
  sbx has no per-sandbox mode, so the app sets one rule for every host (`**`) for that sandbox only and never touches
  the global policy. “Block all” has no exceptions (allow rules and approvals do nothing while it is on).

### Changed
- German texts consistently use the informal “du”.

## [2.0.5] - 2026-12-13

### Added
- Linux desktop: the shared project folder shows up as an icon on the desktop and as "Workspace" in the file
  manager's sidebar, and programs started from the dock open in it. Desktops from older templates get this too.
- Linux desktop: a text editor (Mousepad) and the words "Linux Sandbox" on the wallpaper. The template is now
  called `sbxm-desktop:3`, so it is built again once; existing desktops keep working without these two.

### Fixed
- Linux desktop: copying text between your computer and the desktop (noVNC's clipboard panel) did not work
  because the VNC server's clipboard service was not running. It is started with the desktop now.

## [2.0.4] - 2026-12-13

### Changed
- Terminals: Ctrl+C copies while text is selected (without a selection it still interrupts), and Ctrl+V pastes.
  Ctrl+Shift+C and Ctrl+Shift+V keep working. A right click copies selected text and otherwise pastes.
- Web site (no app change): sub-pages (features, Linux desktop, download, security, FAQ) in English and German, a picture of the
  Linux desktop, and Linux described as Debian-based (Ubuntu 24.04+, Debian, Kali …) instead of Ubuntu only.
  The pages are built by `npm run site`.

## [2.0.3] - 2026-12-13

### Added
- Linux desktop: the template now includes Firefox, a dark theme with icons and fonts, a plain wallpaper and a
  fixed 1600×900 screen that noVNC scales to the window. File manager and terminal open without asking
  which program to use, and the dock shows Firefox itself. The template is called `sbxm-desktop:2`, so it is
  built again once.
- Setup guide: “Next” on the network policy step sets up the chosen policy.
- Network policy log: requests are bundled by domain (for example all `mozilla.com` hosts in one row that opens up),
  with “Allow all” for the hosts of a group (exactly those hosts, no wildcard) and a switch to see single hosts again.
- Pressing Enter confirms a dialog that asks you to type the sandbox name.

### Changed
- The setup checklist on the overview lists only open items, and the whole block can be folded with its arrow.
- The app icon appears in the title bar, and its terminal prompt is centred on the cube side.

## [2.0.2] - 2026-12-13

### Added
- The setup guide lets you choose the look (Standard or Modern) on its first page.
- Linux: the install help now covers Debian-based systems such as Kali (install the `.deb` from the Docker
  Sandboxes releases) and has a “Download page” button.

### Changed
- The texts for the Modern look no longer mention Windows.

### Fixed
- The setup checklist no longer shows “signed in” or “network policy set” when sbx skipped those checks
  because its daemon is not running. It says they are not checked and what to do.

## [2.0.1] - 2026-12-13

### Changed
- The title bar is taller (48 px) with a larger logo and name, and its search field and the status
  display have the same height as the fields and buttons below them.

## [2.0.0] - 2026-12-13

### Added
- Settings → Look: choose between the standard look and a Modern look (Mica background, the
  Windows accent color, switches, wide navigation, Windows type sizes and a 4 px grid).
- The navigation can be folded to icons.
- Info bars across the top of every page for an app or sbx update, and for an sbx that is missing
  or does not answer.
- Status menu: sign out of Docker (the dialog lists the running sandboxes that sbx stops first), a
  diagnose report, restart of the daemon, links to the guide, changes and bug reports, and the day
  of the last check when it is not today.
- Overview: Select several sandboxes to start or stop them together (protected ones are never
  stopped this way).
- Export a sandbox's settings to a file and create a sandbox from such a file.
- Network: copy the rules of one sandbox to another.
- A notification when a sandbox stops that you did not stop.
- Terminals: after a restart the restored tabs keep their names and the tab that was in front.
- Protect: mark a sandbox as important in its … menu. Delete and Recreate are blocked, Stop asks
  first, and the storage cleanup skips it. The mark only exists in the app.
- Recreate saves the sandbox's settings as a file in the app's data folder before it deletes
  anything (the newest 20 are kept), and names the file if creating it again fails.
- Storage: bars per type with the share that can be freed, and the size of every sandbox; the raw
  `sbx df` output stays one click away.
- Activity: search, an errors-only filter, red marking of failed commands, copy a command or the
  whole list.
- Network: "Allow" on a blocked host in the policy log adds the rule for that sandbox only;
  search for long rule lists.
- Details tab: grouped values, copy buttons for IDs and paths, "–" for values sbx does not report.
- Terminals: text size (buttons, Ctrl +/−/0, Ctrl+wheel), rename, duplicate and reorder tabs, a
  light terminal theme, and a button that jumps back to the end.
- Settings: theme "System", refresh interval, terminal colors, taskbar counter, and a reset.

### Changed
- The counter on the taskbar or dock icon is now off by default (Settings → Taskbar icon).
- The sandbox list hides columns when the window is narrow, and the sidebar scrolls on low windows.
- All pages share one centred column on wide windows, so Settings, Credentials, MCP, Storage and the
  list pages line up.
- Menus and dialogs work with the keyboard: Escape closes them, Tab stays inside a dialog, and
  there is a visible focus ring.

### Fixed
- The ... menu of a sandbox card no longer slips under the card below it.
- The Details tab no longer shows "undefined"; missing values show as a dash.
- Pasting into a terminal (Ctrl+Shift+V) now uses the terminal's own paste, so programs that ask
  for bracketed paste get it.
- Slow answers to an older request no longer overwrite newer data on the network pages.
- An upload with one bad path no longer discards the results of the files already copied.
- The time in the status menu uses the app's language; the icon counter no longer disappears
  above 999.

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

[Unreleased]: https://github.com/D3rAmigo/sandbox-manager/compare/v2.1.5...HEAD
[2.1.5]: https://github.com/D3rAmigo/sandbox-manager/compare/v2.1.4...v2.1.5
[2.1.4]: https://github.com/D3rAmigo/sandbox-manager/compare/v2.1.3...v2.1.4
[2.1.3]: https://github.com/D3rAmigo/sandbox-manager/compare/v2.1.2...v2.1.3
[2.1.0]: https://github.com/D3rAmigo/sandbox-manager/compare/v2.0.7...v2.1.0
[2.0.7]: https://github.com/D3rAmigo/sandbox-manager/compare/v2.0.6...v2.0.7
[2.0.6]: https://github.com/D3rAmigo/sandbox-manager/compare/v2.0.5...v2.0.6
[2.0.5]: https://github.com/D3rAmigo/sandbox-manager/compare/v2.0.4...v2.0.5
[2.0.4]: https://github.com/D3rAmigo/sandbox-manager/compare/v2.0.3...v2.0.4
[2.0.3]: https://github.com/D3rAmigo/sandbox-manager/compare/v2.0.2...v2.0.3
[2.0.2]: https://github.com/D3rAmigo/sandbox-manager/releases/tag/v2.0.2
[2.0.1]: https://github.com/D3rAmigo/sandbox-manager/releases/tag/v2.0.1
[2.0.0]: https://github.com/D3rAmigo/sandbox-manager/releases/tag/v2.0.0
[1.6.1]: https://github.com/D3rAmigo/sandbox-manager/releases/tag/v1.6.1
[1.6.0]: https://github.com/D3rAmigo/sandbox-manager/releases/tag/v1.6.0
[1.5.1]: https://github.com/D3rAmigo/sandbox-manager/releases/tag/v1.5.1
[1.5.0]: https://github.com/D3rAmigo/sandbox-manager/releases/tag/v1.5.0
[1.4.0]: https://github.com/D3rAmigo/sandbox-manager/releases/tag/v1.4.0
[1.3.0]: https://github.com/D3rAmigo/sandbox-manager/releases/tag/v1.3.0
[1.2.0]: https://github.com/D3rAmigo/sandbox-manager/releases/tag/v1.2.0
