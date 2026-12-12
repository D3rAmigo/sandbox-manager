// Runs electron-builder with its download caches inside the project folder,
// so packaging installs nothing outside it. Usage: node scripts/package.js [targets...]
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

const targets = process.argv.slice(2)
const cli = path.join(root, 'node_modules', 'electron-builder', 'cli.js')
const r = spawnSync(process.execPath, [cli, '--win', ...(targets.length ? targets : ['portable', 'nsis']), '--publish', 'never'], {
  cwd: root,
  env,
  stdio: 'inherit'
})
process.exit(r.status ?? 1)
