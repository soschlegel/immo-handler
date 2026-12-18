---
name: paket-einrichten
description: Neues Paket anlegen — Worktree, Branch paket/<paket>, eigene .env, zwei Datenbanken, Port, Abhängigkeiten, Migrationen.
---

# Paket einrichten

Aus dem Hauptrepo oder einem beliebigen Worktree aufrufen:

```powershell
node .claude/skills/paket-einrichten/einrichten.mjs <paket> [--port N]
```

- `<paket>`: `^[a-z][a-z0-9]{1,20}$` (nicht `dev`, `test`, `e2e`, `main`, `aufbau`).
- `--port`: sonst der erste freie Zehner ab 3010 (auch nicht in der `.env`
  eines anderen Worktrees vergeben).

Ablauf: `git fetch` (ohne Netz nur `WARNUNG`), Worktree
`..\immo-handler-<paket>` mit Branch `paket/<paket>` von `origin/aufbau`
bzw. dem lokalen `aufbau`, falls es `origin/aufbau` nicht gibt. `.env` aus
der des Hauptrepos mit eigenem `DATABASE_URL` (`immo_<paket>_dev`),
`DATABASE_URL_TEST` (`immo_<paket>_test`), `PORT`, `AUTH_URL` und `DATA_DIR`
(`<worktree>/daten`). Dann `npm ci --prefer-offline`, `prisma generate`,
beide Datenbanken im Container `immo-pg` anlegen, `prisma migrate deploy`
auf beide, Chromium für Playwright laden (für `ansehen`). Dauer 1–3 Minuten —
im Hintergrund starten.

Ausgabe: je Schritt eine Zeile `ok`/`WARNUNG`/`FEHLER` mit Dauer, am Ende
Pfad, Branch, Datenbanken, Port. Alles Ausführliche steht in
`.agent-run.log` des aufrufenden Worktrees.

Fehler:

- Bei „Vorbedingungen“ ist nichts angelegt (Worktree, Branch, Datenbank
  oder Port schon vergeben, Datenbank nicht erreichbar) — Ursache beheben
  oder anderen Namen bzw. `--port` wählen.
- Später: Ausschnitt und Log lesen, dann mit
  `paket-abschliessen <paket> --verwerfen` aufräumen und neu einrichten.
