# Technische Dokumentation — Immo-Handler

Betrieb und Quickstart: [README.md](README.md)

Die Architektur folgt bewusst dem Aufbau von [home-inventory](https://github.com/soschlegel/home-inventory) — inkl. User-Handling, Auth-Flow, Prisma-Setup und Docker-Deployment.

---

## Projektstruktur

```text
immo-handler/
├── .env.example
├── docker-compose.yml            Produktiv-Deployment (baut Images lokal)
├── nginx/                        Reverse-Proxy (api → backend, uploads, / → frontend)
├── scripts/
│   └── dev-local.js              Lokaler Schnellstart (SQLite + Backend + Frontend)
│
├── backend/
│   ├── Dockerfile                Multi-Stage Build
│   ├── prisma.config.ts          Prisma 7 CLI-Datasource-Config (DATABASE_URL + .env.local)
│   ├── .env.local.example        Vorlage für SQLite-Lokalbetrieb
│   ├── prisma/
│   │   ├── schema.prisma         PostgreSQL-Schema (Produktion)
│   │   ├── schema.sqlite.prisma  SQLite-Schema (lokale Entwicklung, identisch bis auf provider)
│   │   └── seed.ts               Demo-Daten (2 Immobilien, Mietverhältnis, Darlehen, Buchungen)
│   └── src/
│       ├── index.ts              Express-App, Router-Registrierung
│       ├── lib/prisma.ts         PrismaClient: PrismaPg (PostgreSQL) oder PrismaLibSql (SQLite)
│       ├── middleware/
│       │   ├── auth.ts           JWT-Verifikation + requireEditor
│       │   └── errorHandler.ts   ZodError → 400, Upload-Fehler → 400, Rest → 500
│       ├── services/
│       │   └── documentParser.ts pdf-parse (Textextraktion) + Claude API (strukturierte Analyse)
│       ├── routes/
│       │   ├── auth.ts           Register/Login/Refresh/Profil
│       │   ├── users.ts          Nutzerverwaltung (EDITOR)
│       │   ├── settings.ts       Key-Value-Einstellungen + KI-Feature-Flag
│       │   ├── properties.ts     Immobilien-CRUD
│       │   ├── tickets.ts        Tickets-CRUD (Status/Prio-Filter)
│       │   ├── tenancies.ts      Mietverhältnisse-CRUD
│       │   ├── contracts.ts      Verträge-CRUD + /expiring
│       │   ├── loans.ts          Darlehen-CRUD
│       │   ├── taxes.ts          Grundsteuer-CRUD (unique je Immobilie+Jahr)
│       │   ├── transactions.ts   Buchungen-CRUD + /summary
│       │   ├── documents.ts      Upload, Volltextsuche, KI-Parse, Datei-Löschung
│       │   ├── reports.ts        Steuer-Report (JSON + CSV)
│       │   └── admin.ts          Export/Import (JSON)
│       ├── utils/
│       │   ├── jwt.ts            Access (15 min) + Refresh (7 Tage)
│       │   └── upload.ts         Multer 2: PDF/Bilder, 20 MB, MIME- oder Endungs-Check
│       └── __tests__/            jwt, auth-middleware, errorHandler (Vitest)
│
└── frontend/
    └── src/
        ├── main.tsx              i18n-Import vor Render, QueryClient, AuthProvider
        ├── App.tsx               Routing
        ├── types.ts              Zentrale Interfaces + Label-Maps + formatEUR/formatDate
        ├── i18n/                 de.json (Standard) / en.json
        ├── api/
        │   ├── client.ts         Axios + Token-Refresh-Interceptor
        │   ├── auth.ts
        │   └── resources.ts      Generischer CRUD-Client für alle Entitäten + Upload/Parse
        ├── contexts/AuthContext.tsx
        ├── components/
        │   ├── Layout.tsx        Sidebar, Rollenbadge, Sprachumschalter
        │   ├── PrivateRoute.tsx / Spinner.tsx / Modal.tsx / PropertySelect.tsx
        │   ├── PropertyForm.tsx
        │   └── *Panel.tsx        Tickets/Documents/Contracts/Tenancies/Loans/Taxes/Transactions —
        │                         wiederverwendet in PropertyDetail-Tabs UND globalen Seiten
        └── pages/
            ├── LoginPage / DashboardPage
            ├── PropertiesPage / PropertyDetailPage (8 Tabs)
            ├── TicketsPage / DocumentsPage / FinancesPage / ContractsPage
            └── UsersPage / AdminPage / ProfilePage
```

## Tech Stack

| Schicht | Technologie |
|---------|-------------|
| Backend | Node.js + TypeScript, Express.js |
| ORM | Prisma 7 + `@prisma/adapter-pg` / `@prisma/adapter-libsql` |
| Datenbank | PostgreSQL 16 (Produktion) / SQLite (lokal) |
| Frontend | React + TypeScript, Vite, Tailwind CSS, TanStack Query, React Router v6, react-i18next |
| Auth | JWT (Access 15 min + Refresh 7 Tage), bcrypt 12 Rounds, Rollen EDITOR/VIEWER |
| Upload | Multer 2 (PDF/Bilder, 20 MB) |
| PDF-Text | pdf-parse (lokal, kostenlos, bei jedem Upload) |
| KI-Analyse | Claude API (`claude-opus-5`), optional via `ANTHROPIC_API_KEY` |
| Validierung | Zod |
| Tests | Vitest |

## Datenmodell

```text
User (role: EDITOR | VIEWER)
Setting (key/value, z. B. registration_enabled)

Property (Immobilie: Name, Adresse, Nutzung SELF_OCCUPIED|RENTED|MIXED,
          WEG-Einheit, Miteigentumsanteil, Verwaltung, Kaufdaten, Flächen)
  ├── Tenancy      Mietverhältnis (Mieter, Kaltmiete, NK-VZ, Kaution, Zeitraum)   [Cascade]
  ├── Contract     Vertrag (Kategorie, Anbieter, Jahreskosten, Laufzeit)          [SetNull, propertyId optional]
  ├── Loan         Darlehen (Bank, Summe, Zins, Zinsbindung, Rate, Restschuld)    [Cascade]
  ├── PropertyTax  Grundsteuer (Jahr, Betrag, Aktenzeichen; unique je Jahr)       [Cascade]
  ├── Ticket       Aufgabe (Status, Priorität, Kategorie, Fälligkeit)             [Cascade]
  ├── Transaction  Buchung (INCOME|EXPENSE, Kategorie, Betrag, steuerrelevant,
  │                optional Verweis auf Document)                                 [Cascade]
  └── Document     Datei (Kategorie, Jahr, extractedText, extractedData Json,
                   summary, parseStatus NONE|PENDING|DONE|FAILED)                 [SetNull]
```

## API (Auszug)

Alle Endpunkte außer Auth erfordern `Authorization: Bearer <accessToken>`. 🔒 = Rolle EDITOR.

| Methode | Pfad | Beschreibung |
|---------|------|--------------|
| POST | `/api/auth/login` / `register` / `refresh` | Auth |
| PUT | `/api/auth/me` | Eigenes Profil |
| CRUD | `/api/properties`, `/api/tickets`, `/api/tenancies`, `/api/contracts`, `/api/loans`, `/api/taxes`, `/api/transactions` | Standard-CRUD, Filter via `?propertyId=`, `?year=`, `?status=` (Schreiben 🔒) |
| GET | `/api/contracts/expiring?days=90` | Auslaufende Verträge |
| GET | `/api/transactions/summary?year=&propertyId=` | Einnahmen/Ausgaben-Summen |
| POST | `/api/documents` 🔒 | Upload (multipart, Feld `document`) — extrahiert PDF-Text sofort lokal |
| GET | `/api/documents?q=&category=&year=&propertyId=` | Liste inkl. Volltextsuche über extrahierten Text |
| POST | `/api/documents/:id/parse` 🔒 | KI-Analyse via Claude API (503 ohne `ANTHROPIC_API_KEY`) |
| GET | `/api/reports/tax?year=` | Steuer-Report (JSON): steuerrelevante Buchungen + Grundsteuer + Dokumente |
| GET | `/api/reports/tax.csv?year=` | CSV-Export (Excel-kompatibel, BOM, Semikolon) |
| GET/POST | `/api/admin/export` / `import` 🔒 | Voll-Export/Import (JSON, ohne Nutzer) |
| GET/PUT | `/api/settings` | Einstellungen (`ai_parsing_available` als Read-only-Flag) |
| CRUD | `/api/users` 🔒 | Nutzerverwaltung |

## KI-Dokumentenanalyse

`backend/src/services/documentParser.ts`:

1. **Upload:** `pdf-parse` extrahiert Text lokal (kostenlos) → Volltextsuche.
2. **`POST /api/documents/:id/parse`:** Datei wird base64-kodiert als `document`- (PDF) bzw. `image`-Block an die Claude API geschickt (`claude-opus-5`, strukturierter Output via `output_config.format` mit JSON-Schema). Extrahiert: Kategorie, Titel, Jahr, Datum, Absender, Gesamtbetrag, Abrechnungsergebnis (Guthaben/Nachzahlung), umlagefähige/nicht umlagefähige Kosten, Einzelposten, Steuerhinweise, Zusammenfassung.
3. Ergebnis landet in `Document.extractedData` (Json) + `summary`; leere Metadaten (Kategorie, Titel, Jahr, Datum) werden automatisch übernommen.
4. Ohne `ANTHROPIC_API_KEY`: Endpoint antwortet 503, Frontend deaktiviert den Button (Flag via `/api/settings`).

Funktioniert auch für gescannte PDFs und Fotos (Claude liest Bilder direkt — kein separates OCR nötig).

## Prisma 7 Besonderheiten

- `datasource.url` liegt in `prisma.config.ts` (lädt `.env` + `.env.local`-Override).
- Duales Schema: `schema.prisma` (postgresql) / `schema.sqlite.prisma` (sqlite) — identisch bis auf Provider. **Beide synchron halten!**
- Der generierte Client ist provider-gebunden: lokal `npm run db:setup:sqlite` (generiert aus SQLite-Schema), Produktion `npx prisma generate` (PostgreSQL).
- Windows: `prisma db push` schlägt fehl, solange der Server läuft (`Get-Process node | Stop-Process -Force`).

## Tests

`cd backend && npm test` — Vitest: `jwt.test.ts`, `auth.middleware.test.ts`, `errorHandler.test.ts` (11 Tests).
