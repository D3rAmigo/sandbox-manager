# Security policy

## Reporting a vulnerability

Please report security problems privately through GitHub's
"Report a vulnerability" button (Security tab of this repository) instead of opening a public issue.
Include the version, what you did and what happened. You should get an answer within a week.

Problems in Docker Sandboxes (`sbx`) itself are not part of this project; please report them to
Docker, Inc. directly.

## Supported versions

Only the latest release receives fixes.

## Scope

In scope: anything in this repository, for example a way to make the app run a command the user did
not ask for, to pass unvalidated input to `sbx`, or to reach Node.js from the user interface.

## Security model

The app is a front end for `sbx`. It adds no service, no network listener and no stored data of
its own beyond UI settings (language, theme, view) in the Electron profile.

**Renderer.** Context isolation, the Chromium sandbox and web security are on; Node.js integration,
webviews and (in the installed app) developer tools are off. The Content Security Policy allows only
the app's own scripts and no network connections (`connect-src 'none'`, no objects, frames,
workers or forms). Every web contents is denied new windows, navigation, redirects and webviews.
Only clipboard access is granted (for the terminals); camera, microphone, location, notifications
and devices are refused.

**IPC.** The preload exposes a fixed API, never `ipcRenderer` itself. The main process accepts calls
only from its own window and validates every argument before it becomes an `sbx` argument:
names, agents and services against `sbx`'s own lists; paths must be existing local folders
(network and device paths are refused before they are touched, because even checking one makes
Windows sign in to that server); ports, templates, resources and IDs against strict patterns.

**Processes.** `sbx` and `winget` run through `execFile` with an argument array, never a shell.
`sbx` is looked up at its documented install location first, then only in absolute `PATH` entries.
On macOS and Linux the install and update tabs run Docker's documented commands (`brew …`,
`sudo apt-get …`) through `/bin/sh -c` with a fixed command line; nothing typed by the user is
part of it, and the Homebrew path is quoted. sudo asks for the password in the tab itself.
Secret values travel to `sbx` on stdin, never in arguments; the activity log, which lives in memory
only, never shows them, nor the output of `sbx secret ls`.

**Links.** Only `https` links, and `http` to a port on this PC, are handed to the default browser;
links with embedded credentials and every other scheme (`file:`, `ms-settings:` …) are refused,
including links that programs in a sandbox print in a terminal.

**Installed app.** The UI is served read-only from a private `app://ui` origin instead of `file://`.
Electron fuses switch off `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS`, `--inspect` and the extra rights of
`file://` pages, and the app only loads its own integrity-checked `app.asar`. The app quits when started with remote
debugging. Test switches (`SBXM_*` environment variables) work only in development builds.

**Warnings, not blocks.** Mounting a whole drive (or `/`), the user folder, system or program
folders, or folders such as `.ssh`, `AppData`, `~/.config` or `~/Library`, and publishing a port on all network interfaces, show a
warning before a sandbox is created.

**Updates of Docker Sandboxes.** On Windows the app asks winget whether a newer `sbx` exists; on
macOS and Linux it reads the public metadata of the latest release of `docker/sbx-releases` on
GitHub. The update itself runs visibly in a terminal tab (winget, Homebrew or apt), so prompts and
agreements stay with the user. The app offers it only when that package manager installed `sbx`.

**Updates of the app.** If enabled in the settings (default), the main process reads the public
metadata of the latest GitHub release of the repository named in `package.json`, without cookies or
tokens, and shows it in the status menu. Only when the user clicks "Install update" (Windows
installer, Linux deb) does electron-updater download the package from that release, check it
against the SHA-512 in the release's `latest.yml`, install it (silently on Windows, with a pkexec
password prompt on Linux) and restart. Nothing is downloaded or installed in the background, and
prereleases and downgrades are refused. The portable exe and macOS only get a link.

**Supply chain.** CI fails when a shipped dependency has a known vulnerability
(`npm audit --omit=dev`); Dependabot proposes updates weekly and raises security alerts; releases
come with `SHA256SUMS.txt`. The repository protects `main` against deletion and force pushes,
protects release tags (`v*`) against deletion and moving, uses immutable releases (published
files cannot be replaced) and lets workflows use only GitHub's own actions.

### Known gaps

- Releases are only signed when a certificate is configured (see CONTRIBUTING.md); without one,
  Windows SmartScreen warns on first start. Organizations should sign with their own certificate.
- The app update is only as trustworthy as the GitHub account and its release workflow: the
  checksum in `latest.yml` comes from the same release. Once the Windows build is signed, set
  `win.publisherName` so the updater also refuses installers without that publisher's signature.
  Protect the publishing account with two-factor authentication.
- The macOS app is signed ad hoc, not with an Apple Developer ID, and not notarized: Gatekeeper
  asks before the first start, and the signature does not name a publisher. Linux packages are
  not signed; check them against `SHA256SUMS.txt`.
- Build tooling (electron-builder and its dependencies) has known advisories in `npm audit`;
  none of these packages are part of the shipped app (`npm audit --omit=dev` is clean).
