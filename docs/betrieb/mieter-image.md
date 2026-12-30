# Mieter-Image: eigene Adresse für Mieter und Interessenten

Neben dem vollen Image gibt es ein schlankes zweites, das nur den öffentlichen Teil enthält: Anmeldung und Bereich der
Mieter (samt Schadensmeldungen mit Fotos), die Links für Interessenten und die Rechtsseiten. Verwaltung, REST, MCP,
E-Mail, KI, Kontoabgleich und Worker liegen nicht darin, auch nicht abgeschaltet. Damit kann die Verwaltung hinter
Client-Zertifikate (mTLS), ohne dass Mieter etwas davon merken.

Ohne Umstellung ändert sich nichts: Mieterbereich und Links laufen weiter unter der Adresse der Verwaltung.
Die Beispiele unten nutzen `verwaltung.example.org` und `mieter.example.org`.

## So hängt es zusammen

| | Verwaltung (`app`, `worker`) | Mieter-Image (`mieter`) |
|---|---|---|
| Adresse | `AUTH_URL` | `MIETER_URL` |
| Geheimnis | `AUTH_SECRET`, `GEHEIMNIS_SCHLUESSEL` | eigenes `MIETER_AUTH_SECRET`, kennt keines der Verwaltung |
| Datenbank | Eigentümer der Tabellen | Rolle `immo_mieter` mit wenigen Rechten |
| Dateien | `DATA_ROOT/app` | nur `DATA_ROOT/mieter/freigabe` (lesend) und `DATA_ROOT/mieter/eingang` ([unten](#dateien)) |

- **Links** (Einladungen, Selbstauskunft, Nachweise) legt weiter die Verwaltung an; sie zeigen nach der Umstellung auf
  die Mieter-Adresse. Alte Links gelten dort auch: Ihre Gültigkeit hängt nicht an der Adresse, es genügt, den
  Rechnernamen zu tauschen.
- **Mitteilungen aufs Gerät** verschickt der Worker. Das Mieter-Image speichert Abonnements versiegelt und kann sie nicht
  wieder lesen.
- **Datenschutzerklärung:** Was sie über Gmail, Versand und KI sagt, schreibt der Worker jede Minute in eine eigene
  Tabelle ohne Geheimnisse. Das Mieter-Image liest nur diese.
- **Ansicht der Verwaltung:** Am Mieter öffnet „Mieterbereich ansehen“ dessen Bereich für 15 Minuten, nur zum Lesen.

## Umstellen

Vorher eine Sicherung machen ([sicherung.md](sicherung.md)). Schritt 1 bis 4 stören den Betrieb nicht.

1. **Image erreichbar machen.** GitHub Actions veröffentlicht es bei jedem Push auf `main` als
   `ghcr.io/<owner>/<repo>-mieter` mit denselben Tags wie das volle. Das Paket ist zunächst privat, wie das erste
   ([portainer.md](portainer.md#1-image-erreichbar-machen-einmalig)). Beide immer im selben Stand betreiben.
2. **Adresse vorbereiten:** DNS-Eintrag für `mieter.example.org`, eigener Rechnername. Ein anderer Port derselben Adresse
   reicht nicht, weil Cookies keine Ports unterscheiden; die App startet dann nicht.
3. **Variablen des Stacks** setzen und neu starten. Beide Geheimnisse neu erzeugen, nie die der Verwaltung nehmen:

   ```sh
   COMPOSE_PROFILES=mieter
   MIETER_URL=https://mieter.example.org
   MIETER_AUTH_SECRET=…   # openssl rand -base64 32
   MIETER_DB_PASSWORT=…   # openssl rand -hex 32
   ```

   Der Worker legt beim Start die Datenbank-Rolle `immo_mieter` an (Log: „Datenbank-Rolle … eingerichtet“), der Dienst
   `mieter-dateien` füllt die Freigabe (Log: „Mieter-Dateien bereit“), danach startet `mieter` auf `127.0.0.1:3001` (`MIETER_BIND`, `MIETER_PORT`). Kennt Ihre Portainer-Version
   `COMPOSE_PROFILES` nicht, startet der Dienst nicht mit; geprüft ist es mit `docker compose` auf der Kommandozeile, nicht
   in Portainer.
4. **Reverse Proxy** für die Mieter-Adresse einrichten ([unten](#reverse-proxy)) und ausprobieren:
   `https://mieter.example.org/api/health` antwortet mit 200, `/anmelden` zeigt nur die Anmeldung für Mieter.
5. **Umstellen:** `MIETER_UMGESTELLT=ja` setzen und neu starten. Ab jetzt zeigt die Verwaltung statt Mieterbereich,
   Einladungen und Interessenten-Links nur noch einen Hinweis mit Verweis auf die neue Adresse, und Mieter können sich
   dort nicht mehr anmelden.
6. **Offene Links neu verschicken:** Unter **Einstellungen › Mieter-Adresse** stehen alle noch gültigen Einladungen und
   Interessenten-Links mit „Neuen Link erzeugen“. Hinter Client-Zertifikaten erreicht der Empfänger den Hinweis aus
   Schritt 5 nicht mehr; deshalb vor Schritt 8.
7. **Mieter informieren:** neue Adresse, dort neu anmelden (E-Mail und Passwort bleiben), App vom Startbildschirm
   entfernen und unter der neuen Adresse neu hinzufügen, Mitteilungen aufs Gerät dort neu einschalten, zweiten Faktor neu
   einrichten ([unten](#zweiter-faktor)).
8. **Erst danach** die Verwaltung hinter Client-Zertifikate legen ([unten](#verwaltung-hinter-client-zertifikaten-mtls)).

### Zurück

`MIETER_UMGESTELLT` entfernen und neu starten: Mieterbereich und Links laufen wieder in der Verwaltung (die dann für Mieter
erreichbar sein muss). Zweite Faktoren, die inzwischen unter der Mieter-Adresse eingerichtet wurden, kann die Verwaltung nicht
lesen: Dort helfen Wiederherstellungscodes oder das Zurücksetzen am Mieter. Die Dienste `mieter` und
`mieter-dateien` können weiterlaufen; ganz weg sind sie ohne `COMPOSE_PROFILES`. Vorher muss `DATA_ROOT/mieter/eingang` leer sein,
danach kann `DATA_ROOT/mieter` gelöscht werden. Rolle entfernen:

```sh
docker exec immo-db-1 psql -U immo -d immo -c 'DROP OWNED BY immo_mieter; DROP ROLE immo_mieter;'
```

Die Zeilenregeln an den Tabellen bleiben stehen; sie wirken nur auf Rollen, die nicht Eigentümer der Tabellen sind.

### Zweiter Faktor

Er wird mit dem Geheimnis des Images verschlüsselt, in dem er eingerichtet wurde. Nach der Umstellung gelten die Codes der App
von früher deshalb nicht mehr. **Verlangt wird der zweite Faktor trotzdem weiter**, niemand kommt nur mit dem Passwort
hinein. Der Mieter gibt einen Wiederherstellungscode ein, schaltet den Faktor unter „Konto“ mit einem weiteren ab und richtet
ihn neu ein. Hat er keine Codes, wählen Sie am Mietverhältnis „Zweiten Faktor zurücksetzen“; Passwort und Zugang
bleiben. Wen es betrifft, steht unter **Einstellungen › Mieter-Adresse**.

## Datenbank-Rolle

Der Worker setzt Rolle und Rechte bei jedem Start neu, also nach jeder Migration (`src/server/mieter-rolle/`). Die
abschließende Liste steht in `rechte.ts`:

- **Spalten:** Das Mieter-Image liest nur, was seine Seiten brauchen. Nicht lesbar sind unter anderem Zugänge für Mail,
  Gmail und KI, API-Keys, Bankverbindungen, Steuer-IDs, das Unterschriftsbild und Notizen.
- **AuditLog:** Es schreibt Einträge, liest aber nur Zeitpunkt, Person, Aktion und Art des Objekts, und nur bei den Arten Interessent, Mieter, Gerät für
  Mitteilungen, Schaden und Konto (zum Zählen, z. B. von Anmeldungen). Welcher Eintrag betroffen war, die Einzelheiten, der Weg und der API-Key sind gesperrt.
- **Zeilen:** Konten, Sitzungen und Geräte nur von Mietern, nur freigegebene Dokumente, nur abgeschlossene Protokolle und
  versendete Abrechnungen. Einen Verwalter oder eine Sitzung für ihn kann es nicht anlegen.
- **Funktionen:** Anmeldeversuche zählt es über die Datenbank-Funktion `zaehle_anmeldeversuch`, ohne Recht an der Tabelle dahinter. `mieter_eingang_bytes`
  nennt ihm zwei Summen: wie viel im Eingang insgesamt und von einem Absender wartet.
- **Neue Tabellen und Spalten** bekommt die Rolle nie von selbst. Im Repository verlangt ein Test für jede neue einen Eintrag
  in `rechte.ts`; im Betrieb ist nach einer Migration nichts zu tun.
- Voraussetzung: Der Datenbank-Benutzer der Verwaltung darf Rollen anlegen und ist Eigentümer der Tabellen (im Stack so). Bei
  einer eigenen Datenbank ohne dieses Recht meldet das Log des Workers den Fehler; das Mieter-Image kommt dann nicht an die
  Datenbank.
- Nach dem Einspielen eines Dumps den Worker neu starten: Dumps enthalten die Rechte der Rolle nicht.

## Dateien

Das Mieter-Image hat den Datenordner der Verwaltung nicht. Der Dienst `mieter-dateien` (gleiches Image wie `app` und `worker`, kein
Port) sieht als einziger beide Seiten:

| Ordner | Inhalt | `mieter` | `mieter-dateien` |
|---|---|---|---|
| `DATA_ROOT/mieter/freigabe` | Kopien dessen, was Mieter ansehen dürfen | nur lesen | schreibt |
| `DATA_ROOT/mieter/eingang` | Uploads, bis sie übernommen sind | schreibt | holt ab |
| `DATA_ROOT/app` | alles andere, auch Unterschriftsbild, Bankauszüge, Dokumente ohne Freigabe | nicht eingebunden | schreibt |

- **Freigabe:** für Mieter freigegebene Dokumente (am Mietverhältnis, an versendeten Abrechnungen, am Objekt bei laufendem
  Mietverhältnis), Fotos und Unterschriften abgeschlossener Übergabeprotokolle und selbst hochgeladene Schadensfotos – jeweils nur
  für Mietverhältnisse, zu denen es einen nicht gesperrten Zugang oder gerade eine Ansicht der Verwaltung gibt. Jede Änderung in der App löst nach
  spätestens zwei Sekunden einen Abgleich aus, dazu jede Minute einer; eine zurückgenommene Freigabe verschwindet ebenso.
- **Eingang:** Schadensfotos und Nachweise von Interessenten. `mieter-dateien` prüft Größe, Typ, Hash und PDFs erneut, folgt
  keinen Links und schreibt den Inhalt neu in die Ablage. Bis dahin (Sekunden) zeigt die Verwaltung „wird übernommen“. Steht dort
  nach fünf Minuten „konnte nicht übernommen werden“, ins Log von `mieter-dateien` sehen. Nachweise kommen nie in die Freigabe:
  Ansehen kann sie im Mieter-Image niemand.
- **Grenzen des Eingangs:** Uploads, die noch nicht übernommen sind, belegen höchstens `MIETER_EINGANG_MAX_MB` (1000 MB), je Mietverhältnis bzw.
  Interessent höchstens `MIETER_EINGANG_MAX_MB_JE_ABSENDER` (100 MB), gerechnet aus den Größen in der Datenbank. Übernommenes zählt nicht mehr, im Normalfall wird die
  Grenze also nie erreicht. Darüber lehnt das Mieter-Image neue Dateien mit einer Meldung ab (ein Schaden ohne Fotos geht weiter), und Administratoren sehen einen
  Hinweis unter „Was steht an“; Stand und Zahl der wartenden Dateien stehen unter **Einstellungen › Mieter-Adresse**. Meist läuft dann
  `mieter-dateien` nicht oder meldet Fehler: Log ansehen, neu starten. Bei vielen gleichzeitigen Uploads kann die Gesamtgrenze um die gerade laufenden
  überschritten werden (je Upload höchstens 25 MB). Entfernt jemand einen Nachweis, bevor er übernommen ist, zählt er nicht mehr, liegt aber noch bis zum nächsten Durchgang da.
- **Grenzen danach:** Was übernommen ist, liegt in `DATA_ROOT/app` und hat keine Gesamtgrenze. Dort begrenzen Anzahl und Größe: am Tag 10 Meldungen und 20 Ergänzungen
  je Mietverhältnis mit je 6 Fotos (verkleinert), 24 Fotos je Meldung, 5 Nachweise zu 10 MB je Link.
- **Platz:** Freigegebenes liegt doppelt. Auf btrfs und XFS teilen sich beide Fassungen den Platz, wo der Kernel es über zwei
  eingebundene Ordner erlaubt; sonst, auch auf getrennten Dateisystemen, ist es eine gewöhnliche Kopie. Hardlinks nutzt der Dienst nie, weil
  Mieter-Image und Verwaltung dann denselben Inhalt teilten.
- **Sicherung:** `freigabe/` nicht sichern, der Dienst baut sie jederzeit neu auf. `eingang/` mitnehmen
  ([sicherung.md](sicherung.md)).
- **Start verweigert:** Das Mieter-Image startet nicht, wenn in seinem Datenordner `files/` liegt oder `freigabe/` beschreibbar ist.

Lief das Mieter-Image schon mit Version 0.2.118, genügt das Aktualisieren des Stacks: Die Ordner entstehen beim Start, vorhandene
Uploads liegen schon in der Ablage.

## Bekannte Grenzen

Wer das Mieter-Image **vollständig übernimmt**, kann weiterhin:

- alle Dateien in `freigabe/` lesen, also die aller Mieter mit Zugang, nicht nur die eines Mieters; ebenso die Daten aller
  Mietverhältnisse in den freigegebenen Spalten;
- über neue Einträge in der Datenbank weitere Zugänge anlegen und damit freigegebene Dateien der übrigen Mietverhältnisse
  bekommen, nie aber nicht Freigegebenes;
- Nachweise entfernen, die Interessenten über ihren Link hochgeladen haben (das können diese auch selbst); der Worker löscht dann
  die Datei. Von der Verwaltung hochgeladene nicht;
- in `eingang/` schreiben: Uploads mitlesen, die noch nicht abgeholt sind, erfundene Fotos und Nachweise einreichen (nur
  JPEG und PDF kommen durch) und den Datenträger füllen (die Grenzen des Eingangs prüft das Image selbst). Wer das fürchtet, legt `DATA_ROOT/mieter` auf ein eigenes Dateisystem oder
  gibt dem Ordner eine Quota.

Nicht mehr möglich ist, andere Dateien der Verwaltung zu lesen, zu ändern oder zu löschen.

**Versuchsgrenzen:** Die gemeinsamen Zähler kann ein übernommenes Mieter-Image weder lesen noch zurücksetzen oder löschen, und die für
Konten der Verwaltung kann es nicht hochzählen. Es könnte aber die Zähler der Mieterwege hochtreiben und so Mieter oder Absender, deren
Adresse es kennt, für jeweils bis zu 15 Minuten aussperren, auch in der Verwaltung, solange dort noch Mieter arbeiten. Selbst an die Grenzen halten
muss es sich nicht, und die Sperre des Kontos nach fünf falschen Passwörtern (Spalten am Konto) kann es weiterhin aufheben.

## Variablen

Im Stack ([variablen.md](variablen.md)): `COMPOSE_PROFILES`, `MIETER_URL`, `MIETER_AUTH_SECRET`, `MIETER_DB_PASSWORT`,
`MIETER_UMGESTELLT`, `MIETER_BIND`, `MIETER_PORT`, `MIETER_EINGANG_MAX_MB`, `MIETER_EINGANG_MAX_MB_JE_ABSENDER`. Ohne Compose bekommt der Container selbst:

| Variable | Pflicht | Bedeutung |
|---|---|---|
| `DATABASE_URL` | ja | Verbindung mit der Rolle `immo_mieter`, nicht mit dem Benutzer der Verwaltung. |
| `AUTH_SECRET` | ja | Eigener Wert, mindestens 32 Zeichen. |
| `AUTH_URL` | ja | Die Mieter-Adresse mit Schema, z. B. `https://mieter.example.org`. |
| `DATA_DIR` | nein (`/daten`) | Eigener Datenordner im Container mit `freigabe/` (nur lesend eingebunden) und `eingang/`. Nie der der Verwaltung. |
| `MIETER_EINGANG_MAX_MB` | nein (`1000`) | So viel MB an Uploads dürfen insgesamt auf die Übernahme warten. |
| `MIETER_EINGANG_MAX_MB_JE_ABSENDER` | nein (`100`) | Dasselbe je Mietverhältnis bzw. Interessent. |

Mehr gehört nicht hinein, ausdrücklich **nicht** `GEHEIMNIS_SCHLUESSEL`, `ADMIN_EMAILS`, Zugangsdaten für GitHub und Google und
KI-Schlüssel. Die Verwaltung und der Worker brauchen `MIETER_URL`, der Worker zusätzlich `MIETER_DB_PASSWORT` (und
`MIETER_DB_NUTZER`, wenn die Rolle anders heißen soll). Dazu gehört der Dienst `mieter-dateien`: das Image der Verwaltung mit dem
Befehl `mieter-dateien`, `DATABASE_URL` und `DATA_DIR` wie beim Worker, `MIETER_DATA_DIR` mit denselben beiden Ordnern, dort beschreibbar.

Voraussetzungen: dieselbe Datenbank wie die Verwaltung. Migrationen fährt nur die Verwaltung. Der
Container läuft von Anfang an als uid 1001 und ändert keine Rechte; fehlt einer seiner beiden Ordner, startet er nicht. Der Worker muss laufen:
Er meldet Notfälle, räumt entfernte Dateien weg und löscht Einladungen, die nicht mehr zulässig sind.

**Versuchsgrenzen** (Anmeldung, Einladung, zweiter Faktor, Formulare je Absender) zählen Verwaltung und Mieter-Image gemeinsam in der Datenbank; ein
Neustart setzt sie nicht zurück. Lässt sich ein Versuch nicht zählen, wird er abgelehnt (Fehlerseite), nie durchgelassen. Im Log steht dann etwa „permission
denied for function zaehle_anmeldeversuch“: Der Worker hat die Rechte der Rolle noch nicht gesetzt, also Worker neu starten und dessen Log ansehen. Ebenfalls überall
gelten die Sperre des Kontos nach fünf falschen Passwörtern, die
Sperre eines Links nach falschen PINs und die Tagesgrenzen für Meldungen und Speicherungen.

## Reverse Proxy

Für die Mieter-Adresse gelten dieselben Anforderungen wie für die App ([reverse-proxy.md](reverse-proxy.md)); 30 MB je
Anfrage genügen. Nicht protokollieren: `/einladung/*`, `/angaben/*`, `/ansicht/*` (enthalten ein Token).

```caddy
mieter.example.org {
    request_body {
        max_size 30MB
    }
    reverse_proxy 127.0.0.1:3001
}
```

## Verwaltung hinter Client-Zertifikaten (mTLS)

Der Proxy verlangt dann für `verwaltung.example.org` ein Zertifikat einer eigenen kleinen Zertifizierungsstelle, das auf jedem
Ihrer Geräte installiert ist. Die Anmeldung der App bleibt zusätzlich bestehen.

**Ausnahme für KI-Assistenten und Programme:** Ein Assistent in der Cloud kann kein Client-Zertifikat vorzeigen. Ohne
Zertifikat dürfen deshalb nur diese Pfade erreichbar sein:

| Pfad | Wofür | Schutz in der App |
|---|---|---|
| `/api/mcp` | MCP | API-Key (`Authorization: Bearer …`) |
| `/api/mcp/upload/*` | einmalige Upload-Adresse eines Assistenten | Token im Pfad, 10 Minuten, einmal |
| `/api/v1/*` | REST | API-Key |

Eigene OAuth- oder Anmeldewege für MCP und REST hat die App nicht, es gibt also nichts weiter auszunehmen; `/api/auth/*` gehört
zur Anmeldung im Browser und bleibt hinter dem Zertifikat. Die Ausnahme zusätzlich auf die ausgehenden Adressbereiche des
KI-Anbieters begrenzen (unten der Platzhalter `192.0.2.0/24`; die echten nennt der Anbieter). **Diese Adressen teilen sich alle
Kunden des Anbieters.** Sie halten nur zufällige Besucher ab; der eigentliche Schutz bleibt der API-Key. Brauchen Sie keinen
Assistenten in der Cloud, lassen Sie die Ausnahme weg. Die Upload-Adresse ruft oft Ihr eigener Rechner auf (`curl`), nicht der
Anbieter: Dann dessen Adresse aufnehmen oder das Zertifikat mitgeben.

**Caddy** (ab 2.8):

```caddy
verwaltung.example.org {
    tls {
        client_auth {
            mode verify_if_given
            trust_pool file /etc/caddy/verwaltung-ca.pem
        }
    }
    @schnittstelle {
        path /api/mcp /api/mcp/upload/* /api/v1/*
        remote_ip 192.0.2.0/24
    }
    @ohneZertifikat expression {tls_client_subject} == ""

    handle @schnittstelle {
        reverse_proxy 127.0.0.1:3000
    }
    handle @ohneZertifikat {
        respond 403
    }
    handle {
        request_body {
            max_size 60MB
        }
        reverse_proxy 127.0.0.1:3000
    }
}
```

`verify_if_given` lässt den Verbindungsaufbau ohne Zertifikat zu, ein falsches lehnt es ab. Entscheidend ist deshalb der Block
`@ohneZertifikat`. Nach dem Einrichten prüfen, dass `curl -sI https://verwaltung.example.org/anmelden` ohne Zertifikat 403 ergibt.

**nginx:**

```nginx
# im http-Block
geo $ki_anbieter {
    default 0;
    192.0.2.0/24 1;
}

server {
    listen 443 ssl;
    server_name verwaltung.example.org;
    # ssl_certificate … / ssl_certificate_key …
    ssl_client_certificate /etc/nginx/verwaltung-ca.pem;
    ssl_verify_client optional;
    client_max_body_size 60m;

    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_buffering off;

    location ~ ^/api/(mcp$|mcp/upload/|v1/) {
        access_log off;
        set $erlaubt $ssl_client_verify;
        if ($ki_anbieter) { set $erlaubt SUCCESS; }
        if ($erlaubt != SUCCESS) { return 403; }
        proxy_pass http://127.0.0.1:3000;
    }
    location / {
        if ($ssl_client_verify != SUCCESS) { return 403; }
        proxy_pass http://127.0.0.1:3000;
    }
}
```

**Traefik:** Client-Zertifikate gelten dort je Rechnername (`tls.options` mit `clientAuth`), nicht je Pfad. Für die Ausnahme
braucht es einen zweiten Rechnernamen, der nur `/api/mcp` und `/api/v1` weiterreicht; mit ihm stimmt dann aber `AUTH_URL` nicht
überein, und die Upload-Adressen für Assistenten zeigen auf die Verwaltungsadresse. Mit Ausnahme daher eher Caddy oder nginx.

Die App darf an diesem Proxy vorbei nicht erreichbar sein: `APP_BIND` auf `127.0.0.1` lassen. Steht dort die LAN-Adresse,
sperrt die Firewall Port 3000 für alles außer dem Proxy, auch für den Container `mieter`: Im Stack hat er ein eigenes Netz
ohne Weg zu `app`, über die Adresse des Hosts käme er aber hin.

### Was sich für Sie ändert

Die Beispiele für Caddy und nginx sind mit Testzertifikaten in Containern geprüft (403 ohne Zertifikat, Zugang mit Zertifikat, nur die
Schnittstellen-Pfade offen für die genannten Adressen). Die folgende Tabelle ist aus dem Code hergeleitet und mit echten Browsern und Handys
**nicht geprüft**.

| Was | Folge |
|---|---|
| Anmeldung über GitHub und Google, „Gmail verbinden“ (`/api/auth/callback/*`, `/api/gmail/callback`) | Der Rückweg ist eine Weiterleitung in **Ihrem** Browser, der das Zertifikat hat. Google und GitHub rufen die Verwaltung nicht selbst auf. Keine Ausnahme nötig. |
| Gmail-Abruf, E-Mail-Versand, KI | gehen vom Server nach außen, unverändert. |
| Installierte App und Teilen-Menü (`/api/teilen`) | Browser und App laufen auf dem Handy; das Zertifikat muss dort installiert sein. Unter Android nutzt die installierte App das Zertifikat von Chrome, die Auswahl kann erneut erscheinen. Teilen Sie, ohne dass es greift, sind die geteilten Dateien verloren. Auf dem iPhone ist offen, ob eine App vom Startbildschirm das Zertifikat bekommt: vorher ausprobieren. |
| Offline-Seite, Aktualisieren der App im Hintergrund (`/sw.js`) | braucht das Zertifikat ebenfalls; fehlt es, bleibt die bisherige Fassung. |
| Mitteilungen auf Ihrem Handy | kommen über den Push-Dienst des Browsers und erscheinen ohne Zertifikat; erst das Öffnen braucht es. |
| Rechtsseiten (`/datenschutz` …) für den Zustimmungsbildschirm von Google | sind unter der Verwaltungsadresse nicht mehr öffentlich. In der Google-Konsole die Adressen der Mieter-Adresse eintragen. |
| Überwachung von außen über `/api/health` | nicht mehr erreichbar; die Mieter-Adresse hat ihre eigene. |

## Bauen und ausprobieren

| Zweck | Befehl |
|---|---|
| Image lokal bauen | `docker buildx build --target mieter -t immo-local/mieter:dev .` |
| Ohne Docker bauen und prüfen | `npm run build:mieter` (Ergebnis in `.mieter-image/`, ignoriert) |
| Ohne Docker starten | `npm run start:mieter` (liest `.env`) |
| Dateien dazu bereitstellen | `npx tsx src/worker/mieter-dateien.ts` mit `MIETER_DATA_DIR`; `DATA_DIR` des Mieter-Images zeigt auf denselben Ordner |
| Trennung am Container belegen | `node scripts/pruefe-mieter-ablage.mjs` (baut nichts; eigener Stack `immo-ablage-test`, danach entfernt) |
| Browser-Durchlauf dagegen | `npm run test:browser -- mieter` (Mieter-Image mit eingeschränkter Rolle, daneben die Verwaltung mit gesetzter Mieter-Adresse) |

Welche Seiten und Routen enthalten sind, steht abschließend in `mieter-image/inhalt.mjs`. Der Bau bricht ab, wenn etwas
anderes hineingerät. Seiten der Verwaltung, `/api/v1` und `/api/mcp` ergeben 404. Wer sich mit einem Konto der Verwaltung
anmelden will, bekommt dieselbe Meldung wie bei einer unbekannten Adresse; auch eine mitgebrachte Sitzung der Verwaltung gilt
hier nicht.

## Prüfliste für die Umstellung

Zum Abhaken, in dieser Reihenfolge. Die Einzelheiten stehen in den Abschnitten oben. Bis „Umschalten“ läuft für Mieter alles wie bisher.

**Vorbereiten**

- [ ] Sicherung gemacht ([sicherung.md](sicherung.md)).
- [ ] DNS-Eintrag für `mieter.example.org` zeigt auf den Reverse Proxy. Eigener Rechnername, nicht nur ein anderer Port.
- [ ] Image `…-mieter` ist für den Host erreichbar (Paket öffentlich oder Registry mit Token) und hat denselben Stand wie das volle.
- [ ] Variablen des Stacks gesetzt: `COMPOSE_PROFILES=mieter`, `MIETER_URL=https://mieter.example.org`, `MIETER_AUTH_SECRET` und
  `MIETER_DB_PASSWORT` (beide neu erzeugt, nicht die der Verwaltung), bei Bedarf `MIETER_BIND` und `MIETER_PORT` (Standard
  `127.0.0.1` und `3001`; läuft der Proxy auf einem anderen Rechner oder in einem Container, die LAN-Adresse des Hosts).
- [ ] `MIETER_UMGESTELLT` ist noch **leer**.
- [ ] Stack neu gestartet. Log des Workers: „Datenbank-Rolle „immo_mieter“ für das Mieter-Image eingerichtet.“
- [ ] In Portainer läuft der Dienst `mieter` und ist gesund. Fehlt er, kennt diese Portainer-Version `COMPOSE_PROFILES` nicht
  (in Portainer nicht geprüft); dann den Stack mit `docker compose` auf der Kommandozeile starten.
- [ ] Reverse Proxy leitet `mieter.example.org` auf Port 3001 (bzw. `MIETER_PORT`), 30 MB je Anfrage, Pfade mit Token nicht im
  Protokoll, `X-Forwarded-For` wie bei der App ([reverse-proxy.md](reverse-proxy.md)).

**Prüfen vor dem Umschalten**

- [ ] `https://mieter.example.org/api/health` antwortet mit 200.
- [ ] `https://mieter.example.org/anmelden` zeigt nur die Anmeldung für Mieter, `https://mieter.example.org/wohnobjekte` nicht die Verwaltung.
- [ ] `https://mieter.example.org/datenschutz` und `/impressum` zeigen die eigenen Angaben.

Den Knopf „Mieterbereich ansehen“ gibt es erst nach dem Umschalten, weil die Verwaltung die Mieter-Adresse vorher nicht kennt. Wer den Bereich
vorher sehen will, meldet sich unter der neuen Adresse mit einem Mieter-Zugang an, dessen Passwort er kennt (z. B. ein eigener Test-Mieter).

**Umschalten**

- [ ] `MIETER_UMGESTELLT=ja` gesetzt und neu gestartet.
- [ ] Am Mietverhältnis „Mieterbereich ansehen“ geöffnet: Bereich, ein Dokument und ein Foto sind zu sehen.
- [ ] `https://verwaltung.example.org/mein` zeigt den Hinweis mit dem Verweis auf die neue Adresse.
- [ ] Unter **Einstellungen › Mieter-Adresse** jeden offenen Einladungs- und Interessenten-Link neu erzeugt und verschickt.
- [ ] Mieter informiert: neue Adresse, E-Mail und Passwort bleiben, App vom Startbildschirm entfernen und neu hinzufügen, Mitteilungen neu
  einschalten, zweiten Faktor neu einrichten (Wiederherstellungscode bereithalten).

**Am echten Handy**, je einmal mit Android (Chrome) und iPhone (Safari); das ist bisher nicht geprüft

- [ ] Anmeldung mit E-Mail und Passwort; nach Schließen und Öffnen des Browsers weiter angemeldet.
- [ ] Zweiter Faktor unter „Konto“ eingerichtet, abgemeldet, mit Code wieder angemeldet.
- [ ] Mit einem früher eingerichteten zweiten Faktor: Der Wiederherstellungscode geht; ohne Codes hilft „Zweiten Faktor zurücksetzen“ am Mietverhältnis.
- [ ] Als App auf den Startbildschirm gelegt und dort angemeldet.
- [ ] Dokument geöffnet und einen Schaden mit Foto gemeldet; er erscheint in der Verwaltung.
- [ ] Mitteilungen unter „Konto“ neu eingeschaltet (auf dem iPhone nur in der App vom Startbildschirm). In der Verwaltung den Status der Meldung
  geändert: Die Mitteilung kommt an, nachts erst nach der Ruhezeit.

**Client-Zertifikate für die Verwaltung (mTLS)**, erst wenn alles oben läuft

- [ ] Zertifikat auf jedem eigenen Gerät installiert, auch am Handy.
- [ ] Proxy eingerichtet ([oben](#verwaltung-hinter-client-zertifikaten-mtls)): `curl -sI https://verwaltung.example.org/anmelden` ohne Zertifikat ergibt 403,
  im Browser mit Zertifikat geht die Anmeldung.
- [ ] KI-Assistent oder REST-Programme, falls genutzt: Zugriff über die Ausnahme geht noch.
- [ ] Mieter-Adresse von einem Gerät **ohne** Zertifikat geöffnet: Anmeldung und ein Interessenten-Link gehen ohne Nachfrage.
- [ ] `APP_BIND` steht auf `127.0.0.1`, oder die Firewall lässt Port 3000 nur für den Proxy zu.
- [ ] In der Google-Konsole die Rechtsseiten auf die Mieter-Adresse umgestellt; Überwachung von außen auf `https://mieter.example.org/api/health`.

**Rückweg bei Problemen**

- [ ] Client-Zertifikate im Proxy wieder abschalten, damit Mieter die Verwaltung erreichen.
- [ ] `MIETER_UMGESTELLT` leeren und neu starten; Mieterbereich und Links laufen wieder in der Verwaltung ([Zurück](#zurück)).
- [ ] Links, die auf die Mieter-Adresse zeigen, gelten dort weiter, solange der Dienst `mieter` läuft; sonst neu erzeugen.
- [ ] Mieter, die ihren zweiten Faktor schon unter der Mieter-Adresse eingerichtet haben: Wiederherstellungscode oder „Zweiten Faktor zurücksetzen“.
- [ ] Mieter über die alte Adresse informieren; Mitteilungen dort neu einschalten.
