# Entwurf – Immobilienverwaltung

Stand: 18.12.2026. Mit „(Agent)“ markierte Punkte hat der Agent festgelegt, alles andere der Eigentümer.

## 1. Zweck

Verwaltung eigener Wohnungen: Wohnobjekte mit Hausverwaltung, darunter Wohnungen mit Kaufunterlagen, Mietverhältnisse im Zeitverlauf mit Vertrag und Korrespondenz, jährliche Abrechnungen (von der Hausverwaltung und an die Mieter), E-Mails der Hausverwaltung aus Gmail. Zugriff für Menschen über die Web-Oberfläche, für Assistenten über MCP, für Programme über eine REST-API.

## 2. Technik

Aufbau wie das Digital Brain, damit dessen Muster übernommen werden können.

| Schicht | Wahl |
|---|---|
| Web | Next.js (App Router, React, TypeScript strict), Tailwind |
| Anmeldung | Auth.js v5 mit GitHub und Google, Datenbank-Sitzungen, nur freigeschaltete E-Mail-Adressen |
| Daten | Prisma, PostgreSQL 17 |
| Hintergrund | Worker-Prozess aus demselben Code (`npm run worker`), Warteschlange in Postgres (`Job`, `FOR UPDATE SKIP LOCKED`) |
| Dateien | inhaltsadressiert (SHA-256) unter `DATA_DIR/files/` |
| Suche | Postgres-Volltext (`tsvector`, deutsch) über Dokumenttext und E-Mails; keine Embeddings (Agent) |
| MCP | Streamable HTTP, zustandslos, `/api/mcp`, nur per API-Key |
| REST | `/api/v1/…`, dieselben API-Keys |
| KI | optional: Claude API oder OpenAI-kompatibel (Ollama, LM Studio), einstellbar unter Einstellungen › KI; ohne KI ist alles andere voll nutzbar |
| Tests | Vitest (reine Logik und Dienste gegen eine `_test`-Datenbank) |
| Betrieb | Portainer-Git-Stack `db`, `backup`, `app`, `worker` (Branch `deploy`, nur fertige Images, alle Daten unter `DATA_ROOT`); ein Image `ghcr.io/soschlegel/immo-handler` für App und Worker baut GitHub Actions bei Push auf `main` und zieht danach `deploy` nach; Migrationen beim Start der App, vorher Dump; Healthcheck `/api/health`; Anleitung `docs/betrieb/` |

## 3. Verzeichnisse

```text
prisma/schema.prisma, prisma/migrations/
src/app/(auth)/anmelden          Anmeldeseite
src/app/(app)/…                  geschützte Seiten (Layout mit Seitenleiste)
src/app/api/health, api/auth, api/mcp, api/v1/…
src/components/ui/               Bausteine (Button, Feld, Tabelle, Dialog, Karte, Reiter, Abzeichen)
src/server/access/               regeln.ts (reine Funktionen), akteur.ts (Sitzung oder API-Key laden)
src/server/dienste/              Fachlogik je Bereich
src/server/audit.ts, db.ts, secret-box.ts, jobs/, speicher.ts (Dateien)
src/worker/index.ts              Job-Schleife
```

## 4. Rechte (Agent: bewusst einfach, eine Instanz für wenige Personen)

- Rollen je Nutzer, aufsteigend: `VIEWER` < `EDITOR` < `ADMIN`. Keine Rechte je Objekt.
- `Akteur` = `{ art: "sitzung", nutzer }` oder `{ art: "key", nutzer, scope: READ | WRITE }`.
- Wirksame Rolle über Key: Minimum aus Nutzerrolle und Scope (`READ` → höchstens `VIEWER`, `WRITE` → höchstens `EDITOR`). Verwaltung (Nutzer, Keys, Gmail-Verbindung, Löschen) nie über Keys.
- Lesen ab `VIEWER`, Anlegen und Ändern ab `EDITOR`, Löschen und Verwaltung nur `ADMIN` über Web-Sitzung.
- Freischaltung: Tabelle `Einladung` (E-Mail, Rolle). `ADMIN_EMAILS` aus der Umgebung ist immer als `ADMIN` freigeschaltet. Anmeldung nur mit beim Anbieter verifizierter Adresse (Google: `email_verified === true` im ID-Token; GitHub: primäre, verifizierte Adresse aus `/user/emails`, Abrufe mit 10 s Zeitlimit, Fehler brechen die Anmeldung ab), die zugleich die Adresse des Kontos ist; geprüft im `signIn`-Callback vor der Kontoverknüpfung über gleiche E-Mail (`src/server/anmeldung/anbieter-profil.ts`). Ohne `ADMIN_EMAILS` startet die App nicht.
- Vollständigkeit der Rechte: `mieter-rechte.db.test.ts` ruft jede Dienstfunktion als Mieter (403), die schreibenden zusätzlich als `VIEWER` und über einen READ-Key (403, kein AuditLog-Eintrag); ein Test ohne Datenbank verlangt, dass jede exportierte Funktion aus `src/server/dienste/` dort aufgerufen wird oder in einer begründeten Ausnahmeliste steht.
- Sicherheits-Kopfzeilen (`src/lib/kopfzeilen.ts`, gesetzt in `src/proxy.ts`): Seiten mit Content-Security-Policy samt Nonce je Anfrage (`script-src 'strict-dynamic'`, `frame-ancestors 'none'`, Lockerungen im Kommentar begründet), alle Antworten mit `nosniff`, `Referrer-Policy`, `Permissions-Policy` (Kamera nur eigener Ursprung), `X-Frame-Options`, HSTS nur bei `https`-`AUTH_URL`. Ausgelieferte Dateien mit eigener Richtlinie (`sandbox`; PDF nur `frame-ancestors 'none'`).
- Gespeicherte Geheimnisse (`secret-box`, AES-256-GCM, Schlüssel je Zweck per HKDF): Schlüsselbasis `GEHEIMNIS_SCHLUESSEL`, ohne sie `AUTH_SECRET`; Entschlüsseln versucht zuerst die aktuelle Basis, dann `AUTH_SECRET` (Wechsel ohne Datenverlust, `docs/betrieb/sicherung.md`).
- Start mit ausstehenden Migrationen nur nach bestätigtem Dump des Dienstes `backup`; ohne laufenden Dienst bricht der Start ab (Ausnahmen: leere Datenbank, `BACKUP_BEFORE_MIGRATE=false`).
- Unangemeldet → Umleitung auf `/anmelden`; zu wenig Recht → 403; Unbekanntes → 404.
- **Mieter** (Paket „Mieterzugang“): Rolle `MIETER` unterhalb von `VIEWER`; `darfLesen`/`darfSchreiben`/`darfVerwalten` sind falsch, damit lehnen alle Dienste der Verwaltung Mieter ab. Mieter haben keine API-Keys (Anlegen abgelehnt, Key-Prüfung liefert für sie nie einen Akteur). Eigener Bereich `/mein` mit eigenen Diensten (`mieterportal.ts`): erlaubte Mietverhältnisse aus den aktiven `MieterZugang` des Nutzers, Filter in jeder Abfrage, Fremdes → 404. Seiten der Verwaltung leiten Mieter nach `/mein`, `/mein` leitet alle anderen nach `/`.
- Mieter melden sich mit E-Mail und Passwort an (Abweichung, siehe AGENTS.md); Zugang nur über einen Einladungslink des Administrators (Token 32 Byte, nur SHA-256 gespeichert, 7 Tage, einmal). Passwort: 12–200 Zeichen, Argon2id aus `node:crypto` (m=19456 KiB, t=2, p=1, Parameter im Hash), immer dieselbe Fehlermeldung, Sperre nach 5 Fehlversuchen für 15 Minuten, zusätzlich Begrenzung je Adresse und Absender im Speicher. Mieter-Sitzungen gelten 7 Tage ab Anmeldung. OAuth-Anmeldung eines Mieter-Kontos und Einladung einer Mieter-Adresse als Verwalter sind ausgeschlossen.
- Zweiter Faktor (TOTP, RFC 6238, optional, für alle Konten): Geheimnis über `secret-box` verschlüsselt, Code nicht zweimal verwendbar, 10 Wiederherstellungscodes als Hash. Durchgesetzt an einer Stelle (`sitzungsStandFuerToken` hinter `ladeAkteur`): Ohne `Session.zweiterFaktorBestaetigtAm` gibt es keinen Akteur, Seiten führen auf `/anmelden/zweiter-faktor` (5 Versuche, dann wird die Sitzung verworfen). API-Keys sind nicht betroffen.

## 5. Datenmodell

Alle Fachobjekte haben `id` (cuid), `version` (Int, beginnt bei 1, für `base_version`), `erstelltAm`, `geaendertAm`. Beträge in Cent.

```text
Nutzer, Konto, Sitzung, VerifizierungsToken   Auth.js (Nutzer mit rolle MIETER|VIEWER|EDITOR|ADMIN)
                 Nutzer zusätzlich: passwortHash? (nur Mieter), fehlversuche, gesperrtBis?, totpGeheimnisVerschluesselt?,
                 totpAktivSeit?, totpLetzterSchritt?, letzteAnmeldungAm? (jede erfolgreiche Anmeldung, seit 0.2.14);
                 Sitzung zusätzlich zweiterFaktorBestaetigtAm?
WiederherstellungsCode  userId, hash (SHA-256), benutztAm?
MieterZugang     userId, mieterId (eindeutig), erstelltAm, gesperrtAm?   (ein Nutzer kann mehrere Zugänge haben)
MieterEinladung  mieterId, tokenHash (eindeutig), erstelltAm, laeuftAbAm, eingeloestAm?, erstelltVonId
Einladung        email (eindeutig), rolle
ApiKey           nutzerId, name, praefix, hash (SHA-256), scope READ|WRITE, laeuftAbAm?, zuletztGenutztAm?, widerrufenAm?
AuditLog         zeitpunkt, nutzerId?, kanal WEB|KEY|SYSTEM (SYSTEM: Hintergrundjobs ohne Nutzer, nur über `systemEintrag`), keyPraefix?, aktion, objektArt, objektId, details Json?   (ohne Fremdschlüssel aufs Ziel)
Job              typ, nutzlast Json, status OFFEN|LAEUFT|FERTIG|FEHLER, versuche, naechsterVersuchAm, gesperrtBis?, fehler?

Hausverwaltung   name, ansprechpartner?, email?, telefon?, anschrift?, notiz?
Wohnobjekt       name, strasse, plz, ort, baujahr?, hausverwaltungId?, notiz?
Wohnung          wohnobjektId, bezeichnung, lage?, wegNummer?, miteigentumsanteil?, wohnflaecheQm? (Decimal),
                 zimmer? (Decimal), kaufdatum?, kaufpreisCent?, notar?, grundbuch?, notiz?
Mietverhaeltnis  wohnungId, beginn, ende?, kaltmieteCent, nebenkostenVorauszahlungCent?, kautionCent?, notiz?
Mieter           mietverhaeltnisId, name, email?, telefon?
Kontakt          rolle KontaktRolle, bezeichnung?, name, firma?, email?, telefon?, mobil?, anschrift?, notiz?,
                 genau ein Ort: wohnobjektId? | mietverhaeltnisId?  (Prüfung im Dienst und CHECK in der Datenbank),
                 fuerMieter Boolean (nur am Wohnobjekt)
                 Rollen am Wohnobjekt WEG_VERWALTUNG|MIETVERWALTUNG|HAUSMEISTER|VERWALTUNGSBEIRAT|HANDWERKER|VERSORGER,
                 am Mietverhältnis BUERGE|BETREUER|ANGEHOERIGE|ANSPRECHPARTNER, an beiden SONSTIGE
Abrechnung       art HAUSGELD|NEBENKOSTEN, jahr, zeitraumVon, zeitraumBis,
                 wohnungId (immer), mietverhaeltnisId? (Pflicht bei NEBENKOSTEN),
                 grundlageId? (NEBENKOSTEN → zugrunde liegende HAUSGELD-Abrechnung),
                 status ENTWURF|ERHALTEN|VERSENDET|ERLEDIGT,
                 gesamtCent?, umlagefaehigCent?, nichtUmlagefaehigCent?, vorauszahlungenCent?, ergebnisCent? (positiv = Nachzahlung), notiz?,
                 messdienst?, co2KostenCent?, co2AnteilVermieterProzent? (Decimal 5,2; 0–100, CHECK), co2AnteilVermieterCent?
Abrechnungsposten abrechnungId, bezeichnung, betragCent, umlagefaehig Boolean, schluessel?, reihenfolge,
                 dokumentId? (Herkunft: Dokument derselben Abrechnung, SET NULL beim Löschen),
                 grundsteuerId? (Herkunft: Grundsteuer der Wohnung, SET NULL)
Dokument         titel, kategorie KAUFVERTRAG|MIETVERTRAG|KORRESPONDENZ|ABRECHNUNG|RECHNUNG|PROTOKOLL|SONSTIGES,
                 datum?, dateiname, mimeTyp, groesse, sha256, text? (extrahiert), notiz?,
                 kiStatus KEINE|LAEUFT|FERTIG|FEHLER, kiErgebnis Json?, kiZusammenfassung?, kiFehler?, kiAuswerter?,
                 genau ein Ort: wohnobjektId? | wohnungId? | mietverhaeltnisId? | abrechnungId?  (zusätzlich emailId?, wenn aus Anhang),
                 fuerMieter Boolean (nur am Mietverhältnis, an NEBENKOSTEN-Abrechnungen und am Wohnobjekt),
                 abrechnungsRolle? HAUSGELDABRECHNUNG|HEIZKOSTENABRECHNUNG|ANSCHREIBEN|BELEG|SONSTIGES (nur mit abrechnungId, CHECK)
GmailVerbindung  nutzerId (eindeutig), adresse, refreshTokenVerschluesselt, historyId?, letzterAbrufAm?, letzterFehler?,
                 importMonate? (Standard 12, leer = alles), neuVerbindenNoetig, erledigteAdressen[], letzterVollstaendigerAbrufAm?,
                 letztesErgebnis Json?, abrufLaeuftBis? (Sperre)
EmailRegel       muster (Adresse oder @domain), Ziel: hausverwaltungId? | wohnobjektId? | wohnungId? | mietverhaeltnisId?
Email            gmailId (eindeutig), threadId, von, vonAdresse, an, cc, betreff, datum, text, messageId?,
                 Ort wie Dokument (optional, alle leer = „nicht zugeordnet“), hausverwaltungId?, kontaktId?,
                 zuordnungVonHand, uebersprungeneAnhaenge Json? ([{ name, grund }]), Anhänge als Dokument
Darlehen         genau ein Ort: wohnobjektId? | wohnungId? (Dienst und CHECK), bank, darlehensnummer?, betragCent (> 0),
                 zinssatzProzent? (Decimal 5,3), zinsbindungBis?, rateCent? (monatlich), beginn?, ende?, restschuldCent?,
                 restschuldStand?, notiz?
Grundsteuer      wohnungId, jahr, betragCent (> 0), aktenzeichen?, notiz?   (eindeutig je Wohnung und Jahr)
Buchung          genau ein Ort: wohnobjektId? | wohnungId? (Dienst und CHECK), mietverhaeltnisId? (nur an einer Wohnung, nur
                 eines dieser Wohnung), art EINNAHME|AUSGABE, kategorie BuchungsKategorie, betragCent (immer > 0), datum,
                 beschreibung?, steuerrelevant, dokumentId? (Beleg, SET NULL)
                 Kategorien MIETE, NEBENKOSTEN_VORAUSZAHLUNG (nur Einnahme), NEBENKOSTEN_ABRECHNUNG, HAUSGELD, SONSTIGE
                 (beide), INSTANDHALTUNG, DARLEHENSZINSEN, TILGUNG, GRUNDSTEUER, VERSICHERUNG, VERWALTUNG, FAHRTKOSTEN (nur Ausgabe)
EingangsDatei    nutzerId, dateiname, mimeTyp, groesse, sha256, titel?, text?, erstelltAm   (Paket „App-Installation“:
                 persönlicher Eingang für geteilte Dateien, ohne version; Datei in der Ablage wie Dokument)
UploadAdresse    tokenHash (SHA-256, eindeutig), nutzerId, apiKeyId, dateiname, ziel? (Json: Ort und Metadaten), laeuftAbAm,
                 benutztAm?, erstelltAm   (Paket „MCP-Upload“: einmalige Upload-Adresse für KI-Assistenten, Kaskade mit User/Key)
Aufgabe          genau ein Ort: wohnobjektId? | wohnungId? (Dienst und CHECK), mietverhaeltnisId? (nur an einer Wohnung, nur
                 eines dieser Wohnung), kontaktId? (zuständig, Kontakt des Wohnobjekts, SET NULL), emailId? (Anlass, SET NULL),
                 titel, beschreibung?, status OFFEN|IN_ARBEIT|WARTET|ERLEDIGT, prioritaet NIEDRIG|MITTEL|HOCH|DRINGEND,
                 kategorie? (frei), faelligAm?, erledigtAm?
Vertrag          höchstens ein Ort: wohnobjektId? | wohnungId? (ohne = übergreifend; CHECK), kategorie VERSICHERUNG|VERWALTUNG|
                 VERSORGUNG|WARTUNG|TELEKOMMUNIKATION|SONSTIGE, name, anbieter?, vertragsnummer?, beginn?, ende?,
                 kuendigungsfristMonate? (≥ 0), verlaengerungMonate? (> 0, nur mit ende), jahreskostenCent? (≥ 0),
                 umlagefaehig (Angabe), notiz?, dokumentId? (Beleg, SET NULL)
Zaehler          genau ein Ort: wohnungId? | wohnobjektId? (Allgemeinzähler; CHECK), art STROM|GAS|WASSER_KALT|WASSER_WARM|WAERME|
                 HEIZKOSTENVERTEILER|SONSTIGE, nummer (eindeutig je Ort und Art), einheit (Vorgabe je Art), lage?, eingebautAm?,
                 ausgebautAm?, notiz?
Zaehlerstand     zaehlerId, datum, stand (Decimal 14,3, ≥ 0), quelle UEBERGABE|ABLESUNG|ABRECHNUNG|MANUELL, uebergabeprotokollId?
                 (genau bei UEBERGABE, CHECK), notiz?   (eindeutig je Zähler, Datum und Quelle)
Uebergabeprotokoll mietverhaeltnisId, art EINZUG|AUSZUG, datum, status ENTWURF|ABGESCHLOSSEN, anwesende?, schluessel Json,
                 raeume Json, zaehlerangaben Json, keineZaehler, bemerkungen?, unterschriftVermieterSha?/-Name?,
                 unterschriftMieterSha?/-Name?, abgeschlossenAm?, abgeschlossenVonId?, dokumentId? (das PDF, SET NULL)
                 (höchstens ein abgeschlossenes je Mietverhältnis und Art: Teil-Eindeutigkeit)
ProtokollFoto    protokollId (CASCADE), raumIndex? (ohne = allgemein), beschriftung?, dateiname, mimeTyp, groesse, sha256,
                 reihenfolge   (ohne version; Datei in der Ablage wie Dokument)
Vermieterangaben wohnobjektId? (eindeutig; leer = für alle Wohnobjekte, höchstens ein solcher Datensatz), name, anschrift,
                 vertretenDurch?, email?, telefon?, iban? (ohne Leerzeichen, Prüfziffer geprüft), kontoinhaber?, bank?
Mietvertragsentwurf mietverhaeltnisId, angaben Json (Zod-Schema mit Feld version, src/lib/mietvertrag/angaben.ts),
                 vorlageVersion, status ENTWURF|ERZEUGT, dokumentId? (das erzeugte PDF, SET NULL), erzeugtAm?
```

Regeln:
- Mietverhältnisse einer Wohnung überschneiden sich nicht (Prüfung im Dienst). „Aktuell“ = Beginn ≤ heute und Ende leer oder ≥ heute.
- Eine `HAUSGELD`-Abrechnung je Wohnung und Jahr, eine `NEBENKOSTEN`-Abrechnung je Mietverhältnis und Jahr.
- `ergebnisCent` = Anteil des Mieters bzw. Gesamtbetrag minus Vorauszahlungen; wird aus den Posten vorgeschlagen, bleibt überschreibbar.
- Löschen eines Wohnobjekts oder einer Wohnung nur, wenn nichts mehr daran hängt.
- Mieter behalten beim Ändern des Mietverhältnisses ihre Id (Abgleich per Id: aktualisieren, neu anlegen, entfernte löschen). Einen Mieter mit nicht gesperrtem Zugang entfernen oder die E-Mail eines Mieters mit Zugang ändern ist nicht erlaubt; ein Mietverhältnis mit aktivem Zugang lässt sich nicht löschen.
- Freigabe für Mieter: beim Umhängen an einen nicht erlaubten Ort (Wohnung, HAUSGELD-Abrechnung) fällt `fuerMieter` weg. Setzen und ändern nur ein Mensch über die Web-Sitzung (Entscheidung des Eigentümers, 0.2.23): REST und MCP kennen das Feld beim Anlegen und Ändern nicht (`400`, unbekanntes Feld), der Dienst lehnt eine Angabe durch einen Key-Akteur zusätzlich mit `403` ab (es liegt am Akteur, nicht an der Eingabe; wie „Verwaltung nie über Keys“). Lesen bleibt. Mieter sehen Dokumente an NEBENKOSTEN-Abrechnungen erst ab Status `VERSENDET`.
- CO2-Kosten (ab 0.2.9): `co2AnteilVermieterCent` wird aus `co2KostenCent` × Prozent vorgeschlagen (kaufmännisch gerundet), ein eingegebener Betrag hat Vorrang. `NEBENKOSTEN`: Ergebnis = umlagefähig − CO2-Anteil Vermieter − Vorauszahlungen; der Anteil ist höchstens so groß wie die CO2-Kosten und die umlagefähigen Kosten. `HAUSGELD`: CO2 nur Angabe. Die Werte der Grundlage (`grundlageId`) bietet das Formular als Vorschlag an. Keine Berechnung der Einstufung (Stufenmodell).
- Rolle in der Abrechnung (ab 0.2.9): nur an Dokumenten mit `abrechnungId`; fällt beim Umhängen an einen anderen Ort weg (zugleich verlieren Posten mit diesem Dokument als Herkunft ihre `dokumentId`). Posten werden beim Ändern der Abrechnung per Id abgeglichen und behalten ihre Herkunft; eine angegebene `dokumentId` muss ein Dokument derselben Abrechnung sein.
- Finanzen (Paket „Finanzen“, ab 0.2.10, vom Eigentümer am 18.12.2026 aus dem Altbestand übernommen): Ort von Darlehen, Grundsteuer und Buchungen ist nach dem Anlegen fest. Kategorie je Art und Vorgabe „steuerrelevant“ (Tilgung und Nebenkosten-Vorauszahlung nein, sonst ja; überschreibbar) in `src/lib/finanzen.ts`. Beleg einer Buchung (Agent): Dokument desselben Orts, bei einer Wohnung auch eines ihrer Mietverhältnisse oder Abrechnungen. Darlehen, Grundsteuer und Buchungen zählen zur Löschsperre von Wohnobjekt, Wohnung und Mietverhältnis; Löschen wie Kontakte (`darfUnterangabeLoeschen`). Steuer-Report (`src/lib/steuer-report.ts`): nur steuerrelevante Buchungen des Kalenderjahres; Buchungen am Wohnobjekt getrennt, nicht verteilt; erfasste Grundsteuer zählt nur, wenn es für die Wohnung im Jahr keine Ausgabe-Buchung der Kategorie GRUNDSTEUER gibt (gleich ob steuerrelevant). Keine Steuerberechnung (AfA, Anlage V, Zinsanteil), kein Tilgungsplan, keine Bankanbindung.
- Aufgaben und Verträge (Paket „Aufgaben und Verträge“, ab 0.2.12, vom Eigentümer am 18.12.2026 aus dem Altbestand übernommen): Ort nach dem Anlegen fest. Aufgaben: zuständig nur ein Kontakt des Wohnobjekts (bei einer Wohnung ihres Wohnobjekts), `emailId` muss eine vorhandene E-Mail sein; `erledigtAm` = Stichtag beim Wechsel auf ERLEDIGT, leer beim Zurücksetzen; „überfällig“ = nicht erledigt und fällig vor heute, „bald fällig“ = heute bis heute + 7 Tage; Reihenfolge Fälligkeit (ohne Datum zuletzt), dann Priorität absteigend (`src/lib/aufgaben.ts`). Verträge (`src/lib/vertraege.ts`): Kündigungstermin = Ende − Frist (Monatsenden bleiben Monatsenden, sonst gekürzt auf kürzere Monate); mit automatischer Verlängerung gilt das erste Ende (ursprüngliches Ende + k × Verlängerung), dessen Kündigungstermin (ohne Frist: das Ende) nicht vor heute liegt; Handlungsbedarf = Kündigungstermin heute bis heute + 90 Tage. Beleg (Agent): bei einem Ort ein Dokument dieses Orts wie bei Buchungen, ohne Ort ein beliebiges Dokument. Stichtag ist der Berliner Kalendertag. Aufgaben zählen zur Löschsperre von Wohnobjekt, Wohnung und Mietverhältnis, Verträge zu der von Wohnobjekt und Wohnung; Löschen wie Kontakte (`darfUnterangabeLoeschen`). Für Mieter unsichtbar. Keine Erinnerungen, keine wiederkehrenden Aufgaben, kein automatisches Kündigen, keine Buchungen oder Umlage aus Verträgen.
- Grundsteuer in der Nebenkostenabrechnung (ab 0.2.12, „als Vorschlag“): Gibt es für die Wohnung einer `NEBENKOSTEN`-Abrechnung eine Grundsteuer im Jahr der Abrechnung, bietet die Seite (ab EDITOR) sie an; übernommen wird nur auf Knopfdruck (`uebernimmGrundsteuer`, mit `base_version`). Betrag = Jahresbetrag × Tage des Zeitraums im Jahr / Tage des Jahres (365/366), kaufmännisch gerundet, ganzes Jahr = voller Betrag (`src/lib/grundsteuer-anteil.ts`); Posten „Grundsteuer“, umlagefähig, Schlüssel „direkt“ bzw. „anteilig n/365 Tage“, `grundsteuerId` als Herkunft (höchstens ein Posten je Grundsteuer und Abrechnung). Weicht der Betrag später ab, „aktualisieren“. Danach Summen aus allen Posten und Ergebnis neu (wie beim KI-Vorschlag). Mieter sehen den Posten ohne Herkunft.
- Zähler und Übergabeprotokoll (Paket „Zähler und Übergabeprotokoll“, ab 0.2.16, Entwurf des Eigentümers vom 19.12.2026): Regeln in `src/lib/zaehler.ts` und `src/lib/uebergabe.ts`. Stände als Text mit Punkt, gerechnet in Tausendsteln; Verbrauch = Stand − vorheriger Stand (null, wenn kleiner). Ein Stand kleiner als der letzte frühere (gleicher Tag zählt nicht) verlangt eine Notiz und wird gekennzeichnet. Zähler löschen als Unterangabe nur ohne Stände (sonst „ausgebaut am“), Stände löschen als Unterangabe, nie mit Quelle `UEBERGABE`. Protokoll: Entwurf mit Räumen aus der Zimmerzahl („Zimmer 1…n“, Küche, Bad, Flur) und üblichen Schlüsselarten; Zählerangaben des Entwurfs im Json (Agent), Stände erst beim Abschluss. Abschließen (Transaktion): Datum, mindestens ein Stand oder „keine Zähler“, beide Unterschriften mit Namen; legt Stände `UEBERGABE` mit Protokoll-Verweis an, hält Art, Nummer, Einheit und Lage der Zähler im Protokoll fest (Agent), danach für alle unveränderlich. Ändert sich der Inhalt nach dem Unterschreiben, fallen beide Unterschriften weg (Agent). Fotos nur JPEG/PNG/WebP (am Inhalt geprüft), je Foto 25 MB, 40 je Protokoll; Unterschrift PNG bis 2 MB. Aufnehmen, Unterschreiben, Abschließen und Verwerfen eines Entwurfs ab EDITOR nur über die Web-Sitzung; abgeschlossenes Protokoll löschen nur ADMIN (mit Ständen, Fotos, Dateien). Zähler zählen zur Löschsperre von Wohnung und Wohnobjekt, Protokolle zu der des Mietverhältnisses. `raeumeDateiAuf` zählt Fotos und Unterschriften mit. Mieter sehen nur abgeschlossene Protokolle des eigenen Mietverhältnisses mit den festgehaltenen Ständen. Keine Offline-Aufnahme, keine Verbrauchsabrechnung, keine qualifizierte Signatur.
- Protokoll als PDF (Paket „Protokoll als PDF“, ab 0.2.18): Beim Abschließen wird das Protokoll mit der PDF-Grundlage gesetzt (`src/server/uebergabe/pdf.ts`; Angaben, Zählerstände als Tabelle, Schlüssel, Räume mit Zustand und Fotos nebeneinander, Bemerkungen, beide Unterschriften als Bild, Abschlusszeitpunkt, Hinweis „keine qualifizierte elektronische Signatur“) und als Dokument Kategorie PROTOKOLL am Mietverhältnis abgelegt, für den Mieter freigegeben (er hat mit unterschrieben), am Protokoll verknüpft (`dokumentId`). Das PDF entsteht vor der Transaktion; scheitert es (Datei fehlt in der Ablage, Unterschrift unlesbar), bleibt der Entwurf unverändert. Datei, Dokument, Verknüpfung, Status, Stände und AuditLog in einer Transaktion. WebP-Fotos (und unlesbare Fotos) kann pdfkit nicht einbetten: Platzhalter mit Dateiname; Fotos werden unverkleinert eingebettet. Protokolle ohne PDF (vor 0.2.18 abgeschlossen oder Dokument gelöscht): „PDF erzeugen“ ab EDITOR über die Web-Sitzung (`erzeugeUebergabePdf`). Löschen des Protokolls (ADMIN) löscht das verknüpfte Dokument samt Datei mit. Mieter öffnen das PDF über die freigegebenen Dokumente (`/api/mein/dokumente/[id]/datei`); nimmt die Verwaltung die Freigabe zurück, verschwindet der Link. Die Druckansicht bleibt.
- Mietvertrag erstellen (Paket „Mietvertrag erstellen“, ab 0.2.17; Mustertext der App nach Entscheidung des Eigentümers vom 19.12.2026): Vermieter-Angaben ändern nur ADMIN über die Web-Sitzung, den Zustand (vorhanden ja/nein) sehen alle ab VIEWER; die IBAN steht nie im AuditLog. Entwürfe: Liste ab VIEWER (ohne Angaben), alles andere ab EDITOR und nur über die Web-Sitzung (keine Keys, keine REST/MCP). Vorbelegung aus Vermieter-Angaben (abweichende des Wohnobjekts vor den allgemeinen), Wohnobjekt, Wohnung (Eigentumswohnung, wenn WEG-Nummer oder Miteigentumsanteil), Mietern, Kaltmiete, Vorauszahlung, Kaution, Beginn. Angaben werden wie im Formular gespeichert (auch unfertig); Prüfregeln in `src/lib/mietvertrag/pruefung.ts`: Fehler verhindern das Erzeugen (fehlende Pflichtangaben, Kaution über drei Kaltmieten, Kündigungsverzicht über vier Jahre ab Vertragsschluss bzw. heute, Staffel unter einem Jahr, Zeitmietvertrag ohne Grund oder Beschreibung, Schönheitsreparaturen beim Mieter ohne renovierte Übergabe), Warnungen nicht (Kleinreparaturen über etwa 120 € bzw. 8 % der Jahresgrundmiete, Pauschale mit Heizkosten, Miteigentumsanteile ohne Eigentumswohnung). Erzeugen: vollständige Prüfung, Zusammenbau der Bausteine (`src/lib/mietvertrag/vorlage/`, Version `VORLAGE.version`; entfallene Paragraphen rücken auf, Verweise `{{§ id}}` werden aufgelöst), PDF, Dokument Kategorie MIETVERTRAG am Mietverhältnis (nicht für Mieter freigegeben), Entwurf `ERZEUGT` – in einer Transaktion. Erzeugte Entwürfe sind unveränderlich und lassen sich kopieren; Entwürfe zählen zur Löschsperre des Mietverhältnisses.
- Kontakte: mindestens Name oder Firma; der Ort ist nach dem Anlegen fest. Kontakte zählen zur Löschsperre von Wohnobjekt und Mietverhältnis. Einen Kontakt löschen darf ab `EDITOR` jede Person über die Web-Sitzung (Unterangabe wie ein Mieter), nie ein Key.

## 6. Oberfläche

Modern, ruhig, deutsch. Hell und dunkel (System-Einstellung, umschaltbar). Seitenleiste links (Gruppen ohne Überschrift „Übersicht“, dann „Bestand“: Wohnobjekte, Wohnungen, Mieter, Hausverwaltungen; „Vorgänge“: Aufgaben, Verträge; „Geld“: Abrechnungen, Finanzen; „Ablage“: Postfach, Eingang, Suche; unten Einstellungen, Hilfe), auf dem Handy als ausklappbares Menü. Schrift Inter, eine Akzentfarbe, Karten mit feinen Rändern, viel Weißraum.

| Seite | Inhalt |
|---|---|
| `/` Übersicht | Kennzahlen (Wohnobjekte, Wohnungen → `/wohnungen`, vermietet/leer → `/mieter`, Monatsmiete), offene Abrechnungen, neueste E-Mails, auslaufende Mietverhältnisse; „Offene Aufgaben“ (höchstens 5) und „Verträge mit Handlungsbedarf“ nur, wenn es Einträge gibt |
| `/wohnobjekte` | Karten je Wohnobjekt mit Hausverwaltung und Wohnungen |
| `/wohnungen` | Alle Wohnungen objektübergreifend (ab 0.2.23): Wohnobjekt, Bezeichnung, Lage, Wohnfläche, aktueller Mieter (sonst „nicht vermietet“, bei künftigem Beginn „ab TT.MM.JJJJ“); Summenzeile (Anzahl, vermietet, leer, Wohnfläche); Filter Wohnobjekt und vermietet/leer, Sortierung per Spaltenüberschrift oder Auswahl (`?objekt=&belegung=&sort=`, `-` = absteigend); Zeile → Wohnung, Mieter → Mietverhältnis. Anlegen bleibt im Wohnobjekt |
| `/mieter` | Eine Zeile je Mietverhältnis (ab 0.2.23): Mieter, Wohnung (Wohnobjekt · Bezeichnung), Zeitraum („seit …“, „ab …“ oder „von – bis“) mit Abzeichen aktuell/früher/künftig, Kaltmiete; Filter Status (Standard aktuell; früher, künftig, alle), Wohnobjekt, Name (ohne Umlaut-Unterschied); Sortierung nach Mieter, Wohnung, Beginn (`?status=&objekt=&name=&sort=`); Zeile → Mietverhältnis. Status über `mietStatus` (`src/lib/zeitraum.ts`), Filter und Sortierung rein in `src/lib/wohnungs-liste.ts`, `src/lib/mieter-liste.ts` (deutsche Sortierung, stabil, leere Werte zuletzt) |
| `/wohnobjekte/[id]` | Stammdaten, Hausverwaltung, Kontakte, Wohnungen, „Darlehen und Buchungen am Objekt“ (nur wenn vorhanden, sonst Knöpfe zum Anlegen), „Aufgaben am Objekt“, „Verträge am Objekt“, „Allgemeinzähler“, Dokumente, E-Mails |
| `/wohnungen/[id]` | Reiter: Überblick (mit Verträgen), Kauf, Mietverhältnisse (Zeitstrahl), Abrechnungen, Finanzen (Darlehen, Grundsteuer, Buchungen), Aufgaben, Zähler (mit Ständen und Verbrauch), Dokumente, E-Mails |
| `/aufgaben` | Liste mit Filtern (Status, Standard „offen“; Priorität, Ort, überfällig/bald fällig), seitenweise, Status in der Zeile änderbar, Anlegen-Dialog |
| `/vertraege` | Liste mit Filtern (Kategorie, Ort, Handlungsbedarf), Summe der Jahreskosten, Abzeichen „Kündigung bis …“, Anlegen und Bearbeiten |
| `/mietverhaeltnisse/[id]` | Mieter, weitere Kontakte, Übergaben (Einzug, Auszug), Vertrag, Korrespondenz (Dokumente und E-Mails), Abrechnungen an den Mieter |
| `/uebergaben/[id]` | Entwurf: Aufnahme fürs Handy in sechs Schritten (Angaben, Zähler, Schlüssel, Räume mit Kamera-Fotos, Zusammenfassung, Unterschriften im Zeichenfeld), jeder Schritt speichert sofort, „Abschließen“ mit Rückfrage; abgeschlossen: Ansicht, „PDF öffnen“ (bzw. „PDF erzeugen“ ab EDITOR, wenn es fehlt), „Druckansicht“, Löschen (ADMIN). Dateien über `/api/uebergaben/[id]/fotos/[fotoId]` und `/unterschrift/[rolle]` |
| `/uebergaben/[id]/drucken` | Druckansicht ohne Navigation (A4, Räume nicht geteilt), „Über den Browser drucken oder als PDF speichern“ |
| `/mietvertraege/[id]` | Mietvertragsformular (ab EDITOR): Hinweis „Muster, keine Rechtsberatung“, neun Abschnitte, Fehler und Warnungen am Feld, Zwischenspeichern, Vorschau (HTML), „Vertrag erzeugen“ mit Rückfrage; erzeugt: Link zum PDF, Vertragstext, „Als neuen Entwurf kopieren“ |
| `/abrechnungen`, `/abrechnungen/[id]` | Liste nach Jahr; Detail mit Posten, Dokumenten, „An die KI senden“; bei NEBENKOSTEN Hinweis „Grundsteuer JJJJ – als Posten übernehmen“ bzw. „aktualisieren“ (ab EDITOR) |
| `/finanzen` | Reiter Buchungen (Filter, Summen, seitenweise), Darlehen (Hinweis bei Zinsbindung in 12 Monaten), Grundsteuer, Steuer-Report (Jahr, je Wohnung und am Objekt, Buchungen mit Beleg, CSV über `/api/finanzen/steuer-report?jahr=` nur mit Sitzung) |
| `/hausverwaltungen` | Liste und Detail |
| `/postfach` | E-Mails, Filter „ohne Ort“ (Mails nur mit erkannter Hausverwaltung zeigen „Hausverwaltung · Name“, sonst „nicht zugeordnet“), Zuordnen, Regeln; an der E-Mail „Aufgabe aus dieser E-Mail“ |
| `/suche` | Volltext über Dokumente (auch Text), E-Mails, Stammdaten, Abrechnungen, Buchungen, Aufgaben, Verträge; Filter Quelle und Ort; `?q=` verlinkbar (ab 0.2.13) |
| `/einstellungen` | API-Keys, Gmail-Verbindung, Nutzer und Einladungen (mit letzter Anmeldung), KI-Endpunkte, Vermieter (Angaben für Mietverträge und als Betreiber der Rechtsseiten, mit Hinweis und Links; ändern nur ADMIN), App (Knopf „Als App installieren“, alle Rollen), AuditLog (Filter, Kanal Web/API-Key/System, Links zur Seite des Objekts bzw. seines Orts oder zur Sammelseite) |
| `/hilfe` | Reiter Anleitung und Änderungsprotokoll (`?reiter=protokoll`). Anleitung: Abschnitte je Datei unter `abschnitte/` mit `id` (Anker `/hilfe#…`), `gruppe` und `kurz`; nach Gruppen (`src/lib/hilfe/gliederung.ts`) als einklappbare `<details>`, Inhaltsübersicht (Desktop mitlaufende Spalte, Handy Auswahl), Filter über Titel, Kurzbeschreibung und Text |
| `/eingang` | Persönlicher Eingang (ab EDITOR): geteilte oder hochgeladene Dateien zuordnen oder verwerfen (Abschnitt 9a) |
| `/konto` | Eigenes Konto: zweiten Faktor einrichten und abschalten (über das Nutzer-Menü) |
| `/datenschutz`, `/nutzungsbedingungen`, `/impressum` | Öffentlich, ohne Anmeldung (Abschnitt 9b) |
| `/einladung/[token]` | Einladungslink für Mieter: zeigt die Adresse, nimmt das neue Passwort entgegen (ohne Anmeldung, begrenzt) |
| `/anmelden/zweiter-faktor` | Code aus der App oder Wiederherstellungscode |
| `/mein` (Mieter) | Eigenes Layout mit kleiner Navigation (Übersicht, Konto, Hilfe). Auswahl, wenn mehrere Mietverhältnisse; `/mein/[mv]` mit Reitern Übersicht, Dokumente, Abrechnungen, Ansprechpartner, Übergaben; `/mein/[mv]/uebergaben/[id]` (abgeschlossene Protokolle, Dateien über `/api/mein/uebergaben/…`, „PDF öffnen“ über die freigegebenen Dokumente); `/mein/[mv]/abrechnungen/[id]`; `/mein/konto` (Passwort, zweiter Faktor); `/mein/hilfe`. Dateien über `/api/mein/dokumente/[id]/datei`. Nie: Notizen, Kaufdaten, ausgelesener Text, KI-Felder, andere Mietverhältnisse, AuditLog |

### PDF-Grundlage (`src/server/pdf/`, ab 0.2.17)

Serverseitig mit pdfkit 0.21 (reines JavaScript, Node-Build; in `serverExternalPackages`, lädt keine Standardschrift, weil die Schrift als Daten übergeben wird). `PdfSatz` (`satz.ts`) setzt A4 mit festen Rändern und liefert wiederverwendbare Bausteine: `titel`, `ueberschrift` (mit Platz für die folgenden Zeilen, nie allein am Seitenende), `absatz` (Blocksatz, optional Randmarke wie „(1)“), `liste`, `tabelle` (Zeilen ungeteilt, Kopf je Seite wiederholt, optional ohne Rahmen und eingerückt), `hinweisKasten`, `bild` (PNG/JPEG, verkleinert), `bilderReihe` (mehrere Bilder nebeneinander, Seitenverhältnis und EXIF-Drehung beachtet, Zeilen ungeteilt, Platzhalter für nicht lesbare Bilder; Höhe vorab über `bilderReiheHoehe`), `unterschriften` (Felder mit Linie, Rolle und Name, optional gezeichnete Unterschrift als Bild; Block bleibt zusammen), `beginneAbschnitt` (eigene Kopfzeile, mit oder ohne Seitenzählung), `alsBuffer` (Kopf- und Fußzeilen mit „Seite x von y“ über die gezählten Seiten). Metadaten: Titel, Thema, Stichwörter, Sprache `de-DE`. Schrift: Inter Regular und SemiBold als statische TTF in `schriften/` (aus der variablen Schrift der App abgeleitet, OFL); das Image nimmt sie über `outputFileTracingIncludes` mit. Texte werden als Text gesetzt, nie als Markup. Tests lesen den Text mit `unpdf` (`test-hilfe.ts`). Der Mietvertrag (`src/server/mietvertrag/pdf.ts`) und das Übergabeprotokoll (`src/server/uebergabe/pdf.ts`) nutzen die Bausteine.

## 7. KI-Auswertung („Abrechnung an die KI senden“)

- Auslöser: Knopf an Dokument oder Abrechnung, oder `POST /api/v1/dokumente/{id}/ki-auswertung` (Schreib-Key). Legt einen Job an; der Worker schickt das Dokument an den wirksamen KI-Endpunkt mit strukturiertem Ergebnis.
- Ergebnis: Art, Dokumentart (Rolle), Titel, Jahr, Zeitraum, Absender, Gesamtbetrag, umlagefähig / nicht umlagefähig, Vorauszahlungen, Ergebnis, Messdienst, CO2-Kosten gesamt, CO2-Anteil Vermieter in % und €, Einzelposten, Hinweise, Zusammenfassung. Die Felder ab 0.2.9 sind im Zod-Schema optional (ältere Ergebnisse bleiben lesbar); das JSON-Schema bleibt strikt (alle Felder Pflicht, für Anthropic und OpenAI-kompatibel gleich). Wird am Dokument gespeichert (mit `kiAuswerter` = „Name (Modell)“, bei Fehlschlag `kiFehler`) und als **Vorschlag** für die Abrechnung angezeigt; übernommen wird erst nach Bestätigung.
- Je Dokument ein Vorschlag (ab 0.2.9): „Übernehmen“ wirkt je Dokument und setzt nur die Kopf-Felder seiner Rolle (gesetzte Rolle, sonst die erkannte; ältere Ergebnisse mit Art wie Hausgeldabrechnung): Hausgeldabrechnung → Zeitraum, Summen (nur ohne Posten), Vorauszahlungen (nur an `HAUSGELD`-Abrechnungen); Heizkostenabrechnung → Messdienst, CO2-Felder; sonst nichts. Seine Posten ersetzen nur die Posten mit derselben Herkunft (Rückfrage, wenn es welche gibt); Posten anderer Dokumente und von Hand bleiben. Danach Summen aus allen Posten und Ergebnis neu. Die Vorschau zeigt die geänderten Felder (vorher → nachher) und Posten; Rechnung und Speichern nutzen dieselbe reine Funktion (`src/server/ki/uebernahme.ts`). Die erkannte Rolle wird nur vorgeschlagen und auf Wunsch (`rolleSetzen`) gesetzt.
- Vorlage: `backend/src/services/documentParser.ts` im alten Stand (Git-Verlauf, Commit `806c1d1`).
- Das Modell bekommt keine Werkzeuge. Antworten sind Daten und werden immer mit dem Zod-Schema geprüft.

**KI-Endpunkte (ab 0.2.6, Agent nach Vorgabe des Eigentümers):**

- Modell `KiEndpunkt`: `name`, `art` `ANTHROPIC` | `OPENAI_KOMPATIBEL`, `basisUrl?` (Pflicht bei `OPENAI_KOMPATIBEL`), `modell`, `apiKeyVerschluesselt?` (secret-box, eigener Zweck), `kannDateien` (bei `ANTHROPIC` immer wahr), `aktiv` (höchstens einer: Teil-Eindeutigkeit `WHERE aktiv`), `letzterTestAm?`, `letzterTestOk?`, `letzterTestMeldung?`.
- Verwaltung nur ADMIN über die Web-Sitzung (Einstellungen › KI), nie über API-Keys, REST oder MCP. Der Key wird nie wieder ausgegeben (nur „hinterlegt“ bzw. letzte 4 Zeichen), steht nicht im AuditLog; beim Ändern bleibt er bei leerem Feld erhalten – außer Art oder Ursprung der Adresse ändern sich, dann muss er neu eingegeben werden.
- `wirksamerEndpunkt()` (`src/server/ki/wirksam.ts`) ist die einzige Stelle, die bestimmt, was gilt: aktiver Endpunkt; ist kein Endpunkt angelegt, Rückfall `ANTHROPIC_API_KEY`/`ANTHROPIC_MODEL` (Standard `claude-opus-5-5`); sonst „keine KI“ (angelegt, aber keiner aktiv → kein Rückfall).
- `basisUrl`: nur http/https, ohne Zugangsdaten, ohne Abfrage- und Fragmentteil. **Adressen im eigenen Netz und `localhost` sind erlaubt** (bewusste Ausnahme vom SSRF-Schutz, weil nur Administratoren sie setzen). Keine Weiterleitungen, Zeitlimit 5 min (Verbindungstest 15 s), Antwort höchstens 2 MB.
- `OPENAI_KOMPATIBEL`: `POST {basisUrl}/chat/completions` per `fetch`, `response_format` `json_schema` (strict); bei 400 zweiter Versuch mit `json_object` und dem Schema in der Anweisung. Inhalt: PDF mit Text → Text; Bild bzw. PDF ohne Text → als Bild- bzw. Dateiteil nur mit `kannDateien`, sonst endet der Job sofort mit Meldung. Text höchstens 200 000 Zeichen.
- Fehler: Netz, Zeitlimit, 408, 429, 5xx → Job zurückstellen, ohne einen Versuch zu verbrauchen (`ZurueckstellenFehler`, Wartezeit wachsend 30 s bis 30 min, höchstens 24 h ab Anlegen des Jobs, dann FEHLER). 3xx, 401, 403, 404, 400 (nach dem zweiten Versuch) → sofort endgültig. Fehlermeldungen der Gegenstelle werden gekürzt und Keys darin verdeckt.

## 8. Gmail

- Eigene Zustimmung getrennt von der Anmeldung: Einstellungen → „Gmail verbinden“ (Scope `gmail.readonly`, eigener OAuth-Ablauf, Refresh-Token verschlüsselt über `secret-box`).
- Abruf als Job (alle 15 Minuten und auf Knopfdruck): nur Mails, deren Absender oder Empfänger auf eine `EmailRegel` oder die E-Mail einer Hausverwaltung oder eines Mieters passt (Gmail-Suche `from:… OR to:…`). Andere Mails werden nie gelesen oder gespeichert.
- Der Abruf berücksichtigt auch die E-Mail-Adressen der Kontakte (am Wohnobjekt bzw. am Mietverhältnis); Zuordnung dann an deren Ort.
- Gespeichert: Kopfzeilen, Klartext, Anhänge als Dokumente (Kategorie `KORRESPONDENZ`). Zuordnung nach Regel, sonst „nicht zugeordnet“.
- Feste Ziele: nur `oauth2.googleapis.com` und `gmail.googleapis.com`. Kein Senden, kein Ändern im Postfach.

**Umsetzung (ab 0.2.8, Agent nach Vorgabe des Eigentümers):**

- Verbinden nur ADMIN über die Web-Sitzung: `POST /api/gmail/verbinden` (nur vom eigenen Ursprung) setzt ein kurzlebiges `HttpOnly`-Cookie (10 min, Pfad `/api/gmail/callback`, mit `secret-box` verschlüsselt: `state`, PKCE-Verifier, Nutzer) und leitet zu `accounts.google.com` (Scope `https://www.googleapis.com/auth/gmail.readonly`, `access_type=offline`, `prompt=consent`, PKCE S256). `GET /api/gmail/callback` prüft Sitzung (ADMIN), Cookie, Nutzer und `state`, löscht das Cookie immer, tauscht den Code, liest die Adresse über `users/me/profile` und speichert das Refresh-Token verschlüsselt (Zweck `gmail-refresh-token`). Client-Id/-Secret: `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET`; fehlen sie, zeigt der Abschnitt einen Hinweis. Je Person eine Verbindung.
- Trennen: Token bei Google widerrufen (Fehler nur melden), Verbindung löschen; E-Mails und Dokumente bleiben. Tokens gehen nie an den Browser, ins Log oder ins AuditLog; Fehlertexte von Google werden gekürzt und Tokens darin verdeckt.
- Feste Ziele zusätzlich `accounts.google.com` (nur Weiterleitung des Browsers). Für Tests lenken `GMAIL_TEST_OAUTH_BASIS` und `GMAIL_TEST_API_BASIS` um – nur wenn `NODE_ENV` nicht `production` ist und der Datenbankname auf `_dev`, `_test` oder `_e2e` endet (`src/server/gmail/ziele.ts`). Keine Weiterleitungen, Zeitlimit 60 s, Größenlimits.
- Abruf (Job `gmail-abruf`, Worker plant je Verbindung alle 15 Minuten, „Jetzt abrufen“; Job-Dedup und Sperre `abrufLaeuftBis`, nie zwei gleichzeitig): Adressen aus Hausverwaltungen, Kontakten, Mietern und Regel-Mustern (ohne eigene Adresse); ohne Adressen kein Abruf. Suche `(from:"a" OR to:"a" OR cc:"a") …` in Teilen bis 1500 Zeichen; Adressen mit Zeichen, die die Suche verändern könnten, fallen weg. Zeitraum: neue Adressen ab Importbeginn (3, 12, 36 Monate oder alles), bekannte ab dem letzten vollständigen Lauf minus 2 Tage. Höchstens 100 neue Nachrichten und 20 Seiten je Suche und Lauf; der Rest folgt (Dubletten über `gmailId`). Gespeichert wird nur, was tatsächlich eine hinterlegte Adresse enthält.
- Je Nachricht (`format=full`): Von, An, Cc, Betreff (RFC 2047), Datum, Message-Id, Klartext (sonst HTML zu Text entkernt; HTML wird nie gespeichert), Anhänge über denselben Weg wie Uploads (Prüfung am Inhalt, höchstens 25 MB) als `Dokument` (`KORRESPONDENZ`, `emailId`, Ort wie die E-Mail, sonst nur an der E-Mail). Übersprungene Anhänge mit Name und Grund an der E-Mail; eingebettete Bilder ohne Vermerk.
- Fehler: nicht erreichbar, 408, 429, 5xx → Job zurückstellen; `invalid_grant` bzw. 401 → `neuVerbindenNoetig`, kein weiterer Abruf bis zum neuen Verbinden; übrige Ablehnungen → Job endgültig gescheitert, Meldung an der Verbindung.
- Zuordnung (`src/server/gmail/zuordnung.ts`): 1. Regel mit Adresse, 2. Regel mit Domain, 3. Mieter → Mietverhältnis (am Tag der Mail laufend, sonst das mit dem spätesten Beginn), 4. Kontakt → dessen Ort (mit `kontaktId`), 5. Hausverwaltung (bei genau einem Wohnobjekt auch dieses). Maßgeblich bei eigenen Mails die Empfänger. Regel mit Hausverwaltung als Ziel wie Stufe 5. Von Hand gesetzte Zuordnung (`zuordnungVonHand`) ändern weder Läufe noch Regeln.
- Dienste `emails`, `email-regeln`, `gmail-verbindung`: Lesen ab VIEWER; von Hand zuordnen und Regeln anlegen ab EDITOR (Anhänge am bisherigen Ort der E-Mail gehen mit); Regel löschen `darfUnterangabeLoeschen`; E-Mail löschen nur ADMIN (mit den nur an ihr hängenden Dokumenten); Verbinden, Trennen, Importzeitraum, Abruf anstoßen nur ADMIN über die Web-Sitzung. REST/MCP nur lesend.
- Oberfläche: `/postfach` (Filter, seitenweise), `/postfach/[id]` (Text als reiner Text, nichts wird nachgeladen), `/postfach/regeln`; „E-Mails“ an Wohnobjekt, Wohnung (direkt und ihre Mietverhältnisse) und Mietverhältnis; Karte auf der Übersicht; Einstellungen › Gmail mit Zustand, letztem Abruf, Fehlern, Importzeitraum und den Adressen, nach denen gesucht wird.

## 9. API-Keys, REST, MCP

- Key-Format `immo_<zufall>`; gespeichert nur Hash und Präfix; einmalig sichtbar. Übergabe als `Authorization: Bearer`.
- REST `/api/v1`: `GET` Listen und Einzelobjekte für `wohnobjekte`, `wohnungen`, `mietverhaeltnisse`, `kontakte` (Liste nur je Ort), `abrechnungen`, `dokumente` (mit `/datei`), `emails`, `suche`, `darlehen`, `grundsteuer`, `buchungen` (Liste mit Filtern, Buchungen mit Seite und Summen), `aufgaben` (Filter Status, Priorität, Ort, fällig; mit Seite), `vertraege` (Filter Kategorie, Ort, handeln; mit Seite und Summe der Jahreskosten), `zaehler` (Filter wohnung/wohnobjekt), `zaehlerstaende` (Filter zaehler), `uebergabeprotokolle` (Filter mietverhaeltnis, nur lesen, ohne Bilddaten); `POST`/`PATCH` für Stammdaten, Finanzen, Aufgaben, Verträge, Zähler, Zählerstände und Abrechnungen mit Schreib-Key (`PATCH` verlangt `base_version`); `POST dokumente` (Upload), `POST dokumente/{id}/ki-auswertung`. Kein `DELETE`.
- MCP-Werkzeuge: `uebersicht`, `liste_*`, `get_*`, `suche` (lesen); `create_*`, `update_*` (nur wenn Schreib-Key; mit `base_version`; Statuswechsel einer Aufgabe über `update_aufgabe`). Kein Löschen, keine Verwaltung, keine KI-Auswertung. Browser-Anfragen mit `Origin` ungleich dem eigenen Ursprung aus `AUTH_URL` (auch `null`) werden mit 403 abgelehnt (`src/server/herkunft.ts`), ohne `Origin` entscheidet der Key. Steuer-Report und CSV nie über Keys (nur Web-Sitzung ab VIEWER). Gespeicherte Texte in Daten-Markierungen mit zufälliger Kennung.
**Suche und Schnittstellen 2 (0.2.13, Agent nach Vorgabe des Eigentümers):**

- Suche: Dienst `suche` (Lesen ab VIEWER, Mieter abgelehnt). Quellen als Liste in `src/server/suche/quellen.ts` (Name, Bezeichnung, Abfrage; eine weitere Quelle ist ein Eintrag): Dokumente (Titel, Dateiname, Notiz, ausgelesener Text), E-Mails (Betreff, Absender, Text), Mieter (Name, E-Mail), Kontakte (Name, Firma, E-Mail), Wohnobjekte (Name, Anschrift), Wohnungen (Bezeichnung, Lage), Hausverwaltungen (Name), Abrechnungen (Art, Jahr, Posten-Bezeichnungen), Buchungen (Beschreibung), Aufgaben (Titel, Beschreibung, Kategorie; erledigte nach den offenen) und Verträge (Name, Anbieter, Vertragsnummer, Notiz; ab 0.2.15, `src/server/suche/quellen-vorgaenge.ts`). Nie: Nutzer, Keys, Tokens, Hashes, KI-Endpunkte.
- Abfrage: `websearch_to_tsquery('german', q)` (verträgt jede Eingabe), `q` 2–200 Zeichen. Dokumente und E-Mails über GIN-Indizes; kleine Tabellen über Volltext oder jedes Wort als Teilwort (`ILIKE`, Präfix des letzten Worts). Rang `ts_rank` (bei Stammdaten +1, wenn der Titel mit der Eingabe beginnt), dann Datum; je Quelle begrenzt (5, mit Quelle 25, höchstens 50) mit „mehr“. Ort-Filter: Wohnobjekt umfasst Wohnungen, Mietverhältnisse und Abrechnungen; Wohnung ihre Mietverhältnisse und Abrechnungen; Mietverhältnis seine Abrechnungen.
- Index (Agent): Ausdrucks-Index statt gespeicherter `tsvector`-Spalte – Tabellen unverändert, Prisma schreibt wie bisher, `prisma migrate dev` meldet keine Abweichung. Der Ausdruck steht wörtlich in der Migration `suche` und in `src/server/suche/volltext.ts` (ein Test prüft per `EXPLAIN`, dass der Index genutzt wird). Text geht höchstens mit 300 000 Zeichen ein (Grenze 1 MB je `tsvector`; ein Fehler im Ausdruck würde das Speichern verhindern).
- Auszug: `ts_headline` mit Markierungszeichen aus dem privaten Unicode-Bereich (vorher aus dem Text entfernt), zerlegt in Abschnitte `{ text, treffer }`; die Oberfläche rendert sie als Text mit `<mark>`, nie HTML aus der Datenbank.
- REST/MCP: Arten `dokumente` (Upload per REST als `multipart/form-data`, Grenze per `Content-Length` und beim Lesen, `413`; über MCP seit 0.2.22, siehe „MCP-Upload“; Datei und `ki-auswertung` als Unterpfade nur REST; `ki-auswertung` `202`, ohne KI `409`) und `abrechnungen` (Posten per Id, Status über `PATCH`, `ki-vorschlaege` lesen; Übernehmen nur Web). Unterpfade über `[art]/[id]/[unterpfad]`, Optionen beim Einzelabruf (`holeOptionen`, z. B. Text mit Zeichen-Offset). Dienst-Ergänzung `listeDokumenteGefiltert`.

**MCP-Upload (0.2.22, Agent nach Vorgabe des Eigentümers; hebt „kein Datei-Upload über MCP“ auf; Muster Digital Brain `request_file_upload`):** Ein KI-Assistent lädt Dokumente hoch, liest sie und ordnet sie selbst zu.

- Werkzeuge nur mit Schreib-Key (sonst nicht in `tools/list`; die Dienste prüfen trotzdem): `upload_dokument` (genau eins von `text` oder `base64`, höchstens 1 MB dekodiert; MCP-Rumpf für Schreib-Keys 1,5 MB), `anfordern_dokument_upload` (einmalige Upload-Adresse, die Bytes gehen nicht durch das Modell), `liste_eingang`, `get_eingang` (Text abschnittsweise), `ordne_eingang_zu`. Art `eingang` in `arten.ts` mit `nurSchreiben`; REST `GET/POST /api/v1/eingang`, `GET /api/v1/eingang/{id}`, `POST /api/v1/eingang/{id}/zuordnen`. Ziel bei Upload und Zuordnen: genau einer von Wohnobjekt, Wohnung, Mietverhältnis, Abrechnung mit Titel, Kategorie, Datum, Notiz, Rolle – über `legeDokumentAn`/`ordneEingangZu`, gleiche Prüfungen, AuditLog Kanal KEY mit Präfix (`via` vermerkt); ohne Ziel in den Eingang der Person, der der Key gehört (50 Einträge, 30 Tage). Keine Freigabe für Mieter über diese Wege (seit 0.2.23 auch nicht über `update_dokument`, siehe Abschnitt 5). Kein Laden fremder Adressen (`url`, Abflusskanal/SSRF), keine KI-Auswertung, kein Löschen/Verwerfen über MCP.
- Upload-Adresse (Dienst `upload-adressen`, Tabelle `UploadAdresse`, Migration `mcp_upload`): Token 32 Zufallsbytes (base64url), gespeichert nur SHA-256; 10 Minuten, genau einmal (bedingtes UPDATE „unbenutzt und nicht abgelaufen“), gebunden an Key, Person, Dateiname und das beim Anfordern geprüfte Ziel; höchstens 10 offene je Person; Abgelaufene räumt der nächste Aufruf weg. Route `PUT /api/mcp/upload/[token]` (`src/server/schnittstellen/upload-route.ts`): ohne Sitzung und Bearer, fremder `Origin` 403, keine CORS-Antwort, `Content-Length` > 25 MB → 413 ohne Verbrauch, beim Lesen erzwungen; unbekannt/abgelaufen/benutzt/Key ungültig → dieselbe 404; 30 Anfragen je Minute und 20 Fehlversuche je 10 Minuten je Absender. Beim Einlösen Akteur neu aus dem Key (`akteurAusApiKeyId`), dann `legeHochgeladeneDateiAb` (Typ per Signatur, Positivliste, passend zur Endung).
- Eingang-Text: beim Abruf mit `leseTextAus` (derselbe Auszug wie im Job „Text auslesen“), nicht gespeichert – Einträge sind kurzlebig, nach dem Zuordnen liest der Job den Text des Dokuments ohnehin aus; so keine Schemaänderung am Eingang und kein zusätzlicher Job.

## 9a. App-Installation und Eingang (Paket „App-Installation“, 0.2.11)

- Installierbar: `src/app/manifest.ts` (Name, Kurzname, `standalone`, Start `/`, Icons 192/512 und „maskable“ unter `public/icons/`, Apple-Icon `src/app/apple-icon.png`), `theme-color` hell/dunkel im Root-Layout. Mieter installieren ebenso; Start `/` leitet sie nach `/mein`.
- Knopf „Als App installieren“ (0.2.20): `SwRegistrierung` merkt `beforeinstallprompt` (`window.__immoInstallAngebot`, `src/components/pwa/install-zustand.ts`). Zustand als reine Funktion (`src/lib/pwa/installation.ts`): installiert (`display-mode: standalone`) → Hinweis; Angebot → Knopf öffnet den Dialog des Browsers; ohne HTTPS → Hinweis; iPhone/iPad → „Teilen → Zum Home-Bildschirm“; Firefox am Computer → nicht möglich; sonst Browser-Menü. Knopf in Einstellungen › App, Mieter-Konto und Hilfe; dezenter Hinweis auf der Übersicht und unter `/mein/[mv]` nur bei Angebot oder iOS, „Ausblenden“ im `localStorage` (`immo-installieren-hinweis`).
- Service Worker `/sw.js` (Route, `Cache-Control: no-cache`, `Service-Worker-Allowed: /`), angemeldet nur in `production`. Regel als reine Funktion (`src/lib/pwa/service-worker.ts`, wörtlich im Worker): zwischengespeichert nur `/_next/static/`, `/icons/`, `/offline.html`; Navigation immer ans Netz, ohne Netz `public/offline.html`; `/api/`, Nicht-GET und Range nie angefasst. Cache-Name je Version und Build (`APP_BUILD_ID`), alte Caches beim Aktivieren gelöscht. Keine Offline-Daten, kein Push, keine Hintergrund-Synchronisation.
- Teilen-Ziel (`share_target`, nur Android/Chromium): `POST /api/teilen` (multipart, Felder `dateien`, `title`, `text`) → Eingang → 303 auf `/eingang?status=…`. Derselbe Weg dient dem Knopf „Dateien in den Eingang legen“. Nur mit vollständiger Web-Sitzung ab EDITOR; ohne Sitzung `/anmelden?fehler=teilen-abgemeldet` (Geteiltes verloren), Mieter/Betrachter Hinweisseite 403. Schutz gegen fremde Seiten (Agent): Sitzungs-Cookie `SameSite=Lax` (fremde POSTs kommen ohne Cookie an, wie in der Vorlage), zusätzlich `Sec-Fetch-Site` nur `none`/`same-origin`, ohne diesen Kopf muss ein vorhandener `Origin` gleich `AUTH_URL` sein (`src/server/teilen/schutz.ts`). Der Handler legt nur Einträge im eigenen Eingang ab. Grenzen: 60 MB je Formular (beim Lesen erzwungen), 10 Dateien, Typ/Größe wie beim Upload, 50 offene Einträge je Nutzer.
- Dienst `eingang`: nur ab EDITOR; seit 0.2.22 Ablegen, Lesen (`holeEingang` mit Text) und Zuordnen auch mit Schreib-Key, Verwerfen und die Datei selbst nur über die Web-Sitzung; nur eigene Einträge (fremd → 404). Zuordnen legt über den Dokument-Dienst (`erzeugeDokument`) ein Dokument an und löscht den Eintrag in derselben Transaktion (Job „Text auslesen“ wie beim Upload). Verwerfen und Zuordnen ins AuditLog (`eingang-zuordnen`, `eingang-verwerfen`, beim Ablegen `eingang-ablegen`). Job `eingang-aufraeumen` (Worker plant täglich) entfernt Einträge älter als 30 Tage und schreibt dann einen AuditLog-Eintrag mit Kanal SYSTEM (Anzahl, ohne Dateinamen). Datei in der Ablage erst weg, wenn weder `Dokument` noch `EingangsDatei` auf den Hash verweist (`raeumeDateiAuf`).
- Oberfläche `/eingang`: Liste mit Vorschau (`/api/eingang/[id]/datei`), Zuordnen-Dialog, Verwerfen, Hochladen. Navigation „Eingang“ mit Zähler hinter „Postfach“, nur ab EDITOR und nur mit Einträgen oder auf der Seite selbst.
- Mieterzugang (Entscheidung des Eigentümers vom 18.12.2026): Im Dialog „Passwort zurücksetzen“ eines Mieters mit aktivem zweiten Faktor kann ein ADMIN „zweiten Faktor entfernen“ wählen. In einer Transaktion: TOTP-Geheimnis und Wiederherstellungscodes löschen, alle Sitzungen beenden, neuer Link; AuditLog `zweiter-faktor-entfernen` ohne Geheimnisse. Nur Konten mit Rolle `MIETER`.

## 9b. Rechtliches (Paket „Rechtliches“, 0.2.21)

- Öffentliche Seiten `/datenschutz`, `/nutzungsbedingungen`, `/impressum` (Route-Gruppe `src/app/(rechtliches)/`, Layout `src/components/rechtliches/rechts-seite.tsx`): ohne Sitzung (`RECHTLICHE_PFADE` in `brauchtAnmeldung`, `src/lib/kopfzeilen.ts`, genau diese Pfade), normale Seiten-CSP, `noindex` (dazu `robots.txt` „Disallow: /“). Verlinkt (`RechtlicheLinks`) auf `/anmelden`, `/anmelden/zweiter-faktor`, `/einladung/[token]`, unten in der Seitenleiste, im Mieter-Rahmen und von den Rechtsseiten untereinander; zurück über `/anmelden` (Angemeldete landen in der App bzw. unter `/mein`).
- Texte als reine Funktionen des Kontexts (Muster Digital Brain): `src/lib/rechtliches/` (`kontext.ts` mit `RECHTLICHES_FASSUNG` „Datum, Fassung n“, `datenschutz.ts`, `nutzungsbedingungen.ts`, `impressum.ts`). Kontext (`src/server/rechtliches.ts`): Betreiber, Anmeldewege (`aktiveAnbieter`), Gmail `verbunden` | `getrennt` (Verbindung fehlt, aber E-Mails gespeichert) | keiner, KI `fremd` | `lokal` | keine aus `wirksamerEndpunkt()` (Anthropic und Umgebung fremd; OpenAI-kompatibel nach Host: localhost, private/link-lokale IPs, Namen ohne Punkt, `.local`/`.lan`/`.internal`/`.home.arpa` = lokal, sonst fremd; `src/lib/rechtliches/ki-art.ts`). Namen, Modelle und Adressen der Endpunkte werden nie veröffentlicht.
- Betreiber = `Vermieterangaben` ohne Wohnobjekt; veröffentlicht nur Name, Anschrift, vertreten durch, E-Mail, Telefon. Keine Schemaänderung (E-Mail und Telefon gab es schon). Gelesen über `oeffentlicheAngaben()` (`src/server/dienste/rechtliches.ts`) – bewusst ohne Akteur, nur lesend, nur die veröffentlichten Felder; begründete Ausnahme im Rechte-Test. Ohne Angaben neutrale Formulierung („der Betreiber dieser Installation“), im Impressum der Hinweis „Die Angaben zum Betreiber wurden noch nicht hinterlegt“; Administratoren sehen unter Einstellungen › Vermieter, wenn Angaben oder E-Mail fehlen. Die Angaben stehen nie im Repository oder in Umgebungsvariablen; das AuditLog der Vermieter-Angaben enthält wie bisher Name, Wohnobjekt und „Bankverbindung hinterlegt/keine“, nicht Anschrift, E-Mail oder Telefon.
- Kein Cookie-Banner: nur technisch notwendige Cookies (Sitzung, Cookies des Anmeldeablaufs von Auth.js, `immo-gmail-oauth` 10 min); `localStorage` nur `thema` und `immo-installieren-hinweis`; der Service Worker speichert nur Build-Dateien, Icons und die Offline-Seite.
- Regel: Verarbeitet ein Paket neue Daten oder kommt ein Empfänger dazu, werden die Texte im selben Commit angepasst und die Fassung erhöht (AGENTS.md). Keine Rechtsberatung.

## 10. Pakete

| # | Paket | Inhalt |
|---|---|---|
| 0 | Fundament | Altbestand entfernen, Gerüst, vollständiges Prisma-Schema, Anmeldung, Rechte, AuditLog, Oberflächen-Rahmen und Bausteine, Health, Docker |
| 1 | Stammdaten | Hausverwaltung, Wohnobjekt, Wohnung, Mietverhältnis, Mieter: Dienste und Seiten |
| 2 | Dokumente und Abrechnungen | Upload, Ablage, Textauszug, Abrechnungen mit Posten, Worker, KI-Auswertung |
| 3 | Schnittstellen | API-Keys, REST, MCP |
| 4 | Gmail | Verbindung, Abruf, Regeln, Postfach |
| 5 | Abschluss | Übersicht, Suche, Hilfe, Einstellungen (Nutzer, AuditLog), Docker-Bau |
| – | Finanzen (0.2.10) | Darlehen, Grundsteuer, Buchungen je Wohnung oder Wohnobjekt; Steuer-Report je Jahr mit CSV (Entscheidung des Eigentümers vom 18.12.2026) |
| – | Abschluss (0.2.14) | Docker-Betrieb geprüft (schlanker Worker, Pflichtvariablen in Compose), Gesamtdurchgang Oberfläche, AuditLog-Kanal SYSTEM und Links, letzte Anmeldung, Herkunftsprüfung MCP über `AUTH_URL`, CI mit Postgres |
| – | Aufgaben und Verträge (0.2.12) | Aufgaben (Altbestand „Tickets“) und Verträge je Wohnobjekt oder Wohnung, Karten auf der Übersicht, Aufgabe aus E-Mail; Grundsteuer als Vorschlag in der Nebenkostenabrechnung (Entscheidung des Eigentümers vom 18.12.2026) |
| – | Zähler und Übergabeprotokoll (0.2.16) | Zähler je Wohnung bzw. am Wohnobjekt mit Ständen und Verbrauch; Übergabeprotokoll bei Ein- und Auszug am Handy mit Fotos und Unterschriften, abgeschlossen unveränderlich, Druckansicht, Mieter-Sicht; REST/MCP Zähler und Stände, Protokolle nur lesend (Entwurf des Eigentümers vom 19.12.2026) |
| – | Betrieb (0.2.15) | Betrieb wie beim Digital Brain (Entscheidung des Eigentümers vom 19.12.2026): ein Image auf ghcr.io, Portainer-Git-Stack auf Branch `deploy`, Dienst `backup` mit Dump vor Migrationen, Anleitung `docs/betrieb/`; Docker Hub entfällt |
| – | Mietvertrag erstellen (0.2.17) | Wohnraummietvertrag als PDF am Mietverhältnis aus eigenem Mustertext der App (Entscheidung des Eigentümers vom 19.12.2026), Vermieter-Angaben in den Einstellungen, PDF-Grundlage `src/server/pdf/` |
| – | Protokoll als PDF (0.2.18) | Abgeschlossenes Übergabeprotokoll als PDF-Dokument am Mietverhältnis (für Mieter freigegeben), „PDF erzeugen“ für ältere Protokolle |
| – | Listen (0.2.23) | Seiten `/wohnungen` (alle Wohnungen mit aktuellem Mieter) und `/mieter` (eine Zeile je Mietverhältnis, aktuell/früher/künftig), sortier- und filterbar über Suchparameter; Freigabe für Mieter nur noch durch Menschen in der Web-Oberfläche (Wünsche des Eigentümers) |

Nicht im ersten Umfang (stand im Altbestand, vom Eigentümer nicht genannt): Export/Import, Zweisprachigkeit. Darlehen, Grundsteuer, Buchungen und Steuer-Report kamen mit dem Paket „Finanzen“ dazu, Tickets (als Aufgaben) und Verträge mit dem Paket „Aufgaben und Verträge“.
