# Reverse Proxy

Die App spricht nur HTTP. Verschlüsselung (TLS), das Zertifikat und die öffentliche Adresse übernimmt ein Reverse
Proxy davor, zum Beispiel Caddy, nginx, Traefik oder der Reverse Proxy einer Synology.

```mermaid
flowchart LR
  B[Browser, Handy, REST, MCP] -- "https://immo.example.de" --> P[Reverse Proxy<br/>TLS, Zertifikat]
  P -- "http://127.0.0.1:3000" --> A[Dienst app<br/>Port 3000 im Container]
  A --- D[(db)]
  W[Dienst worker] --- D
```

## Was der Proxy können muss

| Anforderung | Wofür | Was passiert sonst |
|---|---|---|
| Ziel `http://<APP_BIND>:<APP_PORT>` (ohne `https://`) | Die App lauscht nur auf HTTP. | 502 Bad Gateway. |
| **Große Anfragen** erlauben: 60 MB für `/api/teilen`, sonst 30 MB | Teilen-Ziel der installierten App (mehrere Dateien), Upload von Dokumenten bis 25 MB | Hochladen oder Teilen bricht ab, oft mit 502 oder 413. |
| Antworten **nicht puffern oder umschreiben** | `/api/mcp` antwortet als Datenstrom | MCP-Clients warten oder brechen ab. |
| Den **Host** erhalten, `X-Forwarded-Proto: https` und `X-Forwarded-For` setzen | Auth.js, Weiterleitungen; Absender für Versuchsgrenzen (Anmeldung, Einladungen) und AuditLog | Weiterleitungen auf die interne Adresse, Anmeldung scheitert; Versuchsgrenzen zählen alle Anfragen als einen Absender. |
| `Origin`, `Cookie`, `Authorization` und die `Sec-Fetch-*`-Kopfzeilen unverändert weiterreichen | Herkunftsprüfung von MCP, Teilen-Ziel und Gmail-Rückruf; REST und MCP melden sich mit `Authorization` an | Anfragen werden abgelehnt (403 bzw. 401). |

Die App braucht eine **eigene Adresse** (Domain oder Subdomain), zum Beispiel `https://immo.example.de`; unter einem
Unterpfad funktioniert sie nicht.

## Genau ein Reverse Proxy davor (`X-Forwarded-For`)

Die App nimmt als Absender einer Anfrage den **letzten** Eintrag von `X-Forwarded-For` (seit haertung2; vorher den
ersten). Davon hängen die Versuchsgrenzen (Anmeldung mit Passwort, Einladungen, Upload-Adressen) und die Adresse im
AuditLog ab. Der letzte Eintrag ist der einzige, den nicht der Client selbst schreibt: Ein Proxy hängt die Adresse,
von der er die Anfrage bekommen hat, hinten an; was davor steht, kann jeder Browser frei mitschicken.

Das setzt voraus: **Vor der App steht genau ein eigener Reverse Proxy**, und dieser hängt die Adresse seines
Gegenübers an (oder setzt sie allein). Die App selbst ist nur über diesen Proxy erreichbar (`APP_BIND`, Firewall).

| Aufbau | Was zu tun ist |
|---|---|
| Caddy, nginx, Synology oder Traefik direkt vor der App (üblich) | nichts außer den Beispielen unten; der letzte Eintrag ist die Adresse des Browsers |
| Ein weiterer Proxy davor (z. B. Cloudflare, ein zweiter Proxy im LAN) | Der eigene Proxy muss den Eintrag des vorderen Proxys auflösen und nur noch die echte Adresse weitergeben, siehe [Caddy hinter Cloudflare](#caddy-hinter-einem-weiteren-proxy-z-b-cloudflare). Sonst sieht die App als Absender immer den vorderen Proxy: alle Anfragen teilen sich eine Versuchsgrenze. |
| Kein Proxy, App direkt im LAN (`APP_BIND` auf LAN-Adresse, nur zum Ausprobieren) | Ohne `X-Forwarded-For` gilt die Verbindung selbst; ein Client im LAN könnte die Kopfzeile aber selbst setzen. Nicht für den Betrieb. |

## Die Variablen dazu

### `AUTH_URL`

Genau die Adresse, die im Browser steht, **mit** `https://`, ohne Schrägstrich am Ende und ohne Pfad. Daraus
entstehen die Rückrufadressen der Anmeldung bei GitHub und Google, die Gmail-Rückrufadresse und die erlaubte
Herkunft für MCP und das Teilen-Ziel; mit `https://` setzt Auth.js die Sitzungs-Cookies als `__Secure-`. Damit
vertraut Auth.js dem Host, `AUTH_TRUST_HOST` ist nicht nötig. Fehlt das Schema, ergänzt der Start `https://` und
schreibt einen Hinweis ins Log.

### `APP_PORT` und `APP_BIND`

Der Dienst `app` lauscht im Container auf Port 3000. Nach außen veröffentlicht der Stack ihn als
`${APP_BIND}:${APP_PORT}`, Standard `127.0.0.1:3000`.

| Wo läuft der Proxy? | `APP_BIND` | Ziel im Proxy |
|---|---|---|
| Auf demselben Host, direkt installiert (z. B. Caddy als Dienst) | `127.0.0.1` (Standard) | `127.0.0.1:3000` |
| In einem anderen Container auf demselben Host | LAN-Adresse des Hosts, z. B. `192.168.1.20` | `192.168.1.20:3000` |
| Auf einem anderen Rechner im LAN | LAN-Adresse des Hosts | `192.168.1.20:3000` |

Ist der Port auf dem Host schon belegt (Portainer meldet „port is already allocated“), `APP_PORT` auf einen freien
Port setzen und das Ziel im Proxy anpassen. Mit `APP_BIND` auf der LAN-Adresse ist die App im LAN auch ohne Proxy
per `http://` erreichbar; wer das nicht will, sperrt den Port in der Firewall für alle außer dem Proxy.

## Caddy

Caddy holt das Zertifikat selbst und setzt `Host`, `X-Forwarded-Proto` und `X-Forwarded-For` ohne Zusatz:

```caddy
immo.example.de {
    request_body {
        max_size 60MB
    }
    reverse_proxy 127.0.0.1:3000
}
```

Ohne `request_body` hat Caddy keine Größengrenze. **Caddy in Docker:** `127.0.0.1` ist dort der Caddy-Container
selbst — `APP_BIND` auf die LAN-Adresse des Hosts setzen und diese als Ziel nehmen oder Caddy mit
`network_mode: host` betreiben.

**`X-Forwarded-For` bei Caddy:** Der Standard passt. Caddy vertraut ohne `trusted_proxies` keinem Gegenüber, verwirft
ein vom Client mitgeschicktes `X-Forwarded-For` und setzt die Kopfzeile allein auf die Adresse des Gegenübers. Die App
sieht damit genau einen Eintrag, die Adresse des Browsers. `trusted_proxies` nur setzen, wenn wirklich ein weiterer
Proxy davor steht (nächster Abschnitt).

### Caddy hinter einem weiteren Proxy (z. B. Cloudflare)

Steht vor Caddy noch ein Proxy, ist das Gegenüber von Caddy dieser Proxy. Damit die App die Adresse des Browsers
sieht, muss Caddy dem vorderen Proxy vertrauen und dessen Angabe übernehmen. Mit `trusted_proxies` behält Caddy die
mitgeschickte Kopfzeile aber bei und hängt die Adresse des vorderen Proxys an — der letzte Eintrag wäre dann der
vordere Proxy. Deshalb die Kopfzeile zusätzlich auf die ermittelte Client-Adresse `{client_ip}` setzen (ein Eintrag):

```caddy
{
    servers {
        # Nur die Adressbereiche des vorderen Proxys, nie 0.0.0.0/0 oder private_ranges, wenn auch andere
        # Rechner Caddy direkt erreichen können. Cloudflare: https://www.cloudflare.com/ips/ (Liste aktuell halten
        # oder das Modul caddy-cloudflare-ip nutzen).
        trusted_proxies static 173.245.48.0/20 103.21.244.0/22 2400:cb00::/32
        # Bei Cloudflare zuverlässiger als X-Forwarded-For:
        client_ip_headers CF-Connecting-IP X-Forwarded-For
    }
}

immo.example.de {
    request_body {
        max_size 60MB
    }
    reverse_proxy 127.0.0.1:3000 {
        header_up X-Forwarded-For {client_ip}
    }
}
```

Wichtig: Caddy darf dann **nur** über den vorderen Proxy erreichbar sein (Firewall), sonst kann jeder eine Adresse
vortäuschen. Hinter zwei oder mehr Proxys gilt dasselbe für jeden davon; am Ende muss bei der App der letzte Eintrag
die Adresse des Browsers sein.

## Pfade mit Token nicht protokollieren

Diese Adressen enthalten ein geheimes Token im Pfad: `/api/mcp/upload/<token>` (einmalige Upload-Adresse
für einen KI-Assistenten, 10 Minuten gültig) `/einladung/<token>` (Einladungslink für Mieter, 7 Tage gültig),
`/angaben/<token>` (Link für Interessenten) und unter der Mieter-Adresse `/ansicht/<token>` (Ansicht der Verwaltung, 15 Minuten).
Schreibt der Proxy ein Zugriffsprotokoll, stehen diese Token darin; wer das Protokoll lesen kann, könnte ein noch
unbenutztes Token einlösen. Deshalb diese Pfade vom Protokoll ausnehmen.

**Caddy** schreibt nur dann ein Zugriffsprotokoll, wenn im Block der Adresse (oder in einem eingebundenen Schnipsel)
`log` steht. Ohne `log` ist nichts zu tun. Mit `log`:

```caddy
immo.example.de {
    log
    @token path /api/mcp/upload/* /einladung/* /angaben/* /ansicht/*
    log_skip @token

    request_body {
        max_size 60MB
    }
    reverse_proxy 127.0.0.1:3000
}
```

`log_skip` gibt es ab Caddy 2.8; ältere Versionen nennen die Anweisung `skip_log`. **nginx:** je Pfad ein eigener
`location`-Block mit `access_log off;` und demselben `proxy_pass` wie der Hauptblock.

## nginx

```nginx
server {
    listen 443 ssl;
    server_name immo.example.de;
    # ssl_certificate … / ssl_certificate_key …

    client_max_body_size 60m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        # Nur die Adresse des Gegenübers, nicht anhängen: Die App nimmt den letzten Eintrag als Absender.
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_buffering off;
    }
}
```

## Synology (DSM)

1. **Systemsteuerung → Anmeldeportal → Erweitert → Reverse Proxy → Erstellen.**
2. Quelle: Protokoll **HTTPS**, Hostname `immo.example.de`, Port 443.
3. Ziel: Protokoll **HTTP**, Hostname `localhost`, Port `3000` (bzw. der gewählte `APP_PORT`).
4. Zertifikat für den Hostnamen unter **Sicherheit → Zertifikat** zuweisen.

Der Proxy der Synology hängt die Adresse des Gegenübers an `X-Forwarded-For` an; der letzte Eintrag ist damit die
Adresse des Browsers. Steht noch ein Proxy davor (z. B. ein Router mit eigenem Proxy), gilt der Abschnitt
[Genau ein Reverse Proxy davor](#genau-ein-reverse-proxy-davor-x-forwarded-for).

## Traefik

`Host` und `X-Forwarded-*` gehen ohne Zusatz durch; ein Router auf den Dienst `app` (Port 3000 im Container, oder
`APP_BIND:APP_PORT` auf dem Host) genügt. Wer eine Middleware mit Größengrenze vorschaltet, muss die Größen oben
berücksichtigen. Traefik verwirft ohne `forwardedHeaders.trustedIPs` mitgeschickte `X-Forwarded-*`-Kopfzeilen und
setzt die Adresse des Gegenübers; `forwardedHeaders.insecure` nicht einschalten.

## Prüfen

1. `curl -s http://127.0.0.1:3000/api/health` auf dem Host → `{"status":"ok"}`. Antwortet das
   nicht, liegt es am Stack, nicht am Proxy.
2. `curl -sI https://immo.example.de/anmelden` → Status 200.
3. Anmelden, ein Dokument mit einigen MB hochladen und vom Handy eine Datei teilen. Ein 502 oder 413 heißt:
   Größengrenze im Proxy.

Ohne HTTPS bieten Browser keine App-Installation an. Weitere Fehlerbilder: [fehlersuche.md](fehlersuche.md).
