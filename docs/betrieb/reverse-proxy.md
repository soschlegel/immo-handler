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
| Den **Host** erhalten, `X-Forwarded-Proto: https` und `X-Forwarded-For` setzen | Auth.js, Weiterleitungen | Weiterleitungen auf die interne Adresse, Anmeldung scheitert. |
| `Origin`, `Cookie`, `Authorization` und die `Sec-Fetch-*`-Kopfzeilen unverändert weiterreichen | Herkunftsprüfung von MCP, Teilen-Ziel und Gmail-Rückruf; REST und MCP melden sich mit `Authorization` an | Anfragen werden abgelehnt (403 bzw. 401). |

Die App braucht eine **eigene Adresse** (Domain oder Subdomain), zum Beispiel `https://immo.example.de`; unter einem
Unterpfad funktioniert sie nicht.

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

## Pfade mit Token nicht protokollieren

Zwei Arten von Adressen enthalten ein geheimes Token im Pfad: `/api/mcp/upload/<token>` (einmalige Upload-Adresse
für einen KI-Assistenten, 10 Minuten gültig) und `/einladung/<token>` (Einladungslink für Mieter, 7 Tage gültig).
Schreibt der Proxy ein Zugriffsprotokoll, stehen diese Token darin; wer das Protokoll lesen kann, könnte ein noch
unbenutztes Token einlösen. Deshalb diese Pfade vom Protokoll ausnehmen.

**Caddy** schreibt nur dann ein Zugriffsprotokoll, wenn im Block der Adresse (oder in einem eingebundenen Schnipsel)
`log` steht. Ohne `log` ist nichts zu tun. Mit `log`:

```caddy
immo.example.de {
    log
    @token path /api/mcp/upload/* /einladung/*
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
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_buffering off;
    }
}
```

## Synology (DSM)

1. **Systemsteuerung → Anmeldeportal → Erweitert → Reverse Proxy → Erstellen.**
2. Quelle: Protokoll **HTTPS**, Hostname `immo.example.de`, Port 443.
3. Ziel: Protokoll **HTTP**, Hostname `localhost`, Port `3000` (bzw. der gewählte `APP_PORT`).
4. Zertifikat für den Hostnamen unter **Sicherheit → Zertifikat** zuweisen.

## Traefik

`Host` und `X-Forwarded-*` gehen ohne Zusatz durch; ein Router auf den Dienst `app` (Port 3000 im Container, oder
`APP_BIND:APP_PORT` auf dem Host) genügt. Wer eine Middleware mit Größengrenze vorschaltet, muss die Größen oben
berücksichtigen.

## Prüfen

1. `curl -s http://127.0.0.1:3000/api/health` auf dem Host → `{"status":"ok","datenbank":true,…}`. Antwortet das
   nicht, liegt es am Stack, nicht am Proxy.
2. `curl -sI https://immo.example.de/anmelden` → Status 200.
3. Anmelden, ein Dokument mit einigen MB hochladen und vom Handy eine Datei teilen. Ein 502 oder 413 heißt:
   Größengrenze im Proxy.

Ohne HTTPS bieten Browser keine App-Installation an. Weitere Fehlerbilder: [fehlersuche.md](fehlersuche.md).
