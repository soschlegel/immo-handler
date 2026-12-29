# Zweites Image: Mieter-Image

Neben dem vollen Image gibt es ein schlankes zweites, das nur den öffentlichen Teil enthält: Anmeldung und Bereich der
Mieter (samt Schadensmeldungen mit Fotos), die Links für Interessenten und die Rechtsseiten. Verwaltung, REST, MCP,
E-Mail, KI, Kontoabgleich und Worker liegen nicht darin, auch nicht abgeschaltet. Gedacht ist es für Installationen,
deren Verwaltung nur noch für eigene Geräte erreichbar sein soll.

**Stand:** Dieses Image lässt sich bauen und starten, wird im Stack aber noch nicht benutzt. Beispiele für Compose und
Reverse Proxy (mit Client-Zertifikaten für die Verwaltung) und die Adresse des Mieter-Images in Einladungen und Links folgen
in einem späteren Paket. Bis dahin zeigen alle Links auf die Adresse der Verwaltung; dort bleibt alles wie bisher
erreichbar.

## Bauen

| Zweck | Befehl |
|---|---|
| Image lokal bauen | `docker buildx build --target mieter -t immo-local/mieter:dev .` |
| Ohne Docker bauen und prüfen | `npm run build:mieter` (Ergebnis in `.mieter-image/`, ignoriert) |
| Ohne Docker starten | `npm run start:mieter` (liest `.env`) |
| Browser-Durchlauf dagegen | `npm run test:browser -- mieter` |

GitHub Actions veröffentlicht es bei jedem Push auf `main` als `ghcr.io/<owner>/<repo>-mieter` mit denselben Tags wie
das volle Image. Das Paket ist auf ghcr.io zunächst privat, wie das erste ([portainer.md](portainer.md)). Beide Images
immer im selben Stand betreiben.

Welche Seiten und Routen enthalten sind, steht abschließend in `mieter-image/inhalt.mjs`. Der Bau bricht ab, wenn etwas
anderes hineingerät.

## Voraussetzungen

- Dieselbe Datenbank wie die Verwaltung. Migrationen fährt nur die Verwaltung; sie startet zuerst, bei der Installation
  und bei jedem neuen Stand.
- Derselbe Datenordner wie die Verwaltung (`DATA_ROOT/app`), beschreibbar: Fotos und Nachweise landen dort. Der
  Container läuft von Anfang an als uid 1001 und ändert keine Rechte; fehlt `files/` darin, startet er nicht.
- Der Worker der Verwaltung läuft. Er bearbeitet Meldungen aus dem Mieter-Image weiter (z. B. die Mitteilung bei einem
  Notfall); das Mieter-Image selbst verschickt nichts.

## Variablen

| Variable | Pflicht | Bedeutung |
|---|---|---|
| `DATABASE_URL` | ja | Verbindung zur Datenbank der Verwaltung. |
| `AUTH_SECRET` | ja | **Derselbe Wert** wie bei der Verwaltung. Ohne `GEHEIMNIS_SCHLUESSEL` ist damit der zweite Faktor der Mieter verschlüsselt. |
| `AUTH_URL` | ja | Die Adresse **dieses** Eingangs mit Schema, z. B. `https://mieter.example.org`. |
| `ADMIN_EMAILS` | ja | Derselbe Wert wie bei der Verwaltung. Eine dieser Adressen kann nie zum Mieter-Zugang werden; anmelden können sich diese Personen hier nicht. |
| `DATA_DIR` | nein (`/daten`) | Datenordner im Container. |
| `GEHEIMNIS_SCHLUESSEL` | wenn die Verwaltung ihn hat | **Derselbe Wert.** Sonst sind der zweite Faktor und die Mitteilungen aufs Gerät nicht lesbar, und Mieter mit zweitem Faktor kommen nicht hinein. |

Mehr gehört nicht hinein. Ausdrücklich **nicht**: Zugangsdaten für GitHub und Google (`AUTH_GITHUB_*`, `AUTH_GOOGLE_*`),
KI-Schlüssel und alles für Sicherung und Texterkennung. Zugangsdaten für Postfächer und SMTP-Server sowie die Schlüssel
eingerichteter KI-Endpunkte stehen verschlüsselt in der Datenbank. Das Mieter-Image enthält keinen Code, der sie benutzt; er
kennt aber den Schlüssel dazu und die ganze Datenbank. Ein eigener Datenbank-Nutzer mit weniger Rechten folgt mit dem
späteren Paket.

**Datenschutzerklärung und KI:** Das Mieter-Image nennt die KI in der Datenschutzerklärung, wenn unter **Einstellungen ›
Automatik › KI** ein Endpunkt aktiv ist. Nutzt die Verwaltung stattdessen nur `ANTHROPIC_API_KEY` aus ihrer Umgebung,
weiß das Mieter-Image davon nichts. Dann den Endpunkt in den Einstellungen anlegen – oder hier `ANTHROPIC_API_KEY=ja` setzen
(ein Platzhalter, nie der echte Schlüssel): Es zählt nur, dass die Variable gesetzt ist.

## Starten

```sh
docker run --rm --read-only --tmpfs /tmp --tmpfs /app/.mieter-image/.next/cache:uid=1001,gid=1001 \
  --cap-drop ALL --security-opt no-new-privileges \
  -e DATABASE_URL=… -e AUTH_SECRET=… -e AUTH_URL=https://mieter.example.org -e ADMIN_EMAILS=… \
  -v /pfad/zu/DATA_ROOT/app:/daten -p 127.0.0.1:3100:3000 immo-local/mieter:dev
```

`/api/health` antwortet mit 200, sobald die Datenbank erreichbar ist. Seiten der Verwaltung, `/api/v1` und `/api/mcp`
ergeben 404. Wer sich mit einem Konto der Verwaltung anmelden will, bekommt dieselbe Meldung wie bei einer unbekannten
Adresse; auch eine mitgebrachte Sitzung der Verwaltung gilt hier nicht.

Hinter dem Reverse Proxy gelten dieselben Anforderungen wie für die App ([reverse-proxy.md](reverse-proxy.md)), auch die,
Pfade mit Token nicht zu protokollieren.
