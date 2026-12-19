---
name: paket-pruefen
description: Prisma-Schema, Typprüfung, Lint und Vitest im aktuellen Worktree nacheinander laufen lassen (vor Abgabe eines Pakets).
---

# Paket prüfen

Im Worktree des Pakets (oder im Hauptrepo) aufrufen:

```powershell
node .claude/skills/paket-pruefen/pruefen.mjs [--nur <pfad>]
```

Läuft streng nacheinander: `prisma validate` (Schema; bei `FEHLER` endet der
Lauf hier, die weiteren Schritte laufen nicht), `npm run typecheck` (erzeugt
vorher den Prisma-Client), `npm run lint`, `vitest run` (mit `--nur` nur diese Datei
bzw. dieses Verzeichnis, relativ zum Worktree, z. B.
`--nur src/server/access`). Kein E2E.

Ausgabe: je Prüfung eine Zeile mit Dauer. Die Vitest-Zeile nennt bestandene,
fehlgeschlagene und übersprungene Tests:

- `ok` — alles grün, nichts übersprungen.
- `WARNUNG` — grün, aber Tests übersprungen (`skip`/`todo`) oder keine
  Zusammenfassung gefunden. Exit-Code bleibt 0; im Bericht erwähnen.
- `FEHLER` — die letzten ~30 relevanten Zeilen und der Pfad zu
  `.agent-run.log`; Exit-Code 1.

Mehr Kontext nur gezielt aus dem Log holen (Suche nach Dateiname oder
Fehlertext), nicht das ganze Log lesen.
