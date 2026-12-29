#!/bin/sh
# Startskript des zweiten Images „Eingang für Mieter und Interessenten“ (Dockerfile, Ziel "eingang"; docs/betrieb/eingang.md).
#
#   entrypoint-eingang.sh server     (Standard) Umgebung und Datenordner prüfen, App starten
#   entrypoint-eingang.sh <befehl>   beliebigen Befehl ausführen (Fehlersuche)
#
# Anders als docker/entrypoint.sh: läuft von Anfang an als uid 1001 (nie root), ändert keine Rechte und fährt keine Migration.
# Schema und Datenordner richtet die Verwaltung ein; sie muss einmal gestartet sein, bevor dieser Container läuft.
set -e

err() { echo "[start] $*" >&2; }

role="${1:-server}"
[ $# -gt 0 ] && shift
[ "$role" = "server" ] || exec "$role" "$@"

fehlt=""
[ -n "${DATABASE_URL:-}" ] || fehlt="$fehlt DATABASE_URL"
[ -n "${AUTH_SECRET:-}" ] || fehlt="$fehlt AUTH_SECRET"
[ -n "${AUTH_URL:-}" ] || fehlt="$fehlt AUTH_URL"
[ -n "${ADMIN_EMAILS:-}" ] || fehlt="$fehlt ADMIN_EMAILS"
if [ -n "$fehlt" ]; then
  err "Start abgebrochen: nicht gesetzt:$fehlt (docs/betrieb/eingang.md)."
  exit 1
fi
case "$AUTH_URL" in
  http://* | https://*) ;;
  *)
    err "Start abgebrochen: AUTH_URL \"$AUTH_URL\" braucht das Schema, z. B. https://mieter.example.org."
    exit 1
    ;;
esac
AUTH_URL="${AUTH_URL%/}"
export AUTH_URL

# Fotos und Nachweise landen in derselben Ablage wie bei der Verwaltung. Ein falscher oder leerer Ordner fiele sonst erst
# auf, wenn die Verwaltung die Datei nicht findet.
if [ ! -d "$DATA_DIR/files" ] || [ ! -w "$DATA_DIR/files" ]; then
  err "Start abgebrochen: $DATA_DIR/files fehlt oder ist für uid $(id -u) nicht beschreibbar. Hier gehört der Datenordner der"
  err "Verwaltung hin; sie legt ihn beim ersten Start an."
  exit 1
fi

echo "[start] Starte den Eingang für Mieter und Interessenten."
exec node /app/.eingang/server.js "$@"
