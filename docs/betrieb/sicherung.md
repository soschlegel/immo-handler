# Sichern und Wiederherstellen

Eine vollständige Sicherung besteht aus **drei** Teilen, die zusammengehören:

1. **Datenbank-Dump** — `${DATA_ROOT}/backups/db_<Datum>_<Zeit>.sql.gz` (Zeit in UTC). Enthält alle Fachdaten,
   Nutzer, Sitzungen, Einladungen, AuditLog, API-Keys (nur als Hash) sowie die mit `AUTH_SECRET` verschlüsselten
   Gmail-Token, Keys der KI-Endpunkte und TOTP-Geheimnisse.
2. **Datenordner** — `${DATA_ROOT}/app` mit `files/` (Inhalte der Dokumente und des Eingangs, benannt nach
   SHA-256).
3. **`AUTH_SECRET`** und, falls gesetzt, **`GEHEIMNIS_SCHLUESSEL`** aus den Stack-Variablen (Portainer). Ohne
   dieselben Werte sind die verschlüsselten Werte im Dump unlesbar (siehe unten). Dump und Schlüssel getrennt und nur
   für Berechtigte zugänglich aufbewahren.

`${DATA_ROOT}/postgres` (die Rohdateien der Datenbank) ist im laufenden Betrieb nur mit einem
Dateisystem-Snapshot konsistent — maßgeblich sind die Dumps.

## Was der Stack selbst tut

Der Dienst `backup` läuft dauerhaft (keine Einmal-Container) und dumpt

| Wann | Hinweis |
|---|---|
| beim Start des Dienstes | erst danach gilt er als gesund und die App startet |
| vor jeder Migration | stehen Migrationen an, legt die App `${DATA_ROOT}/app/.backup/request-*` an und wartet (höchstens `BACKUP_WAIT_SECONDS`, Standard 900 s), bis `backup` den Dump bestätigt; scheitert er oder kommt er nicht, startet die App nicht. Läuft kein `backup` (sein Lebenszeichen `.backup/alive` fehlt oder ist älter als 2 min), startet die App ebenfalls nicht (Exit 1, Meldung „Migrationen stehen an, aber der Sicherungsdienst … läuft nicht“; seit 0.2.19, vorher ging es ohne Dump weiter). Ausnahmen: eine leere Datenbank ohne jede Tabelle (Erstinstallation) wird ohne Dump migriert; `BACKUP_BEFORE_MIGRATE=false` migriert ausdrücklich ohne Dump (nur bewusst und vorübergehend, danach wieder entfernen) |
| alle `BACKUP_EVERY_HOURS` Stunden | Standard 24, gezählt ab Dienststart; `0` = nur Start und Anforderungen |

Jeder Dump ist `pg_dump --clean --if-exists --no-owner`, gzip-komprimiert, erst als `.tmp` geschrieben und dann
umbenannt (ein abgebrochener Dump hinterlässt keine halbe `.sql.gz`). Nach jedem erfolgreichen Dump werden Dumps
gelöscht, die älter als `BACKUP_KEEP_DAYS` (Standard 30) Tage sind. Scheitert der erste Dump, versucht der Dienst
es jede Minute erneut und bleibt bis dahin ungesund (die App startet nicht). Log: `docker logs immo-backup-1`.

Einen Dump sofort auslösen (innerhalb von 5 s):

```sh
docker exec immo-backup-1 touch /srv/data/app/.backup/request-hand
```

Ohne SSH geht das in Portainer: **Containers** → `immo-backup-1` → **Console** → **Connect**, dann denselben
`touch`-Befehl eingeben. Im Log erscheinen „Sicherung angefordert (request-hand)“ und „Datenbank gesichert (…
Bytes)“.

Den Datenordner kopiert der Stack **nicht** (er läge auf demselben Datenträger). Er gehört in die Sicherung des
Hosts (Synology Hyper Backup, restic, …): **`${DATA_ROOT}/backups` und `${DATA_ROOT}/app` gemeinsam**, mit
Versionierung, zeitlich **nach** dem Dump (z. B. Dump alle 24 h ab Start, Host-Sicherung täglich nachts).
`AUTH_SECRET` und die übrigen Stack-Variablen getrennt aufbewahren (Passwortmanager).

## Reihenfolge und Zusammenpassen

Der Datenordner sollte vom **selben oder einem späteren** Zeitpunkt stammen als der Dump — nie umgekehrt:

| Lage | Folge |
|---|---|
| Datenordner neuer als der Dump | Dateien ohne Datenbankzeile — harmlos, sie belegen nur Platz |
| Datenordner älter als der Dump | Zeilen ohne Datei: Anzeigen und Herunterladen des Dokuments scheitern. Datei aus einer neueren Sicherung holen oder das Dokument löschen |

## Wiederherstellen

Beispiel für Stack `immo`, `DATA_ROOT=/volume1/docker/immo`, per SSH als root auf dem Host. Geht genauso auf einem
frisch eingerichteten Host: zuerst den Stack wie in [portainer.md](portainer.md) anlegen und einmal starten (legt
Datenbank und Ordner an), `postgres/` **nicht** aus der Sicherung zurückholen, sondern den Dump einspielen.

Vorher aus der Host-Sicherung den gewünschten Dump und den Ordner `app/` derselben Version holen, z. B. nach
`/volume1/restore/immo/`.

```sh
# 1. App und Worker anhalten (Datenbank und backup laufen weiter)
docker stop immo-worker-1 immo-app-1

# 2. Datenbank leeren und Dump einspielen
docker exec immo-db-1 psql -U immo -d postgres \
  -c 'DROP DATABASE immo WITH (FORCE);' -c 'CREATE DATABASE immo;'
gunzip -c /volume1/restore/immo/db_2026-12-19_030000.sql.gz \
  | docker exec -i immo-db-1 psql -U immo -d immo -v ON_ERROR_STOP=1 -q > /dev/null

# 3. Datenordner zurückkopieren (ersetzt den aktuellen)
rsync -a --delete /volume1/restore/immo/app/ /volume1/docker/immo/app/

# 4. Wieder starten. Die App übereignet beim Start die zurückkopierten Dateien uid 1001, fordert vor ggf. nötigen
#    Migrationen einen Dump an und migriert; danach der Worker:
docker start immo-app-1 immo-worker-1
```

Danach `curl -s http://127.0.0.1:3000/api/health` → `{"status":"ok",…}`, anmelden, einige Dokumente öffnen.
Sitzungen und API-Keys aus dem Dump gelten weiter. Benutzer, Datenbankname und Container-Namen ggf. an die eigenen
Stack-Variablen (`POSTGRES_USER`, `POSTGRES_DB`) und den Stack-Namen anpassen.

## Eigener Schlüssel für gespeicherte Geheimnisse (`GEHEIMNIS_SCHLUESSEL`)

Gmail-Token, die Keys der KI-Endpunkte und die TOTP-Geheimnisse werden mit AES-256-GCM verschlüsselt
(`src/server/secret-box.ts`). Schlüsselbasis ist `GEHEIMNIS_SCHLUESSEL`, wenn gesetzt, sonst `AUTH_SECRET` (bis
0.2.18 immer `AUTH_SECRET`). Empfohlen ist ein eigener Wert: `AUTH_SECRET` dient auch Auth.js, und ein Wechsel des
einen soll den anderen nicht mitziehen.

Wechsel (ohne Datenverlust):

1. `openssl rand -base64 32` erzeugen, als `GEHEIMNIS_SCHLUESSEL` in die Stack-Variablen eintragen (mindestens 32
   Zeichen, sonst starten App und Worker nicht) und getrennt sichern. `AUTH_SECRET` **unverändert lassen**.
2. Stack neu starten. Neue und neu gespeicherte Werte werden mit `GEHEIMNIS_SCHLUESSEL` verschlüsselt; beim Lesen
   wird zuerst `GEHEIMNIS_SCHLUESSEL`, dann `AUTH_SECRET` versucht — vorhandene Werte bleiben also lesbar.
3. Vorhandene Werte gehen erst auf den neuen Schlüssel über, wenn sie neu gespeichert werden (Gmail neu verbinden,
   KI-Keys neu eintragen, zweiten Faktor neu einrichten). Solange alte Werte existieren, wird `AUTH_SECRET` zum
   Lesen gebraucht; es darf ohnehin nicht geändert werden.

`GEHEIMNIS_SCHLUESSEL` nach dem Setzen nie mehr ändern oder entfernen: damit verschlüsselte Werte sind sonst
unlesbar (Folgen wie unten).

## `AUTH_SECRET` geändert oder verloren

Ohne `GEHEIMNIS_SCHLUESSEL` sind mit `AUTH_SECRET` Gmail-Token, die Keys der KI-Endpunkte und die TOTP-Geheimnisse
verschlüsselt (`src/server/secret-box.ts`). Mit einem anderen Wert (gilt entsprechend für einen geänderten
`GEHEIMNIS_SCHLUESSEL`):

- **Gmail:** Abruf scheitert; unter **Einstellungen › Automatik › Gmail** neu verbinden.
- **KI-Endpunkte:** Aufrufe scheitern; unter **Einstellungen › Automatik › KI** die Keys neu eintragen.
- **Zwei-Faktor-Anmeldung (Mieter):** Codes werden nicht mehr angenommen; der zweite Faktor muss neu eingerichtet
  werden.
- Nicht betroffen: Fachdaten, Dokumente, Sitzungen (in der Datenbank), API-Keys (Hash), Passwörter der Mieter
  (Hash).

## Geprüft

Am 19.12.2026 lokal mit dem Produktions-Image (Docker Desktop unter Windows, `DATA_ROOT` auf einem Windows-Ordner):
Stack gestartet, PDF über die Oberfläche hochgeladen (Worker liest den Text aus), Dump beim Start, Dump auf
Anforderung vor einer ausstehenden Migration, Dump über `request-hand`, Datenbank gelöscht und leer neu angelegt,
Dump eingespielt, Stack neu gestartet → App gesund, keine ausstehende Migration, Dokument samt Datei (gleicher
SHA-256) wieder abrufbar.
