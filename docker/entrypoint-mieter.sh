#!/bin/sh
# Startskript des zweiten Images, des Mieter-Images (Dockerfile, Ziel "mieter"; docs/betrieb/mieter-image.md).
#
#   entrypoint-mieter.sh server     (Standard) Umgebung und Datenordner prüfen, App starten
#   entrypoint-mieter.sh <befehl>   beliebigen Befehl ausführen (Fehlersuche)
#
# Anders als docker/entrypoint.sh: läuft von Anfang an als uid 1001 (nie root), ändert keine Rechte und fährt keine Migration.
# Das Schema richtet die Verwaltung ein, die beiden Ordner der Dienst mieter-dateien; beide müssen vorher laufen.
set -e

err() { echo "[start] $*" >&2; }

role="${1:-server}"
[ $# -gt 0 ] && shift
[ "$role" = "server" ] || exec "$role" "$@"

fehlt=""
[ -n "${DATABASE_URL:-}" ] || fehlt="$fehlt DATABASE_URL"
[ -n "${AUTH_SECRET:-}" ] || fehlt="$fehlt AUTH_SECRET"
[ -n "${AUTH_URL:-}" ] || fehlt="$fehlt AUTH_URL"
if [ -n "$fehlt" ]; then
  err "Start abgebrochen: nicht gesetzt:$fehlt (docs/betrieb/mieter-image.md)."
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

# Nur diese beiden Ordner, nie der Datenordner der Verwaltung (files/ ist deren Ablage). Lieber nicht starten als ohne Trennung.
if [ -e "$DATA_DIR/files" ]; then
  err "Start abgebrochen: $DATA_DIR ist der Datenordner der Verwaltung. Hierher gehören nur freigabe/ (nur lesend) und eingang/"
  err "(docs/betrieb/mieter-image.md)."
  exit 1
fi
if [ ! -r "$DATA_DIR/freigabe" ] || [ ! -x "$DATA_DIR/freigabe" ]; then
  err "Start abgebrochen: $DATA_DIR/freigabe fehlt oder ist für uid $(id -u) nicht lesbar."
  exit 1
fi
# Wirklich schreiben: „test -w“ sähe nur auf die Rechte-Bits, nicht auf den lesenden Mount.
if probe=$(mktemp "$DATA_DIR/freigabe/.schreibtest.XXXXXX" 2>/dev/null); then
  rm -f "$probe"
  err "Start abgebrochen: $DATA_DIR/freigabe ist beschreibbar. Den Ordner nur lesend einbinden (:ro)."
  exit 1
fi
if ! { probe=$(mktemp "$DATA_DIR/eingang/.schreibtest.XXXXXX" 2>/dev/null) && rm -f "$probe"; }; then
  err "Start abgebrochen: $DATA_DIR/eingang fehlt oder ist für uid $(id -u) nicht beschreibbar."
  exit 1
fi

echo "[start] Starte das Mieter-Image."
exec node /app/.mieter-image/server.js "$@"
