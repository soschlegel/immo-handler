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
| E-Mail-Versand | nodemailer (Lizenz MIT-0, ohne weitere Abhängigkeiten) | SMTP und MIME-Nachrichten (auch für Gmail); nur im Web-Prozess |
| PDF | pdfkit (reines JavaScript, serverseitig) | Mietverträge ohne Browser erzeugen; eingebettete Schrift, Tabellen, Seitenzahlen |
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
- KI-Auswertung (optional): seit 0.2.6 unter **Einstellungen › Automatik › KI** (nur Administratoren) – Anthropic mit API-Key oder ein lokales bzw. anderes Modell über eine OpenAI-kompatible Adresse (Ollama `http://localhost:11434/v1`, LM Studio `http://localhost:1234/v1`). Höchstens ein Endpunkt ist aktiv; der Key wird mit `AUTH_SECRET` verschlüsselt gespeichert und nie wieder angezeigt. Solange dort kein Endpunkt angelegt ist, gilt als Rückfall `ANTHROPIC_API_KEY` aus der Umgebung (Modell über `ANTHROPIC_MODEL`, Standard `claude-opus-5-5`). An die KI sendet nur der Worker; ohne eingerichtete KI ist der Knopf „An die KI senden“ deaktiviert. Endpunkte ohne „Kann Dateien lesen“ bekommen nur den ausgelesenen Text – gescannte PDFs und Bilder lassen sich damit nicht auswerten.
- Ist Port 5433 belegt, `IMMO_PG_PORT` in `.env` setzen und `DATABASE_URL` anpassen.
- **Entwicklungs-Anmeldung:** Solange `NODE_ENV` nicht `production` ist und der Datenbankname auf `_dev`, `_test` oder `_e2e` endet, zeigt die Anmeldeseite zusätzlich „Als Test-Admin anmelden“. Das meldet ohne OAuth als erste Adresse aus `ADMIN_EMAILS` an. In Produktion ist dieser Weg gesperrt.

Prüfungen: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`. Browser-Durchlauf: `npm run test:browser` (Playwright, `e2e/`; einmalig `npx playwright install chromium firefox webkit`). Alle Gruppen laufen in Chromium, die kleine Gruppe `browser` zusätzlich in Firefox und WebKit (Kern von Safari); allein: `npm run test:browser -- browser`, in einem Browser: `npm run test:browser -- browser -- --project=firefox`.

## Anmeldung und Freischaltung

Anmelden kann sich nur, wer eine beim Anbieter bestätigte E-Mail-Adresse hat, die in `ADMIN_EMAILS` steht (Rolle Administrator) oder für die es eine Einladung gibt (Tabelle `Einladung` mit Rolle Betrachter, Bearbeiter oder Administrator). Die Rolle wird bei jeder Anmeldung neu abgeglichen. Einladungen verwaltet ein Administrator unter **Einstellungen › Zugang**.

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

Seit 0.2.8 kann ein Administrator unter **Einstellungen › Automatik › Gmail** sein Gmail-Postfach **nur lesend** verbinden. Der Worker holt dann alle 15 Minuten ausschließlich die Mails der hinterlegten Adressen (Hausverwaltungen, Kontakte, Mieter, Regeln im Postfach), ordnet sie Wohnobjekt, Wohnung oder Mietverhältnis zu und legt Anhänge als Dokumente ab. Markiert oder gelöscht wird in Gmail nichts; senden darf die App erst nach dem eigenen Schritt „Senden erlauben“ (siehe unten).

Dafür dient dieselbe Google-OAuth-App wie für die Anmeldung (`AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET`); fehlen die Werte, zeigt der Abschnitt einen Hinweis. Einmalig in der Google Cloud Console:

1. **APIs & Dienste › Bibliothek:** „Gmail API“ suchen und **aktivieren**.
2. **OAuth-Zustimmungsbildschirm › Datenzugriff (Bereiche):** `https://www.googleapis.com/auth/gmail.readonly` hinzufügen (ein „eingeschränkter“ Bereich); nur wenn die App über Gmail auch senden soll, zusätzlich `https://www.googleapis.com/auth/gmail.send` (ein „vertraulicher“ Bereich).
3. **Anmeldedaten › OAuth-Client-ID (Webanwendung):** zusätzlich zur Anmelde-Adresse die Weiterleitungs-URI `<AUTH_URL>/api/gmail/callback` eintragen, lokal z. B. `http://localhost:3000/api/gmail/callback`.
4. **Nicht verifizierte App:** Solange die App im Status „Testen“ ist, unter **Zielgruppe › Testnutzer** die Gmail-Adresse eintragen, die verbunden werden soll. Google zeigt dann beim Verbinden den Hinweis „Google hat diese App nicht überprüft“ (weiter über „Erweitert“). Im Status „Testen“ laufen Refresh-Tokens nach 7 Tagen ab – der Abschnitt zeigt dann „neu verbinden nötig“. Für Dauerbetrieb die App auf „In Produktion“ stellen; für den eingeschränkten Gmail-Bereich verlangt Google dafür eigentlich eine Überprüfung – bei einer rein privat genutzten App mit wenigen Nutzern bleibt es beim Warnhinweis.

Das Refresh-Token wird mit `AUTH_SECRET` verschlüsselt gespeichert (ändert sich `AUTH_SECRET`, muss neu verbunden werden) und erscheint nie in der Oberfläche, im Log oder im AuditLog. **Trennen** widerruft den Zugriff bei Google; bereits gespeicherte E-Mails und Dokumente bleiben. Der Worker (`npm run worker`) muss laufen.

Zum Ausprobieren ohne Google lassen sich die Adressen von Google mit `GMAIL_TEST_OAUTH_BASIS` und `GMAIL_TEST_API_BASIS` auf einen Schein-Server umlenken – nur außerhalb von `production` und nur mit einer Datenbank auf `_dev`, `_test` oder `_e2e`.

## E-Mails senden

Versandwege gehören zu einem Eigentümer und stehen auf seiner Seite (Karte **Versandwege**): ein SMTP-Server (TLS oder STARTTLS, nie unverschlüsselt) oder das eigene Gmail-Postfach (vorher bei der Gmail-Verbindung **Senden erlauben**, Google fragt erneut um Zustimmung). Am Wohnobjekt lässt sich ein Standard festlegen, sonst wählt man beim Senden. Gesendet wird nur aus der Web-Oberfläche nach Vorschau und Klick, nie durch Worker, REST oder MCP. Das SMTP-Passwort liegt wie das Refresh-Token verschlüsselt in der Datenbank. Umgebungsvariablen braucht der Versand nicht. Fehlerbilder: [docs/betrieb/fehlersuche.md](docs/betrieb/fehlersuche.md#e-mail-versand).

## Als App installieren und Dateien teilen

Seit 0.2.11 lässt sich die Immobilienverwaltung als App installieren (Web-App-Manifest unter `/manifest.webmanifest`, Service Worker `/sw.js`) – auf Android und am Computer über „App installieren“, auf dem iPhone über „Zum Home-Bildschirm“. **Voraussetzung ist HTTPS** (außer `localhost`): Ohne sichere Verbindung bieten Browser keine Installation an und registrieren keinen Service Worker. Der Worker wird nur im Produktivbetrieb (`next start`, Docker) angemeldet und speichert ausschließlich statische Dateien (`/_next/static/`, Icons, Offline-Seite); Seiten, API-Antworten und Dokumente nie. Ohne Verbindung erscheint eine schlichte Offline-Seite.

Auf Android steht die installierte App im Teilen-Menü: Geteilte Dateien (PDF, JPEG, PNG, WebP, Text) gehen per `POST /api/teilen` in den persönlichen **Eingang** (`/eingang`, ab Rolle Bearbeiter) und werden dort einem Ort zugeordnet. Hinter einem Reverse Proxy muss `AUTH_URL` die öffentliche Adresse sein – das Teilen-Ziel vergleicht die Herkunft von Anfragen damit. Der Proxy muss Anfragen bis 60 MB an `/api/teilen` durchlassen.

## Betrieb mit Docker

Produktiv läuft die Immobilienverwaltung als Stack in Portainer (Git-Stack, Branch `deploy`) mit vier dauerhaft laufenden Diensten: `db` (PostgreSQL 17), `backup` (Datenbank-Dumps beim Start, regelmäßig und vor Migrationen), `app` (Web-Oberfläche, REST, MCP; wendet beim Start die Migrationen an) und `worker` (Text auslesen, KI, Gmail, Aufräumen). Alle Daten liegen unter einem Host-Ordner `DATA_ROOT` (`postgres/`, `app/`, `backups/`).

- **Image:** ein Image `ghcr.io/soschlegel/immo-handler` für `app` und `worker`. GitHub Actions (`.github/workflows/images.yml`) prüft bei jedem Push auf `main`, baut das Image (Tags `latest`, `sha-<7>`, bei Git-Tags `v*` die Version) und zieht danach den Branch `deploy` auf den Commit nach. Das Image läuft als unprivilegierter Nutzer `immo` (uid 1001) und enthält weder `.env` noch Geheimnisse; die Test-Anmeldung ist darin immer aus.
- **`docker-compose.yml`** ist der Produktivstack (nur fertige Images, keine Datei-Mounts aus dem Repository), Variablen nach [`stack.env.example`](stack.env.example). **`docker-compose.build.yml`** baut das Image lokal statt es zu laden. **`docker-compose.dev.yml`** startet nur die Entwicklungs-Datenbank.

Einrichten, Aktualisieren, Reverse Proxy, Variablen, Sichern und Fehlersuche: **[docs/betrieb/](docs/betrieb/README.md)**.

Lokal ausprobieren (eigener Build, eigene Daten):

```bash
cp stack.env.example stack.env   # Werte eintragen, DATA_ROOT auf einen leeren Ordner
docker compose -f docker-compose.yml -f docker-compose.build.yml --env-file stack.env -p immo-local up -d --build --wait
```

### Umstieg vom alten Stand

Der Neuaufbau hat ein anderes Datenbankschema und andere Images als die alte App (`soschlegel/immo-handler-backend`, `-frontend`, `-nginx`). Ein vorhandener alter Stack lässt sich deshalb **nicht** durch Tausch der Images aktualisieren. Die neue App braucht einen eigenen Stack mit einer neuen, leeren Datenbank ([docs/betrieb/portainer.md](docs/betrieb/portainer.md)); eine Übernahme alter Daten gibt es nicht. Alte Images und der alte Stack bleiben unberührt, bis der Eigentümer sie selbst abschaltet.

Die Docker-Hub-Images `soschlegel/immo-handler-app` und `soschlegel/immo-handler-worker` (am 19.12.2026 einmal hochgeladen) werden nicht mehr gepflegt; Images kommen seitdem nur noch von ghcr.io. Der Eigentümer kann sie auf Docker Hub löschen, ebenso die nicht mehr verwendeten Repository-Geheimnisse `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN` und `PORTAINER_WEBHOOK_URL`.
