# AGENTS.md – Immobilienverwaltung

Ergänzt die übergreifenden Vorgaben im Brain (Spaßprojekte › Allgemeine Vorgaben › „AGENTS.md“). Dort stehen die Regeln zu Anmeldung, MCP, Sicherheit, Arbeitsweise und Sub-Agenten; hier steht nur, was für dieses Projekt gilt.

Entwurf und Datenmodell: [docs/entwurf.md](docs/entwurf.md). Vor jeder Arbeit lesen, aber nur die Abschnitte, die das Paket betreffen.

## Befehle

| Zweck | Befehl |
|---|---|
| Entwicklungs-Datenbank starten | `docker compose -f docker-compose.dev.yml up -d` (Postgres standardmäßig auf Port 5433; lokal über `IMMO_PG_PORT` in `.env` änderbar) |
| Abhängigkeiten | `npm ci` (nur wenn sich `package-lock.json` geändert hat) |
| Schema anwenden | `npx prisma migrate dev` |
| Entwicklung | `npm run dev` (Web) und `npm run worker` (Hintergrund) |
| Typprüfung | `npm run typecheck` |
| Lint | `npm run lint` |
| Unit-Tests | `npm test` (einzelne Datei: `npx vitest run pfad`; nur ohne Datenbank: `--project logik`). Läuft parallel; Datenbank-Tests heißen `*.db.test.ts` und bekommen je Arbeiter eine Kopie `<name>_w<n>_test` der Datenbank aus `DATABASE_URL_TEST` (Name auf `_test`, migriert, keine offene Verbindung; Benutzer mit `CREATEDB`). Anlegen und Löschen automatisch (`src/server/testdatenbank/`); ohne `DATABASE_URL_TEST` übersprungen |
| Browser-Durchlauf | `npm run test:browser` (Playwright, `e2e/`; alle Gruppen gleichzeitig, je Gruppe eigene Datenbank `<stamm>_lauf_<gruppe>_dev` und eigener Entwicklungsserver; einzeln `-- <gruppe>` oder `-- --schritt "<Teil des Titels>"`; Datenbank-Benutzer mit `CREATEDB`; einmalig `npx playwright install chromium firefox webkit`; alle Gruppen in Chromium, die Gruppe `browser` auch in Firefox und WebKit) |
| Test-Mieter (Entwicklung) | `node node_modules/tsx/dist/cli.mjs scripts/test-mieter.ts <email> <passwort>` (legt Mieter mit Zugang an oder setzt das Passwort zurück; nur mit der Schranke der Test-Anmeldung) |
| Build | `npm run build` (Worker fürs Image gebündelt: `npm run build:worker` → `dist/worker.mjs`) |
| Beispieldaten | `npm run beispieldaten` (nur in eine Datenbank auf `_dev`; mehrfach aufrufbar, legt nichts doppelt an; Mieterin `erika.mustermann@example.com` / `Erika wohnt gern im Lindenhof`) |
| Funktionsdoku (PDF für Außenstehende) | `npm run doku` (Beispieldaten, Bilder über einen eigenen Entwicklungsserver auf dem Port der `.env` – vorher `npm run dev` beenden –, PDF nach `doku/`, ignoriert); nur neu setzen: `npm run doku -- --nur-pdf` |
| Image lokal bauen | `docker buildx build -t immo-local/app:dev .` (ein Image für App und Worker, nie pushen) |
| Produktivstack lokal | `docker compose -f docker-compose.yml -f docker-compose.build.yml --env-file stack.env -p immo-local up -d --build --wait` (eigener `DATA_ROOT`, Vorlage `stack.env.example`) |

Betrieb (Portainer, ghcr.io, Branch `deploy`, Sicherung): [docs/betrieb/](docs/betrieb/README.md). Der Workflow `.github/workflows/images.yml` prüft und baut bei Push auf `main`; `docker-compose.yml` enthält nur fertige Images und kein `build:`.

Pakete über die Skills unter `.claude/skills/` (Ausgabe je Schritt eine Zeile, Details in `.agent-run.log`):

- Einrichten (Worktree, Branch, Datenbanken, `.env`, Port): `node .claude/skills/paket-einrichten/einrichten.mjs <paket>`
- Prüfen (Prisma-Schema, Typprüfung, Lint, Vitest): `node .claude/skills/paket-pruefen/pruefen.mjs [--nur <pfad>]`
- Ansehen (angemeldet, Bilder nach `.agent-bilder/`, je Seite eine Zeile zu CSP-Verstößen und Konsolenfehlern): `node .claude/skills/ansehen/ansehen.mjs / /hilfe [--dunkel] [--streng]`; als Mieter: `node .claude/skills/ansehen/ansehen.mjs /mein /mein/konto --als mieter`
- Abschließen (erst mit `--trocken`): `node .claude/skills/paket-abschliessen/abschliessen.mjs <paket> --trocken`

Herkunft: Die Skills stammen unverändert aus der Skills-Vorlage (Repo „Skills“ im Brain-Topic „Allgemeine Vorgaben“). Projektwerte (Präfix `immo`, Branch `aufbau`, Ports, Prüfschritte, Anmeldung für `ansehen` …) stehen nur in `.claude/skills/projekt.json`, die übernommene Vorlagen-Version in `.claude/skills/VORLAGE_VERSION`. Änderungen an den Skills gehen zuerst in die Vorlage und kommen dann per `node <vorlage>/abgleich.mjs <repo> --uebernehmen` hierher; `node <vorlage>/abgleich.mjs <repo>` zeigt Abweichungen (Exit 1). Hier nur `projekt.json` von Hand ändern.

## Projektregeln

- Sprache: Deutsch in Oberfläche, Doku, Commits. Bezeichner im Code deutsch für Fachbegriffe (`Wohnobjekt`, `Mietverhaeltnis`), englisch für Technik.
- Fachlogik liegt in `src/server/dienste/`. Seiten, Server Actions, REST-Routen und MCP-Werkzeuge rufen nur diese Dienste. Keine Prisma-Aufrufe außerhalb von `src/server/`.
- Jede Dienstfunktion bekommt als erstes Argument einen `Akteur` und prüft über `src/server/access`. Schreibende Funktionen tragen in derselben Transaktion ins AuditLog ein.
- Jede neue Dienstfunktion wird in `src/server/dienste/mieter-rechte.db.test.ts` eingetragen (Mieter müssen abgelehnt werden).
- Migrationen sind rein ergänzend. Eine Migration je Paket.
- Kein `prisma format` über das ganze Schema (es formatiert die Datei um); neue Felder von Hand ausrichten.
- Vor einer Migration an Status- oder Abschluss-Feldern die CHECK-Bedingungen in den bisherigen Migrationen suchen (`CONSTRAINT`); sie stehen nicht im Prisma-Schema.
- Felder, die nur ein Mensch ändern darf (z. B. die Freigabe für Mieter), fehlen in den Feldlisten von REST und MCP; der Dienst lehnt sie für Key-Akteure zusätzlich ab, ein Test deckt beide Wege ab.
- Geldbeträge als ganze Cent (`Int`), nie als Gleitkommazahl. Datumswerte ohne Uhrzeit als `@db.Date`.
- Test-Anmeldung (ohne OAuth) gibt es nur, wenn `NODE_ENV` nicht `production` ist **und** der Datenbankname auf `_dev`, `_test` oder `_e2e` endet.
- Version: `package.json` je Paket in der Patch-Stelle erhöhen; Eintrag in `CHANGELOG.md` und, wenn für Anwender sichtbar, in der Hilfe (`src/app/(app)/hilfe`).
- Hilfe-Texte liegen je Abschnitt in einer eigenen Datei unter `src/app/(app)/hilfe/abschnitte/`; ein Paket fügt eine Datei hinzu und eine Zeile in der Liste. Jeder Abschnitt hat `id`, `gruppe` und `kurz`; die `id` wird nie umbenannt, weil die App auf den Anker verlinkt (`/hilfe#<id>`).
- Oberflächenänderungen: vor dem Commit `npm run test:browser`; ein neuer Hauptweg bekommt einen Schritt in der passenden Gruppe `e2e/<gruppe>.spec.ts`; er läuft allein grün (`--schritt`). Baut er auf einem anderen auf, stehen beide in einer Kette (`test.describe`, seriell).
- Neue Funktionen für Anwender auch in `scripts/funktionsdoku/inhalt.mjs` nachtragen (Funktionsdoku, `npm run doku`).
- Neue Unterseiten der Einstellungen in `EINSTELLUNGS_BEREICHE` (`src/lib/einstellungen/bereiche.ts`) eintragen, mit `nurVerwalten`; jede Seite prüft die Rechte zusätzlich selbst.
- Ursachen von Google-Fehlern nur über das Feld `ursache` der Fehlerklassen (`src/server/gmail/http.ts`) unterscheiden, nie über Meldungstexte; angezeigt werden nur feste Texte.
- Gmail-API-Aufrufe nur gedrosselt über `gmailGet`/`imTakt` mit den Kosten laut Dokumentation (`src/server/gmail/takt.ts`), nie direkt über `anfrage`.
- Neue `overrides` in `package.json` im `CHANGELOG.md` begründen und beim nächsten Update des betroffenen Pakets (z. B. Prisma) prüfen, ob sie entfallen können.
- Steuerliche Kennzeichen an Buchungen (z. B. § 35a) nie an „steuerrelevant“ koppeln: Vermietung und Selbstnutzung bleiben getrennte Angaben.
- Mietvertrags-Vorlage: Eine neue Fassung hält die bestehenden Texte wortgleich (Test), sonst eigener Hinweis im `CHANGELOG.md`. Neue Felder der Angaben nur mit Vorgabe (`prefault`/`catch`), damit alte Entwürfe lesbar bleiben.
- Bilder für PDFs nur über `bildFuerPdf` (`src/server/pdf/bilder.ts`); `sharp` nicht direkt importieren.
- Tests mit festen Anzahlen (z. B. Zahl der Hilfe-Abschnitte in `src/lib/hilfe/gliederung.test.ts`) bei neuen Einträgen anpassen; neue Prüfungen möglichst ohne feste Zahl schreiben.
- Nachgestellte Fremddienste in Tests bilden die Eigenheiten des echten Dienstes nach (lange Ids, Ratenbegrenzung, Outlook-Anhänge mit `cid:`); was nur gegen den Schein-Dienst geprüft ist, steht im Bericht unter „nicht geprüft“.
- Listen über REST und MCP nie still kürzen: `blaettern` in der Arten-Registry, Antwort mit `gesamt`, `weiter` und `hinweis`.
- Mail-Anhänge nie ohne Vermerk an der E-Mail verwerfen; Verweise auf Dokumente im Vermerk vertragen gelöschte Ziele.
- Version und CHANGELOG-Überschrift vergibt der Hauptagent beim Zusammenführen; Sub-Agenten schreiben ihren Eintrag unter `## Unveröffentlicht (<paket>)` und ändern `package.json` nicht.
- Kein Zugriff auf die laufende Installation des Eigentümers (verbundener MCP-Zugang, REST, Datenbank), auch nicht lesend, außer der Eigentümer hat es für den Einzelfall freigegeben.
- Externe Programme (z. B. `tesseract`, `pdftoppm`) nur über einen einspeisbaren Aufrufer starten: `execFile` ohne Shell, Argumentliste, schmale Umgebung, Zeitlimit; Tests mit nachgestellten Programmen.
- Arbeit für den Bestand (Nachläufe) nicht als Massenanlage von Jobs: vormerken und im Worker gestaffelt nachlegen (Muster `planeTexterkennung`).
- Was der Code lädt, steht in `package.json` (auch optionale Abhängigkeiten), nicht nur als Mitbringsel eines anderen Pakets.
- Was an einen KI-Endpunkt geht (Datei, ausgelesener oder erkannter Text), entscheidet nur `planeKiSenden` (`src/lib/ki-grundlage.ts`); neue Dateitypen dort und beim Aufbau der Anfrage (`baueInhalt`/`dateiBlock`) gleich behandeln.
- Dateitypen, die Browser nicht anzeigen (z. B. TIFF), nie inline ausliefern; Anzeige nur über `imBrowserAnzeigbar` (`src/lib/dateitypen.ts`) bzw. die Vorschau-Route.
- Code, der `sharp` nutzt, liegt nicht in Dateien, die der Worker importiert (das Worker-Bündel bleibt ohne `sharp`).
- Lange Freitexte in Listen (Beschreibung, Notiz) nur über `Klapptext` (`src/components/ui/klapptext.tsx`) zeigen, nicht mit eigenem `line-clamp`; nie innerhalb eines Links.
- Eigene Entwicklungsserver in Paketen mit `npm run dev -- -p <PORT aus .env>` starten: `next dev` liest `PORT` aus der `.env` nicht und weicht sonst auf 3000 aus.
- Abrufe vieler Dateien auf einmal (Exporte) schreiben einen Eintrag ins AuditLog (Muster `bereiteBelegExportVor`).
- ZIP-Archive nur über `src/server/zip/zip-strom.ts`; PDFs zusammenfügen nur über `@cantoo/pdf-lib` (Muster `src/server/belege/sammel-pdf.ts`).
- Neue Dateien mit LF anlegen; Skripte, die Text in Dateien ersetzen, müssen CRLF und LF vertragen (im Repo liegt beides).
- Das Jahr eines Eintrags (Buchung, Dokument, Abrechnung) nur über die Funktionen in `src/lib/belege/jahr.ts` bestimmen (je Sicht), nie mit eigener Jahreslogik in Dienst oder Oberfläche.
- Variablen nicht `s` nennen, wenn ein langer Feldname folgt (`s.` + 24 Zeichen hält die Geheimnis-Suche von GitHub für ein Vault-Token); der Wächter-Test `src/lib/geheimnis-fehlalarm.test.ts` prüft das.
- `npm run build` und `pruefen.mjs` nicht gleichzeitig starten: beide erzeugen den Prisma-Client (`EEXIST`).
- Auswertungen je Eigentümer (Steuer-Report, Jahresmappe, künftige) rechnen nur über `auswertungsAnteile` und `centFuer`/`teileCent` (`src/lib/eigentum.ts`), nie mit eigener Anteils- oder Rundungslogik.
- Wem ein Ort gehört, bestimmt nur `src/server/eigentum/wirksam.ts`; Dokumente nennen Vermieter nur über `vermieterDerEinheit`.
- Geheimnisse in Fachtabellen (z. B. die Steuer-ID eines Eigentümers) liegen verschlüsselt über secret-box mit eigenem Zweck, fehlen in Listen, REST/MCP, Suche und AuditLog; ein Test belegt das.
- Wer was sieht, bestimmt nur `src/server/access/sicht.ts`: Dienste filtern und prüfen nur mit dessen Bausteinen, nie mit eigener Bereichslogik. Jede neue Dienstfunktion kommt in `sicht-rechte.db.test.ts` (mit fremden Daten); neue Arten und MCP-Werkzeuge prüft `sicht-schnittstellen.db.test.ts` automatisch.
- Verweise in Antworten (Titel, Namen, Betreff verknüpfter Einträge) nur ausgeben, wenn der Verweis selbst im Bereich der Person liegt.
- Ein `Akteur`-Objekt entsteht je Anfrage neu; Akteure nie über Anfragen hinweg aufheben (der Bereich ist am Objekt zwischengespeichert).
- E-Mail-Adressen an Mieter, Kontakt und Hausverwaltung nur über `markiereEmailHerkunft` (`src/server/gmail/adress-herkunft.ts`) schreiben: Sie bestimmen, welche Post aus Postfächern geholt wird. Bei Hintergrundabläufen immer fragen, wessen Eingaben steuern, was geholt und wohin es gelegt wird.
- Bilder vor jedem Einbetten oder Verarbeiten über `src/server/bildmasse.ts` prüfen (`flaecheErlaubt`); nach einem Fehler nie ungeprüft das Original nehmen, sondern sichtbar vermerken.
- Teure Arbeiten je Anfrage (Exporte, Bildumwandlung) nur über `plaetze` (`src/server/last/plaetze.ts`); Absender für Begrenzungen nur über `absenderAus` (`src/server/absender.ts`).
- Gespeicherte Vermerke und Texte nennen keine Titel anderer Einträge; Titel kommen beim Anzeigen aus dem Verweis.
- Compose-Dienste: `no-new-privileges`, `cap_drop: ALL` mit begründetem `cap_add` (bei `init: true` und Nutzerwechsel auch `KILL`), wo möglich `read_only` mit tmpfs. Ein Dienst bindet nur seinen eigenen Unterordner von `DATA_ROOT` ein, nie einen Unterordner, in den ein anderer Container schreiben kann.
- Images nur mit Tag und Digest, GitHub Actions nur mit Commit-SHA und Versions-Kommentar.
- Endpunkte ohne Anmeldung (Health) geben keine Version und keine Einzelheiten aus.
- Listen und Auswertungen über Wohnobjekte und Einheiten filtern den Status (Bestand, Kaufkandidat, verworfen) nur mit den Bausteinen aus `src/server/access/bestand.ts`; neue Auswertungen kommen in `kandidaten-ausschluss.db.test.ts`.
- Rechenregeln mit Geld stehen als reine Funktionen in Cent und Basispunkten mit den Regeln im Dateikopf (Muster `src/lib/kaufrechner/`); Ergebnisse werden nie gespeichert. Mitgelieferte Sätze (Steuern, AfA) tragen ein Stand-Datum und sind in der Oberfläche überschreibbar.
- An Client-Komponenten nur einfache Werte übergeben, keine Prisma-Objekte (z. B. `Decimal`); Felder gezielt auswählen.
- KI-Aufrufe für neue Zwecke nur mit einem eigenen `KiAuftrag` (`src/server/ki/auftrag.ts`: Anweisung „nichts raten", strenges Schema); das Ergebnis ist immer ein Vorschlag, den ein Mensch über einen Prüf-Dialog übernimmt.
- Abrufe fremder Adressen nur über `src/server/abruf/` (geprüfte öffentliche Adresse, fester `lookup`, Weiterleitungen von Hand, `robots.txt`, ehrlicher User-Agent, keine Umgehung von Sperren); kein `fetch` auf Adressen, die Nutzer angeben.
- Seltene, von Menschen angestoßene Aktionen nach außen über das AuditLog begrenzen (Transaktion mit Advisory-Lock), damit die Grenze einen Neustart überlebt.
- Aufträge an Sub-Agenten nennen ausdrücklich, welche verbundenen Zugänge zu laufenden Systemen (MCP-Server, REST) tabu sind; ohne Nennung gilt: keine.
- Verarbeitet ein Paket neue Daten oder kommt ein Empfänger dazu, werden die Rechtstexte (`src/lib/rechtliches/`) im selben Commit angepasst und `RECHTLICHES_FASSUNG` erhöht. Der Wächter-Test `src/lib/rechtliches/datenfluss-waechter.test.ts` führt die Stellen, an denen Cookies gesetzt, der Browser-Speicher beschrieben oder nach außen abgerufen wird.
- Öffentliche Seiten tragen `noindex`; die Installation ist für Suchmaschinen gesperrt (`public/robots.txt` mit `Disallow: /`).
- Aufzählungen, die mehrere Pakete ergänzen (Arten in `arten.ts`, Werkzeuglisten in Tests, Listen in `docs/api.md`), stehen mit einem Eintrag je Zeile.
- Rechtsstände (Paragraphen, Sätze, Fristen, Grenzwerte) vor dem Ausrollen an der Quelle nachlesen (Gesetzestext, amtliche Seite) und Stand samt Fundstelle im Kommentar nennen; nichts aus dem Wissensstand eines Agenten übernehmen.
- Neue objektbezogene Tabellen filtern über `amObjektBedingung` (`src/server/access/sicht.ts`), nicht über eigene `wohnobjektId`-Bedingungen.
- Steuerliche Grenzwerte (z. B. die 15-Prozent-Grenze in `src/lib/kaufrechner/anschaffungsnah.ts`) rechnen Oberfläche, PDF und Abschreibung über dieselbe Funktion.
- Konstanten und Funktionen, die Server-Komponenten brauchen, nie aus „use client“-Dateien exportieren.
- Keine unsichtbaren Zeichen im Quelltext (auch nicht in Regex-Zeichenklassen); stattdessen sichtbare Schreibweisen wie `\uE000`.
- Externe SDKs (z. B. Claude API) mit `maxRetries: 0`, wenn die Job-Schicht selbst zurückstellt und wiederholt.
- Listen laden Verweise je Seite gesammelt in einer Abfrage (Muster `…Fuer(ids)`), nie je Eintrag.
- Rechenfunktionen auf Kalendertagen lesen Datumswerte nur mit `getUTC…`; `plusJahre`, `TAG_MS` und `tageImJahr` kommen aus `src/lib/datum.ts`.
- Listen in REST/MCP zählen und blättern in der Datenbank über `blatt` (`src/server/dienste/blatt.ts`); die Reihenfolge endet mit der Id.
- Geld und Prozent in Oberfläche und PDF nur über `euroText`/`formatiereEuro` (`src/lib/geld.ts`) und `formatiereBp`; CSV mit Zahlen bzw. normalem Leerzeichen. Browser-Tests vergleichen Beträge mit `\s` statt Leerzeichen (geschütztes Leerzeichen vor „€“).
- Neue Spalten mit Datei-Hash in `DATEI_SPALTEN` (`src/server/wartung/ablage.ts`) und in `raeumeDateiAuf` eintragen. Bausteine der Sicht nur aus `sicht.ts` importieren, nie aus `sicht-bedingungen.ts`.
- `loading.tsx` nur bei Seiten ohne `notFound()` oder `redirect()` im Seiteninhalt (sonst gehen 404-Status und Server-Weiterleitung verloren). Kein `<script>` direkt in Server-Layouts (Muster `src/components/rahmen/thema-skript.tsx`). Rückmeldungen nach einer Aktion beim Eintreffen des Ergebnisses zeigen, nicht in einem Effekt des Formulars.
- Felder, die „heute gültig“ aus einem Verlauf abbilden (z. B. `Mietverhaeltnis.kaltmieteCent` aus den Mietstufen), werden an genau einer Stelle nachgeführt (`fuehreMieteNach`); künftige Werte führt der Worker nach.
- Wer die Miete oder Vorauszahlung für einen früheren Zeitraum braucht, liest die Mietstufen (`src/lib/mietkonto/`), nie die Felder am Mietverhältnis. Forderungen des Mietkontos werden gerechnet, nicht gespeichert.
- Jedes neue MCP-Werkzeug bekommt mindestens einen Test, der es mit einem Key wirklich aufruft (nicht nur Name oder Ablehnung).
- In Browser-Tests Links über ihre Adresse (`href`) suchen, nicht über den Namen allein.
- Mitteilungen nach außen (Push) nur über `src/server/abruf/push.ts` mit der festen Liste der Dienste und mit neutralem Text aus `src/lib/erinnerungen/anlaesse.ts`; Einzelheiten nur, wenn die Person es selbst einschaltet.
- Neue Erinnerungs-Anlässe als Eintrag in der Registry `src/server/erinnerungen/anlaesse/index.ts` plus Text in der Anzeige; Hinweise speichern nur Bezug, Stichtag und Zahlen, nie Titel.
- In einer Datenbank-Transaktion (`db.$transaction`) Abfragen nacheinander stellen: kein `Promise.all` über `tx`. Dass Prisma Geschwister-Beziehungen eines `include` gleichzeitig lädt, fängt der Adapter ab: Jeder Prisma-Client nutzt `PgAdapter` (`src/server/db-adapter.ts`), der Abfragen einer Transaktion einreiht. Funktionen, die `db` und `tx` annehmen, laden Mehreres über `ladeZusammen` (`src/server/abfragen.ts`).
- Fehlen Daten für eine Aufteilung oder Rechnung (Zählerstände, Zeiträume, Flächen), gibt es einen Ersatzweg mit sichtbarem Vermerk oder einen sichtbaren Fehler, nie stillschweigend 0.
- Texte für PDFs nur mit Zeichen, die die eingebettete Schrift enthält (z. B. „Promille“ statt des Promillezeichens); neue PDF-Texte dagegen testen.
- Browser-Schritte prüfen nicht an Listen, die nur die größten oder neuesten Einträge zeigen: Die Test-Datenbank sammelt Daten aus früheren Läufen. An der vollständigen Liste bzw. mit Filter prüfen.
- Skripte, die der Browser-Durchlauf oder der Workflow startet, setzen keine `.env` voraus (`if (existsSync(".env")) process.loadEnvFile()`); vor dem Schieben den Browser-Durchlauf einmal ohne `.env` laufen lassen (Variablen exportieren, Datei kurz umbenennen).
- Verarbeitet ein Dienst „ersetzt alle Felder“, gehört ein neues Feld (auch als verstecktes Feld) in jedes Formular, das ihn aufruft – sonst löscht Bearbeiten es still.
- Gerechnete Werte, die in mehreren Ansichten erscheinen (Report, Jahresmappe, CSV, PDF), kommen aus derselben Funktion (Muster `afaImJahr`, `verteilungImJahr` in `src/lib/steuer/`).
- Aufklappbare Bereiche (`<details>`) in Server-Komponenten tragen `suppressHydrationWarning` am Element (Aufklappen vor der Hydrierung setzt ein Attribut).
- Dienste, die eine Datei ablegen und in derselben Aktion weitere Einträge anlegen, prüfen Ort und Recht vor `legeDateiAb` und räumen bei jedem Fehler mit `raeumeDateiAuf` auf (Muster `mitAbgelegterDatei` in `src/server/dienste/beleg-buchung.ts`).
- Fachregeln, die in Auswertung und Filter gleich gelten müssen (z. B. „ohne Beleg“ in `src/lib/belege/ohne-beleg.ts`), stehen als reine Funktion plus Datenbank-Bedingung in einer Datei.
- Neue „Was fehlt“-Prüfungen nur als Eintrag in `PRUEFUNGEN` (`src/lib/einrichtung/pruefungen.ts`), mit vorhandenen Fachfunktionen statt nachgebauter Logik. Persönliche Ausblend- und Lesestände ohne AuditLog, aber nur über die Web-Sitzung.
- Hauptagent: nie in einem Befehl prüfen und zusammenführen – erst das Prüfergebnis lesen, dann zusammenführen. Einen Prüflauf erst starten, wenn der Sub-Agent des Pakets fertig gemeldet ist und kein Prozess mehr auf derselben Test-Datenbank arbeitet.
- Braucht ein anderes Paket eine Dienstfunktion in seiner eigenen Transaktion, gibt es eine `…InTx`-Variante; die öffentliche Funktion prüft die Rechte und ruft sie auf (Muster `erfasseKautionszahlungInTx`).
- Ankreuzfelder in Server Actions über alle Werte lesen (`daten.getAll(name).includes("ja")`), nicht nur den ersten: Das versteckte „nein“ steht vorweg.
- Kontodaten: IBANs und Namen aus Kontoauszügen nur als keyed Hash mit Maske speichern (`src/server/kontoabgleich/schluessel.ts`), Inhalte offener Umsätze nach Erledigung löschen. Echte Bankdaten, Namen oder Exportdateien nie ins Repository und nie in Aufträge an Sub-Agenten; Tests und Beispiele nur mit erfundenen Zeilen.
- Kein `prisma format`: Das Schema wird nur ergänzt, nie umformatiert.
- **„Schon vorhanden?“ fachlich prüfen:** Ein Schutz vor doppelter Erfassung (Kontoabgleich, Import, Übernahme) prüft je Ort, Art und Zeitraum und kennt Jahresbeträge; Betrag und Tagesabstand allein genügen nie. Die Regel wird mit Gegenbeispielen aus den Beispieldaten getestet (von Hand erfasste Monats- und Jahresbuchung).
- **Fristen und Zeiträume mit Teil-Mietzeit testen:** Jede Frist- und Zeitraumregel hat einen Test für ein Mietverhältnis, das mitten im Zeitraum beginnt oder endet.
- **Empfänger-Anschrift aus einer Stelle:** Alle Schreiben an Mieter nehmen die Anschrift aus `empfaengerAnschrift` (`src/lib/schreiben/empfaenger.ts`); nach Mietende gilt die Anschrift nach Auszug, fehlt sie, gibt es einen sichtbaren Hinweis.
- **Zeitform in Mustertexten zentral:** Mustertexte beschreiben Ereignisse (geschehen, heute, geplant) über eine gemeinsame Funktion nach dem Datum des Schreibens, nie fest in der Vergangenheit.
- **Neue Seite braucht einen Menüpunkt:** Jede Seite unter `src/app/(app)` gehört in `src/components/rahmen/navigation.ts` zu genau einem Menüpunkt (als Reiter oder Unterseite); der Test `navigation.test.ts` prüft das.
- **Reiter-Ids nie umbenennen:** Namen, Reihenfolge und Ids der Reiter stehen in `REITER_SCHEMA` (`src/lib/reiter.ts`). Wird ein Reiter zusammengefasst oder verschoben, bleibt die alte Id als Eintrag in `FRUEHERE_REITER` bzw. `UMGEZOGEN` – eine Weiterleitung, keine Kette.
- **Ausblenden über eine Hülle:** `cn` führt Klassen nicht zusammen; `hidden` nie an eine Komponente mit eigener `display`-Klasse hängen, sondern an ein umschließendes Element.
- **Abhängige Formularfelder:** Hängt ein Feld von einem anderen ab, nutzt das Formular `useFeldWert` (`src/components/formular/feld-wert.ts`) statt eigener Ereignislogik.
- **Leere Listen einheitlich:** Leere Listen-Seiten zeigen den Baustein `LeereListe` (`src/components/einrichtung/leere-liste.tsx`) mit der Voraussetzung der Seite (z. B. „erst ein Wohnobjekt“).
- **Neue Vorgaben im Durchlauf prüfen:** Setzt eine neue Frage in einem Anlege-Dialog eine Vorgabe, werden die bestehenden Schritte des Browser-Durchlaufs auf stille Verhaltensänderung geprüft; die Vorgabe darf bei üblichen Eingaben nichts still weglassen.
- **Worktree-Befehle nur mit Ordnerwechsel:** Sub-Agenten starten Befehle und Skills für ihren Worktree nur mit ausdrücklichem Ordner (Git Bash: `cd <worktree> && …`; PowerShell: `Set-Location <worktree>; …` im selben Aufruf). Der Arbeitsordner der Werkzeuge ist sonst das Hauptrepo. Logdateien und Hilfsskripte liegen im Scratchpad oder im ignorierten Ordner des Worktrees, nie über `../`.
- **Eindeutige Ids in Dialogen je Listeneintrag:** Client-Dialoge und Formulare, die je Karte oder Zeile gerendert werden, vergeben Feld-Ids mit `useId`; sonst zeigt `for=` auf das Feld eines anderen Eintrags.
- **Prüfläufe mit eigener frischer Datenbank:** Braucht ein Paket eine frische Datenbank oder liest sein Browser-Durchlauf mehrfach ein (Importgrenze 20 je Stunde), legt man eine eigene Datenbank `<praefix>_<paket>_…` an (`paket-abschliessen` räumt sie mit auf); nie `prisma migrate reset`.
- **„Unbekannt“ ist nicht „unverändert“:** Fehlt bei alten Datensätzen ein neu eingeführter Vermerk, wird das als unbekannt behandelt (Hinweis oder Ablehnung, nie raten) und eigens mitgetestet.
- **Was Buchungen löscht, folgt der Lösch-Regel:** Aktionen, die Buchungen löschen (auch mittelbar, z. B. „Zurücknehmen“ im Kontoabgleich), gehen nur in der Web-Oberfläche ab Bearbeiter (`verlangeUnterangabeLoeschen`), nie über REST oder MCP.
- **Gerechnete Zustände:** Zustände wie „unterschrieben“ werden als reine Funktion aus den Daten gerechnet (Verweis mit `SET NULL`), nicht als Status gespeichert; so fallen sie beim Löschen eines Dokuments von selbst und sichtbar zurück.
- **Keine Dialoge in Absätzen:** Knöpfe und Dialoge nie in ein `<p>` schachteln (Hydrierungsfehler), sondern in ein `<div>`.
- **Breite Monitore:** Es gelten die übergreifenden Vorgaben im Brain, Abschnitt 9 (Seiten nutzen die Fensterbreite, Spalten aus Mindestbreiten je Kartenart, ausgewogene Spalten, ansehen auch bei 1920 und 2560 px).
- **Sperren an einer Stelle:** Neue Wege, die Buchungen löschen oder ändern, prüfen über `ladeBuchungsSperren` (`src/server/dienste/buchung-sperre.ts`; Regeln in `src/lib/buchung-sperre.ts`).
- **Sperren erklären:** Eine gesperrte Aktion verschwindet nicht, sondern nennt den Grund und den Weg zum Entsperren.
- **Eindeutige Knopfnamen im Dialog:** Kein eigener Knopf „Schließen“ neben dem Kreuz des Dialogs (zwei gleich benannte Knöpfe verwirren Menschen, Vorleseprogramme und Tests).
- **Neue Seite bekommt eine Breiten-Stufe:** Jede Seite steht in `src/components/rahmen/seitenbreite.ts` (`standard`, `breit`, `voll`; der Test prüft das). Keine eigenen `max-w-*`-Hüllen und keine festen Spaltenstufen (`xl:grid-cols-*`) in Seiten; Spalten kommen aus den Rasterklassen in `src/app/globals.css` (`raster-*`, `spalten-*`, `detail`).
- **Tabellenspalten über Container:** Zusätzliche Tabellenspalten erscheinen nach der Breite der Tabelle (Container-Klassen wie `@2xl:`, `@6xl:`), nicht nach der Fensterbreite.
- **Aufklappbare Karten ins Raster:** Karten, die einzeln aufklappen oder wachsen, stehen in `raster-*`, nicht in `spalten-*` – sonst wechselt beim Aufklappen eine andere Karte die Spalte.
- **Feste Abrechnungen an einer Stelle:** Neue Wege, die Abrechnungen, ihre Posten oder Hauskosten schreiben, prüfen über `src/server/dienste/abrechnung-fest.ts` (Regeln in `src/lib/abrechnung-sperre.ts`).
- **Erst sperren, dann prüfen:** Wer Buchungen oder Hauskosten löscht oder löst, nimmt in der Transaktion zuerst die Zeilensperren (Abrechnungen nach Id, dann die Quelle) und prüft danach.
- **Sperrmeldungen nennen nur echte Wege:** Der in einer Sperrmeldung genannte Weg zum Entsperren wird in einem Test wirklich gegangen.
- **Datei-Felder über einen Baustein:** Datei-Felder für Dokumente nur über `DateiOderFotos` (`src/components/dokumente/datei-oder-fotos.tsx`; in Formular-Definitionen `fotosAlsPdf: true`); auf dem Server nimmt die Aktion die Dateien über `dateienAus` und `alsEineDatei` (`src/server/dienste/fotos-dokument.ts`).
- **Bilder ohne Metadaten ins PDF:** Bilder für PDFs über `bildFuerPdf` mit `immerNeu` neu kodieren, wenn keine Metadaten (Ort, Gerät) ins PDF dürfen; nie das Original einbetten.
- **Große Uploads am Proxy vorbei:** Routen, die mehr als 26 MB annehmen, stehen nicht im `matcher` von `src/proxy.ts` und setzen die Sicherheits-Kopfzeilen selbst; Herkunft, Sitzung, Rechte und Größe prüft die Route.
- **Neues Formular bekommt eine Stufe:** Popup, Detailfeld oder eigene Seite entscheidet `formularStufe` (`src/lib/formular/stufe.ts`) nach dem größten Zustand; ab sechs Feldern braucht das Formular eine Adresse, Formulare mit Foto-Feld sind mindestens „mittel“. Jedes Formular steht in `docs/dialoge.md` (der Test verlangt die Datei).
- **Navigation nur über den Wächter:** `router.push` aus Code auf Seiten mit Formularen nur über `useWaechter().frage`, damit ungespeicherte Eingaben nicht still verloren gehen.
- **Ports des Browser-Durchlaufs:** Er nutzt die Ports ab `PORT`+1 (`DURCHLAUF_PORT`) und bricht bei belegtem Port ab; der eigene Entwicklungsserver darf auf `PORT` weiterlaufen.
- **Ort nur über die Ortsauswahl:** Objekt oder Einheit wählt man über `Ortsauswahl` (`src/components/ui/ortsauswahl.tsx`) mit Einträgen aus `ortsOptionen` (`src/lib/orts-optionen.ts`), nie über ein natives Auswahlmenü; die Überschrift des Blatts wird je Verwendung ausgeschrieben.
- **Neue Listen mit Karten:** Tabellen bekommen `karten` (unter der Mindestbreite Kartenliste), `ZeilenAktionen` für mehrere Aktionen und einen Eintrag in `src/lib/tabellen-spalten.ts` (welche Spalten bei welcher Breite); bei 390 px scrollt nichts waagerecht.
- **„Weiterer Eintrag“ nur über `weiterer.ts`:** Was nach „… und weiterer Eintrag“ stehen bleibt, steht mit Begründung in `src/lib/formular/weiterer.ts`; nie Betrag, Beleg, Mietverhältnis oder Freitext.
- **Migration gegenlesen:** Nach `prisma migrate dev` jede `DROP`-Zeile prüfen und entfernen, wenn sie Teil-Indizes oder CHECK-Bedingungen löscht, die nur in einer früheren Migration stehen (nicht im Schema).
- **Abschreibungen mit Art laden:** Wer `abschreibungen` lädt, wählt `art` mit aus; ohne das Feld gälte eine Reihe still als Gebäude.
- **Summenzeilen im PDF:** Tabellen mit Summe über `fettZeilen` setzen, damit die Summenzeile nie allein auf einer neuen Seite steht.
- **Mietzeit einer versendeten Abrechnung:** Für feste Abrechnungen gilt die Mietzeit beim Versand; sie wird nur über `bindendeMietzeit` (`src/lib/buchung-sperre.ts`) gelesen, nie direkt aus dem Mietverhältnis.
- **Hinweise zu Vorauszahlungen weitergeben:** Jeder Weg, der Vorauszahlungen bucht oder zuordnet, gibt `vorauszahlungsHinweise` an den Aufrufer weiter, damit abweichende Zahlungen zu einer versendeten Abrechnung nie still bleiben.
- **Ortsauswahl in Filtern wirkt sofort:** In Filterleisten steht die `Ortsauswahl` immer mit `sofort`; ein eigener Knopf zum Anwenden entfällt.
- **Keine Hilfsskripte in `.agent-bilder`:** Dort liegen nur Bilder und PDFs; Skripte zum Erzeugen gehören in den Scratch-Ordner des Agenten.
- **Schreiben an Mieter nur über `Brief`:** Jedes Schreiben wird über `Brief`/`setzeBrief` (`src/server/pdf/brief.ts`) gesetzt; Sätze mit dem Vermieter stehen in beiden Formen und werden über `formWahl` (`src/lib/schreiben/form.ts`) gewählt.
- **Konto in Schreiben nur über `geltendeBank`:** Die Bankverbindung eines Schreibens kommt aus `geltendeBank` (`src/lib/schreiben/bankverbindung.ts`); das Konto des Betreibers springt nicht ein, wenn ein zugeordneter Eigentümer keine IBAN hat.
- **Ersatzwert ist keine Wahl:** Ein von der App eingesetzter Ersatzwert wird nie als Wahl des Anwenders gespeichert oder vorbelegt.
- **Mengen in natürlichen Einheiten:** Mengen an Abrechnungsposten stehen in der Einheit des Belegs (m², m³, kWh, Tage) mit `mengenEinheit`, nicht umgerechnet.
- **Zielbilder nur mit erfundenen Zahlen:** Zielbilder und Beispiele für Sub-Agenten werden von Grund auf mit erfundenen Namen und Beträgen geschrieben, nie aus der laufenden Installation abgeleitet.
- **Gezielt prüfen, am Ende voll:** Sub-Agenten prüfen während der Arbeit nur die betroffenen Tests (`pruefen.mjs --nur …`) und fahren einen vollen Lauf am Ende; der volle Lauf des Hauptagenten vor dem Zusammenführen bleibt.
- **Kurze Namen in Browser-Tests genau suchen:** Texte wie „EG“ oder „OG“ immer mit `exact: true` suchen; Laufkennungen können sie zufällig enthalten.
- **Datenbank-Tests heißen `*.db.test.ts`:** Nur so laufen sie im Projekt „datenbank“ mit eigener Kopie je Arbeiter; anders benannt würden sie übersprungen und die Prüfkette schlägt an.
- **Zeitgrenzen in Tests über Rechenzeit:** Tempo-Tests messen mit `process.cpuUsage`, nicht mit der Uhr; unter parallelen Arbeitern schwankt die Uhrzeit.
- **Weitere Browser-Kontexte im Durchlauf:** Ein zusätzlicher Kontext wird immer mit `verlasseRuhig` oder `beobachte` (`e2e/fixtures.ts`) angelegt, damit keine Seite mitten im Laden verlassen wird.
- **Reine Funktionen nach `src/lib`:** Aus `src/server/dienste` werden keine reinen Funktionen exportiert; die Wächter-Tests schlagen sonst erst im vollen Lauf an.
- **Kein `Promise.all` mit `tx`:** Innerhalb von `$transaction` laufen Abfragen nacheinander; eine Transaktion hat nur eine Verbindung.
- **`ansehen` liest die `.env`:** Der Skill nimmt `DATABASE_URL` aus der `.env` des Worktrees, nicht aus der Umgebung.
- **Aussagen in Schreiben nur nach Prüfung:** Ein Satz wie „Diese Grenze ist eingehalten“ steht nur in einem Schreiben, wenn die App die Aussage aus den eingetragenen Werten geprüft hat; sonst entsteht das Schreiben nicht.
- **Künftige Mietstufen tragen die Vorauszahlung:** Wer die Vorauszahlung ändert, führt später beginnende Stufen (Staffeln) nach (`mietstufen.ts`), sonst fiele sie am Tag der nächsten Staffel zurück.
- **Beschlossenes, noch nicht geltendes Recht nur mit Datum:** Regeln aus beschlossenen, noch nicht verkündeten Gesetzen werden nur über ein Datum in den Einstellungen wirksam (leer = gilt nicht), mit Hinweis auf den Stand.
- **Mietende nur über `setzeMietendeInTx`:** Beenden, Kündigung und Aufhebungsvertrag setzen das Mietende über diesen einen Weg (Belegungsprüfung, Rückfrage zu versendeten Abrechnungen).
- **Zwei Werktagsregeln:** Die Kündigungsfrist zählt den Samstag mit (`dritterWerktagKuendigung`), die Fälligkeit der Miete nicht (`dritterWerktag`); nie die eine für die andere nehmen.
- **Hilfsskripte je Paket getrennt:** Parallele Sub-Agenten legen Hilfsskripte nur in einen Scratchpad-Unterordner mit dem Paketnamen.
- **Freie Ports mit PowerShell prüfen:** `Get-NetTCPConnection -LocalPort N -State Listen`; `netstat` gibt auf diesem Rechner „ABHÖREN“ statt „LISTEN“ aus.
- **Schreibwege für Mieter nur in `mieterportal-*.ts`:** Der Ort kommt aus dem Mietverhältnis, nie aus der Eingabe; Begrenzungen greifen vor teurer Arbeit und noch einmal in der Transaktion; gelesen wird mit fester Feldauswahl.
- **Freitext von Mietern ist Text Dritter:** Er steht nie in Hinweisen, Push-Texten oder Titeln von Mitteilungen und ist in REST/MCP als Text Dritter gekennzeichnet.
- **Geltendes Mietende am Mietverhältnis lesen:** Wer Kündigungen auswertet, rechnet mit bis zu zwei offenen je Mietverhältnis (`src/server/kuendigung/offene.ts`) und liest das geltende Ende am Mietverhältnis, nie an der Kündigung.
- **Hinweis vor einem Schreiben auch im Dienst:** Hängt ein Schreiben an einem Hinweis im Dialog, schickt das Formular den gezeigten Wert mit und der Dienst vergleicht ihn.
- **Teil-Indizes ins Schema:** Neue Teil-Indizes stehen als `@@unique(…, where: raw(…))` bzw. `@@index` mit `where` im Prisma-Schema, damit `migrate diff` sie nicht als Abweichung meldet.
- **`prisma migrate dev` nur mit `--create-only`:** Danach das SQL gegenlesen und `prisma migrate deploy`; ohne den Schalter bleibt der Befehl an einer Rückfrage hängen.
- **Leere Datei-Felder:** Ein Datei-Feld ohne Auswahl kommt über Server Actions als Datei „blob“ mit 0 Byte an, nicht ohne Namen.
- **Ruhezeit nur über den Anlass durchbrechen:** Ausnahmen von der Ruhezeit stehen in `DURCHBRICHT_RUHEZEIT` (`src/lib/erinnerungen/anlaesse.ts`), nie als Sonderfall im Fachdienst; sofortige Läufe über `planeSofortlauf`.
- **Mietersicht setzt „Neues“:** Jedes Feld, das der Mieter an seiner Meldung sieht, gehört in die Prüfung, die `neuesFuerMieterAm` setzt (`aendereSchaden`); der Lesestand entsteht erst über eine Aktion nach dem Öffnen im Browser, nicht beim Rendern.
- **Schreiben halten genannte Werte fest:** Was ein erzeugtes Schreiben nennt und sich später ändern kann (z. B. das Mietende), steht als Feld am Vorgang, damit die App „überholt“ erkennt; nie aus dem PDF lesen.
- **Kontakt-Orte nur über `KontaktObjekt`:** Anlegen mit `neueZuordnungen`, Auswahl am Vorgang mit `waehlbarAmObjekt`; die abgelösten Spalten (`altWohnobjektId`, `altFuerMieter`) nie lesen. Abgelöste Spalten werden in Prisma umbenannt (`@map`), damit die Typprüfung jede alte Verwendung findet.
- **Listen über mehrere Quellen:** Jede Quelle mit ihren eigenen Sichtbausteinen laden und erst danach suchen, zählen und blättern (Vorbild `src/server/dienste/adressbuch.ts`); keine zweite Fassung der Rechte in SQL.
- **Bisherige Auswahl bleibt wählbar:** Fällt ein gespeicherter Verweis aus der Auswahlliste (z. B. ein Handwerker, der vom Objekt gelöst wurde), darf Speichern ihn nicht still löschen.
- **Höchstens zwei volle Prüfläufe gleichzeitig:** Scheitert ein Lauf mit „too many clients“ oder stürzt der Entwicklungsserver ab, zählt er nicht und wird wiederholt, wenn es ruhig ist; am Code wird deswegen nichts geändert.
- **Dokument nur über die `Dokumentauswahl`:** Ein vorhandenes Dokument wählt man nur über den Baustein `Dokumentauswahl` (`src/components/ui/dokumentauswahl.tsx`, Feldtyp `dokument`), nie über ein natives Auswahlmenü; jede neue Verwendung bekommt eine Zeile in `src/lib/dokumente/passend.ts` und in `docs/dialoge.md`.
- **Erzeugte Dokumente ins AuditLog:** Wege, die Dokumente erzeugen, schreiben `exportieren` oder `erzeugen` mit der `dokumentId` ins AuditLog; sonst erkennt die App keine Fassungen desselben Vorgangs.
- **Mieter-Push nur über `mieter-anlaesse.ts`:** Mitteilungen an Mieter haben einen festen, neutralen Text (`src/lib/erinnerungen/mieter-anlaesse.ts`); Abos tragen `fuerMieter`, und der Versand nennt den Bereich. Der Worker wertet den Stand aus (`mieter-lauf.ts`), Fachdienste stoßen keinen Versand an.
- **Zugang beendet, Abos weg:** Wer Mieter-Sitzungen beendet (Sperren, neues Passwort über Link), ruft auch `loescheMieterAbosInTx` auf.
- **Wiederholte Erinnerung am Anlass:** Tägliche Wiederholung ist eine Eigenschaft des Anlasses (`TAEGLICH_WIEDERHOLT`, `Fund.wiederholen`), kein Sonderfall im Fachdienst.
- **„Allgemein“ nur über `fuerAlleObjekte`:** Ob ein Kontakt allgemein ist, bestimmt nur dieses Kennzeichen, nie „keine Zuordnung“.
- **Bildrechnung im Browser:** Nur als reine, zeilenweise Funktion in `src/lib` (Vorbild `src/lib/scan/`), in kurzen Häppchen auf dem Haupt-Thread gerechnet; keine Worker aus `blob:`-Adressen (die CSP sperrt sie) und kein WASM.
- **Vorschläge zu Dateien:** Im Datei-Feld steht das Original, bis ein Vorschlag (z. B. Zuschnitt) sichtbar ist; nie wird ungesehen etwas anderes gespeichert.
- **`DateiOderFotos` mit `ohneBlatt`:** Neue Verwendungen des Foto-Bausteins setzen `ohneBlatt`, wenn die Fotos keine Blätter sind (Schäden, Exposé, Übergabe, Zähler).
- **Öffentliche Wege ohne Konto:** Nur in eigener Dienstdatei (Vorbild `src/server/dienste/interessentenportal.ts`): Alles kommt aus dem Token, nie aus der Eingabe; jede Ungültigkeit ergibt dieselbe Antwort; Grenzen gelten vorab und noch einmal unter der Sperre. Fremde PDFs nur über `pruefeFremdesPdf`.
- **Freigabe bei PIN-Links:** Jeder öffentliche Weg eines Einladungslinks geht durch `verlangeFreigabe`, vorab und unter der Sperre.
- **Fragen an Interessenten nur in `fragen.ts`:** Neue Fragen nur in `src/lib/interessenten/fragen.ts` und nur, wenn die Orientierungshilfe der Datenschutzkonferenz sie zu diesem Zeitpunkt zulässt.
- **Nachweise und Namen von Interessenten:** Nachweise liegen nie als gewöhnliches Dokument; Namen von Interessenten stehen nie in AuditLog, Aufgaben-Titeln oder Hinweisen.
- **Geschützte Dokumente:** Sie entstehen nur über `erzeugeDokument(…, schutz)`; jeder Weg, der Dokumentinhalte liest (Texterkennung, KI, Suche, Export, REST/MCP), beachtet `geschuetzt`.
- **Ansicht nur über `src/lib/ansicht/`:** Neue Seiten, Kacheln und Felder rund ums Vermieten nennen ihren Bereich in `bereiche.ts` bzw. `felder.ts`; Seiten fragen `zeigt`/`sichtbarFuer`. Dienste, REST, MCP, Worker und Erinnerungen fragen die Ansicht nie ab – sie blendet nur aus.
- **Links nur über die Bausteine:** Links nur über `Verweis` und `ZeilenLink` (`src/components/ui/verweis.tsx`), keine eigenen Link-Klassen; je Listenzeile genau ein Ziel, Aktionen als Knopf.
- **Ausgeblendete Felder behalten ihren Wert:** Formularfelder nur über die Angabe `bereich` in der Felddefinition ausblenden, nie durch Weglassen des Felds, damit Speichern nichts löscht.
- **Versand nur über `sendeMail`:** E-Mails verlassen die App nur über `sendeMail` (`src/server/dienste/mail-versand.ts`), nach Vorschau und Klick eines Menschen in der Web-Oberfläche; Worker, REST und MCP laden keinen Versand (Wächter `src/server/mail/mail-wege.test.ts`).
- **Versandweg nur über `weg.ts`:** Welcher Versandweg für wen wählbar, vorbelegt und nutzbar ist, entscheidet nur `src/server/mail/weg.ts`; ein Gmail-Postfach nutzt nur die Person, der es gehört, und Serveradressen im eigenen Netz trägt nur ein Admin ein.
- **Angebot nur über `angebot.ts`:** Kaltmiete, Nebenkosten, Kaution und „frei ab“ vor dem Vertrag kommen nur aus `src/server/neuvermietung/angebot.ts` (Links, Exposé, Mietangebot, Vertragsentwurf, Übernahme), nie aus den alten Exposé-Feldern oder aus Links.
- **Schreiben an Interessenten:** Mietangebot und Vertragsentwurf liegen in `InteressentSchreiben`, nie als gewöhnliches Dokument, solange jemand Interessent ist; erst bei der Übernahme als Mieter wird das Mietangebot ein Dokument am Mietverhältnis.
- **Gruppen nur über `ermittleNebenkosten`:** Kalte Nebenkosten, Heizung mit Warmwasser und Haushaltsstrom gruppiert nur `ermittleNebenkosten` (`src/lib/neuvermietung/nebenkosten-ermittlung.ts`); eine Zuordnung nach Wörtern der Bezeichnung ist nur ein Vorschlag, den der Mensch bestätigt.
- **Sperrreihenfolge Neuvermietung:** Sperren immer in der Reihenfolge Neuvermietung, Interessent, Link.
- **Wissen nur mit Quelle:** Aussagen in `src/lib/wissen/artikel/` nur nach Lesen am Original (Gesetz, amtliche Fassung eines Urteils); bei Änderungen `stand` und „gelesen am“ neu setzen; keine Werte einzelner Orte (dafür sind die eigenen Notizen da); Artikel-Ids nie umbenennen.
- **Rechtsregel geändert, Artikel mitziehen:** Wer eine Rechtsregel im Code oder in einer Vorlage ändert, prüft den passenden Wissens-Artikel im selben Commit.
- **Nach dem Zusammenführen migrieren:** Nach dem Einarbeiten eines anderen Pakets in einen Worktree `prisma generate` und `migrate deploy` auf dessen Entwicklungs- und Test-Datenbank, bevor geprüft wird.
- **Menühöhe:** Ein neuer Menüpunkt muss bei 1280 × 720 ohne Scrollen ins Menü passen; der Browser-Schritt „Navigation“ prüft das.
- **Lange Listen kürzen:** Listen auf Detailseiten nur über `KurzTabelle` bzw. `KurzListe`; die Zahl sichtbarer Einträge kommt aus `src/lib/kurzliste.ts`.
- **Links aufs Wohnobjekt:** Auf Abschnitte der Objektseite nur über `objektReiterHref` und `objektAbschnittHref` verlinken; ein neues Formular am Objekt bekommt einen Eintrag in `FORMULAR_ABSCHNITT`.
- **Zahlen an Reitern:** Nur zählen (keine Listen laden), mit denselben Bedingungen wie die Liste dahinter.
- **Sammelvorschläge:** Nichts ist vorausgewählt; übernommen wird nur Angehaktes, je Eintrag mit eigener Version.
- **Vertragsangaben aus einer Quelle:** Vorbelegung von Vertragsentwurf und Mietvertrag nur über `bestandsAngaben` und `mitBedingungen` (`src/server/mietvertrag/bestand.ts`); neue Angaben, die vor der Übernahme feststehen können, auch in `BEDINGUNGEN` (`src/lib/mietvertrag/bedingungen.ts`) eintragen.
- **Umlageschlüssel im Vertrag nur über `umlage.ts`:** Schlüssel je Kostenart nur über `src/lib/mietvertrag/umlage.ts`; die Kostenarten 4 bis 6 (Heizung, Warmwasser) sind nie wählbar, dort gilt die Heizkostenverordnung.
- **Haushaltsstrom nie still in Betriebskosten:** Strom der Wohnung steht nur dann in der Betriebskosten-Vorauszahlung eines Vertrags, wenn der Schalter „Strom aus einer Anlage des Hauses“ gesetzt ist (`strom.aktiv`, Standard aus, mit Risikohinweis und kurzem Absatz im Vertrag; Betrag nur über `schalteStrom` in `src/lib/mietvertrag/strom.ts`); nie in der Heizkosten-Vorauszahlung, nie still.
- **Stichtage nur in der Tabelle:** Kosten, die nur bis zu einem gesetzlichen Tag umlagefähig sind, stehen als Eintrag in `src/lib/nebenkosten/stichtage.ts`, mit Fundstelle und Lesedatum; Regel-Ids nie umbenennen.
- **Entscheidungen überleben das Neurechnen:** Was ein Mensch an einem Posten der Abrechnung entscheidet, wird als Feld gespeichert, das `planeVerteilung` beachtet, nie nur als geänderter Betrag.
- **Kürzungsrechte nur nennen:** Die App weist auf Kürzungsrechte des Mieters hin (mit Fundstelle), zieht sie aber nie selbst ab.
- **Reiter nur über `detailReiter`:** Reiter auf Detailseiten nur über `src/lib/detail-reiter.ts`, je Seite eine Tabelle, keine eigene Weiterleitung. Auf Abschnitte des Mietverhältnisses nur über `mvReiterHref` und `mvAbschnittHref` verlinken; ein neues Formular dort bekommt einen Eintrag in `MV_FORMULARE`.
- **Offene Punkte an einer Stelle:** Neue offene Punkte der Übersicht am Mietverhältnis nur in `src/lib/mietverhaeltnis/offene-punkte.ts`; die Zustände kommen aus den vorhandenen Fachregeln.
- **Browser-Schritte am Mietverhältnis:** Reiter über `mvReiter` oder `?reiter=` öffnen; Bereiche über `getByRole("region")` suchen, nicht über `section` mit `has`, weil die Abschnitte geschachtelt sind.
- **Prüfen und Ausrollen bündeln:** Fertige Pakete werden zusammengeführt, EINMAL voll geprüft (alle Tests, Build, Worker, ganzer Browser-Durchlauf, Audit) und mit einem Push ausgerollt; jedes behält Version und CHANGELOG-Block. Sub-Agenten prüfen im schnellen Modus (`pruefen.mjs --seit aufbau`) und mit ihrer Gruppe oder ihrem Schritt des Browser-Durchlaufs; den vollen Lauf fährt der Hauptagent je Bündel. Wird er rot, das verursachende Paket herauslösen.
- **Grunddaten des Browser-Durchlaufs:** Gemeinsame Voraussetzungen kommen in `e2e/grunddaten.ts` (über die Dienste), nicht aus Schritten anderer Gruppen.
- **Nach Neuladen auf die Hydrierung warten:** Lädt ein Formular im Browser-Durchlauf die Seite neu, danach `warteAufHydrierung` aufrufen (Muster `legeInDenEingang`).
- **Datumsabhängige Erwartungen berechnen:** Erwartete Werte, die vom heutigen Datum abhängen (z. B. das Abrechnungsjahr), werden im Test berechnet, nie fest eingetragen.
- **Dateien nur über `DateiVerweis`:** Links auf Datei-Routen der App nur über `src/components/ui/datei-verweis.tsx`, nie `target="_blank"` direkt auf `/api/…`; Downloads (`?download=1`) bleiben gewöhnliche Links. Eine neue Datei-Route bekommt einen Eintrag in `DATEI_ARTEN` (`src/lib/datei-ansicht.ts`) und eine Dienstfunktion `…Angaben`, durch die auch der Abruf geht; die Ansicht nimmt nie eine Adresse entgegen.
- **Ein Abruf je Ansicht:** Seiten rufen geschützte Dateien nie zusätzlich für Name, Typ oder Vorschau ab, sonst stimmt das Protokoll nicht. „Anzeigen“ führt aus der Dateiansicht immer als gewöhnlicher Link im selben Fenster zur Datei-Route, nie über `target="_blank"`, `window.open` oder `location.replace`.
- **Pflichtangaben neben den Stichtagen:** Fehlende gesetzliche Pflichtangaben der Abrechnung stehen in `src/lib/nebenkosten/pflichtangaben.ts`, nicht in der Stichtags-Tabelle; Ids der Gründe nie umbenennen.
- **Hinweise mit Kennung:** Jeder neue Hinweis an der Nebenkostenabrechnung bekommt eine feste `kennung` und die betroffenen `postenIds` und wird in `docs/api.md` eingetragen.
- **Nach kleiner Korrektur nur das Betroffene prüfen:** Wird ein Bündel-Lauf rot und die Korrektur ist klein, vor dem Schieben nur die rote Gruppe des Browser-Durchlaufs, die Tests zu den geänderten Dateien (`pruefen.mjs --seit`), Typen und Lint wiederholen; der volle Lauf läuft im Workflow.
- **Unterschriftsbild nur über `arten.ts`:** Ob das Unterschriftsbild in ein Schreiben darf, steht allein in `src/lib/unterschrift/arten.ts`; eine neue Schreibenart bekommt dort einen Eintrag mit Form und Fundstelle, im Zweifel kein Bild. Mietvertrag nur über `darfBildTragen` mit seinen Angaben (unbefristet, ohne Staffel- und Indexmiete, Kündigungsverzicht unter einem Jahr, einziger Vermieter laut `istAlleinigerVermieter`), Haken nie vorbelegt; Vertragsentwurf und alles mit gesetzlicher Schriftform nie.
- **Nur-Web-Fähigkeiten einspeisen:** Was REST, MCP und Worker nie dürfen (z. B. Unterschriftsbild einsetzen), reicht die Server Action als Objekt in den Dienst; die Dienste haben dafür kein Eingabefeld. Ein Bündel-Test belegt, dass Worker und API-Routen den Code nicht laden (Muster `src/server/unterschrift/wege.test.ts`).
- **Vorschau ist verbindlich:** Verändert die App eine Datei vor dem Speichern (z. B. Freistellen), schickt das Formular den Prüfwert der Vorschau mit und der Dienst vergleicht; gespeichert wird nur, was die Vorschau zeigte.
- **`DATEI_SPALTEN` und `ladeVerweise` gemeinsam pflegen:** Eine neue Spalte mit Datei-Hash kommt in beide (`src/server/wartung/ablage.ts`), sonst zählt die Datei als „ohne Verweis“.
- **Bezug einer E-Mail vollständig laden:** Verweise ausgehender E-Mails nur über `MAIL_BEZUG` laden (`src/server/mail/weg.ts`); ein fehlendes Feld gälte als „ohne Ort“ und öffnete alle Versandwege.
- **E-Mails an Interessenten verschwinden mit ihnen:** Wer Kontaktdaten eines Interessenten löscht, ruft `loescheInteressentMails` auf.
- **Versand-Dateien in den Wächter:** Neue Dateien rund um Entwürfe und Versand gehören in das Muster `GESPERRT` von `src/server/mail/mail-wege.test.ts`.
- **Enum-Werte in CHECKs als Text:** Nutzt ein CHECK einen Enum-Wert, den dieselbe Migration anlegt, als `"spalte"::text = '…'` vergleichen.
- **Nachweise nur über `legeUnterlageAn`:** Nachweise von Interessenten nur über `src/server/interessenten/ablage.ts` ablegen; `linkId` leer heißt „von der Verwaltung hochgeladen“.
- **„Amt zahlt“ nur über `zahltAmt`:** Ob eine öffentliche Stelle zahlen soll, nie allein aus dem Schalter am Link oder aus `amtZahlt` lesen, sondern über `zahltAmt` (`src/server/interessenten/laden.ts`).
- **Optionaler Verweis, Löschwege prüfen:** Wird ein Verweis mit `onDelete: Cascade` optional, alle Löschwege prüfen, die sich auf das Mitlöschen verlassen.
- **Schlüssel nur über `schluessel.ts`:** Form, Grenzen und Lesen von Schlüssellisten der Einheit nur über `src/lib/schluessel.ts`.
- **Per Key keine Zählwerte:** Was ein Mensch vor Ort zählt (z. B. übergebene Schlüssel), belegt die App bei Einträgen per API-Key nie mit einer Zahl vor.
- **Parteien im Vertrag vergleichen:** Die Parteien eines Vertragsentwurfs sind frei änderbar. Wer etwas im Namen des Vermieters in einen Vertrag setzt (z. B. das Unterschriftsbild), vergleicht sie mit dem Eigentümer der Einheit (`istAlleinigerVermieter` in `src/lib/unterschrift/arten.ts`).
- **Fassung nur über `fassungText`:** Wie das erzeugte Vertrags-PDF heißt („ohne Unterschrift“, „mit Unterschriftsbild“), kommt aus `fassungText` in `src/lib/mietvertrag/unterschrift.ts`; nie fest ausschreiben.
- **Fassungswechsel mit Prüfsummen:** Vor einer Textänderung am Mustervertrag die Prüfsummen aus dem alten Text bilden und nur den geänderten Paragraphen ausnehmen; nie Summen aus dem neuen Text übernehmen.
- **Vorlagen-Version in Tests:** Die Fassung des Mustertexts immer über `VORLAGE.version` vergleichen, nie als feste Zahl.
- **Mieter nur mit `MIETER_REIHENFOLGE` laden:** Wer Mieter eines Mietverhältnisses in Reihenfolge verwendet, sortiert über `src/server/mieter-reihenfolge.ts`; gemeinsam angelegte Mieter haben denselben Zeitpunkt.
- **Datei nach einer Server Action zeigen:** Nie `window.open` nach dem Warten auf den Server (Popup-Blocker), sondern über `ansichtZu` und `merkeWegInAnsicht` in die Dateiansicht wechseln (Muster `src/components/mietvertrag/mietvertrag-formular.tsx`).
- **Neue Verweise auf `Kontakt`:** Eine neue Spalte `kontaktId` kommt in `VERWEISE` und in das Umhängen in `src/server/dienste/kontakt-zusammenfuehren.ts`; der Test schlägt sonst an.
- **Frist und Aufgabe zum selben Anlass:** Zeigt „Was steht an“ am Mietverhältnis eine gerechnete Frist, zu der die App auch eine Aufgabe anlegt, kommt der Schritt in `doppelteAufgaben` (`src/lib/mietverhaeltnis/offene-punkte.ts`).
- **Verneinte Filter auf optionale Felder:** Nie `NOT { feld: wert }`, sondern `OR [{ feld: null }, { feld: { not: wert } }]`; sonst fallen Zeilen ohne Wert still heraus.
- **Neue Mieterseite in `mieter-image/inhalt.mjs`:** Seiten und Routen für Mieter oder Interessenten kommen in `ROUTEN`; Verwaltungsrouten nie.
- **Sperre des Mieter-Images nie lockern:** Meldet `src/mieter-image.test.ts` einen gesperrten Import, wird der gemeinsame Dienst geteilt, nicht `GESPERRT` gekürzt.
- **Neue Ordner sperren:** Neue Ordner für Post, KI, Bank oder Schnittstellen bekommen im selben Commit ein Muster in `GESPERRT` (`mieter-image/inhalt.mjs`).
- **Links an Mieter nur über `mieterAdresse()`:** Links für Mieter und Interessenten (Einladungen, Mailtexte, Einmal-Links) entstehen über `mieterAdresse()` und `mieterwegeHier()` in `src/lib/mieter-image.ts`, nie aus der Adresse der Verwaltung.
- **Neue Tabellen und Spalten in `rechte.ts`:** Jede neue Tabelle oder Spalte bekommt ihren Eintrag in `src/server/mieter-rolle/rechte.ts` (im Zweifel gesperrt); Dienste des Mieter-Images lesen immer mit `select`.
- **Schreibwege im Mieterbereich mit eigener Anmeldung:** Jeder Schreibweg dort beginnt mit `verlangeEigeneAnmeldung`; die Ansicht der Verwaltung liest nur.
- **Dateien für Mieter nur über `mieter-sicht.ts`:** Eine neue Art von Datei im Mieterbereich bekommt ihre Bedingung in `src/server/mieter-sicht.ts` und eine Zeile in `src/server/mieter-ablage/freigabe.ts`; sonst findet das Mieter-Image sie nicht.
- **Uploads aus dem Mieter-Image tragen `imEingang`:** Neue Upload-Tabellen bekommen das Feld, eine Prüfung in `neueZeilen` (`rechte.ts`) und die Übernahme in `src/server/mieter-ablage/uebernahme.ts`; die Verwaltung liest solche Dateien nur mit `imEingang: false`.
- **Aufgaben der App mit dem Anlass erledigen:** Legt die App zu einem Anlass selbst eine Aufgabe an, hakt der Dienst, der den Anlass erledigt, sie über `erledigeAppAufgabenInTx` (`src/server/dienste/aufgaben-erledigen.ts`) in derselben Transaktion ab.
- **Fehlendes nennen statt schätzen:** Fehlen Angaben für eine Berechnung, liefern REST und MCP `null` und nennen das Fehlende; nie einen geschätzten Wert ausgeben.
- **Versuchsgrenzen nur über `Versuchsgrenze`:** Neue Begrenzungen von Anmelde- oder Code-Versuchen nutzen `src/server/anmeldung/begrenzung.ts`, keinen eigenen Zähler.
- **Datenbank-Funktionen für das Mieter-Image:** Mit festem `search_path`, `REVOKE` von `PUBLIC` und einem Eintrag in `FUNKTIONEN` (`src/server/mieter-rolle/rechte.ts`).
- **Fristen neben Aufgaben ohne Doppel:** Listen, die Fristen und Aufgaben nebeneinander zeigen, blenden Anlässe mit eigener App-Aufgabe über `ohneAnlaesse` aus.
- **Hervorheben nach einem Sprung nur über `src/lib/hervorhebung.ts`;** Sprungziele an Feldern über `feldAnker` bzw. `SCHLUESSEL_ANKER`, Feldnamen in Hinweisen aus `feldnamen.ts`.
- **Abrechnung ohne Kosten:** Erstellen und Versenden laufen über `verlangeKostenOderBestaetigung` (`src/server/nebenkosten/ohne-kosten.ts`).
- **Leiste je Einheit:** Eine neue Seitenart unter einer Einheit kommt in `LEISTEN_SEITEN` (`src/lib/einheit-leiste.ts`) und bekommt ein `[id]/layout.tsx`; die Leiste baut nur `baueEinheitLeiste`. `SegmentLeiste` wechselt zwischen Seiten, Reiter wechseln innerhalb einer Seite.
- **Suche:** Neue Funktionen der Schnellsuche nur als Eintrag in `src/lib/such-funktionen.ts`; die Reihenfolge der Treffer bestimmt allein `src/lib/such-rang.ts`.
- **Klebende Knöpfe am Handy:** Tragen `data-klebt-unten` und rechnen mit `--leiste-unten`, damit die Handy-Leiste ausweicht.
- **Dringlichkeit aus einer Stelle:** Was wie dringend ist, entscheidet `src/lib/als-naechstes/dringlichkeit.ts`; Gleichartiges bündeln nur `gleichartige`/`buendle` dort. Browser-Schritte zu „Was steht an“ rufen vor dem Klick `zeigeHinweis` (`e2e/hilfen.ts`).
- **Sprungziele von der Startseite:** Ziele tragen `data-ziel` und werden über `ZielMarkierung` hervorgehoben.
- **Hinweise folgen dem Stand:** Ändert ein Dienst den Stand einer Aufgabe oder eines Vertrags, führt er den Hinweis in derselben Transaktion nach (`fuehreAufgabenHinweisNachInTx`, `fuehreVertragsHinweisNachInTx`).
- **Weg der Neuvermietung:** Schritte und ihr Stand kommen aus `src/lib/neuvermietung/weg.ts`; den Stand eines Interessenten hebt nur `hebeStandAn` an; was im Vertrag fehlt, sagt `vertragsLuecken`.
- **Seitenkopf:** Aktionen stehen ohne eigene Hülle im `Seitenkopf` (Komponenten mit `ImSeitenkopf`); am Handy geht eine andere Hauptaktion nur über `kopfAktion="bevorzugt"`, höchstens eine je Seite. `beschreibung` ist die kurze Zeile, `erklaerung` der aufklappbare Text.
- **Filter und Stammdaten am Handy:** Filter stehen in `FilterKlappe` mit `filterMarken`, Stammdaten in `Datenliste`.
- **Auswertungen aus einer Rechnung:** Seite, PDF, REST und MCP nehmen `ladeAuswertung` und `stelleDar`; Achsen und Balken rechnet `src/lib/auswertungen/diagramm.ts`; Anteile der Selbstnutzung `selbstAnteile`.
- **Teilweise Kennzahlen:** Zähler und Nenner stammen aus denselben Einheiten; das Fehlende nennt `Kennzahl.umfang` – nur über `mitUmfang` bzw. `ueberVorhandene` (`src/lib/auswertungen/kennzahlen.ts`) –, `fehlt` wird nicht umgedeutet; ein neuer Grund bekommt sein Ziel in `eintragenHref`.
- **Kündigungstermin eines Vertrags:** Ob zu handeln ist, sagt allein `vertragsStand(…).handeln` (`src/lib/vertraege.ts`).
- **Adressen von Reitern nur über Funktionen:** `einheitReiterHref`, `einheitAbschnittHref`, `bearbeitenHref`, `formularHref`; nie `?reiter=…` von Hand (Wächter `src/lib/reiter-adressen.test.ts`). Browser-Schritte nutzen `mvReiter`/`einheitReiter`.
- **Formular im Seitenkopf jedes Reiters:** Nicht in `MV_FORMULARE` eintragen, sondern über `formularHref` verlinken; sonst wechselt Speichern den Reiter.
- **Dokumente filtern:** Filter über Dokumente mehrerer Orte nur in `src/server/dokumente/filter.ts`; das Jahr in der Datenbank nur über `dokumentImJahrBedingung`.
- **Ortsauswahl und Ortsvorschlag:** Mietverhältnisse stehen nur über `mvs` in `ortsOptionen` unter ihrer Einheit, nie als eigene Gruppe; Ortsvorschläge für E-Mails nur über `schlageOrteVor`.
- **Enge Reiterleisten am Handy:** Nur über `dicht` am Menüpunkt, nie über geänderte Abstände in `SegmentLeiste`.
- **Reiter im Browser-Durchlauf:** Sichtbarkeit mit `toBeInViewport({ ratio: 0.95 })` prüfen (die Leiste schneidet unten 1 px ab), Breiten per `boundingBox`; Klicks nach `page.goBack()` stehen in `expect(…).toPass()`.
- **Platz im Eingang des Mieter-Images:** Neue Upload-Wege dort rufen `pruefeEingangPlatz` vorab und in der Transaktion auf, umschlossen von `mitEingangVermerk` (`src/server/mieter-eingang.ts`); neue Upload-Tabellen kommen in die Funktion `mieter_eingang_bytes` und in `mieter-eingang-stand.ts`.
- **Druck nur zentral:** Druckregeln stehen nur in `src/app/globals.css`, Abschnitt „Druck“. Neue Bedienung außerhalb von `<nav>` und `buttonKlassen` trägt `data-nicht-drucken`, eine Auswahl-Navigation `data-druck-auswahl`. Text nur für den Ausdruck kommt über `data-druck-text`, nie als versteckter Text.
- **Nichts doppelt drucken:** Zeigt eine Seite dieselben Einträge in mehreren Gliederungen, druckt nur eine; die anderen tragen `data-nicht-drucken`, und ein `data-druck-text` sagt, was gedruckt ist.
- **Kinder von `spalten-*`:** kein eigenes `display` außer `flex` oder `grid` und keine Schatten, die über den Rand reichen (WebKit).
- **Neue Verschlüsselung mit `AUTH_SECRET`:** Eine neue Verwendung von secret-box oder `aktuelleSchluesselbasis` bekommt eine Zeile in der Tabelle „`AUTH_SECRET` geändert oder verloren“ in `docs/betrieb/sicherung.md`.
- **Formulare nie ohne Methode:** Jedes `<form>` trägt eine Server Action oder `method="post"`; GET nur für Suche und Filter mit Eintrag in `src/lib/formular/formular-methode.test.ts`. Fragt ein Formular nach Passwort, PIN oder Code, sperrt `useBereit` (`src/components/formular/bereit.ts`) den Absende-Knopf bis zur Hydrierung.
- **Frühe Klicks:** `NACHHOLEN`/`useNachholen` (`src/components/ui/nachholen.ts`) nur an Knöpfen, die etwas öffnen oder aufklappen, nie an Knöpfen, die schreiben, eine Datei wählen oder ein Fenster öffnen; jede neue Stelle steht in `src/lib/klick-nachholen.test.ts`.
- **Reiter sind immer Links,** auch wenn alle Inhalte schon geladen sind (`src/components/ui/reiter.tsx`).
- **Lange Listen mit Dialog je Zeile:** schlanke Zeilendaten an eine Client-Tabelle, Optionen einmal statt je Zeile (Muster `BuchungsTabelle`). Einen Kontext um die ganze Seite ändert man beim ersten Mal nur in `startTransition`.
- **`loading.tsx` gilt auch für Unterseiten:** Bekommt eine Liste eine Detailseite `[id]` mit 404, darf ihr Ordner kein `loading.tsx` haben (sonst wird aus 404 eine 200).
- **Vorgang nur über `zuordnen.ts`:** Wer Ort oder Vorgang einer E-Mail oder eines Dokuments schreibt, nutzt `bestimmeVorgangInTx` (`src/server/vorgang/zuordnen.ts`); was zusammenpasst, sagen nur `passtZumOrt` und `anPassendemOrt`. Eine neue Vorgangsart ergänzt gemeinsam: Spalte an `Email` und `Dokument`, beide CHECKs, `VORGANG_FELD`, `LADEN` in `src/server/vorgang/laden.ts` und `rechte.ts`.
- **Monat und Auswahl nur über Bausteine:** Monat und Jahr über `Monatsfeld`, nie `<input type="month">`; Auswahlfelder über `Auswahl`, kein nacktes `<select>`.
- **Horcher in Fenstern früh anmelden:** Tastatur-Horcher und Meldungen an den Wächter für ungespeicherte Änderungen laufen in `useLayoutEffect`, nicht in `useEffect`.
- **Browser-Durchlauf vor der Hydrierung:** Bereitschaft nur über `warteAufHydrierung` prüfen; Schritte vor der Hydrierung nur über `vorDerHydrierung`, `sendeOhneReact` (`e2e/fixtures.ts`) und `ladeUnfertig` (`e2e/hilfen.ts`); verzögertes Laden im Mieter-Image nur mit `serviceWorkers: "block"`.
- **Browser-Durchlauf nach dem Speichern:** Vor einem `goto` nach dem Speichern im Detailfeld `warteAufGeschlossen` aufrufen, nach dem Hochladen eines Dokuments `ladeHoch` (`e2e/hilfen.ts`).
- **Gruppe `browser` klein halten:** Hierher kommt nur, was zwischen Browsern abweicht. Welche Gruppe in welchen Browsern läuft, steht nur in `browserFuer` (`e2e/lauf-logik.mjs`).
- **Testdaten mit fester Id-Vorsilbe:** Entscheidet bei Gleichstand die Id über die Reihenfolge, keine zufällige UUID einsetzen.

## Sparsam mit Kontext arbeiten

- Erst suchen (Grep/Glob), dann gezielt lesen. Keine ganzen Verzeichnisse und keine generierten Dateien lesen (`node_modules`, `.next`, `src/generated`, Lock-Datei).
- Vorhandene Bausteine verwenden statt neu schreiben: Formularfelder, Tabellen, Dialoge unter `src/components/ui/`, Dienst-Helfer unter `src/server/`.
- Befehlsausgaben filtern: nur Fehler und die Zusammenfassung ansehen (`npm test 2>&1 | tail -n 30`).
- Während der Arbeit nur betroffene Tests und die Typprüfung; die volle Prüfung einmal am Ende.
- Kleine Dateien mit einer Aufgabe. Wird eine Datei länger als etwa 300 Zeilen, teilen.
- Berichte kurz: was gebaut, was geprüft (mit Ergebnis), was nicht geprüft, bekannte Schwächen, Commit.
- In Git Bash keine parallelen Schritte der Form `cd X && (…) & befehl`: der zweite Befehl läuft im Ausgangsordner (so lief einmal eine Prüfung im Hauptrepo). Jeden Befehl mit eigenem `cd` oder als eigenen Hintergrundaufruf starten.
- `ansehen.mjs` aus Git Bash braucht `MSYS_NO_PATHCONV=1`, sonst wird `/pfad` zu `C:/Program Files/Git/pfad`; aus PowerShell nicht nötig.

## Abweichungen von den übergreifenden Vorgaben

- **KI-Auswertung per API:** Eine Abrechnung oder ein Dokument an die KI zu senden ist eine nach außen wirkende Aktion, ist hier aber über die REST-API mit Schreib-Key erlaubt (Wunsch des Eigentümers vom 18.12.2026). Über MCP bleibt sie gesperrt.
- **Passwort-Anmeldung für Mieter:** Mieter melden sich mit E-Mail und Passwort an (Wunsch des Eigentümers vom 18.12.2026). Alle anderen Konten bleiben bei GitHub und Google.
- **KI-Endpunkte dürfen auf Adressen im eigenen Netz zeigen (nur durch Administratoren einstellbar):** Die Basisadresse eines OpenAI-kompatiblen KI-Endpunkts darf `localhost` und private Adressen enthalten, damit lokale Modelle (Ollama, LM Studio) nutzbar sind. Ausgleich: nur ADMIN über die Web-Sitzung, nur http/https, keine Zugangsdaten in der Adresse, keine Weiterleitungen, Zeit- und Größenlimit (Entwurf Abschnitt 7).
- **Repository:** liegt vorerst auf GitHub, bis es im Brain ein Topic mit Repo gibt.
- **Force-Push auf `deploy`:** Der Branch `deploy` wird vom Workflow `.github/workflows/images.yml` nach jedem fertigen Image per Force-Push auf den gebauten Commit nachgezogen. Das ist die einzige Ausnahme von „kein Force-Push“ und gilt nur für diesen Branch; von Hand wird `deploy` nie geschoben.
