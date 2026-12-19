# Immobilienverwaltung

Verwaltung eigener Wohnungen: Wohnobjekte mit Hausverwaltung, Wohnungen mit Kaufunterlagen, Mietverhältnisse im Zeitverlauf, jährliche Abrechnungen (von der Hausverwaltung und an die Mieter) und die E-Mails der Hausverwaltung. Zugriff für Menschen über die Web-Oberfläche, später für Assistenten über MCP und für Programme über eine REST-API.

Entwurf und Datenmodell: [docs/entwurf.md](docs/entwurf.md). Hinweise für Agenten: [AGENTS.md](AGENTS.md). Änderungen: [CHANGELOG.md](CHANGELOG.md).

**Stand 0.2.1 (Paket 1 „Stammdaten“):** Anmeldung, Rechte, vollständiges Datenbankschema, Oberflächen-Rahmen, Healthcheck und Docker-Betrieb; dazu Hausverwaltungen, Wohnobjekte, Wohnungen mit Kaufdaten und Mietverhältnisse mit Mietern (anlegen, ansehen, ändern, löschen) und eine Übersicht mit Kennzahlen. Seit 0.2.2 (Paket 2 „Dokumente und Abrechnungen“): Dokumente hochladen, ansehen und umhängen, Text aus PDFs auslesen, Hausgeld- und Nebenkostenabrechnungen mit Posten, Hintergrund-Worker mit Warteschlange und optionale KI-Auswertung über die Claude API. Seit 0.2.8 (Paket „Gmail“): E-Mails hinterlegter Adressen aus Gmail (nur lesend) im Postfach und an Wohnobjekt, Wohnung und Mietverhältnis, mit Regeln und Anhängen als Dokumente (siehe „Gmail verbinden“). Seit 0.2.10 (Paket „Finanzen“): Darlehen, Grundsteuer und Buchungen (Einnahmen und Ausgaben) je Wohnung oder Wohnobjekt mit Beleg, Filtern und Summen, dazu ein Steuer-Report je Jahr als Ansicht und CSV. Seit 0.2.11 (Paket „App-Installation“): als App installierbar, auf Android Teilen von Dateien in einen persönlichen Eingang (siehe „Als App installieren und Dateien teilen“). Seit 0.2.12 (Paket „Aufgaben und Verträge“): Aufgaben und Verträge je Wohnobjekt oder Wohnung, Grundsteuer als Posten der Nebenkostenabrechnung. Seit 0.2.14 (Paket „Abschluss“): Docker-Betrieb geprüft (siehe „Betrieb mit Docker“), AuditLog mit Kanal „System“ und Links zu allen Objektarten, „Letzte Anmeldung“ je Person, gegliederte Seitenleiste.

## Technik und warum

| Schicht | Wahl | Begründung |
|---|---|---|
| Web | Next.js (App Router, React, TypeScript strict), Tailwind | Oberfläche, Server-Logik und später REST/MCP in einem Prozess und einer Sprache |
| Anmeldung | Auth.js v5 mit GitHub und Google, Datenbank-Sitzungen | keine eigenen Passwörter; Sitzungen lassen sich serverseitig beenden |
| Daten | Prisma mit PostgreSQL 17 | typsichere Abfragen, nachvollziehbare Migrationen; Postgres trägt auch Warteschlange und Volltextsuche |
| Hintergrund | Worker aus demselben Code (`npm run worker`) | keine zusätzliche Infrastruktur |
| Tests | Vitest | schnell, ohne Konfigurationsaufwand für TypeScript |

Der Aufbau folgt dem Digital Brain, damit dessen Muster übernommen werden können.

## Einrichtung lokal

Voraussetzungen: Node.js 24 oder neuer, Docker.

```bash
npm ci
cp .env.example .env          # dann AUTH_SECRET und ADMIN_EMAILS eintragen
docker compose -f docker-compose.dev.yml up -d   # Postgres 17 auf Port 5433 (immo_dev, immo_test)
npx prisma migrate dev        # Schema anwenden
npm run dev                   # http://localhost:3000
npm run worker                # zweites Terminal: Hintergrund-Jobs (Text auslesen, KI-Auswertung)
```

- `AUTH_SECRET` erzeugen: `openssl rand -base64 32` (oder `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`).
- `ADMIN_EMAILS` ist Pflicht (kommagetrennt). Ohne diese Variable startet die App nicht.
- Hochgeladene Dateien liegen unter `DATA_DIR/files/` (Standard `./daten`). Ohne laufenden Worker bleiben Text-Auszug und KI-Auswertung liegen und werden nachgeholt, sobald er läuft (Strg+C beendet ihn nach dem laufenden Job).
- KI-Auswertung (optional): seit 0.2.6 unter **Einstellungen › KI** (nur Administratoren) – Anthropic mit API-Key oder ein lokales bzw. anderes Modell über eine OpenAI-kompatible Adresse (Ollama `http://localhost:11434/v1`, LM Studio `http://localhost:1234/v1`). Höchstens ein Endpunkt ist aktiv; der Key wird mit `AUTH_SECRET` verschlüsselt gespeichert und nie wieder angezeigt. Solange dort kein Endpunkt angelegt ist, gilt als Rückfall `ANTHROPIC_API_KEY` aus der Umgebung (Modell über `ANTHROPIC_MODEL`, Standard `claude-opus-5-5`). An die KI sendet nur der Worker; ohne eingerichtete KI ist der Knopf „An die KI senden“ deaktiviert. Endpunkte ohne „Kann Dateien lesen“ bekommen nur den ausgelesenen Text – gescannte PDFs und Bilder lassen sich damit nicht auswerten.
- Ist Port 5433 belegt, `IMMO_PG_PORT` in `.env` setzen und `DATABASE_URL` anpassen.
- **Entwicklungs-Anmeldung:** Solange `NODE_ENV` nicht `production` ist und der Datenbankname auf `_dev`, `_test` oder `_e2e` endet, zeigt die Anmeldeseite zusätzlich „Als Test-Admin anmelden“. Das meldet ohne OAuth als erste Adresse aus `ADMIN_EMAILS` an. In Produktion ist dieser Weg gesperrt.

Prüfungen: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

## Anmeldung und Freischaltung

Anmelden kann sich nur, wer eine beim Anbieter bestätigte E-Mail-Adresse hat, die in `ADMIN_EMAILS` steht (Rolle Administrator) oder für die es eine Einladung gibt (Tabelle `Einladung` mit Rolle Betrachter, Bearbeiter oder Administrator). Die Rolle wird bei jeder Anmeldung neu abgeglichen. Einladungen verwaltet ein Administrator unter **Einstellungen › Personen und Einladungen**.

## OAuth-Apps anlegen

Ein Anbieter ist nur aktiv, wenn Id **und** Secret gesetzt sind. Als Callback-Adresse jeweils die öffentliche Adresse der App (`AUTH_URL`) plus Pfad eintragen:

| Anbieter | Callback-Adresse |
|---|---|
| GitHub | `<AUTH_URL>/api/auth/callback/github`, lokal `http://localhost:3000/api/auth/callback/github` |
| Google | `<AUTH_URL>/api/auth/callback/google`, lokal `http://localhost:3000/api/auth/callback/google` |

**GitHub:** Settings → Developer settings → OAuth Apps → *New OAuth App*. Homepage-URL = `AUTH_URL`, Authorization callback URL wie oben. Client-ID und ein neues Client-Secret als `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` eintragen. Verwendet wird die primäre, bei GitHub bestätigte Adresse.

**Google:** Google Cloud Console → APIs & Dienste → *OAuth-Zustimmungsbildschirm* einrichten (Bereiche `openid`, `email`, `profile`), dann *Anmeldedaten* → *OAuth-Client-ID* → Webanwendung. Autorisierte Weiterleitungs-URI wie oben. Werte als `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` eintragen.

Für lokale Entwicklung und Betrieb am besten getrennte OAuth-Apps anlegen.

## Gmail verbinden

Seit 0.2.8 kann ein Administrator unter **Einstellungen › Gmail** sein Gmail-Postfach **nur lesend** verbinden. Der Worker holt dann alle 15 Minuten ausschließlich die Mails der hinterlegten Adressen (Hausverwaltungen, Kontakte, Mieter, Regeln im Postfach), ordnet sie Wohnobjekt, Wohnung oder Mietverhältnis zu und legt Anhänge als Dokumente ab. Gesendet, markiert oder gelöscht wird in Gmail nichts.

Dafür dient dieselbe Google-OAuth-App wie für die Anmeldung (`AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET`); fehlen die Werte, zeigt der Abschnitt einen Hinweis. Einmalig in der Google Cloud Console:

1. **APIs & Dienste › Bibliothek:** „Gmail API“ suchen und **aktivieren**.
2. **OAuth-Zustimmungsbildschirm › Datenzugriff (Bereiche):** `https://www.googleapis.com/auth/gmail.readonly` hinzufügen (ein „eingeschränkter“ Bereich).
3. **Anmeldedaten › OAuth-Client-ID (Webanwendung):** zusätzlich zur Anmelde-Adresse die Weiterleitungs-URI `<AUTH_URL>/api/gmail/callback` eintragen, lokal z. B. `http://localhost:3000/api/gmail/callback`.
4. **Nicht verifizierte App:** Solange die App im Status „Testen“ ist, unter **Zielgruppe › Testnutzer** die Gmail-Adresse eintragen, die verbunden werden soll. Google zeigt dann beim Verbinden den Hinweis „Google hat diese App nicht überprüft“ (weiter über „Erweitert“). Im Status „Testen“ laufen Refresh-Tokens nach 7 Tagen ab – der Abschnitt zeigt dann „neu verbinden nötig“. Für Dauerbetrieb die App auf „In Produktion“ stellen; für den eingeschränkten Gmail-Bereich verlangt Google dafür eigentlich eine Überprüfung – bei einer rein privat genutzten App mit wenigen Nutzern bleibt es beim Warnhinweis.

Das Refresh-Token wird mit `AUTH_SECRET` verschlüsselt gespeichert (ändert sich `AUTH_SECRET`, muss neu verbunden werden) und erscheint nie in der Oberfläche, im Log oder im AuditLog. **Trennen** widerruft den Zugriff bei Google; bereits gespeicherte E-Mails und Dokumente bleiben. Der Worker (`npm run worker`) muss laufen.

Zum Ausprobieren ohne Google lassen sich die Adressen von Google mit `GMAIL_TEST_OAUTH_BASIS` und `GMAIL_TEST_API_BASIS` auf einen Schein-Server umlenken – nur außerhalb von `production` und nur mit einer Datenbank auf `_dev`, `_test` oder `_e2e`.

## Als App installieren und Dateien teilen

Seit 0.2.11 lässt sich die Immobilienverwaltung als App installieren (Web-App-Manifest unter `/manifest.webmanifest`, Service Worker `/sw.js`) – auf Android und am Computer über „App installieren“, auf dem iPhone über „Zum Home-Bildschirm“. **Voraussetzung ist HTTPS** (außer `localhost`): Ohne sichere Verbindung bieten Browser keine Installation an und registrieren keinen Service Worker. Der Worker wird nur im Produktivbetrieb (`next start`, Docker) angemeldet und speichert ausschließlich statische Dateien (`/_next/static/`, Icons, Offline-Seite); Seiten, API-Antworten und Dokumente nie. Ohne Verbindung erscheint eine schlichte Offline-Seite.

Auf Android steht die installierte App im Teilen-Menü: Geteilte Dateien (PDF, JPEG, PNG, WebP, Text) gehen per `POST /api/teilen` in den persönlichen **Eingang** (`/eingang`, ab Rolle Bearbeiter) und werden dort einem Ort zugeordnet. Hinter einem Reverse Proxy muss `AUTH_URL` die öffentliche Adresse sein – das Teilen-Ziel vergleicht die Herkunft von Anfragen damit. Der Proxy muss Anfragen bis 60 MB an `/api/teilen` durchlassen.

## Betrieb mit Docker

`docker-compose.yml` startet drei Dienste:

- `db` – PostgreSQL 17, Daten im Volume `db_daten`
- `worker` – wendet beim Start die Migrationen an (`prisma migrate deploy`) und startet den Hintergrund-Worker (Text auslesen, KI, Gmail, Aufräumen); gilt als bereit, sobald die Migrationen durch sind
- `app` – Web-Oberfläche (Next standalone, rund 220 MB), startet erst, wenn der Worker bereit ist; Healthcheck `/api/health`

Beide Images laufen als unprivilegierter Nutzer `immo` (uid 1001) und enthalten weder `.env` noch Geheimnisse; alle Werte kommen zur Laufzeit aus der Umgebung. Die Test-Anmeldung ist im Container immer aus (`NODE_ENV=production`).

### Images von Docker Hub

Bei jedem Push auf `main` prüft GitHub Actions den Stand (Workflow `.github/workflows/pruefung.yml`, Job `pruefen`) und baut danach die Images `soschlegel/immo-handler-app` und `soschlegel/immo-handler-worker` (Job `images`). Tags je Lauf: `latest`, die Version aus `package.json` (z. B. `0.2.15`; ein weiterer Push ohne neue Version überschreibt ihn) und der kurze Commit-Hash. Dafür braucht das Repository die Geheimnisse `DOCKERHUB_USERNAME` und `DOCKERHUB_TOKEN`; fehlen sie (z. B. in einem Fork), überspringt der Job den Bau.

- Ausgerollt wird dadurch nichts von selbst. **Ausnahme:** Ist im Repository das Geheimnis `PORTAINER_WEBHOOK_URL` gesetzt, ruft der Job am Ende diesen Webhook auf – dann löst **jeder Push auf `main`** ein Neu-Ausrollen aus. Ohne das Geheimnis entfällt der Schritt.
- Die Images sind öffentlich abrufbar, wenn die Repositories auf Docker Hub öffentlich sind. Sie enthalten keine Geheimnisse (geprüft im Paket „Abschluss“); alle Werte kommen zur Laufzeit aus der `.env`.
- Image-Namen und Tag lassen sich in `.env` über `IMMO_IMAGE_APP`, `IMMO_IMAGE_WORKER` und `IMMO_IMAGE_TAG` ändern, etwa um eine bestimmte Version festzuhalten (`IMMO_IMAGE_TAG=0.2.15`).

### Erster Start

1. Server mit Docker und Docker Compose, ein DNS-Name (z. B. `immo.example.de`) und ein Reverse Proxy mit HTTPS (siehe unten).
2. Repository holen und Umgebungsdatei anlegen:
   ```bash
   cp .env.example .env
   ```
3. In `.env` eintragen (mehr ist nicht nötig; `DATABASE_URL` und `DATA_DIR` setzt Compose selbst):
   - `POSTGRES_PASSWORD` – langes Zufallspasswort (`openssl rand -hex 24`)
   - `AUTH_SECRET` – `openssl rand -base64 32`
   - `AUTH_URL` – öffentliche HTTPS-Adresse, z. B. `https://immo.example.de`
   - `ADMIN_EMAILS` – Adresse(n) der Administratoren, kommagetrennt
   - `AUTH_GITHUB_ID`/`AUTH_GITHUB_SECRET` und/oder `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET` (siehe „OAuth-Apps anlegen“; Callback mit der öffentlichen Adresse)
   - optional `APP_PORT` (Host-Port, Standard 3000) und `ANTHROPIC_API_KEY`
4. Starten – entweder mit den fertigen Images von Docker Hub (kein Bau auf dem Server) oder selbst gebaut:
   ```bash
   docker compose pull && docker compose up -d --wait   # fertige Images
   docker compose up -d --build --wait                  # oder: selbst bauen
   docker compose ps            # alle drei „healthy“
   curl -s http://localhost:3000/api/health   # {"status":"ok",…}
   ```
   Fehlt `POSTGRES_PASSWORD`, `AUTH_SECRET` oder `ADMIN_EMAILS`, bricht Compose sofort mit einer Meldung ab („required variable … is missing a value“). Die App und der Worker prüfen dasselbe beim Start noch einmal (`Start abgebrochen: …` in `docker compose logs`).
5. Im Browser `AUTH_URL` öffnen und mit einer Adresse aus `ADMIN_EMAILS` anmelden. Weitere Personen unter **Einstellungen › Personen** einladen.

### Reverse Proxy und HTTPS

Die App spricht nur HTTP auf Port 3000; HTTPS übernimmt der Proxy (Caddy, Traefik, nginx). Wichtig:

- `AUTH_URL` ist die öffentliche HTTPS-Adresse. Damit vertraut Auth.js dem Host (`AUTH_TRUST_HOST` ist dann nicht nötig), Sitzungs-Cookies werden als `__Secure-` gesetzt, und MCP, Teilen-Ziel und Gmail-Rückruf vergleichen die Herkunft von Anfragen damit.
- Weiterreichen: `Host` (der öffentliche Name), `X-Forwarded-Proto: https`, `X-Forwarded-For`; dazu unverändert `Origin`, `Cookie`, `Authorization` und die `Sec-Fetch-*`-Kopfzeilen. Antworten nicht puffern oder umschreiben (`/api/mcp` antwortet als Stream).
- Rumpfgröße: bis 60 MB für `/api/teilen`, sonst genügen 30 MB (Upload bis 25 MB).
- Beispiel Caddy: `immo.example.de { reverse_proxy 127.0.0.1:3000 }` (Caddy setzt die Kopfzeilen selbst). Beispiel nginx: `proxy_set_header Host $host; proxy_set_header X-Forwarded-Proto $scheme; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; client_max_body_size 60m; proxy_buffering off;`
- Ohne HTTPS bieten Browser keine App-Installation an.

### Aktualisieren

Mit fertigen Images (nach dem Lauf des Workflows auf `main`):

```bash
git pull                     # nur nötig, wenn sich docker-compose.yml geändert hat
docker compose pull && docker compose up -d --wait
```

Mit eigenem Bau:

```bash
git pull
docker compose up -d --build --wait
```

Der Worker wendet neue Migrationen beim Start von selbst an, die App startet danach. Migrationen sind rein ergänzend; vorher trotzdem sichern (siehe unten). Alte Images räumt `docker image prune` auf.

### Umstieg vom alten Stand

Der Neuaufbau hat ein anderes Datenbankschema und andere Images als die alte App (`soschlegel/immo-handler-backend`, `-frontend`, `-nginx`). Ein vorhandener alter Stack lässt sich deshalb **nicht** durch Tausch der Images aktualisieren. Die neue App braucht einen eigenen Stack mit einer neuen, leeren Datenbank (Schritte wie unter „Erster Start“); eine Übernahme alter Daten gibt es nicht. Alte Images und der alte Stack bleiben unberührt, bis der Eigentümer sie selbst abschaltet.

## Datensicherung

Zu sichern sind die Datenbank und das Datei-Volume (`daten`, Dokumente und Eingang). Die Volumes heißen `<projekt>_db_daten` und `<projekt>_daten`, mit dem Projektnamen aus `docker-compose.yml` also `immo_db_daten` und `immo_daten`.

```bash
# Datenbank sichern (läuft im laufenden Betrieb)
docker compose exec -T db pg_dump -U immo -Fc immo > immo-$(date +%F).dump
# Dateien sichern
docker run --rm -v immo_daten:/daten:ro -v "$PWD":/sicherung alpine tar czf /sicherung/daten-$(date +%F).tar.gz -C /daten .

# Zurückspielen (App und Worker vorher stoppen)
docker compose stop app worker
docker compose exec -T db pg_restore -U immo -d immo --clean --if-exists < immo-JJJJ-MM-TT.dump
docker run --rm -v immo_daten:/daten -v "$PWD":/sicherung alpine sh -c "cd /daten && tar xzf /sicherung/daten-JJJJ-MM-TT.tar.gz && chown -R 1001:1001 /daten"
docker compose start worker app
```

Die Sicherungen regelmäßig an einen zweiten Ort kopieren und das Zurückspielen gelegentlich ausprobieren. `AUTH_SECRET` gehört mit zur Sicherung (ohne ihn lassen sich Gmail-Token und KI-Keys nicht mehr entschlüsseln), aber getrennt von den Daten aufbewahren.
