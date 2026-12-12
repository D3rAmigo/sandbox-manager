// Renders build/icon.svg to build/icon.png (512px) and build/icon.ico (16–256px PNG entries).
// Run with: npm run icon
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const dir = path.join(__dirname, '..', 'build')
const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8')

async function render(win, size) {
  await win.webContents.executeJavaScript(`document.body.innerHTML = ${JSON.stringify(svg.replace('<svg ', `<svg width="${size}" height="${size}" `))}`)
  await new Promise((r) => setTimeout(r, 150))
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: size, height: size })
  return img.resize({ width: size, height: size, quality: 'best' }).toPNG()
}

function ico(pngs) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(pngs.length, 4)
  const dirs = []
  let offset = 6 + 16 * pngs.length
  for (const { size, buf } of pngs) {
    const d = Buffer.alloc(16)
    d.writeUInt8(size >= 256 ? 0 : size, 0)
    d.writeUInt8(size >= 256 ? 0 : size, 1)
    d.writeUInt8(0, 2)
    d.writeUInt8(0, 3)
    d.writeUInt16LE(1, 4)
    d.writeUInt16LE(32, 6)
    d.writeUInt32LE(buf.length, 8)
    d.writeUInt32LE(offset, 12)
    offset += buf.length
    dirs.push(d)
  }
  return Buffer.concat([header, ...dirs, ...pngs.map((p) => p.buf)])
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 600, height: 600, show: false, frame: false, transparent: true, webPreferences: { offscreen: true } })
  await win.loadURL('data:text/html,<html><body style="margin:0;background:transparent"></body></html>')
  win.webContents.setZoomFactor(1)
  fs.writeFileSync(path.join(dir, 'icon.png'), await render(win, 512))
  const sizes = [16, 24, 32, 48, 64, 128, 256]
  const pngs = []
  for (const s of sizes) pngs.push({ size: s, buf: await render(win, s) })
  fs.writeFileSync(path.join(dir, 'icon.ico'), ico(pngs))
  console.log('icon.png + icon.ico written')
  app.quit()
})
