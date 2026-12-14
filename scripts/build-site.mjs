// Builds the web site in docs/: the pages (English at the root, German in de/), the sitemap, and the shared
// header and footer of the two guide pages, whose text stays hand-written. Run with: npm run site
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const docs = join(root, 'docs')
const SITE = 'https://d3ramigo.github.io/sandbox-manager/'
const GH = 'https://github.com/D3rAmigo/sandbox-manager'
const SBX_RELEASES = 'https://github.com/docker/sbx-releases/releases/latest'
const TODAY = new Date().toISOString().slice(0, 10)

/** key → file per language (relative to docs/) */
const PAGES = {
  home: { en: 'index.html', de: 'de/index.html' },
  features: { en: 'features.html', de: 'de/funktionen.html' },
  desktop: { en: 'desktop.html', de: 'de/desktop.html' },
  download: { en: 'download.html', de: 'de/download.html' },
  guide: { en: 'guide.html', de: 'de/anleitung.html' },
  security: { en: 'security.html', de: 'de/sicherheit.html' },
  faq: { en: 'faq.html', de: 'de/faq.html' }
}

const ICONS = {
  terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3 21 2M17 6l3 3M14 9l2 2"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4M9 14h.01M15 14h.01"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  diff: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/>',
  plug: '<path d="M9 2v6M15 2v6M7 8h10v4a5 5 0 0 1-10 0zM12 17v5"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  download: '<path d="M12 3v12m0 0-4-4m4 4 4-4M4 21h16"/>',
  box: '<path d="m12 2 9 5v10l-9 5-9-5V7z"/><path d="m3 7 9 5 9-5M12 12v10"/>'
}
const icon = (name) =>
  `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`

const T = {
  en: {
    lang: 'en',
    locale: 'en_US',
    nav: { features: 'Features', desktop: 'Linux desktop', download: 'Download', guide: 'Guide', security: 'Security', faq: 'FAQ' },
    langName: 'Language',
    brandTitle: 'Sandbox Manager',
    footerTitles: { product: 'Product', docs: 'Documentation', project: 'Project' },
    footerLinks: {
      releases: 'Releases',
      changelog: 'Changelog',
      issues: 'Report a problem',
      source: 'Source code',
      license: 'License (MIT)',
      secpolicy: 'Security policy',
      sbxdocs: 'Docker Sandboxes docs'
    },
    disclaimer:
      '<strong>Not affiliated with Docker, Inc.</strong> Sandbox Manager is an independent open-source project (MIT license). “Docker” and “Docker Sandboxes” are trademarks of Docker, Inc. and are used here only to say which software this app works with.',
    platformLine: 'Windows 11 · macOS 14+ (Apple silicon) · Linux (Ubuntu 24.04+, Debian, Kali …)',
    os: 'Windows 11, macOS 14+ (Apple silicon), Linux (Debian-based, x64 and arm64)'
  },
  de: {
    lang: 'de',
    locale: 'de_DE',
    nav: { features: 'Funktionen', desktop: 'Linux-Desktop', download: 'Download', guide: 'Anleitung', security: 'Sicherheit', faq: 'FAQ' },
    langName: 'Sprache',
    brandTitle: 'Sandbox Manager',
    footerTitles: { product: 'Produkt', docs: 'Dokumentation', project: 'Projekt' },
    footerLinks: {
      releases: 'Releases',
      changelog: 'Änderungsprotokoll',
      issues: 'Problem melden',
      source: 'Quellcode',
      license: 'Lizenz (MIT)',
      secpolicy: 'Sicherheitsrichtlinie',
      sbxdocs: 'Docker-Sandboxes-Doku'
    },
    disclaimer:
      '<strong>Keine Verbindung zu Docker, Inc.</strong> Sandbox Manager ist ein unabhängiges Open-Source-Projekt (MIT-Lizenz). „Docker“ und „Docker Sandboxes“ sind Marken von Docker, Inc. und werden hier nur genannt, um zu sagen, mit welcher Software die App arbeitet.',
    platformLine: 'Windows 11 · macOS 14+ (Apple-Chip) · Linux (Ubuntu 24.04+, Debian, Kali …)',
    os: 'Windows 11, macOS 14+ (Apple-Chip), Linux (Debian-basiert, x64 und arm64)'
  }
}

const rel = (lang) => (lang === 'de' ? '../' : '')
const url = (key, lang) => SITE + PAGES[key][lang].replace(/index\.html$/, '')
/** Link from a page of `lang` to another page of the same language. */
const link = (key, lang, hash = '') => {
  const f = PAGES[key][lang]
  const target = lang === 'de' ? f.replace(/^de\//, '') : f
  return (target === 'index.html' ? (lang === 'de' ? './' : './') : target) + hash
}
const img = (lang, name) => (lang === 'de' ? `../images/de/${name}` : `images/${name}`)
const sharedImg = (lang, name) => (lang === 'de' ? `../images/${name}` : `images/${name}`)

function header(lang, key) {
  const t = T[lang]
  const order = ['features', 'desktop', 'download', 'guide', 'security', 'faq']
  const switchHref = (l) =>
    l === lang ? link(key, lang) : lang === 'de' ? `../${PAGES[key].en === 'index.html' ? '' : PAGES[key].en}` : PAGES[key].de.replace(/index\.html$/, '')
  return `<header>
    <div class="bar">
      <a class="brand" href="${link('home', lang)}"><img src="${rel(lang)}icon.png" alt="" width="28" height="28"><strong>${t.brandTitle}</strong></a>
      <nav aria-label="${lang === 'de' ? 'Hauptnavigation' : 'Main navigation'}">
        ${order.map((k) => `<a href="${link(k, lang)}"${k === key ? ' aria-current="page"' : ''}>${t.nav[k]}</a>`).join('\n        ')}
        <a href="${GH}">GitHub</a>
      </nav>
      <div class="langsw" role="group" aria-label="${t.langName}"><a href="${switchHref('de')}" hreflang="de" lang="de"${lang === 'de' ? ' aria-current="true"' : ''}>DE</a><a href="${switchHref('en')}" hreflang="en" lang="en"${lang === 'en' ? ' aria-current="true"' : ''}>EN</a></div>
    </div>
  </header>`
}

function footer(lang) {
  const t = T[lang]
  const f = t.footerLinks
  return `<footer>
    <div class="foot">
      <div class="foot-brand">
        <a class="brand" href="${link('home', lang)}"><img src="${rel(lang)}icon.png" alt="" width="28" height="28"><strong>${t.brandTitle}</strong></a>
        <p>${t.disclaimer}</p>
      </div>
      <div><h4>${t.footerTitles.product}</h4><ul>
        <li><a href="${link('features', lang)}">${t.nav.features}</a></li>
        <li><a href="${link('desktop', lang)}">${t.nav.desktop}</a></li>
        <li><a href="${link('download', lang)}">${t.nav.download}</a></li>
        <li><a href="${GH}/releases">${f.releases}</a></li>
      </ul></div>
      <div><h4>${t.footerTitles.docs}</h4><ul>
        <li><a href="${link('guide', lang)}">${t.nav.guide}</a></li>
        <li><a href="${link('security', lang)}">${t.nav.security}</a></li>
        <li><a href="${link('faq', lang)}">${t.nav.faq}</a></li>
        <li><a href="https://docs.docker.com/ai/sandboxes/">${f.sbxdocs}</a></li>
      </ul></div>
      <div><h4>${t.footerTitles.project}</h4><ul>
        <li><a href="${GH}">${f.source}</a></li>
        <li><a href="${GH}/blob/main/CHANGELOG.md">${f.changelog}</a></li>
        <li><a href="${GH}/issues">${f.issues}</a></li>
        <li><a href="${GH}/blob/main/LICENSE">${f.license}</a></li>
        <li><a href="${GH}/blob/main/SECURITY.md">${f.secpolicy}</a></li>
      </ul></div>
    </div>
  </footer>`
}

const LANG_SCRIPT = `<script>
    // The language switch keeps the section you are reading.
    for (const a of document.querySelectorAll('.langsw a')) a.addEventListener('click', () => { if (location.hash) a.href = a.href.split('#')[0] + location.hash })
  </script>`

function page(lang, key, { title, description, body, ogImage, ld }) {
  const t = T[lang]
  const canonical = url(key, lang)
  const alt = (l) => url(key, l)
  const og = SITE + (ogImage ?? (lang === 'de' ? 'images/de/overview.png' : 'images/overview.png'))
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <link rel="canonical" href="${canonical}">
  <link rel="alternate" hreflang="en" href="${alt('en')}">
  <link rel="alternate" hreflang="de" href="${alt('de')}">
  <link rel="alternate" hreflang="x-default" href="${alt('en')}">
  <link rel="icon" type="image/png" href="${rel(lang)}icon.png">
  <link rel="stylesheet" href="${rel(lang)}site.css">
  <meta name="theme-color" content="#161618">
  <meta name="google-site-verification" content="DHUMVWwYRhuRCE1jS6uZq4QlRKGniOENA7f-W4ko7a8">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="${t.locale}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${og}">
  <meta name="twitter:card" content="summary_large_image">${ld ? `\n  <script type="application/ld+json">\n  ${JSON.stringify(ld)}\n  </script>` : ''}
</head>
<body>
  ${header(lang, key)}
  <main>
${body}
  </main>
  ${footer(lang)}
  ${LANG_SCRIPT}
</body>
</html>
`
}

const shot = (src, alt, w = 1400, h = 886) => `<div class="shot"><img src="${src}" width="${w}" height="${h}" alt="${alt}"></div>`

// ---------------------------------------------------------------------------------------------------------
// Content

function featureCards(lang) {
  const en = lang === 'en'
  const c = (ic, h, p) => `<div class="card">${icon(ic)}<h3>${h}</h3><p>${p}</p></div>`
  return [
    c(
      'check',
      en ? 'Setup guide' : 'Einrichtungs-Assistent',
      en
        ? 'Installs Docker Sandboxes, signs you in to Docker and sets a network policy, checking each step live.'
        : 'Installiert Docker Sandboxes, meldet dich bei Docker an und legt eine Netzwerk-Policy fest – jeden Schritt prüft er live.'
    ),
    c(
      'bot',
      en ? 'All agents' : 'Alle Agents',
      en
        ? 'Claude Code, Codex, GitHub Copilot, Cursor, Devin, Docker Agent, Droid, Kiro, OpenCode or a plain shell.'
        : 'Claude Code, Codex, GitHub Copilot, Cursor, Devin, Docker Agent, Droid, Kiro, OpenCode oder eine einfache Shell.'
    ),
    c(
      'terminal',
      'Terminals',
      en
        ? 'As many agent and shell tabs as you like. Closing a tab never stops the sandbox.'
        : 'So viele Agent- und Shell-Tabs, wie du willst. Ein Tab zu schließen stoppt die Sandbox nie.'
    ),
    c(
      'key',
      en ? 'Access keys' : 'Zugänge',
      en
        ? 'Store API keys for all sandboxes or one. They go to sbx on stdin and are never shown or logged.'
        : 'Hinterlege API-Schlüssel für alle Sandboxes oder eine einzelne. Die Schlüssel gehen per stdin an sbx und werden nie angezeigt oder protokolliert.'
    ),
    c(
      'shield',
      en ? 'Network rules' : 'Netzwerkregeln',
      en
        ? 'Allow or deny hosts per sandbox or globally, answer approvals, publish ports, read the policy log bundled by domain.'
        : 'Erlaube oder sperre Hosts pro Sandbox oder global, beantworte Freigaben, veröffentliche Ports und lies das Policy-Log nach Domain gebündelt.'
    ),
    c(
      'monitor',
      en ? 'Linux desktop' : 'Linux-Desktop',
      en
        ? 'Programs with a window: an Xfce desktop with Firefox in its own window, reachable from this computer only.'
        : 'Programme mit Fenster: ein Xfce-Desktop mit Firefox in einem eigenen Fenster, nur von diesem Computer aus erreichbar.'
    ),
    c(
      'folder',
      en ? 'Files and changes' : 'Dateien und Änderungen',
      en
        ? 'Copy files in and out by drag and drop, and see what the agent changed as a colored diff. git runs inside the sandbox.'
        : 'Kopiere Dateien per Drag & Drop hinein und heraus und sieh als farbigen Diff, was der Agent geändert hat. git läuft in der Sandbox.'
    ),
    c(
      'bell',
      en ? 'Notifications' : 'Benachrichtigungen',
      en
        ? 'Get told when a sandbox waits for a network approval or an agent needs you, with an optional counter on the taskbar icon.'
        : 'Du erfährst, wenn eine Sandbox auf eine Netzwerk-Freigabe wartet oder ein Agent dich braucht – mit Zähler am Taskleisten-Symbol, wenn du willst.'
    ),
    c(
      'search',
      en ? 'Search and jump' : 'Suchen und springen',
      en
        ? 'Press Ctrl+K to jump to any sandbox, terminal or page, or to start an agent or a shell.'
        : 'Springe mit Strg+K zu jeder Sandbox, jedem Terminal und jeder Seite oder starte einen Agent oder eine Shell.'
    ),
    c(
      'plug',
      'MCP',
      en
        ? 'Connect MCP servers to your agents, remote by address or a local one on this PC, and see which ones are set up.'
        : 'Verbinde MCP-Server mit deinen Agents, entfernt per Adresse oder lokal auf diesem PC, und sieh, welche eingerichtet sind.'
    ),
    c(
      'lock',
      en ? 'Safe defaults' : 'Sichere Voreinstellungen',
      en
        ? 'Warnings before mounting your home folder, system folders or <code>.ssh</code>, or opening a port to the network.'
        : 'Warnungen, bevor du deinen Home-Ordner, Systemordner oder <code>.ssh</code> einbindest oder einen Port ins Netzwerk öffnest.'
    ),
    c(
      'diff',
      en ? 'Updates' : 'Updates',
      en
        ? 'Docker Sandboxes and the app itself update from the status menu. Nothing is downloaded before you click.'
        : 'Docker Sandboxes und die App selbst aktualisierst du im Statusmenü. Es wird nichts geladen, bevor du klickst.'
    )
  ].join('\n          ')
}

function homePage(lang) {
  const en = lang === 'en'
  const t = T[lang]
  const body = `
    <section class="hero">
      <div class="wrap">
        <p class="eyebrow">${en ? 'Free and open source' : 'Kostenlos und quelloffen'}</p>
        <h1>${en ? 'Docker Sandboxes,<br>without the command line' : 'Docker Sandboxes,<br>ohne Kommandozeile'}</h1>
        <p class="lead">${en ? 'Run AI coding agents like Claude Code, Codex or Copilot in isolated microVMs – and manage everything with a few clicks instead of <code>sbx</code> commands.' : 'Betreibe KI-Coding-Agents wie Claude Code, Codex oder Copilot in isolierten microVMs – und verwalte alles mit ein paar Klicks statt mit <code>sbx</code>-Befehlen.'}</p>
        <div class="buttons">
          <a class="btn primary" href="${link('download', lang)}">${icon('download')}${en ? 'Download' : 'Herunterladen'}</a>
          <a class="btn" href="${link('guide', lang)}">${en ? 'Read the guide' : 'Anleitung lesen'}</a>
          <a class="btn" href="${GH}">GitHub</a>
        </div>
        <p class="platforms">${t.platformLine}</p>
        ${shot(img(lang, 'overview.png'), en ? 'Sandbox Manager showing four sandboxes with their agents, status and workspaces' : 'Sandbox Manager mit vier Sandboxes, ihren Agents, ihrem Status und ihren Arbeitsordnern')}
      </div>
    </section>

    <section class="band">
      <div class="wrap">
        <div class="pillars">
          <div>${icon('box')}<h3>${en ? 'Agents in isolation' : 'Agents in Isolation'}</h3><p>${en ? 'Every sandbox is its own microVM. An agent can only touch the folders you share with it.' : 'Jede Sandbox ist eine eigene microVM. Ein Agent erreicht nur die Ordner, die du mit ihm teilst.'}</p></div>
          <div>${icon('shield')}<h3>${en ? 'You stay in control' : 'Du behältst die Kontrolle'}</h3><p>${en ? 'See and steer network access, keys, ports and files in one place – with every command in the activity log.' : 'Sieh Netzwerkzugriff, Schlüssel, Ports und Dateien an einem Ort und steuere sie – jeder Befehl steht im Aktivitätsprotokoll.'}</p></div>
          <div>${icon('monitor')}<h3>${en ? 'Even with a window' : 'Auch mit Fenster'}</h3><p>${en ? 'Need a program with a graphical interface? Open a full Linux desktop in its own window.' : 'Ein Programm mit grafischer Oberfläche nötig? Öffne einen vollständigen Linux-Desktop in einem eigenen Fenster.'}</p></div>
        </div>
      </div>
    </section>

    <section id="desktop-teaser">
      <div class="wrap split">
        <div>
          <p class="eyebrow">${en ? 'New: Linux desktop' : 'Neu: Linux-Desktop'}</p>
          <h2>${en ? 'A Linux desktop, one click away' : 'Ein Linux-Desktop, einen Klick entfernt'}</h2>
          <p>${en ? 'Create a sandbox of the kind <em>Linux desktop</em> and press <strong>Desktop</strong>: an Xfce desktop with Firefox, a dark theme and a plain wallpaper opens in its own window – inside a microVM, reachable from your computer only and protected by a new password every time.' : 'Lege eine Sandbox der Art <em>Linux-Desktop</em> an und drücke <strong>Desktop</strong>: Ein Xfce-Desktop mit Firefox, dunklem Theme und schlichtem Hintergrundbild öffnet sich in einem eigenen Fenster – in einer microVM, nur von deinem Computer aus erreichbar und bei jedem Öffnen mit neuem Passwort geschützt.'}</p>
          <p><a class="more" href="${link('desktop', lang)}">${en ? 'More about the Linux desktop' : 'Mehr zum Linux-Desktop'} →</a></p>
        </div>
        <div><img src="${sharedImg(lang, 'desktop.png')}" width="1600" height="900" alt="${en ? 'The Linux desktop of a sandbox with Firefox and a terminal' : 'Der Linux-Desktop einer Sandbox mit Firefox und einem Terminal'}" loading="lazy"></div>
      </div>
    </section>

    <section id="features">
      <div class="wrap">
        <h2>${en ? 'Everything sbx does, in one window' : 'Alles, was sbx kann, in einem Fenster'}</h2>
        <p class="lead">${en ? 'Sandbox Manager is a front end for <a href="https://docs.docker.com/ai/sandboxes/">Docker Sandboxes</a> (<code>sbx</code>). Every button runs an <code>sbx</code> command you could also type yourself, and the activity log shows each one.' : 'Sandbox Manager ist eine Oberfläche für <a href="https://docs.docker.com/ai/sandboxes/">Docker Sandboxes</a> (<code>sbx</code>). Jeder Knopf führt einen <code>sbx</code>-Befehl aus, den du auch selbst tippen könntest, und das Aktivitätsprotokoll zeigt jeden einzelnen.'}</p>
        <div class="grid">
          ${featureCards(lang).split('\n          ').slice(0, 6).join('\n          ')}
        </div>
        <p class="center"><a class="more" href="${link('features', lang)}">${en ? 'All features' : 'Alle Funktionen'} →</a></p>
      </div>
    </section>

    <section class="band" id="start">
      <div class="wrap">
        <h2>${en ? 'Ready in three steps' : 'In drei Schritten startklar'}</h2>
        <ol class="steps">
          <li><h3>${en ? 'Install the app' : 'App installieren'}</h3><p>${en ? 'Download the file for Windows, macOS or Linux. No admin rights are needed on Windows.' : 'Lade die Datei für Windows, macOS oder Linux herunter. Unter Windows brauchst du keine Administratorrechte.'}</p></li>
          <li><h3>${en ? 'Follow the setup guide' : 'Dem Assistenten folgen'}</h3><p>${en ? 'It installs Docker Sandboxes, signs you in and sets a network policy – and checks every step live.' : 'Er installiert Docker Sandboxes, meldet dich an und legt eine Netzwerk-Policy fest – und prüft jeden Schritt live.'}</p></li>
          <li><h3>${en ? 'Create a sandbox' : 'Sandbox anlegen'}</h3><p>${en ? 'Pick an agent, a shell or a Linux desktop, choose a project folder and start working.' : 'Wähle einen Agent, eine Shell oder einen Linux-Desktop, such einen Projektordner aus und leg los.'}</p></li>
        </ol>
      </div>
    </section>

    <section id="download-teaser">
      <div class="wrap">
        <h2>${en ? 'Available for your system' : 'Für dein System'}</h2>
        <div class="oscards">
          <div class="card"><h3>Windows 11</h3><p>${en ? 'Installer per user (no admin rights) or portable.' : 'Installer pro Benutzer (ohne Administratorrechte) oder portabel.'}</p></div>
          <div class="card"><h3>macOS 14+</h3><p>${en ? 'For Apple silicon, as a disk image.' : 'Für Apple-Chips, als Disk-Image.'}</p></div>
          <div class="card"><h3>Linux</h3><p>${en ? '<code>.deb</code> for Ubuntu 24.04+ and other Debian-based systems, or a portable <code>.AppImage</code> built on Debian 13; x64 and arm64.' : '<code>.deb</code> für Ubuntu 24.04+ und andere Debian-basierte Systeme oder ein portables <code>.AppImage</code>, gebaut auf Debian 13; x64 und arm64.'}</p></div>
        </div>
        <div class="buttons left"><a class="btn primary" href="${link('download', lang)}">${en ? 'Go to the download page' : 'Zur Download-Seite'}</a></div>
      </div>
    </section>`
  return page(lang, 'home', {
    title: en ? 'Sandbox Manager – desktop app for Docker Sandboxes (sbx)' : 'Sandbox Manager – Desktop-App für Docker Sandboxes (sbx)',
    description: en
      ? 'Free, open-source desktop app for Docker Sandboxes (sbx) on Windows, macOS and Linux. Create and manage sandboxes for AI coding agents like Claude Code, Codex and Copilot, open agent terminals, store access keys, control network rules and run a Linux desktop – without typing sbx commands.'
      : 'Kostenlose Open-Source-Desktop-App für Docker Sandboxes (sbx) unter Windows, macOS und Linux. Lege Sandboxes für KI-Coding-Agents wie Claude Code, Codex und Copilot an, öffne Agent-Terminals, hinterlege Zugänge, steuere Netzwerkregeln und betreibe einen Linux-Desktop – ohne sbx-Befehle zu tippen.',
    body,
    ld: {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'Sandbox Manager',
      description: en
        ? 'Desktop app for Docker Sandboxes (sbx): sandboxes for AI coding agents, agent terminals, access keys, network rules and a Linux desktop.'
        : 'Desktop-App für Docker Sandboxes (sbx): Sandboxes für KI-Coding-Agents, Agent-Terminals, Zugänge, Netzwerkregeln und ein Linux-Desktop.',
      applicationCategory: 'DeveloperApplication',
      operatingSystem: t.os,
      license: 'https://opensource.org/licenses/MIT',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      downloadUrl: `${GH}/releases/latest`,
      codeRepository: GH,
      screenshot: `${SITE}images/overview.png`
    }
  })
}

function featuresPage(lang) {
  const en = lang === 'en'
  const split = (flip, src, alt, h, p) => `
        <div class="split${flip ? ' flip' : ''}">
          <div><img src="${src}" width="1400" height="886" alt="${alt}" loading="lazy"></div>
          <div><h3>${h}</h3><p>${p}</p></div>
        </div>`
  const body = `
    <section class="pagehead">
      <div class="wrap">
        <p class="eyebrow">${en ? 'Features' : 'Funktionen'}</p>
        <h1>${en ? 'Everything sbx does, in one window' : 'Alles, was sbx kann, in einem Fenster'}</h1>
        <p class="lead">${en ? 'Every button runs an <code>sbx</code> command you could also type yourself – and the activity log shows each one.' : 'Jeder Knopf führt einen <code>sbx</code>-Befehl aus, den du auch selbst tippen könntest – und das Aktivitätsprotokoll zeigt jeden einzelnen.'}</p>
      </div>
    </section>
    <section>
      <div class="wrap">
        ${split(false, img(lang, 'create.png'), en ? 'New sandbox dialog asking whether to create a coding agent, a shell or a Linux desktop' : 'Dialog „Neue Sandbox“ mit der Frage, ob ein Coding-Agent, eine Shell oder ein Linux-Desktop angelegt werden soll', en ? 'New sandbox in seconds' : 'Neue Sandbox in Sekunden', en ? 'First choose what you want: a coding agent, a plain shell or a Linux desktop. Then pick a name and a project folder, and for an agent which one. The dialog explains each agent, which access it needs and whether that access is already stored. Extra read-only folders, CPUs, memory and ports are optional.' : 'Wähle zuerst, was du willst: einen Coding-Agent, eine einfache Shell oder einen Linux-Desktop. Dann Name und Projektordner und bei einem Agent, welcher. Der Dialog erklärt jeden Agent, welchen Zugang er braucht und ob dieser schon hinterlegt ist. Zusätzliche schreibgeschützte Ordner, CPUs, Arbeitsspeicher und Ports sind optional.')}
        ${split(true, img(lang, 'terminal.png'), en ? 'Terminal tab with a shell inside a sandbox' : 'Terminal-Tab mit einer Shell in einer Sandbox', en ? 'Agents and shells in tabs' : 'Agents und Shells in Tabs', en ? 'Start or continue the agent, open bash (also as root) or run a single command. Links in the terminal open in your browser.' : 'Starte oder setze den Agent fort, öffne bash (auch als root) oder führe einen einzelnen Befehl aus. Links im Terminal öffnen sich in deinem Browser.')}
        ${split(false, img(lang, 'network.png'), en ? 'Network page with a pending approval, sandbox rules and global rules' : 'Netzwerk-Seite mit einer offenen Freigabe, Sandbox-Regeln und globalen Regeln', en ? 'See and control network access' : 'Netzwerkzugriff sehen und steuern', en ? 'Pending approvals, rules per sandbox and global rules in one place. The policy log bundles requests by domain, so a program that talks to many hosts of one service takes a single row. Global changes need an extra confirmation.' : 'Offene Freigaben, Regeln pro Sandbox und globale Regeln an einem Ort. Das Policy-Log bündelt Anfragen nach Domain: Ein Programm, das mit vielen Hosts eines Dienstes spricht, braucht nur eine Zeile. Globale Änderungen brauchen eine zusätzliche Bestätigung.')}
        ${split(
          true,
          img(lang, 'netlog.png'),
          en ? 'Policy log bundled by domain, with Allow all for a group' : 'Policy-Log nach Domain gebündelt, mit „Alle erlauben“ für eine Gruppe',
          en ? 'One row per service, not per host' : 'Eine Zeile pro Dienst, nicht pro Host',
          en
            ? 'A program such as Firefox talks to many hosts of the same service. The policy log bundles them by domain: open a row to see every host, and allow one host or the hosts of a group in one click. Allow all allows exactly the hosts you see, never a wildcard.'
            : 'Ein Programm wie Firefox spricht mit vielen Hosts desselben Dienstes. Das Policy-Log bündelt sie nach Domain: Klappe eine Zeile auf, um jeden Host zu sehen, und erlaube einen Host oder die Hosts einer Gruppe mit einem Klick. „Alle erlauben“ erlaubt genau die Hosts, die du siehst, nie einen Platzhalter.'
        )}
        ${split(false, img(lang, 'access.png'), en ? 'Access page with stored keys' : 'Zugänge-Seite mit hinterlegten Schlüsseln', en ? 'Keys that stay private' : 'Schlüssel, die privat bleiben', en ? 'Store API keys for all sandboxes or for one. They go to sbx on stdin, so the app never stores, shows or logs them.' : 'Hinterlege API-Schlüssel für alle Sandboxes oder für eine. Die Schlüssel gehen per stdin an sbx, die App speichert, zeigt oder protokolliert sie also nie.')}
        ${split(true, img(lang, 'changes.png'), en ? 'Changes tab with four changed files and a diff' : 'Änderungen-Tab mit vier geänderten Dateien und einem Diff', en ? 'See what the agent changed' : 'Sehen, was der Agent geändert hat', en ? 'The Changes tab shows a colored diff against the last commit, and the Files tab lets you copy files in and out by drag and drop. git runs inside the sandbox, never on your computer.' : 'Der Tab „Änderungen“ zeigt einen farbigen Diff gegenüber dem letzten Commit, und im Tab „Dateien“ kopierst du Dateien per Drag & Drop hinein und heraus. git läuft in der Sandbox, nie auf deinem Computer.')}
        ${split(false, img(lang, 'status.png'), en ? 'Status menu with Docker sign-in, sbx version and updates' : 'Statusmenü mit Docker-Anmeldung, sbx-Version und Updates', en ? 'Status and updates at a glance' : 'Status und Updates auf einen Blick', en ? 'Docker sign-in, sbx version and daemon, and updates of Docker Sandboxes and the app itself. The Windows installer and the Linux package update on a click.' : 'Docker-Anmeldung, sbx-Version und Daemon sowie Updates von Docker Sandboxes und der App selbst. Der Windows-Installer und das Linux-Paket aktualisieren sich mit einem Klick.')}
      </div>
    </section>
    <section class="band">
      <div class="wrap">
        <h2>${en ? 'And more' : 'Und mehr'}</h2>
        <div class="grid">
          ${featureCards(lang)}
        </div>
        <p class="center"><a class="more" href="${link('guide', lang)}">${en ? 'Every page explained in the guide' : 'Jede Seite erklärt in der Anleitung'} →</a></p>
      </div>
    </section>`
  return page(lang, 'features', {
    title: en ? 'Features – Sandbox Manager' : 'Funktionen – Sandbox Manager',
    description: en
      ? 'What Sandbox Manager does: setup guide, all coding agents, terminals, access keys, network rules, files and changes, a Linux desktop, notifications and updates for Docker Sandboxes (sbx).'
      : 'Was Sandbox Manager kann: Einrichtungs-Assistent, alle Coding-Agents, Terminals, Zugänge, Netzwerkregeln, Dateien und Änderungen, Linux-Desktop, Benachrichtigungen und Updates für Docker Sandboxes (sbx).',
    body
  })
}

function desktopPage(lang) {
  const en = lang === 'en'
  const body = `
    <section class="pagehead">
      <div class="wrap">
        <p class="eyebrow">${en ? 'Linux desktop' : 'Linux-Desktop'}</p>
        <h1>${en ? 'A full Linux desktop in a sandbox' : 'Ein vollständiger Linux-Desktop in einer Sandbox'}</h1>
        <p class="lead">${en ? 'For programs with a graphical interface: Xfce with Firefox, a dark theme and a plain wallpaper, in its own window – inside a microVM.' : 'Für Programme mit grafischer Oberfläche: Xfce mit Firefox, dunklem Theme und schlichtem Hintergrundbild in einem eigenen Fenster – innerhalb einer microVM.'}</p>
        <div class="shot wide"><img src="${sharedImg(lang, 'desktop.png')}" width="1600" height="900" alt="${en ? 'The Linux desktop of a sandbox with Firefox and a terminal' : 'Der Linux-Desktop einer Sandbox mit Firefox und einem Terminal'}"></div>
      </div>
    </section>

    <section>
      <div class="wrap">
        <h2>${en ? 'What you get' : 'Was du bekommst'}</h2>
        <div class="grid two">
          <div class="card">${icon('monitor')}<h3>${en ? 'A ready desktop' : 'Ein fertiger Desktop'}</h3><p>${en ? 'Xfce with a dock, a dark theme (Arc-Dark), Papirus icons, a wallpaper that says “Linux Sandbox” and a fixed 1600×900 screen that is scaled to the window.' : 'Xfce mit Dock, dunklem Theme (Arc-Dark), Papirus-Symbolen, einem Hintergrundbild mit der Aufschrift „Linux Sandbox“ und festem 1600×900-Bildschirm, der ans Fenster angepasst wird.'}</p></div>
          <div class="card">${icon('globe')}<h3>Firefox</h3><p>${en ? 'A working browser from the start, without welcome pages or telemetry. It reaches only what the sandbox’s network rules allow.' : 'Ein funktionierender Browser von Anfang an, ohne Willkommensseiten und Telemetrie. Er erreicht nur, was die Netzwerkregeln der Sandbox erlauben.'}</p></div>
          <div class="card">${icon('folder')}<h3>${en ? 'File manager and terminal' : 'Dateimanager und Terminal'}</h3><p>${en ? 'Thunar and the Xfce terminal open with one click – no questions about which program to use.' : 'Thunar und das Xfce-Terminal öffnen sich mit einem Klick – ohne Rückfrage, welches Programm genommen werden soll.'}</p></div>
          <div class="card">${icon('folder')}<h3>${en ? 'Your project folder' : 'Dein Projektordner'}</h3><p>${en ? 'The shared folder is an icon on the desktop and a <strong>Workspace</strong> entry in the file manager. Programs from the dock start in it, and what you save there is on your computer at once.' : 'Der freigegebene Ordner liegt als Symbol auf dem Desktop und als Eintrag <strong>Workspace</strong> im Dateimanager. Programme aus dem Dock starten darin, und was du dort speicherst, ist sofort auf deinem Rechner.'}</p></div>
          <div class="card">${icon('file')}<h3>${en ? 'Text editor and clipboard' : 'Texteditor und Zwischenablage'}</h3><p>${en ? 'Mousepad is installed. Text goes between your computer and the desktop through the clipboard panel at the window’s left edge.' : 'Mousepad ist installiert. Text wandert über das Zwischenablage-Feld am linken Fensterrand zwischen deinem Rechner und dem Desktop.'}</p></div>
          <div class="card">${icon('box')}<h3>${en ? 'Install what you need' : 'Installiere, was du brauchst'}</h3><p>${en ? 'Open the terminal and use <code>sudo apt install …</code> for more programs.' : 'Öffne das Terminal und nutze <code>sudo apt install …</code> für weitere Programme.'}</p></div>
        </div>
      </div>
    </section>

    <section class="band">
      <div class="wrap">
        <h2>${en ? 'How it works' : 'So funktioniert es'}</h2>
        <ol class="steps">
          <li><h3>${en ? 'Create the sandbox' : 'Sandbox anlegen'}</h3><p>${en ? 'Choose <strong>New sandbox</strong> and the kind <strong>Linux desktop</strong>, then give it a name.' : 'Wähle <strong>Neue Sandbox</strong> und die Art <strong>Linux-Desktop</strong>, dann gib ihr einen Namen.'}</p></li>
          <li><h3>${en ? 'Wait once for the template' : 'Einmal auf die Vorlage warten'}</h3><p>${en ? 'The first time, the app builds a template for all desktops. That takes a few minutes and needs several hundred MB; later desktops start from it.' : 'Beim ersten Mal baut die App eine Vorlage für alle Desktops. Das dauert einige Minuten und braucht einige hundert MB; spätere Desktops starten davon.'}</p></li>
          <li><h3>${en ? 'Press Desktop' : 'Desktop drücken'}</h3><p>${en ? 'The desktop opens in its own window. Closing the window does not stop the sandbox.' : 'Der Desktop öffnet sich in einem eigenen Fenster. Das Fenster zu schließen stoppt die Sandbox nicht.'}</p></li>
        </ol>
      </div>
    </section>

    <section>
      <div class="wrap">
        <h2>${en ? 'Built to be safe' : 'Auf Sicherheit gebaut'}</h2>
        <ul class="checks">
          <li>${en ? 'The VNC server listens only inside the sandbox. Only the web viewer (noVNC) is published, and only on <code>127.0.0.1</code>: other devices on your network cannot reach the desktop.' : 'Der VNC-Server lauscht nur innerhalb der Sandbox. Nur der Web-Viewer (noVNC) wird veröffentlicht, und zwar nur auf <code>127.0.0.1</code>: Andere Geräte in deinem Netzwerk erreichen den Desktop nicht.'}</li>
          <li>${en ? 'Every time the desktop opens, the app sets a new random password.' : 'Bei jedem Öffnen setzt die App ein neues zufälliges Passwort.'}</li>
          <li>${en ? 'The desktop window has no access to the app and gets no permissions such as camera or microphone.' : 'Das Desktop-Fenster hat keinen Zugriff auf die App und bekommt keine Berechtigungen wie Kamera oder Mikrofon.'}</li>
          <li>${en ? 'Building the template allows <code>deb.debian.org</code> for the build sandbox only, and the build sandbox is deleted afterwards.' : 'Beim Bau der Vorlage ist <code>deb.debian.org</code> nur für die Bau-Sandbox erlaubt, und die Bau-Sandbox wird danach gelöscht.'}</li>
        </ul>
        <div class="note">${en ? 'Like every sandbox, the desktop needs hardware virtualization (on Linux: KVM). Details and troubleshooting are in the <a href="' + link('guide', lang, '#desktop') + '">guide</a>.' : 'Wie jede Sandbox braucht der Desktop Hardware-Virtualisierung (unter Linux: KVM). Details und Fehlerbehebung stehen in der <a href="' + link('guide', lang, '#desktop') + '">Anleitung</a>.'}</div>
      </div>
    </section>`
  return page(lang, 'desktop', {
    title: en ? 'Linux desktop in a sandbox – Sandbox Manager' : 'Linux-Desktop in einer Sandbox – Sandbox Manager',
    description: en
      ? 'Run a full Linux desktop (Xfce with Firefox) in a Docker Sandboxes microVM with Sandbox Manager: its own window, reachable from your computer only, a new password every time.'
      : 'Betreibe mit Sandbox Manager einen vollständigen Linux-Desktop (Xfce mit Firefox) in einer Docker-Sandboxes-microVM: eigenes Fenster, nur von deinem Computer erreichbar, bei jedem Öffnen neues Passwort.',
    body,
    ogImage: 'images/desktop.png'
  })
}

function downloadPage(lang) {
  const en = lang === 'en'
  const body = `
    <section class="pagehead">
      <div class="wrap">
        <p class="eyebrow">Download</p>
        <h1>${en ? 'Get Sandbox Manager' : 'Sandbox Manager herunterladen'}</h1>
        <p class="lead">${en ? 'Get the file for your system from the <a href="' + GH + '/releases/latest">latest release</a>. The app needs Docker Sandboxes (<code>sbx</code>), which it can install for you on Windows and macOS. A free Docker account is enough to sign in.' : 'Lade die Datei für dein System vom <a href="' + GH + '/releases/latest">neuesten Release</a> herunter. Die App braucht Docker Sandboxes (<code>sbx</code>), das sie unter Windows und macOS für dich installieren kann. Zum Anmelden reicht ein kostenloses Docker-Konto.'}</p>
        <div class="buttons left"><a class="btn primary" href="${GH}/releases/latest">${icon('download')}${en ? 'Latest release on GitHub' : 'Neuester Release auf GitHub'}</a></div>
      </div>
    </section>

    <section>
      <div class="wrap">
        <h2 id="windows">Windows 11</h2>
        <p><code>SandboxManager-Setup-&lt;${en ? 'version' : 'Version'}&gt;.exe</code> – ${en ? 'installs for your user, no admin rights. The setup guide checks that the Windows hypervisor runs and offers to switch it on (Windows then asks for administrator rights and needs a restart). If Docker Sandboxes is missing, the app asks first and then installs it with winget (you accept Docker’s license there).' : 'installiert für deinen Benutzer, ohne Administratorrechte. Der Einrichtungs-Assistent prüft, ob der Windows-Hypervisor läuft, und bietet an, ihn einzuschalten (Windows fragt dann nach Administratorrechten und braucht einen Neustart). Fehlt Docker Sandboxes, fragt die App zuerst nach und installiert es dann mit winget (Dockers Lizenz bestätigst du dort).'}</p>
        <p><code>SandboxManager-&lt;${en ? 'version' : 'Version'}&gt;-portable.exe</code> – ${en ? 'runs without installing.' : 'läuft ohne Installation.'}</p>
        <div class="note">${en ? 'The files are not code-signed yet. Windows therefore shows “Windows protected your PC”: click <strong>More info</strong>, then <strong>Run anyway</strong>.' : 'Die Dateien sind noch nicht codesigniert. Windows zeigt deshalb „Der Computer wurde durch Windows geschützt“: Klicke auf <strong>Weitere Informationen</strong>, dann auf <strong>Trotzdem ausführen</strong>.'}</div>

        <h2 id="macos">macOS 14+ (${en ? 'Apple silicon' : 'Apple-Chip'})</h2>
        <p><code>SandboxManager-&lt;${en ? 'version' : 'Version'}&gt;-mac-arm64.dmg</code> – ${en ? 'open it and drag the app to Applications. The app can install Docker Sandboxes with Homebrew if it is missing.' : 'öffne die Datei und ziehe die App in „Programme“. Die App kann Docker Sandboxes mit Homebrew installieren, falls es fehlt.'}</p>
        <div class="note">${en ? 'The app is signed ad hoc but not notarized by Apple, so macOS refuses the first start: open <strong>System Settings → Privacy &amp; Security</strong> and click <strong>Open Anyway</strong> next to Sandbox Manager.' : 'Die App ist ad hoc signiert, aber nicht von Apple notarisiert, deshalb verweigert macOS den ersten Start: Öffne <strong>Systemeinstellungen → Datenschutz &amp; Sicherheit</strong> und klicke neben Sandbox Manager auf <strong>Trotzdem öffnen</strong>.'}</div>

        <h2 id="linux">Linux</h2>
        <p>${en ? 'For <strong>Ubuntu 24.04 or later</strong> and other <strong>Debian-based systems</strong> such as Debian, Kali or Mint (x64 and arm64). Docker officially supports Docker Sandboxes on Ubuntu 24.04+; on other systems it works with the package from Docker’s releases, as described below.' : 'Für <strong>Ubuntu 24.04 oder neuer</strong> und andere <strong>Debian-basierte Systeme</strong> wie Debian, Kali oder Mint (x64 und arm64). Docker unterstützt Docker Sandboxes offiziell unter Ubuntu 24.04+; auf anderen Systemen funktioniert es mit dem Paket aus Dockers Releases, wie unten beschrieben.'}</p>
        <h3>${en ? '1. Install the app' : '1. App installieren'}</h3>
        <pre><code>sudo apt install ./SandboxManager-&lt;${en ? 'version' : 'Version'}&gt;-linux-&lt;arch&gt;.deb</code></pre>
        <p>${en ? '<strong>Portable instead (AppImage):</strong> <code>SandboxManager-&lt;version&gt;-linux-&lt;arch&gt;.AppImage</code> is built on Debian 13 and needs no installation. Make it executable and start it. On Debian 13 and Ubuntu 24.04 it needs FUSE 2 (<code>sudo apt install libfuse2t64</code>); without it start it with <code>--appimage-extract-and-run</code>. The AppImage does not update itself: the app only points to the new release.' : '<strong>Stattdessen portabel (AppImage):</strong> <code>SandboxManager-&lt;Version&gt;-linux-&lt;arch&gt;.AppImage</code> ist auf Debian 13 gebaut und braucht keine Installation. Ausführbar machen und starten. Auf Debian 13 und Ubuntu 24.04 braucht es FUSE 2 (<code>sudo apt install libfuse2t64</code>); ohne startest du es mit <code>--appimage-extract-and-run</code>. Das AppImage aktualisiert sich nicht selbst: Die App verweist nur auf den neuen Release.'}</p>
        <pre><code>chmod +x SandboxManager-&lt;${en ? 'version' : 'Version'}&gt;-linux-&lt;arch&gt;.AppImage
./SandboxManager-&lt;${en ? 'version' : 'Version'}&gt;-linux-&lt;arch&gt;.AppImage</code></pre>
        <h3>${en ? '2. Install Docker Sandboxes' : '2. Docker Sandboxes installieren'}</h3>
        <p>${en ? 'On Ubuntu 24.04 or later, as Docker describes it:' : 'Unter Ubuntu 24.04 oder neuer, wie Docker es beschreibt:'}</p>
        <pre><code>curl -fsSL https://get.docker.com | sudo REPO_ONLY=1 sh
sudo apt update
sudo apt install docker-sbx</code></pre>
        <p>${en ? 'On Debian, Kali, Mint and similar systems that script often sets up the wrong repository. Download the matching <code>DockerSandboxes-linux-&lt;arch&gt;-ubuntu2604.deb</code> from the <a href="' + SBX_RELEASES + '">Docker Sandboxes releases</a> and install it:' : 'Auf Debian, Kali, Mint und ähnlichen Systemen richtet dieses Skript oft das falsche Repository ein. Lade stattdessen die passende <code>DockerSandboxes-linux-&lt;arch&gt;-ubuntu2604.deb</code> aus den <a href="' + SBX_RELEASES + '">Docker-Sandboxes-Releases</a> herunter und installiere sie:'}</p>
        <pre><code>sudo apt install ./DockerSandboxes-linux-amd64-ubuntu2604.deb</code></pre>
        <p>${en ? 'On an ARM computer use <code>arm64</code> instead of <code>amd64</code>. If that file does not fit, try the <code>ubuntu2404</code> one.' : 'Auf einem ARM-Computer nimm <code>arm64</code> statt <code>amd64</code>. Passt diese Datei nicht, probiere die <code>ubuntu2404</code>-Datei.'}</p>
        <h3>${en ? '3. Enable KVM' : '3. KVM aktivieren'}</h3>
        <p>${en ? 'Local sandboxes need hardware virtualization (KVM), and your user must be in the <code>kvm</code> group. Sign out and in again after adding yourself.' : 'Lokale Sandboxes brauchen Hardware-Virtualisierung (KVM), und dein Benutzer muss in der Gruppe <code>kvm</code> sein. Melde dich nach dem Hinzufügen ab und wieder an.'}</p>
        <div class="note">${en ? 'The package sets up Electron’s sandbox (an AppArmor profile on Ubuntu 24.04).' : 'Das Paket richtet die Sandbox von Electron ein (unter Ubuntu 24.04 ein AppArmor-Profil).'}</div>
      </div>
    </section>

    <section class="band">
      <div class="wrap">
        <h2>${en ? 'Good to know' : 'Gut zu wissen'}</h2>
        <div class="grid">
          <div class="card">${icon('check')}<h3>${en ? 'Check the files' : 'Dateien prüfen'}</h3><p>${en ? 'Every release lists SHA-256 checksums of all files in <code>SHA256SUMS.txt</code>.' : 'Jeder Release listet die SHA-256-Prüfsummen aller Dateien in <code>SHA256SUMS.txt</code>.'}</p></div>
          <div class="card">${icon('diff')}<h3>${en ? 'Updates' : 'Updates'}</h3><p>${en ? 'A new release shows up in the status menu. The Windows installer and the Linux package install it on a click; nothing is downloaded before you click.' : 'Ein neuer Release erscheint im Statusmenü. Der Windows-Installer und das Linux-Paket installieren ihn mit einem Klick; vor deinem Klick wird nichts geladen.'}</p></div>
          <div class="card">${icon('lock')}<h3>${en ? 'Uninstall' : 'Deinstallieren'}</h3><p>${en ? 'Windows: Settings → Apps. macOS: move the app to the Trash. Linux: <code>sudo apt remove sandbox-manager</code>. Your sandboxes stay.' : 'Windows: Einstellungen → Apps. macOS: Ziehe die App in den Papierkorb. Linux: <code>sudo apt remove sandbox-manager</code>. Deine Sandboxes bleiben erhalten.'}</p></div>
        </div>
        <p class="center">${en ? 'Next: the <a href="' + link('guide', lang, '#setup') + '">setup guide</a> walks you through the first start.' : 'Weiter geht es mit dem <a href="' + link('guide', lang, '#setup') + '">Einrichtungs-Assistenten</a> in der Anleitung.'}</p>
      </div>
    </section>`
  return page(lang, 'download', {
    title: en ? 'Download and install – Sandbox Manager' : 'Download und Installation – Sandbox Manager',
    description: en
      ? 'Download Sandbox Manager for Windows 11, macOS 14+ (Apple silicon) and Linux (Ubuntu 24.04+, Debian, Kali and other Debian-based systems) and set up Docker Sandboxes.'
      : 'Sandbox Manager für Windows 11, macOS 14+ (Apple-Chip) und Linux (Ubuntu 24.04+, Debian, Kali und andere Debian-basierte Systeme) herunterladen und Docker Sandboxes einrichten.',
    body
  })
}

function securityPage(lang) {
  const en = lang === 'en'
  const item = (ic, h, p) => `<div class="card">${icon(ic)}<h3>${h}</h3><p>${p}</p></div>`
  const body = `
    <section class="pagehead">
      <div class="wrap">
        <p class="eyebrow">${en ? 'Security' : 'Sicherheit'}</p>
        <h1>${en ? 'Careful with what it can touch' : 'Sorgfältig mit dem, was es berührt'}</h1>
        <p class="lead">${en ? 'The app runs only <code>sbx</code> (and the package manager that installs it), always with an argument list, never through a shell. Its window is locked down.' : 'Die App führt nur <code>sbx</code> aus (und den Paketmanager, der es installiert), immer mit einer Argumentliste, nie über eine Shell. Das Fenster der App ist abgeschottet.'}</p>
      </div>
    </section>
    <section>
      <div class="wrap">
        <div class="grid">
          ${item('terminal', en ? 'No shell, validated input' : 'Keine Shell, geprüfte Eingaben', en ? 'Every <code>sbx</code> call goes through <code>execFile</code> with an argument array. Every value that becomes an argument is validated first, and values that could be read as a flag are refused.' : 'Jeder <code>sbx</code>-Aufruf läuft über <code>execFile</code> mit einem Argument-Array. Jeder Wert, der zum Argument wird, wird vorher geprüft, und Werte, die als Option gelesen werden könnten, werden abgelehnt.')}
          ${item('lock', en ? 'A locked-down window' : 'Ein abgeschottetes Fenster', en ? 'No Node.js in the page, context isolation, Chromium’s sandbox, a strict content security policy, no navigation, no remote debugging in installed builds, and Electron fuses set. The page only sees a small API, and the main process ignores messages from any other sender.' : 'Kein Node.js in der Seite, Kontext-Isolation, Chromiums Sandbox, eine strenge Content-Security-Policy, keine Navigation, kein Remote-Debugging in installierten Versionen und gesetzte Electron-Fuses. Die Seite sieht nur eine kleine API, und der Hauptprozess ignoriert Nachrichten anderer Absender.')}
          ${item('key', en ? 'Keys never stored' : 'Schlüssel nie gespeichert', en ? 'Access keys go to sbx on stdin. The app never stores, shows or logs them.' : 'Zugänge gehen per stdin an sbx. Die App speichert, zeigt oder protokolliert sie nie.')}
          ${item('shield', en ? 'No surprises for your policy' : 'Keine Überraschungen bei deiner Policy', en ? 'The app never runs <code>sbx logout</code> and never overwrites an existing global network policy. Global rule changes need an extra confirmation.' : 'Die App führt nie <code>sbx logout</code> aus und überschreibt nie eine vorhandene globale Netzwerk-Policy. Globale Regeländerungen brauchen eine zusätzliche Bestätigung.')}
          ${item('folder', en ? 'git and ls stay inside' : 'git und ls bleiben drinnen', en ? 'git for the Changes tab and <code>ls</code> for the Files tab run inside the sandbox through <code>sbx exec</code>, never on your computer. MCP servers can only be added by address.' : 'git für den Tab „Änderungen“ und <code>ls</code> für den Tab „Dateien“ laufen in der Sandbox über <code>sbx exec</code>, nie auf deinem Computer. MCP-Server lassen sich nur per Adresse hinzufügen.')}
          ${item('monitor', en ? 'A private desktop' : 'Ein privater Desktop', en ? 'The VNC server listens only inside the sandbox; the viewer is published on <code>127.0.0.1</code> only, opens in a window with its own empty session and no permissions, and gets a new random password every time.' : 'Der VNC-Server lauscht nur in der Sandbox; der Viewer wird nur auf <code>127.0.0.1</code> veröffentlicht, öffnet sich in einem Fenster mit eigener leerer Sitzung und ohne Berechtigungen und bekommt jedes Mal ein neues zufälliges Passwort.')}
          ${item('lock', en ? 'Warnings before risky choices' : 'Warnungen vor riskanten Entscheidungen', en ? 'Before mounting a whole drive, your user folder, system folders or folders such as <code>.ssh</code>, and before publishing a port on all network interfaces.' : 'Vor dem Einbinden eines ganzen Laufwerks, deines Benutzerordners, von Systemordnern oder Ordnern wie <code>.ssh</code> und vor dem Veröffentlichen eines Ports auf allen Netzwerkschnittstellen.')}
          ${item('download', en ? 'Updates only when you ask' : 'Updates nur auf Wunsch', en ? 'Nothing is downloaded before you click, an update is checked against its checksum, and the check can be switched off in the settings.' : 'Vor deinem Klick wird nichts geladen, ein Update wird gegen seine Prüfsumme geprüft, und die Suche lässt sich in den Einstellungen abschalten.')}
        </div>
        <div class="note">${en ? 'Found a vulnerability? Please report it as described in the <a href="' + GH + '/blob/main/SECURITY.md">security policy</a>. The source code is open: <a href="' + GH + '">GitHub</a>.' : 'Eine Schwachstelle gefunden? Melde sie bitte wie in der <a href="' + GH + '/blob/main/SECURITY.md">Sicherheitsrichtlinie</a> beschrieben. Der Quellcode ist offen: <a href="' + GH + '">GitHub</a>.'}</div>
      </div>
    </section>`
  return page(lang, 'security', {
    title: en ? 'Security – Sandbox Manager' : 'Sicherheit – Sandbox Manager',
    description: en
      ? 'How Sandbox Manager keeps your computer and your sandboxes safe: no shell, validated input, a locked-down window, keys never stored, a private Linux desktop.'
      : 'Wie Sandbox Manager deinen Computer und deine Sandboxes schützt: keine Shell, geprüfte Eingaben, ein abgeschottetes Fenster, Schlüssel werden nie gespeichert, ein privater Linux-Desktop.',
    body
  })
}

function faqPage(lang) {
  const en = lang === 'en'
  const qa = en
    ? [
        [
          'Is Sandbox Manager an official Docker product?',
          'No. It is an independent open-source project (MIT license) and is not affiliated with Docker, Inc. It is a front end for Docker Sandboxes (<code>sbx</code>), which you install separately and which has its own license terms.'
        ],
        ['Does it cost anything?', 'No. Signing in to Docker Sandboxes needs a Docker account; a free one is enough.'],
        [
          'Which systems does it run on?',
          'Windows 11 (x64), macOS 14+ on Apple silicon, and Linux: Ubuntu 24.04+ and other Debian-based systems such as Debian, Kali or Mint, on x64 and arm64. See the <a href="' +
            link('download', lang) +
            '">download page</a>.'
        ],
        [
          'Does Docker officially support Docker Sandboxes on Debian or Kali?',
          'Docker documents Docker Sandboxes for Ubuntu 24.04 and later. On other Debian-based systems it works with the package from Docker’s releases (see <a href="' +
            link('download', lang, '#linux') +
            '">Linux install</a>), but that is not officially supported.'
        ],
        [
          'Windows or macOS warns me when I start the app. Is that normal?',
          'Yes, for now. The files are not code-signed (Windows) or notarized (macOS) yet. Windows: <strong>More info → Run anyway</strong>. macOS: <strong>System Settings → Privacy &amp; Security → Open Anyway</strong>. You can compare the SHA-256 checksum from <code>SHA256SUMS.txt</code> with your download.'
        ],
        [
          'The app says sbx was not found.',
          'Docker Sandboxes is not installed or not in its usual place. Open the setup guide from the sidebar and install it, then click <strong>Check again</strong>.'
        ],
        [
          'Sandboxes do not start on Linux.',
          'Local sandboxes need hardware virtualization (KVM) and your user in the <code>kvm</code> group. Sign out and in again after adding yourself to the group.'
        ],
        [
          'An agent cannot reach a website or package registry.',
          'Open <strong>Network</strong>: pending approvals and blocked hosts are listed there, bundled by domain. Allow the host for that sandbox.'
        ],
        ['Where are my API keys stored?', 'By sbx, not by the app. Keys go to sbx on stdin; Sandbox Manager never stores, shows or logs them.'],
        [
          'Does the app send data anywhere?',
          'The app only asks GitHub whether newer releases exist: its own and, on macOS and Linux, those of Docker Sandboxes. The check for the app’s own release can be switched off in the settings. Nothing is downloaded before you click.'
        ],
        [
          'Can I open a graphical program in a sandbox?',
          'Yes: create a sandbox of the kind <strong>Linux desktop</strong>. See <a href="' + link('desktop', lang) + '">Linux desktop</a>.'
        ],
        [
          'How do I remove everything?',
          'Uninstall the app (see the guide) and remove your sandboxes in the app first or with <code>sbx rm</code>. The desktop template can be removed with <code>sbx template rm sbxm-desktop:3</code>.'
        ]
      ]
    : [
        [
          'Ist Sandbox Manager ein offizielles Docker-Produkt?',
          'Nein. Es ist ein unabhängiges Open-Source-Projekt (MIT-Lizenz) und steht in keiner Verbindung zu Docker, Inc. Es ist eine Oberfläche für Docker Sandboxes (<code>sbx</code>), das du getrennt installierst und das eigene Lizenzbedingungen hat.'
        ],
        ['Kostet es etwas?', 'Nein. Für die Anmeldung bei Docker Sandboxes brauchst du ein Docker-Konto; ein kostenloses reicht.'],
        [
          'Auf welchen Systemen läuft es?',
          'Windows 11 (x64), macOS 14+ mit Apple-Chip und Linux: Ubuntu 24.04+ und andere Debian-basierte Systeme wie Debian, Kali oder Mint, auf x64 und arm64. Siehe die <a href="' +
            link('download', lang) +
            '">Download-Seite</a>.'
        ],
        [
          'Unterstützt Docker Docker Sandboxes offiziell auf Debian oder Kali?',
          'Docker dokumentiert Docker Sandboxes für Ubuntu 24.04 und neuer. Auf anderen Debian-basierten Systemen funktioniert es mit dem Paket aus Dockers Releases (siehe <a href="' +
            link('download', lang, '#linux') +
            '">Linux-Installation</a>), ist aber nicht offiziell unterstützt.'
        ],
        [
          'Windows oder macOS warnt mich beim Start der App. Ist das normal?',
          'Ja, vorerst. Die Dateien sind noch nicht codesigniert (Windows) oder notarisiert (macOS). Windows: <strong>Weitere Informationen → Trotzdem ausführen</strong>. macOS: <strong>Systemeinstellungen → Datenschutz &amp; Sicherheit → Trotzdem öffnen</strong>. Du kannst die SHA-256-Prüfsumme aus <code>SHA256SUMS.txt</code> mit deinem Download vergleichen.'
        ],
        [
          'Die App sagt, sbx wurde nicht gefunden.',
          'Docker Sandboxes ist nicht installiert oder nicht am üblichen Ort. Öffne den Einrichtungs-Assistenten in der Seitenleiste und installiere es, dann klicke auf <strong>Erneut prüfen</strong>.'
        ],
        [
          'Unter Linux starten Sandboxes nicht.',
          'Lokale Sandboxes brauchen Hardware-Virtualisierung (KVM) und deinen Benutzer in der Gruppe <code>kvm</code>. Melde dich nach dem Hinzufügen zur Gruppe ab und wieder an.'
        ],
        [
          'Ein Agent erreicht eine Website oder Paketquelle nicht.',
          'Öffne <strong>Netzwerk</strong>: Offene Freigaben und blockierte Hosts stehen dort, nach Domain gebündelt. Erlaube den Host für diese Sandbox.'
        ],
        [
          'Wo werden meine API-Schlüssel gespeichert?',
          'Von sbx, nicht von der App. Schlüssel gehen per stdin an sbx; Sandbox Manager speichert, zeigt oder protokolliert sie nie.'
        ],
        [
          'Sendet die App Daten irgendwohin?',
          'Die App fragt nur bei GitHub nach, ob es neuere Releases gibt: von sich selbst und, unter macOS und Linux, von Docker Sandboxes. Die Suche nach einem eigenen Release kannst du in den Einstellungen abschalten. Vor deinem Klick wird nichts geladen.'
        ],
        [
          'Kann ich ein grafisches Programm in einer Sandbox öffnen?',
          'Ja: Lege eine Sandbox der Art <strong>Linux-Desktop</strong> an. Siehe <a href="' + link('desktop', lang) + '">Linux-Desktop</a>.'
        ],
        [
          'Wie entferne ich alles?',
          'Deinstalliere die App (siehe Anleitung) und entferne vorher deine Sandboxes in der App oder mit <code>sbx rm</code>. Die Desktop-Vorlage entfernst du mit <code>sbx template rm sbxm-desktop:3</code>.'
        ]
      ]
  const body = `
    <section class="pagehead">
      <div class="wrap">
        <p class="eyebrow">FAQ</p>
        <h1>${en ? 'Frequently asked questions' : 'Häufige Fragen'}</h1>
        <p class="lead">${en ? 'Short answers. For step-by-step help see the <a href="' + link('guide', lang) + '">guide</a>.' : 'Kurze Antworten. Hilfe Schritt für Schritt findest du in der <a href="' + link('guide', lang) + '">Anleitung</a>.'}</p>
      </div>
    </section>
    <section>
      <div class="wrap narrow">
        ${qa.map(([q, a]) => `<details class="faq"><summary>${q}</summary><p>${a}</p></details>`).join('\n        ')}
        <p class="center">${en ? 'Still stuck? <a href="' + GH + '/issues">Report a problem</a> on GitHub, ideally with the matching entry from <strong>Activity</strong>.' : 'Immer noch hängen geblieben? <a href="' + GH + '/issues">Melde ein Problem</a> auf GitHub, am besten mit dem passenden Eintrag aus <strong>Aktivität</strong>.'}</p>
      </div>
    </section>`
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: qa.map(([q, a]) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&') }
    }))
  }
  return page(lang, 'faq', {
    title: en ? 'FAQ – Sandbox Manager' : 'FAQ – Sandbox Manager',
    description: en
      ? 'Answers about Sandbox Manager: supported systems, Linux and Kali, warnings on first start, sbx not found, KVM, network access, keys and privacy.'
      : 'Antworten zu Sandbox Manager: unterstützte Systeme, Linux und Kali, Warnungen beim ersten Start, sbx nicht gefunden, KVM, Netzwerkzugriff, Schlüssel und Datenschutz.',
    body,
    ld
  })
}

// ---------------------------------------------------------------------------------------------------------
// Write the pages

const builders = { home: homePage, features: featuresPage, desktop: desktopPage, download: downloadPage, security: securityPage, faq: faqPage }
for (const lang of ['en', 'de']) {
  for (const [key, fn] of Object.entries(builders)) writeFileSync(join(docs, PAGES[key][lang]), fn(lang))
}

// The guide pages keep their hand-written text; header, footer and style sheet come from here.
for (const lang of ['en', 'de']) {
  const file = join(docs, PAGES.guide[lang])
  let s = readFileSync(file, 'utf8')
  s = s.replace(/<link rel="stylesheet" href="(?:\.\.\/)?(?:guide|site)\.css">/, `<link rel="stylesheet" href="${rel(lang)}site.css">`)
  s = s.replace(/<header>[\s\S]*?<\/header>/, header(lang, 'guide'))
  s = s.replace(/<footer>[\s\S]*?<\/footer>/, footer(lang))
  if (!s.includes('site.js')) s = s.replace('</body>', `<script src="${rel(lang)}site.js" defer></script>\n</body>`)
  writeFileSync(file, s)
}

const urls = []
for (const key of Object.keys(PAGES)) for (const lang of ['en', 'de']) urls.push(url(key, lang))
writeFileSync(
  join(docs, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${Object.keys(
    PAGES
  )
    .flatMap((key) =>
      ['en', 'de'].map(
        (lang) =>
          `  <url>\n    <loc>${url(key, lang)}</loc>\n    <xhtml:link rel="alternate" hreflang="en" href="${url(key, 'en')}"/>\n    <xhtml:link rel="alternate" hreflang="de" href="${url(key, 'de')}"/>\n    <lastmod>${TODAY}</lastmod>\n  </url>`
      )
    )
    .join('\n')}\n</urlset>\n`
)
console.log(`site: ${urls.length} pages`)
