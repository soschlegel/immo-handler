---
name: ansehen
description: Seiten des aktuellen Worktrees (oder Hauptrepos) angemeldet in drei Breiten fotografieren, um Oberflächen-Änderungen zu prüfen.
---

# Seiten ansehen

Im Worktree oder im Hauptrepo aufrufen (braucht `.env`, laufende
Datenbank und `node_modules`):

```powershell
node .claude/skills/ansehen/ansehen.mjs / /hilfe /wohnobjekte [--dunkel]
```

- Pfade beginnen mit `/`; Abfrageteil erlaubt (`/suche?q=test`).
- `--dunkel`: Bilder im Dunkelmodus (System-Einstellung dunkel).

Ablauf: `npm run dev` auf dem Port der `.env` (`PORT`, sonst Port aus
`AUTH_URL`, sonst 3000), Warten auf `/api/health`, auf `/anmelden` den Knopf
der Entwicklungs-Anmeldung („Als Test-Admin anmelden“) klicken, je Seite
Bilder in 390, 900 und 1440 px Breite (ganze Seite) nach `.agent-bilder/`
(ignoriert), dann wird der Server samt Kindprozessen beendet — auch bei
Fehlern. Erster Start übersetzt die Seiten, 1–2 Minuten sind normal.

Ausgabe: je Schritt bzw. Seite eine Zeile `ok`/`FEHLER`, am Ende die Liste
der Bilddateien. Die Bilder mit dem Read-Werkzeug ansehen.

Fehler:

- „Port belegt“ — ein Server dieses Worktrees läuft noch (beenden).
- „Chromium fehlt“ — einmal `npx playwright install chromium`.
- „Kein Knopf Entwicklungs-Anmeldung“ — Datenbankname in `DATABASE_URL`
  endet nicht auf `_dev`/`_test`/`_e2e`.
- HTTP ≥ 400 oder Umleitung nach `/anmelden` meldet die Seite als `FEHLER`,
  das Bild entsteht trotzdem. Server-Ausgabe steht in `.agent-run.log`.
