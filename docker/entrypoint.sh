#!/bin/sh
# Startskript des Images (Muster: Digital Brain).
#
#   entrypoint.sh server   (Standard) Umgebung prüfen, Datenordner vorbereiten, auf die Datenbank warten,
#                          ggf. Sicherung vor der Migration anfordern, Migrationen anwenden, App starten
#   entrypoint.sh worker   Umgebung prüfen, Datenordner vorbereiten, auf die Datenbank warten, Worker starten
#   entrypoint.sh mieter-dateien  Ordner des Mieter-Images vorbereiten, auf die Datenbank warten, Dateien abgleichen (nur mit
#                          Mieter-Image, docs/betrieb/mieter-image.md); braucht kein Geheimnis der Verwaltung
#   entrypoint.sh <befehl> beliebigen Befehl ausführen (Fehlersuche)
#
# Rechte: Startet der Container als root (Standard im Stack), übereignet das Skript DATA_DIR samt Inhalt uid 1001
# (Nutzer "immo"), legt als uid 1001 files/ und .backup/ an, prüft, dass uid 1001 schreiben kann, und startet sich
# dann selbst als "immo" neu (su-exec) — App und Worker laufen nie als root. Der Stack lässt dem Container nur die
# Fähigkeiten CHOWN, DAC_READ_SEARCH, SETUID und SETGID (dazu KILL für docker-init); nach su-exec hat der Prozess
# keine mehr. Startet er schon als "immo" (docker run --user), entfällt dieser Teil. app und worker dürfen gleichzeitig starten:
# mkdir -p/chown sind wiederholbar, der Schreibtest nutzt eine eigene Datei je Prozess.
#
# Schlägt Prüfen/Vorbereiten/Warten/Sicherung/Migration fehl, beendet sich der Container mit 1 — nie eine App auf
# halb migriertem Schema. RUN_MIGRATIONS=false überspringt die Migrationen (nur zur Fehlersuche).
set -e

log() { echo "[start] $*"; }
err() { echo "[start] $*" >&2; }

DATA_DIR="${DATA_DIR:-/daten}"
APP_UID=1001
APP_GID=1001

role="${1:-server}"
[ $# -gt 0 ] && shift

# Dieselben Pflichtwerte wie die Startprüfung von App und Worker (src/server/umgebung.ts), hier schon vor dem
# Warten und Migrieren — sonst liefe ohne DATABASE_URL erst die Wartezeit ab. Die genaue Prüfung (z. B. gültige
# Adressen in ADMIN_EMAILS) machen App und Worker beim Start selbst.
pruefe_umgebung() {
  fehlt=""
  [ -n "${DATABASE_URL:-}" ] || fehlt="$fehlt DATABASE_URL"
  [ -n "${AUTH_SECRET:-}" ] || fehlt="$fehlt AUTH_SECRET"
  [ -n "${ADMIN_EMAILS:-}" ] || fehlt="$fehlt ADMIN_EMAILS"
  if [ -n "$fehlt" ]; then
    err "Start abgebrochen: nicht gesetzt:$fehlt (Variablen des Stacks, siehe stack.env.example)."
    exit 1
  fi
}

case "$role" in
  server | worker) pruefe_umgebung ;;
  mieter-dateien)
    if [ -z "${DATABASE_URL:-}" ] || [ -z "${MIETER_DATA_DIR:-}" ]; then
      err "Start abgebrochen: DATABASE_URL oder MIETER_DATA_DIR nicht gesetzt (docs/betrieb/mieter-image.md)."
      exit 1
    fi
    ;;
  *) exec "$role" "$@" ;;
esac

if [ "$(id -u)" = "0" ]; then
  # root übereignet nur (CHOWN; DAC_READ_SEARCH für fremde Ordner mit 700), alles Anlegen und der Schreibtest laufen
  # schon als uid 1001 — so braucht der Container kein DAC_OVERRIDE (docker-compose.yml, cap_add).
  [ -d "$DATA_DIR" ] || mkdir -p "$DATA_DIR"
  # Alles, was nicht uid 1001 gehört: beim ersten Start der Ordner selbst (legt Docker als root an), nach einer
  # Wiederherstellung (als root kopiert) die Dateien, sonst nichts. -h: Links werden nie verfolgt.
  find "$DATA_DIR" -xdev ! -user "$APP_UID" -exec chown -h "$APP_UID:$APP_GID" {} +
  probe="$DATA_DIR/.schreibtest-$(hostname)-$$"
  if ! su-exec "$APP_UID:$APP_GID" sh -c 'mkdir -p "$1/files" "$1/.backup" && touch "$2" && rm -f "$2"' sh "$DATA_DIR" "$probe"; then
    err "FEHLER: uid $APP_UID kann nicht in $DATA_DIR schreiben (ACLs oder Netzlaufwerk ohne chown?)."
    ls -lnd "$DATA_DIR" >&2 || true
    exit 1
  fi
  if [ "$role" = "mieter-dateien" ]; then
    # Flache Ordner: nur sie selbst und ihre Einträge (-h: Links werden nie verfolgt). In eingang/ schreibt ein öffentlich erreichbarer
    # Container, deshalb steigt root dort nie in Unterordner hinab.
    for d in "$MIETER_DATA_DIR/freigabe" "$MIETER_DATA_DIR/eingang"; do
      if [ ! -d "$d" ]; then
        err "FEHLER: $d fehlt (eingebundener Ordner des Mieter-Images, docs/betrieb/mieter-image.md)."
        exit 1
      fi
      find "$d" -xdev -maxdepth 1 ! -user "$APP_UID" -exec chown -h "$APP_UID:$APP_GID" {} +
      # mktemp legt neu an (O_EXCL) und folgt damit keinem Link. „test -w“ sähe nur auf die Rechte-Bits.
      if ! su-exec "$APP_UID:$APP_GID" sh -c 'p=$(mktemp "$1/.schreibtest.XXXXXX") && rm -f "$p"' sh "$d"; then
        err "FEHLER: uid $APP_UID kann nicht in $d schreiben (ACLs oder Netzlaufwerk ohne chown?)."
        exit 1
      fi
    done
  fi
  log "Datenordner $DATA_DIR bereit, weiter als uid $APP_UID."
  exec su-exec "$APP_UID:$APP_GID" env HOME=/home/immo "$0" "$role" "$@"
fi

# AUTH_URL muss eine vollständige Adresse mit Schema sein. Fehlt es ("immo.example.de"), hier https:// ergänzen und
# deutlich darauf hinweisen. Ein Schrägstrich am Ende wird entfernt.
case "${AUTH_URL:-}" in
  "" | http://* | https://*) ;;
  *)
    err "HINWEIS: AUTH_URL \"$AUTH_URL\" hat kein Schema — verwende \"https://$AUTH_URL\". Bitte in den Variablen des Stacks berichtigen."
    AUTH_URL="https://$AUTH_URL"
    ;;
esac
AUTH_URL="${AUTH_URL%/}"
export AUTH_URL

# Prisma 7: Schema, Migrationen und Datenbank-Adresse kommen aus prisma.config.ts.
prisma() { node /opt/prisma/node_modules/prisma/build/index.js "$@" --config /opt/prisma/prisma.config.ts; }

# Ganze Zahl > 0 aus einer Variablen, sonst der Standard (leer, 0 oder Unsinn = Standard).
positive_int() {
  case "$1" in
    '' | *[!0-9]*) echo "$2" ;;
    *) if [ "$1" -gt 0 ] 2>/dev/null; then expr "$1" + 0; else echo "$2"; fi ;;
  esac
}

wait_for_db() {
  limit="$(positive_int "${DB_WAIT_SECONDS:-}" 60)"
  deadline=$(($(date +%s) + limit))
  log "Warte auf die Datenbank (höchstens ${limit}s)…"
  until echo "SELECT 1" | prisma db execute --stdin >/dev/null 2>&1; do
    if [ "$(date +%s)" -ge "$deadline" ]; then
      err "FEHLER: Datenbank nach ${limit}s nicht erreichbar. Letzte Meldung:"
      echo "SELECT 1" | prisma db execute --stdin >&2 || true
      exit 1
    fi
    sleep 2
  done
}

# true, wenn das Schema der Datenbank noch keine einzige Tabelle hat (Erstinstallation: nichts zu sichern). Jeder
# Fehler (auch eine nicht erreichbare Datenbank) gilt als "nicht leer" — dann wird gesichert bzw. abgebrochen.
datenbank_leer() {
  prisma db execute --stdin >/dev/null 2>&1 <<'SQL'
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema()) THEN
    RAISE EXCEPTION 'Datenbank enthält Tabellen';
  END IF;
END $$;
SQL
}

# Sicherung vor der Migration: Stehen Migrationen an und läuft der Sicherungsdienst (er frischt
# $DATA_DIR/.backup/alive auf), bittet die App um einen Dump und wartet darauf (Datei request-* → *.done/*.failed).
# Ohne laufenden Sicherungsdienst startet die App NICHT (anders als im Digital Brain, das dann ohne Dump weiter
# migriert): Eine Migration ohne Sicherung gibt es nur ausdrücklich mit BACKUP_BEFORE_MIGRATE=false oder bei einer
# leeren Datenbank (Erstinstallation).
backup_before_migrate() {
  dir="$DATA_DIR/.backup"
  if prisma migrate status >/dev/null 2>&1; then
    return 0
  fi
  if [ "${BACKUP_BEFORE_MIGRATE:-true}" = "false" ]; then
    log "BACKUP_BEFORE_MIGRATE=false — Migrationen stehen an und laufen ausdrücklich ohne Sicherung."
    return 0
  fi
  if datenbank_leer; then
    log "Leere Datenbank (Erstinstallation) — Migrationen ohne Sicherung."
    return 0
  fi
  alive="$dir/alive"
  if [ ! -f "$alive" ] || [ $(($(date +%s) - $(stat -c %Y "$alive"))) -gt 120 ]; then
    err "FEHLER: Migrationen stehen an, aber der Sicherungsdienst (Dienst backup) läuft nicht ($alive fehlt oder ist"
    err "älter als 120 s). Ohne Sicherung wird nicht migriert — die App startet nicht. Dienst backup prüfen; nur wenn"
    err "bewusst ohne Dump migriert werden soll: BACKUP_BEFORE_MIGRATE=false (docs/betrieb/sicherung.md)."
    exit 1
  fi
  req="$dir/request-$(date +%s)-$$"
  : >"$req"
  limit="$(positive_int "${BACKUP_WAIT_SECONDS:-}" 900)"
  deadline=$(($(date +%s) + limit))
  log "Migrationen stehen an — Sicherung angefordert, warte (höchstens ${limit}s)…"
  while :; do
    if [ -f "$req.done" ]; then
      rm -f "$req" "$req.done"
      log "Sicherung vor der Migration erstellt."
      return 0
    fi
    if [ -f "$req.failed" ]; then
      rm -f "$req" "$req.failed"
      err "FEHLER: Sicherung vor der Migration fehlgeschlagen (Log des Dienstes backup). Die App startet nicht."
      exit 1
    fi
    if [ "$(date +%s)" -ge "$deadline" ]; then
      rm -f "$req"
      err "FEHLER: Keine Sicherung nach ${limit}s. Die App startet nicht (BACKUP_BEFORE_MIGRATE=false überspringt)."
      exit 1
    fi
    sleep 2
  done
}

case "$role" in
  server)
    if [ "${RUN_MIGRATIONS:-true}" = "false" ]; then
      log "RUN_MIGRATIONS=false — Migrationen werden übersprungen."
    else
      wait_for_db
      backup_before_migrate
      log "Migrationen anwenden (prisma migrate deploy)…"
      if ! prisma migrate deploy; then
        err "FEHLER: Migration fehlgeschlagen. Die App startet nicht."
        exit 1
      fi
    fi
    log "Starte die App."
    exec node /app/server.js "$@"
    ;;
  worker)
    wait_for_db
    log "Starte den Worker."
    exec node /app/worker.mjs "$@"
    ;;
  mieter-dateien)
    wait_for_db
    log "Starte den Abgleich der Dateien für das Mieter-Image."
    exec node /app/mieter-dateien.mjs "$@"
    ;;
esac
