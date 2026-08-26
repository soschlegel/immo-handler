# 🏘️ Immo-Handler

Selbst gehostete Verwaltung für Immobilien — Abrechnungen, Verträge, Tickets, Finanzierung, Grundsteuer, Finanzen und Dokumente mit KI-gestütztem PDF-Parsing.

## Features

- **Immobilien** — selbstgenutzt, vermietet oder gemischt; Stammdaten inkl. WEG-Einheit, Miteigentumsanteil, Verwaltung
- **Dokumente** — PDF/Bild-Upload, Kategorisierung (Jahresabrechnung, Grundsteuer, Rechnung, Vertrag, …), Volltextsuche über extrahierten PDF-Text
- **KI-Analyse (optional)** — mit `ANTHROPIC_API_KEY` werden PDFs (auch Scans) per Claude API analysiert: Kategorie, Beträge, Abrechnungsergebnis, umlagefähige/nicht umlagefähige Kosten, Steuerhinweise, Zusammenfassung
- **Tickets** — Aufgaben je Immobilie mit Status, Priorität, Fälligkeit
- **Verträge** — Versicherung, Verwaltung, Versorger etc. inkl. Warnung vor auslaufenden Verträgen
- **Mietverhältnisse** — Mieter, Kaltmiete, NK-Vorauszahlung, Kaution
- **Finanzierung** — Darlehen mit Zinsbindung, Rate, Restschuld
- **Grundsteuer** — Jahresbeträge je Immobilie
- **Finanzen** — Einnahmen/Ausgaben-Buchungen mit Jahresübersicht und **Steuer-Export (CSV)**
- **Export/Import** — vollständiger JSON-Daten-Export
- **User-Handling** — JWT-Auth (Access + Refresh), Rollen EDITOR/VIEWER, i18n (DE/EN)

## Schnellstart (lokal, ohne Docker)

```bash
cd backend && npm install
cd ../frontend && npm install
cd ..
node scripts/dev-local.js
```

Legt automatisch eine SQLite-DB mit Testdaten an und startet Backend (`:4000`) + Frontend (`:5173`).

Login: `test@immo.local` / `test1234` (EDITOR) · `viewer@immo.local` / `test1234` (VIEWER)

## Produktion (Docker)

```bash
cp .env.example .env   # Secrets setzen!
docker compose up -d              # zieht Images von Docker Hub (soschlegel/immo-handler-*)
# oder lokal bauen:
docker compose -f docker-compose.dev.yml up -d --build
```

App unter `http://localhost:3000` (Port via `PORT` in `.env`). PostgreSQL 16, Uploads als Volume.

### CI/CD

Push auf `main` → GitHub Actions (`.github/workflows/release.yml`): Tests laufen, dann werden `backend`/`frontend`/`nginx`-Images nach Docker Hub gepusht (`:latest` + `:<sha>`) und optional ein Portainer-Webhook ausgelöst.

Benötigte GitHub Secrets: `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN` — optional `PORTAINER_WEBHOOK_URL`.
Manueller versionierter Release: `scripts/release.sh <version>`.

### KI-Dokumentenanalyse aktivieren

`ANTHROPIC_API_KEY` in `.env` (Docker) bzw. `backend/.env` (lokal) setzen. Ohne Key läuft alles außer der KI-Analyse normal weiter — der Button ist dann deaktiviert.

## Tests

```bash
cd backend && npm test
```

Technische Dokumentation: [TECHNICAL.md](TECHNICAL.md)
