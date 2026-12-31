# Formulare und Dialoge: Einstufung

Richtlinie des Eigentümers (Paket „detailfeld“): keine großen Popups. **Kurz** (bis fünf Felder, Bestätigungen, Löschen) bleibt ein Popup. **Mittel** (ein Eintrag mit mehr Feldern) öffnet im **Detailfeld** rechts neben der Seite, auf schmalen Flächen als ganze Seite mit „Zurück“. **Groß** (mehrere Abschnitte, Tabellen, Vorschau, mehrere Schritte) ist eine **eigene Seite**. Es zählt der größte Zustand des Formulars.

Die Regel steht als reine Funktion in `src/lib/formular/stufe.ts` (`formularStufe`); `FormularDialog` wendet sie auf die Zahl seiner Felder an (`feldzahl`, wenn die Felder in `zusatz` stehen; `mindestens="mittel"`, wenn Geschwister schon im Detailfeld stehen). Bausteine und Verhalten: [entwurf.md](entwurf.md), Abschnitt 6 „Popup, Detailfeld, eigene Seite“. Der Test `src/lib/formular/dialoge-liste.test.ts` verlangt, dass jede Datei mit einem Dialog, Detailfeld oder einer Formularseite hier steht.

„Felder“ = größter Zustand, bedingte Felder mitgezählt. Wo mehrere Fotos zu einem PDF werden (`DateiOderFotos`), kommt je Foto eine Zeile dazu; solche Formulare sind mindestens mittel. Je Foto stehen dort auch Vorher und Nachher des Zuschnitts (Paket „scan“); „Zuschneiden“ (`dokumente/zuschneiden-dialog.tsx`, ein Feld) ist kein Formular, sondern ein Werkzeug über dem Formular: eigener Dialog per Portal, am Handy die ganze Fläche, ohne Adresse. Pfade ohne Vorsatz liegen unter `src/components/`, `app/` steht für `src/app/(app)/`.

## Groß: eigene Seite

| Formular | Ort im Code | Vorkommen | Felder | Adresse | Stand |
|---|---|---|---|---|---|
| Mietverhältnis anlegen | `formular/mietverhaeltnis-formular.tsx`, Mieter in `formular/mieter-liste-felder.tsx` | Einheit (Übersicht, Vermietung) | 10 + 5 je Mieter (mit Anrede) + Mietkonto-Rückfrage | `/mietverhaeltnisse/neu?wohnung=…` | umgestellt |
| Mietverhältnis bearbeiten | `formular/mietverhaeltnis-formular.tsx`, Mieter in `formular/mieter-liste-felder.tsx` | Mietverhältnis | 10 + 5 je Mieter (mit Anrede) | `/mietverhaeltnisse/[id]/bearbeiten` | umgestellt |
| Interessent anlegen, bearbeiten (Paket „interessenten“) | `interessenten/interessent-formular.tsx`, Personen in `interessenten/personen-felder.tsx` | Einheit, Interessent | 3–8 + 6–7 je Person | `/interessenten/neu?wohnung=…`, `/interessenten/[id]/bearbeiten` | neu |
| Nebenkosten aus der letzten Abrechnung ermitteln (Paket „neuvermietung“) | `neuvermietung/ermittlung-formular.tsx`, Rechenweg in `neuvermietung/ermittlung-ansicht.tsx` | Neuvermietung | 3 + 1 je Posten | `/neuvermietungen/[id]/ermittlung` | neu |
| Vertragsbedingungen (Paket „bedingungen“; Speichern bleibt auf der Seite, Vorschau daneben) | `neuvermietung/bedingungen-formular.tsx`, Abschnitte aus `mietvertrag/` | Neuvermietung | wie Mietvertrag ohne Parteien und Beträge | `/neuvermietungen/[id]/bedingungen` | neu |
| Umlageschlüssel je Kostenart (Paket „bedingungen“) | `app/wohnobjekte/[id]/umlageschluessel/page.tsx`, Karte und Entfernen (Popup) in `mietvertrag/umlage-karte.tsx` | Wohnobjekt | 15 | `/wohnobjekte/[id]/umlageschluessel` | neu |
| Als Mieter übernehmen (Prüfmaske) | `formular/mietverhaeltnis-formular.tsx`, `app/interessenten/[id]/uebernehmen/page.tsx`, Nachweise in `interessenten/nachweise-uebernehmen.tsx` | Interessent | 13 + 7 je Mieter + 1–2 je Nachweis | `/interessenten/[id]/uebernehmen` | neu |
| Öffentliche Formulare für Interessenten (ohne Anmeldung) | `interessenten/oeffentliches-formular.tsx`, `interessenten/nachweise-formular.tsx`, PIN-Abfrage `interessenten/pin-formular.tsx` | `/angaben/[token]` | je Zeitpunkt | eigene Seite | neu |
| Wohnobjekt anlegen | `app/wohnobjekte/neu/page.tsx` | Wohnobjekte (Kopf, leere Liste) | 10 | `/wohnobjekte/neu` | umgestellt |
| Selbstständiges Haus anlegen | `app/wohnobjekte/neu/page.tsx` | Wohnobjekte (Kopf, leere Liste) | 11 | `/wohnobjekte/neu?art=haus` | umgestellt |
| Wohnobjekt bearbeiten | `app/wohnobjekte/[id]/bearbeiten/page.tsx` | Wohnobjekt (Kopf, jeder Reiter) | 11 | `/wohnobjekte/[id]/bearbeiten` | umgestellt |
| Einheit anlegen | `app/wohnungen/neu/page.tsx` | Wohnobjekt | 11 | `/wohnungen/neu?wohnobjekt=…` | umgestellt |
| Einheit bearbeiten | `app/wohnungen/[id]/bearbeiten/page.tsx`, Schlüssel in `stammdaten/schluessel-felder.tsx` | Einheit (Kopf, jeder Reiter; Karte Kauf mit Sprung zum Abschnitt „Kauf“) | 15 + 2 je Schlüsselart | `/wohnungen/[id]/bearbeiten` | umgestellt |
| Abrechnung anlegen | `abrechnungen/abrechnung-formular.tsx` | Abrechnungen, Einheit (Geld) | 16 + 4 CO2 + 6 je Posten | `/abrechnungen/neu`, `…?wohnung=…` | umgestellt |
| Abrechnung bearbeiten | `abrechnungen/abrechnung-formular.tsx` | Abrechnung | 14 + 4 CO2 + 6 je Posten | `/abrechnungen/[id]/bearbeiten` | umgestellt |
| KI-Vorschlag übernehmen | `abrechnungen/ki-uebernehmen-formular.tsx` | Abrechnung | Vorschau als Tabelle + 2 Haken | `/abrechnungen/[id]/vorschlag/[dokumentId]` | umgestellt |
| Kaution abrechnen (zwei Schritte) | `kaution/abrechnung-formular.tsx` | Mietverhältnis | 6 + 5 je Einbehalt | `/mietverhaeltnisse/[id]/kaution-abrechnen` | umgestellt |
| Mieterhöhung prüfen und Verlangen erzeugen (Paket „mieterhoehung“) | `mieterhoehung/verlangen-formular.tsx` | Mietverhältnis (Vergleichsmiete) | 7 + 3 je Vergleichswohnung + Rechenweg | `/mietverhaeltnisse/[id]/mieterhoehung` | neu |
| Indexanpassung prüfen und Erklärung erzeugen (Paket „mieterhoehung“) | `mieterhoehung/index-formular.tsx` | Mietverhältnis (Indexmiete) | 6 + Bestätigung + Rechenweg | `/mietverhaeltnisse/[id]/mieterhoehung` | neu |
| Staffeln erfassen (Paket „mieterhoehung“) | `mieterhoehung/staffel-formular.tsx` | Mietverhältnis (Staffelmiete) | 2 je Staffel (bis 10) | `/mietverhaeltnisse/[id]/mieterhoehung` | neu |
| Aufhebungsvertrag (Paket „kuendigung“; Speichern bleibt auf der Seite, Vorschau daneben) | `aufhebung/aufhebung-formular.tsx`, `app/aufhebungsvertraege/[id]/page.tsx` | Mietverhältnis | 18 + 3 je Vermieter + 1 je Mieter | `/aufhebungsvertraege/[id]` | neu |
| Exposé: Beschreibung und Ausstattung | `expose/angaben-formular.tsx` | Einheit (Exposé) | 6 + Merkmale | `/wohnungen/[id]/expose` | umgestellt |
| Exposé: Angebot und Kontakt | `expose/angaben-formular.tsx` | Einheit (Exposé) | 8 | `/wohnungen/[id]/expose?teil=angebot` | umgestellt |
| Kaufkandidat anlegen | `app/kaufkandidaten/neu/page.tsx` | Kaufkandidaten | 14 | `/kaufkandidaten/neu` | umgestellt |
| Umsatz auf mehrere Einheiten aufteilen | `kontoabgleich/aufteilen-formular.tsx` | Kontoabgleich (Prüfliste) | 5 + 2 je Zeile | `/kontoabgleich/umsatz/[id]/aufteilen` | umgestellt |
| Umsatz mit Buchungen verknüpfen (Paket „abgleich“) | `kontoabgleich/verknuepfen-formular.tsx` | Kontoabgleich (Prüfliste) | 6 + 1 je Buchung | `/kontoabgleich/umsatz/[id]/verknuepfen` | neu |
| Person einladen | `einstellungen/einladen-formular.tsx` | Einstellungen › Zugang | 3 + Eigentümer + Freigaben | `/einstellungen/zugang/einladen` | umgestellt |
| E-Mail-Entwurf und Vorschau (Paket „mailversand“) | `mail/entwurf-formular.tsx`, `app/postfach/gesendet/[id]/page.tsx` | Schreiben am Mietverhältnis, Abrechnung, Interessent, jedes Dokument (Liste, Seite, Dateiansicht; Paket „pdfversand“), Schaden, E-Mail, Liste „Gesendet“ | 3 + Anhänge, danach Vorschau | `/postfach/gesendet/[id]`, `…?schritt=vorschau` | neu |

## Mittel: Detailfeld

Adresse = Seite mit `?formular=<Name>`; alle anderen Parameter bleiben.

| Formular | Ort im Code | Vorkommen | Felder | Name | Stand |
|---|---|---|---|---|---|
| Buchung anlegen, bearbeiten | `finanzen/buchung-dialog.tsx` | `app/finanzen/page.tsx`, `finanzen/finanzen-am-ort.tsx` (Einheit, Objekt), `finanzen/buchungs-tabelle.tsx` | 12 | `buchung-neu`, `buchung:<id>` | umgestellt |
| Beleg hinzufügen | `finanzen/buchung-dialog.tsx` | `finanzen/buchungs-tabelle.tsx` | 12 | `beleg:<id>` | umgestellt |
| Als Beleg buchen | `finanzen/buchung-dialog.tsx` | `app/eingang/page.tsx` | 12 + Zuschnitt | `beleg-buchen:<id>` | umgestellt |
| Aufgabe anlegen, bearbeiten | `aufgaben/aufgabe-dialog.tsx` | `app/aufgaben/page.tsx`, `aufgaben/aufgaben-am-ort.tsx`, `aufgaben/aufgaben-tabelle.tsx`, `app/aufgaben/[id]/page.tsx`, `app/postfach/[id]/page.tsx` | 9 | `aufgabe-neu`, `aufgabe:<id>` | umgestellt |
| Vertrag anlegen, bearbeiten | `vertraege/vertrag-dialog.tsx` | `app/vertraege/page.tsx`, `vertraege/vertraege-am-ort.tsx`, `vertraege/vertrags-tabelle.tsx` | 14 | `vertrag-neu`, `vertrag:<id>` | umgestellt |
| Darlehen anlegen, bearbeiten | `finanzen/darlehen-liste.tsx` | `app/finanzen/page.tsx`, `finanzen/finanzen-am-ort.tsx`, Liste | 12 | `darlehen-neu`, `darlehen:<id>` | umgestellt |
| Grundsteuer anlegen, bearbeiten | `finanzen/grundsteuer-liste.tsx` | `app/finanzen/page.tsx`, `finanzen/finanzen-am-ort.tsx`, Liste | 5 (`mindestens`) | `grundsteuer-neu`, `grundsteuer:<id>` | umgestellt |
| Abschreibung anlegen, bearbeiten | `finanzen/abschreibung-liste.tsx` | Einheit, Objekt | 6 | `abschreibung-neu`, `abschreibung:<id>` | umgestellt |
| Bewegliches Wirtschaftsgut anlegen, bearbeiten (Paket „steuer2“) | `finanzen/wirtschaftsgut-dialog.tsx`, Löschen in `finanzen/wirtschaftsgut-liste.tsx` | Einheit, Objekt | 7 + Vorschläge | `wirtschaftsgut-neu`, `wirtschaftsgut:<id>` | neu |
| Anfahrt erfassen (Paket „steuer2“) | `finanzen/anfahrt-dialog.tsx` | Einheit (Kopf, jeder Reiter) | 6 + 1 je weitere Einheit (`mindestens`) | `anfahrt-neu` | neu |
| Miete ändern ab …, Stufe korrigieren | `mietkonto/mietstufen-karte.tsx` | Mietverhältnis | 5 (`mindestens`) | `mietstufe-neu`, `mietstufe:<id>` | umgestellt |
| Kautionsbewegung erfassen | `kaution/kaution-bereich.tsx` | Mietverhältnis | 6 | `kautionsbewegung-neu` | umgestellt |
| Kontakt anlegen (mit Rückfrage bei möglichen Dubletten), bearbeiten | `kontakte/kontakt-dialog.tsx`, `kontakte/kontakt-liste.tsx`, `app/kontakte/[id]/page.tsx` | Adressbuch, Kontaktkarte, Objekt, Mietverhältnis | 12 (Adressbuch 12 mit Ort) | `kontakt-neu`, `kontakt:<id>` | umgestellt |
| Zwei Kontakte zusammenführen (Paket „kleinkram“) | `app/kontakte/[id]/zusammenfuehren/page.tsx`, `kontakte/zusammenfuehren-knopf.tsx` | Kontaktkarte | 1 + Vorschau, eigene Seite | `/kontakte/[id]/zusammenfuehren?mit=…` | neu |
| Zähler anlegen, bearbeiten | `zaehler/zaehler-am-ort.tsx` | Einheit, Objekt | 7 | `zaehler-neu`, `zaehler:<id>` | umgestellt |
| Zählerstand erfassen, bearbeiten | `zaehler/zaehler-am-ort.tsx` | Einheit, Objekt | 6 (`mindestens`) | `zaehlerstand-neu.<Zähler>`, `zaehlerstand:<id>` | umgestellt |
| Energieausweis eintragen, bearbeiten | `expose/energieausweis-am-objekt.tsx`, `expose/expose-reiter.tsx` | Objekt, Einheit (Exposé) | 8 | `energieausweis-neu`, `energieausweis:<id>` | umgestellt |
| Vergleichsmiete am Objekt, an der Einheit | `kaufrechner/vergleichsmiete-karten.tsx` | Objekt, Einheit | 11 | `vergleichsmiete`, `vergleichsmiete:<Einheit>` | umgestellt |
| Prüfpunkt „Verbrauchserfassung fernablesbar?“ und Aufgabe dazu (Paket „stichtage“) | `nebenkosten/fernablesung-karte.tsx` | Objekt (Geld) | 6, Aufgabe 9 | `verbrauchserfassung`, `verbrauchserfassung-aufgabe` | neu |
| In den Bestand übernehmen | `kaufrechner/kandidat-leiste.tsx` | Kaufkandidat | 3 + Darlehen (`mindestens`) | `bestand:<Objekt>` | umgestellt |
| Eigentümer anlegen, bearbeiten | `app/eigentuemer/page.tsx`, `app/eigentuemer/[id]/page.tsx` | dort | 12 | `eigentuemer-neu`, `eigentuemer:<id>` | umgestellt |
| Eigentümer und Anteile | `eigentuemer/anteile-dialog.tsx` | `eigentuemer/eigentum-karte.tsx` (Objekt, Einheit) | 2 je Zeile | `anteile:<Ort>` | umgestellt |
| Eigene Notiz anlegen, bearbeiten (Paket „wissen“), Löschen als Popup | `wissen/notizen-karte.tsx` | `app/wissen/page.tsx`, `app/wissen/[id]/page.tsx` | 4, langer Text (`mindestens`) | `wissensnotiz-neu`, `wissensnotiz:<id>` | neu |
| Hausverwaltung anlegen, bearbeiten | `app/hausverwaltungen/page.tsx`, `app/hausverwaltungen/[id]/page.tsx` | dort | 6 | `hausverwaltung-neu`, `hausverwaltung:<id>` | umgestellt |
| Dokument bearbeiten | `app/dokumente/[id]/page.tsx`, `dokumente/uebersicht-tabelle.tsx` | dort und `app/dokumente/page.tsx` (je Zeile) | 8 (mit „Vorgang“) | `dokument:<id>` | umgestellt |
| Eingang zuordnen | `app/eingang/page.tsx` | dort | 7 (mit „Vorgang“) + Zuschnitt | `zuordnen:<id>` | umgestellt |
| Dokument hochladen | `dokumente/upload-dialog.tsx` | `dokumente/dokumenten-liste.tsx` (Objekt, Einheit, Mietverhältnis, Abrechnung), `app/wohnobjekte/[id]/unterlagen/page.tsx`, `app/wohnobjekte/[id]/vorschlaege/page.tsx` | 5 + Datei + 1 Zeile je Foto (`mindestens`) | `dokument-neu`, `dokument-kaufexpose-neu`, `dokument-mietspiegel-neu`, `dokument-sonstiges-neu` | umgestellt |
| Dokument am Vorgang hochladen (Paket „vorgang“) | `vorgang/vorgangs-post.tsx` | Aufgabe, Neuvermietung, Interessent, Kündigung | 4 (`mindestens`) | `vorgangsdokument:<id>` | neu |
| Dateien in den Eingang legen | `eingang/hochladen-dialog.tsx` | `app/eingang/page.tsx` | 2 + 1 Zeile je Foto | `eingang-neu` | umgestellt |
| Fotos zu einem PDF zusammenfügen | `eingang/zusammenfuegen-dialog.tsx` | `app/eingang/page.tsx` | 1 + 1 Zeile je Foto (`mindestens`) | `fotos-zusammenfuegen` | umgestellt |
| Kaufkandidat aus Exposé | `kaufrechner/aus-expose-dialog.tsx` | `app/kaufkandidaten/page.tsx` | 3 + 1 Zeile je Foto (`mindestens`) | `kandidat-aus-expose` | umgestellt |
| Andere Zuordnung wählen | `kontoabgleich/pruefliste.tsx` | Kontoabgleich | 10 (gleichzeitig höchstens 6) | `umsatz:<id>` | umgestellt |
| Kassenzeichen für mehrere Einheiten hinterlegen (Paket „abgleich“) | `app/kontoabgleich/page.tsx` | Zuordnungen und Regeln | 8 | `aufteilung-neu` | neu |
| Gemerkte Aufteilung bearbeiten | `app/kontoabgleich/page.tsx` | Zuordnungen und Regeln | 3 + 1 je Ort (`mindestens`) | `aufteilung:<id>` | umgestellt |
| Posten der Hauskosten hinzufügen, ändern | `nebenkosten/hausposten-dialog.tsx` | `app/wohnobjekte/[id]/hauskosten/page.tsx` | 6 + 2 je Einheit (`mindestens`; Begründung nur bei Ausnahme) | `hauskosten-neu`, `hauskosten:<id>` | umgestellt |
| Posten der Nebenkostenabrechnung hinzufügen, ändern | `nebenkosten/schritte-kosten.tsx` | geführte Abrechnung | 8 | `posten-neu`, `posten:<id>` | umgestellt |
| Schreiben zur Nebenkostenabrechnung erzeugen (Paket „schreiben2“, vorher Popup) | `nebenkosten/schritte-ergebnis.tsx` | geführte Abrechnung | 9 (ohne Anlagen, CO2 und neue Vorauszahlung 3: Popup) | `schreiben-neu` | umgestellt |
| Unterschriebenes Exemplar, Nachtrag oder Anlage anhängen | `mietvertrag/vertragsdokumente.tsx` | `mietvertrag/vertragsakte-am-mv.tsx`, Mietvertrag | 10 | `vertragsexemplar-neu`, `vertragsanlage-neu` | umgestellt |
| Exemplar bzw. Nachtrag ändern | `mietvertrag/vertragsdokumente.tsx` | Mietvertrag, Mietverhältnis | 10 | `vertragsdokument:<id>` | umgestellt |
| Kündigung erfassen (auch die der anderen Seite), bearbeiten (Paket „kuendigung“; berechnetes Ende mit Rechenweg unter den Feldern) | `kuendigung/kuendigung-dialog.tsx` | `kuendigung/kuendigung-bereich.tsx` (Mietverhältnis) | 13 + Begründung bei Abweichung | `kuendigung-neu`, `kuendigung:<id>` | neu |
| Notiz und Dokument einer bestätigten Kündigung | `kuendigung/offene-kuendigung.tsx` | Mietverhältnis | 4 (`mindestens`) | `kuendigung:<id>` | neu |
| Titel vorschlagen, gesammelt (Paket „objektseite“) | `dokumente/titel-sammlung.tsx` | Dokumentenliste (Objekt, Einheit, Mietverhältnis, Abrechnung) | 2 je Dokument, höchstens 20 (`mindestens`) | `titel-vorschlaege` | neu |
| Aufgaben zum Auszug anlegen | `kuendigung/auszug-aufgaben-dialog.tsx` | Mietverhältnis | 2 je Aufgabe (7) | `auszug-aufgaben` | neu |
| Schaden erfassen, bearbeiten (Paket „schaeden“) | `schaeden/schaden-dialog.tsx` | `app/schaeden/page.tsx`, `app/schaeden/[id]/page.tsx`, `schaeden/schaeden-am-ort.tsx` (Objekt, Einheit, Mietverhältnis) | 9 | `schaden-neu`, `schaden:<id>` | neu |
| Status und Notiz zum Schaden | `app/schaeden/[id]/page.tsx` | Schaden | 3 (`mindestens`) | `schadenverlauf-neu` | neu |
| Fotos zum Schaden (einzeln, kein PDF) | `schaeden/fotos-dialog.tsx`, Feld `schaeden/fotos-feld.tsx` | Schaden | 1 (`mindestens`) | `schadenfotos-neu` | neu |
| Handwerker und Termin, Versicherungsfall, Terminankündigung, Einbehalt und Einnahme zum Schaden | `schaeden/karten.tsx` | Schaden | 11, 6, 3 (`mindestens`), Kaution 6, Buchung 12 | `schadenvorgang-neu`, `schadenversicherung-neu`, `schadentermin-neu`, `kautionsbewegung-neu`, `schadenersatz-neu`, `schadenerstattung-neu` | neu |
| Auftrag an den Handwerker (mit Auswahl der Fotos) | `schaeden/auftrag-dialog.tsx` | Schaden | 9 | `schadenauftrag-neu` | neu |
| Auftrag an den Handwerker per E-Mail (Paket „mailversand“; öffnet einen Entwurf) | `schaeden/auftrag-mail-dialog.tsx` | Schaden | 4 + Fotos (`mindestens`) | `schadenauftrag-mail` | neu |
| Versandweg anlegen, bearbeiten (Paket „mailversand“; Gmail: 4 Felder) | `eigentuemer/versandwege-karte.tsx` | Eigentümer | 10–11 (`mindestens`) | `versandweg-neu`, `versandweg:<id>` | neu |
| Unterschriftsbild hinterlegen, ersetzen (Paket „unterschrift“; mit Vorschau) | `unterschrift/bild-dialog.tsx` | Eigentümer | 2 (`mindestens`) | `unterschriftsbild` | neu |
| Ausgabe, Dokument, Aufgabe zum Schaden | `schaeden/bezuege-karten.tsx` | Schaden | Buchung 12, 3 (`mindestens`), Aufgabe 9 | `schadenausgabe-neu`, `schadendokument-neu`, `schadenaufgabe-neu` | neu |
| Stand und Notiz zum Interessenten (Paket „interessenten“) | `app/interessenten/[id]/page.tsx`, Felder `interessenten/felder.ts` | Interessent | 4 (`mindestens`) | `interessentenstand-neu` | neu |
| Link für Interessenten erzeugen (je Zeitpunkt; danach Popup mit Link und PIN zum Kopieren) | `interessenten/link-dialog.tsx`, `interessenten/links-karte.tsx` | Interessent, Offene Links (Verweis) | 7–10 | `interessentenlink-besichtigung-neu`, `interessentenlink-anmietung-neu`, `interessentenlink-entscheidung-neu` | neu |
| Mietzahlung erfassen, mit Aufteilung zur Bestätigung (Paket „feinschliff“: Adresse, damit „Hinzufügen“ und Suche es direkt öffnen) | `mietkonto/mietzahlung-dialog.tsx` | Mietverhältnis (Kopf, jeder Reiter) | 3, danach Aufteilung | `mietzahlung-neu` | umgestellt |
| Mietangebot erzeugen, Bescheid hochladen (die Schrittleiste öffnet sie über ihre Adresse, Paket „gefuehrt“) | `interessenten/schreiben-karte.tsx` | Interessent | 1–2, 1 (`mindestens`) | `mietangebot-neu`, `bescheid-neu` | umgestellt |
| Neuvermietung beginnen (Paket „neuvermietung“) | `neuvermietung/beginnen-dialog.tsx`, Felder `neuvermietung/felder.ts` | Einheit, Exposé, endendes Mietverhältnis | 6 | `neuvermietung-neu` | neu |
| Angebot der Neuvermietung ändern | `neuvermietung/angebot-karte.tsx`, Felder `neuvermietung/felder.ts` | Neuvermietung | 13 | `angebot` | neu |
| Offenen Link einer Einheit erzeugen | `interessenten/link-dialog.tsx`, `interessenten/offener-link.tsx` | Neuvermietung | 6 | `offenerlink-neu` | neu |
| Wohnungsgeberbestätigung und Bestätigung des Auszugs erzeugen | `wohnungsgeber/wohnungsgeber-karte.tsx` | Mietverhältnis | 6, 3 | `wohnungsgeber-neu`, `auszugsbestaetigung-neu` | neu |
| Angaben des Betreibers | `einstellungen/vermieter-abschnitt.tsx` | Einstellungen | 9 | `betreiber-neu`, `betreiber:<id>` | umgestellt |
| KI-Endpunkt anlegen, bearbeiten | `einstellungen/ki-endpunkte.tsx` | `einstellungen/ki-abschnitt.tsx`, `app/einstellungen/automatik/page.tsx` | 7 | `ki-endpunkt-neu`, `ki-endpunkt:<id>` | umgestellt |
| Vorschau des Vertragstexts (nur lesen) | `mietvertrag/mietvertrag-formular.tsx` | Mietvertrags-Entwurf | langer Text | `vertragsvorschau` | umgestellt |

## Kurz: Popup bleibt

Popups sind nie höher als der Bildschirm und scrollen dann in sich (`ui/dialog.tsx`).

| Dialog | Ort im Code | Felder |
|---|---|---|
| Löschen, Entfernen, Verwerfen (`LoeschenDialog`, rund 40 Stellen) | `formular/formular-dialog.tsx`; weitere Stellen: `app/besichtigungen/[id]/page.tsx`, `app/wohnobjekte/[id]/page.tsx`, `app/wohnungen/[id]/page.tsx` | 0 |
| Gesperrte Aktion mit Grund und Weg (`GesperrtKnopf`) | `formular/gesperrt-knopf.tsx` | 0 |
| Entscheidung zu einem gesetzlichen Stichtag am Posten (Paket „stichtage“: Aufteilung übernehmen, bestätigen, nicht umlagefähig, zurücknehmen) | `nebenkosten/stichtag-hinweis.tsx` | 0 |
| CO2-Angaben „Trifft nicht zu“ mit Grund, zurücknehmen (Paket „co2angaben“) | `nebenkosten/co2-hinweis.tsx` | 0–2 |
| „Änderungen verwerfen?“ | `formular/ungespeichert.tsx` | 0 |
| Suche mit Vorschlägen (Paket „suche“; eigener Dialog, am Handy die ganze Fläche; kein Formular) | `suche/schnellsuche.tsx` | 1 |
| „Hinzufügen“ in der Leiste am Handy (Paket „suche“; Blatt mit Verweisen) | `rahmen/handy-leiste.tsx` | 0 |
| Status, Versand und Fälligkeit, Notiz einer Abrechnung | `app/abrechnungen/[id]/page.tsx` | 1–2 |
| Grundsteuer als Posten übernehmen bzw. verknüpfen | `abrechnungen/grundsteuer-hinweis.tsx` | 0 |
| Nebenkostenabrechnung erstellen (Jahr), Mietverhältnis beenden | `app/mietverhaeltnisse/[id]/page.tsx`, `app/mietverhaeltnisse/[id]/reiter-weitere.tsx`, `nebenkosten/fristen-karte.tsx` | 0–1 |
| Vorauszahlungen wählen, neue Vorauszahlung, als versendet markieren | `nebenkosten/schritte-ergebnis.tsx` | 0–3 |
| Konto führen ab … (mit Vorschau zur Bestätigung) | `mietkonto/konto-ab-dialog.tsx` | 2 |
| Monat anpassen, Mietkonto für Mieter, Mietbuchungen zuordnen | `mietkonto/mietkonto-bereich.tsx` | 0–4 |
| Kaution als erledigt markieren, Markierung zurücknehmen (Paket „kaution2“) | `kaution/kaution-bereich.tsx` | 0–2 |
| Mietverhältnis beenden mit Rückfrage zu versendeten Abrechnungen (Paket „kaution2“; Rückfrage auch auf der Seite „Mietverhältnis bearbeiten“) | `formular/beenden-dialog.tsx`, `formular/mietzeit-frage.tsx` | 1 + Haken |
| Kündigung bestätigen, zurücknehmen (mit Rückfrage zu versendeten Abrechnungen), Fristen im Vertrag, Bestätigung schreiben (Paket „kuendigung“) | `kuendigung/offene-kuendigung.tsx`, `kuendigung/kuendigung-bereich.tsx` | 0–2 + Haken |
| Aufhebungsvertrag erstellen, erzeugen, kopieren, Mietende übernehmen (Paket „kuendigung“) | `aufhebung/aufhebung-am-mv.tsx`, `aufhebung/aufhebung-formular.tsx`, `app/aufhebungsvertraege/[id]/page.tsx` | 0 + Haken |
| Begründung einer Ausnahme an einem festen Posten ändern (Paket „kuendigung“) | `app/wohnobjekte/[id]/hauskosten/page.tsx` | 1 |
| Schaden: Meldung einordnen, Foto oder Schaden löschen (Paket „schaeden“) | `app/schaeden/[id]/page.tsx` | 0–2 |
| Kontakt: Objekt zuordnen, Freigabe für Mieter je Objekt, Zuordnung entfernen (Paket „kontakte“) | `kontakte/objekte-karte.tsx`, `kontakte/kontakt-liste.tsx` | 0–2 |
| Unterschriftsbild: Haken vorbelegen, löschen (Paket „unterschrift“) | `unterschrift/unterschrift-karte.tsx` | 0–1 |
| Schaden: Kostenträger festlegen | `schaeden/karten.tsx` | 4 |
| Schaden: Buchung bzw. Dokument verknüpfen, Herkunft einer Einnahme („Woher?“), Verknüpfung entfernen | `schaeden/bezuege-karten.tsx` | 0–2 |
| Neuvermietung: als vermietet abschließen (1 Feld), ohne Vermietung beenden, Übrigen absagen (Paket „neuvermietung“) | `app/neuvermietungen/[id]/page.tsx` | Neuvermietung | 0–1 | – | neu |
| Vertragsentwurf erzeugen (2 Felder, Paket „vertragrest“), löschen (Paket „neuvermietung“) | `interessenten/schreiben-karte.tsx` | Interessent | 0–2 | – | neu |
| Interessent auswählen und übernehmen (Rückfrage zum Standwechsel, Paket „gefuehrt“) | `neuvermietung/weg-leiste.tsx` | Neuvermietung, Interessent | 0 | – | neu |
| Nachweis entfernen (Paket „nachweis“) | `app/interessenten/[id]/page.tsx` | Interessent | 0 | – | neu |
| Interessent: Link widerrufen, Frist zum Löschen ändern, Prüfangaben oder Interessent löschen, Übrigen absagen (Paket „interessenten“) | `interessenten/link-aktionen.tsx`, `interessenten/links-karte.tsx`, `interessenten/interessenten-am-ort.tsx`, `app/interessenten/[id]/page.tsx` | 0–1 |
| Einladungslink: Widerrufen, Entsperren, Neue PIN (danach Popup mit der PIN); Übersicht „Offene Links“ (Paket „interessenten“) | `interessenten/link-aktionen.tsx`, `interessenten/link-dialog.tsx`, `interessenten/linkliste.tsx` | 0 |
| Wohnungsgeberbestätigung: Ausstellung festhalten; Bankverbindung des Mieters | `wohnungsgeber/wohnungsgeber-karte.tsx`, `wohnungsgeber/mieter-bank-karte.tsx` | 3, 2 |
| Angaben zur Kaution, Bewegung ändern, Rückzahlung | `kaution/kaution-bereich.tsx` | 3–4 |
| Zahlungserinnerung bzw. Mahnung erstellen, Versand vermerken | `kaution/mahn-bereich.tsx` | 2–4 |
| Art der Mietanpassung, Versand und Zugang, Zustimmung bzw. Übernahme, abgelehnt, zurückgezogen, Ergebnis zurücknehmen (Paket „mieterhoehung“) | `mieterhoehung/mietanpassung-bereich.tsx` | 0–4 |
| Selbstnutzung eintragen, bearbeiten | `app/wohnungen/[id]/reiter-nutzung.tsx` | 3 |
| Abweichendes Konto für Mietzahlungen (Paket „schreiben2“) | `eigentuemer/bankverbindung-karte.tsx` (Objekt, Einheit) | 3 |
| Datei im Eingang als Kaufkandidat anlegen (Bestätigung) | `app/eingang/page.tsx` | 0 |
| Kandidat verwerfen | `kaufrechner/kandidat-leiste.tsx` | 1 |
| Szenario neu, kopieren, Hauptszenario, PDF für die Bank | `app/wohnobjekte/[id]/rechner/page.tsx` | 0–2 |
| Neue Besichtigung | `app/wohnobjekte/[id]/besichtigung/page.tsx` | 2 |
| Betrag ins Szenario übernehmen | `sanierung/hinweis-liste.tsx` | 2 |
| Hauskosten für ein Jahr anlegen, Abrechnungen erzeugen | `app/wohnobjekte/[id]/hauskosten/page.tsx` | 0–1 |
| Bildunterschrift | `expose/galerie.tsx` | 1 |
| Grundriss löschen | `expose/expose-teile.tsx` | 0 |
| Bewusst ohne Abschreibung | `finanzen/ohne-abschreibung.tsx` | 1–2 |
| Wirtschaftsplan, Rest der Verteilung ansetzen | `finanzen/steuer-pruefen.tsx` | 0–1 |
| Buchen, verknüpfen, Restschuld, nicht buchen, alle buchen | `kontoabgleich/pruefliste.tsx` | 0–3 |
| Eindeutige Mieten verknüpfen (Paket „abgleich“) | `app/kontoabgleich/page.tsx` | 0 |
| Zuordnung hinterlegen, Regel anlegen | `app/kontoabgleich/page.tsx` | 2–5 |
| Umsatz zurücknehmen | `kontoabgleich/zuruecknehmen-dialog.tsx` mit `app/kontoabgleich/import/[id]/page.tsx` | 0 |
| Dämpfung der Indexmiete gilt ab (Paket „mieterhoehung“) | `app/einstellungen/page.tsx` | 1 |
| Regel für Absender, E-Mail zuordnen (Ort und Vorgang) | `app/postfach/regeln/page.tsx`, `app/postfach/[id]/page.tsx` | 1–3 |
| E-Mail bzw. Dokument am Vorgang zuordnen, Zuordnung lösen (Paket „vorgang“) | `vorgang/vorgangs-post.tsx` | 0–1 |
| Aufgabe löschen (Seite der Aufgabe) | `app/aufgaben/[id]/page.tsx` | 0 |
| Standard-Versandweg am Objekt (Paket „mailversand“) | `eigentuemer/objekt-versandweg-karte.tsx` | 1 |
| Dokument anhängen, Anhang entfernen, Entwurf verwerfen, gesendete E-Mail löschen (Paket „mailversand“) | `app/postfach/gesendet/[id]/page.tsx` | 0–1 |
| Grund, warum „Per E-Mail senden“ nicht geht (Paket „pdfversand“) | `mail/mail-symbol-knopf.tsx` | 0 |
| „Als versendet markieren“ an der Nebenkostenabrechnung (geführter Weg; Angebot nach einem Versand per E-Mail) | `nebenkosten/versendet-dialog.tsx` | 0–1 (Haken bei 0,00 € Kosten, Paket „wegweiser“; ebenso am Schreiben, bei „Status ändern“ und „Jetzt senden“) |
| Duplikate löschen | `emails/bereinigung-auswahl.tsx` | 0 |
| Protokoll aufnehmen, abschließen, PDF erzeugen | `uebergabe/uebergaben-am-mietverhaeltnis.tsx`, `uebergabe/aufnahme.tsx`, `app/uebergaben/[id]/page.tsx` | 0–1 |
| Mietvertrag erstellen, kopieren, Erinnerung, „Vertrag erzeugen?“, für Mieter freigeben | `mietvertrag/mietvertraege-am-mv.tsx`, `app/mietvertraege/[id]/page.tsx`, `mietvertrag/mietvertrag-formular.tsx`, `mietvertrag/vertragsdokumente.tsx` | 0–1 |
| Zugang des Mieters (Link, Passwort, Sperren) | `mieter-zugang/zugang-steuerung.tsx` | 0–1 |
| Mieterbereich ansehen (danach Popup mit dem Link, Paket „mieteradresse“) | `mieter-zugang/ansicht-knopf.tsx` | 0 |
| Rolle ändern, freischalten, aussperren | `einstellungen/personen.tsx` | 0–1 |
| Gmail: Importzeitraum, trennen | `einstellungen/gmail-abschnitt.tsx` | 0–1 |
| API-Key anlegen, widerrufen | `einstellungen/api-keys.tsx` | 0–3 |
| Schonfrist, Richtwert | `app/einstellungen/page.tsx`, `app/einstellungen/kaufrechner/page.tsx` | 1–2 |
| PDF für den Steuerberater: Umfang und Ausgabe (Paket „steuer2“) | `finanzen/steuerberater-dialog.tsx` | 2 |
| Kilometersatz je Jahr (Paket „steuer2“) | `app/einstellungen/steuer/page.tsx` | 1 |
| Zweiten Faktor abschalten (auch im Mieterbereich) | `konto/konto-karten.tsx` | 1 |

## Verhalten (Paket „optik“)

- **Abbrechen** verwirft sofort, im Popup, im Detailfeld und auf der Formularseite. Kreuz, Escape, „Zurück“, Links, Reiter und andere Einträge fragen bei geänderten Feldern.
- **„… und weiterer Eintrag“** beim Anlegen im Detailfeld, Tabelle in `src/lib/formular/weiterer.ts`. Stehen bleibt: `buchung-neu` Ort, Datum, Art · `aufgabe-neu`, `vertrag-neu`, `darlehen-neu` Ort · `grundsteuer-neu` Jahr · `zaehlerstand-neu.<Zähler>` Quelle · `dokument-neu` Kategorie · `kautionsbewegung-neu`, `kontakt-neu`, `zaehler-neu`, `hauskosten-neu`, `posten-neu`, `wirtschaftsgut-neu` nichts · `anfahrt-neu` Grund, Entfernung, Strecke; der Tag ist leer statt heute. Alle anderen Formulare haben den Knopf nicht.
- **Ort** in Formularen ist `typ: "ort"` bzw. `Ortsauswahl` (`ui/ortsauswahl.tsx`), kein natives Menü. Das Blatt am Handy ist ein `<dialog>`, aber kein Formular.
- **Vorhandenes Dokument** in Formularen ist `typ: "dokument"` mit `auswahl` bzw. `Dokumentauswahl` (`ui/dokumentauswahl.tsx`), kein natives Menü; siehe „Dokumentauswahl“.

## Dokumentauswahl (Paket „dokumente2“)

Oben steht „Passend“, der Rest nach Kategorie hinter „Weitere Dokumente anzeigen“; ältere Fassungen sind eingeklappt, ab acht Einträgen gibt es ein Suchfeld. Die Regeln je Verwendung stehen als Tabelle in `src/lib/dokumente/passend.ts`, was ein Dialog überhaupt anbieten darf in `src/server/dokumente/auswahl-bedingungen.ts`. Eine neue Verwendung braucht einen Eintrag in `VERWENDUNGEN` und, wenn es mehr als 200 Dokumente geben kann, eine Quelle im Dienst `dokument-auswahl.ts`.

| Dialog | Ort im Code | Verwendung | „Neu hochladen“ |
|---|---|---|---|
| Unterschriebenes Exemplar (Mietvertrag, extern erstellter Vertrag) | `mietvertrag/vertragsdokumente.tsx` | `mietvertrag` | ja |
| Unterschriebenes Exemplar des Aufhebungsvertrags | `mietvertrag/vertragsdokumente.tsx` | `aufhebungsvertrag` | ja |
| Nachtrag oder Anlage | `mietvertrag/vertragsdokumente.tsx` | `vertragsanlage` | ja |
| Dokument der Kündigung (erfassen, bearbeiten, Notiz und Dokument) | `kuendigung/felder.ts` | `kuendigung` | ja |
| Anlage zum Nebenkosten-Schreiben | `nebenkosten/schritte-ergebnis.tsx` | `nebenkostenanlage` | nein |
| Dokument mit einem Schaden verknüpfen | `schaeden/bezuege-karten.tsx` | `schaden` | nein (eigener Knopf daneben) |
| Beleg einer Buchung (auch Ausgabe zum Schaden) | `finanzen/beleg-feld.tsx` | `buchungsbeleg` | ja |
| Beleg einer Abschreibung | `finanzen/abschreibung-liste.tsx` | `abschreibungsbeleg` | nein |
| Beleg eines Wirtschaftsguts | `finanzen/wirtschaftsgut-dialog.tsx` | `anschaffungsbeleg` | nein |
| Beleg eines Vertrags | `vertraege/vertrag-dialog.tsx` | `vertragsbeleg` | nein |
| Punkt der Unterlagenliste | `sanierung/unterlage-zeile.tsx` | `unterlage` | nein |
| Scan des Papierprotokolls | `uebergabe/schritt-papier.tsx` | `papierprotokoll` | nein |
| Mietspiegel zur Vergleichsmiete | `kaufrechner/vergleichsmiete-karten.tsx` | `mietspiegel` | nein |
| Anhang einer ausgehenden E-Mail (Paket „mailversand“) | `app/postfach/gesendet/[id]/page.tsx` | `mailanhang` | nein |
| Dokument einem Vorgang zuordnen (Paket „vorgang“) | `vorgang/vorgangs-post.tsx` | `vorgang` | nein (eigener Knopf daneben) |

## Mieterbereich

Unter `/mein` gibt es nur zwei Dialoge: „Zweiten Faktor abschalten“ (ein Feld) unter „Konto“ und das Handy-Menü. Alles kurz, nichts umzustellen. Der Mieterbereich hat kein Detailfeld; Formulare fielen dort auf das Popup zurück.
