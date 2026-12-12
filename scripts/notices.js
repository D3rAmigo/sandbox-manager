// Writes THIRD_PARTY_NOTICES.txt: name, version, license and license text of every
// production dependency that ends up in the app (walks package.json dependencies recursively).
// Electron itself is listed too, because its runtime ships inside the executable.
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const own = require(path.join(root, 'package.json'))
const LICENSE_FILES = /^(licen[cs]e|copying|notice)(\.(md|txt|markdown))?$/i

/** Finds a package the way Node does, starting from the folder of the package that needs it. */
function locate(name, fromDir) {
  let dir = fromDir
  for (;;) {
    const candidate = path.join(dir, 'node_modules', name, 'package.json')
    if (fs.existsSync(candidate)) return path.dirname(candidate)
    const parent = path.dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
}

const found = new Map()
function walk(name, fromDir, recurse = true) {
  const dir = locate(name, fromDir)
  if (!dir) throw new Error(`dependency not installed: ${name}`)
  if (found.has(dir)) return
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
  found.set(dir, pkg)
  if (!recurse) return
  for (const dep of Object.keys(pkg.dependencies ?? {})) walk(dep, dir)
  for (const dep of Object.keys(pkg.optionalDependencies ?? {})) {
    if (locate(dep, dir)) walk(dep, dir)
  }
}
for (const dep of Object.keys(own.dependencies ?? {})) walk(dep, root)
// Only Electron's runtime ships (its own npm dependencies just download it);
// Chromium's licenses come with it as LICENSES.chromium.html next to the executable.
walk('electron', root, false)

const sections = [...found.entries()]
  .map(([dir, pkg]) => {
    const files = fs.readdirSync(dir).filter((f) => LICENSE_FILES.test(f))
    const text = files.map((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim()).join('\n\n')
    const license = typeof pkg.license === 'string' ? pkg.license : (pkg.license?.type ?? 'see package')
    return { id: `${pkg.name}@${pkg.version}`, license, repo: pkg.repository?.url ?? pkg.repository ?? pkg.homepage ?? '', text }
  })
  .sort((a, b) => a.id.localeCompare(b.id))

const rule = '-'.repeat(78)
const out = [
  `${own.productName} ${own.version} includes the following third-party software.`,
  'Docker Sandboxes (sbx) is not included; it is installed separately under its own license.',
  '',
  ...sections.flatMap((s) => [
    rule,
    `${s.id}  (${s.license})`,
    typeof s.repo === 'string' && s.repo ? s.repo : '',
    '',
    s.text || '(no license file in the package)',
    ''
  ])
].join('\n')

fs.writeFileSync(path.join(root, 'THIRD_PARTY_NOTICES.txt'), out.replace(/\r\n/g, '\n'))
console.log(`THIRD_PARTY_NOTICES.txt: ${sections.length} packages`)
