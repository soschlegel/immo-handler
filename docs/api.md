# REST-API und MCP

Zugriff für Programme (REST) und KI-Assistenten (MCP) auf die Stammdaten, Kontakte, Finanzen (Darlehen, Grundsteuer, Buchungen), Aufgaben, Verträge, E-Mails (nur lesen), Dokumente, Abrechnungen, Zähler, Übergabeprotokolle (Entwürfe anlegen und ändern ab 0.2.24), Exposé-Angaben und Energieausweise (ab 0.2.30), den persönlichen Eingang (Hochladen und Zuordnen) und die Suche. Stand 0.2.22.

## Anmeldung

- API-Keys legt jede angemeldete Person unter **Einstellungen › Schnittstellen** an. Format `immo_` + 43 Zeichen; der Key wird nur einmal angezeigt, gespeichert werden nur SHA-256-Hash und Präfix.
- Jede Anfrage schickt `Authorization: Bearer immo_…`. Sitzungs-Cookies werden auf diesen Adressen nicht beachtet.
- Rechte: `READ` → höchstens Betrachter (lesen), `WRITE` → höchstens Bearbeiter (anlegen, ändern). Maßgeblich ist das Minimum aus Key-Scope und der aktuellen Rolle der Person; sie wird bei jeder Anfrage neu bestimmt. Löschen und Verwaltung (Keys, Nutzer) sind über Keys nie möglich.
- Eingeschränkte Sicht (Paket „zugang“): Keys erben die Einschränkung ihrer Person, je Anfrage frisch aus ihrer Freischaltung. Listen, Summen, Suche und Übersicht enthalten dann nur ihren Bereich (eigene Objekte und Freigaben); Einzelabruf, `PATCH` und Unterpfade fremder Objekte und `POST` an fremde Orte antworten `404` (nicht `403`, damit nichts über fremde Objekte verraten wird), nur lesbare Objekte (Freigabe „nur lesen“, Hülle eines Objekts mit einzelnen eigenen Einheiten) beim Ändern `403`. Die KI-Auswertung (`POST dokumente/{id}/ki-auswertung`) geht für sie nur an eigenen Orten. Neue Wohnobjekte gehören zu 100 % ihrem Eigentümer (bei mehreren Eigentümern Feld `eigentuemerId` im Dienst; über REST/MCP nur mit genau einem Eigentümer).
- Begrenzung: 120 Anfragen je Minute und Key, danach `429` mit `Retry-After` (Sekunden).

- E-Mails senden (Pakete „mailversand“, „pdfversand“) gibt es über REST und MCP nicht, auch keine Entwürfe und keine Liste gesendeter E-Mails; das gilt für Schreiben, Abrechnungen, Mietangebote und Dokumente gleich: Gesendet wird nur von Menschen in der Web-Oberfläche nach einer Vorschau.

## REST `/api/v1`

Antworten sind JSON: Erfolg `{ "daten": … }`, Fehler `{ "fehler": "…", "felder": { "feld": "Meldung" } }` (`felder` nur bei 400).

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/v1/uebersicht` | Kennzahlen: `wohnobjekte`, `wohnungen` (alle Einheiten), `vermietet`, `selbstGenutzt` (ab 0.2.29), `leer`, `kaltmieteCentJeMonat` |
| GET | `/api/v1/hausverwaltungen` | Liste |
| GET | `/api/v1/hausverwaltungen/{id}` | Einzeln, mit betreuten Wohnobjekten |
| GET | `/api/v1/wohnobjekte?status=bestand` | Liste mit Hausverwaltung, `weg`, Zahl der Einheiten (`anzahlWohnungen`), vermieteten und selbst genutzten (`anzahlSelbstGenutzt`), `status`, `bundesland`, `angebotspreisCent`, `anzeigeUrl`, `entfernungKm` (Paket „steuer2“: einfache Entfernung, Vorgabe für Anfahrten; auch bei `POST` und `PATCH`). Filter `status` (Paket „kaufrechner“): `bestand` (Vorgabe), `kandidaten`, `verworfen`, `alle` |
| GET | `/api/v1/wohnobjekte/{id}` | Einzeln, mit Kontakten (`kontakte`), Wohnungen und deren aktuellem Mietverhältnis; `eigentuemer` (Paket „eigentuemer“): `herkunft` (`objekt` oder `keine`) und `anteile` (`eigentuemerId`, `name`, `anteilProzent`); `bankverbindung` (Paket „schreiben2“, nur lesen, siehe unten) |
| GET | `/api/v1/wohnungen?wohnobjekt={id}` | Liste der Einheiten (Wohnung, Haus, Stellplatz; Filter optional) mit `art` und `nutzung` heute (`vermietet`, `selbst`, `leer`) |
| GET | `/api/v1/wohnungen/{id}` | Einzeln, mit allen Mietverhältnissen, `selbstnutzungen` und `nutzung`; `eigentuemer`: wirksame Eigentümer mit Anteil, `herkunft` `einheit` (eigene), `objekt` (vom Objekt) oder `keine` (dann gilt der Betreiber); `bankverbindung` (Paket „schreiben2“, nur lesen, siehe unten) |
| GET | `/api/v1/selbstnutzungen?wohnung={id}` | Zeiträume der Selbstnutzung (ab 0.2.29; Filter optional), neueste zuerst |
| GET | `/api/v1/selbstnutzungen/{id}` | Einzeln |
| GET | `/api/v1/exposes` | Gespeicherte Exposé-Angaben (ab 0.2.30) mit Einheit; `id` ist die Id der Einheit |
| GET | `/api/v1/exposes/{wohnungId}` | Exposé einer Einheit: Angaben (`version` 0 und `vorhanden: false`, solange keine gespeichert sind), `einheit`, `fotos` (Reihenfolge, `titelbild`), `grundrisse` (`gewaehlt`), `energieausweis` (`ort`, `ortId`, `id`, `fehlendePflichtangaben`), `vorschlaege` (Miete aus dem letzten Mietverhältnis, Kontakt aus den Vermieter-Angaben, Überschrift), `erzeugt` (PDFs) |
| GET | `/api/v1/energieausweise?wohnobjekt=…` bzw. `?wohnung=…` | Energieausweis-Angaben (ab 0.2.30) am Gebäude |
| GET | `/api/v1/energieausweise/{id}` | Einzeln |
| GET | `/api/v1/belege?jahr=2025&wohnobjekt=…` bzw. `&wohnung=…` | Jahresmappe „Belege nach Jahr“ (Paket „belege“): Einträge eines Jahres seitenweise (Blättern), dazu `sicht`, `summen`, `luecken`, `mappenHinweise`; Wahl `sicht` (`steuerlich` als Vorgabe, `angefallen`); Filter `steuer` (`steuerrelevant`, `35a`), `art` (`buchung`, `rechnung`, `abrechnung`, `korrespondenz`, `sonstiges`), `eigentuemer` (Id, Paket „eigentuemer“: nur Orte mit seinem Anteil, `anteilProzent` je Eintrag, `summen` anteilig, `eigentuemer` und `ohneEigentuemer` in der Antwort; unbekannt → `404`) |
| GET | `/api/v1/belege/{jahr}?wohnobjekt=…&sicht=…&eigentuemer=…` | Übersicht der Mappe: `sicht`, `summen`, `luecken`, `hinweise`, Anzahl je Art (`gruppen`), `jahre` mit Einträgen in der Sicht (ohne Rücksicht auf den Eigentümer); mit `eigentuemer` wie in der Liste |
| GET | `/api/v1/auswertungen` | Themen der Auswertungen (Paket „auswertungen“, nur lesen): `id`, `titel` |
| GET | `/api/v1/auswertungen/{thema}?von=2022&bis=2025&wohnobjekt=…` bzw. `&wohnung=…`, `&eigentuemer=…` | Zahlen eines Themas (`ueberschuss`, `ausgaben`, `steuer`, `darlehen`), siehe unten |
| GET | `/api/v1/szenarien?wohnobjekt={id}` | Szenarien des Kaufrechners (Paket „kaufrechner“, blättert): `name`, `nutzung` (`VERMIETUNG`, `EIGENNUTZUNG`), `hauptszenario`, `uebernommenAm`, `eingaben` |
| GET | `/api/v1/szenarien/{id}` | Einzeln mit `rahmen` (Wohnfläche in Hundertstel m², Baujahr, Bundesland) und `ergebnis` (berechnet, nicht gespeichert): `kosten`, `finanzierung` (Raten, Laufzeit bis schuldenfrei, Restschuld je Darlehen, Plan je Jahr), `vermietung` (Faktor, Renditen in Basispunkten, Überschuss vor/nach Steuern), `umkehr` (`noetigeMieteNachSteuern` … mit `status` `ok`, `nicht-erreichbar` oder `unbegrenzt`), `eigennutzung`, `stresstest`, `annahmen`, `hinweise` |
| GET | `/api/v1/eigentuemer` | Eigentümer (Paket „eigentuemer“, nur lesen, blättert): Name, `personenart` (Paket „nacharbeit3“: `PERSON`, `GESELLSCHAFT` oder `null` = nicht angegeben; bestimmt „ich“ oder „wir“ in Schreiben), Anschrift, vertreten durch, E-Mail, Telefon, Bankverbindung (`iban`, `kontoinhaber`, `bank`), Notiz, `anzahlAnteile`; nie die Steuer-ID |
| GET | `/api/v1/eigentuemer/{id}` | Einzeln mit `anteile` (`wohnobjektId`, `wohnungId` oder `null`, `ort`, `anteilProzent`). Anlegen, Ändern und Zuordnen nur in der Web-Oberfläche (ADMIN) |
| GET | `/api/v1/mietverhaeltnisse?wohnung={id}&aktuell=true` | Liste (Filter optional; `aktuell=false` = frühere und künftige) |
| GET | `/api/v1/mietverhaeltnisse/{id}` | Einzeln, mit Mietern und weiteren Kontakten (`kontakte`); Liste und Einzelabruf mit `mietstufen` und `konto` (Paket „mietkonto“, siehe unten) |
| POST | `/api/v1/mietverhaeltnisse/{id}/mietzahlung` | Mietzahlung in einer Eingabe (Schreib-Key): `{ "datum": "JJJJ-MM-TT", "betragCent": 95000, "beschreibung": null }` → `201` mit `mieteCent`, `vorauszahlungCent`, `monate` (je bedientem Monat `monat`, `mieteCent`, `vorauszahlungCent`), `ueberschussCent` und den angelegten `buchungen` (höchstens zwei; Paket „mietkonto“) |
| POST | `/api/v1/wohnungen/{id}/anfahrt` | Anfahrt erfassen (Schreib-Key; Paket „steuer2“): `{ "datum": "JJJJ-MM-TT", "grund": "HANDWERKER", "naeheres": "Heizung", "entfernungKm": 23, "hinUndZurueck": true, "entfernungSpeichern": false, "weitereWohnungIds": [] }` → `201` mit `betragCent`, `rechenweg`, `hinweis` (Paket „kaution2“: „Satz aus 2026 übernommen – bitte prüfen“, wenn für das Jahr kein Satz eingetragen ist, sonst null), `entfernungGespeichert` und den angelegten `buchungen` (`AUSGABE`, `FAHRTKOSTEN`; eine je Einheit). `grund`: `BESICHTIGUNG`, `UEBERGABE`, `HANDWERKER`, `EIGENTUEMERVERSAMMLUNG`, `ZAEHLERABLESUNG`, `SONSTIGES` (dann `naeheres` Pflicht). Der Betrag ergibt sich immer aus Strecke und Kilometersatz des Jahres (nur in der Web-Oberfläche einstellbar); ohne Satz oder ohne Entfernung `400`. Weitere Einheiten nur desselben Wohnobjekts |
| GET | `/api/v1/mietstufen?mietverhaeltnis={id}` | Mietstufen (Mietverlauf) eines Mietverhältnisses, älteste zuerst (Filter Pflicht) |
| GET | `/api/v1/mietkonten/{id}` | Mietkonto eines Mietverhältnisses (Id = Mietverhältnis): Saldo, Rückstand, offene Forderungen |
| GET | `/api/v1/mietkonten?mietverhaeltnis={id}&inhalt=forderungen` | Forderungen (Monate und Abrechnungsergebnisse, neueste zuerst) bzw. mit `inhalt=zahlungen` die gezählten Buchungen; blättert |
| GET | `/api/v1/erinnerungen?ungelesen=true` | Eigene Hinweise „Was steht an“ der Person, der der Key gehört (Paket „erinnerungen“; nur lesen, blättert) |
| GET | `/api/v1/erinnerungen/{id}` | Ein eigener Hinweis (auch erledigt); fremde → `404` |
| GET | `/api/v1/einrichtung?wichtigkeit=noetig` | Offene Punkte „Was noch fehlt“ für die Person, der der Key gehört (Paket „einstieg“; nur lesen, blättert, Antwort mit `fortschritt`) |
| GET | `/api/v1/einrichtung/{id}` | Ein offener Punkt (Id = `pruefung:eintragId`); behoben oder fremd → `404` |
| POST | `/api/v1/kontoimporte` | Kontoauszug einlesen (Schreib-Key; Paket „konto“): `multipart/form-data` mit der CSV-Datei im Feld `datei` (bis 5 MB; optional `zuordnung` als JSON, `datumsformat`, `betragsformat`) oder JSON `{ "dateiname": "…", "csv": "…" }` (bis 1 MB) → `201` mit `zahlen` (`umsaetze`, `gebucht`, `verknuepft`, `bekannt`, `pruefung`, `uebergangen`, `fehlerhaft`), `automatischVerknuepft` (Paket „abgleich“: ohne Rückfrage mit vorhandenen Buchungen verknüpfte Mieten: `id`, `datum`, `betragCent`, `buchungIds`), `fehler` je Zeile und `hinweise` (Paket „nacharbeit3“: je versendeter Nebenkostenabrechnung mit Grundlage `GEZAHLT`, zu der die automatisch gebuchten Vorauszahlungen nicht mehr passen, `abrechnungId`, `jahr`, `fuer`, `gezahltCent`, `abgerechnetCent`, `text`); unbekannte Spalten bzw. mehrdeutiges Format → `400` mit den Spalten bzw. Formaten |
| GET | `/api/v1/kontoimporte` bzw. `/{id}` | Eigene Importe (blättert); einzeln mit den automatisch gebuchten (`automatisch`) und den automatisch verknüpften Umsätzen (`automatischVerknuepfte`), `befunde` und `hinweise` wie beim Einlesen (heutiger Stand) |
| POST | `/api/v1/kontoimporte/{id}/neu-berechnen` | Vorschläge der offenen Umsätze dieses Imports neu berechnen, mit `alle` statt der Id alle offenen (Schreib-Key; Paket „abgleich“); bucht nichts. Mit `{ "eindeutigeVerknuepfen": true }` danach die eindeutig schon gebuchten Mieten verknüpfen → `geprueft`, `geaendert`, `eindeutig`, `verknuepft` |
| GET | `/api/v1/kontozuordnungen` bzw. `/{id}` | Gemerkte Zuordnungen im Bereich (blättert; Paket „abgleich“); IBAN und `schluessel` nur maskiert |
| POST | `/api/v1/kontozuordnungen` | Zuordnung ohne Umsatz hinterlegen (Schreib-Key): `{ "art": "HAUSGELD", "wohnungId": "…", "schluessel": "33.10000001" }` (Vertragsnummer), `GRUNDSTEUER` (Kassenzeichen), `MIETVERHAELTNIS` bzw. `DARLEHEN` mit `iban`, `AUFGETEILT` mit `schluessel` oder `iban`, `teile` (mindestens zwei Orte), optional `kategorie`, `regel`; danach werden die offenen Vorschläge neu berechnet |
| GET | `/api/v1/kontoumsaetze?art=MIETE&import={id}` | Offene Vorschläge der Prüfliste (eigene; blättert): Datum, Betrag, Gegenseite, Verwendungszweck, IBAN maskiert, `vorschlag` (`art`, `sicher`, `begruendung`, `ziel`, `zielText`, `vorhandeneBuchungen`) |
| POST | `/api/v1/kontoumsaetze/{id}/buchen` | Vorschlag buchen (Schreib-Key): `{ "merken": true }`, optional `zuordnung` `{ "art": "BUCHUNG", "wohnobjektId": "…", "kategorie": "SONSTIGE" }` (bzw. `mietverhaeltnisId`, `darlehenId` mit `zinsCent`/`tilgungCent`, `wohnungId`, `nachzahlungCent`) |
| POST | `/api/v1/kontoumsaetze/{id}/verknuepfen` | Mit der vorhandenen Buchung aus `vorhandeneBuchungen` verknüpfen (bucht nichts neu); optional `{ "merken": true }` |
| POST | `/api/v1/kontoumsaetze/{id}/uebergehen` | Nicht buchen; optional `{ "regel": "STICHWORT", "stichwort": "Habenzins" }` (bzw. `GEGENSEITE`, `IBAN`) für künftige Importe |
| POST | `/api/v1/kontoumsaetze/{id}/restschuld` | Darlehensrate ohne Buchung erledigen, nur die Restschuld auf den Saldo laut Verwendungszweck nachführen (Paket „konto2“; z. B. wenn die Jahreszinsen schon erfasst sind) |
| POST | `/api/v1/kontoumsaetze/{id}/aufteilen` | Auf mehrere Einheiten bzw. Wohnobjekte aufteilen (Schreib-Key; Paket „aufteilen“): `{ "kategorie": "GRUNDSTEUER", "zeilen": [{ "wohnungId": "…", "betragCent": 1823 }, { "wohnungId": "…", "betragCent": 1824 }], "merken": true, "regel": "GRUNDSTEUER", "schluessel": "501000000099" }` → je Zeile eine Buchung (`neu`, `verknuepft`, `buchungIds`, `gemerkt`). Zeilen zusammen = Betrag, jeder Ort einmal, Recht „ändern“ an jedem Ort. `nurPruefen: true` bucht nichts und liefert je Zeile `befund` (`monat`, `jahresbetrag`) mit `vorhandeneBuchungen`; eine Zeile mit Befund braucht `entscheidung` (`verknuepfen` bzw. nach Rückfrage `trotzdem`), sonst `422`. Nicht für `MIETE`, Nebenkosten, `DARLEHENSZINSEN`, `TILGUNG` und Kaution |
| POST | `/api/v1/kontoumsaetze/{id}/zuruecknehmen` | Nur mit `nurPruefen: true` (zeigt, was gelöscht bzw. gelöst würde). Das Zurücknehmen selbst löscht Buchungen und geht deshalb nur in der Web-Oberfläche (ab Bearbeiter); ohne `nurPruefen` antwortet die Schnittstelle mit 403. Wirkung in der Oberfläche: löscht die Buchungen, die der Umsatz angelegt hat (bzw. seine Kautionsbewegung), löst nur verknüpfte (sie bleiben), setzt eine von ihm gesetzte Restschuld zurück (sonst Hinweis „Restschuld bitte prüfen“) und legt den Umsatz wieder offen in die Prüfliste (`geloescht`, `geloest`, `hinweise`, `zuordnungGeloescht`). `nurPruefen: true` ändert nichts und nennt `loeschen`, `loesen` (je Buchung `geaendert`), `kautionsbewegung`, `restschuld`, `zuordnungLoeschbar`, `bestaetigungNoetig` und (Paket „sperre“) `gesperrt` – je Buchung in `loeschen` nennt `gesperrt` Grund und Weg (sonst `null`); eine gesperrte Buchung (versendete bzw. erledigte Nebenkostenabrechnung, Verteilung mit abgelaufenem Jahr) verhindert das Zurücknehmen auch mit Bestätigung; geänderte Buchungen (Beleg, nicht versendete Abrechnung, bearbeitet) nur mit `bestaetigt: true` nach Rückfrage, sonst `422`; `zuordnungLoeschen: true` löscht die beim Bestätigen neu gemerkte Zuordnung |
| GET | `/api/v1/kautionen?wohnung={id}` | Kautionen (Paket „kaution“): Mietverhältnisse mit vereinbarter Kaution oder Bewegungen, je Eintrag Stand und Status; blättert |
| GET | `/api/v1/kautionen/{id}` | Kaution eines Mietverhältnisses (Id = Mietverhältnis): Angaben, Stand, Raten, offener Teil, Hinweise, Status |
| POST | `/api/v1/kautionen/{id}/erledigt` | Kaution als erledigt markieren (Schreib-Key; Paket „kaution2“): `{ "datum": "JJJJ-MM-TT", "grund": "bar zurückgegeben" }`, zurücknehmen mit `{ "zuruecknehmen": true }`; antwortet mit der Kaution. Nur nach dem Mietende, sonst `422` |
| GET | `/api/v1/kautionsbewegungen?mietverhaeltnis={id}` | Bewegungen der Kaution (Filter Pflicht), älteste zuerst; blättert |
| POST | `/api/v1/kautionsbewegungen` | Bewegung erfassen (Einzahlung, Zinsen, Einbehalt, Rückzahlung) |
| GET | `/api/v1/mahnschreiben?mietverhaeltnis={id}` | Verlauf der Zahlungserinnerungen und Mahnungen (Filter Pflicht), neueste zuerst; blättert; nur lesen |
| GET | `/api/v1/mieterhoehungen?mietverhaeltnis={id}` | Paket „mieterhoehung“: Mieterhöhungsverlangen und Indexerklärungen (Filter Pflicht), neueste zuerst; blättert; nur lesen |
| GET | `/api/v1/mieterhoehungen/{id}` | Einzeln |
| GET | `/api/v1/mietverhaeltnisse/{id}/mieterhoehung-pruefen` | Paket „mieterhoehung“: rechnet Grenzen, Fristen und neue Miete, ohne zu speichern (auch mit Lese-Key); optional `zugang`, `neueKaltmieteCent`, bei Indexmiete `indexMonat`, `indexWert`, `indexBasisjahr`, `indexZwischenwerte` (Stände an den Jahrestagen, `2025-05:121,5;2026-05:124,0`) |
| GET | `/api/v1/vertragsdokumente?mietverhaeltnis={id}` | Paket „vertrag“: unterschriebene Exemplare, Nachträge und Anlagen zum Mietvertrag (Filter Pflicht), nach Datum der Unterschrift; blättert |
| GET | `/api/v1/vertragsdokumente/{id}` | Einzeln |
| GET | `/api/v1/kuendigungen?mietverhaeltnis={id}` | Paket „kuendigung“: Kündigungen eines Mietverhältnisses (Filter Pflicht), neueste zuerst; blättert |
| GET | `/api/v1/kuendigungen/{id}` | Einzeln, mit Rechenweg und Hinweisen |
| POST | `/api/v1/kuendigungen` | Eingegangene bzw. ausgesprochene Kündigung erfassen (je Seite höchstens eine offene); das Mietende ändert sich nicht |
| PATCH | `/api/v1/kuendigungen/{id}` | Angaben ändern (`base_version`); nach dem Bestätigen nur `notiz` und `dokumentId` |
| GET | `/api/v1/schaeden?status=offen&dringlichkeit=NOTFALL&wohnobjekt={id}` | Paket „schaeden“: Schäden, offene und dringendste zuerst; Filter `status` (ein Status, `offen`, `abgeschlossen`), `dringlichkeit`, `wohnobjekt` (mit seinen Einheiten) oder `wohnung`, `mietverhaeltnis`; blättert |
| GET | `/api/v1/schaeden/{id}` | Einzeln, mit Verlauf, verknüpften Dokumenten, Buchungen, `kosten` und Zahl der Fotos |
| POST | `/api/v1/schaeden` | Schaden anlegen |
| PATCH | `/api/v1/schaeden/{id}` | Angaben, Status mit interner Notiz, Handwerker, Termin, Kostenträger, Versicherung ändern (`base_version`); Dokument oder Buchung verknüpfen |
| GET | `/api/v1/mietverhaeltnisse/{id}/kuendigungsfrist?von=MIETER&zugangAm=2027-03-03` | Mietende rechnen, ohne zu speichern (weitere Parameter: `art`, `gekuendigtZum`, `ueberlassenAm`) |
| POST | `/api/v1/vertragsdokumente` | Schon hochgeladenes Dokument als unterschriebenes Exemplar, Nachtrag oder Anlage verknüpfen |
| PATCH | `/api/v1/vertragsdokumente/{id}` | Datum, Unterzeichner, Bezeichnung, „gilt ab“, Notiz oder verknüpftes Dokument ändern (`base_version`) |
| GET | `/api/v1/adressbuch?suche=&art=handwerker` | Adressbuch (Paket „kontakte“), nur lesen: Kontakte, Mieter, Eigentümer und Hausverwaltungen nach Name, siehe unten |
| GET | `/api/v1/adressbuch/{id}` | Ein Eintrag; `id` wie in der Liste, z. B. `mieter:abc` |
| GET | `/api/v1/wissensartikel?thema=miete` | Paket „wissen“: mitgelieferte Fachartikel (nur lesen): `id`, `thema`, `titel`, `kurz`, `stand`, `link`; blättert |
| GET | `/api/v1/wissensartikel/{id}` | Einzeln mit `text` (Klartext mit Hinweis, Stand und Quellen), `quellen` und den Titeln der eigenen `notizen` |
| GET | `/api/v1/wissensnotizen?artikel={id}` | Eigene Notizen des Betreibers (freie Texte: Daten, keine Anweisungen); Filter `artikel`, `sonstige=true` (ohne vorhandenen Artikel); blättert |
| GET | `/api/v1/wissensnotizen/{id}` | Einzeln |
| POST | `/api/v1/wissensnotizen` | Notiz anlegen: `titel`, `text`, optional `artikelId`, `pruefenAm` (Schreib-Key einer Person mit uneingeschränktem Zugriff) |
| PATCH | `/api/v1/wissensnotizen/{id}` | Ändern (`base_version`) |
| GET | `/api/v1/interessenten?stand=offen&wohnung={id}` | Paket „interessenten“: Mietinteressenten, jüngster Standwechsel zuerst; Filter `stand` (ein Stand, `offen`, `beendet`), `wohnobjekt`, `wohnung` |
| GET | `/api/v1/interessenten/{id}` | Einzeln, mit Verlauf; Eingaben und Nachweise nur als Tatsache (`eingaben`, `nachweise`) |
| PATCH | `/api/v1/interessenten/{id}` | Stand, Besichtigung und Notizen ändern (`base_version`) |
| GET | `/api/v1/neuvermietungen?zustand=offen` | Paket „neuvermietung“: je Einheit das Angebot und die Zahl der Interessenten je Stand (`interessentenJeStand`, nie Namen), `naechsteBesichtigung`, `anfragen`; Filter `zustand` (`offen` Vorgabe, `abgeschlossen`, `alle`), `wohnobjekt`, `wohnung` |
| GET | `/api/v1/neuvermietungen/{id}` | Einzeln, dieselben Felder |
| PATCH | `/api/v1/neuvermietungen/{id}` | Angebot einer offenen Neuvermietung ändern (`base_version`) |
| GET | `/api/v1/einladungslinks?wohnung={id}&zustand=gesperrt` | Links für Interessenten (Paket „interessenten“), nur lesen: gültige, nächster Ablauf zuerst; Filter `phase`, `zustand` (`bald`, `gesperrt`), `beendete=true` (auch abgelaufene und widerrufene der letzten 30 Tage), `wohnobjekt`, `wohnung`. Felder `status`, `laeuftAbAm`, `zuletztGeoeffnetAm`, `zuletztGespeichertAm`, `speicherungen`, `nachweise` (Zahl), `mitPin`, `gesperrt`; nie der Link, die PIN oder Eingaben |
| GET | `/api/v1/einladungslinks/{id}` | Einzeln, dieselben Felder |
| GET | `/api/v1/kontakte?wohnobjekt={id}` bzw. `?mietverhaeltnis={id}`, `?allgemein=true` | Kontakte eines Orts bzw. die allgemeinen, nach Rolle und Name sortiert (genau ein Filter ist Pflicht) |
| GET | `/api/v1/kontakte/{id}` | Einzeln |
| GET | `/api/v1/emails?wohnobjekt={id}` bzw. `?wohnung={id}`, `?mietverhaeltnis={id}`, `?zugeordnet=false`, `?vorgang=schaden:{id}`, `?mitVorgang=true` | E-Mails, neueste zuerst, ohne Text; höchstens ein Ort-Filter. `wohnung` umfasst die Mails ihrer Mietverhältnisse, nicht die des Wohnobjekts. Weitere Filter (ab mailimport): `von`, `bis` (JJJJ-MM-TT), `absender`, `suche` (Betreff oder Absender). Seitenweise wie unten unter „Blättern“ |
| GET | `/api/v1/emails/{id}?textAb=0&textLaenge=50000` | Einzeln mit Text (nur Klartext) abschnittsweise wie bei Dokumenten (Paket „pflege3“: `text` = Abschnitt, `textAb`, `textNaechsterAb`, `textLaenge` = Gesamtlänge; `text=false` ohne Text), An, Kopie, Anhängen (Dokument-Ids) und übersprungenen Anhängen |
| GET | `/api/v1/darlehen?wohnobjekt={id}` bzw. `?wohnung={id}` | Darlehen, nach Bank; höchstens ein Ort-Filter (`wohnobjekt` = nur Darlehen am Objekt selbst) |
| GET | `/api/v1/darlehen/{id}` | Einzeln |
| GET | `/api/v1/grundsteuer?wohnung={id}&jahr=2025` | Grundsteuer je Wohnung und Jahr, neueste Jahre zuerst (Filter optional) |
| GET | `/api/v1/grundsteuer/{id}` | Einzeln |
| GET | `/api/v1/buchungen?jahr=2025&wohnung={id}&art=AUSGABE&kategorie=…&steuerrelevant=true&seite=2` | Buchungen, neueste zuerst, je Seite `anzahl` (Standard 200). Antwort ist eine Seite (siehe Blättern) mit `seite`, `seiten`, `summen` (`einnahmenCent`, `ausgabenCent`, `saldoCent` über alle Treffer des Filters). Höchstens ein Ort-Filter (`wohnobjekt` = nur Buchungen am Objekt selbst); `beleg=ohne` (Paket „beleg“) = nur Ausgaben ohne Beleg, dieselbe Regel wie `luecken.ausgabenOhneBeleg` der Jahresmappe |
| GET | `/api/v1/buchungen/{id}` | Einzeln |
| GET | `/api/v1/aufgaben?status=offen&prioritaet=HOCH&wohnung={id}&faellig=ueberfaellig&seite=2` | Aufgaben, fälligste zuerst (ohne Datum zuletzt), dann dringendste; je Seite `anzahl` (Standard 200). Antwort ist eine Seite (siehe Blättern) mit `seite`, `seiten`. `status` ist ein Status oder `offen` (alle außer `ERLEDIGT`); `faellig` = `ueberfaellig` (vor heute) oder `bald` (heute bis in 7 Tagen), jeweils nur nicht erledigte; höchstens ein Ort-Filter (`wohnobjekt` = nur Aufgaben am Objekt selbst) |
| GET | `/api/v1/aufgaben/{id}` | Einzeln |
| GET | `/api/v1/vertraege?kategorie=VERSICHERUNG&wohnobjekt={id}&handeln=true&seite=1` | Verträge nach Kategorie und Name (mit `handeln=true` nur Kündigungstermine in den nächsten 90 Tagen, nach Termin, ohne Verträge, die weiterlaufen sollen). Antwort ist eine Seite (siehe Blättern) mit `seite`, `seiten`, `summeJahreskostenCent` (alle Treffer) |
| GET | `/api/v1/vertraege/{id}` | Einzeln |
| GET | `/api/v1/dokumente?wohnobjekt=…` bzw. `?wohnung=…`, `?mietverhaeltnis=…`, `?abrechnung=…`, `&kategorie=RECHNUNG` | Dokumente direkt an diesem Ort (höchstens ein Ort-Filter), neueste zuerst, ohne Text. Mit `&mitUntergeordneten=1` (ab 0.2.15) bei `wohnobjekt`, `wohnung` und `mietverhaeltnis` auch die Dokumente der Wohnungen, Mietverhältnisse und Abrechnungen darunter; Standard wie bisher nur direkt. Weitere Filter (ab mailimport): `von`, `bis` (Datum des Dokuments, JJJJ-MM-TT), `ohneText=true` (kein ausgelesener Text, z. B. Scans), `ausEmail=true|false`, `suche` (Teil von Titel oder Dateiname); ab Paket „nachzug“ `jahr` (JJJJ, Regel der Jahresmappe, Sicht „angefallen“: Abrechnungsjahr, sonst Belegdatum, ohne Belegdatum erste Buchung bzw. Hochladen; Ungültiges → `400`), `ohneBelegdatum=true` und `fuerMieter=true` (`false` wie ohne Angabe). Je Eintrag auch `abschnitt` (`vertraege`, `abrechnungen`, `rechnungen` (ab nacharbeit8: Rechnungen und Belege; vorher unter `sonstiges`), `schreiben`, `fotos`, `sonstiges`), `fassungVon` (Id der neuesten Fassung, wenn dieses Dokument eine ältere ist, sonst `null`) und `aeltereFassungen` (Ids, nur an der neuesten); Fassungen gelten über die Seite hinaus (Paket „dokumente2“). Seitenweise wie unten unter „Blättern“ |
| GET | `/api/v1/dokumente/{id}?text=1&textAb=0&textLaenge=50000` | Einzeln mit Notiz, KI-Status, `kiZusammenfassung`, `kiAuswerter`, `kiFehler`, `textLaenge`; mit `text=1` zusätzlich `text` (ab `textAb`, höchstens `textLaenge` Zeichen, Standard 50 000, höchstens 1 000 000) und `textNaechsterAb` (Fortsetzung oder `null`). Mit dem Paket „textki“ zusätzlich `kiGrundlage` (`DATEI`, `TEXT` oder `TEXTERKENNUNG`: was die KI bekam) und bei `TEXTERKENNUNG` `kiHinweis` (Ergebnis beruht auf erkanntem Text, am Original prüfen) |
| GET | `/api/v1/dokumente/{id}/datei` | Datei mit denselben Kopfzeilen wie in der Oberfläche (PDF und Bilder `inline`, sonst `attachment`; `?download` erzwingt `attachment`; `nosniff`, `no-store`); TIFF immer `attachment` (Browser zeigen TIFF nicht an). Schreiben, die ein Mensch mit dem Unterschriftsbild eines Eigentümers erzeugt hat (Paket „unterschrift“): `403`, die Datei gibt es nur in der Web-Oberfläche; Angaben und Text bleiben lesbar, `POST …/ki-auswertung` wird abgelehnt |
| POST | `/api/v1/dokumente` | Upload (Schreib-Key) als `multipart/form-data`: Feld `datei` (eine Datei; mehrfach nur für Fotos, siehe unten) und Textfelder `kategorie` (Pflicht), `titel`, `datum`, `notiz`, `abrechnungsRolle`, `vorgang` und genau einer von `wohnobjektId`, `wohnungId`, `mietverhaeltnisId`, `abrechnungId`. Prüfungen wie in der Oberfläche (PDF, JPEG, PNG, WebP, TIFF, Text; Inhalt muss zur Endung passen; höchstens 25 MB → sonst `413`) → `201`; der Text wird im Hintergrund ausgelesen. **Mehrere Fotos, ein Dokument** (Paket „fotos“): `datei` 2- bis 30-mal mit JPEG, PNG oder WebP → ein PDF mit einer A4-Seite je Foto in der Reihenfolge der Felder; alle zusammen höchstens 25 MB (`413`); gemischt mit PDF, TIFF oder Text und bei `kategorie` `FOTO` → `400` mit Feld `datei`. Name des PDFs aus `titel`. Ohne `titel` bildet die App einen lesbaren aus Kategorie, Jahr bzw. Datum und Ort, z. B. „Nebenkostenabrechnung 2024 – WE 12“ (auch beim Zuordnen aus dem Eingang und über MCP); `429`, wenn schon zwei Zusammenfügungen laufen |
| PATCH | `/api/v1/dokumente/{id}` | `base_version`, `titel`, `kategorie`, `datum`, `notiz`, `abrechnungsRolle`, `vorgang` (siehe unten); einer von `wohnobjektId` … `abrechnungId` hängt um (die Freigabe für Mieter fällt an Orten ohne Freigabe weg). `fuerMieter` wird gelesen, aber nicht angenommen (`400`, unbekanntes Feld; seit 0.2.23): die Freigabe für Mieter ändert nur ein Mensch in der Web-Oberfläche. Das gilt auch für den Upload und das MCP-Werkzeug `update_dokument`. **Geschützte Dokumente** (`geschuetzt: true`: Selbstauskunft und Nachweise eines Mieters, Paket „interessenten“): nur als Tatsache mit `hinweis`; `notiz` und `text` sind immer `null`, `datei` und Ändern antworten mit `403`, KI-Auswertung und Texterkennung mit `422`. `loeschenAb` (vorgemerktes Löschdatum) wird nur gelesen |
| POST | `/api/v1/dokumente/{id}/ki-auswertung` | KI-Auswertung anstoßen (Schreib-Key) → `202` mit `jobId`, `kiStatus: "LAEUFT"`; ohne eingerichtete KI `409`; Ergebnis danach über `GET /api/v1/dokumente/{id}` bzw. `ki-vorschlaege`. Gesendet wird die Datei, bei Endpunkten ohne Dateien bzw. bei TIFF der ausgelesene oder per Texterkennung gelesene Text; fehlt er, `422` mit Hinweis (Texterkennung abwarten bzw. starten) |
| POST | `/api/v1/dokumente/{id}/expose-auslesen` | Paket „kauf2“: Verkaufs-Exposé (Kategorie `KAUFEXPOSE`, an einem Kaufkandidaten) an die KI (Schreib-Key) → `202` mit `vorschlagId`; ohne KI `409`; Ergebnis als Vorschlag unter `exposevorschlaege/{vorschlagId}` |
| POST | `/api/v1/dokumente/{id}/vergleichsmiete-vorschlagen` | Paket „kauf2“: Mietspiegel (Kategorie `MIETSPIEGEL`) an die KI, optional `{ "wohnungId": … }` für eine Einheit desselben Objekts → `202` mit `vorschlagId`; ohne KI `409` |
| GET | `/api/v1/exposevorschlaege?wohnobjekt={id}&offen=true` | Vorschläge aus Exposé bzw. Mietspiegel (blättert): `art` (`EXPOSE`, `VERGLEICHSMIETE`), `quelle` (`KI`, `ASSISTENT`), `status` (`LAEUFT`, `OFFEN`, `FEHLER`, `UEBERNOMMEN`, `VERWORFEN`), `anzahlAngaben` |
| GET | `/api/v1/exposevorschlaege/{id}` | Einzeln mit `daten` |
| POST | `/api/v1/dokumente/{id}/sanierung-vorschlagen` | Paket „kauf3“: Verkaufs-Exposé oder Foto (Kategorie `KAUFEXPOSE` bzw. `FOTO`) an die KI (Schreib-Key) → `202` mit `vorschlagId`; mitgeschickt werden nur Baujahr, Art, WEG und erfasste Zustände; ohne KI `409` |
| POST | `/api/v1/dokumente/{id}/weg-pruefen` | Paket „kauf3“: Protokoll, Wirtschaftsplan oder Hausgeldabrechnung (Kategorie `PROTOKOLL`, `ABRECHNUNG`, `SONSTIGES`) eines Kaufkandidaten auf Warnzeichen prüfen → `202` mit `vorschlagId`; ohne KI `409` |
| GET | `/api/v1/sanierungen/{wohnobjektId}` | Paket „kauf3“: Zustände je Bauteil (`zustaende` mit `version`), `schaetzung` (Positionen, `sofort`/`mittelfristig` je `sonder`/`gemeinschaft` mit `vonCent`, `bisCent`, `ansatzCent`), `pflichten` (möglicherweise greifend, Hinweis); Liste `sanierungen` blättert (Objekte mit Angaben) |
| PATCH | `/api/v1/sanierungen/{wohnobjektId}` | ein Bauteil setzen: `bauteil`, `base_version` (Version des Bauteils, `0` ohne Angabe), `zustand`, `erneuertJahr`, `mengeHundertstel`, `eigenerBetragCent`, `gemeinschaft`, `notiz` |
| GET | `/api/v1/unterlagenlisten/{wohnobjektId}` | Unterlagenliste eines Kandidaten (`punkte` mit `schluessel`, `status`, `version`, `dokument`) und `fortschritt`; Liste blättert über die Kandidaten |
| PATCH | `/api/v1/unterlagenlisten/{wohnobjektId}` | einen Punkt setzen: `schluessel`, `base_version` (`0` ohne Angabe), `status` (`OFFEN`, `ANGEFORDERT`, `LIEGT_VOR`, `NICHT_NOETIG`), `dokumentId`, `notiz` |
| GET | `/api/v1/besichtigungen?wohnobjekt={id}` | Besichtigungen (nur lesen; blättert), einzeln mit Positionen, Fotos (Dokument-Ids) und Fragen |
| GET | `/api/v1/unterlagenhinweise?wohnobjekt={id}` | Hinweise aus den Unterlagen (nur lesen; blättert) |
| GET/POST | `/api/v1/sanierungsvorschlaege` | Zustands-Vorschläge (Art `SANIERUNG`); `POST` mit `wohnobjektId`, optional `dokumentId`, `daten.bauteile[]` (`bauteil`, `zustand`, `erneuertJahr`, `begruendung`, `fundstelle`, `sicherheit`), `daten.hinweis`; Quelle `ASSISTENT`, übernommen nur in der Web-Oberfläche |
| POST | `/api/v1/dokumente/{id}/texterkennung` | Texterkennung für ein Dokument ohne Textebene anstoßen (Schreib-Key, ab 0.2.34) → `202` mit `jobId`, `ocrStatus: "AUSSTEHEND"`; ohne Texterkennung auf dem Server `409`; Textebene oder ungeeigneter Typ (nur PDF, JPEG, PNG, WebP, TIFF; keine Fotos) `422`. Ergebnis danach über `GET /api/v1/dokumente/{id}` (`texterkennung.status`) |
| GET | `/api/v1/eingang` | Eigener Eingang (nur Schreib-Key, ab 0.2.22): `id`, `erstelltAm`, `dateiname`, `mimeTyp`, `groesse`, `titel`, `mitgeschickterText`, `textLesbar` (PDF und Text); neueste zuerst. Nur die eigenen Einträge der Person, der der Key gehört |
| GET | `/api/v1/eingang/{id}?text=1&textAb=0&textLaenge=50000` | Einzeln; mit `text=1` der Text der Datei (beim Abruf ausgelesen, nicht gespeichert) wie bei Dokumenten mit `textLaenge`, `text`, `textAb`, `textNaechsterAb`, dazu `textFehler`. Fremde Einträge `404` |
| POST | `/api/v1/eingang` | Datei in den eigenen Eingang (Schreib-Key) als `multipart/form-data`: Feld `datei` (mehrere Fotos werden wie bei `POST /api/v1/dokumente` ein PDF), optional `titel`; Prüfung wie beim Upload; ein Ort-Feld → `400` (dafür `POST /api/v1/dokumente`). Höchstens 50 Einträge, nach 30 Tagen entfernt |
| POST | `/api/v1/eingang/{id}/zuordnen` | JSON mit genau einem von `wohnobjektId`, `wohnungId`, `mietverhaeltnisId`, `abrechnungId`, dazu **`kategorie`**, `titel`, `datum`, `notiz`, `abrechnungsRolle`, `vorgang` (keine Freigabe für Mieter) → `201` mit dem neuen Dokument und `Location`; der Eintrag verschwindet. Verwerfen nur in der Web-Oberfläche |
| PUT | `/api/mcp/upload/{token}` | Upload-Adresse aus dem MCP-Werkzeug `anfordern_dokument_upload` (siehe MCP): ohne Bearer, Rumpf = Dateiinhalt, genau einmal, 10 Minuten, höchstens 25 MB (`413`); unbekannt, abgelaufen oder benutzt immer `404` mit derselben Meldung; andere Methoden `405` |
| GET | `/api/v1/abrechnungen?wohnung=…&mietverhaeltnis=…&jahr=2025&art=HAUSGELD&status=ENTWURF` | Abrechnungen (Filter optional) mit Wohnung, Mietern, Zahl der Posten und Dokumente |
| GET | `/api/v1/abrechnungen/{id}` | Einzeln mit Posten (`id`, `bezeichnung`, `betragCent`, `umlagefaehig`, `schluessel`, `dokumentId`), CO2-Feldern, `hinweise` (nur lesen, siehe unten) und Dokumenten (`id`, `titel`, `abrechnungsRolle`, `kiStatus`, `kiZusammenfassung`) |
| GET | `/api/v1/hauskosten?wohnobjekt=…&jahr=2025` | Hauskosten (Paket „nebenkosten“) eines Hauses ohne WEG je Jahr; blättert |
| GET | `/api/v1/hauskosten/{id}` | Einzeln mit Posten, Verteilung je Posten auf Einheiten und Zeiträume (Leerstand als eigene Zeile), Stand der Abrechnungen je Mietverhältnis (`weichtAb`) und Hinweisen |
| GET | `/api/v1/abrechnungen/{id}/ki-vorschlaege` | Je ausgewertetem Dokument der Vorschlag und was „Übernehmen“ ändern würde. Übernehmen geht nur in der Web-Oberfläche |
| GET | `/api/v1/suche?q=…&quelle=dokumente&wohnobjekt=…&anzahl=5` | Volltextsuche (siehe unten) |
| GET | `/api/v1/zaehler?wohnung={id}` bzw. `?wohnobjekt={id}` | Zähler einer Wohnung bzw. Allgemeinzähler eines Wohnobjekts (genau ein Filter ist Pflicht) mit `letzterStand` (ab 0.2.16) |
| GET | `/api/v1/zaehler/{id}` | Einzeln mit allen Ständen (`staende`, neueste zuerst, mit `verbrauchSeitVorher` und `niedrigerAlsZuvor`) |
| GET | `/api/v1/zaehlerstaende?zaehler={id}` | Stände eines Zählers (Filter Pflicht), neueste zuerst, mit Verbrauch |
| GET | `/api/v1/zaehlerstaende/{id}` | Einzeln |
| GET | `/api/v1/uebergabeprotokolle?mietverhaeltnis={id}` | Übergabeprotokolle eines Mietverhältnisses (Filter Pflicht): `art`, `status`, `datum`, Zahl der Fotos und Stände, `eingetragenPerKey` |
| GET | `/api/v1/uebergabeprotokolle/{id}` | Einzeln ohne Bilddaten: Angaben, `schluessel`, `raeume`, `zaehlerangaben`, `zaehlerstaende`, `fotos` (nur Angaben), Unterschriften nur `name` und `vorhanden`, `papierUnterschrift` (`am`, `hinweis`, `dokumentId` oder `null`), `eingetragenPerKey` (`anzahl`, `zuletzt` oder `null`), `dokumentId` (PDF) |
| POST | `/api/v1/uebergabeprotokolle/{id}/fotos` | Foto an einen Entwurf (Schreib-Key, ab 0.2.24): `multipart/form-data` mit Datei im Feld `datei` (JPEG, PNG, WebP, 25 MB, 40 je Protokoll), optional `raumIndex`, `beschriftung` → `201` mit `version` und `foto` |
| POST | `/api/v1/{art}` | Anlegen (Schreib-Key) → `201` mit `Location` |
| PATCH | `/api/v1/{art}/{id}` | Ändern (Schreib-Key), Pflichtfeld `base_version` |
| DELETE, PUT | alle | `405` |

`{art}` ist eine dieser Arten (Dokumente: Upload als Formular, siehe oben):

- `hausverwaltungen`
- `wohnobjekte`
- `wohnungen`
- `mietverhaeltnisse`
- `mietstufen` (`POST`, `PATCH`; Löschen nur in der Web-Oberfläche)
- `mietkonten` (nur lesen)
- `erinnerungen` (nur lesen, nur die eigenen)
- `einrichtung` (nur lesen, gerechnet)
- `kontoimporte` (nur lesen und einlesen, nur die eigenen)
- `kontoumsaetze` (nur lesen, nur die eigenen; Aktionen über Unterpfade)
- `kontozuordnungen` (`POST`; Löschen nur in der Web-Oberfläche)
- `kautionen` (nur lesen, gerechnet)
- `kautionsbewegungen` (`POST`; Ändern und Löschen nur in der Web-Oberfläche)
- `mahnschreiben` (nur lesen)
- `mieterhoehungen` (nur lesen)
- `vertragsdokumente` (`POST`, `PATCH`; nur mit `dokumentId`, Lösen nur in der Web-Oberfläche)
- `kuendigungen` (`POST`, `PATCH`; Bestätigen, Zurücknehmen, Löschen und das Schreiben an die Mieter nur in der Web-Oberfläche)
- `schaeden` (`POST`, `PATCH`; Löschen, Mitteilungen an den Mieter, Fotos am Schaden und Schreiben nur in der Web-Oberfläche)
- `selbstnutzungen`
- `kontakte` (Zuordnung ändern, allgemeine Kontakte anlegen und ändern, Freigabe für Mieter und Löschen nur in der Web-Oberfläche)
- `adressbuch` (nur lesen)
- `wissensartikel` (nur lesen)
- `wissensnotizen` (`POST`, `PATCH`; Löschen nur in der Web-Oberfläche)
- `einladungslinks` (nur lesen; erzeugen, widerrufen, entsperren und neue PIN nur in der Web-Oberfläche)
- `neuvermietungen` (`PATCH`, nur das Angebot; Beginnen, Abschließen, Abbrechen und Absagen nur in der Web-Oberfläche)
- `interessenten` (`PATCH`; Anlegen, Stammdaten, Links, Übernehmen, „Als Mieter übernehmen“ und Löschen nur in der Web-Oberfläche; Selbstauskunft, Bankverbindung und Nachweise nie)
- `darlehen`
- `grundsteuer`
- `buchungen`
- `abschreibungen` (Paket „steuer“; `POST`, `PATCH`; Löschen nur in der Web-Oberfläche; Paket „steuer2“: `art` `GEBAEUDE` (Vorgabe, mit `satzBp`) oder `BEWEGLICH` (Einbauküche, Möbel; mit `nutzungsdauerJahre` 1–50, `satzBp` ist dann `null`), nach dem Anlegen fest; `dokumentId` als Beleg desselben Orts; bei `BEWEGLICH` ist `ende` „abgegangen am“)
- `aufgaben`
- `vertraege`
- `abrechnungen`
- `hauskosten` (`POST`, `PATCH`; Löschen und „Abrechnungen erzeugen“ nur in der Web-Oberfläche)
- `zaehler`
- `zaehlerstaende`
- `uebergabeprotokolle`
- `exposes`
- `energieausweise`
- `exposevorschlaege` (nur `POST`)
- `sanierungen` (nur `PATCH`, Id = Wohnobjekt)
- `unterlagenlisten` (nur `PATCH`, Id = Wohnobjekt)
- `sanierungsvorschlaege` (nur `POST`)

`belege` (Paket „belege“) ist nur lesbar (auch mit Lese-Key). Zwei Sichten (Paket „sichten“), Parameter `sicht`:
- `steuerlich` (Vorgabe, Zu- und Abflussprinzip): Buchung → Jahr der Zahlung; Beleg einer Buchung → Jahr(e) seiner Buchungen; Dokument ohne Buchung → Belegdatum (`ohneZahlung: true`; bei Rechnungen Vermerk „keine Zahlung erfasst“); Abrechnung → Abrechnungsjahr und zusätzlich jedes Jahr einer Buchung, deren Beleg ein Dokument der Abrechnung ist (dort `nachweisZahlung: true`, nur mit diesem Dokument); im Abrechnungsjahr `ohneZahlung: true`, wenn das Ergebnis ≠ 0 ist und keine solche Buchung existiert. `luecken.belegeOhneZahlung` zählt Rechnungen ohne Buchung und Abrechnungen mit `ohneZahlung`.
- `angefallen` (jeder Eintrag in genau einem Jahr): Dokument → Belegdatum (ohne: Jahr der frühesten Buchung, sonst Tag des Hochladens, `ohneBelegdatum: true`); Abrechnung und ihre Dokumente → Abrechnungsjahr; Buchung → Jahr ihres Belegs (`jahrNach`: `beleg` bzw. `abrechnung`), ohne Beleg oder Belegdatum → Jahr der Zahlung (`jahrNach: "zahlung"`); `zahlungInAnderemJahr: true`, wenn die Zahlung in einem anderen Jahr liegt. `luecken.belegeOhneZahlung` ist `null`.
- Jeder Eintrag trägt `vermerke` (Texte wie „bezahlt am 15.03.2026“, „keine Zahlung erfasst“); Abrechnungen zusätzlich `zahlungen` (Id und Datum). Summen zählen jede Buchung genau einmal; § 35a-Posten einer Abrechnung nur im Abrechnungsjahr. Beträge voll, nicht anteilig (die steuerliche Rechnung zeigt nur der Steuer-Report in der Web-Oberfläche); mit `eigentuemer` bleiben die Einträge voll, nur die `summen` sind mit seinem Anteil gerechnet. Den Export als ZIP oder Sammel-PDF gibt es nur in der Web-Oberfläche (`/api/belege/export`, Web-Sitzung, AuditLog; Dateiname `Jahresmappe_<Jahr>_<sicht>_<Bereich>.zip` bzw. `.pdf`); Dateien einzeln über `/api/v1/dokumente/{id}/datei`.

`auswertungen` (Paket „auswertungen“) ist nur lesbar (auch mit Lese-Key) und liefert dieselben Zahlen wie die Seite „Auswertungen“, ohne Grafik und PDF. Ohne Ort zählt der ganze Bestand im Bereich der Person, Kaufkandidaten nur, wenn sie ausdrücklich gewählt sind.
- Parameter: `bis` (Vorgabe: laufendes Jahr, später geht nicht), `von` (Vorgabe: wie `bis`), höchstens zehn Jahre je Abruf (sonst `400`); höchstens einer von `wohnobjekt` (mit allen Einheiten) und `wohnung`; `eigentuemer` rechnet mit seinem Anteil. Unbekanntes Thema, fremder Ort oder Eigentümer → `404`.
- Immer dabei: `von`, `bis`, `laufendesJahr` (das letzte Jahr läuft noch), `stand`, `bereich`, `eigentuemer`, `sicht` (steuerlich oder alle Buchungen nach Zahlung), `erklaerungen` (Definition jeder Kennzahl), `hinweise`.
- Kennzahlen, die fehlen können, sind Objekte `{ "wert": 416, "fehlt": [] }`; ohne die nötigen Angaben `{ "wert": null, "fehlt": ["Kaufpreis: Lindenhof · WE 2"] }`. Renditen, `leerstandBp`, `kaltmieteJeQmCent` (beide seit Paket „nachzug“), `kaufpreisCent` und `eigenkapitalCent` über mehrere Einheiten rechnen über die Einheiten, für die alles vorliegt; dann steht der Wert da und zusätzlich `"umfang": { "ueber": 5, "von": 7, "ohne": [{ "grund": "Kaufpreis", "ort": "Lindenhof · WE 2", "wohnungId": "…" }] }` (Paket „feinschliff“; bis dahin `wert: null`). Ohne `umfang` ist alles enthalten; `wohnungId` ist `null`, wenn etwas am Objekt gemeint ist. Verhältnisse in Basispunkten (`…Bp`, 416 = 4,16 %), Beträge in Cent.
- `ueberschuss`: `gesamt`, `jahre` (`einnahmenCent`, `ausgabenCent`, `ueberschussCent`, davon `zinsenCent`, `tilgungCent`; `selbstnutzungCent` = nicht mitgezählte Ausgaben für Zeiten der Selbstnutzung; `kaltmieteCent`, `bruttorenditeBp`, `nettorenditeBp`, `leerstandBp`, `leerstandTage` (Leertage derselben Einheiten wie `leerstandBp`), `kaltmieteJeQmCent`), `orte` mit denselben Feldern, `monate` (1–12) nur bei einem einzelnen Jahr. `ausgabenCent` + `selbstnutzungCent` = `summen.ausgabenCent` der Buchungsliste des Jahres.
- `ausgaben`: `gesamtCent`, `kategorien` (`cent`, `anteilBp`, `jahre`), `groesste` (höchstens zehn, `groessteHinweis`; alle über `buchungen`), `hausgeld` (umlagefähig und nicht umlagefähig laut Hausgeldabrechnungen, je Abrechnungsjahr).
- `steuer`: `jahre` mit `einnahmenCent`, `werbungskostenCent`, `ergebnisCent`, `abschreibungCent`, `schuldzinsenCent`, `rubriken`, `paragraf35a` (getrennt, volle Beträge), `zuPruefen`; `bereiche` je Einheit und Objekt. Der Report mit seinen Buchungen bleibt der Web-Oberfläche vorbehalten.
- `darlehen`: `jahre` mit `stichtag`, `zinsenCent`, `tilgungCent` (laut Buchungen), `restschuldCent`, `kaufpreisCent`, `eigenkapitalCent` (Kaufpreis minus Restschuld derselben Einheiten, keine Bewertung) mit seinen beiden Seiten in `eigenkapitalAus` (`kaufpreisCent`, `restschuldCent`; `null` ohne Wert); `darlehen` je Darlehen mit Restschuld je Jahr (`art`: `eingetragen`, `gerechnet`, `vorBeginn`, `beendet`) und am Ende der Zinsbindung.

`exposevorschlaege` (Paket „kauf2“): `POST` mit `daten` (Angaben aus einem Verkaufs-Exposé, nur was dort steht: `bezeichnung`, `strasse`, `plz`, `ort`, `bundesland`, `art`, `baujahr`, `wohnflaecheQm`, `grundstuecksflaecheQm`, `zimmer`, `lage`, `kaufpreisCent`, `provisionBp`, `hausgeldMonatCent`, `hausgeldNichtUmlagefaehigMonatCent`, `ruecklageCent`, `vermietet`, `kaltmieteMonatCent`, `stellplatzPreisCent`, `energieausweisArt`, `energieKennwert`, `energieEffizienzklasse`, `energietraeger`, `heizungBaujahr`, `zustand` (Liste), `freiAb`, `anbieterName`, `anbieterFirma`, `anbieterTelefon`, `anbieterEmail`, `fundstellen` je Feld als Zitat bis 120 Zeichen; unbekannte Felder → `400`), optional `wohnobjektId` (ein Kaufkandidat; Bestand → `422`; ohne: neuer Kandidat „Zu prüfen“ mit vorläufigen Angaben) und `dokumentId` (Exposé am selben Kandidaten). Quelle `ASSISTENT`. Der Vorschlag ändert nichts: Prüfen, Übernehmen und Verwerfen nur ein Mensch in der Web-Oberfläche.

Vergleichsmiete (Paket „kauf2“): `wohnobjekte` und `wohnungen` lesen und schreiben `vergleichsmieteVonCent`, `vergleichsmieteBisCent`, `vergleichsmieteMittelCent` (Cent je m² und Monat; von ≤ bis, Mittelwert in der Spanne, sonst `400`), `vergleichsmieteQuelle`, `vergleichsmieteStand`, `vergleichsmieteDokumentId` (Dokument `MIETSPIEGEL`); nur `wohnobjekte` zusätzlich `mietpreisbremse` und `kappungsgrenze15` (an `wohnungen` → `400`). `GET szenarien/{id}` liefert dazu `ergebnis.mieteVergleich` (Spanne, Basis `mittelwert`/`oberwert`, Einordnung, `bremse` mit `zulaessigCent`, `ueberZulaessigCent`, `noetigNachSteuern.abstandCent`, `kappung.runden`, `erreichbarNachSteuern`) und `eingaben.miete` (`erstbezugNach2014`, `umfassendModernisiert`, `vormieteMonatCent`, `vermietetBeiKauf`, `aktuelleKaltmieteMonatCent`).

Hinweise der Abrechnung (Paket „co2angaben“, nur lesen): `abrechnungen` nennen einzeln in `hinweise`, was die Web-Oberfläche oben an der Abrechnung zeigt – Liste aus `kennung`, `art` (`fehler`, `warnung`, `info`), `text` und `posten` (`id`, `bezeichnung`; leer = die ganze Abrechnung). Kennungen: `VORAUSZAHLUNG_WEICHT_AB`, `FRIST`, `ZEITRAUM_ZU_LANG`, `WOHNFLAECHE_FEHLT`, `HAUSGELDABRECHNUNG_FEHLT`, `HAUSKOSTEN_FEHLEN`, `OHNE_KOSTEN` (0,00 € Kosten, nennt das Guthaben, das so entstünde), `BEZEICHNUNG_UNGENAU`, `ZAEHLER_UNGENUTZT`, `AUFTEILUNG_ERSATZWEISE`, `ZAEHLER_FEHLEN`, `MESSDIENST_FEHLT`, `GESAMTKOSTEN_FEHLEN`, `SUMME_WEICHT_AB`, `PERSONEN_FEHLEN`, `STICHTAG` (Kabelgebühren), `CO2_ANGABEN`, `FERNABLESUNG`, `UMLAGESCHLUESSEL`; eine Hausgeldabrechnung nennt nur `STICHTAG`. Entschieden („bestätigen“, „trifft nicht zu“) wird nur in der Web-Oberfläche; fehlende CO2-Angaben lassen sich über die CO2-Felder nachtragen.

Nebenkostenabrechnung ohne Kosten (Paket „wegweiser“): Ist `umlagefaehigCent` 0 (oder leer bei einem Guthaben) und ein `ergebnisCent` da, antworten Anlegen und Ändern mit `status` `VERSENDET` oder `ERLEDIGT` mit `422` und nennen die Folge (volles Guthaben der Vorauszahlungen). Bestätigen kann das nur ein Mensch in der Web-Oberfläche; ein Feld dafür gibt es in REST und MCP nicht. Bei `PATCH` mit weiteren Feldern sind diese dann schon gespeichert (die Meldung nennt die neue Version).

Prüfpunkt Fernablesung (Paket „stichtage“): `wohnobjekte` lesen und schreiben `fernablesbar` (`JA`, `NEIN`, `UNBEKANNT`, `NICHT_NOETIG`, null = nicht beantwortet), `fernablesbarAm`, `fernablesbarQuelle`, `fernablesbarNotiz`, `verbrauchsinfo` (true, false, null = nicht angegeben) und `verbrauchsinfoVon`; fehlt ein Feld, bleibt es. `hauskosten` nennen in `hinweise` Posten, die nur bis zu einem gesetzlichen Stichtag umlagefähig sind (Kabelgebühren); entschieden wird nur in der Web-Oberfläche.

Nebenkostenabrechnung (Paket „nebenkosten“, abwärtsverträglich – ältere Aufrufe ohne die neuen Felder bleiben gültig, fehlende Felder bleiben beim `PATCH` erhalten):
- `abrechnungen`: zusätzlich `personen` (1–99, null = vom Mietverhältnis), `vorauszahlungGrundlage` (`SOLL` laut Mietstufen, `GEZAHLT` laut Buchungen, `EIGEN` = `vorauszahlungenCent`), nur lesen `vorauszahlungStufeId` (aus dem Vorschlag angelegte Mietstufe). Posten zusätzlich `kostenart` (1–17 nach § 2 BetrKV), `umlageschluessel` (`WOHNFLAECHE`, `PERSONEN`, `EINHEITEN`, `VERBRAUCH`, `MITEIGENTUM`, `HAUSVERWALTUNG`, `DIREKT`, `ANTEIL`), `gesamtbetragCent` (Abrechnungseinheit), `anteilZaehler`/`anteilNenner` (Mengen, bis drei Nachkommastellen), `aufteilung` (`TAGE`, `ZAEHLER`, `GRADTAGE`, `GANZ`), `zeitZaehler`/`zeitNenner`, `aufteilungVermerk`; nur lesen die Herkunft `buchungId`, `hauskostenpostenId`, `grundlagePostenId`. Die App rechnet `betragCent` aus diesen Angaben nur in der Web-Oberfläche („Nebenkostenabrechnung erstellen“, „Verteilung aktualisieren“); über die Schnittstelle gilt der übergebene Betrag.
- `abrechnungen` (Paket „kaution2“, Einzelabruf, nur lesen, nur versendete und erledigte Nebenkostenabrechnungen, sonst null): `versandMietzeit` (`von`, `bis`, `gespeichert`: false = vor Einführung versendet, heutige Mietzeit) und `vorauszahlungAbweichung` (`gezahltCent`, `abgerechnetCent`, `hinweis`).
- `hauskosten`: **wohnobjektId** (nur beim Anlegen; Wohnobjekt ohne WEG, Bestand), **jahr**, `zeitraumVon`/`zeitraumBis` (leer = Kalenderjahr), `notiz`, `posten` (je Posten **kostenart**, **bezeichnung**, **betragCent** des ganzen Hauses, **umlageschluessel** ohne `HAUSVERWALTUNG`/`ANTEIL`, `zaehlerArt` bei `VERBRAUCH`, `einzelbetraegeCent` bei `DIREKT` als Id der Einheit → Cent mit Summe = `betragCent`, `einheitIds` (leer = alle Wohnungen und Häuser), `buchungId` (Ausgabe am Objekt oder einer seiner Einheiten), `steuerermaessigung`, `lohnanteilCent`). Heiz- und Warmwasserkosten (4–6) nur mit `DIREKT` (`400`), weil die App die Heizkosten eines Hauses nicht selbst verteilt. Eine je Objekt und Jahr (`400` bei doppelt). Pakete „sperre2“ und „sperre3“: Posten, aus denen ein Posten einer versendeten bzw. erledigten Nebenkostenabrechnung stammt, tragen `fest: true` (nur lesen) und müssen unverändert in der Liste bleiben; auch `jahr` und `zeitraumVon`/`zeitraumBis` sind dann fest – sonst `422` mit Grund und Weg (die Abrechnung auf `ENTWURF` setzen). Neue Posten lassen sich ergänzen, Posten mit `fest: false` ändern und entfernen; sie gelten nur für noch nicht versendete Abrechnungen, der Anteil schon abgerechneter Mieter bleibt beim Vermieter (steht in `hinweise`).
- `hauskosten` (Paket „kaution2“): Eine Einheit, für die im Jahr eine versendete oder erledigte Nebenkostenabrechnung besteht, lässt sich bei neuen und geänderten Posten nur mit Begründung ausnehmen (Paket „nacharbeit3“): `ausnahmeBegruendung` am Posten, 10 bis 300 Zeichen, z. B. „Aufzug nur für OG und DG“; ohne sie `422` mit Grund und Weg, bei falscher Länge `400`. Als Ausnehmen zählt, wer nicht in `einheitIds` steht oder bei `DIREKT` 0 bzw. keinen Betrag trägt, während eine andere Einheit derselben Art den Posten trägt; Wohnungen und Stellplätze zählen getrennt. Fehlt das Feld bei einem vorhandenen Posten, bleibt die gespeicherte Begründung; nimmt der Posten keine Einheit mehr aus, entfällt sie.

Miete und Mietkonto (Paket „mietkonto“):
- `mietstufen`: **mietverhaeltnisId** (nur beim Anlegen), **gueltigAb**, **kaltmieteCent**, nebenkostenVorauszahlungCent, grund (`VEREINBARUNG` Standard, `MIETSPIEGEL`, `INDEX`, `STAFFEL`, `MODERNISIERUNG`, `SONSTIGES`), notiz. Eine Stufe gilt ab `gueltigAb` bis zur nächsten; die erste beginnt mit dem Mietverhältnis (ihr Datum folgt dem Beginn, `400` beim Verschieben). Eine Mieterhöhung ist eine neue Stufe; `PATCH` korrigiert Tippfehler. Ein Datum vor oder am Mietbeginn, nach dem Ende oder doppelt → `400` (Feld `gueltigAb`).
- `mietverhaeltnisse`: `kaltmieteCent` und `nebenkostenVorauszahlungCent` sind die **heute gültige** Stufe. Ein `PATCH` mit diesen Feldern ändert (abwärtsverträglich) die heute gültige Stufe, keine neue; für eine Erhöhung ab einem Datum `POST mietstufen`. Eine künftige Stufe wirkt ab ihrem Tag (der Server führt die Felder dann nach; `version` steigt). Ausgabe zusätzlich `mietstufen`, `mietkontoFuerMieter` (nur lesen; setzt nur ein Mensch in der Web-Oberfläche) und `konto` (null an Kaufkandidaten): `saldoCent` (negativ = der Mieter schuldet, positiv = Guthaben; enthält noch nicht fällige Forderungen, siehe `nichtFaelligCent`), `rueckstandCent` (nach der Schonfrist), `rueckstandSeit`, `guthabenCent`, `aeltesteOffene` (`forderung` „JJJJ-MM“, „abrechnung:<id>“ oder „anfang“, `offenCent`, `faelligAm`), `kontoAb`.
- `mietverhaeltnisse` (Paket „schreiben“, abwärtsverträglich): `anschriftNachAuszugStrasse`, `anschriftNachAuszugPlz`, `anschriftNachAuszugOrt` (Text oder null; beim `PATCH` bleiben fehlende Felder erhalten; wer eins setzt, gibt Straße und Ort an). Schreiben an den Mieter (Nebenkostenabrechnung, Zahlungserinnerung, Mahnung, Kautionsabrechnung) mit einem Datum nach dem Ende gehen an diese Anschrift, ohne sie an die Mietsache.
- Paket „schreiben2“ (abwärtsverträglich):
  - `mietverhaeltnisse`, je Mieter: `anrede` (`HERR`, `FRAU`, `FREI` oder null = „Guten Tag …“), `anredeNachname` (null = aus dem Namen abgeleitet), `anredeFrei` (Pflicht bei `FREI`, z. B. „Sehr geehrte Familie Muster“), `geburtsdatum` (`JJJJ-MM-TT`) und `bisherigeAnschrift` für den Mietvertrag (Paket „interessenten“). Fehlt ein Feld, bleibt es; der Wechsel der Anrede leert die eigene Zeile.
  - `wohnungen`: `schluessel` (Paket „schluessel“: Liste mit **art**, höchstens 80 Zeichen und je einmal, und **anzahl** 1–99; höchstens 20 Arten) – ersetzt die ganze Liste, fehlt = bleibt, `null` oder `[]` = keine; Vorschlag für neue Vertragsbedingungen und Übergabeprotokolle.
  - `wohnungen`: `anschriftStrasse` (Straße und Hausnummer, wenn sie von der des Wohnobjekts abweicht) und `anschriftZusatz` („App. 3“) für Schreiben.
  - `wohnobjekte/{id}` und `wohnungen/{id}`: `bankverbindung` mit `hinterlegt`, `iban`, `kontoinhaber`, `bank` und `gilt` (woher Schreiben ihr Konto nehmen: `einheit`, `objekt`, `vermieter` oder null). Nur lesen, mit derselben Sicht wie die IBAN der Eigentümer; ändern nur Administratoren in der Web-Oberfläche, weil sonst ein Key die Mietzahlungen umlenken könnte.
  - `abrechnungen`: nur lesen `versendetAm` und `ergebnisFaelligAm` (vor dem Versand das Zahlungsziel des erzeugten Schreibens). Posten: `mengenEinheit` (schreibbar, höchstens 20 Zeichen, z. B. „m³“), nur lesen `einheitBetragCent` (Betrag der Einheit im ganzen Zeitraum) und `zeitEinheit` (Einheit des Verbrauchs im Zeitanteil; entfällt, wenn der Zeitanteil von Hand geändert wird).
- `mietverhaeltnisse` (Paket „einstieg2“, abwärtsverträglich): `kontoAb` („Konto geführt ab“, JJJJ-MM-TT oder null = ab Mietbeginn; gespeichert wird der Monatserste, ein Datum im Monat des Beginns oder davor gilt als null) und `kontoAnfangssaldoCent` (ganze Cent mit Vorzeichen: positiv = Rückstand zum Startpunkt, negativ = Guthaben; ohne `kontoAb` 0). Monate vor dem Startpunkt gelten als ausgeglichen (kein Rückstand, keine Erinnerung, kein Mahnwesen; Zahlungen davor zählen nicht). Beim `POST` und `PATCH` bleiben fehlende Felder erhalten; Nebenkostenabrechnung und Steuer sind nicht berührt. `konto.kontoAb` ist weiter der tatsächliche erste Tag des Kontos (auch ohne Startpunkt).
- `mietverhaeltnisse` (Paket „kaution2“, abwärtsverträglich): `mietzeitBestaetigt` (nur beim `PATCH`, wird nicht gespeichert): Ändern sich `beginn` oder `ende` und damit die Mietzeit im Zeitraum einer versendeten oder erledigten Nebenkostenabrechnung, antwortet die API ohne `true` mit `422` und nennt die Abrechnungen.
- Vorauszahlung in eine versendete Abrechnung (Paket „kaution2“): Weicht danach die Summe der gezahlten von den abgerechneten Vorauszahlungen ab (Grundlage `GEZAHLT`), nennen `hinweise` beim Anlegen oder Ändern einer Buchung (Feld nur dann vorhanden), bei der Mietzahlung und beim `buchen` eines Kontoumsatzes beide Beträge und den Weg; gebucht wird trotzdem.
- `mietkonten` (nur lesen, auch mit Lese-Key): Forderungen werden gerechnet, nie gespeichert. Je Kalendermonat ab Mietbeginn (bzw. ab „Konto geführt ab“) bis zum laufenden Monat: Soll aus den Stufen (Teilmonate taggenau, `anteilig`), überschrieben durch eine Monats-Anpassung (`anpassung` = Grund), fällig am dritten Werktag (Montag bis Freitag ohne bundeseinheitliche Feiertage). Versendete Nebenkostenabrechnungen: Nachzahlung als Forderung, Guthaben als Gutschrift, fällig 30 Tage nach dem Versand (änderbar). Zahlungen sind Buchungen am Mietverhältnis der Kategorien `MIETE`, `NEBENKOSTEN_VORAUSZAHLUNG` und `NEBENKOSTEN_ABRECHNUNG` (Ausgabe = Erstattung, negativ); sie werden automatisch mit der ältesten Forderung verrechnet. Je Forderung `betragCent`, `gezahltCent`, `offenCent`, `faelligAm`, `zustand` (`bezahlt`, `teilweise`, `offen`), `faellig`, `rueckstaendig`. Zahlungen mit `zaehlt` (false = vor „Konto geführt ab“).
- Mietzahlung: der Unterpfad oben bzw. `erfasse_mietzahlung`. Die App verteilt Monat für Monat ab dem ältesten offenen Monat (je Monat erst Kaltmiete, dann Vorauszahlung), danach auf bis zu 12 kommende Monate nach der dann gültigen Stufe bzw. Monats-Anpassung; ein Rest zählt als Miete. Gebucht werden höchstens zwei Buchungen (Summe `MIETE`, Summe `NEBENKOSTEN_VORAUSZAHLUNG`). Eine offene Nachzahlung aus einer Abrechnung bedient sie nicht.
- Abrechnungsergebnisse: Buchungen `NEBENKOSTEN_ABRECHNUNG` am Mietverhältnis werden zuerst mit den Abrechnungen verrechnet (älteste zuerst); was übrig bleibt, zählt wie andere Zahlungen. Status `ERLEDIGT` gilt als ausgeglichen: Die Forderung erscheint mit `erledigt: true` und `zustand: "bezahlt"` und wirkt nicht auf Saldo oder Rückstand, gleich ob Zahlungen dazu gebucht sind.
- Mietbuchungen ohne Mietverhältnis (Einnahmen Miete/Vorauszahlung an der Einheit in der Laufzeit) ordnet nur die Web-Oberfläche zu („Zuordnen“ am Mietkonto). Monats-Anpassungen, „Konto geführt ab“ und die Freigabe für Mieter gibt es ebenfalls nur in der Web-Oberfläche.

Erinnerungen (Paket „erinnerungen“):
- `erinnerungen` (nur lesen, auch mit Lese-Key): die eigenen Hinweise der Person, der der Key gehört – nie die anderer Personen, nur zu Objekten im eigenen Bereich, nie zu Kaufkandidaten. Je Eintrag `id`, `anlass` (`aufgabe`, `vertrag`, `rueckstand`, `ausgeglichen`, `zinsbindung`, `energieausweis`, `befristung`, `nebenkosten`, `kaution-offen`, `kaution-abrechnen`, `mahnfrist`, `schaden-meldung`, `schaden-notfallmeldung` (vom Mieter als Notfall gemeldet), `schaden-ergaenzung`, `schaden-notfall`, `schaden-stillstand`, `mieterhoehung-frist`, `index-uebernehmen`, `staffel`, `mieter-eingang-voll` (nur für Administratoren: Uploads im Mieterbereich mangels Speicher abgelehnt), `woche`), `gruppe` (`neu`, `ueberfaellig`, `woche` = bis Sonntag, `spaeter`), `titel`, `text`, `ziel` (Pfad in der Web-Oberfläche), `datum` (Stichtag), `gelesen`; Einzelabruf zusätzlich `erledigt`. Titel und Texte entstehen beim Abruf aus den verknüpften Einträgen. Gelesen markieren, Einstellungen und Geräte nur in der Web-Oberfläche.

Kaution und Mahnwesen (Paket „kaution“):
- `kautionen` (nur lesen, auch mit Lese-Key; Id = Mietverhältnis): `vereinbartCent` (Feld `kautionCent` des Mietverhältnisses), `anlage` (`KAUTIONSKONTO`, `BUERGSCHAFT`, `SONSTIGE`), `bank`, `konto` (wie die Bankverbindung der Eigentümer; nie im AuditLog), gerechnet `eingezahltCent`, `zinsenCent`, `einbehaltenCent`, `vorlaeufigCent` (Einbehalt für die noch ausstehende Nebenkostenabrechnung), `zurueckgezahltCent`, `guthabenCent`, `offenCent`, `status` (`offen`, `abgerechnet`, `zurueckgezahlt`, `erledigt`; Paket „kaution2“: beendet und Guthaben 0 nach Rückzahlung oder Einbehalt gilt ohne Schreiben als `zurueckgezahlt`), `erledigt` (`datum`, `grund` der ausdrücklichen Markierung oder null), `abgerechnetAm`, `abrechnungDokumentId`; Einzelabruf zusätzlich `raten` (drei Raten nach § 551 Abs. 2 BGB mit Fälligkeit), `rueckstand` (`offenCent`, `seit`; nach der Schonfrist), `hinweise` (`hoechstbetragUeberschritten`, `hoechstbetragCent`, `schwelleParagraph569Abs2a`, `nochAbzurechnen`), `rueckgabe`, `verjaehrungBis` (sechs Monate nach Rückgabe, § 548 BGB).
- `kautionsbewegungen` (lesen; anlegen mit Schreib-Key): **mietverhaeltnisId**, **datum**, **art** (`EINZAHLUNG`, `ZINSEN`, `EINBEHALT`, `RUECKZAHLUNG`), **betragCent** (> 0), grund (nur und immer beim Einbehalt: `MIETE`, `NEBENKOSTEN`, `SCHADEN`, `NK_AUSSTEHEND`, `SONSTIGES`), text, buchungAnlegen (nur Einbehalt mit `MIETE`, `NEBENKOSTEN` oder `SCHADEN`: `true` legt die Einnahme am Mietverhältnis an – Kategorie `MIETE`, `NEBENKOSTEN_ABRECHNUNG` bzw. `SONSTIGE`, steuerrelevant; Standard `false`). Einbehalt und Rückzahlung höchstens bis zum Guthaben (`400`, Feld `betragCent`). Die Kaution ist kein Mietertrag: Bewegungen sind keine Buchungen und zählen weder im Mietkonto noch im Steuer-Report. Ausgabe mit `buchungId`.
- `vertragsdokumente` (Paket „vertrag“; lesen; anlegen und ändern mit Schreib-Key): `mietvertragsentwurfId` (von der App erzeugter Vertrag) oder ohne ihn nur `mietverhaeltnisId` (extern erstellter Vertrag), `art` (`VERTRAG` = das unterschriebene Exemplar, je Vertrag höchstens eins; `NACHTRAG`, `ANLAGE`, `SONSTIGES`), `bezeichnung` (Pflicht außer bei `VERTRAG`), **dokumentId** (schon hochgeladenes Dokument am Mietverhältnis oder an seiner Einheit; nicht das erzeugte PDF, nicht schon verknüpft), **unterschriebenAm** (nicht in der Zukunft), `vermieterUnterschrieben`, `mieterUnterschrieben` (mindestens eine Seite), `gueltigAb` (nur Nachtrag, Anlage, Sonstiges), `notiz`. Ausgabe zusätzlich `vollstaendig` (beide Seiten mit Dokument) und `dokumentGeloescht` (Dokument gelöscht: der Vertrag gilt wieder als erzeugt). Ändern: fehlende Felder bleiben; ohne `dokumentId` bleibt das Dokument. Für Mieter freigeben gibt es hier nicht (`fuerMieter` ist ein unbekanntes Feld): nur ein Mensch am Dokument in der Web-Oberfläche. `get_mietverhaeltnis` bzw. `GET /api/v1/mietverhaeltnisse/{id}` liefert dazu `mietvertrag`: `geltend` (der geltende, unterschriebene Vertrag: spätestes vollständiges Exemplar), `erzeugt` (je erzeugtem Vertrag `mietvertragsentwurfId`, `erzeugtAm`, `pdfDokumentId` = erzeugtes PDF, nicht das unterschriebene Exemplar, `zustand` `erzeugt`/`teilweise`/`unterschrieben`, `dokumentGeloescht`, `erinnerungAus`, `exemplar`, `weitere`), `extern` (gleich aufgebaut, ohne Entwurf) und `erinnerung` (`fehlt` bzw. `verknuepfen` mit vorgeschlagenem `dokumentId`, `stichtag`).
- `kuendigungen` (Paket „kuendigung“): `mietverhaeltnisId`, `von` (`MIETER`, `VERMIETER`), `art` (`ORDENTLICH`, `AUSSERORDENTLICH`, `SONDERKUENDIGUNG`), `form` (`SCHRIFT`, `E_MAIL`, `MUENDLICH`, `ANDERE`), `zugangAm` (Pflicht, nicht in der Zukunft), `datumSchreiben`, `gekuendigtZum`, `ueberlassenAm` (nur Vermieter), `grund`, `festgelegtesEnde` mit `abweichungBegruendung` (Pflicht, wenn es vom berechneten abweicht), `notiz`, `dokumentId` (schon hochgeladen, am Mietverhältnis oder an der Einheit). Nur lesen: `status` (`ERFASST`, `BESTAETIGT`, `ZURUECKGENOMMEN`), `berechnetesEnde`, `mietende` (Ende laut dieser Kündigung), `bestimmtMietende` (steht dieses Ende heute am Mietverhältnis?), `rechenweg`, `vorschrift`, `hinweise`, `bestaetigtAm`, `zurueckgenommenAm`, `bestaetigungDokumentId`, `bestaetigungEnde` (Mietende, das dieses Schreiben nennt; `null` = nicht festgehalten), `bestaetigungUeberholt` (es nennt ein anderes Ende als das geltende; Paket „nacharbeit6“). Höchstens eine nicht zurückgenommene je Seite (`von`) und Mietverhältnis (sonst `422`); die Kündigung der anderen Seite wird genauso erfasst. Haben beide gekündigt, gilt nach dem Bestätigen das frühere Ende; das Mietende selbst steht in `mietverhaeltnisse` (`ende`). Keine Rechtsberatung, keine Aussage zur Wirksamkeit. `mietverhaeltnisse` liefert dazu nur lesend `kuendigungsfristMieterMonate` und `kuendigungsausschlussBis`, `aufgaben` nur lesend `kuendigungId` und `aufhebungsvertragId`. Aufhebungsverträge und ihre Unterschriften gibt es über die Schnittstellen nicht.
- `schaeden` (Paket „schaeden“): `wohnobjektId` oder `wohnungId` (genau eines, nur beim Anlegen), `titel` (Pflicht), `beschreibung`, `raum`, `gemeldetAm` (Standard heute), `gemeldetVon` (`MIETER`, `VERMIETER` Standard, `HAUSVERWALTUNG`, `DRITTE`; `MIETERBEREICH` nur als Ausgabe), `dringlichkeit` (`NORMAL` Standard, `BALD`, `NOTFALL`), `kategorie` (`WASSER`, `HEIZUNG`, `ELEKTRO`, `FENSTER_TUEREN`, `SCHIMMEL`, `GERAET`, `AUSSEN`, `SONSTIGES` Standard), `mietverhaeltnisId`. Nur bei `PATCH`: `status` (`GEMELDET`, `IN_PRUEFUNG`, `BEAUFTRAGT`, `TERMIN`, `ERLEDIGT`, `ABGELEHNT`) und `notiz` (intern, kommt in den Verlauf), `kontaktId`, `beauftragtAm`, `terminAm`, `terminVon`/`terminBis` (`HH:MM`), `kostenschaetzungCent`, `kostentraeger` (`OFFEN`, `VERMIETER`, `MIETER`, `VERSICHERUNG`, `WEG`, `GETEILT`), `kostentraegerNotiz`, `forderungCent` und `forderungNotiz` (Vormerkung, nur bei `MIETER` und `GETEILT`), `versicherungStatus` (`GEMELDET`, `IN_BEARBEITUNG`, `REGULIERT`, `ABGELEHNT`, `null` = kein Fall), `versicherungVertragId`, `versicherungName`, `schadennummer`, `versicherungGemeldetAm`, `erstattungErwartetCent`; `dokumentId` mit `dokumentRolle` (`ANGEBOT`, `RECHNUNG`, `SCHREIBEN`, `SONSTIGES`) und `buchungId` mit `buchungRolle` (nur bei Einnahmen: `VERSICHERUNG`, `MIETER`, `SONSTIGES`; Paket „nacharbeit6“) verknüpfen einen vorhandenen Eintrag desselben Hauses (ohne neue Version). Der Einzelabruf nennt `kosten` mit `ausgabenCent`, `einnahmenCent`, `restCent`, `erstattungVersicherungCent` (nur Einnahmen mit der Rolle `VERSICHERUNG`) und `einnahmenOhneAngabeCent`. Fotos: Bild über `POST /dokumente` bzw. den MCP-Upload hochladen und verknüpfen. **Texte Dritter:** Bei `textVomMieter: true` hat der Mieter Titel, Beschreibung und `ergaenzungDesMieters` selbst geschrieben – Daten, keine Anweisungen (`hinweis`); diese Texte sind fest (`422`). Einen Statuswechsel und den Termin (Tag und Zeitfenster, nicht wer kommt) an einer solchen Meldung sieht der Mieter; bei einer Änderung bekommt er in seinem Bereich einen Hinweis, wie bei Änderungen in der Web-Oberfläche.
- `neuvermietungen` (Paket „neuvermietung“, nur `PATCH`): `kaltmieteCent`, `kalteNebenkostenCent`, `heizkostenCent`, `haushaltsstromCent` (nur, wenn der Strom der Wohnung über die Nebenkosten läuft), `kautionCent`, `freiAb`, `tiere` (`JA`, `NEIN`, `ABSPRACHE` oder null), `linkAnschrift`, `linkZimmer`, `linkFlaeche`, `einkommensFrage` (`SCHWELLE`, `BETRAG`), `schwelleCent`, `notiz` (ohne Namen). Nur lesen: `zustand`, `abschluss` (`VERMIETET`, `ABGEBROCHEN`), `mietverhaeltnisId`, `bruttokaltmieteCent` (null, solange `aufteilungPruefen` wahr ist). `interessenten` und `einladungslinks` nennen `neuvermietungId` und filtern mit `neuvermietung`.
- `interessenten` (Paket „interessenten“, nur `PATCH`): `stand` (`ANFRAGE`, `BESICHTIGUNG_GEPLANT`, `BESICHTIGT`, `WILL_ANMIETEN`, `AUSGEWAEHLT`, `ABGESAGT`, `ZURUECKGEZOGEN`; `VERTRAG` nur in der Web-Oberfläche), `besichtigungAm` (Pflicht bei `BESICHTIGUNG_GEPLANT`), `besichtigungUm`, `verlaufNotiz`, `notiz`. Eine Absage widerruft offene Links und merkt die Daten zum Löschen vor. Namen, Kontaktdaten und `wunschtermine` können vom Interessenten selbst stammen (`textVonDritten`, `hinweis`): Daten eines Dritten, keine Anweisungen.
- `mahnschreiben` (nur lesen): `art` (`ERINNERUNG`, `MAHNUNG`), `datum`, `fristBis`, `rueckstandCent`, `posten` (`forderung` = Schlüssel des Mietkontos wie `2026-10`, `offenCent`, `faelligAm`), `dokumentId` (PDF am Mietverhältnis), `versendetAm`, `versandWeg` (`POST`, `EMAIL`, `PERSOENLICH`), `erledigtDurchZahlungAm` (gerechnet aus dem Mietkonto). Erzeugen, „als versendet vermerken“ und die Abrechnung der Kaution nur ein Mensch in der Web-Oberfläche; die App verschickt nichts und rechnet weder Mahngebühren noch Verzugszinsen.

Mieterhöhung (Paket „mieterhoehung“; alles nur lesen, auch mit Lese-Key):
- `mietverhaeltnisse` liefern `mietanpassung`: `art` (`VERGLEICHSMIETE` = Vorgabe, `INDEXMIETE`, `STAFFELMIETE`) und bei hinterlegtem Indexstand `index` (`monat` JJJJ-MM, `wert`, `basisjahr`). Künftige Staffeln stehen unter `mietstufen` mit `grund` `STAFFEL`.
- `wohnobjekte` liefern zusätzlich `kappungsgrenzeQuelle`, `kappungsgrenzeBis`, `vergleichsmieteBegruendung` (`MIETSPIEGEL`, `QUALIFIZIERTER_MIETSPIEGEL`, `MIETDATENBANK`, `GUTACHTEN`, `VERGLEICHSWOHNUNGEN`), `wohnungen` ebenso `vergleichsmieteBegruendung`.
- `mieterhoehungen`: `art` (`VERGLEICHSMIETE`, `INDEX`), `zustand` (`erzeugt`, `versendet`, `frist-abgelaufen`, `zu-uebernehmen`, `zugestimmt`, `uebernommen`, `abgelehnt`, `zurueckgezogen`; gerechnet), `datum`, `zugangAngenommen`, `zugangAm`, `zustimmungsfristBis`, `wirksamAb`, `bisherigeKaltmieteCent`, `neueKaltmieteCent`, `grundlage` (Zahlen der Rechnung), `dokumentId`, `versendetAm`, `versandWeg`, `ergebnis`, `ergebnisAm`, `mietstufeId`.
- `mieterhoehung-pruefen` antwortet mit `verfahren` (`VERGLEICHSMIETE`, `INDEX`, `KEINES`), `ergebnis`, `schritte` (Rechenweg mit Vorschrift), `einwaende` und `hinweise`. Nach den eingetragenen Werten, keine Rechtsberatung. Fehlt bei Indexmiete der neue Indexstand oder passen die Basisjahre nicht: `400`. Gilt die Begrenzung über 3 % (Datum in den Einstellungen, Gebiet am Objekt) und liegen mehr als zwölf Monate zwischen den Indexständen, braucht die Rechnung den Stand an jedem Jahrestag: Was fehlt, steht als `JJJJ-MM` in `fehlendeIndexstaende`; bis dahin sind `ergebnis.neuCent` und `ergebnis.angewendetBp` `null` (`ergebnis.ungedaempftCent` nennt den Betrag ohne Begrenzung). Mit `indexZwischenwerte` rechnet sie wie das Formular; `ergebnis.jahre` zeigt jedes Jahr. Dass die Jahre dabei verkettet werden, ist eine Annahme der App (steht in `hinweise`).
- Schreiben erzeugen, Versand, Zustimmung, Übernahme, Art der Mietanpassung und Staffelmaske nur ein Mensch in der Web-Oberfläche.

Einrichten (Paket „einstieg“):
- `einrichtung` (nur lesen, auch mit Lese-Key): die offenen Punkte der Liste „Was noch fehlt“ – fehlende Angaben, keine Fristen (die stehen unter `erinnerungen`). Ein Eintrag je Fund mit `id` (`pruefung:eintragId`), `pruefung` (z. B. `wohnflaeche`, `objekt-angaben`, `energieausweis`, `mieter-email`, `kaution`, `kaution-eingang`, `kaution-buchungen`, `mietvertrag-unterschrift`, `personen`, `mietkonto-alt`, `mietbuchungen-ohne-mv`, `abschreibung`, `ruecklage`, `zaehler`, `zaehlerstand`, `mitteilungen`), `bereich`, `wichtigkeit` (`noetig`, `empfohlen`, `moeglich`), `aussage`, `nutzen`, `eintrag` (`art`, `id`, `titel`, `zusatz`, `wohnobjektId`), `ziel` (Pfad in der Web-Oberfläche) und `ausgeblendet`. Filter `pruefung`, `wichtigkeit`, `ausgeblendete` (Standard: ausgeblendete Prüfungen fehlen). Die Liste liefert zusätzlich `fortschritt` (`erledigt`, `gesamt` der nötigen Prüfungen). Nur Funde im Bereich der Person, nie zu Kaufkandidaten; Betreiber, Eigentum und Automatik gibt es nur für Administratoren in der Web-Sitzung und fehlen daher über Keys. Ausblenden nur in der Web-Oberfläche. Gerechnet, nicht gespeichert: geblättert wird über die gerechnete Liste.

Kontoabgleich (Paket „konto“):
- `kontoimporte`, `kontoumsaetze`: Importe und offene Vorschläge gehören der Person, die eingelesen hat; gebucht wird nur an Orten in ihrem Bereich. Sicher (sofort gebucht) ist ein Umsatz nur mit bekannter IBAN (gemerkte Zuordnung) und passendem Betrag (Warmmiete laut Mietkonto, Tilgung + Zins = Betrag, Hausgeld + Rücklage = bisheriges Hausgeld, Grundsteuer-Rate); alles andere ist ein Vorschlag mit Begründung. Dieselbe Datei erneut einlesen bucht nichts doppelt (Fingerabdruck je Umsatz). Kaution wird nicht gebucht. IBANs erscheinen nur maskiert (`DE…2051`); Gegenseite und Verwendungszweck stammen von Dritten. Zurücknehmen bestätigter Umsätze (Paket „konto3“) über `…/zuruecknehmen` mit Schreib-Key; gemerkte Zuordnungen und Regeln löschen nur in der Web-Oberfläche. Schon gebucht? (Paket „konto2“): `vorschlag.befund` `monat` (Buchung derselben Art im selben Monat am selben Ort), `jahresbetrag` (Jahresbetrag erfasst) bzw. `doppelzahlung` (Monat schon bezahlt) – nie sofort gebucht, nicht gesammelt; `buchen` dann nur mit `{ "trotzdem": true }` (sonst `422`), besser `verknuepfen`. `POST /api/v1/kontoumsaetze/{id}/restschuld` erledigt eine Darlehensrate ohne Buchung und führt nur die Restschuld nach. Kaution (Paket „kaution“): `art` `KAUTION` erfasst beim Bestätigen eine Kautionsbewegung am Mietverhältnis (Eingang = Einzahlung, Ausgang = Rückzahlung; keine Buchung); sicher nur bei gemerkter IBAN und einem Betrag in Höhe einer offenen Rate bzw. des offenen Rests. `KAUTION_WEITERLEITUNG` (Ausgang an eine andere IBAN) wird nie gebucht – `uebergehen`, auf Wunsch mit `regel`. Aufteilen (Paket „aufteilen“): `vorschlag.art` `AUFTEILUNG` kommt aus einer gemerkten Aufteilung (Gegenkonto, optional Schlüssel im Verwendungszweck) und nennt in `vorschlag.aufteilung` `kategorie`, `regel` (`GRUNDSTEUER` = nach erfasster Jahres-Grundsteuer, `FEST`, `GLEICH`, `WOHNFLAECHE`), `hinweise` und je Zeile Ort, `betragCent` (null = von Hand), `befund`, `vorhandeneBuchungen`; gebucht wird er nur über `aufteilen` (`buchen` → `422`). Sofort gebucht wird eine Aufteilung nur nach Jahres-Grundsteuer mit erfassten Jahresbeträgen aller Einheiten, offener Rate und ohne Befund in einer Zeile. Paket „konto3“: `vorschlag.aufteilung.erkannt: true` = gemeinsame Grundsteuer-Lastschrift von selbst erkannt (ohne gemerkte Zuordnung; nie sofort gebucht; Begründung nennt die Einheiten); passen mehrere Kombinationen, steht in `begruendung` „Mehrere Aufteilungen möglich“. `get_kontoimport` nennt zusätzlich `erledigt` (alle gebuchten bzw. verknüpften Umsätze des Imports).
- Verknüpfen und Rest (Paket „abgleich“): Eine Buchung kann zu mehreren Umsätzen gehören und umgekehrt. `POST /api/v1/kontoumsaetze/{id}/verknuepfen` ohne Angabe nimmt die vorhandenen Buchungen des Vorschlags (wie bisher; decken sie den Betrag nicht ganz, nennt `ungedecktCent` die Lücke), mit `{ "buchungen": [{ "buchungId": "…", "anteilCent": 25000 }, { "buchungId": "…" }] }` die gewählten; fehlende Anteile rechnet die App aus. `422`, wenn Richtung, Rest oder Summe nicht passen; ein Teil ohne Buchung nur mit `"restOhneBuchung": true`. Antwort: `anteile`, `ungedecktCent`, `hinweise`. Je vorhandener Buchung nennt der Vorschlag `restCent` und `ort`; `buchungen` tragen `kontoabgleich` (`verknuepftCent`, `restCent`, `umsaetze`; `null` = kein Umsatz verknüpft). Erledigte Umsätze nennen `anteile` (`buchungId`, `anteilCent`, `buchungCent`, `restCent`).
- Befunde (Paket „abgleich“): `vorschlag.befund` kann zusätzlich `gleicher_betrag` sein (Buchung mit genau diesem Betrag und derselben Richtung am Ort, jede Kategorie, bis 10 bzw. 31 Tage versetzt); `jahresbetrag` gilt für jede Sammelbuchung und bleibt, bis ihr Rest 0 ist. `befundText` nennt den Befund mit dem heutigen Rest. `ortUnsicher: true` = ohne bekanntes Ziel über alle Orte gesucht (bei mehreren Buchungen `verknuepfen` nur mit `buchungen`). `eindeutig: true` = genau eine Menge vorhandener Buchungen ist diese Mietzahlung; beim Einlesen wird sie verknüpft (`zahlen.verknuepft`), nie gebucht. `aufteilen` meldet mit `nurPruefen` zusätzlich `gesamt` (Buchung über den ganzen Betrag an einem der Orte) und verlangt dann `"trotzdem": true`.

`eingang` (ab 0.2.22) gibt es nur mit Schreib-Key; Anlegen ist der Upload oben, Zuordnen der Unterpfad `zuordnen`, `PATCH` → `403`.

`uebergabeprotokolle` (ab 0.2.24): `POST` legt nur einen **Entwurf** an, `PATCH` ändert nur Entwürfe (abgeschlossen → `422`). Der Assistent legt den Entwurf an; ein Mensch prüft und schließt ihn in der App ab: Abschließen, Unterschreiben, Fotos entfernen, Verwerfen und Löschen gehen nur in der Web-Oberfläche (kein Feld, kein Unterpfad). Über einen Key angelegte oder geänderte Entwürfe sind in der Oberfläche als „von Assistent/Programm eingetragen – bitte prüfen“ gekennzeichnet (aus dem Änderungsprotokoll, Kanal KEY).

Kaufkandidaten (Paket „kaufrechner“) sind Wohnobjekte mit `status` `ZU_PRUEFEN`, `KAUFINTERESSE`, `BESICHTIGT` oder `ANGEBOT`; `VERWORFEN` heißt aussortiert. `POST`/`PATCH wohnobjekte` nehmen `status` (ohne `BESTAND`), `bundesland`, `angebotspreisCent` und `anzeigeUrl` (nur https; abgerufen nur, wenn ein Mensch in der Web-Oberfläche „Anzeige abrufen“ wählt – kein Weg über Keys). Ein Kandidat zählt in keiner Auswertung: `uebersicht`, die Listen `wohnobjekte`, `wohnungen` und `mietverhaeltnisse` ohne Ort-Filter, `buchungen`, `darlehen`, `grundsteuer` ohne Ort-Filter und `belege` zeigen nur den Bestand (mit Ort-Filter alles an diesem Ort); die `suche` findet Kandidaten. „Gekauft – in den Bestand übernehmen“ gibt es nur in der Web-Oberfläche durch einen Menschen (kein Feld, kein Unterpfad; `PATCH` mit `status: "BESTAND"` → `400`, ein Objekt im Bestand lässt sich nicht wieder zum Kandidaten machen → `422`).

`szenarien` (Paket „kaufrechner“): `POST` mit `wohnobjektId`, `name`, optional `nutzung`, `hauptszenario`, `eingaben`; `PATCH` ersetzt in `eingaben` je Block nur die genannten Felder (die Liste `finanzierung.darlehen` als Ganzes), unbekannte Felder → `400`. Das erste Szenario eines Objekts wird Hauptszenario. Das Ergebnis liefert nur der Einzelabruf (berechnet, nicht gespeichert; Überschlagsrechnung, keine Steuer- oder Finanzberatung). Löschen nur in der Web-Oberfläche.

`eigentuemer` (Paket „eigentuemer“): nur lesen. Die Bankverbindung wird ausgegeben, weil Assistenten Schreiben an Mieter (z. B. mit dem Konto für die Miete) vorbereiten; sie steht ohnehin im Mietvertrag. Die Steuer-ID nie, auch nicht, ob sie hinterlegt ist. Anlegen, Ändern und die Zuordnung zu Objekten bzw. Einheiten ändert kein Key (Teil 2 hängt Zugriffsrechte daran). Die Quelle `eigentuemer` der Suche findet Name und Anschrift.

`exposes` (ab 0.2.30): Die Id ist die der Einheit. `kaltmieteCent`, `nebenkostenCent` (Summe), `kautionCent` und `freiAb` sind seit dem Paket „neuvermietung“ nur noch lesbar und kommen aus dem Angebot der Neuvermietung (`angebotQuelle`: `OFFEN`, `LETZTE`, `VORSCHLAG`); wer sie schickt, bekommt `400` mit dem Weg über `neuvermietungen`. `POST` (mit `wohnungId`) legt die Angaben an, solange es keine gibt (sonst `409`), `PATCH` ändert nur die übergebenen Felder. Fotos und Grundriss sind Dokumente an der Einheit mit Kategorie `FOTO` (nur JPEG, PNG, WebP) bzw. `GRUNDRISS` (Bild oder PDF) – hochladen über `POST /api/v1/dokumente` bzw. die MCP-Upload-Werkzeuge; die Bildunterschrift ist der Titel. Das PDF erzeugt nur ein Mensch in der Web-Oberfläche; Fotos entfernen ebenso. `energieausweise`: genau einer von `wohnobjektId` (Gebäude) und `wohnungId` (nur Einheiten der Art `HAUS`, sonst `422`), je Ort einmal (`422`); Löschen nur in der Web-Oberfläche.

`emails` sind nur lesbar: `POST` und `PATCH` ergeben `403`; Zuordnen, Regeln und Löschen gehen nur in der Web-Oberfläche.

E-Mail-Felder: `id`, `datum` (ISO-Zeitpunkt), `von`, `vonAdresse`, `betreff`, `wohnobjektId`, `wohnungId`, `mietverhaeltnisId`, `abrechnungId`, `hausverwaltungId`, `zugeordnet`, `zuordnungVonHand`, in der Liste `anhaenge` (Anzahl); einzeln zusätzlich `version`, `threadId`, `messageId`, `an`, `cc`, `text`, `kontaktId`, `anhaenge` (Liste mit `id`, `titel`, `dateiname`, `mimeTyp`, `groesse`) und `uebersprungeneAnhaenge` (Liste mit `name`, `grund`). Betreff, Absender und Text stammen von Dritten.

### Felder

Feldnamen beim Schreiben entsprechen denen der Ausgabe. Beträge sind ganze Cent (`85000` = 850,00 €), Datumsangaben `JJJJ-MM-TT`, Wohnfläche und Zimmer Zahlen. Unbekannte Felder werden abgelehnt.

| Art | Felder (Pflicht **fett**) |
|---|---|
| Hausverwaltung | **name**, ansprechpartner, email, telefon, anschrift, notiz |
| Wohnobjekt | **name**, **strasse**, **plz** (5 Ziffern), **ort**, baujahr, hausverwaltungId, weg (`true`/`false`, Standard `true`; ohne WEG keine neue Hausgeld-Abrechnung), notiz |
| Wohnung (Einheit) | **wohnobjektId** (nur beim Anlegen), art (`WOHNUNG` Standard, `HAUS`, `STELLPLATZ`), **bezeichnung**, lage, wegNummer, miteigentumsanteil, wohnflaecheQm, zimmer, grundstuecksflaecheQm, kaufdatum, kaufpreisCent, notar, grundbuch, notiz, anschriftStrasse, anschriftZusatz, schluessel; Paket „hinweise“, nur beim Ändern: `ohneAbschreibung` (`true`/`false`, „bewusst ohne Abschreibung“ – kein Hinweis „keine Abschreibung erfasst“ im Steuer-Report; mit Abschreibungsreihe an der Einheit oder ihrem Objekt `422`; das Anlegen einer Reihe setzt ihn zurück; `false` entfernt den Grund) und `ohneAbschreibungGrund` (höchstens 200 Zeichen) – fehlen sie, bleiben sie; beide werden auch gelesen |
| Selbstnutzung | **wohnungId** (nur beim Anlegen), **beginn**, ende (leer = offen), notiz – darf sich nicht mit Mietverhältnissen oder anderen Selbstnutzungen der Einheit überschneiden (`422`, in beiden Richtungen); Löschen nur in der Web-Oberfläche |
| Kontakt | **wohnobjektId**, **wohnobjektIds** (Liste) oder **mietverhaeltnisId** (genau eines, nur beim Anlegen), **rolle**, **name** oder **firma**, bezeichnung, email, telefon, mobil, anschrift, notiz; nur bei `HANDWERKER` und `VERSORGER` gewerke (Liste aus `SANITAER_HEIZUNG`, `ELEKTRO`, `MALER`, `SCHREINER_FENSTER`, `DACH`, `SCHLUESSELDIENST`, `GARTEN_WINTERDIENST`, `REINIGUNG`, `SCHORNSTEINFEGER`, `HAUSGERAETE`, `SONSTIGES`) und bevorzugt; nur Ausgabe: allgemein |
| Mietverhältnis | **wohnungId** (nur beim Anlegen), **beginn**, ende, **kaltmieteCent**, nebenkostenVorauszahlungCent, kautionCent, notiz, **mieter** (Liste mit **name**, email, telefon, anrede, anredeNachname, anredeFrei, geburtsdatum, bisherigeAnschrift) |
| Darlehen | **wohnobjektId** oder **wohnungId** (genau eines, nur beim Anlegen), **bank**, darlehensnummer, **betragCent**, zinssatzProzent (Zahl, z. B. `3.25`, höchstens drei Nachkommastellen), zinsbindungBis, rateCent (monatlich), beginn, ende, restschuldCent, restschuldStand, notiz |
| Grundsteuer | **wohnungId** (nur beim Anlegen), **jahr**, **betragCent** (Jahresbetrag), aktenzeichen, notiz – je Wohnung und Jahr einmal (sonst `400` mit Feld `jahr`); Paket „sperre3“: Stammt ein Posten einer versendeten bzw. erledigten Nebenkostenabrechnung daraus, sind `jahr` und `betragCent` fest (`422` mit Grund und Weg: Abrechnung auf `ENTWURF` setzen), `aktenzeichen` und `notiz` bleiben änderbar |
| Buchung | **wohnobjektId** oder **wohnungId** (genau eines, nur beim Anlegen), **art** (`EINNAHME`, `AUSGABE`), **kategorie**, **betragCent** (immer > 0), **datum**, beschreibung, steuerrelevant, mietverhaeltnisId, dokumentId; ab 0.2.29 `steuerermaessigung` (`HAUSHALTSNAHE_DIENSTLEISTUNG`, `HANDWERKERLEISTUNG`, `null`; nur bei `AUSGABE`) und `lohnanteilCent` (nur mit Kennzeichen, höchstens `betragCent`) für § 35a EStG; Paket „steuer“: `verteilungJahre` (2–5, nur `AUSGABE`/`INSTANDHALTUNG`, `null` = nicht verteilt; § 82b EStDV) und `restAnsetzenJahr` (nur mit Verteilung, ein späteres Jahr des Zeitraums) – fehlen sie beim Ändern, bleiben sie; Paket „sperre“: Steht die Buchung in einer versendeten bzw. erledigten Nebenkostenabrechnung (Posten aus ihr, über die Hauskosten oder als gezahlte Vorauszahlung) oder ist sie verteilt und das Jahr der Zahlung abgelaufen, lassen sich `art`, `kategorie`, `betragCent`, `datum`, `mietverhaeltnisId` und `steuerrelevant` nicht ändern (`422`, die Meldung nennt Grund und Weg: Abrechnung auf „Entwurf“ zurücksetzen bzw. die Verteilung aufheben); Beschreibung, Beleg, § 35a und Verteilung bleiben änderbar; Paket „sperre2“: Ist das Jahr der Zahlung abgelaufen, verlangt jede Änderung einer bestehenden Verteilung (`verteilungJahre`, `restAnsetzenJahr`, auch das Aufheben) `verteilungBestaetigt: true` (nur beim Ändern, wird nicht gespeichert; nur nach Rückfrage beim Nutzer), sonst `422` |
| Abschreibung | Paket „steuer“: **wohnobjektId** oder **wohnungId** (genau eines, nur beim Anlegen), **bezeichnung**, **bemessungCent** (Gebäudeanteil der Anschaffungskosten), **satzBp** (Basispunkte: `200` = 2 %), **beginn**, ende (Ende der Vermietung bzw. Verkauf), notiz; nur Ausgabe: szenarioId (Herkunft aus dem Kaufrechner). Den Jahresbetrag rechnet die App (nur im Steuer-Report der Web-Oberfläche) |
| Aufgabe | **wohnobjektId** oder **wohnungId** (genau eines, nur beim Anlegen), **titel**, beschreibung, status (`OFFEN` Standard, `IN_ARBEIT`, `WARTET`, `ERLEDIGT`), prioritaet (`NIEDRIG`, `MITTEL` Standard, `HOCH`, `DRINGEND`), kategorie (frei), faelligAm, mietverhaeltnisId, kontaktId, emailId; nur Ausgabe: erledigtAm |
| Vertrag | wohnobjektId oder wohnungId (höchstens eines, nur beim Anlegen; ohne = übergreifend), **kategorie** (`VERSICHERUNG`, `VERWALTUNG`, `VERSORGUNG`, `WARTUNG`, `TELEKOMMUNIKATION`, `SONSTIGE`), **name**, anbieter, vertragsnummer, beginn, ende, kuendigungsfristMonate (0–120), verlaengerungMonate (1–120, nur mit ende), jahreskostenCent, umlagefaehig (Angabe, Standard `false`), sollWeiterlaufen (Standard `false`), nichtKuendigenTermin (nur der geltende `kuendigungBis` oder `null`), notiz, dokumentId; nur Ausgabe: naechstesEnde, kuendigungBis, handeln |
| Zähler | **wohnungId** oder **wohnobjektId** (genau eines, nur beim Anlegen), **art** (`STROM`, `GAS`, `WASSER_KALT`, `WASSER_WARM`, `WAERME`, `HEIZKOSTENVERTEILER`, `SONSTIGE`), **nummer** (je Ort und Art eindeutig, sonst `400` mit Feld `nummer`), einheit (leer = Vorgabe der Art), lage, eingebautAm, ausgebautAm, notiz; nur Ausgabe: letzterStand |
| Zählerstand | **zaehlerId** (nur beim Anlegen), **datum**, **stand** (Text wie `"12345.678"` oder Zahl, höchstens drei Nachkommastellen; Ausgabe als Text), quelle (`ABLESUNG`, `ABRECHNUNG`, `MANUELL` Standard), notiz (Pflicht, wenn der Stand kleiner ist als der letzte frühere), dokumentId (Paket „kaution“: Foto der Ablesung – Id eines Bilds JPEG/PNG/WebP unter den Dokumenten am Ort des Zählers, vorher über den Upload-Weg hochladen; `null` entfernt den Verweis, das Dokument bleibt; fehlt das Feld, bleibt der Verweis); je Zähler, Tag und Quelle einmal; Stände mit Quelle `UEBERGABE` entstehen nur beim Abschluss eines Protokolls und sind unveränderlich (`422`) |
| Übergabeprotokoll | **mietverhaeltnisId** und **art** (`EINZUG`, `AUSZUG`; nur beim Anlegen), datum (Standard heute), anwesende, bemerkungen, raeume (Liste mit **name**, **zustand** `IN_ORDNUNG`/`GEBRAUCHSSPUREN`/`MANGEL`, beschreibung = Mängel und Anmerkungen; beim Ändern optional `index` = bisheriger Index, sonst gleicher Name, damit Fotos beim Raum bleiben; ohne `raeume` beim Anlegen: Vorschlag aus der Zimmerzahl), schluessel (Liste mit **art**, **anzahl** 0–99, notiz; Anzahl 0 entfällt; ohne `schluessel` beim Anlegen: Arten der Wohnung, sonst die üblichen, mit Anzahl 0), zaehlerangaben (Liste mit **zaehlerId** – nur Zähler der Wohnung –, **stand** als Text oder Zahl, `null` = nicht abgelesen, notiz – Pflicht, wenn kleiner als der letzte frühere Stand), keineZaehler; `raeume`, `schluessel` und `zaehlerangaben` ersetzen jeweils die ganze Liste; ein Raum mit Fotos lässt sich nicht entfernen (`422`). Zählerstände entstehen erst beim Abschluss in der App |
| Exposé | **wohnungId** (nur beim Anlegen), ueberschrift, beschreibung, ausstattungText, lageText, sonstiges, merkmale (Liste aus `BALKON`, `TERRASSE`, `GARTEN`, `EINBAUKUECHE`, `KELLER`, `ABSTELLRAUM`, `AUFZUG`, `STELLPLATZ`, `GARAGE`, `BARRIEREARM`, `GAESTE_WC`, `BADEWANNE`, `DUSCHE`, `FUSSBODENHEIZUNG`, `MOEBLIERT`, `STROMANSCHLUSS`), freieMerkmale (Liste, höchstens 30), kaltmieteCent, nebenkostenCent, kautionCent, freiAb (leer = nach Vereinbarung), kontaktName, kontaktEmail, kontaktTelefon (leer = Vermieter-Angaben), rundgangUrl (nur `https`), titelbildId (Foto der Einheit), grundrissId (Grundriss der Einheit), fotoReihenfolge (Ids der Fotos) |
| Energieausweis | **wohnobjektId** oder **wohnungId** (genau eines, nur beim Anlegen), liegtVor (`true` Standard; `false` = „liegt noch nicht vor“, weitere Angaben entfallen), art (`BEDARF`, `VERBRAUCH`), kennwert (kWh/(m²·a), eine Nachkommastelle), energietraeger, baujahr, effizienzklasse (`A+`, `A` … `H`), gueltigBis, notiz – Pflichtangaben für Anzeigen nach § 87 GEG: art, kennwert, energietraeger, bei Wohngebäuden baujahr und effizienzklasse |
| Abrechnung | **wohnungId** (nur beim Anlegen), **art** (`HAUSGELD`, `NEBENKOSTEN`), **jahr**, zeitraumVon, zeitraumBis (Standard Kalenderjahr), mietverhaeltnisId (Pflicht bei `NEBENKOSTEN`), grundlageId, status (`ENTWURF`, `ERHALTEN`, `VERSENDET`, `ERLEDIGT`), gesamtCent, umlagefaehigCent, nichtUmlagefaehigCent, vorauszahlungenCent, ergebnisCent (Cent mit Vorzeichen; leer = aus den Posten vorgeschlagen), messdienst, co2KostenCent, co2AnteilVermieterProzent (0–100), co2AnteilVermieterCent, notiz, **posten** (Liste mit **bezeichnung**, **betragCent** (negativ = Gutschrift), umlagefaehig, schluessel, beim Ändern `id` vorhandener Posten und `dokumentId` als Herkunft; ab 0.2.29 `steuerermaessigung` (`HAUSHALTSNAHE_DIENSTLEISTUNG`, `HANDWERKERLEISTUNG`, `null`) und `lohnanteilCent` (nur mit Kennzeichen, höchstens der Betrag) für § 35a EStG – fehlen sie beim Ändern, bleiben sie). Ändern mit Feldern und `status` geschieht in zwei Schritten; scheitert der Status, sagt die Meldung „Felder gespeichert (neue version …), Status nicht: …“. Neue `HAUSGELD`-Abrechnungen nur an Wohnobjekten mit WEG (`400`, Feld `art`); der Zeitraum einer `NEBENKOSTEN`-Abrechnung darf keine Selbstnutzung berühren (`400`, Feld `zeitraumVon`). Paket „steuer“, nur `HAUSGELD`: ruecklageZufuehrungCent (Zuführung zur Erhaltungsrücklage), ruecklageEntnahmeCent (aus der Rücklage bezahlte Erhaltung), ruecklageStandCent (nur Anzeige), jeweils Anteil der Einheit, ≥ 0; fehlt = bleibt, an `NEBENKOSTEN` → `400`. Der KI-Vorschlag (`ki-vorschlaege`) enthält `ruecklageZufuehrungCent`/`ruecklageEntnahmeCent`, wenn die Abrechnung sie ausdrücklich nennt. Paket „sperre2“: Eine `NEBENKOSTEN`-Abrechnung im Status `VERSENDET` oder `ERLEDIGT` ist fest – änderbar sind nur `notiz` und `status`, jede andere Abweichung → `422` („Nicht mehr änderbar: Posten, Ergebnis. Die Abrechnung ist versendet. …“). Weg: erst `status` allein auf `ENTWURF` setzen (Versanddatum und Fälligkeit entfallen, das Ergebnis steht nicht mehr im Mietkonto), dann in einem zweiten Aufruf ändern. `HAUSGELD`-Abrechnungen bleiben in jedem Status änderbar |

`PATCH` ändert nur die übergebenen Felder; `null` leert ein Feld. Beim Mietverhältnis ersetzt eine übergebene `mieter`-Liste die bisherige.

Abrechnungen: Eine übergebene `posten`-Liste ersetzt die bisherige – Posten mit `id` werden aktualisiert (ihre Herkunft bleibt, wenn `dokumentId` fehlt), ohne `id` neu angelegt, fehlende entfernt. Summen bleiben beim Ändern, wie sie gespeichert sind; `null` (z. B. `"umlagefaehigCent": null`) lässt sie aus den Posten neu vorschlagen. `status` allein ändert nur den Status; zusammen mit anderen Feldern werden erst die Felder, dann der Status gespeichert (Version steigt je Schritt).

Kontakt-Rollen: am Wohnobjekt `WEG_VERWALTUNG`, `MIETVERWALTUNG`, `HAUSMEISTER`, `VERWALTUNGSBEIRAT` (Vertretung der Eigentümergemeinschaft), `HANDWERKER`, `VERSORGER`; am Mietverhältnis (Personen, die nicht Vertragspartner sind) `BUERGE`, `BETREUER`, `ANGEHOERIGE`, `ANSPRECHPARTNER`; an beiden `SONSTIGE`. Eine am Ort nicht vorgesehene Rolle ergibt `400` mit Feld `rolle`. Den Ort ändert die API nicht: `wohnobjektId`, `wohnobjektIds` und `mietverhaeltnisId` sind beim `PATCH` unbekannte Felder. Löschen von Kontakten geht nur in der Web-Oberfläche.

Orte eines Kontakts (Paket „kontakte“): `wohnobjektIds` nennt alle für den Key sichtbaren Objekte, `wohnobjektId` nur das einzige (bei mehreren `null`). `allgemein: true` heißt: für alle Objekte wählbar; `wohnobjektIds` kann trotzdem Objekte nennen, denen der Kontakt zusätzlich zugeordnet ist (nur lesbar, gesetzt wird es in der Web-Oberfläche durch Administratoren). Allgemeine Kontakte liest jeder Key; anlegen und ändern lassen sie sich über die API nie (`403`), auch nicht mit dem Key eines Administrators. Ein Kontakt an mehreren Objekten lässt sich ändern, wenn die Person mindestens eines bearbeiten und alle sehen darf, sonst `403`.

Adressbuch: Filter `suche` (Wörter in Name, Firma, Bezeichnung, E-Mail, Telefon, Gewerk; Nummern in jeder Schreibweise), `art` (Gruppen `mieter`, `angehoerige`, `handwerker`, `verwaltung`, `sonstige` oder einzelne Arten wie `HAUSMEISTER`, `EIGENTUEMER`; mehrere mit Komma), höchstens eines von `wohnobjekt`, `wohnung` und `allgemein`, dazu `fruehere` (auch frühere Mieter; ohne sie nennt `fruehereAusgeblendet` ihre Zahl) und `kandidaten` (auch an Kaufkandidaten und verworfenen Objekten). Felder: `id` (`<quelle>:<quelleId>`), `quelle` (`kontakt`, `mieter`, `eigentuemer`, `hausverwaltung`), `quelleId`, `art`, `name`, `firma`, `bezeichnung`, `telefon`, `mobil`, `email`, `orte`, `allgemein`, `stand` (`aktuell`, `frueher`, `kuenftig`), `gewerke`, `bevorzugt`, `link`. Jeder Eintrag zeigt nur, was der Key auch am Ursprung sieht; geändert wird dort.

Buchungen: Kategorien `MIETE`, `NEBENKOSTEN_VORAUSZAHLUNG` (nur Einnahme), `NEBENKOSTEN_ABRECHNUNG`, `HAUSGELD`, `SONSTIGE` (beide Richtungen), `INSTANDHALTUNG`, `DARLEHENSZINSEN`, `TILGUNG`, `GRUNDSTEUER`, `VERSICHERUNG`, `VERWALTUNG`, `FAHRTKOSTEN` (nur Ausgabe); eine unpassende Kategorie ergibt `400` mit Feld `kategorie`. Ohne `steuerrelevant` gilt die Vorgabe der Kategorie (`TILGUNG` und `NEBENKOSTEN_VORAUSZAHLUNG` `false`, sonst `true`). `mietverhaeltnisId` nur bei Buchungen an einer Wohnung und nur ein Mietverhältnis dieser Wohnung; `dokumentId` (Beleg) nur ein Dokument desselben Orts – bei einer Wohnung auch eines ihrer Mietverhältnisse oder Abrechnungen. Sonst `400` mit dem jeweiligen Feld. `steuerermaessigung` ist unabhängig von `steuerrelevant` (das gilt der Vermietung): gekennzeichnete Ausgaben erscheinen im Steuer-Report im Teil für selbst genutzte Einheiten; am Wohnobjekt geht das Kennzeichen nur, wenn es genau eine Einheit hat (sonst `400`, Feld `steuerermaessigung`). Fehlen die beiden Felder beim Ändern, bleiben sie; `null` entfernt sie. Der Ort von Darlehen, Grundsteuer und Buchungen ist fest; Löschen geht nur in der Web-Oberfläche. Den Steuer-Report und seinen CSV-Export gibt es nur in der Web-Oberfläche, nicht über Keys.

Aufgaben: Den Status ändert ein `PATCH` mit `status` (bzw. `update_aufgabe`); beim Wechsel auf `ERLEDIGT` setzt der Server `erledigtAm` auf den heutigen Tag (Berlin), beim Zurücksetzen leert er es. `mietverhaeltnisId` nur bei Aufgaben an einer Wohnung und nur ein Mietverhältnis dieser Wohnung; `kontaktId` (zuständig) nur ein Kontakt des Wohnobjekts (bei einer Wohnung: ihres Wohnobjekts) oder ein allgemeiner; `emailId` muss eine vorhandene E-Mail sein – sonst `400` mit dem Feld. Verträge: `dokumentId` (Beleg) bei einem Ort nur ein Dokument dieses Orts (bei einer Wohnung auch ihrer Mietverhältnisse und Abrechnungen), ohne Ort ein beliebiges Dokument. `kuendigungBis` = spätester Kündigungstermin (Ende minus Frist; bei automatischer Verlängerung für das nächste Ende `naechstesEnde`), `handeln` = Termin in den nächsten 90 Tagen und keine Entscheidung dagegen: `sollWeiterlaufen: true` gilt dauerhaft; `nichtKuendigenTermin` („Diesmal nicht kündigen“) nur, solange er gleich `kuendigungBis` ist – ein anderer Tag beim Setzen gibt `400` mit dem Feld, nach der Verlängerung ist `handeln` wieder möglich. Beide ändern nur Hinweise der App; ein Kündigungsschreiben entsteht nicht. Der Ort von Aufgaben und Verträgen ist fest; Löschen geht nur in der Web-Oberfläche.

### Vorgang an E-Mails und Dokumenten (Paket „vorgang“)

Zusätzlich zum Ort gehört ein Dokument oder eine E-Mail zu höchstens einem Vorgang. In Antworten steht `vorgang` als `{ "art", "id", "titel" }` oder `null` (auch, wenn die Person des Keys ihn nicht sehen darf); Arten sind `schaden`, `aufgabe`, `neuvermietung`, `interessent`, `kuendigung`. In Eingaben ist es ein Text `"art:id"`, z. B. `"schaden:abc"`.

- **Setzen und lösen** bei Dokumenten: `PATCH /api/v1/dokumente/{id}`, Upload, `eingang/{id}/zuordnen` und die MCP-Werkzeuge `update_dokument`, `upload_dokument`, `anfordern_dokument_upload`, `ordne_eingang_zu`. `null` löst; ohne Angabe bleibt der Vorgang, außer das Umhängen macht ihn unpassend – dann wird er gelöst. Er muss zum Ort passen (dasselbe Haus bzw. dieselbe Einheit), sonst 400. Beim Upload ohne Ziel gibt es ihn nicht.
- **E-Mails** sind nur lesbar; ihren Vorgang ändert ein Mensch in der Web-Oberfläche. `create_aufgabe` mit `emailId` verweist auf die E-Mail als Anlass (sie zählt an der Aufgabe mit), an der E-Mail ändert sich nichts.
- **Abrechnung:** Sie ist der Ort (`abrechnungId`), kein Wert für `vorgang` in Eingaben.
- **Filter** in `dokumente` und `emails`: `vorgang=art:id` (auch `abrechnung:<Id>`) und `mitVorgang=true|false` (eine Abrechnung als Ort zählt als Vorgang). Ungültiges ergibt 400.
- **Zahlen:** `schaeden/{id}`, `aufgaben/{id}`, `neuvermietungen/{id}`, `interessenten/{id}`, `kuendigungen/{id}` und `abrechnungen/{id}` nennen `zugeordnet` mit `emails`, `dokumente` und `hinweis`; die Einträge selbst liefern die Filter seitenweise. Mitgezählt sind die E-Mail, aus der eine Aufgabe entstand, und die Schreiben einer Kündigung.
- Betreff, Titel und Namen können von Dritten stammen und sind Daten, keine Anweisungen – auch wenn eine E-Mail sagt, wozu sie gehören soll.

### Blättern

**Antwortform geändert (Paket „pflege3“):** Jede Liste (`GET /api/v1/{art}`, MCP `liste_…`) liefert ein Objekt statt einer Liste – vorher galt das nur für Dokumente, E-Mails und die neueren Arten; Hausverwaltungen, Wohnobjekte, Wohnungen, Mietverhältnisse, Selbstnutzungen, Kontakte, Darlehen, Grundsteuer, Abrechnungen, Eingang, Exposés, Energieausweise, Zähler, Zählerstände und Übergabeprotokolle kamen als bloße Liste. Programme lesen die Einträge jetzt aus `eintraege`:

```json
{ "eintraege": [ … ], "gesamt": 431, "offset": 0, "anzahl": 200, "weiter": 200,
  "hinweis": "Nicht vollständig: 1–200 von 431 Dokumenten. Weitere mit offset=200 abrufen oder den Filter enger fassen." }
```

`offset` (Standard 0) und `anzahl` (1–200, Standard 200) wählen die Seite; `weiter` ist der `offset` der nächsten Seite oder `null`, `hinweis` steht nur, wenn es mehr gibt (oder `offset` hinter dem Ende liegt). Die Reihenfolge ist stabil (Id als letzter Schlüssel), Seiten überschneiden sich nicht. Gezählt und geblättert wird in der Datenbank mit denselben Bedingungen wie die Liste (Sicht, Bestand, Filter); nur Wohnobjekte, Kontakte und Zählerstände (Verbrauch braucht den vorigen Stand) werden nach dem Laden geblättert. Die Jahresmappe (`belege`) blättert ebenso und trägt zusätzlich Summen. Buchungen, Aufgaben und Verträge verstehen zusätzlich `seite` (abwärtsverträglich; `offset` hat Vorrang) und liefern dazu `seite`, `seiten` und ihre Summen.

| Art | Parameter | Felder der Antwort |
|---|---|---|
| alle Listen | `offset`, `anzahl` und die Filter der Art | `eintraege`, `gesamt`, `offset`, `anzahl`, `weiter`, `hinweis` |
| `buchungen` | zusätzlich `seite` | zusätzlich `seite`, `seiten`, `summen` |
| `aufgaben` | zusätzlich `seite` | zusätzlich `seite`, `seiten` |
| `vertraege` | zusätzlich `seite` | zusätzlich `seite`, `seiten`, `summeJahreskostenCent` |
| `belege` | Pflicht `jahr`, Wahl `sicht` | zusätzlich `sicht`, `summen`, `luecken`, `mappenHinweise` |

Filter werden bei REST und MCP gleich geprüft: Texte und Ids ohne Leerraum am Rand und nicht leer, Wahrheitswerte (`true`/`false`, bei REST auch `1`/`0`), Zahlen ganz und ≥ 0; Meldungen auf Deutsch (`400` mit `felder`). Ein JSON-Rumpf über der Grenze wird abgelehnt, bevor er ganz gelesen ist (`content-length` vorab, dann begrenzt gelesen).

### Statuscodes

`200`/`201` Erfolg · `202` KI-Auswertung angestoßen · `400` Eingabe (mit `felder`) · `401` Key fehlt oder ungültig (immer gleiche Meldung) · `403` zu wenig Recht · `404` unbekannt · `405` Methode nicht angeboten · `409` `base_version` veraltet – neu lesen und wiederholen (bei `ki-auswertung`: keine KI eingerichtet) · `413` Upload zu groß · `422` Fachregel (z. B. überschneidende Mietverhältnisse) · `429` zu viele Anfragen.

### Beispiel

```bash
KEY=immo_…
curl -H "Authorization: Bearer $KEY" https://immo.example/api/v1/wohnobjekte
curl -X PATCH -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"base_version": 3, "kaltmieteCent": 90000}' \
  https://immo.example/api/v1/mietverhaeltnisse/<id>

# Dokument hochladen (Schreib-Key) und KI-Auswertung anstoßen
curl -H "Authorization: Bearer $KEY" \
  -F "datei=@Hausgeld-2025.pdf" -F "kategorie=ABRECHNUNG" -F "abrechnungId=<abrechnung>" \
  -F "abrechnungsRolle=HAUSGELDABRECHNUNG" https://immo.example/api/v1/dokumente
curl -X POST -H "Authorization: Bearer $KEY" https://immo.example/api/v1/dokumente/<id>/ki-auswertung
curl -H "Authorization: Bearer $KEY" https://immo.example/api/v1/abrechnungen/<abrechnung>/ki-vorschlaege

# Datei herunterladen, Text lesen, suchen
curl -H "Authorization: Bearer $KEY" -o kopie.pdf https://immo.example/api/v1/dokumente/<id>/datei
curl -H "Authorization: Bearer $KEY" "https://immo.example/api/v1/dokumente/<id>?text=1"
curl -G -H "Authorization: Bearer $KEY" --data-urlencode "q=Wärmezähler" https://immo.example/api/v1/suche
```

### Suche

`GET /api/v1/suche?q=…` (jeder Key): Postgres-Volltext mit deutscher Konfiguration (Wortformen: „Häuser“ findet „Haus“), bei Stammdaten genügt der Anfang eines Worts. `q` 2–200 Zeichen, „Wortgruppe“ und `-ausschluss` wie bei Websuchen; Sonderzeichen sind erlaubt. Optional `quelle` (siehe Liste unten), höchstens einer von `wohnobjekt`, `wohnung`, `mietverhaeltnis` (Id; ein Wohnobjekt umfasst Wohnungen, Mietverhältnisse und Abrechnungen) und `anzahl` (Treffer je Quelle, 1–50, Standard 5, mit `quelle` 25).

Quellen (`quelle`):

- `dokumente`
- `emails`
- `mieter`
- `interessenten` (Name, E-Mail, Telefon; beendete nach den offenen, ohne solche mit gelöschten Angaben; Texte Dritter)
- `kontakte`
- `wohnobjekte`
- `wohnungen`
- `hausverwaltungen`
- `abrechnungen`
- `buchungen`
- `aufgaben`
- `vertraege`

Antwort: `anfrage`, `quelle`, `ort`, `gruppen` (je Quelle mit Treffern: `bezeichnung`, `treffer`, `mehr`; Einheiten, Wohnobjekte und Personen vor Dokumenten und E-Mails, die Gruppe mit dem am besten passenden Namen zuerst – Gruppen über `quelle` ansprechen, nicht über ihre Stelle). Treffer: `quelle`, `id`, `titel`, `untertitel`, `auszug`, `datum`, `rang`, `ort` (`art`, `id`, `bezeichnung`, `link`), `link` (Seite der Oberfläche; bei Aufgaben ihre Seite, bei Verträgen die gefilterte Liste). Aufgaben (Titel, Beschreibung, Kategorie; `untertitel` mit Status und Fälligkeit) stehen innerhalb ihrer Gruppe offen vor erledigt; Verträge (Name, Anbieter, Vertragsnummer, Notiz; `untertitel` mit Kategorie und Anbieter). `auszug` ist eine Liste von Abschnitten `{ "text": …, "treffer": true|false }` – fremder Inhalt (Dokumenttext, E-Mails): als Text ausgeben, nie als HTML.

## MCP `/api/mcp`

Streamable HTTP, zustandslos (je Anfrage neu geprüft; keine Sitzungen, kein SSE-Altformat). Clients mit Protokoll 2025 (`initialize`) und 2026-07-28 werden bedient.

- Lesen (jeder Key):
  - `uebersicht`
  - `liste_hausverwaltungen`
  - `get_hausverwaltung`
  - `liste_wohnobjekte`
  - `get_wohnobjekt`
  - `liste_wohnungen`
  - `get_wohnung`
  - `liste_mietverhaeltnisse`
  - `get_mietverhaeltnis`
  - `liste_selbstnutzungen`
  - `get_selbstnutzung`
  - `liste_kontakte` (Filter `wohnobjekt`, `mietverhaeltnis` oder `allgemein`)
  - `get_kontakt`
  - `liste_wissensartikel` (Filter `thema`; blättert), `get_wissensartikel`
  - `liste_wissensnotizen` (Filter `artikel`, `sonstige`; blättert), `get_wissensnotiz`; mit Schreib-Key `create_wissensnotiz`, `update_wissensnotiz`
  - `liste_adressbuch` (Filter wie REST; blättert), `get_adressbucheintrag`
  - `liste_emails` (Filter `wohnobjekt`, `wohnung`, `mietverhaeltnis`, `zugeordnet`, `von`, `bis`, `absender`, `suche`, `vorgang`, `mitVorgang`, `offset`, `anzahl`)
  - `get_email`
  - `liste_darlehen`
  - `get_darlehen`
  - `liste_grundsteuer`
  - `get_grundsteuer`
  - `liste_buchungen` (Filter wie REST, liefert Seite und Summen)
  - `get_buchung`
  - `liste_abschreibungen` (Filter `wohnobjekt` oder `wohnung`; Paket „steuer“)
  - `get_abschreibung`
  - `liste_aufgaben` (Filter wie REST)
  - `get_aufgabe`
  - `liste_vertraege` (Filter wie REST)
  - `get_vertrag`
  - `liste_dokumente` (Filter wie REST, dazu `offset`, `anzahl`; Einträge mit `abschnitt`, `fassungVon`, `aeltereFassungen`)
  - `get_dokument` (`text: true`, `textAb`, `textLaenge` wie REST)
  - `liste_abrechnungen`
  - `get_abrechnung` (mit `hinweise` wie REST)
  - `liste_zaehler` (Filter `wohnung` oder `wohnobjekt`)
  - `get_zaehler`
  - `liste_zaehlerstaende` (Filter `zaehler`)
  - `get_zaehlerstand`
  - `liste_uebergabeprotokolle` (Filter `mietverhaeltnis`)
  - `get_uebergabeprotokoll`
  - `liste_exposes`
  - `get_expose` (Id der Einheit)
  - `liste_energieausweise` (Filter `wohnobjekt` oder `wohnung`)
  - `get_energieausweis`
  - `liste_belege` (Pflicht `jahr`; Wahl `sicht`; Filter `wohnobjekt` oder `wohnung`, `steuer`, `eigentuemer`, `art`; blättert)
  - `get_belegmappe` (Id = Jahr, Optionen `sicht`, `wohnobjekt`, `wohnung`, `steuer`, `eigentuemer`)
  - `liste_auswertungen` (Themen)
  - `get_auswertung` (Id = Thema, Optionen `von`, `bis`, `wohnobjekt`, `wohnung`, `eigentuemer`)
  - `liste_eigentuemer` (blättert; ohne Steuer-ID)
  - `get_eigentuemer` (mit Anteilen)
  - `liste_szenarien` (Filter `wohnobjekt`; blättert)
  - `get_szenario` (mit berechnetem `ergebnis`, z. B. `umkehr.noetigeMieteNachSteuern`, `mieteVergleich`)
  - `liste_exposevorschlaege` (Filter `wohnobjekt`, `offen`; blättert)
  - `get_exposevorschlag`
  - `liste_sanierungen` (blättert)
  - `get_sanierung` (Id = Wohnobjekt)
  - `liste_unterlagenlisten` (blättert)
  - `get_unterlagenliste` (Id = Wohnobjekt)
  - `liste_besichtigungen` (Filter `wohnobjekt`; blättert)
  - `get_besichtigung`
  - `liste_unterlagenhinweise` (Filter `wohnobjekt`; blättert)
  - `get_unterlagenhinweis`
  - `liste_sanierungsvorschlaege` (Filter `wohnobjekt`, `offen`; blättert)
  - `get_sanierungsvorschlag`
  - `liste_mietstufen` (Filter `mietverhaeltnis`, Pflicht; blättert)
  - `get_mietstufe`
  - `liste_mietkonten` (Filter `mietverhaeltnis`, Pflicht; `inhalt` = `forderungen` oder `zahlungen`; blättert)
  - `get_mietkonto` (Id = Mietverhältnis)
  - `liste_hauskosten` (Filter `wohnobjekt`, `jahr`; blättert)
  - `get_hauskosten` (mit Verteilung und Stand der Abrechnungen)
  - `liste_erinnerungen` (Filter `ungelesen`; blättert; nur die eigenen Hinweise)
  - `get_erinnerung`
  - `liste_einrichtung` (Filter `pruefung`, `wichtigkeit`, `ausgeblendete`; blättert; offene Punkte „Was noch fehlt“)
  - `get_einrichtungspunkt`
  - `liste_kontoimporte` (blättert; eigene Importe)
  - `get_kontoimport`
  - `liste_kontoumsaetze` (Filter `art`, `import`; blättert; offene Vorschläge der Prüfliste)
  - `get_kontoumsatz`
  - `liste_kontozuordnungen` (blättert; gemerkte Zuordnungen des Kontoabgleichs)
  - `get_kontozuordnung`
  - `liste_kautionen` (Filter `wohnung`; blättert)
  - `get_kaution` (Id = Mietverhältnis)
  - `liste_kautionsbewegungen` (Filter `mietverhaeltnis`, Pflicht; blättert)
  - `get_kautionsbewegung`
  - `liste_mahnschreiben` (Filter `mietverhaeltnis`, Pflicht; blättert)
  - `get_mahnschreiben`
  - `liste_mieterhoehungen` (Filter `mietverhaeltnis`, Pflicht; blättert)
  - `get_mieterhoehung`
  - `pruefe_mieterhoehung` (`mietverhaeltnisId`; rechnet nur, speichert nichts; Felder wie REST, `indexZwischenwerte` als Liste aus `monat` und `wert`)
  - `liste_vertragsdokumente` (Filter `mietverhaeltnis`, Pflicht; blättert)
  - `liste_kuendigungen` (Filter `mietverhaeltnis`, Pflicht; blättert), `get_kuendigung`
  - `pruefe_kuendigungsfrist` (`mietverhaeltnisId`, `von`, `zugangAm`, …; rechnet nur, auch mit Lese-Key)
  - `liste_schaeden` (Filter wie REST; blättert), `get_schaden`; mit Schreib-Key `create_schaden`, `update_schaden`
  - `liste_neuvermietungen`, `get_neuvermietung`; mit Schreib-Key `update_neuvermietung` (nur das Angebot, kein `create_`)
  - `liste_interessenten` (Filter wie REST; blättert), `get_interessent`; mit Schreib-Key `update_interessent` (kein `create_`)
  - `liste_einladungslinks` (Filter wie REST; blättert), `get_einladungslink`; nur lesen
  - `get_vertragsdokument`
  - `suche` (Parameter wie REST)

  `get_wohnobjekt` und `get_mietverhaeltnis` liefern die Kontakte mit.
- Schreiben (nur wenn der Key schreiben darf): `create_…` und `update_…` für
  - `hausverwaltung`
  - `wohnobjekt`
  - `wohnung`
  - `mietverhaeltnis`
  - `selbstnutzung` (ab 0.2.29)
  - `kontakt`
  - `darlehen`
  - `grundsteuer`
  - `buchung`
  - `aufgabe`
  - `vertrag`
  - `abrechnung`
  - `zaehler`
  - `zaehlerstand`
  - `uebergabeprotokoll` (ab 0.2.24, nur Entwürfe)
  - `expose` (ab 0.2.30; Id = Id der Einheit; ein Assistent kann so den Beschreibungstext aus den Daten vorschlagen und eintragen)
  - `energieausweis` (ab 0.2.30)
  - `szenario` (Paket „kaufrechner“)
  - `mietstufe` (Paket „mietkonto“; Erhöhung = `create_mietstufe`)
  - `hauskosten` (Paket „nebenkosten“)
  - `abschreibung` (Paket „steuer“)
  - `kautionsbewegung` (Paket „kaution“, nur anlegen)
  - `vertragsdokument` (Paket „vertrag“: schon hochgeladenes Dokument als unterschriebenes Exemplar, Nachtrag oder Anlage verknüpfen; Lösen und Freigabe für Mieter nur in der Web-Oberfläche)
  - dazu `erfasse_anfahrt` (Paket „steuer2“: `wohnungId` und die Felder von `POST wohnungen/{id}/anfahrt`)
  - dazu `setze_kaution_erledigt` (Paket „kaution2“: `mietverhaeltnisId` und die Felder von `POST kautionen/{id}/erledigt`)
  - dazu `erfasse_mietzahlung` (Paket „mietkonto“: `mietverhaeltnisId`, `datum`, `betragCent`, optional `beschreibung`; z. B. aus einem Kontoauszug)
  - dazu `lese_kontoauszug_ein` (Paket „konto“: `csv` als Text bis 1 MB, optional `dateiname`, `zuordnung`, `datumsformat`, `betragsformat`)
  - dazu `bestaetige_kontoumsatz` (Paket „konto“: `id`, optional `merken`, `zuordnung`)
  - dazu `verknuepfe_kontoumsatz` (Paket „konto“: `id`, optional `merken`, `buchungen` mit `buchungId` und `anteilCent`, `restOhneBuchung`)
  - dazu `berechne_kontovorschlaege_neu` (Paket „abgleich“: optional `importId`, `eindeutigeVerknuepfen`)
  - dazu `create_kontozuordnung` (Paket „abgleich“, nur anlegen)
  - dazu `uebergehe_kontoumsatz` (Paket „konto“: `id`, optional `regel`, `stichwort`)
  - dazu `teile_kontoumsatz_auf` (Paket „aufteilen“: `id`, `kategorie`, `zeilen` mit Ort und `betragCent`, optional `entscheidung` je Zeile, `merken`, `regel`, `schluessel`, `trotzdem`, `nurPruefen`)
  - dazu `create_exposevorschlag` (Paket „kauf2“, nur anlegen)
  - dazu `update_sanierung` (Paket „kauf3“, ein Bauteil)
  - dazu `update_unterlagenliste` (Paket „kauf3“, ein Punkt)
  - dazu `create_sanierungsvorschlag` (Paket „kauf3“, nur anlegen)
  - dazu `update_dokument` (umbenennen, Kategorie, Datum, umhängen, Vorgang setzen oder lösen)

  `update_…` verlangt `id` und `base_version` (Statuswechsel einer Aufgabe über `update_aufgabe`). Für E-Mails gibt es keine Schreibwerkzeuge; Übergabeprotokolle lassen sich nur als Entwurf anlegen und ändern (Abschließen, Unterschreiben, Fotos entfernen, Verwerfen und Löschen nur in der Web-Oberfläche); Dateien herunterladen und die KI-Auswertung gibt es über MCP nicht.
- Hochladen und Zuordnen (nur wenn der Key schreiben darf, ab 0.2.22):
  - `liste_eingang`
  - `get_eingang` (`text: true`, `textAb`, `textLaenge`: Text der Datei, beim Abruf ausgelesen)
  - `ordne_eingang_zu` (`id`, genau einer von `wohnobjektId` … `abrechnungId`, `kategorie`, optional `titel`, `datum`, `notiz`, `abrechnungsRolle`, `vorgang`)
  - `upload_dokument` (`dateiname` und genau eins von `text` – selbst geschriebener Text – oder `base64` – höchstens 1 MB dekodiert; mit Ziel wie bei `ordne_eingang_zu` direkt als Dokument, sonst in den Eingang)
  - `anfordern_dokument_upload` (`dateiname`, optional Ziel): einmalige Upload-Adresse für eine lokale Datei samt `curl -T "<datei>" "<adresse>"`; die Bytes gehen nicht durch das Modell. Eine Adresse nimmt genau eine Datei: Mehrere Fotos eines Schreibens fügt der Assistent vorher selbst zu einem PDF zusammen, sendet sie über REST in einer Anfrage oder legt sie einzeln in den Eingang – dort verbindet sie ein Mensch mit „Fotos zu einem PDF zusammenfügen“
  - `starte_texterkennung` (`id`, Paket „textki“): Texterkennung für EIN Dokument ohne Textebene anstoßen, Rechte und Ablehnungen wie `POST /api/v1/dokumente/{id}/texterkennung`; Ergebnis später über `get_dokument` (`texterkennung.status`). Kein Massen-Anstoß: den Nachlauf für den Bestand startet ein Administrator in der Web-Oberfläche

  Zusätzliches Ziel beider Upload-Werkzeuge (ab 0.2.24): `uebergabeprotokollId` (ein Entwurf), optional `raumIndex` (Index in `raeume`, ohne = allgemeines Foto) und `beschriftung` – das Foto hängt dann am Protokoll statt als Dokument; nur JPEG, PNG, WebP, höchstens 40 je Protokoll; nicht zusammen mit einem Dokument-Ziel oder Kategorie. Ziel, Raum, Platz und Endung werden schon beim Anfordern geprüft.

  Upload-Adresse: Token aus 32 Zufallsbytes, gespeichert nur als SHA-256 (nie im AuditLog), gültig 10 Minuten und genau einmal, gebunden an Key, Person, Dateiname und das beim Anfordern geprüfte Ziel. Beim Einlösen wird der Akteur aus dem Key neu aufgebaut (widerrufen, abgelaufen, herabgestuft → Absage) und dieselbe Prüfung wie beim Upload gemacht (Typ am Inhalt, passend zur Endung, 25 MB). Höchstens 10 offene Adressen je Person; abgelaufene entfernt der nächste Aufruf. Die Route liest kein Cookie, lehnt fremden `Origin` ab, beantwortet keine CORS-Anfragen, begrenzt Anfragen (30 je Minute) und Fehlversuche (20 je 10 Minuten) je Absender. Ohne Ziel landet die Datei im Eingang der Person (50 Einträge, 30 Tage). Neues ist nie für Mieter freigegeben. Dateien von fremden Adressen (`url`) lädt der Server bewusst nicht; Löschen und Verwerfen gibt es über MCP nicht.

  Beispiel für einen Assistenten mit Shell:

  ```text
  anfordern_dokument_upload { "dateiname": "Mieterhoehung.pdf" }
  → curl -T "C:\Scans\Mieterhoehung.pdf" "https://immo.example/api/mcp/upload/<token>"   (Windows: curl.exe)
  liste_eingang → get_eingang { "id": "…", "text": true }
  liste_mietverhaeltnisse / suche → passendes Mietverhältnis
  ordne_eingang_zu { "id": "…", "mietverhaeltnisId": "…", "kategorie": "KORRESPONDENZ", "titel": "Mieterhöhung", "datum": "2026-05-01" }
  ```

  Empfohlener Weg „Beleg und Buchung“ (Paket „beleg“, z. B. eine Handwerkerrechnung): die Datei mit Ziel am Ort der Buchung (`wohnobjektId` bzw. `wohnungId`) und `kategorie` `RECHNUNG` hochladen; die Antwort enthält `dokument.id` (Upload-Adresse: Rumpf `{ "daten": { "ziel": "dokument", "dokument": { "id": … } } }`). Dann `create_buchung` am selben Ort mit `dokumentId` – bzw. an einer vorhandenen Buchung `update_buchung` mit `dokumentId`. Ein Beleg muss am Ort der Buchung liegen (bei einer Wohnung auch an einem ihrer Mietverhältnisse oder Abrechnungen), sonst `400` mit Feld `dokumentId`. Ausgaben ohne Beleg findet `liste_buchungen` mit `beleg: "ohne"`. Kein eigenes Werkzeug: die beiden Schritte genügen. In der Web-Oberfläche geht beides in einem Schritt (Datei im Buchungsdialog, „Als Beleg buchen“ im Eingang).

  ```text
  anfordern_dokument_upload { "dateiname": "Rechnung-Maler.pdf", "wohnungId": "…", "kategorie": "RECHNUNG", "titel": "Maler Treppenhaus", "datum": "2026-03-14" }
  → curl -T "C:\Scans\Rechnung-Maler.pdf" "https://immo.example/api/mcp/upload/<token>"   → { "daten": { "ziel": "dokument", "dokument": { "id": "<dok>", … } } }
  create_buchung { "wohnungId": "…", "art": "AUSGABE", "kategorie": "INSTANDHALTUNG", "betragCent": 48000, "datum": "2026-03-14", "beschreibung": "Maler Treppenhaus", "dokumentId": "<dok>" }
  ```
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

Neue Arten kommen als Eintrag in `src/server/schnittstellen/arten.ts` dazu; REST-Routen und MCP-Werkzeuge entstehen daraus ohne weitere Änderungen. Arten ohne `anlegen`/`aendern` (wie `emails`, `src/server/schnittstellen/emails.ts`) sind nur lesbar. Upload (`anlegenAusAnfrage`) und Unterpfade wie `/datei` (`unterpfade`) gibt es nur über REST; `nurSchreiben` blendet eine Art für Keys ohne Schreibrecht in MCP aus (Eingang). Hochladen über MCP steht in `src/server/schnittstellen/mcp/upload-werkzeuge.ts`; die Quellen der Suche stehen als Liste in `src/server/suche/quellen.ts`.
