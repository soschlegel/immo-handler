# Variablen des Stacks

Alle Variablen, die der Produktivstack (`docker-compose.yml`) kennt, mit Bedeutung, Standardwert und ob sie gesetzt
werden müssen. Eingetragen werden sie in Portainer beim Stack unter **Environment variables**
([portainer.md](portainer.md)). Die Vorlage mit Kommentaren ist [`stack.env.example`](../../stack.env.example); für
die lokale Entwicklung gilt stattdessen [`.env.example`](../../.env.example).

Eine Variable wirkt im Container nur, wenn `docker-compose.yml` sie durchreicht. Das tut der Stack für alle hier
genannten Variablen. Optionale Variablen, die nicht gesetzt sind, kommen als leerer Wert an; leer bedeutet immer
den Standard.

## Pflicht

Ohne diese Werte startet der Stack nicht (Compose bricht mit einer Meldung wie „AUTH_SECRET fehlt …“ ab).

| Variable | Bedeutung | Beispiel / Erzeugen |
|---|---|---|
| `DATA_ROOT` | Absoluter Pfad auf dem Host für **alle** Daten. Nur dieser Ordner muss existieren. | `/volume1/docker/immo` |
| `POSTGRES_PASSWORD` | Passwort der Datenbank. Gilt nur innerhalb des Stacks, die Datenbank hat keinen Port nach außen. | `openssl rand -hex 32` |
| `AUTH_SECRET` | Schlüssel von Auth.js und (ohne `GEHEIMNIS_SCHLUESSEL`) für die Verschlüsselung gespeicherter Geheimnisse: **Steuer-IDs der Eigentümer**, Gmail-Token, SMTP-Passwörter, KI-Keys, TOTP-Geheimnisse, Schlüssel der Mitteilungen. **Nie ändern**, getrennt von der Sicherung, aber sicher aufbewahren: Ohne den Wert sind sie verloren ([sicherung.md](sicherung.md#auth_secret-geändert-oder-verloren)). | `openssl rand -base64 32` |
| `AUTH_URL` | Genau die Adresse im Browser, **mit** `https://` und ohne Pfad ([reverse-proxy.md](reverse-proxy.md#auth_url)). | `https://immo.example.de` |
| `ADMIN_EMAILS` | Kommagetrennte E-Mail-Adressen, die immer als Administrator freigeschaltet sind. | `anna@example.org` |

Dazu mindestens ein Anmeldeanbieter: `AUTH_GITHUB_ID` und `AUTH_GITHUB_SECRET` und/oder `AUTH_GOOGLE_ID` und
`AUTH_GOOGLE_SECRET` (Klickwege im [Wurzel-README](../../README.md#oauth-apps-anlegen)). Ein Anbieter ist nur aktiv,
wenn Id und Secret gesetzt sind. Ohne Anbieter startet die App, aber nur Mieter können sich anmelden.

## Optional

| Variable | Standard | Bedeutung |
|---|---|---|
| `GEHEIMNIS_SCHLUESSEL` | leer (= `AUTH_SECRET`) | **Empfohlen.** Eigener Schlüssel (mindestens 32 Zeichen, `openssl rand -base64 32`) für dieselben Geheimnisse, auch die Steuer-IDs. Am besten gleich setzen; nachträglich bleiben alle Werte lesbar, nur der Kontoabgleich vergisst gemerkte Zuordnungen. Danach nie ändern, wie `AUTH_SECRET` sicher aufbewahren ([sicherung.md](sicherung.md#eigener-schlüssel-für-gespeicherte-geheimnisse-geheimnis_schluessel)). |
| `POSTGRES_USER` | `immo` | Benutzer der Datenbank. Nach dem ersten Start nicht mehr ändern. |
| `POSTGRES_DB` | `immo` | Name der Datenbank. Nach dem ersten Start nicht mehr ändern. |
| `IMAGE_REPO` | `ghcr.io/soschlegel/immo-handler` | Woher das Image kommt (eigener Fork: eigenes Paket). |
| `IMAGE_TAG` | `latest` | Welcher Stand. Fest: `sha-<7 Zeichen>` oder bei Git-Tags die Version (`0.3.0`, `0.3`). |
| `APP_PORT` | `3000` | Port auf dem Host für den Reverse Proxy; im Container immer 3000. |
| `APP_BIND` | `127.0.0.1` | Adresse auf dem Host, an die der Port gebunden wird ([reverse-proxy.md](reverse-proxy.md#app_port-und-app_bind)). |
| `ANTHROPIC_API_KEY` | leer | Rückfall der KI-Auswertung, solange unter **Einstellungen › Automatik › KI** kein Endpunkt angelegt ist. Leer und ohne Endpunkt: „An die KI senden“ ist aus. |
| `ANTHROPIC_MODEL` | Standard des Codes | Modell zu `ANTHROPIC_API_KEY`. |
| `BACKUP_KEEP_DAYS` | `30` | Dumps, die älter sind, löscht `backup` nach jedem erfolgreichen Dump. |
| `BACKUP_EVERY_HOURS` | `24` | Abstand der regelmäßigen Dumps ab Start des Dienstes. `0` = nur beim Start und vor Migrationen. |
| `BACKUP_BEFORE_MIGRATE` | `true` | Stehen Migrationen an, fordert die App vorher einen Dump an und wartet darauf; läuft `backup` nicht, startet die App nicht (außer bei leerer Datenbank). `false` = ausdrücklich ohne Dump migrieren (nur vorübergehend). |
| `BACKUP_WAIT_SECONDS` | `900` | Wie lange die App vor einer Migration auf den Dump wartet. |
| `RUN_MIGRATIONS` | `true` | Nur zur Fehlersuche: `false` überspringt die Migrationen beim Start der App. |
| `OCR_ENABLED` | `true` | Texterkennung (OCR) gescannter PDFs und Fotos von Schriftstücken im Worker ([fehlersuche.md](fehlersuche.md#texterkennung)). Wirkt nur, wenn tesseract und poppler-utils im Image sind (ab dem Paket „ocr“). `false` = aus; Dokumente ohne Text zeigen dann „Texterkennung nicht verfügbar“. |
| `OCR_MAX_PAGES` | `20` | Nur die ersten N Seiten eines PDFs werden erkannt (1–500); das Ergebnis vermerkt „nur die ersten N von M Seiten“. |
| `OCR_MAX_MB` | `25` | Größere Dateien werden nicht erkannt (1–200). |
| `OCR_TIMEOUT_SECONDS` | `120` | Zeitlimit je Seite bzw. Bild (10–540). Der ganze Lauf eines Dokuments endet spätestens nach 8 Minuten (dann bleibt es bei den erkannten Seiten). |
| `COMPOSE_PROFILES` | leer | `mieter` startet zusätzlich das Mieter-Image und den Dienst `mieter-dateien`, der ihm die Dateien bereitstellt ([mieter-image.md](mieter-image.md)). |
| `MIETER_URL` | leer | Adresse des Mieter-Images mit `https://`, ohne Pfad, anderer Rechnername als `AUTH_URL`. Für die Verwaltung gilt sie erst mit `MIETER_UMGESTELLT`. |
| `MIETER_UMGESTELLT` | leer | Irgendein Wert (`ja`): Mieterbereich und Links für Interessenten nur noch unter `MIETER_URL`. Leer = alles wie bisher. |
| `MIETER_AUTH_SECRET` | leer | Eigenes Geheimnis des Mieter-Images, nie das der Verwaltung. |
| `MIETER_DB_PASSWORT` | leer | Passwort der eingeschränkten Datenbank-Rolle `immo_mieter`, die der Worker damit anlegt (mindestens 16 Zeichen, nur Ziffern und Buchstaben: `openssl rand -hex 32`). |
| `MIETER_BIND`, `MIETER_PORT` | `127.0.0.1`, `3001` | Adresse und Port auf dem Host für den Reverse Proxy. |
| `MIETER_EINGANG_MAX_MB` | `1000` | So viel MB dürfen Uploads von Mietern und Interessenten zusammen belegen, bis `mieter-dateien` sie übernommen hat (1–1.000.000; Unlesbares = Vorgabe, [mieter-image.md](mieter-image.md#dateien)). |
| `MIETER_EINGANG_MAX_MB_JE_ABSENDER` | `100` | Dasselbe je Mietverhältnis bzw. Interessent. Unter 50 passen die fünf Nachweise eines Links nicht mehr sicher hinein. |
| `DB_WAIT_SECONDS` | `60` | Wie lange App und Worker beim Start auf die Datenbank warten, bevor sie mit Fehler enden. |

## Fest im Stack

Diese Werte setzt `docker-compose.yml` selbst; ein Eintrag in Portainer ändert nichts.

| Variable | Wert | Warum |
|---|---|---|
| `DATABASE_URL` | aus `POSTGRES_*`, Host `db` | Verbindung zur Datenbank im Stack. |
| `DATA_DIR` | `/srv/data/app` | Datenordner im Container, auf dem Host `${DATA_ROOT}/app`. |
| `NODE_ENV` | `production` (im Image) | Die Test-Anmeldung ist damit immer aus. |
| `PORT`, `HOSTNAME` | `3000`, `0.0.0.0` (im Image) | Die App lauscht im Container immer auf Port 3000. |

## Eine Variable ändern

1. Portainer → **Stacks** → `immo` → **Edit stack settings**.
2. Unter **Environment variables** den Wert ändern oder ergänzen.
3. Speichern und mit **Pull and redeploy** neu starten.

Nicht ändern, sobald Daten existieren: `AUTH_SECRET`, `GEHEIMNIS_SCHLUESSEL` (sobald gesetzt), `POSTGRES_USER`, `POSTGRES_DB`, `DATA_ROOT` (außer beim
bewussten Umzug der Daten). `POSTGRES_PASSWORD` nur zusammen mit dem Passwort in der laufenden Datenbank
(`ALTER USER immo PASSWORD '…'` über `docker exec -it immo-db-1 psql -U immo`).
