# Installation mit Portainer

Schritt für Schritt vom leeren Host bis zur laufenden Instanz, danach Aktualisieren. Beispieladresse ist
`https://immo.example.de`, Beispielpfad `/volume1/docker/immo` (Synology); beides durch die eigenen Werte ersetzen.

Der Stack besteht nur aus dauerhaft laufenden Diensten:

| Dienst | Image | Aufgabe |
|---|---|---|
| `db` | `postgres:17-alpine` | Datenbank, kein Port nach außen |
| `backup` | `postgres:17-alpine` | Datenbank-Dumps beim Start, regelmäßig und vor Migrationen |
| `app` | `ghcr.io/soschlegel/immo-handler` | Web-Oberfläche, REST-API, MCP; wendet beim Start die Migrationen an |
| `worker` | dasselbe Image | Hintergrund-Jobs: Text aus Dokumenten auslesen, KI-Auswertung, Gmail-Abruf, Aufräumen |

Alle Daten liegen unter **einem** Host-Ordner `DATA_ROOT`: `postgres/` (Datenbank), `app/` (Dokumente und
Eingang unter `files/`) und `backups/` (Dumps).

```mermaid
flowchart LR
  P[Reverse Proxy<br/>https://immo.example.de] --> A[app<br/>127.0.0.1:3000]
  A --> D[(db)]
  W[worker] --> D
  B[backup] --> D
  A --- F["DATA_ROOT/app"]
  W --- F
  B --- K["DATA_ROOT/backups"]
  D --- G["DATA_ROOT/postgres"]
```

Die Schritte im Überblick:

1. [Image erreichbar machen](#1-image-erreichbar-machen-einmalig) (einmalig)
2. [Anmeldung bei GitHub/Google einrichten](#2-anmeldung-einrichten)
3. [Werte vorbereiten](#3-werte-vorbereiten)
4. [Host vorbereiten](#4-host-vorbereiten)
5. [Stack in Portainer anlegen](#5-stack-in-portainer-anlegen)
6. [Reverse Proxy einrichten](#6-reverse-proxy)
7. [Erster Start](#7-erster-start)
8. [Aktualisieren](#8-aktualisieren)

## 1. Image erreichbar machen (einmalig)

GitHub Actions (`.github/workflows/images.yml`) prüft bei jedem Push auf `main` Typen, Lint, Unit- und
Datenbank-Tests, baut dann das Image `ghcr.io/soschlegel/immo-handler` und legt es mit den Tags `latest` und
`sha-<7 Zeichen>` ab (bei Git-Tags `v*` zusätzlich die Version und `<major>.<minor>`). Danach zieht der Workflow den
Branch `deploy` auf diesen Commit nach.

**Neue Pakete sind auf ghcr.io zunächst privat.** Nach dem ersten Lauf einen der beiden Wege gehen:

- **Öffentlich stellen (einfach):** GitHub → Profil → **Packages** → `immo-handler` → **Package settings** →
  **Change visibility** → **Public**. Das Image enthält keine Geheimnisse; alle Werte kommen zur Laufzeit aus den
  Variablen des Stacks.
- **Privat lassen:** Personal Access Token (classic) mit `read:packages` anlegen und in Portainer unter
  **Registries** → **Add registry** → **Custom registry** für `ghcr.io` eintragen (Benutzername = GitHub-Login,
  Passwort = Token).

Wer einen Fork betreibt, setzt im Stack `IMAGE_REPO` auf sein eigenes Paket.

## 2. Anmeldung einrichten

Angemeldet wird über GitHub und/oder Google (Mieter mit E-Mail und Passwort, das richtet die App selbst ein).
Mindestens ein Anbieter muss eingerichtet sein; Klickwege im [Wurzel-README](../../README.md#oauth-apps-anlegen).
Rückrufadressen: `https://immo.example.de/api/auth/callback/github` bzw. `/google`. Für „Gmail verbinden“ dieselbe
Google-App mit der zusätzlichen Weiterleitungs-URI `https://immo.example.de/api/gmail/callback`
([README, Gmail verbinden](../../README.md#gmail-verbinden)).

## 3. Werte vorbereiten

Am besten in einem Passwortmanager sammeln. Erzeugen auf einem beliebigen Rechner mit OpenSSL:

```sh
openssl rand -hex 32      # → POSTGRES_PASSWORD
openssl rand -base64 32   # → AUTH_SECRET
```

| Variable | Wert |
|---|---|
| `DATA_ROOT` | absoluter Pfad aus Schritt 4, z. B. `/volume1/docker/immo` |
| `POSTGRES_PASSWORD` | Ergebnis von `openssl rand -hex 32` |
| `AUTH_SECRET` | Ergebnis von `openssl rand -base64 32` — **nie ändern**, sicher aufbewahren |
| `AUTH_URL` | `https://immo.example.de` — **mit** `https://` |
| `ADMIN_EMAILS` | E-Mail-Adresse(n) der Administratoren, kommagetrennt (wie beim Anbieter bestätigt) |
| `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | aus Schritt 2 |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | aus Schritt 2 (oder leer, wenn nur GitHub) |
| `APP_PORT` | nur setzen, wenn 3000 auf dem Host belegt ist (z. B. `3001`) |

Alle weiteren Variablen sind optional ([variablen.md](variablen.md), Vorlage mit Kommentaren:
[`stack.env.example`](../../stack.env.example)).

## 4. Host vorbereiten

Nur den Datenordner anlegen, zum Beispiel per SSH:

```sh
mkdir -p /volume1/docker/immo
```

Die Unterordner `postgres/`, `app/` und `backups/` legt Docker beim ersten Start an (als root); die Dienste übernehmen
sie: `db` übereignet `postgres/` dem Nutzer `postgres` des Images, `backup` übereignet `backups/` (Ordner 700, Dumps
600) und `app/` selbst der uid 1001, `app` und `worker` übereignen den Inhalt von `app/` der uid 1001 und legen
`files/` an. Alle laufen danach ohne root weiter. Jeder Dienst sieht nur seinen Ordner
([sicherung.md](sicherung.md#rechte-und-ordner)). Auf einer Synology mit ACLs auf dem
freigegebenen Ordner kann das scheitern ([fehlersuche.md](fehlersuche.md#datenordner-und-rechte)).

## 5. Stack in Portainer anlegen

Die Beschriftungen stammen aus Portainer CE 2.4x und können in anderen Versionen leicht abweichen.

1. Portainer öffnen, die Umgebung wählen (meist **local**).
2. Links **Stacks** → **Add stack**.
3. **Name:** `immo` (Kleinbuchstaben, Ziffern, `-` und `_`). Der Name bestimmt die Namen der Container
   (`immo-app-1` …).
4. **Build method:** **Repository**.
5. Angaben zum Git-Repository:
   - **Repository URL:** `https://github.com/soschlegel/immo-handler`
   - **Repository reference:** `refs/heads/deploy` (empfohlen, siehe
     [Automatisch aktualisieren](#automatisch-aktualisieren-branch-deploy)) oder `refs/heads/main`.
   - **Compose path:** `docker-compose.yml`
   - **Authentication:** nur einschalten, wenn das Repository privat ist (dann Token mit Leserecht).
6. **GitOps updates:** einschalten, wenn neue Stände von selbst kommen sollen — Einstellungen wie in
   [Automatisch aktualisieren](#automatisch-aktualisieren-branch-deploy). Sonst aus lassen und von Hand aktualisieren.
7. **Environment variables:** die Werte aus Schritt 3 eintragen — einzeln oder auf einmal im Textmodus
   (**Advanced mode**, eine Zeile `NAME=wert` je Variable). Eine ausgefüllte Kopie von `stack.env.example` lässt sich
   dort auch als Datei laden.
8. Ganz unten **Deploy the stack**.

Portainer klont das Repository, lädt die Images und startet die Dienste in dieser Reihenfolge:

1. `db` — gesund, sobald Postgres über das Netz antwortet.
2. `backup` — legt den ersten Dump an und wird erst dann gesund.
3. `app` — wartet auf die Datenbank, fordert vor ausstehenden Migrationen einen Dump an (beim ersten Start sind es
   alle), wendet die Migrationen an und startet die App. Gesund, sobald `/api/health` antwortet.
4. `worker` — startet, wenn `app` gesund ist.

Am Ende stehen alle vier Container auf **running** bzw. **healthy**. Fehlt eine Pflichtvariable, bricht Portainer
das Anlegen mit einer Meldung wie „required variable AUTH_SECRET is missing a value: AUTH_SECRET fehlt …“ ab.

## 6. Reverse Proxy

Die App lauscht auf dem Host unter `http://127.0.0.1:3000` (nur HTTP). Ein Reverse Proxy macht daraus
`https://immo.example.de`. Der kürzeste Eintrag für Caddy auf demselben Host:

```caddy
immo.example.de {
    reverse_proxy 127.0.0.1:3000
}
```

Was der Proxy sonst noch können muss (große Uploads, Teilen-Ziel, MCP-Datenstrom), Beispiele für nginx, Synology
und Traefik und die Bedeutung von `APP_PORT` und `APP_BIND`: [reverse-proxy.md](reverse-proxy.md). Mit HTTPS ist
die App auch installierbar (Handy: Home-Bildschirm, unter Android im Teilen-Menü).

## 7. Erster Start

1. Auf dem Host prüfen: `curl -s http://127.0.0.1:3000/api/health` → `{"status":"ok"}`.
2. `https://immo.example.de` im Browser öffnen und mit einem Konto anmelden, dessen bestätigte E-Mail in
   `ADMIN_EMAILS` steht.
3. Unter **Einstellungen › Zugang** weitere Personen einladen; optional unter **Einstellungen › Automatik** KI und Gmail.
4. Sicherung des Hosts einrichten: `${DATA_ROOT}/backups` und `${DATA_ROOT}/app`, dazu `AUTH_SECRET` getrennt
   aufbewahren ([sicherung.md](sicherung.md)).

Klappt etwas nicht: [fehlersuche.md](fehlersuche.md).

## 8. Aktualisieren

Ein neuer Stand auf `main` lässt GitHub Actions ein neues Image `latest` bauen (einige Minuten). Danach muss
Portainer das Image neu laden und den Stack neu starten — von Hand oder automatisch.

Vor dem Start der neuen App gilt: Stehen Migrationen an, fordert die App beim Dienst `backup` einen Dump an und
wartet darauf (`BACKUP_BEFORE_MIGRATE`, Standard an); erst dann migriert sie. Läuft `backup` nicht oder kommt kein
Dump, startet die App nicht ([sicherung.md](sicherung.md#was-der-stack-selbst-tut)). Schlägt die Migration fehl, startet
die App nicht (Log von `app`); der Dump liegt unter `backups/`. Migrationen sind rein ergänzend. Was ein Stand für
den Betrieb verlangt, steht in `CHANGELOG.md`.

### Wo die Knöpfe sind

Oben auf der Seite eines Git-Stacks stehen **Edit stack settings** und **Pull and redeploy**
(ältere Versionen: Abschnitt **Redeploy from git repository** weiter unten auf der Stack-Seite).

- **Pull and redeploy** holt den neuesten Stand des Repositorys und startet den Stack neu. Im Dialog
  **Re-pull image** einschalten, sonst bleibt das alte Image.
- **Edit stack settings** öffnet **Repository reference**, **GitOps updates** (mit **Mechanism**,
  **Fetch interval**, **Re-pull image**, **Force redeployment**) und die **Environment variables**.

### Von Hand aktualisieren

1. Warten, bis der Bau auf GitHub fertig ist: Reiter **Actions**, der Lauf „Images“ hat einen grünen Haken.
2. Portainer → **Stacks** → `immo` → **Pull and redeploy** → **Re-pull image** einschalten → bestätigen.
3. Nach ein bis zwei Minuten laufen `db`, `backup`, `app` und `worker` wieder. Der Worker darf einen laufenden Job
   beim Herunterfahren bis zu einer Minute zu Ende bringen — in dieser Zeit nicht ein zweites Mal auslösen.

### Automatisch aktualisieren (Branch `deploy`)

Der Workflow setzt nach jedem erfolgreichen Image-Bau auf `main` den Branch `deploy` auf den gebauten Commit
(Force-Push nur auf diesen Branch). Beobachtet Portainer diesen Branch, kommt jeder Stand ohne Handgriff an.

1. Portainer → **Stacks** → `immo` → **Edit stack settings**.
2. **Repository reference** auf `refs/heads/deploy` stellen.
3. **GitOps updates** einschalten:
   - **Mechanism:** **Polling**
   - **Fetch interval:** `5m`
   - **Re-pull image:** an
   - **Force redeployment:** aus
4. Speichern.

Ab dann: Push nach `main` → Prüfen und Bau (einige Minuten) → `deploy` rückt nach → Portainer bemerkt es beim
nächsten Abruf, lädt das Image neu und startet den Stack (ein bis zwei Minuten Unterbrechung).

**Warum `deploy` statt `main`:** Auf `main` sähe Portainer den neuen Commit sofort, während das Image noch baut,
und lüde das alte `latest` erneut. `deploy` rückt erst nach, wenn das Image fertig ist; Compose-Datei und Image
passen so immer zusammen. Schlägt Prüfen oder Bau fehl, bleibt `deploy` stehen. **Force redeployment** bleibt aus,
sonst startet der Stack bei jedem Abruf neu. Ein Webhook ist nicht nötig (er setzte voraus, dass GitHub Portainer
aus dem Internet erreicht).

### Auf einen bestimmten Stand festlegen

Statt `latest` lässt sich ein fester Stand nutzen: `IMAGE_TAG` auf `sha-<7 Zeichen>` des gewünschten Commits setzen
(die Tags stehen auf GitHub unter **Packages** → `immo-handler`), bei Git-Tags auf die Version. Zu einem älteren
Stand nur zurück, wenn seitdem keine Migration dazukam — die Datenbank wird nie zurückmigriert; im Zweifel den Dump
von vor dem Update einspielen ([sicherung.md](sicherung.md#wiederherstellen)).
