---
name: ansehen
description: Seiten des aktuellen Worktrees (oder Hauptrepos) angemeldet in drei Breiten fotografieren und CSP-Verstöße sowie Konsolenfehler melden, um Oberflächen-Änderungen zu prüfen.
---

# Seiten ansehen

Werte in spitzen Klammern stehen in `.claude/skills/projekt.json` (Felder
im README der Skills-Vorlage), z. B. `<ansehen.anmeldung.seite>` = Feld
`anmeldung.seite` im Abschnitt `ansehen`.

Im Worktree oder im Hauptrepo aufrufen (braucht `.env`, laufende
Datenbank und `node_modules`):

```powershell
node .claude/skills/ansehen/ansehen.mjs / /einstellungen [--dunkel] [--streng]
```

- Pfade beginnen mit `/`; Abfrageteil erlaubt (`/suche?q=test`).
- `--dunkel`: Bilder im Dunkelmodus (System-Einstellung dunkel).
- `--streng`: CSP-Verstöße und Konsolenfehler sind `FEHLER` (Exit 1)
  statt `WARNUNG`.

Ablauf: Server mit `<ansehen.server>` auf dem Port der `.env` (erste
vorhandene Variable aus `<ports.variablen>`, sonst `<ports.hauptrepo>`),
Warten auf `<ansehen.gesundheit>`, auf `<ansehen.anmeldung.seite>` den Knopf
`<ansehen.anmeldung.knopf>` klicken (vorher, falls konfiguriert, das Feld
`<ansehen.anmeldung.feld>` füllen), je Seite Bilder in 390, 900 und 1440 px
Breite (ganze Seite) nach `.agent-bilder/` (ignoriert), dann wird der Server
samt Kindprozessen beendet — auch bei Fehlern. Erster Start übersetzt die
Seiten, 1–3 Minuten sind normal.

Ausgabe: je Schritt bzw. Seite eine Zeile `ok`/`WARNUNG`/`FEHLER`, am Ende
die Liste der Bilddateien. Die Bilder mit dem Read-Werkzeug ansehen. Nach
jeder Seite eine Zeile `Browser <pfad>` mit der Zahl der CSP-Verstöße
(Ereignis `securitypolicyviolation`) und Konsolenfehler (`console.error`,
Seitenfehler) über alle drei Breiten: `ok` ohne, sonst `WARNUNG` (mit
`--streng` `FEHLER`). Die einzelnen Meldungen stehen in `.agent-run.log`
(Suche nach `--- Browser`).

Fehler:

- „Port belegt“ — ein Server dieses Worktrees läuft noch (beenden).
- „Chromium fehlt“ — einmal `npx playwright install chromium`.
- „Kein Knopf …“ — die Entwicklungs-Anmeldung ist nicht aktiv; Hinweis
  `<ansehen.anmeldung.hinweis>` steht in der Meldung.
- HTTP ≥ 400 oder Umleitung zur Anmeldeseite meldet die Seite als `FEHLER`,
  das Bild entsteht trotzdem. Server-Ausgabe steht in `.agent-run.log`.
