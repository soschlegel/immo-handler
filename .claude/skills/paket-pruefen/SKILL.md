---
name: paket-pruefen
description: Die Prüfschritte des Projekts (z. B. Schema, Typprüfung, Lint, Vitest) im aktuellen Worktree nacheinander laufen lassen (vor Abgabe eines Pakets).
---

# Paket prüfen

Die Schritte stehen in `.claude/skills/projekt.json` unter
`pruefen.schritte` (Felder im README der Skills-Vorlage).

Im Worktree des Pakets (oder im Hauptrepo) aufrufen:

```powershell
node .claude/skills/paket-pruefen/pruefen.mjs [--nur <pfad> | --seit <git-stand>]
```

Läuft streng nacheinander alle Schritte aus `pruefen.schritte`. Ein Schritt
mit `"abbrechen": true` (etwa die Schema-Prüfung) beendet bei `FEHLER` den
Lauf, die weiteren Schritte laufen dann nicht. Ein Schritt mit
`"nurWennFehlt"` läuft nur, wenn es den Pfad im Worktree nicht gibt. Der
Schritt mit `"vitest": true` bekommt mit `--nur` nur diese Datei bzw. dieses
Verzeichnis (relativ zum Worktree, z. B. `--nur src/server`; ist
`pruefen.nurUnter` gesetzt, nur darunter). Kein E2E.

Ausgabe: je Prüfung eine Zeile mit Dauer. Die Vitest-Zeile nennt bestandene,
fehlgeschlagene und übersprungene Tests:

- `ok` — alles grün, nichts übersprungen.
- `WARNUNG` — grün, aber Tests übersprungen (`skip`/`todo`) oder keine
  Zusammenfassung gefunden. Exit-Code bleibt 0; im Bericht erwähnen.
- `FEHLER` — die letzten ~30 relevanten Zeilen und der Pfad zu
  `.agent-run.log`; Exit-Code 1.

## Schneller Modus für Pakete

`--seit <git-stand>` (z. B. `--seit aufbau`): Typprüfung und Lint laufen ganz,
vom Schritt mit `"vitest": true` nur die Tests, die von den seit diesem
Stand geänderten Dateien abhängen (auch uncommittete; `vitest --changed`).
Gibt es keine, ist das kein Fehler. Ändert sich eine Datei, von der alles
abhängt (etwa `package.json` oder die Vitest-Konfiguration), laufen alle
Tests.

Sub-Agenten prüfen ihr Paket damit und mit dem einen Browser-Schritt, den
es berührt (im Projekt: `npx playwright test -g "<Anfang des Titels>"` auf
einer frischen Datenbank). Den vollen Lauf (ohne Option, dazu Build und
ganzer Browser-Durchlauf) fährt der Hauptagent einmal je Bündel fertiger
Pakete.

Mehr Kontext nur gezielt aus dem Log holen (Suche nach Dateiname oder
Fehlertext), nicht das ganze Log lesen.
