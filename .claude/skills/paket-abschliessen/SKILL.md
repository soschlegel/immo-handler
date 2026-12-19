---
name: paket-abschliessen
description: Fertiges oder verworfenes Paket aufräumen — Prozesse, Worktree, Branch paket/<paket> und Datenbanken immo_<paket>_* entfernen.
---

# Paket abschließen

Aus dem Hauptrepo oder einem anderen Worktree aufrufen (nie aus dem zu
entfernenden):

```powershell
node .claude/skills/paket-abschliessen/abschliessen.mjs <paket> --trocken
node .claude/skills/paket-abschliessen/abschliessen.mjs <paket> [--verwerfen]
```

Immer erst `--trocken`: zeigt Prozesse, Worktree, Branch und Datenbanken,
ohne etwas zu ändern. Danach ohne `--trocken`:

1. beendet Prozesse, deren Kommandozeile den Worktree-Pfad nennt — nur
   diese, keine ganzen Prozessbäume; nie das Skript selbst und seine
   aufrufende Shell,
2. löscht `immo_<paket>_dev`, `immo_<paket>_test` (allgemein `immo_<paket>_*`),
3. entfernt den Worktree (auch ein übrig gebliebenes Verzeichnis),
4. löscht den lokalen Branch `paket/<paket>`.

Sicherungen: bricht ab bei Commits, die weder in `aufbau` noch in
`origin/aufbau` (falls vorhanden) stecken, oder bei nicht eingecheckten
Änderungen — außer mit `--verwerfen` (nur auf ausdrückliche Ansage: die
Arbeit ist dann weg). `immo_dev`, `immo_test`, alles mit `digitalbrain`, das
Hauptrepo und `main`/`aufbau` werden nie angefasst.

Hat das Hauptrepo nicht eingecheckte Änderungen, meldet die Zeile
„Hauptrepo prüfen“ eine `WARNUNG` mit den Dateien (kein Abbruch) — bei
Paketarbeit meist ein Versehen, vor dem Aufräumen klären.

Ausgabe: Plan, dann je Schritt eine Zeile `ok`/`WARNUNG`/`FEHLER`; Details in
`.agent-run.log` des aufrufenden Worktrees. Nach einem Squash-Merge meldet
das Skript die Commits als „nicht in aufbau“ — prüfen, dann `--verwerfen`.
