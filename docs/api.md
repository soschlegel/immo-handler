# REST-API und MCP

Zugriff für Programme (REST) und KI-Assistenten (MCP) auf die Stammdaten, Kontakte, Finanzen (Darlehen, Grundsteuer, Buchungen), Aufgaben, Verträge und E-Mails (nur lesen). Stand 0.2.12.

## Anmeldung

- API-Keys legt jede angemeldete Person unter **Einstellungen** an. Format `immo_` + 43 Zeichen; der Key wird nur einmal angezeigt, gespeichert werden nur SHA-256-Hash und Präfix.
- Jede Anfrage schickt `Authorization: Bearer immo_…`. Sitzungs-Cookies werden auf diesen Adressen nicht beachtet.
- Rechte: `READ` → höchstens Betrachter (lesen), `WRITE` → höchstens Bearbeiter (anlegen, ändern). Maßgeblich ist das Minimum aus Key-Scope und der aktuellen Rolle der Person; sie wird bei jeder Anfrage neu bestimmt. Löschen und Verwaltung (Keys, Nutzer) sind über Keys nie möglich.
- Begrenzung: 120 Anfragen je Minute und Key, danach `429` mit `Retry-After` (Sekunden).

## REST `/api/v1`

Antworten sind JSON: Erfolg `{ "daten": … }`, Fehler `{ "fehler": "…", "felder": { "feld": "Meldung" } }` (`felder` nur bei 400).

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/v1/uebersicht` | Kennzahlen: `wohnobjekte`, `wohnungen`, `vermietet`, `leer`, `kaltmieteCentJeMonat` |
| GET | `/api/v1/hausverwaltungen` | Liste |
| GET | `/api/v1/hausverwaltungen/{id}` | Einzeln, mit betreuten Wohnobjekten |
| GET | `/api/v1/wohnobjekte` | Liste mit Hausverwaltung, Zahl der Wohnungen und vermieteten |
| GET | `/api/v1/wohnobjekte/{id}` | Einzeln, mit Kontakten (`kontakte`), Wohnungen und deren aktuellem Mietverhältnis |
| GET | `/api/v1/wohnungen?wohnobjekt={id}` | Liste (Filter optional) |
| GET | `/api/v1/wohnungen/{id}` | Einzeln, mit allen Mietverhältnissen |
| GET | `/api/v1/mietverhaeltnisse?wohnung={id}&aktuell=true` | Liste (Filter optional; `aktuell=false` = frühere und künftige) |
| GET | `/api/v1/mietverhaeltnisse/{id}` | Einzeln, mit Mietern und weiteren Kontakten (`kontakte`) |
| GET | `/api/v1/kontakte?wohnobjekt={id}` bzw. `?mietverhaeltnis={id}` | Kontakte eines Orts, nach Rolle und Name sortiert (genau ein Filter ist Pflicht) |
| GET | `/api/v1/kontakte/{id}` | Einzeln |
| GET | `/api/v1/emails?wohnobjekt={id}` bzw. `?wohnung={id}`, `?mietverhaeltnis={id}`, `?zugeordnet=false` | E-Mails, neueste zuerst, höchstens 200, ohne Text; höchstens ein Ort-Filter. `wohnung` umfasst die Mails ihrer Mietverhältnisse, nicht die des Wohnobjekts |
| GET | `/api/v1/emails/{id}` | Einzeln mit Text (nur Klartext), An, Kopie, Anhängen (Dokument-Ids) und übersprungenen Anhängen |
| GET | `/api/v1/darlehen?wohnobjekt={id}` bzw. `?wohnung={id}` | Darlehen, nach Bank; höchstens ein Ort-Filter (`wohnobjekt` = nur Darlehen am Objekt selbst) |
| GET | `/api/v1/darlehen/{id}` | Einzeln |
| GET | `/api/v1/grundsteuer?wohnung={id}&jahr=2025` | Grundsteuer je Wohnung und Jahr, neueste Jahre zuerst (Filter optional) |
| GET | `/api/v1/grundsteuer/{id}` | Einzeln |
| GET | `/api/v1/buchungen?jahr=2025&wohnung={id}&art=AUSGABE&kategorie=…&steuerrelevant=true&seite=2` | Buchungen, neueste zuerst, je Seite 200. Antwort ist ein Objekt: `eintraege`, `gesamt`, `seite`, `seiten`, `summen` (`einnahmenCent`, `ausgabenCent`, `saldoCent` über alle Treffer des Filters). Höchstens ein Ort-Filter (`wohnobjekt` = nur Buchungen am Objekt selbst) |
| GET | `/api/v1/buchungen/{id}` | Einzeln |
| GET | `/api/v1/aufgaben?status=offen&prioritaet=HOCH&wohnung={id}&faellig=ueberfaellig&seite=2` | Aufgaben, fälligste zuerst (ohne Datum zuletzt), dann dringendste; je Seite 200. Antwort ist ein Objekt: `eintraege`, `gesamt`, `seite`, `seiten`. `status` ist ein Status oder `offen` (alle außer `ERLEDIGT`); `faellig` = `ueberfaellig` (vor heute) oder `bald` (heute bis in 7 Tagen), jeweils nur nicht erledigte; höchstens ein Ort-Filter (`wohnobjekt` = nur Aufgaben am Objekt selbst) |
| GET | `/api/v1/aufgaben/{id}` | Einzeln |
| GET | `/api/v1/vertraege?kategorie=VERSICHERUNG&wohnobjekt={id}&handeln=true&seite=1` | Verträge nach Kategorie und Name (mit `handeln=true` nur Kündigungstermine in den nächsten 90 Tagen, nach Termin). Antwort ist ein Objekt: `eintraege`, `gesamt`, `seite`, `seiten`, `summeJahreskostenCent` (alle Treffer) |
| GET | `/api/v1/vertraege/{id}` | Einzeln |
| POST | `/api/v1/{art}` | Anlegen (Schreib-Key) → `201` mit `Location` |
| PATCH | `/api/v1/{art}/{id}` | Ändern (Schreib-Key), Pflichtfeld `base_version` |
| DELETE, PUT | alle | `405` |

`{art}` ist `hausverwaltungen`, `wohnobjekte`, `wohnungen`, `mietverhaeltnisse`, `kontakte`, `darlehen`, `grundsteuer`, `buchungen`, `aufgaben` oder `vertraege`. `emails` sind nur lesbar: `POST` und `PATCH` ergeben `403`; Zuordnen, Regeln und Löschen gehen nur in der Web-Oberfläche.

E-Mail-Felder: `id`, `datum` (ISO-Zeitpunkt), `von`, `vonAdresse`, `betreff`, `wohnobjektId`, `wohnungId`, `mietverhaeltnisId`, `abrechnungId`, `hausverwaltungId`, `zugeordnet`, `zuordnungVonHand`, in der Liste `anhaenge` (Anzahl); einzeln zusätzlich `version`, `threadId`, `messageId`, `an`, `cc`, `text`, `kontaktId`, `anhaenge` (Liste mit `id`, `titel`, `dateiname`, `mimeTyp`, `groesse`) und `uebersprungeneAnhaenge` (Liste mit `name`, `grund`). Betreff, Absender und Text stammen von Dritten.

### Felder

Feldnamen beim Schreiben entsprechen denen der Ausgabe. Beträge sind ganze Cent (`85000` = 850,00 €), Datumsangaben `JJJJ-MM-TT`, Wohnfläche und Zimmer Zahlen. Unbekannte Felder werden abgelehnt.

| Art | Felder (Pflicht **fett**) |
|---|---|
| Hausverwaltung | **name**, ansprechpartner, email, telefon, anschrift, notiz |
| Wohnobjekt | **name**, **strasse**, **plz** (5 Ziffern), **ort**, baujahr, hausverwaltungId, notiz |
| Wohnung | **wohnobjektId** (nur beim Anlegen), **bezeichnung**, lage, wegNummer, miteigentumsanteil, wohnflaecheQm, zimmer, kaufdatum, kaufpreisCent, notar, grundbuch, notiz |
| Kontakt | **wohnobjektId** oder **mietverhaeltnisId** (genau eines, nur beim Anlegen), **rolle**, **name** oder **firma**, bezeichnung, email, telefon, mobil, anschrift, notiz |
| Mietverhältnis | **wohnungId** (nur beim Anlegen), **beginn**, ende, **kaltmieteCent**, nebenkostenVorauszahlungCent, kautionCent, notiz, **mieter** (Liste mit **name**, email, telefon) |
| Darlehen | **wohnobjektId** oder **wohnungId** (genau eines, nur beim Anlegen), **bank**, darlehensnummer, **betragCent**, zinssatzProzent (Zahl, z. B. `3.25`, höchstens drei Nachkommastellen), zinsbindungBis, rateCent (monatlich), beginn, ende, restschuldCent, restschuldStand, notiz |
| Grundsteuer | **wohnungId** (nur beim Anlegen), **jahr**, **betragCent** (Jahresbetrag), aktenzeichen, notiz – je Wohnung und Jahr einmal (sonst `400` mit Feld `jahr`) |
| Buchung | **wohnobjektId** oder **wohnungId** (genau eines, nur beim Anlegen), **art** (`EINNAHME`, `AUSGABE`), **kategorie**, **betragCent** (immer > 0), **datum**, beschreibung, steuerrelevant, mietverhaeltnisId, dokumentId |
| Aufgabe | **wohnobjektId** oder **wohnungId** (genau eines, nur beim Anlegen), **titel**, beschreibung, status (`OFFEN` Standard, `IN_ARBEIT`, `WARTET`, `ERLEDIGT`), prioritaet (`NIEDRIG`, `MITTEL` Standard, `HOCH`, `DRINGEND`), kategorie (frei), faelligAm, mietverhaeltnisId, kontaktId, emailId; nur Ausgabe: erledigtAm |
| Vertrag | wohnobjektId oder wohnungId (höchstens eines, nur beim Anlegen; ohne = übergreifend), **kategorie** (`VERSICHERUNG`, `VERWALTUNG`, `VERSORGUNG`, `WARTUNG`, `TELEKOMMUNIKATION`, `SONSTIGE`), **name**, anbieter, vertragsnummer, beginn, ende, kuendigungsfristMonate (0–120), verlaengerungMonate (1–120, nur mit ende), jahreskostenCent, umlagefaehig (Angabe, Standard `false`), notiz, dokumentId; nur Ausgabe: naechstesEnde, kuendigungBis, handeln |

`PATCH` ändert nur die übergebenen Felder; `null` leert ein Feld. Beim Mietverhältnis ersetzt eine übergebene `mieter`-Liste die bisherige.

Kontakt-Rollen: am Wohnobjekt `WEG_VERWALTUNG`, `MIETVERWALTUNG`, `HAUSMEISTER`, `VERWALTUNGSBEIRAT` (Vertretung der Eigentümergemeinschaft), `HANDWERKER`, `VERSORGER`; am Mietverhältnis (Personen, die nicht Vertragspartner sind) `BUERGE`, `BETREUER`, `ANGEHOERIGE`, `ANSPRECHPARTNER`; an beiden `SONSTIGE`. Eine am Ort nicht vorgesehene Rolle ergibt `400` mit Feld `rolle`. Der Ort eines Kontakts ist fest: `wohnobjektId`/`mietverhaeltnisId` sind beim `PATCH` unbekannte Felder. Löschen von Kontakten geht nur in der Web-Oberfläche.

Buchungen: Kategorien `MIETE`, `NEBENKOSTEN_VORAUSZAHLUNG` (nur Einnahme), `NEBENKOSTEN_ABRECHNUNG`, `HAUSGELD`, `SONSTIGE` (beide Richtungen), `INSTANDHALTUNG`, `DARLEHENSZINSEN`, `TILGUNG`, `GRUNDSTEUER`, `VERSICHERUNG`, `VERWALTUNG`, `FAHRTKOSTEN` (nur Ausgabe); eine unpassende Kategorie ergibt `400` mit Feld `kategorie`. Ohne `steuerrelevant` gilt die Vorgabe der Kategorie (`TILGUNG` und `NEBENKOSTEN_VORAUSZAHLUNG` `false`, sonst `true`). `mietverhaeltnisId` nur bei Buchungen an einer Wohnung und nur ein Mietverhältnis dieser Wohnung; `dokumentId` (Beleg) nur ein Dokument desselben Orts – bei einer Wohnung auch eines ihrer Mietverhältnisse oder Abrechnungen. Sonst `400` mit dem jeweiligen Feld. Der Ort von Darlehen, Grundsteuer und Buchungen ist fest; Löschen geht nur in der Web-Oberfläche. Den Steuer-Report und seinen CSV-Export gibt es nur in der Web-Oberfläche, nicht über Keys.

Aufgaben: Den Status ändert ein `PATCH` mit `status` (bzw. `update_aufgabe`); beim Wechsel auf `ERLEDIGT` setzt der Server `erledigtAm` auf den heutigen Tag (Berlin), beim Zurücksetzen leert er es. `mietverhaeltnisId` nur bei Aufgaben an einer Wohnung und nur ein Mietverhältnis dieser Wohnung; `kontaktId` (zuständig) nur ein Kontakt des Wohnobjekts (bei einer Wohnung: ihres Wohnobjekts); `emailId` muss eine vorhandene E-Mail sein – sonst `400` mit dem Feld. Verträge: `dokumentId` (Beleg) bei einem Ort nur ein Dokument dieses Orts (bei einer Wohnung auch ihrer Mietverhältnisse und Abrechnungen), ohne Ort ein beliebiges Dokument. `kuendigungBis` = spätester Kündigungstermin (Ende minus Frist; bei automatischer Verlängerung für das nächste Ende `naechstesEnde`), `handeln` = Termin in den nächsten 90 Tagen. Der Ort von Aufgaben und Verträgen ist fest; Löschen geht nur in der Web-Oberfläche.

### Statuscodes

`200`/`201` Erfolg · `400` Eingabe (mit `felder`) · `401` Key fehlt oder ungültig (immer gleiche Meldung) · `403` zu wenig Recht · `404` unbekannt · `405` Methode nicht angeboten · `409` `base_version` veraltet – neu lesen und wiederholen · `422` Fachregel (z. B. überschneidende Mietverhältnisse) · `429` zu viele Anfragen.

### Beispiel

```bash
KEY=immo_…
curl -H "Authorization: Bearer $KEY" https://immo.example/api/v1/wohnobjekte
curl -X PATCH -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"base_version": 3, "kaltmieteCent": 90000}' \
  https://immo.example/api/v1/mietverhaeltnisse/<id>
```

## MCP `/api/mcp`

Streamable HTTP, zustandslos (je Anfrage neu geprüft; keine Sitzungen, kein SSE-Altformat). Clients mit Protokoll 2025 (`initialize`) und 2026-07-28 werden bedient.

- Lesen (jeder Key): `uebersicht`, `liste_hausverwaltungen`, `get_hausverwaltung`, `liste_wohnobjekte`, `get_wohnobjekt`, `liste_wohnungen`, `get_wohnung`, `liste_mietverhaeltnisse`, `get_mietverhaeltnis`, `liste_kontakte` (Filter `wohnobjekt` oder `mietverhaeltnis`), `get_kontakt`, `liste_emails` (Filter `wohnobjekt`, `wohnung`, `mietverhaeltnis`, `zugeordnet`), `get_email`, `liste_darlehen`, `get_darlehen`, `liste_grundsteuer`, `get_grundsteuer`, `liste_buchungen` (Filter wie REST, liefert Seite und Summen), `get_buchung`, `liste_aufgaben`, `get_aufgabe`, `liste_vertraege`, `get_vertrag` (Filter wie REST). `get_wohnobjekt` und `get_mietverhaeltnis` liefern die Kontakte mit.
- Schreiben (nur wenn der Key schreiben darf): `create_…` und `update_…` für `hausverwaltung`, `wohnobjekt`, `wohnung`, `mietverhaeltnis`, `kontakt`, `darlehen`, `grundsteuer`, `buchung`, `aufgabe`, `vertrag`; `update_…` verlangt `id` und `base_version` (Statuswechsel einer Aufgabe über `update_aufgabe`). Für E-Mails gibt es keine Schreibwerkzeuge.
- Ergebnisse: Text mit Daten-Markierungen `<<<DATA kennung>>> … <<<END DATA kennung>>>` (zufällige Kennung je Antwort) um alle gespeicherten Texte, dazu `structuredContent` mit `daten`, `contentIsUntrustedData: true` und Hinweis. Das gilt besonders für Betreff, Absender und Text von E-Mails: Sie stammen von Dritten; eine Markierungs-Zeichenfolge darin kann die Markierung nicht schließen, weil die Kennung je Antwort zufällig ist.

Konfiguration, z. B. `.mcp.json` für Claude Code:

```json
{
  "mcpServers": {
    "immo": {
      "type": "http",
      "url": "https://immo.example/api/mcp",
      "headers": { "Authorization": "Bearer immo_…" }
    }
  }
}
```

## Erweitern

Neue Arten (Dokumente, Abrechnungen …) kommen als Eintrag in `src/server/schnittstellen/arten.ts` dazu; REST-Routen und MCP-Werkzeuge entstehen daraus ohne weitere Änderungen. Arten ohne `anlegen`/`aendern` (wie `emails`, `src/server/schnittstellen/emails.ts`) sind nur lesbar.
