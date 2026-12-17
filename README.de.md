<div align="center">

<h1>📦 Sandbox Manager</h1>

<p><b>KI-Coding-Agents in einer Sandbox laufen lassen, ohne Befehle zu tippen.</b></p>

<p>Eine Desktop-App für <a href="https://docs.docker.com/ai/sandboxes/">Docker Sandboxes</a>: Sandbox anlegen, Claude Code, Codex oder einen anderen Agent wählen<br>und ihn in einer abgeschotteten microVM arbeiten lassen statt auf deinem ganzen Rechner.</p>

[![Release](https://img.shields.io/github/v/release/D3rAmigo/sandbox-manager?label=release&color=44cc11)](https://github.com/D3rAmigo/sandbox-manager/releases/latest)
[![Plattform](https://img.shields.io/badge/Plattform-Windows%20%7C%20macOS%20%7C%20Linux-007ec6)](https://github.com/D3rAmigo/sandbox-manager/releases/latest)
[![Lizenz](https://img.shields.io/badge/Lizenz-MIT-9f9f9f)](LICENSE)

<img src="docs/icon.png" width="150" alt="Sandbox Manager icon">

<a href="https://d3ramigo.github.io/sandbox-manager/de/">Website</a> · <a href="https://d3ramigo.github.io/sandbox-manager/de/anleitung.html">Anleitung</a> · <a href="https://github.com/D3rAmigo/sandbox-manager/releases/latest">Download</a> · <a href="README.md">English</a>

<img src="docs/images/demo.gif" width="880" alt="Eine Sandbox anlegen und darin einen Coding-Agent starten (Demo-Daten)">

<p><sub>Demo mit Beispieldaten; die Agent-Ausgabe ist nachgestellt.</sub></p>

</div>

> **Kein Produkt von Docker, Inc.** Sandbox Manager ist ein unabhängiges Open-Source-Projekt und wird
> von Docker, Inc. weder hergestellt noch unterstützt. „Docker“ und „Docker Sandboxes“ sind Marken von
> Docker, Inc. und werden hier nur genannt, um zu sagen, mit welcher Software die App arbeitet.

## Wozu?

KI-Agents sind super, bis einer `rm -rf` im falschen Ordner ausführt.
Also gib ihm seinen eigenen kleinen Rechner zum Austoben. **Er bekommt dein Projekt. Er bekommt nicht deinen PC.**

<table>
<tr>
<td align="center" width="25%"><h3>🛡️</h3><b>Eingesperrt</b><br><sub>Der Agent arbeitet in einer eigenen microVM, mit den Ordnern, die du wählst.</sub></td>
<td align="center" width="25%"><h3>🤖</h3><b>Dein Agent</b><br><sub>Claude Code, Codex, Copilot, Cursor, OpenCode und mehr.</sub></td>
<td align="center" width="25%"><h3>🔑</h3><b>Deine Keys bleiben deine</b><br><sub>API-Schlüssel setzt der Proxy ein. Der Agent sieht sie nie.</sub></td>
<td align="center" width="25%"><h3>🖱️</h3><b>Einfach klicken</b><br><sub>Keine sbx-Befehle lernen. Anlegen, Agent wählen, los.</sub></td>
</tr>
</table>

## So sieht das aus

<table>
<tr>
<td align="center" width="50%"><img src="docs/images/de/changes.png" width="420" alt="Sehen, was er gemacht hat"><br><b>Sehen, was er gemacht hat</b><br><sub>Jede geänderte Datei, als farbiger Diff.</sub></td>
<td align="center" width="50%"><img src="docs/images/de/network.png" width="420" alt="Bestimmen, mit wem er redet"><br><b>Bestimmen, mit wem er redet</b><br><sub>Er will zu einem neuen Server? Du erlaubst es, oder eben nicht.</sub></td>
</tr>
</table>

## In 3 Schritten startklar

1. **Herunterladen**, was zu deinem System passt, und öffnen.
2. **Dem Assistenten folgen.** Er hilft dir, Docker Sandboxes zu installieren und dich anzumelden.
3. **Auf „Neue Sandbox“ klicken**, Agent und Ordner wählen. Fertig.

## Was sie alles kann

<details>
<summary><b>Einrichtung und Updates</b></summary>

- **Einrichtungsassistent** beim ersten Start (und jederzeit über die Seitenleiste oder die
  Einstellungen). Er führt durch Installation von Docker Sandboxes, Anmeldung bei Docker und Wahl der
  Netzwerk-Policy, prüft jeden Schritt live mit `sbx diagnose` und zeigt danach kurz die App.
  „Zeig es mir“ springt auf die erklärte Seite; der Assistent wartet als kleiner Button und kommt
  zurück, wenn ein Installations- oder Anmelde-Tab endet.
- **Einrichtungs-Checkliste** in der Übersicht, solange etwas fehlt, mit je einem Button für
  Installation (winget unter Windows, Homebrew auf dem Mac, unter Linux mit Anleitung), Anmeldung (`sbx login`) und Netzwerk-Policy (`sbx policy init`, nur solange
  noch keine globale Policy existiert).
- **Statusmenü** in der Titelleiste: Docker-Anmeldung, sbx-Version und Daemon und ob eine neuere
  Version von Docker Sandboxes verfügbar ist (Windows: winget, macOS/Linux: Dockers GitHub-Releases;
  das Update läuft sichtbar im Terminal-Tab mit winget, Homebrew oder apt).
- **App-Updates**: Eine neue Version auf GitHub erscheint im Statusmenü. Windows-Installer und
  Linux-Paket installieren sie per Klick („Update installieren“: laden, Prüfsumme prüfen, installieren,
  neu starten); die portable EXE und der Mac bekommen einen Link zur Download-Seite. Vor dem Klick
  wird nichts heruntergeladen; die Prüfung lässt sich in den Einstellungen abschalten.
- **Reparatur unter Windows**: Startet sbx nicht, weil Windows eine Socket-Datei vom letzten Lauf
  sperrt (`containerd.sock.ttrpc`), räumt die App sie per Klick beiseite, auf Wunsch auch automatisch.
  Alles andere im Ordner wird nur umbenannt, nie kopiert oder gelöscht.

</details>

<details>
<summary><b>Sandboxes und Agents</b></summary>

- **Übersicht** aller Sandboxes als Karten oder Liste, aktualisiert alle 4 Sekunden, mit Suche.
- **Alle Agents von sbx**, nicht nur Claude: Codex (OpenAI), GitHub Copilot, Cursor, Devin, Docker
  Agent, Droid (Factory), Kiro, OpenCode und eine Shell. Der Anlegen-Dialog erklärt jeden Agent und
  zeigt, welcher Zugang nötig und ob er schon hinterlegt ist. **Agent mit Optionen starten** übergibt
  Argumente nach `--`, etwa `--model opus` für Claude Code.
- **Lebenszyklus**: Starten, Stoppen, Löschen (Name zur Bestätigung eintippen), Neu erstellen.
- **Linux-Desktop**-Sandboxes: ein Xfce-Desktop im eigenen Fenster, für Programme mit grafischer
  Oberfläche. Nur von diesem PC erreichbar, bei jedem Öffnen mit neuem Passwort. Der erste baut
  einmalig eine Vorlage (etwa 300 MB von Debian).
- **Speicher**: Platzbedarf (`sbx df`), Aufräumen gestoppter Sandboxes (einzeln ausgewählt) und
  Volumes. `sbx prune` wird nie ausgeführt.

</details>

<details>
<summary><b>Darin arbeiten</b></summary>

- **Terminals** in beliebig vielen Tabs: Agent starten oder fortsetzen, Shell (auch als root), eigener
  Befehl. Ein Tab zu schließen stoppt nie die Sandbox. Zwei Tabs nebeneinander, Suche mit Strg+F,
  und die letzten Tabs lassen sich nach einem Neustart wieder öffnen.
- **Dateien** je Sandbox: Ordner in der Sandbox durchsuchen, Dateien und Ordner hochladen (Knopf oder
  Drag & Drop) und herunterladen (`sbx cp`).
- **Änderungen** je Sandbox: was der Agent im Arbeitsordner geändert hat, als Dateiliste und farbiger
  Diff. git läuft in der Sandbox, Hooks oder Filter aus dem Repository laufen nie auf deinem PC.
- **Benachrichtigungen**, wenn eine Sandbox auf eine Netzwerk-Freigabe wartet, ein Agent sich meldet
  (Klingel, OSC 9/777) oder endet, dazu ein optionaler Zähler am Taskleisten- oder Dock-Symbol (standardmäßig aus).
- **Suche** in der Titelleiste (oder Strg+K / Cmd+K), klappt direkt am Feld auf: zu Seiten, Sandboxes und Terminals springen, Agent und Shell
  öffnen, starten und stoppen.
- **Aktivität**: jeder ausgeführte `sbx`-Befehl mit Ausgabe, Dauer und Exit-Code.

</details>

<details>
<summary><b>Netzwerk, Keys und Sicherheit</b></summary>

- **Netzwerk**: VM- und globale Regeln, Port-Freigaben, offene Approvals, Policy-Log.
- **Zugänge**: API-Schlüssel und Tokens mit `sbx secret` hinterlegen, ersetzen und entfernen (für alle
  oder eine Sandbox), dazu die OpenAI-Anmeldung für Codex im Browser.
- **MCP-Server**: auflisten, entfernen, in eine laufende Sandbox laden oder entladen und Server mit
  Adresse (https oder `dhi.io/…`) hinzufügen, die Anmeldung läuft im Terminal-Tab.
- **Warnungen** vor dem Einbinden ganzer Laufwerke, des Benutzerordners, von Systemordnern oder
  Ordnern wie `.ssh` und vor Port-Freigaben ins ganze Netzwerk.
- **Gehärtetes** Electron-Setup; das Sicherheitsmodell steht in [SECURITY.md](SECURITY.md).

</details>

<details>
<summary><b>Und der Kleinkram</b></summary>

- **Lizenzen** der App und der Drittanbieter-Pakete, direkt in der App.
- Deutsch und Englisch (folgt dem System, umschaltbar in den Einstellungen), dunkles und helles Design.

</details>

## Installation

<div align="center">

<a href="https://github.com/D3rAmigo/sandbox-manager/releases/latest"><img src="https://img.shields.io/badge/Download-Windows-0078D4?style=for-the-badge" alt="Download Windows"></a>
<a href="https://github.com/D3rAmigo/sandbox-manager/releases/latest"><img src="https://img.shields.io/badge/Download-macOS-555555?style=for-the-badge&logo=apple&logoColor=white" alt="Download macOS"></a>
<a href="https://github.com/D3rAmigo/sandbox-manager/releases/latest"><img src="https://img.shields.io/badge/Download-Linux-E95420?style=for-the-badge&logo=linux&logoColor=white" alt="Download Linux"></a>

</div>

Download unter [Releases](https://github.com/D3rAmigo/sandbox-manager/releases). Die App braucht
Docker Sandboxes (`sbx`) und läuft dort, wo es läuft: Windows 11 x64, macOS 14+ mit Apple-Chip und
Linux (Ubuntu 24.04+ und andere Debian-basierte Systeme wie Debian oder Kali; x64 oder arm64). Für die Anmeldung ist ein Docker-Konto nötig.

<details>
<summary><b>Windows</b></summary>

- `SandboxManager-Setup-<version>.exe`: Installer, pro Benutzer, ohne Admin-Rechte. Fehlt Docker
  Sandboxes, fragt er zuerst nach, zeigt den Befehl und installiert dann über winget (Dockers Lizenz wird dort akzeptiert). Der Assistent prüft außerdem, ob der Windows-Hypervisor läuft, und bietet an, ihn einzuschalten (Administratorrechte per UAC, danach Neustart).
- `SandboxManager-<version>-portable.exe`: läuft ohne Installation.

Die EXE-Dateien sind noch nicht signiert; SmartScreen warnt beim ersten Start („Weitere
Informationen“ → „Trotzdem ausführen“).

</details>

<details>
<summary><b>macOS (Apple-Chip)</b></summary>

`SandboxManager-<version>-mac-arm64.dmg`: öffne die Datei und ziehe die App in „Programme“. Die App ist ad hoc
signiert, aber nicht von Apple beglaubigt (dafür braucht es eine kostenpflichtige Apple-Developer-ID).
macOS verweigert deshalb den ersten Start: Systemeinstellungen → Datenschutz & Sicherheit → „Dennoch
öffnen“ neben Sandbox Manager. Fehlt Docker Sandboxes, installiert die App es auf Wunsch über Homebrew.

</details>

<details>
<summary><b>Linux (Ubuntu 24.04+, Debian, Kali …)</b></summary>

```sh
sudo apt install ./SandboxManager-<version>-linux-<arch>.deb
```

Stattdessen portabel: `SandboxManager-<version>-linux-<arch>.AppImage` (auf Debian 13 gebaut, x64 und arm64) braucht keine
Installation. Mit `chmod +x` ausführbar machen und starten; auf Debian 13 und Ubuntu 24.04 braucht es `sudo apt install libfuse2t64`
(oder Start mit `--appimage-extract-and-run`). Es aktualisiert sich nicht selbst; die App verweist auf neue Releases.

Das Paket richtet Electrons Sandbox ein (AppArmor-Profil unter Ubuntu 24.04). Docker Sandboxes
installierst du so, wie Docker es beschreibt (`curl -fsSL https://get.docker.com | sudo REPO_ONLY=1 sh`,
danach `sudo apt update` und `sudo apt install docker-sbx`); lokale Sandboxes brauchen KVM und deinen Benutzer in der
Gruppe `kvm`.

</details>

Entwicklung, Sicherheitsmodell, Test-Schalter und bekannte Einschränkungen stehen ausführlich in der
englischen [README](README.md).

---

<div align="center">

**Gefällt dir? Ein Stern hilft anderen, es zu finden. Dich nervt was? [Sag's mir](https://github.com/D3rAmigo/sandbox-manager/issues).**

<sub><a href="LICENSE">MIT</a>. Docker Sandboxes selbst gehört nicht zu diesem Projekt und steht unter einer eigenen Lizenz von Docker, Inc.</sub>

</div>
