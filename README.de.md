# Sandbox Manager

Windows-Desktop-App zum Verwalten von [Docker Sandboxes](https://docs.docker.com/ai/sandboxes/)
(microVMs für KI-Coding-Agents, CLI `sbx`). Sandboxes anlegen, starten, stoppen, neu erstellen und
löschen, Agent- und Shell-Terminals öffnen, Netzwerkregeln, Ports und Approvals verwalten, ohne
`sbx`-Befehle zu tippen.

[English](README.md)

> **Kein Produkt von Docker, Inc.** Sandbox Manager ist ein unabhängiges Open-Source-Projekt und wird
> von Docker, Inc. weder hergestellt noch unterstützt. „Docker“ und „Docker Sandboxes“ sind Marken von
> Docker, Inc. und werden hier nur genannt, um zu sagen, mit welcher Software die App arbeitet.

## Funktionen

- **Einrichtungsassistent** beim ersten Start (und jederzeit über die Seitenleiste oder die
  Einstellungen). Er führt durch Installation von Docker Sandboxes, Anmeldung bei Docker und Wahl der
  Netzwerk-Policy, prüft jeden Schritt live mit `sbx diagnose` und zeigt danach kurz die App.
  „Zeig es mir“ springt auf die erklärte Seite; der Assistent wartet als kleiner Button und kommt
  zurück, wenn ein Installations- oder Anmelde-Tab endet.
- **Einrichtungs-Checkliste** in der Übersicht, solange etwas fehlt, mit je einem Button für
  Installation (winget), Anmeldung (`sbx login`) und Netzwerk-Policy (`sbx policy init`, nur solange
  noch keine globale Policy existiert).
- **Übersicht** aller Sandboxes als Karten oder Liste, aktualisiert alle 4 Sekunden, mit Suche.
- **Terminals** in beliebig vielen Tabs: Agent starten oder fortsetzen, Shell (auch als root), eigener
  Befehl. Ein Tab zu schließen stoppt nie die Sandbox.
- **Alle Agents von sbx**, nicht nur Claude: Codex (OpenAI), GitHub Copilot, Cursor, Devin, Docker
  Agent, Droid (Factory), Kiro, OpenCode und eine Shell. Der Anlegen-Dialog erklärt jeden Agent und
  zeigt, welcher Zugang nötig und ob er schon hinterlegt ist. **Agent mit Optionen starten** übergibt
  Argumente nach `--`, etwa `--model opus` für Claude Code.
- **Zugänge**: API-Schlüssel und Tokens mit `sbx secret` hinterlegen, ersetzen und entfernen (für alle
  oder eine Sandbox), dazu die OpenAI-Anmeldung für Codex im Browser.
- **Statusmenü** in der Titelleiste: Docker-Anmeldung, sbx-Version und Daemon und ob eine neuere
  Version von Docker Sandboxes verfügbar ist (über winget; das Update läuft sichtbar im Terminal-Tab).
- **Warnungen** vor dem Einbinden ganzer Laufwerke, des Benutzerordners, von Systemordnern oder
  Ordnern wie `.ssh` und vor Port-Freigaben ins ganze Netzwerk.
- **App-Updates**: Eine neue Version auf GitHub erscheint im Statusmenü mit Link zur Download-Seite
  (abschaltbar in den Einstellungen; heruntergeladen wird nichts automatisch).
- **Gehärtetes** Electron-Setup; das Sicherheitsmodell steht in [SECURITY.md](SECURITY.md).
- **Lebenszyklus**: Starten, Stoppen, Löschen (Name zur Bestätigung eintippen), Neu erstellen.
- **Netzwerk**: VM- und globale Regeln, Port-Freigaben, offene Approvals, Policy-Log.
- **Aktivität**: jeder ausgeführte `sbx`-Befehl mit Ausgabe, Dauer und Exit-Code.
- Deutsch und Englisch (folgt Windows, umschaltbar in den Einstellungen), dunkles und helles Design.

## Installation

- `SandboxManager-Setup-<version>.exe`: Installer, pro Benutzer, ohne Admin-Rechte. Fehlt Docker
  Sandboxes, bietet er die Installation über winget an (Dockers Lizenz wird dort akzeptiert).
- `SandboxManager-<version>-portable.exe`: läuft ohne Installation.

Voraussetzungen: Windows 10/11 x64 und Docker Sandboxes, das der Installer oder die App installieren
kann. Für die Anmeldung ist ein Docker-Konto nötig. Die EXE-Dateien sind noch nicht signiert;
SmartScreen kann beim ersten Start warnen.

Entwicklung, Sicherheitsmodell, Test-Schalter und bekannte Einschränkungen stehen ausführlich in der
englischen [README](README.md).

## Lizenz

[MIT](LICENSE). Docker Sandboxes selbst gehört nicht zu diesem Projekt und steht unter einer eigenen
Lizenz von Docker, Inc.
