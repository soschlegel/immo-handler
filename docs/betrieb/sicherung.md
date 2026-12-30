# Sichern und Wiederherstellen

Eine vollständige Sicherung besteht aus **drei** Teilen, die zusammengehören:

1. **Datenbank-Dump** — `${DATA_ROOT}/backups/db_<Datum>_<Zeit>.sql.gz` (Zeit in UTC). Enthält alle Fachdaten,
   Nutzer, Sitzungen, Einladungen, AuditLog, API-Keys (nur als Hash) sowie die verschlüsselten Werte: Steuer-IDs der Eigentümer,
   Gmail-Token, SMTP-Passwörter, Keys der KI-Endpunkte, TOTP-Geheimnisse und die Schlüssel der Mitteilungen aufs Gerät.
2. **Datenordner** — `${DATA_ROOT}/app` mit `files/` (Inhalte der Dokumente und des Eingangs, benannt nach
   SHA-256).
3. **`AUTH_SECRET`** und, falls gesetzt, **`GEHEIMNIS_SCHLUESSEL`** aus den Stack-Variablen (Portainer). Ohne
   dieselben Werte sind die verschlüsselten Werte im Dump verloren, darunter die Steuer-IDs
   ([vollständige Liste](#auth_secret-geändert-oder-verloren)). **Getrennt vom Dump, aber ebenso sicher aufbewahren**
   (Passwortmanager, dazu ein Ausdruck im Tresor): Wer beides zusammen hat, kann alles lesen; wer nur den Dump hat, bekommt
   diese Werte nicht zurück.

`${DATA_ROOT}/postgres` (die Rohdateien der Datenbank) ist im laufenden Betrieb nur mit einem
Dateisystem-Snapshot konsistent — maßgeblich sind die Dumps.

## Was der Stack selbst tut

Der Dienst `backup` läuft dauerhaft (keine Einmal-Container) und dumpt

| Wann | Hinweis |
|---|---|
| beim Start des Dienstes | erst danach gilt er als gesund und die App startet |
| vor jeder Migration | stehen Migrationen an, legt die App `${DATA_ROOT}/app/.backup/request-*` an und wartet (höchstens `BACKUP_WAIT_SECONDS`, Standard 900 s), bis `backup` den Dump bestätigt; scheitert er oder kommt er nicht, startet die App nicht. Läuft kein `backup` (sein Lebenszeichen `.backup/alive` fehlt oder ist älter als 2 min), startet die App ebenfalls nicht (Exit 1, Meldung „Migrationen stehen an, aber der Sicherungsdienst … läuft nicht“; seit 0.2.19, vorher ging es ohne Dump weiter). Ausnahmen: eine leere Datenbank ohne jede Tabelle (Erstinstallation) wird ohne Dump migriert; `BACKUP_BEFORE_MIGRATE=false` migriert ausdrücklich ohne Dump (nur bewusst und vorübergehend, danach wieder entfernen) |
| alle `BACKUP_EVERY_HOURS` Stunden | Standard 24, gezählt ab Dienststart; `0` = nur Start und Anforderungen |

Jeder Dump ist `pg_dump --clean --if-exists --no-owner --no-privileges`, gzip-komprimiert, erst als `.tmp` geschrieben und dann
umbenannt (ein abgebrochener Dump hinterlässt keine halbe `.sql.gz`). Nach jedem erfolgreichen Dump werden Dumps
gelöscht, die älter als `BACKUP_KEEP_DAYS` (Standard 30) Tage sind. Scheitert der erste Dump, versucht der Dienst
es jede Minute erneut und bleibt bis dahin ungesund (die App startet nicht). Log: `docker logs immo-backup-1`.

`--no-owner` und `--no-privileges`: Der Dump lässt sich auch einspielen, wo der Datenbank-Benutzer anders heißt oder es die Rolle
des Mieter-Images nicht gibt. Dafür fehlen darin deren Rechte; der Worker setzt sie bei jedem Start neu
([mieter-image.md](mieter-image.md#datenbank-rolle)). Nach dem Einspielen muss er also neu starten, bevor das Mieter-Image an die Datenbank kommt.

Einen Dump sofort auslösen (innerhalb von 5 s):

```sh
docker exec -u 1001 immo-backup-1 touch /srv/data/app/.backup/request-hand
```

Ohne SSH geht das in Portainer: **Containers** → `immo-backup-1` → **Console** → **Connect**, dann denselben
`touch`-Befehl eingeben. Im Log erscheinen „Sicherung angefordert (request-hand)“ und „Datenbank gesichert (…
Bytes)“.

Mit dem Mieter-Image kommt **`${DATA_ROOT}/mieter/eingang`** dazu: Dort liegen Uploads von Mietern und Interessenten, bis sie nach
wenigen Sekunden übernommen sind, meist also nichts. `${DATA_ROOT}/mieter/freigabe` nicht sichern: Das sind Kopien, die der Dienst
`mieter-dateien` beim Start neu anlegt.

Den Datenordner kopiert der Stack **nicht** (er läge auf demselben Datenträger). Er gehört in die Sicherung des
Hosts (Synology Hyper Backup, restic, …): **`${DATA_ROOT}/backups` und `${DATA_ROOT}/app` gemeinsam**, mit
Versionierung, zeitlich **nach** dem Dump (z. B. Dump alle 24 h ab Start, Host-Sicherung täglich nachts).
`AUTH_SECRET` und die übrigen Stack-Variablen getrennt aufbewahren (Passwortmanager).

## Rechte und Ordner

Seit haertung2 sieht jeder Dienst nur seinen Teil von `${DATA_ROOT}`:

| Dienst | eingebunden | läuft als |
|---|---|---|
| `db` | `postgres/` (als PGDATA) | `postgres` (uid 70 des Images) |
| `backup` | `backups/` und `app/` (für `app/.backup/`) | uid 1001 |
| `app`, `worker` | nur `app/` | uid 1001 |
| `mieter-dateien` (nur mit Mieter-Image) | `app/`, `mieter/freigabe/`, `mieter/eingang/` | uid 1001 |
| `mieter` (nur mit Mieter-Image) | `mieter/freigabe/` (nur lesend), `mieter/eingang/` | uid 1001 |

- `backups/` hat die Rechte 700, jeder Dump 600 (umask 077). `app` und `worker` haben `backups/` und `postgres/` nicht
  eingebunden; ein Fehler in der App kann die Dumps weder lesen noch löschen.
- Alle vier Dienste starten als root, übernehmen ihre Ordner und laufen danach ohne root-Rechte und ohne
  Fähigkeiten weiter (`no-new-privileges`, alle Fähigkeiten entzogen bis auf die für Übereignen und Nutzerwechsel).
  `app`, `worker` und `backup` laufen zusätzlich mit schreibgeschütztem Dateisystem; beschreibbar sind nur ihre Ordner
  und `/tmp` (tmpfs, im Arbeitsspeicher, höchstens 256 MB bei `app`/`worker`).
- `backup` läuft als dieselbe uid 1001 wie die App, weil beide in `app/.backup/` schreiben und löschen (Anforderung
  `request-*`, Antwort `*.done`/`*.failed`, Lebenszeichen `alive`). root fasst dabei nur die Ordner `backups/` (samt
  Inhalt) und `app/` selbst an, nie den Inhalt von `app/`. Bearbeitet werden nur Anforderungen mit Namen
  `request-<Buchstaben, Ziffern, _ oder ->` (höchstens 64 Zeichen), die echte Dateien sind; Links und andere Namen
  bleiben liegen. Ist `app/.backup` selbst kein Ordner (z. B. ein Link), bearbeitet `backup` nichts und meldet es im
  Log — die App migriert dann nicht.

### Update einer bestehenden Installation (bis 0.2.40)

**Zu tun ist nichts außer dem üblichen Aktualisieren des Stacks** ([portainer.md](portainer.md#8-aktualisieren)). Beim
ersten Start mit der neuen `docker-compose.yml` passiert von selbst:

1. `db` bindet `${DATA_ROOT}/postgres` direkt als PGDATA ein. Das ist derselbe Ordner wie bisher (früher war
   `${DATA_ROOT}` eingebunden und PGDATA dessen Unterordner `postgres/`); die Datenbank startet unverändert.
2. `backup` übereignet `backups/` und alle bisherigen Dumps (bisher root, 644) der uid 1001 und setzt die Rechte auf
   700 bzw. 600, dann den ersten Dump wie gewohnt.
3. `app` und `worker` finden `app/` wie bisher (uid 1001) vor; stehen Migrationen an, läuft „Sicherung vor Migration“
   über `app/.backup/` wie bisher.

Wer die Dumps auf dem Host mit einem anderen Nutzer als root liest (z. B. eine Sicherungssoftware ohne root), braucht
dafür jetzt Leserecht über uid 1001 oder root. Hyper Backup und andere als root laufende Sicherungen sind nicht
betroffen. Zurück auf einen Stand bis 0.2.40 geht ohne Handgriff: Der alte `backup` läuft als root und kann alles
lesen und schreiben.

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

**Zuerst den Dump prüfen, solange die alte Datenbank noch da ist.** Eine abgeschnittene Datei (Kopie abgebrochen, Platte voll)
fällt beim Einspielen nicht sicher auf: In der Probe endete der Befehl bei zwei von sechs beschädigten Dumps ohne Fehler, es fehlten dann aber
Fremdschlüssel. Beide Prüfungen müssen „in Ordnung“ melden; die zweite findet auch einen Dump, der schon vor dem
Komprimieren abgebrochen ist.

```sh
# 0. Dump prüfen (Bash)
set -o pipefail
DUMP=/volume1/restore/immo/db_2026-12-19_030000.sql.gz
gunzip -t "$DUMP" && echo "Datei in Ordnung"
gunzip -c "$DUMP" | tail -n 8 | grep -q 'PostgreSQL database dump complete' && echo "Ende in Ordnung"
```

Meldet eine der beiden nichts, hier aufhören und einen anderen Dump nehmen.

```sh
# 1. App und Worker anhalten (Datenbank und backup laufen weiter)
docker stop immo-worker-1 immo-app-1

# 2. Datenbank löschen, leer anlegen und den Dump einspielen (in derselben Shell wie Schritt 0)
docker exec immo-db-1 psql -U immo -d postgres \
  -c 'DROP DATABASE immo WITH (FORCE);' -c 'CREATE DATABASE immo;'
gunzip -c "$DUMP" \
  | docker exec -i immo-db-1 psql -U immo -d immo -v ON_ERROR_STOP=1 --single-transaction -q > /dev/null \
  && echo "Eingespielt"

# 2b. Gegenprobe: Beide Zeilen müssen dieselben Zahlen nennen (Tabellen, Fremdschlüssel)
echo "$(gunzip -c "$DUMP" | grep -c '^CREATE TABLE ') $(gunzip -c "$DUMP" | grep -c '^    ADD CONSTRAINT .* FOREIGN KEY ')"
docker exec immo-db-1 psql -U immo -d immo -tA -F ' ' -c "SELECT
  (SELECT count(*) FROM pg_tables WHERE schemaname = 'public'),
  (SELECT count(*) FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace);"

# 3. Datenordner zurückkopieren (ersetzt den aktuellen)
rsync -a --delete /volume1/restore/immo/app/ /volume1/docker/immo/app/

# 4. Wieder starten. Die App übereignet beim Start die zurückkopierten Dateien uid 1001, fordert vor ggf. nötigen
#    Migrationen einen Dump an und migriert; danach der Worker:
docker start immo-app-1 immo-worker-1
```

Zu Schritt 2:

- **Warum löschen statt darüber einspielen?** Der Dump löscht zwar vorhandene Tabellen (`--clean`), aber nur die, die er selbst kennt. Hat die
  Datenbank inzwischen eine neuere Tabelle, die auf eine alte verweist, bricht das Einspielen ab („cannot drop constraint … because other objects
  depend on it“). In einer leeren Datenbank gibt es das nicht.
- **`--single-transaction` und `ON_ERROR_STOP`:** Beim ersten Fehler wird alles zurückgenommen, die Datenbank bleibt leer statt halb gefüllt. Vor
  einer zu kurzen Datei schützt das nicht: Bricht sie zwischen zwei Befehlen ab, gilt sie als fertig. Darum Schritt 0 und die Gegenprobe.
- **`prisma migrate status` ist keine Gegenprobe:** Es vergleicht nur die Liste der Migrationen und meldete in der Probe auch bei fehlenden
  Fremdschlüsseln „Database schema is up to date!“.

Nutzen Sie das Mieter-Image: Vor Schritt 2 auch `immo-mieter-1` und `immo-mieter-dateien-1` anhalten und in Schritt 3
`mieter/eingang/` zurückkopieren, wenn etwas darin lag. Danach in dieser Reihenfolge starten: `immo-app-1`, `immo-worker-1` (setzt auch
die Rechte der Datenbank-Rolle neu, sie stehen nicht im Dump), `immo-mieter-dateien-1` (baut `mieter/freigabe/` neu auf), `immo-mieter-1`.
Zeigt die Verwaltung an einem Foto oder Nachweis „konnte nicht übernommen werden“, war die Datei zum Zeitpunkt der Sicherung gerade unterwegs:
erneut hochladen lassen.

### Danach prüfen

1. `curl -s http://127.0.0.1:3000/api/health` → `{"status":"ok"}`.
2. `docker logs --tail 50 immo-worker-1`: „Worker gestartet.“ und mit Mieter-Image davor „Datenbank-Rolle „immo_mieter“ für das Mieter-Image
   eingerichtet.“ Steht dort „nicht eingerichtet“, kommt das Mieter-Image nicht an die Datenbank.
3. Anmelden, ein Dokument aus der letzten Zeit und ein altes öffnen, in der Suche einen bekannten Namen suchen.
4. Bei einem Eigentümer mit hinterlegter Steuer-ID nachsehen (als Administrator). Steht dort „nicht lesbar – bitte neu eingeben“, passt `AUTH_SECRET` bzw.
   `GEHEIMNIS_SCHLUESSEL` nicht zum Dump: den richtigen Wert eintragen, **bevor** etwas neu gespeichert wird.
5. **Einstellungen › Automatik › Ablage** zählt Einträge, deren Datei fehlt. Der Abgleich läuft höchstens einmal in 24 Stunden, und das alte Ergebnis steht
   mit im Dump: Es zählt erst, wenn „Zuletzt geprüft“ nach der Wiederherstellung liegt.
6. **Entwürfe von E-Mails** nicht ungeprüft senden: Eine E-Mail, die beim Dump noch Entwurf war und danach gesendet wurde, steht wieder als Entwurf
   da, ohne Hinweis. Im Postausgang des Postfachs nachsehen. Überhaupt fehlt alles, was nach dem Dump erfasst wurde.

Sitzungen und API-Keys aus dem Dump gelten weiter. Benutzer, Datenbankname und Container-Namen ggf. an die eigenen
Stack-Variablen (`POSTGRES_USER`, `POSTGRES_DB`) und den Stack-Namen anpassen.

## Wiederherstellen auf einem zweiten System üben

Mit einem echten Dump und dem echten Schlüssel verhält sich ein zweites System wie das erste. **Den Worker dort nicht starten:** Er ruft jede verbundene
Gmail-Adresse alle 15 Minuten ab (`src/server/jobs/arten/gmail.ts`) und sendet Mitteilungen an die Geräte von Verwaltung und Mietern
(`src/server/erinnerungen/`); einen Schalter dafür in den Variablen gibt es nicht.

- Nur Datenbank, Sicherung und App starten: `docker compose … up -d db backup app`. Portainer startet immer den ganzen Stack, dort geht das nicht.
- `COMPOSE_PROFILES` leer (kein Mieter-Image); `MIETER_URL`, `MIETER_UMGESTELLT` und `ANTHROPIC_API_KEY` leer.
- Ohne `AUTH_GOOGLE_ID` und `AUTH_GOOGLE_SECRET` kann auch ein versehentlich gestarteter Worker Gmail nicht abrufen; anmelden dann über GitHub. Gegen
  Mitteilungen hilft das nicht.
- Eigener `DATA_ROOT` und eigene `AUTH_URL`. In der App keine E-Mails senden und nichts an die KI geben: Das geht auch ohne Worker hinaus oder
  bleibt als Auftrag liegen.
- Danach Datenbank, Datenordner und Stack-Variablen des zweiten Systems löschen.

## Eigener Schlüssel für gespeicherte Geheimnisse (`GEHEIMNIS_SCHLUESSEL`)

Steuer-IDs der Eigentümer, Gmail-Token, SMTP-Passwörter, die Keys der KI-Endpunkte, die TOTP-Geheimnisse und die Schlüssel der Mitteilungen werden mit AES-256-GCM verschlüsselt
(`src/server/secret-box.ts`). Schlüsselbasis ist `GEHEIMNIS_SCHLUESSEL`, wenn gesetzt, sonst `AUTH_SECRET` (bis
0.2.18 immer `AUTH_SECRET`). Empfohlen ist ein eigener Wert: `AUTH_SECRET` dient auch Auth.js, und ein Wechsel des
einen soll den anderen nicht mitziehen.

Am besten gleich bei der Einrichtung setzen. Der spätere Wechsel lässt alle verschlüsselten Werte lesbar, nur der Kontoabgleich verliert sein
Gedächtnis (Schritt 4):

1. `openssl rand -base64 32` erzeugen, als `GEHEIMNIS_SCHLUESSEL` in die Stack-Variablen eintragen (mindestens 32
   Zeichen, sonst starten App und Worker nicht) und getrennt sichern. `AUTH_SECRET` **unverändert lassen**.
2. Stack neu starten. Neue und neu gespeicherte Werte werden mit `GEHEIMNIS_SCHLUESSEL` verschlüsselt; beim Lesen
   wird zuerst `GEHEIMNIS_SCHLUESSEL`, dann `AUTH_SECRET` versucht — vorhandene Werte bleiben also lesbar.
3. Vorhandene Werte gehen erst auf den neuen Schlüssel über, wenn sie neu gespeichert werden (Steuer-IDs, SMTP-Passwort und KI-Keys
   neu eintragen, Gmail neu verbinden, zweiten Faktor neu einrichten). Solange alte Werte existieren, wird `AUTH_SECRET` zum
   Lesen gebraucht; es darf ohnehin nicht geändert werden.
4. Der Kontoabgleich erkennt gemerkte Zuordnungen und schon eingelesene Umsätze an Prüfwerten, die nur mit dem aktuellen Schlüssel entstehen. Offene
   Umsätze deshalb vorher erledigen; danach wie [unten](#auth_secret-geändert-oder-verloren) beim Kontoabgleich beschrieben.

`GEHEIMNIS_SCHLUESSEL` nach dem Setzen nie mehr ändern oder entfernen: damit verschlüsselte Werte sind sonst
unlesbar (Folgen wie unten).

## `AUTH_SECRET` geändert oder verloren

**Fachdaten sind betroffen: Die Steuer-IDs der Eigentümer sind damit verschlüsselt und ohne den alten Wert verloren.** Ist der alte Wert noch
irgendwo da (Portainer, Passwortmanager, `stack.env`), zuerst ihn wieder eintragen – dann ist alles wieder lesbar. Lief der Worker inzwischen mit dem falschen Wert, nur Gmail neu verbinden (er hat die Verbindungen als ungültig vermerkt).

Schlüssel ist `GEHEIMNIS_SCHLUESSEL`, wenn gesetzt, sonst `AUTH_SECRET`. Mit eigenem `GEHEIMNIS_SCHLUESSEL` betrifft ein verlorenes `AUTH_SECRET` nur Werte
aus der Zeit davor; ein verlorener `GEHEIMNIS_SCHLUESSEL` betrifft alles aus dieser Liste.

| Betroffen | Folge | Was zu tun ist |
|---|---|---|
| Steuer-IDs der Eigentümer | verloren; am Eigentümer steht „nicht lesbar – bitte neu eingeben“ | an jedem Eigentümer neu eingeben |
| Gmail-Verbindungen | Abruf und Versand über Gmail scheitern | jede Person: **Einstellungen › Automatik › Gmail** neu verbinden |
| SMTP-Passwörter der Versandwege | Versand scheitert | am Eigentümer beim Versandweg neu eintragen |
| Keys der KI-Endpunkte | Aufrufe scheitern | **Einstellungen › Automatik › KI** neu eintragen |
| Zwei-Faktor-Anmeldung | Codes der App gelten nicht mehr, verlangt wird der Faktor weiter | Wiederherstellungscode eingeben (die gelten weiter), Faktor abschalten und neu einrichten; ohne Codes am Mietverhältnis „Zweiten Faktor zurücksetzen“ |
| Mitteilungen aufs Gerät (Schlüssel der Installation und angemeldete Geräte) | keine Mitteilungen mehr; im Log des Workers jede Minute „Angaben für das Mieter-Image nachführen fehlgeschlagen“ | die unlesbaren Schlüssel löschen (Befehl unten), dann auf jedem Gerät neu einschalten; das gilt auch für Mieter |
| Kontoabgleich: gemerkte Zuordnungen (IBAN, Name) und Prüfwerte eingelesener Umsätze | Vorschläge statt sicherer Treffer; ein schon eingelesener Auszug gilt als neu | keine alten Auszüge noch einmal einlesen; gemerkte Zuordnungen und Regeln löschen und neu merken |
| Freigabe nach der PIN eines Interessenten-Links | endet sofort | PIN noch einmal eingeben |

```sh
# Nur nach einem Wechsel: Die App erzeugt die Schlüssel der Mitteilungen dann neu.
docker exec immo-db-1 psql -U immo -d immo \
  -c "DELETE FROM \"Systemzustand\" WHERE schluessel IN ('push-vapid', 'push-siegel');"
```

Nicht betroffen: übrige Fachdaten, Dokumente, Sitzungen (sie stehen in der Datenbank), API-Keys, Passwörter und Wiederherstellungscodes der Mieter,
Einladungen und Links für Interessenten samt PIN (alles nur als Hash ohne diesen Schlüssel). Das Mieter-Image hat ein eigenes `MIETER_AUTH_SECRET`;
damit verschlüsselt sind nur die zweiten Faktoren, die dort eingerichtet wurden.

## Geprüft

Am 19.12.2026 lokal mit dem Produktions-Image (Docker Desktop unter Windows, `DATA_ROOT` auf einem Windows-Ordner):
Stack gestartet, PDF über die Oberfläche hochgeladen (Worker liest den Text aus), Dump beim Start, Dump auf
Anforderung vor einer ausstehenden Migration, Dump über `request-hand`, Datenbank gelöscht und leer neu angelegt,
Dump eingespielt, Stack neu gestartet → App gesund, keine ausstehende Migration, Dokument samt Datei (gleicher
SHA-256) wieder abrufbar.

Am 30.12.2026 mit PostgreSQL 17 und Beispieldaten (103 Tabellen, 175 Fremdschlüssel), nur die Datenbank: die Befehle aus „Wiederherstellen“ mit einem
heilen Dump und mit sechs abgeschnittenen (30, 60, 80, 95 und 99 % der Datei; dazu einer, dem die letzten 40 Zeilen fehlten, richtig komprimiert). Den
heilen meldeten alle Prüfungen in Ordnung, jeden abgeschnittenen erkannte Schritt 0. Ohne diese Prüfung liefen die beiden letzten durch: beim Dump mit 99 % meldete nur
`pipefail` den Fehler, beim letzten nichts; die Gegenprobe zeigte 102 bzw. 171 statt 175 Fremdschlüssel. Den Wechsel des Schlüssels
probiert: Steuer-ID, Mitteilungen und Prüfwerte des Kontoabgleichs samt dem Befehl oben. Die übrigen Zeilen der Tabelle und der Abschnitt
zum zweiten System stammen aus dem Code.
