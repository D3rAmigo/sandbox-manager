// Runs electron-builder for the system it runs on, with its download caches inside the project
// folder, so packaging installs nothing outside it. Usage: node scripts/package.js [targets...]
// Default targets: Windows portable + nsis, macOS dmg + zip (Apple silicon), Linux deb.
// Linux AppImage (the portable format, no install needed) is built on request: node scripts/package.js AppImage.
// It never publishes: the Release workflow uploads the files to a draft release itself.
const { spawnSync } = require('node:child_process')
const path = require('node:path')

const root = path.join(__dirname, '..')
const env = {
  ...process.env,
  ELECTRON_BUILDER_CACHE: path.join(root, '.cache', 'electron-builder'),
  ELECTRON_CACHE: path.join(root, '.cache', 'electron')
}
// Electron downloads its binaries on first use (checked against its checksums.json), not on install;
// electron-builder packages from node_modules/electron/dist, so fetch them first on a fresh checkout.
const electronInstall = path.join(root, 'node_modules', 'electron', 'install.js')
const fetched = spawnSync(process.execPath, [electronInstall], { cwd: root, env, stdio: 'inherit' })
if (fetched.status !== 0) process.exit(fetched.status ?? 1)

const platforms = {
  win32: { flag: '--win', targets: ['portable', 'nsis'], arch: [] },
  darwin: { flag: '--mac', targets: ['dmg', 'zip'], arch: ['--arm64'] },
  linux: { flag: '--linux', targets: ['deb'], arch: [] }
}
const host = platforms[process.platform]
if (!host) {
  console.error(`Packaging is not set up for ${process.platform}.`)
  process.exit(1)
}
const targets = process.argv.slice(2)
const cli = path.join(root, 'node_modules', 'electron-builder', 'cli.js')
const args = [cli, host.flag, ...(targets.length ? targets : host.targets), ...host.arch, '--publish', 'never']
const r = spawnSync(process.execPath, args, { cwd: root, env, stdio: 'inherit' })
process.exit(r.status ?? 1)
