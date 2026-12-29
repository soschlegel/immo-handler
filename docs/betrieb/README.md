# Betrieb — Wegweiser

Anleitungen für den Betreiber einer Installation: einrichten, aktualisieren, sichern, Fehler finden. Für Anwender
gibt es die Hilfe in der App (`/hilfe`), für Entwickler [../entwurf.md](../entwurf.md) und
[../../AGENTS.md](../../AGENTS.md). Die lokale Entwicklung steht im [Wurzel-README](../../README.md).

## Was will ich tun?

| Ich will … | Datei |
|---|---|
| die Immobilienverwaltung zum ersten Mal installieren | [portainer.md](portainer.md) (Schritt 1 bis 7) |
| die Anmeldung über GitHub oder Google einrichten | [../../README.md](../../README.md#oauth-apps-anlegen) |
| wissen, welche Variable was bewirkt und was Pflicht ist | [variablen.md](variablen.md) |
| den Reverse Proxy (Caddy, nginx, Synology, Traefik) einrichten | [reverse-proxy.md](reverse-proxy.md) |
| einen neuen Stand einspielen (von Hand) | [portainer.md](portainer.md#8-aktualisieren) |
| neue Stände automatisch einspielen lassen (Branch `deploy`) | [portainer.md](portainer.md#automatisch-aktualisieren-branch-deploy) |
| Mietern und Interessenten eine eigene Adresse geben und die Verwaltung hinter Client-Zertifikate legen | [mieter-image.md](mieter-image.md) |
| sichern und eine Sicherung zurückspielen | [sicherung.md](sicherung.md) |
| einen Fehler beheben, Logs finden, die Gesundheit prüfen | [fehlersuche.md](fehlersuche.md) |
| mit den Pull Requests von Dependabot umgehen (Abhängigkeiten aktualisieren) | [abhaengigkeiten.md](abhaengigkeiten.md) |
| Datenschutz, Nutzungsbedingungen und Impressum einrichten (Google-Zustimmungsbildschirm) | [rechtliches.md](rechtliches.md) |
| wissen, was für Mitteilungen am Gerät hinausgeht, und sie abschalten | [unten](#erinnerungen-und-mitteilungen-am-gerät) |
| vom alten Stand (`immo-handler-backend` …) umsteigen | [../../README.md](../../README.md#umstieg-vom-alten-stand) |

## Die Dateien

| Datei | Inhalt |
|---|---|
| [portainer.md](portainer.md) | Installation Schritt für Schritt, Image auf ghcr.io erreichbar machen, Aktualisieren (von Hand, automatisch), fester Stand |
| [variablen.md](variablen.md) | Alle Variablen des Stacks mit Standard, Pflicht und Wirkung |
| [reverse-proxy.md](reverse-proxy.md) | Anforderungen an den Proxy, `AUTH_URL`, `APP_PORT`/`APP_BIND`, Beispiele |
| [mieter-image.md](mieter-image.md) | Mieter-Image und Mieter-Adresse: Umstellung Schritt für Schritt, Datenbank-Rolle, Reverse Proxy mit mTLS |
| [sicherung.md](sicherung.md) | Was der Stack sichert, was der Host sichern muss, Wiederherstellen, `AUTH_SECRET` verloren |
| [fehlersuche.md](fehlersuche.md) | Logs, Gesundheit, Fehlerbilder mit Ursache und Abhilfe |
| [abhaengigkeiten.md](abhaengigkeiten.md) | Dependabot: was wöchentlich kommt, Ausnahmen (`next-auth`, Node), Umgang mit den PRs |
| [rechtliches.md](rechtliches.md) | Öffentliche Rechtsseiten, Adressen für Google, Angaben zum Betreiber, keine Rechtsberatung |

## Der Stack auf einen Blick

```mermaid
flowchart LR
  subgraph Internet
    U[Browser, Handy-App, REST, MCP]
  end
  subgraph Host
    P[Reverse Proxy<br/>TLS]
    subgraph Stack["Stack immo"]
      A[app<br/>Web, REST, MCP]
      W[worker<br/>Text auslesen, KI, Gmail, Aufräumen]
      D[(db<br/>Postgres 17)]
      B[backup<br/>Dumps]
    end
    FA["DATA_ROOT/app"]
    FB["DATA_ROOT/backups"]
    FD["DATA_ROOT/postgres"]
  end
  U -- https --> P -- http --> A
  A --> D
  W --> D
  B --> D
  A --- FA
  W --- FA
  B --- FA
  B --- FB
  D --- FD
```

- Ein Image `ghcr.io/soschlegel/immo-handler` für `app` und `worker` (anderer Startbefehl). GitHub Actions baut
  es bei jedem Push auf `main` (`.github/workflows/images.yml`), Portainer lädt es nur.
- `docker-compose.yml` ist der Produktivstack: nur fertige Images, keine Datei-Mounts aus dem Repository.
  Lokal selbst bauen: `docker-compose.build.yml` dazunehmen. Die Entwicklungs-Datenbank startet
  `docker-compose.dev.yml`.

Grundregeln:

- **Geheimnisse** (`AUTH_SECRET`, `POSTGRES_PASSWORD`, OAuth-Secrets, `ANTHROPIC_API_KEY`) stehen nur in den
  Variablen des Stacks, nie im Repository und nie im Image.
- **`AUTH_SECRET` nie ändern** und getrennt sichern.
- **Jeder Dienst sieht nur seinen Ordner** unter `DATA_ROOT`: `app` und `worker` nur `app/`, `backup` nur
  `backups/` und `app/` (für die Anforderungen vor Migrationen), `db` nur `postgres/`. Alle Dienste laufen ohne
  root-Rechte weiter, nachdem sie ihre Ordner übernommen haben (seit haertung2,
  [sicherung.md](sicherung.md#rechte-und-ordner)).
- **Gesichert** werden `DATA_ROOT/backups`, `DATA_ROOT/app` und `AUTH_SECRET`.
- **`main` ist Produktion**: Jeder Push auf `main` baut ein neues Image; mit dem Branch `deploy` und GitOps
  updates spielt Portainer es von selbst ein.

## Erinnerungen und Mitteilungen am Gerät

Seit dem Paket „erinnerungen“ gleicht der **worker** alle 15 Minuten die Hinweise jeder Person ab (Job
`erinnerungen`, im Log nur mit Zahlen) und sendet neue als Mitteilung an die Geräte, auf denen jemand sie unter
**Einstellungen › Erinnerungen** eingeschaltet hat. Keine neue Variable, keine Änderung am Stack.

- **Was hinausgeht:** Nur der worker (und die app bei „Probemitteilung senden“) verbindet sich per HTTPS (Port 443)
  mit den Push-Diensten der Browser-Hersteller: `fcm.googleapis.com` (Google), `updates.push.services.mozilla.com`
  (Mozilla), `*.push.apple.com` (Apple), `*.notify.windows.com` (Microsoft). Andere Ziele lehnt die App ab, auch
  wenn ein Browser sie angibt. Der Inhalt (Titel, kurzer Text, Seite der App) ist Ende-zu-Ende verschlüsselt
  (RFC 8291) und neutral formuliert (keine Namen von Mietern, keine Beträge), außer eine Person schaltet für sich
  „mit Einzelheiten“ ein. Dazu kommen die Anmeldung der Installation beim Dienst (VAPID: Adresse aus `AUTH_URL`) und
  Ablaufzeit.
- **Netz:** Der worker erreicht Gmail und die KI schon heute über das Standardnetz des Stacks; dieselbe Verbindung
  reicht. Die Härtung (`read_only`, `cap_drop: ALL`, `no-new-privileges`) bleibt unverändert. Wer ausgehende
  Verbindungen am Host filtert, gibt die vier Ziele oben auf Port 443 frei.
- **Schlüssel:** Das VAPID-Schlüsselpaar entsteht beim ersten Bedarf und liegt in der Datenbank (privater Teil
  verschlüsselt mit `GEHEIMNIS_SCHLUESSEL` bzw. `AUTH_SECRET`). Geht er verloren (neue Datenbank ohne Sicherung),
  schalten die Personen Mitteilungen auf ihren Geräten einfach neu ein.
- **Ganz abschalten:** **Einstellungen › Erinnerungen › Für die ganze Installation** (nur Administratoren). Dann geht
  keine Mitteilung mehr hinaus und kein Gerät lässt sich anmelden; die Glocke und „Was steht an“ bleiben.
- **Aufräumen:** Die tägliche Wartung löscht Hinweise, deren Anlass seit 90 Tagen entfallen ist, und gelesene
  Wochenübersichten nach 90 Tagen; abgelaufene Abonnements (Antwort 404/410 des Dienstes) entfernt der Versand sofort.
