# Fehlersuche

Typische Fehlerbilder im Betrieb, ihre Ursache und was hilft. Begriffe wie `AUTH_URL` oder `APP_PORT` erklären
[variablen.md](variablen.md) und [reverse-proxy.md](reverse-proxy.md).

## Werkzeuge

### Logs lesen

Jeder der vier Dienste schreibt ein eigenes Log (je Dienst höchstens 3 × 10 MB). In Portainer: **Containers** →
Container (z. B. `immo-app-1`) → **Logs**. Auf dem Host (Stack-Name `immo`):

```sh
docker logs --tail 200 immo-app-1
docker logs --tail 200 immo-worker-1
docker logs --tail 200 immo-backup-1
docker logs --tail 200 immo-db-1
```

| Präfix | Dienst | Bedeutung |
|---|---|---|
| `[start]` | app, worker | Start: Umgebung, Datenordner, Warten auf die Datenbank, Sicherung vor der Migration, Migrationen |
| `Start abgebrochen:` | app, worker | Pflichtvariable fehlt oder ist ungültig (z. B. `ADMIN_EMAILS` ohne Adresse) |
| `[backup]` | backup | Dumps, Anforderungen der App |

### Gesundheit prüfen

```sh
curl -s http://127.0.0.1:3000/api/health
```

| Antwort | Bedeutung |
|---|---|
| `{"status":"ok"}` (200) | App läuft, Datenbank erreichbar |
| `{"status":"fehler"}` (503) | Datenbank nicht erreichbar — Dienst `db` und `POSTGRES_PASSWORD` prüfen |
| keine Antwort | Dienst `app` läuft nicht oder `APP_PORT` ist ein anderer |

Die Antwort nennt bewusst keine Version und keine Einzelheiten (sie ist ohne Anmeldung abrufbar, bis 0.2.40 enthielt
sie `datenbank` und `version`). Die laufende Version steht nach der Anmeldung in der Oberfläche (Seitenleiste und
**Hilfe**).

Die Reihenfolge beim Start ist fest: `db` → `backup` (erster Dump) → `app` (Migrationen, dann App) → `worker`.
Hängt einer, ist der davor die Ursache.

## Start und Aktualisieren

| Fehlerbild | Ursache | Abhilfe |
|---|---|---|
| Portainer: „required variable … is missing a value: … fehlt“ | Pflichtvariable nicht gesetzt. | Variable im Stack eintragen ([variablen.md](variablen.md#pflicht)). |
| Portainer: „pull access denied“ / „unauthorized“ für `ghcr.io/soschlegel/immo-handler` | Paket auf ghcr.io noch privat. | Paket auf **Public** stellen oder Portainer an ghcr.io anmelden ([portainer.md](portainer.md#1-image-erreichbar-machen-einmalig)). |
| Portainer: „manifest unknown“ | Der Bau auf GitHub ist noch nicht fertig oder fehlgeschlagen, oder `IMAGE_TAG` gibt es nicht. | Reiter **Actions** prüfen; `IMAGE_TAG` berichtigen. |
| Portainer: „port is already allocated“ | `APP_PORT` auf dem Host belegt. | Anderen `APP_PORT` wählen, Proxy-Ziel anpassen. |
| `backup` bleibt „starting“, Log „Dump fehlgeschlagen“ | Datenbank nicht erreichbar oder falsches Passwort. | Log von `db` lesen; `POSTGRES_PASSWORD` muss zum Passwort der bestehenden Datenbank passen. |
| `app` endet mit „Keine Sicherung nach 900s“ oder „Sicherung vor der Migration fehlgeschlagen“ | `backup` erstellt den Dump nicht (Log von `backup`). | Ursache im Log von `backup` beheben; im Notfall einmalig `BACKUP_BEFORE_MIGRATE=false`. |
| `app` endet mit „Migrationen stehen an, aber der Sicherungsdienst (Dienst backup) läuft nicht“ | `backup` läuft nicht oder sein Lebenszeichen `app/.backup/alive` ist älter als 2 min (z. B. Dienst gestoppt, anderer `DATA_ROOT`). | `backup` starten bzw. sein Log lesen, dann `app` neu starten. Nur wenn bewusst ohne Dump migriert werden soll: einmalig `BACKUP_BEFORE_MIGRATE=false`, danach wieder entfernen. |
| `app` endet mit „Migration fehlgeschlagen“ | Eine Migration ließ sich nicht anwenden. | Log von `app` lesen; der Dump von vor dem Update liegt unter `backups/` ([sicherung.md](sicherung.md#wiederherstellen)). |
| Neues Image kommt nicht an | **Re-pull image** aus bzw. `deploy` noch nicht nachgezogen. | **Pull and redeploy** mit **Re-pull image**; im Reiter **Actions** prüfen, ob der Job „Branch deploy nachziehen“ grün ist. |

## Datenordner und Rechte

`app` und `worker` starten als root, übereignen `${DATA_ROOT}/app` der uid 1001 und laufen dann als Nutzer `immo`;
`backup` übereignet `${DATA_ROOT}/backups` der uid 1001 und läuft ebenfalls als uid 1001
([sicherung.md](sicherung.md#rechte-und-ordner)).

| Fehlerbild | Ursache | Abhilfe |
|---|---|---|
| Log `[start] FEHLER: uid 1001 kann nicht in /srv/data/app schreiben` | ACLs (Synology) oder ein Netzlaufwerk ohne `chown`. | Auf der Synology die ACL des Ordners entfernen bzw. Schreibrecht für uid 1001 geben; Netzlaufwerke (SMB/NFS mit `root_squash`) meiden. |
| Log `[backup] FEHLER: /srv/data/app/.backup ist kein Ordner (Link?)` | `${DATA_ROOT}/app/.backup` wurde durch einen Link oder eine Datei ersetzt. | Den Eintrag auf dem Host löschen (`rm ${DATA_ROOT}/app/.backup`), Stack neu starten; die Dienste legen den Ordner neu an. Wer hat ihn ersetzt? |
| `backup` endet sofort, Log „Operation not permitted“ bei `chown` | Dateisystem von `${DATA_ROOT}` ohne `chown` (Netzlaufwerk, ACLs). | Wie oben: `DATA_ROOT` auf ein lokales Linux-Dateisystem legen. |
| `db` startet nicht: „data directory has wrong ownership“ / „invalid permissions“ | `${DATA_ROOT}` liegt auf einem Dateisystem ohne Unix-Rechte. | `DATA_ROOT` auf ein lokales Linux-Dateisystem legen. |
| Hochgeladene Dokumente lassen sich nach einer Wiederherstellung nicht öffnen | Datenordner älter als der Dump oder fehlt. | [sicherung.md](sicherung.md#reihenfolge-und-zusammenpassen). |

## Anmeldung

| Fehlerbild | Ursache | Abhilfe |
|---|---|---|
| Der Knopf für GitHub oder Google fehlt, „Es ist noch kein Anmeldeanbieter eingerichtet“ | Id oder Secret des Anbieters leer. | `AUTH_GITHUB_*` bzw. `AUTH_GOOGLE_*` setzen, Stack neu starten. |
| GitHub: „redirect_uri is not associated with this application“, Google: „redirect_uri_mismatch“ | Rückrufadresse beim Anbieter passt nicht zu `AUTH_URL`. | Beim Anbieter genau `<AUTH_URL>/api/auth/callback/github` bzw. `/google` eintragen. |
| Nach der Anmeldung „nicht freigeschaltet“ | Die E-Mail beim Anbieter steht weder in `ADMIN_EMAILS` noch ist sie eingeladen. | Adresse in `ADMIN_EMAILS` aufnehmen oder unter **Einstellungen › Zugang** einladen. |
| Weiterleitung auf `http://0.0.0.0:3000/…` oder Anmeldung scheitert | `AUTH_URL` fehlt das Schema oder sie entspricht nicht der Adresse im Browser. | `AUTH_URL=https://immo.example.de` setzen. |
| MCP oder Teilen-Ziel antworten mit 403 | Der Proxy ändert `Origin`/`Host`, oder `AUTH_URL` ist eine andere Adresse. | [reverse-proxy.md](reverse-proxy.md). |

## Hochladen und Worker

| Fehlerbild | Ursache | Abhilfe |
|---|---|---|
| 502 oder 413 beim Hochladen oder Teilen | Größengrenze im Proxy. | Grenze auf 60 MB setzen ([reverse-proxy.md](reverse-proxy.md)). |
| Text eines Dokuments wird nicht ausgelesen, KI-Auswertung startet nicht | Worker läuft nicht. | Container `worker` prüfen (läuft er? Log). |
| „An die KI senden“ ist ausgegraut | Kein KI-Endpunkt und kein `ANTHROPIC_API_KEY`. | Unter **Einstellungen › Automatik › KI** einen Endpunkt anlegen. |

## Texterkennung

Gescannte PDFs ohne Textebene und Fotos von Schriftstücken (JPEG, PNG, WebP; nicht Kategorie „Foto“) liest der
Worker mit tesseract (Deutsch). Stand und Nachlauf: **Einstellungen › Automatik › Texterkennung**.

| Fehlerbild | Ursache | Abhilfe |
|---|---|---|
| „Texterkennung nicht verfügbar“ | Image ohne tesseract (vor dem Paket „ocr“) oder `OCR_ENABLED=false`. | Image aktualisieren bzw. Variable entfernen, Stack neu starten, dann unter Einstellungen den Nachlauf starten. |
| „Zeitlimit überschritten“ | Seite zu aufwendig für den Rechner. | `OCR_TIMEOUT_SECONDS` erhöhen (bis 540), „Texterkennung erneut starten“ am Dokument. |
| „zu groß“ / „zu klein“ | `OCR_MAX_MB` überschritten; Bilder unter 600 Pixel Kantenlänge (Logos) oder über 60 Megapixel. | Grenze erhöhen bzw. Bild in besserer Auflösung hochladen. |
| „nur die ersten 20 von 57 Seiten“ | Seitengrenze `OCR_MAX_PAGES`. | Grenze erhöhen und am Dokument erneut starten. |
| Mehrseitiges TIFF: „brauchen tiffcp“ | Image ohne `tiff-tools` (vor dem Paket „textki“) und mehr Seiten als `OCR_MAX_PAGES`. | Image aktualisieren; einseitige und kurze TIFF gehen auch ohne. |
| TIFF ohne Vorschau („Bitte herunterladen“) | `sharp` fehlt oder kann die Datei nicht lesen. | Datei herunterladen; Texterkennung und Suche sind davon nicht betroffen. |
| Erkannter Text voller Fehler | Schlechter Scan (unter 200 dpi, schief, Foto mit Schatten). | Neu scannen (300 dpi, Graustufen); der Text ist ohnehin als „per Texterkennung“ gekennzeichnet. |

**Last und Dauer des Nachlaufs:** Der Worker erkennt immer nur ein Dokument gleichzeitig, mit niedriger Priorität
(`nice`) und einem Prozessorkern; andere Jobs (Gmail, Text auslesen, KI) kommen dazwischen, weil der Nachlauf nur
zwei Jobs gleichzeitig einreiht. Gemessen (Image, ein Prozessorkern eines Desktop-Rechners): etwa 1,4 Sekunden je
A4-Seite, Speicher des ganzen Worker-Containers in der Spitze etwa 130 MB. Ein kleiner NAS-Prozessor ist eher drei- bis
sechsmal langsamer: 500 gescannte Dokumente mit je 2 Seiten brauchen dann grob 1–2 Stunden. Der Arbeitsordner
liegt im Temp-Ordner des Containers und wird nach jedem Lauf gelöscht. Nachlauf mehrfach starten schadet nicht.

## Gmail verbinden

Scheitert **Gmail verbinden** (Einstellungen › Automatik › Gmail), steht dort ein fester Text mit dem Grund; die Kennung steht im Abfrageteil der Adresse (`?gmail=…`). Einzelheiten nur im Log des Containers `app` (`Gmail verbinden: …`, Tokens verdeckt).

| Kennung / Meldung | Ursache | Abhilfe |
|---|---|---|
| `scope` – „Der Lesezugriff auf Gmail wurde nicht erteilt“ | Auf der Zustimmungsseite das Häkchen „E-Mails ansehen“ nicht gesetzt (`gmail.readonly` fehlt in der Token-Antwort). | Erneut verbinden und das Häkchen setzen. |
| `api` – „Die Gmail API ist im Google-Projekt nicht aktiviert“ | Profil-Abruf liefert 403 `accessNotConfigured` / `SERVICE_DISABLED`. | In der Google Cloud Console im Projekt der OAuth-App die **Gmail API** aktivieren, einige Minuten warten, erneut verbinden. |
| `refresh-token` – „Google hat kein Refresh-Token geliefert“ | Die App hatte schon Zugriff; Google gibt das Refresh-Token nur beim ersten Mal. | Im Google-Konto unter Sicherheit › Drittanbieter-Zugriff den Zugriff der App entfernen, erneut verbinden. |
| `client` – „Google kennt die App nicht oder das Secret passt nicht“ | Code-Tausch: `invalid_client` bzw. `unauthorized_client`. | `AUTH_GOOGLE_ID` und `AUTH_GOOGLE_SECRET` mit dem OAuth-Client vergleichen, Stack neu starten. |
| `weiterleitung` – „Die Weiterleitungs-URI ist in der Google-App nicht eingetragen“ | Code-Tausch: `redirect_uri_mismatch`. | Beim OAuth-Client genau `<AUTH_URL>/api/gmail/callback` als Weiterleitungs-URI eintragen (zusätzlich zu `/api/auth/callback/google`). |
| `code-ungueltig` – „Google hat den Code nicht angenommen“ | Code-Tausch: `invalid_grant` (Code abgelaufen oder doppelt benutzt, seltener Secret oder URI). | Erneut verbinden; bleibt es, Secret und Weiterleitungs-URI prüfen. |
| `erreichbar` – „Google war nicht erreichbar“ | Netz, Zeitlimit, 429 oder 5xx. | Später erneut versuchen; ausgehende Verbindungen des Containers prüfen. |
| `google` – „Google hat das Verbinden abgelehnt. Einzelheiten stehen im Server-Log.“ | Alles andere. | Log des Containers `app` lesen. |

**Senden erlauben** (bei der Gmail-Verbindung unter Einstellungen › Automatik bzw. Konto) nutzt dieselben Kennungen, dazu `senden-erlaubt`, `senden-fehlt` (Häkchen „E-Mails senden“ nicht gesetzt; der Lesezugriff bleibt) und `anderes-konto` (bei Google ein anderes Konto gewählt als das verbundene; nichts geändert).

## E-Mail-Versand

| Meldung an der E-Mail | Ursache | Abhilfe |
|---|---|---|
| „Der Server hat Benutzername oder Passwort nicht angenommen“ | SMTP-Anmeldung abgelehnt. | Zugangsdaten prüfen; viele Anbieter verlangen ein App-Passwort. |
| „Dem Zertifikat des Servers wird nicht vertraut“ | Selbst signiertes, abgelaufenes oder auf einen anderen Namen ausgestelltes Zertifikat. | Servernamen wie im Zertifikat eintragen. Eigene Zertifizierungsstelle im Heimnetz: ihr Zertifikat dem Container `app` über `NODE_EXTRA_CA_CERTS` bekannt machen. Abschalten lässt sich die Prüfung nicht. |
| „Die verschlüsselte Verbindung kam nicht zustande“ | Verschlüsselung und Port passen nicht zusammen, oder der Server bietet kein STARTTLS. | TLS mit Port 465 oder STARTTLS mit Port 587. |
| „Der Server liegt im eigenen Netz“ | Server oder Port hat eine Person ohne Administratorrolle eingetragen, und die Adresse ist privat oder localhost. | Ein Administrator öffnet den Versandweg und speichert ihn. |
| Versandweg „nicht nutzbar“ | Gmail getrennt, neu zu verbinden, anderes Postfach verbunden oder „Senden“ bei Google entzogen; der Grund steht am Weg. | Die Person, der das Postfach gehört, verbindet es neu bzw. wählt „Senden erlauben“. Bei einem anderen Postfach den Weg neu anlegen. |
| „unklar“ | Nachricht vollständig übergeben, aber keine Bestätigung. | Im Postfach nachsehen, dann an der E-Mail eintragen. Die App sendet nicht von selbst erneut. |

Im Log des Containers `app` stehen nur Kennungen (`SMTP-Versand: EAUTH 535`), nie Adressen, Text oder Zugangsdaten. Der Worker sendet keine E-Mails.

## Gmail-Abruf

Beim **Abruf** (Worker):

| Fehlerbild | Ursache | Abhilfe |
|---|---|---|
| „Google begrenzt die Zahl der Abrufe je Minute; der Abruf wird automatisch fortgesetzt.“ | Gmail meldet 429 oder 403 `rateLimitExceeded` (Grenze 6.000 Quota-Einheiten je Nutzer und Minute, z. B. beim ersten großen Import oder wenn andere Programme dasselbe Google-Projekt nutzen). Der Worker hat mehrmals gewartet und stellt den Job zurück. | Nichts tun: Der nächste Lauf macht weiter, schon gespeicherte Mails werden übersprungen. Bleibt es dauerhaft, andere Clients des Google-Projekts prüfen. |
| „Gmail: tägliche Grenze erreicht …“ | 403 `dailyLimitExceeded`/`quotaExceeded`. | Bis zum nächsten Tag warten; der geplante Abruf versucht es alle 15 Minuten erneut. |
