# Immo-Handler — Claude-Anweisungen

## Vor jedem Commit

1. **Version hochzählen** — Patch-Version (`x.y.Z`) in beiden Dateien synchron erhöhen:
   - `backend/package.json`
   - `frontend/package.json`

2. **Build prüfen:**
   ```
   cd backend && npm run build
   cd frontend && npm run build
   ```

3. **Tests ausführen und Fehler beheben:**
   ```
   cd backend && npm test
   ```

4. **Prisma-Client regenerieren** wenn `backend/prisma/schema.prisma` geändert wurde — und `schema.sqlite.prisma` synchron halten (identischer Inhalt, nur `provider = "sqlite"`):
   ```
   cd backend && npx prisma generate
   ```

## Dokumentation aktualisieren

Wenn neue Features hinzukommen oder sich Projektstruktur, Datenmodell oder API ändern:
- `README.md` — Features-Liste
- `TECHNICAL.md` — Projektstruktur, Datenmodell, API-Tabelle

## Hinweise

- Windows: `prisma db push` schlägt fehl, wenn der Backend-Server läuft (DLL-Lock). Erst Server stoppen.
- Die KI-Analyse (`backend/src/services/documentParser.ts`) nutzt die Claude API (`claude-opus-5`) mit strukturiertem Output — nur aktiv, wenn `ANTHROPIC_API_KEY` gesetzt ist.
