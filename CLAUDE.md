# Immobilienverwaltung – Claude-Anweisungen

Maßgeblich ist [AGENTS.md](AGENTS.md) (Befehle, Projektregeln, Arbeitsweise) und der Entwurf in [docs/entwurf.md](docs/entwurf.md).

## Vor jedem Commit

1. Prüfungen, alle ohne Fehler: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
2. Version: `version` in `package.json` je Paket in der Patch-Stelle erhöhen, Eintrag in `CHANGELOG.md` und, wenn für Anwender sichtbar, in der Hilfe (`src/app/(app)/hilfe`).
3. Schemaänderung nur als neue, rein ergänzende Migration (`npx prisma migrate dev --name …`).

Hinweis Windows: `prisma migrate dev` kann scheitern, solange `npm run dev` läuft (gesperrte Engine-Datei). Erst den Server stoppen.
