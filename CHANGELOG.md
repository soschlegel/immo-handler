# Änderungsprotokoll

Alle nennenswerten Änderungen, neueste zuerst.

## Unveröffentlicht (abgleich)

### Neu

- **Schon gebuchte Mieten verknüpft der Kontoabgleich selbst:** Ergeben Kaltmiete und Nebenkosten-Vorauszahlung eines Mietverhältnisses im Monat der Zahlung genau den Bankbetrag und gibt es nur diese eine Möglichkeit, verknüpft das Einlesen ohne Rückfrage; gebucht wird dabei nichts. Das gilt auch für Miete mit Nachzahlung in einem Betrag. Das Ergebnis des Imports nennt Zahl und Liste, jede Verknüpfung lässt sich zurücknehmen. Bei zwei möglichen Treffern bleibt es beim Vorschlag. Für schon offene Umsätze gibt es in der Prüfliste den Knopf „eindeutige Mieten verknüpfen“.
- **Mehrere Umsätze mit einer Buchung verknüpfen und umgekehrt:** Zwölf Darlehensraten teilen sich die Jahresbuchungen für Zinsen und Tilgung, vier Lastschriften die Grundsteuer zweier Wohnungen. Je Verknüpfung führt die App den angerechneten Betrag; der Rest steht in der Prüfliste, beim Verknüpfen und an der Buchung.
- **Buchungen zum Verknüpfen selbst wählen:** Die neue Seite „Mit Buchungen verknüpfen“ sucht nach Ort, Kategorie, Jahr, Beschreibung oder Betrag und rechnet die Anteile aus.
- **Vorschläge neu berechnen:** Knopf in der Prüfliste (alle offenen oder nur ein Import). Nach einer geänderten Darlehensnummer oder gemerkten Zuordnung geschieht das von selbst. Gebucht und verknüpft wird dabei nichts.
- **Vertragsnummer und Kassenzeichen ohne Umsatz hinterlegen,** auch ein Kassenzeichen für mehrere Einheiten („Zuordnungen und Regeln“).
- REST und MCP: `verknuepfe_kontoumsatz` nimmt `buchungen` mit `anteilCent`; neu sind `berechne_kontovorschlaege_neu` und die Art `kontozuordnungen` (lesen, anlegen); Vorschläge nennen `befundText`, `eindeutig`, `ortUnsicher` und je vorhandener Buchung `restCent`, Buchungen `kontoabgleich`. Bisherige Aufrufe funktionieren weiter.

### Geändert

- **„Schon gebucht?“ warnt häufiger:** Geprüft wird jetzt auch auf eine Buchung mit genau demselben Betrag in jeder Kategorie und dann, wenn der Umsatz noch keinem Ziel zugeordnet ist (Darlehens-, Vertragsnummer oder Kassenzeichen unbekannt, Rechnung nicht erkannt). Jahresbuchungen gelten für alle Kategorien, auch Hausgeld und Rücklage zusammen.
- **Eine Jahresbuchung zählt als vorhanden, bis sie ausgeschöpft ist.** Bisher galt sie nach der ersten Verknüpfung als erledigt, und die übrigen Raten ließen sich ohne Warnung buchen. Ist nichts mehr offen, sagt der Umsatz das.

### Behoben

- **Letzte Miete vor einem Mieterwechsel:** Sie galt nach dem Merken der IBAN als sicherer Treffer, obwohl sie schon gebucht war. Sie wird jetzt erkannt, auch bei gleicher Miete des Nachfolgers.
- **Gemerkte Aufteilungen:** Wer nur einen Teil der Orte sehen darf, sah in der Liste der Zuordnungen auch Aufteilungen mit fremden Orten (ohne deren Namen). Sie fehlen dort jetzt.

### Technik

- Neue Tabelle `KontoumsatzAnteil` und Spalte `Kontoimport.verknuepft` (Migration `abgleich`); bestehende Verknüpfungen bekommen ihre Anteile bei der Migration. Neuer Job `kontoabgleich-neu` im Worker.

## 0.2.141 – 31.12.2026

### Geändert

- **„Alle Dokumente“, Adressbuch, „Versorger & Wartung“ und Aufgaben laden leichter:** Die Seiten sind deutlich kleiner und auf langsamen Handys schneller bedienbar. Aussehen und Bedienung sind gleich.

### Technik

- Die vier Listen bekommen je Zeile nur noch ihre Angaben und bauen sie im Browser auf (wie die Buchungen seit 0.2.136). Vorbelegungen eines Dialogs liegen nur dann in der Seite, wenn die Person den Eintrag ändern darf; ein Datenbank-Test prüft das.

## 0.2.140 – 31.12.2026

### Geändert

- **Verweise auf eine Aufgabe führen auf ihre Seite:** Suche, AuditLog, Mitteilungen aufs Gerät, „Was steht an“, „Als Nächstes“, die Karten auf der Startseite, an Objekt, Einheit, Mietverhältnis und Kontakt sowie die Aufgaben zum Auszug öffnen die Aufgabe selbst statt der Liste. „Aufgaben öffnen“ bei mehreren führt weiter in die Liste. REST und MCP: `link` der Suche und `ziel` der Erinnerungen nennen dieselbe Adresse.
- **PDF für den Steuerberater:** Der Anhang ist nach Datum und am selben Tag nach Betrag sortiert, wie der Report am Bildschirm; die Belege B1, B2 … zählen in dieser Reihenfolge. Der Rechenweg von Abschreibung, verteiltem Erhaltungsaufwand und Rücklage steht nur noch in der „Herleitung“ beim Bereich, der Anhang verweist darauf; bisher stand er an beiden Stellen, ohne Hinweis, dass es derselbe Betrag ist. Alle Summen bleiben gleich.
- **Mietvertrag bearbeiten** fragt jetzt wie die anderen Formulare „Änderungen verwerfen?“, wenn man es über einen Link oder „Zurück“ mit ungespeicherten Änderungen verlässt. Bisher gingen sie dabei ohne Rückfrage verloren.

### Behoben

- **Ungespeicherte Eingaben:** Auf Formularseiten, im E-Mail-Entwurf und im Aufhebungsvertrag blieb die Rückfrage aus, wenn man sehr früh zu tippen begann: noch während die Seite lud oder direkt nach dem Wechsel aus einem anderen Formular.
- **Vertragsbedingungen, „Vorschau“:** Mit ungespeicherten Änderungen fragte schon das Öffnen der Vorschau, ob die Änderungen verworfen werden sollen. Die Vorschau verlässt das Formular nicht mehr.

### Technik

- Alle Formulare melden ungespeicherte Eingaben über einen gemeinsamen Hook (`useUngespeichert`); ein Test verhindert eigene Lösungen.

## 0.2.139 – 31.12.2026

### Behoben

- **Kaufrechner, Beginn der Finanzierung:** In Firefox und in Safari am Mac ließ sich der Monat nicht tippen, jede angefangene Eingabe verschwand sofort. Jetzt wählt man den Monat aus und tippt das Jahr; Angefangenes bleibt stehen, und das Feld sagt, was noch fehlt. Gespeicherte Rechnungen bleiben gleich.
- **Formular neben der Liste:** Es hört ab dem ersten Augenblick auf Escape. Bisher konnte die Taste in den ersten Millisekunden nach dem Öffnen untergehen.
- **Auswahlfelder in Safari:** Der Status einer Aufgabe und die Art eines neuen Zählers bei der Übergabe sehen dort jetzt aus wie alle anderen Felder.

### Technik

- **Browser-Durchlauf auch in Firefox und WebKit:** Die neue Gruppe „browser“ prüft in allen drei Browsern, was zwischen ihnen abweicht; die übrigen Gruppen bleiben bei Chromium. Neue Worktrees laden beide Browser beim Einrichten.
- **Tests:** Nach dem Hochladen eines Dokuments wartet der Durchlauf auf die neue Zeile in der Liste statt nur auf das geschlossene Fenster.

## 0.2.138 – 30.12.2026

### Neu

- **E-Mails und Dokumente an Vorgängen:** Zusätzlich zum Ort kann jede E-Mail und jedes Dokument zu einem Schaden, einer Aufgabe, einer Neuvermietung, einem Interessenten oder einer Kündigung gehören. Das Feld „Vorgang“ steht beim Zuordnen einer E-Mail, beim Bearbeiten eines Dokuments und im Eingang; es bietet die offenen Vorgänge des Orts an, oft mit einem Vorschlag. Zugeordnet wird erst mit „Speichern“, nie von selbst.
- **Am Vorgang** zeigt der Abschnitt „E-Mails und Dokumente“ beides in einer Liste, mit Hochladen, Zuordnen und „Zuordnung lösen“. An der Abrechnung stehen jetzt auch ihre E-Mails.
- **Seite je Aufgabe:** Ein Klick auf den Titel zeigt die Aufgabe mit Angaben, Status und allem, was ihr zugeordnet ist.
- **„Aufgabe aus dieser E-Mail“:** Die E-Mail steht danach samt Anhängen an der Aufgabe.
- **Postfach und „Alle Dokumente“** nennen den Vorgang an der Zeile und filtern nach „mit Vorgang“ und „ohne Vorgang“; auch die Suche nennt ihn.
- **REST und MCP:** `vorgang` an Dokumenten und E-Mails (E-Mails nur lesen), Filter `vorgang` und `mitVorgang`, setzen und lösen über `update_dokument`, `upload_dokument`, `anfordern_dokument_upload` und `ordne_eingang_zu`; Schaden, Aufgabe, Neuvermietung, Interessent, Kündigung und Abrechnung nennen die Zahlen unter `zugeordnet`.

### Geändert

- **Umhängen löst unpassende Vorgänge:** Kommt ein Dokument an einen anderen Ort, zu dem sein Schaden nicht gehört, fällt die Verknüpfung weg; der Dialog sagt es vorher. Bisher blieb sie stehen.
- **Regeln für Absender** hängen eine E-Mail nicht mehr um, aus der eine Aufgabe angelegt wurde.

### Technik

- Migration `vorgang`: Spalten für den Vorgang an `Email` und `Dokument` mit Fremdschlüsseln (`SET NULL`), Indizes und der Bedingung „höchstens einer“. Rein ergänzend.

## 0.2.137 – 30.12.2026

### Geändert

- **Steuer-Report drucken:** Jede Buchung steht im Ausdruck genau einmal, bei ihrer Einheit und Rubrik und nach Datum; „Gesamt“ nennt die Summen je Rubrik. Bisher stand jede dreimal da; mit den Beispieldaten sind es 14 statt 41 Seiten. Auch am Bildschirm stehen die Buchungen einer Rubrik jetzt nach Datum.
- **Hilfe drucken:** Gedruckt werden die offenen Abschnitte, bei einer Suche die Treffer. Ist nichts offen, druckt wie bisher alles. Oben auf dem Blatt steht, was gedruckt ist.
- **Jahresmappe drucken:** Die gesetzten Filter „Steuer“ und „Art“ stehen als Text dabei; lange Wörter werden nach Silben getrennt.
- **Auswertungen drucken:** Die Karte mit Grafik und Tabelle darf umbrechen; davor bleibt keine halbe Seite mehr leer.

### Technik

- **Abfragen in Transaktionen laufen nacheinander** (Issue #4): Prisma lud mehrere Beziehungen eines Eintrags auch in einer Transaktion gleichzeitig über deren einzige Verbindung; die Bibliothek `pg` warnt davor und lehnt es ab Version 9 ab. Der Datenbank-Adapter reiht sie jetzt ein, am Verhalten ändert sich nichts. Tests und Browser-Durchlauf werden rot, wenn es wieder vorkommt.

## 0.2.136 – 30.12.2026

### Behoben

- **Frühe Klicks gehen nicht mehr verloren:** Wer auf einem langsamen Gerät „Hinzufügen“, „Menü“, „Filter“, ein Drei-Punkte-Menü oder den Knopf eines Formulars drückt, bevor die Seite fertig geladen ist, sieht den Knopf kurz pulsieren; danach öffnet er sich von selbst, genau einmal. Knöpfe, die etwas speichern oder ändern, werden nie nachgeholt.
- **Mieterbereich und Hilfe:** Die Reiter sind echte Links. Sie wirken sofort, auch bevor die Seite fertig geladen ist und ohne JavaScript; danach wechseln sie wie bisher ohne Laden.

### Geändert

- **Buchungen laden leichter:** Die Seite mit 50 Buchungen ist rund 40 % kleiner und reagiert am Handy früher auf Klicks. Aussehen und Verhalten bleiben gleich.
- **Dialoge** stehen erst im Dokument, wenn man sie öffnet; davon profitieren alle Listen.

## 0.2.135 – 30.12.2026

### Sicherheit

- **Eingaben nie in der Adresse:** Wer ein Formular abschickte, bevor die Seite fertig geladen war (langsames Gerät oder Netz), schickte es als Abruf mit allen Feldern in der Adresse, bei der Anmeldung für Mieter auch mit dem Passwort. Es stand dann im Browserverlauf und möglicherweise im Zugriffsprotokoll eines vorgeschalteten Proxys. Alle Eingabeformulare senden jetzt per POST; ein zu frühes Absenden führt auf dieselbe Seite zurück. Bei Passwort, PIN und Code ist der Absende-Knopf gesperrt, bis die Seite bereit ist. Ein Wächter-Test prüft jedes Formular.
- **Empfehlung:** Zugriffsprotokolle des Reverse-Proxys einmal nach `passwort=`, `wiederholung=`, `code=` und `pin=` durchsuchen; bei einem Treffer die Zeilen löschen und das Passwort ändern lassen.

### Behoben

- **Meldung zu kurzem `AUTH_SECRET`:** Sie sagte, ein neuer Wert beende alle Sitzungen. Richtig ist: Sitzungen bleiben, aber die Steuer-IDs der Eigentümer und die anderen damit verschlüsselten Angaben sind verloren.

## 0.2.134 – 30.12.2026

### Neu

- **Drucken über den Browser:** Jede Seite druckt jetzt hell und ohne Menü, Reiter, Filterfelder und Knöpfe, auch bei dunklem Erscheinungsbild. Gesetzte Filter, der offene Reiter und der Ort stehen als Text dabei. Zugeklapptes (Hilfe, „So gerechnet“, Steuer-Report) druckt aufgeklappt. Tabellenköpfe wiederholen sich, Zeilen und kurze Karten werden nicht geteilt. Fehlen Einträge einer Liste, sagt das der Ausdruck.
- **Jahresmappe drucken:** eine dichte Zeile je Eintrag statt einer Karte, etwa ein Drittel der Seiten. Am Bildschirm bleibt sie, wie sie war.

### Behoben

- **Safari:** Bei Karten in mehreren Spalten (Abrechnung, Wohnobjekt) begann die zweite Spalte manchmal 24 Pixel tiefer als die erste.

### Dokumentation

- **Betrieb, Wiederherstellen:** Dump vor dem Löschen der Datenbank prüfen, in einer Transaktion einspielen, danach Zahl der Tabellen und Fremdschlüssel vergleichen; Nachprüfung, Üben auf einem zweiten System.
- **Betrieb, `AUTH_SECRET`:** Auch die Steuer-IDs der Eigentümer sind damit verschlüsselt. Die Doku nannte Fachdaten bisher „nicht betroffen“; jetzt steht dort alles, was nach einem Verlust neu einzutragen ist.

## 0.2.133 – 30.12.2026

### Neu

- **Speicher für Dateien von Mietern begrenzt** (nur mit Mieter-Image): Uploads, die die Verwaltung noch nicht übernommen hat, belegen insgesamt höchstens 1000 MB und je Mietverhältnis bzw. Interessent 100 MB (`MIETER_EINGANG_MAX_MB`, `MIETER_EINGANG_MAX_MB_JE_ABSENDER`). Darüber nimmt der Mieterbereich keine Fotos und Nachweise an und sagt das; ein Schaden lässt sich weiter ohne Fotos melden. Administratoren sehen einen Hinweis unter „Was steht an“ (abschaltbar) und den Stand unter „Einstellungen › Mieter-Adresse“. Migration `luecken3` legt dafür nur eine Datenbank-Funktion an.

### Behoben

- **Glocke und „Was steht an“:** Erledigt die App eine Aufgabe selbst (Kaution, Nebenkosten, Übergabe, Bestätigungen, Besichtigung eines Interessenten), verschwindet ihr Hinweis sofort und nicht erst mit dem nächsten Abgleich.
- **Browser-Durchlauf:** Nach einem Formular, das die Seite neu lädt, wartete er manchmal nicht auf die neue Seite; der nächste Klick ging dann verloren („Beleg beim Buchen“).

## 0.2.132 – 30.12.2026

### Geändert

- **Auswertungen:** Auch Leerstand und Kaltmiete je m² rechnen über die Einheiten, für die alles vorliegt, statt nur einen Strich zu zeigen. Dabei steht „über 5 von 7 Einheiten“ und welche fehlen, mit Verweis zum Eintragen; auch im PDF, über REST und MCP (`umfang`).
- **Menüpunkt „Post“** heißt jetzt „Post & Dokumente“. Adressen und Reiter bleiben.
- **Post am Handy:** Die Reiter Postfach, Gesendet, Eingang und Dokumente stehen enger, damit alle vier ohne Wischen passen.
- **Reiter „Kauf“** steht bei Einheiten von Kaufkandidaten direkt hinter „Übersicht“. Im Bestand bleibt die Reihenfolge.
- **REST und MCP:** `liste_dokumente` filtert auch nach `jahr` (wie die Jahresmappe, Sicht „angefallen“), `ohneBelegdatum` und `fuerMieter`.

## 0.2.131 – 30.12.2026

### Neu

- **Übersicht:** Kachel „Überschuss dieses Jahr“ (Einnahmen minus Ausgaben über alle Objekte, dieselbe Zahl wie unter „Auswertungen“) mit Sprung dorthin. Nicht in der Ansicht „Eigenheim“.
- **„Alle Interessenten“** in der Kopfzeile von Interessent und Neuvermietung führt zurück zur Liste.

### Geändert

- **Auswertungen:** Fehlt bei einzelnen Einheiten eine Angabe (Kaufpreis, Mietbuchungen, Restschuld), rechnen Mietrendite, Kaufpreis und rechnerisches Eigenkapital über die übrigen, statt nur einen Strich zu zeigen. Dabei steht „über 5 von 7 Einheiten“ und welche fehlen, mit Verweis zum Eintragen; auch im PDF. Mieten, Ausgaben, Kaufpreis und Restschuld stammen immer aus denselben Einheiten.
- **REST und MCP:** Solche Kennzahlen haben zusätzlich `umfang` (`ueber`, `von`, `ohne`); bisher war `wert` dann `null`. Neu an `darlehen`: `eigenkapitalAus` mit den beiden Seiten der Rechnung.
- **„Als Nächstes“:** E-Mails ohne Ort zählen nicht mehr mit. Sie stehen weiter unter „Was steht an“ und in der Karte „Neueste E-Mails“.
- **„Was steht an“:** Ab drei gleichartigen Hinweisen steht eine Zeile zum Aufklappen da („15 Nebenkostenabrechnungen mit Frist 31.12.2026“). „Als gelesen“ gilt dort für alle darin. Die Glocke zählt weiter einzeln.
- **„Hinzufügen › Mietzahlung“** und die Suche öffnen nach der Wahl des Mieters gleich „Mietzahlung erfassen“. Das Formular steht jetzt rechts neben der Seite, am Handy über den ganzen Bildschirm.
- **Schritte bis zum Einzug** brauchen am Rechner etwa halb so viel Höhe: Ausführlich steht nur der Schritt, der dran ist.
- **Am Interessenten** ist am Handy „Stand und Notiz“ frei, „Bearbeiten“ steht im Menü. **„Löschen“** hat am Rechner wieder eine Beschriftung.

## 0.2.130 – 30.12.2026

### Neu

- **Alle Dokumente** unter „Post“, Reiter „Dokumente“ (auch über die Suche): Dokumente aller Orte in einer Liste, mit Filtern nach Titel oder Dateiname, Ort, Art, Jahr, „für Mieter freigegeben“ und „ohne Belegdatum“, sortiert nach Datum oder Titel. Jede Zeile nennt den Ort und führt dorthin; Öffnen und Bearbeiten direkt in der Zeile. Sichtbar ist genau, was die Person auch am Ort sieht. Von Wohnobjekt, Einheit und Mietverhältnis führt „Alle Dokumente“ mit gesetztem Ort dorthin.
- **Vorschlag beim Zuordnen einer E-Mail:** Ist der Absender als Mieter, Kontakt oder Hausverwaltung hinterlegt, steht der naheliegende Ort zum Antippen über dem Feld. Zugeordnet wird erst mit „Speichern“.
- **„An der Wohnung zugeordnet“** am Mietverhältnis, Reiter „Dokumente & Post“: E-Mails und Dokumente, die an der Wohnung statt am Mieter liegen, soweit sie aus der Mietzeit stammen oder kein Datum haben. Die Zuordnung bleibt, wie sie ist.

### Geändert

- **Ortsauswahl:** Mietverhältnisse stehen eingerückt unter ihrer Wohnung (laufende zuerst, dann künftige, frühere zuletzt) statt gesammelt am Ende – beim Zuordnen von E-Mails und Dateien, an Dokumenten, in E-Mail-Regeln, in den Filtern des Postfachs und bei den Zuordnungen des Kontoabgleichs. Die Suche darin findet Mieter nach Namen.

## 0.2.129 – 29.12.2026

### Geändert

- **Überall dieselben Reiter:** Wohnobjekt, Einheit und Mietverhältnis haben dieselben Namen in derselben Reihenfolge: Übersicht, dann Einheiten, Vermietung oder Vertrag, Geld, Dokumente & Post, Vorgänge, dahinter Weiteres (Zähler, Zustand, Exposé, Kauf). Am Handy sind die ersten vier ohne Wischen zu sehen, dafür heißt „Dokumente & Post“ dort kurz „Dokumente“.
- **Abrechnungen** stehen auch am Mietverhältnis unter „Geld“. **Schäden, Aufgaben und Versorger & Wartung** stehen an Einheit und Wohnobjekt unter „Vorgänge“; die Übersicht nennt unter „Was steht an“, was offen ist, auch Verträge mit nahem Kündigungstermin. **E-Mails** des Wohnobjekts stehen bei den Dokumenten, **Zähler** haben einen eigenen Reiter.
- **„Bearbeiten“ immer oben:** an Einheit, Wohnobjekt und Mietverhältnis auf jedem Reiter, auch unter Zustand und Kaufrechner; danach geht es in denselben Reiter zurück. Die Kaufdaten der Einheit stehen im selben Formular, die Karte „Kauf“ springt dorthin.
- **Alte Lesezeichen und E-Mails** führen an die neue Stelle, auch mit Sprung zu einem Abschnitt oder Eintrag.

## 0.2.128 – 29.12.2026

### Neu

- **Versorger & Wartung: „Soll weiterlaufen“.** Verträge, die Sie nicht kündigen wollen, melden sich nicht mehr: keine Marke „Kündigung bis …“, kein Hinweis unter „Was steht an“ und „Als Nächstes“; am Vertrag steht „läuft weiter“. Einstellbar im Formular und an der Zeile (am Handy hinter „⋮“). Vorgabe ist aus.
- **„Diesmal nicht kündigen“** an der Marke, unter „Als Nächstes“ und „Was steht an“: nimmt den Hinweis nur für diesen Kündigungstermin weg, zum nächsten kommt er wieder. Mit „Rückgängig machen“.
- **REST und MCP:** Verträge haben `sollWeiterlaufen` und `nichtKuendigenTermin`; `handeln` berücksichtigt beide.

### Geändert

- **„Als Nächstes“:** Ein Kündigungstermin unter „Versorger & Wartung“ zählt wie ein gewöhnlicher Termin der nächsten 30 Tage, nicht mehr wie eine Frist mit Rechtsfolge.

## 0.2.127 – 29.12.2026

### Neu

- **Auswertungen** unter „Geld“: vier Themen mit Grafiken und Kennzahlen über bis zu zehn Jahre, für alle Objekte, ein Objekt, eine Einheit oder den Anteil eines Eigentümers. *Überschuss und Rendite* (Einnahmen, Ausgaben, Mietrendite brutto und netto, Leerstand, Kaltmiete je m²; ein einzelnes Jahr je Monat), *Ausgaben nach Kategorie* (Anteile, Verlauf, größte Posten, umlagefähig laut Hausgeldabrechnung), *Steuer im Überblick* (Summen des Steuer-Reports im Vergleich), *Darlehen und Vermögen* (Restschuld, Zinsen und Tilgung, Zinsbindung, Kaufpreis minus Restschuld).
- **Fehlendes wird genannt, nicht geschätzt:** Ohne Kaufpreis oder für ein nicht volles Jahr steht ein Strich mit dem Grund.
- **PDF einer Auswertung** für Bank oder Steuerberater mit denselben Zahlen und Grafiken; es wird nicht abgelegt und nicht verschickt.
- **REST und MCP:** Art `auswertungen` (nur lesen; `get_auswertung`, `liste_auswertungen`) mit denselben Zahlen und Filtern.

### Geändert

- **Steuer-Report kürzer:** Zusammenfassung zuerst, dann „Bitte prüfen“, Sprungverzeichnis; Einheiten und Buchungsliste sind zugeklappt. Im Ausdruck steht alles. Inhalt, Zahlen, CSV und PDF für den Steuerberater bleiben gleich.

## 0.2.126 – 29.12.2026

### Neu

- **Handy: eine Aktion oben, der Rest hinter „⋯“.** Im Kopf jeder Seite steht am Handy nur noch die Aktion, die gerade passt, sonst „Bearbeiten“. „Weitere Aktionen“ öffnet alles Übrige als Blatt von unten, „Löschen“ zuletzt und abgesetzt. Rückfragen und Rechte sind unverändert.
- **Handy: ein Filterknopf.** „Filter (2 aktiv)“ öffnet alle Filter einer Liste, auch „Kaufkandidaten“, Eigentümer und Bestand/Kandidaten. Aktive Filter stehen als Marken darunter; ein Tipp entfernt sie. Adressen und Ergebnisse bleiben gleich.
- **Leere Felder gesammelt:** Statt je einer Zeile mit „–“ steht „Noch nicht eingetragen: Lage, Zimmer“; an Wohnung, Wohnobjekt und Mietverhältnis führt jeder Name direkt zum Feld.

### Geändert

- **Handy: früher am Inhalt.** Titel und Aktion teilen sich eine Zeile, Erklärungen zur Seite stehen hinter dem „i“ neben dem Titel, kurze Werte zweispaltig. Knöpfe und Links sind mindestens 40 px hoch.
- **Einstellungen am Handy:** Die neun Bereiche klappen als Liste auf, statt als breite Leiste zu überlaufen.
- **Am Rechner:** „Löschen“ steht im Seitenkopf abgesetzt nur noch als Symbol. „Buchung anlegen“, „Darlehen anlegen“ und „Grundsteuer anlegen“ stehen oben neben dem Titel wie auf den anderen Listen. Bei den Abrechnungen steht der Schalter „Kaufkandidaten“ beim Status.

### Behoben

- **Aufklappfeld der Dokument- und Ortsauswahl:** bleibt bei wenig Platz immer im Fenster; Einträge am unteren Rand waren sonst nicht erreichbar.

## 0.2.125 – 29.12.2026

### Neu

- **Schritte bis zum Einzug:** An Neuvermietung und Interessent zeigt eine Schrittleiste, was erledigt ist, was fehlt und was als Nächstes kommt: Angebot, Interessent, Selbstauskunft (freiwillig), Vertragsbedingungen, Mietangebot und Bescheid (nur, wenn ein Amt zahlen soll), Übernahme, Mietvertrag, Übergabe. Jeder Schritt hat eine Aktion an die richtige Stelle; gesperrte nennen den Grund. Nach der Übernahme geht sie am Mietverhältnis weiter, bis Mietvertrag und Übergabe erledigt sind. Am Handy steht nur der aktuelle Schritt da, der Rest klappt auf. Betrachter sehen den Stand ohne Aktionen.
- **Stand in einem Zug:** Mietangebot, Vertragsentwurf, Bescheid, Links und „Auswählen und übernehmen“ gehen auch vor „will anmieten“ bzw. „ausgewählt“. Der Dialog sagt, auf welchen Stand gewechselt wird und was das bedeutet; ohne Ihren Klick ändert sich nichts. Verlauf und AuditLog wie bei „Stand und Notiz“.
- **Fehlendes früh:** Zahl der Schlüssel, Zustand, Konto und andere Pflichtangaben des Mietvertrags stehen schon bei den Vertragsbedingungen mit Sprung zum Feld. Ist die Einheit selbst genutzt oder noch vermietet, sagt es schon „Neuvermietung beginnen“.

### Geändert

- **Ersetzt:** „Was noch fehlt“ an der Neuvermietung, „Nächster Schritt: Link an die Person“ (heißt jetzt „Links an die Person“, freiwillig), die drei Schritte „Wenn das Amt die Miete übernimmt“, der Knopf „Als Mieter übernehmen“ im Kopf und der Hinweis „Mietvertrag als Entwurf anlegen“ stehen jetzt in der Schrittleiste.
- **Vertragsbedingungen:** Von der Schrittleiste aus führt „Speichern und weiter“ zurück.

## 0.2.124 – 29.12.2026

### Neu

- **„Als Nächstes“ oben auf der Übersicht:** die fünf dringendsten Punkte über alle Bereiche, je mit Termin, Ort und einem Knopf zur Stelle. Fristen mit Rechtsfolge stehen vor Rückständen, überfälligen Aufgaben und bald Fälligem. Gleichartiges wird zu einer Zeile („3 Mieter im Rückstand“), „Alle anzeigen“ führt zu „Was steht an“.
- **Aufgaben direkt erledigen:** „Erledigt“ in „Als Nächstes“ und „Was steht an“, mit „Rückgängig machen“. Der Hinweis und die Zahl an der Glocke verschwinden sofort, nicht erst beim nächsten Prüfen.
- **Kontoumsätze:** „3 Umsätze zu prüfen“ steht auf der Übersicht und unter „Was steht an“ und führt zur Prüfliste (nur eigene Umsätze, nur mit Recht zum Bearbeiten).
- **„Außerdem offen“** unter „Was steht an“: Aufgaben der nächsten sieben Tage, dringende ohne Termin, Kontoumsätze und E-Mails ohne Ort.
- **Sprung mit Hervorhebung:** Wer zu einer Aufgabe, einem Vertrag, einem Darlehen oder einem Abschnitt springt, landet am Eintrag; er ist kurz markiert. Eingeklappte Zeilen klappen dafür auf.

### Geändert

- **Übersicht kürzer:** „Nebenkostenabrechnungen offen“ und „Offene Abrechnungen“ sind eine Karte. Die Karten lassen weg, was oben steht, entfallen ohne Einträge und zeigen am Handy drei Zeilen. „Einrichten“ steht am Ende, solange etwas ansteht. „Verträge mit Handlungsbedarf“ heißt „Versorger & Wartung“.
- **„Gelesen“ heißt „Als gelesen“**, damit es sich von „Erledigt“ unterscheidet.

## 0.2.123 – 29.12.2026

### Neu

- **Suche von jeder Seite:** „Suche“ im Menü, am Handy in der Leiste unten, am Rechner auch die Taste „/“ öffnen ein Feld mit Vorschlägen beim Tippen. Pfeiltasten wählen, Enter öffnet, Esc schließt; ohne Auswahl führt Enter zur Suchseite.
- **Ziele zuerst:** Wohnungen, Häuser, Mieter, Interessenten und Kontakte stehen vor Dokumenten, E-Mails und Texten, der am besten passende Name vorn. „WE 1“, „we1“ und „Lindenhof WE 1“ zeigen zuerst die Wohnung.
- **Schnellziele:** Neben einer Wohnung bzw. einem Mieter stehen Mieter, Mietkonto, Mietvertrag, Neuvermietung und Dokumente, soweit es sie gibt.
- **Funktionen finden:** „Schlüssel eintragen“, „Bescheid hochladen“, „Kontoauszug einlesen“, „Steuererklärung“ und viele mehr. Mit Wohnung oder Name dazu („Schlüssel WE 1“, „Mietkonto Müller“) geht es direkt an die Stelle.
- **Leiste unten am Handy:** Start, Wohnungen, Hinzufügen, Suche, Menü. „Hinzufügen“ führt zu Beleg oder Dokument, Mietzahlung, Aufgabe, Schaden, Zählerstand und Anfahrt. In Formularen mit klebenden Knöpfen und beim Tippen macht sie Platz.

### Geändert

- **Suche, kurze Wörter:** Ein bis zwei Zeichen treffen bei Stammdaten nur noch am Wortanfang; „WE 1“ findet nicht mehr den „Mühlweg 21“.
- **REST und MCP:** `suche` ordnet die Gruppen jetzt nach Zielen und Texten. Aufbau und Quellen bleiben.

## 0.2.122 – 29.12.2026

### Neu

- **Kopfzeile je Wohnung:** Über Einheit, Mietverhältnis, Mietvertrag, Aufhebungsvertrag, Übergabe, Neuvermietung und Interessent (samt Unterseiten wie „Bearbeiten“) steht dieselbe Leiste. Ein Klick wechselt zwischen Wohnung, Mieter, Mietvertrag, Mietkonto und Neuvermietung; die offene Stelle ist markiert. Fehlt etwas und passt es zum Stand, steht dort der nächste Schritt („Mietvertrag erstellen“, „Neuvermietung beginnen“). „Alle Mieter“ führt zu früheren und künftigen.

### Geändert

- **Menüpunkt:** Auf all diesen Seiten ist „Objekte“ aktiv. Die Listen „Mieter“, „Interessenten“ und „Offene Links“ bleiben unter „Mieter“.
- **Brotkrumen:** Sie entfallen, wo die Leiste sie ersetzt. Adressen bleiben gleich.

## 0.2.121 – 29.12.2026

### Neu

- **Schlüssel direkt an der Wohnung:** Der Überblick der Einheit zeigt „Schlüssel eintragen“ bzw. „ändern“ und springt im Formular gleich zum Abschnitt. Leere Felder wie Lage, Wohnfläche und Zimmer sind ebenso antippbar.
- **„Bescheid hochladen“ ohne Umweg:** Der Knopf steht bei jedem offenen Interessenten. Das Hochladen trägt selbst ein, dass eine öffentliche Stelle die Miete zahlen soll. Vor „will anmieten“ ist er gesperrt und nennt den Grund.
- **Verweise in beide Richtungen:** Am Mietverhältnis und am Mietvertrag steht, aus welcher Neuvermietung und welchem Interessenten sie entstanden sind, dazu die Vertragsbedingungen. Am Interessenten führen Verweise zur Einheit und zu den Vertragsbedingungen. Nach dem Senden einer E-Mail gibt es „Zurück zu …“.
- **Nebenkostenabrechnung ohne Kosten:** Sind 0,00 € Kosten angesetzt, nennt ein gelber Kasten das Guthaben, das so entstünde, und führt zu den Hauskosten. Schreiben, „versendet“ bzw. „erledigt“ und die E-Mail verlangen dann eine ausdrückliche Bestätigung, auch auf dem Server.
- **Nebenkostenabrechnung, Schritte:** unten „Schritt 2 von 5“ und „Weiter: Verteilung prüfen“.
- **Mietvertrag erzeugen:** Fehlende Angaben stehen mit Namen da; ein Tipp springt zum Feld.
- **Zweiten Faktor zurücksetzen:** Eigener Knopf am Mieter, wenn er einen zweiten Faktor eingerichtet hat. Passwort und Zugang bleiben; Wiederherstellungscodes, Sitzungen und Mitteilungen aufs Gerät enden, und der Mieter richtet den Faktor unter „Konto“ neu ein. Nur in der Web-Oberfläche, mit Rückfrage und Eintrag im AuditLog.

### Sicherheit

- **Anmeldeversuche zählt die Datenbank:** Verwaltung und Mieter-Image zählen gemeinsam, ein Neustart setzt nichts zurück. Grenzen, Wartezeiten und Meldungen bleiben gleich. Lässt sich ein Versuch nicht zählen, wird er abgelehnt. Gespeichert werden nur Prüfwerte, höchstens etwa 16 Minuten. Das Mieter-Image kann Zähler nur erhöhen, und nie die für Konten der Verwaltung. Datenschutzerklärung angepasst (Fassung 33).

### Geändert

- **Eindeutige Namen:** „Verträge“ neben Aufgaben und Schäden heißt jetzt „Versorger & Wartung“. Adressen und Schnittstellen bleiben.
- **Hinweis nach „Als Mieter übernehmen“:** „Mietvertrag als Entwurf anlegen“ bleibt am Mietverhältnis stehen, bis es einen Mietvertrag gibt.
- **Hervorgehobene Knöpfe passen zum Stand:** „Neuvermietung beginnen“ nicht bei laufender Nutzung ohne Ende, „Protokoll aufnehmen“ nur rund um Einzug bzw. Auszug, „Mietzahlung erfassen“ ab Mietbeginn. Die Knöpfe selbst bleiben.
- **Kontoabgleich:** Nach dem Einlesen geht es gleich zur Prüfliste, mit der Zusammenfassung darüber.
- **Reiter am Handy:** Auch in der Leiste über den Listen rückt der offene Reiter ins Bild.
- **REST und MCP:** Nebenkostenabrechnungen mit 0 € Kosten lassen sich nicht auf `VERSENDET` oder `ERLEDIGT` setzen (`422`); `hinweise` nennen `OHNE_KOSTEN`.

### Behoben

- **Übersicht:** Steht eine Nebenkostenabrechnung unter „Nebenkostenabrechnungen offen“, erscheint die Aufgabe der App dazu nicht mehr zusätzlich unter „Offene Aufgaben“. Die Zahl dort passt zur Liste; in der Aufgabenliste bleibt die Aufgabe.

### Intern

- Betriebsdoku: Prüfliste für die Umstellung auf die Mieter-Adresse (docs/betrieb/mieter-image.md).
- Migration `luecken2`: Tabelle `Anmeldeversuch` und Datenbank-Funktion `zaehle_anmeldeversuch`.

## 0.2.120 – 29.12.2026

### Sicherheit

- **Mieter-Image und Verwaltung haben getrennte Dateien.** Das Mieter-Image bindet den Datenordner der Verwaltung nicht mehr ein. Es sieht nur noch Kopien dessen, was Mieter ansehen dürfen (`DATA_ROOT/mieter/freigabe`, nur lesend), und legt Uploads in einen eigenen Ordner (`DATA_ROOT/mieter/eingang`). Unterschriftsbild, Bankauszüge und Dokumente ohne Freigabe sind dort nicht vorhanden, Dateien der Verwaltung lassen sich von dort nicht ändern.
- Der neue Dienst `mieter-dateien` (startet nur mit `COMPOSE_PROFILES=mieter`, gleiches Image wie der Worker) gleicht beide Seiten nach jeder Änderung binnen Sekunden ab. Uploads prüft er noch einmal: Größe, Typ, Hash, PDFs ohne aktive Inhalte.

### Geändert

- Fotos und Nachweise aus dem Mieter-Image erscheinen in der Verwaltung nach wenigen Sekunden; bis dahin steht dort „wird übernommen“.
- Ohne Mieter-Image ändert sich nichts: kein neuer Ordner, kein neuer Dienst. Wer das Mieter-Image schon nutzt, aktualisiert den Stack; die Ordner entstehen beim Start.

### Intern

- Migration `ablage`: `SchadenFoto.imEingang`, `InteressentUnterlage.imEingang` (rein ergänzend).
- `node scripts/pruefe-mieter-ablage.mjs` belegt die Trennung am laufenden Container.

## 0.2.119 – 29.12.2026

### Neu

- **Aufgaben der App haken sich selbst ab:** „Wohnungsgeberbestätigung ausstellen“ ist erledigt, sobald die Bestätigung als ausgestellt festgehalten ist. Ebenso die Aufgaben zum Auszug: Termin und Protokoll mit dem abgeschlossenen Auszugsprotokoll, „Kaution abrechnen“ mit der Abrechnung, der letzten Rückzahlung oder „als erledigt markieren“, die Nebenkosten mit der versendeten Abrechnung für die Zeit des Auszugs, „Auszug bestätigen“ mit dem Schreiben. Selbst angelegte und geänderte Aufgaben bleiben, wie sie sind. Aufgaben, deren Anlass schon vor diesem Update erfüllt war, haken Sie einmal von Hand ab.
- **Indexmiete prüfen über REST und MCP:** `pruefe_mieterhoehung` nimmt mit `indexZwischenwerte` die Indexstände an den Jahrestagen an und rechnet dann wie das Formular.

### Geändert

- **Vertrag erzeugen am Handy:** Das PDF öffnet sich ohne weiteren Tipp. In der installierten App bleibt es beim Knopf „Anzeigen“, weil das PDF dort keinen sichtbaren Rückweg hat.
- **Begrenzung der Indexmiete (abgeschaltet):** Formular, Rechenweg und Wissen sagen jetzt deutlich, dass das Verketten mehrerer Jahre eine Annahme der App ist. Der beschlossene Text und die Begründung legen das nicht fest.
- **REST und MCP:** Fehlen für die Begrenzung Indexstände, ist `ergebnis.neuCent` `null`, und `fehlendeIndexstaende` nennt die Monate. Bisher stand dort der Betrag ohne Begrenzung.

### Behoben

- **„Was steht an“, Glocke und Wochenübersicht:** Zum Auszug standen die Frist und die Aufgabe der App nebeneinander („Kaution abrechnen“, Nebenkostenabrechnung). Jetzt steht nur die Frist da; die Aufgabe bleibt in der Aufgabenliste und kommt als Hinweis zurück, wenn die Frist entfällt.

### Intern

- Alle Foto-Uploads der Verwaltung sind mit einem Kamerabild geprüft (24 Megapixel, über 10 MB, hochkant).
- `npm run doku` läuft wieder: Lange Abschnitte laufen über mehrere Seiten, zwei verlorene Absätze zu den Finanzen stehen wieder darin, Platzhalter ladender Seiten werden nicht fotografiert. Ein Test setzt die Funktionsdoku bei jedem Prüflauf.

## 0.2.118 – 29.12.2026

### Neu

- **Eigene Adresse für Mieter und Interessenten:** Mit dem Mieter-Image (Compose-Dienst `mieter`, wahlweise) und den Variablen `MIETER_URL` und `MIETER_UMGESTELLT` arbeiten Mieter und Interessenten nur noch unter einer eigenen Adresse. Einladungen und Links zeigen dann dorthin; die Verwaltung verweist unter den alten Wegen auf die neue Adresse und nimmt keine Mieter mehr an. So lässt sich die Verwaltung hinter Client-Zertifikate legen. Ohne diese Variablen bleibt alles wie bisher. Anleitung: docs/betrieb/mieter-image.md.
- **Mieterbereich ansehen:** Mit eingestellter Mieter-Adresse öffnet ein Knopf am Mieter dessen Bereich so, wie er ihn sieht, für 15 Minuten und nur zum Lesen. Der Link gilt einmal; Erzeugen und Öffnen stehen im AuditLog.
- **Einstellungen › Mieter-Adresse:** zeigt die Adresse, alle noch gültigen Einladungslinks für Mieter und Links für Interessenten mit „Neuen Link erzeugen“ und wer seinen zweiten Faktor neu einrichten muss.

### Sicherheit

- Das Mieter-Image hat ein eigenes Geheimnis und eine eigene Datenbank-Rolle. Zugänge für Mail, Gmail und KI, API-Keys, Bankverbindungen, Notizen sowie Konten und Sitzungen der Verwaltung kann es nicht lesen. Der Worker legt die Rolle an und setzt ihre Rechte bei jedem Start neu (`MIETER_DB_PASSWORT`).

### Geändert

- **Das zweite Image heißt jetzt `…-mieter`** (vorher `…-eingang`), ebenso Skripte (`build:mieter`, `start:mieter`), Dockerfile-Ziel und Browser-Gruppe. Das alte Paket `…-eingang` auf ghcr.io wird nicht mehr gebaut und kann von Hand gelöscht werden.
- Datenschutzerklärung (Fassung 32): Ansicht des Mieterbereichs durch den Vermieter und ihr Cookie.
- Dumps enthalten keine Rechte einzelner Datenbank-Rollen mehr, damit sie sich überall einspielen lassen.

## 0.2.117 – 29.12.2026

### Neu

- **Zweites, schlankes Image für Mieter und Interessenten** (`ghcr.io/<owner>/<repo>-eingang`, `docker build --target eingang`, `npm run build:eingang`): enthält nur Mieterbereich samt Schadensmeldungen, Anmeldung der Mieter, Links für Interessenten und Rechtsseiten. Code der Verwaltung, der Schnittstellen, für E-Mail, KI, Kontoabgleich und Unterschriftsbild liegt nicht darin; der Bau bricht sonst ab. Konten der Verwaltung können sich dort nicht anmelden. Vorbereitung für eine Verwaltung hinter Client-Zertifikaten; im Stack noch nicht benutzt (docs/betrieb/eingang.md).

### Intern

- Gemeinsame Dienste laden für Mieter und Interessenten keinen Code der Verwaltung mehr (u. a. Dateiansicht, Übergabeprotokoll, Mitteilungen, Konto, Rechtsseiten). In der bestehenden App ändert sich nichts.

## 0.2.116 – 29.12.2026

### Neu

- **Mustervertrag 1.7:** Drei feste Ergänzungen ohne Schalter. § Mietsache: Der Mieter bringt seinen Namen an Klingel, Briefkasten und Wohnungstür an und trägt die Kosten der Schilder; weitere Schlüssel gehen auf seine Kosten. § Rückgabe: Mitvermietete Teppichböden reinigt er vor der Rückgabe, wenn ihr Zustand es erfordert. Alle anderen Texte und die Paragraphennummern bleiben gleich. Noch nicht erzeugte Entwürfe bekommen die Sätze beim Erzeugen, schon erzeugte Verträge ändern sich nicht.
- **Schlüssel der Wohnung übernehmen** gibt es jetzt auch im angelegten Mietvertragsentwurf, solange dort andere Schlüssel stehen als an der Einheit.
- **PDF öffnet sich nach „Vertrag erzeugen“** in der Dateiansicht; „Zurück“ führt zum Vertrag.
- **Personen bei Einzug im Vertragsentwurf für Interessenten:** Der Dialog „Vertragsentwurf erzeugen“ zeigt die einziehenden Erwachsenen und Kinder und lässt sie ändern. Die Zahl wird am Interessenten gespeichert und geht in Mietverhältnis und Mietvertrag mit.

### Geändert

- Auf der Seite des Mietvertrags entfällt der Hinweiskasten zum Muster der App. Der Hinweis steht weiter beim Anlegen eines Entwurfs und in der Hilfe.
- Stammt ein erzeugter Vertrag aus einer älteren Vorlage, sagt die Karte „Vertragstext“, dass sie ihn mit der heutigen Vorlage zusammensetzt und das PDF gilt.

### Behoben

- Gemeinsam angelegte Mieter stehen in Vertrag, Schreiben und Listen immer in derselben Reihenfolge.

### Neu

- **Zwei Kontakte zusammenführen:** Auf der Kontaktkarte führt **Mit anderem Kontakt zusammenführen** zu einer Vorschau: Sie zeigt, welcher Kontakt bleibt (mit **Tauschen** umkehrbar), welche leeren Angaben gefüllt werden, welche abweichenden entfallen und was umgehängt wird (Schäden, Aufgaben, E-Mails, Zuordnungen zu Objekten). Ein Klick führt zusammen und löscht den anderen. Nur in der Web-Oberfläche und nur, wer den einen ändern und den anderen löschen darf; keine automatische Suche nach Dubletten.
- **Suche findet Interessenten:** Name, E-Mail und Telefon (auch ohne Leerzeichen) der Interessenten führen zu ihrer Seite, abgeschlossene nach den offenen. Wessen Angaben schon gelöscht sind, erscheint nicht. Gilt auch für REST und MCP (`quelle=interessenten`).

### Geändert

- **Große Fotos:** Den Bescheid an einem Interessenten und das Unterschriftsbild nimmt die App jetzt als Foto bis 25 MB an (bisher 10 MB) und verkleinert es. PDFs bleiben dort bei 10 MB, ebenso alles, was Interessenten über ihren Link hochladen.
- **Indexmiete nach mehr als zwölf Monaten:** Die beschlossene, noch abgeschaltete Begrenzung über 3 % rechnet die App nun für jedes Jahr einzeln und für angefangene Jahre anteilig, wie es die Begründung des Gesetzentwurfs vorsieht. Das Formular fragt dafür die Indexstände an den Jahrestagen ab; bisher rechnete es in diesem Fall ohne Begrenzung und verlangte eine Bestätigung. Ohne die Begrenzung ändert sich an der Rechnung nichts.

### Behoben

- **„Was steht an“ am Mietverhältnis:** „Wohnungsgeberbestätigung ausstellen“ steht nur noch einmal da, als Frist mit Datum. Die Aufgabe dazu bleibt in der Aufgabenliste. Dasselbe gilt für „Kaution abrechnen“ und die Nebenkostenabrechnung zum Auszug.
- **Wochenübersicht nach entzogener Zuordnung:** Eine schon erzeugte Wochenübersicht zählt nichts mehr mit, was die Person nicht mehr sehen darf, und verschwindet, wenn nichts übrig ist.

## 0.2.115 – 29.12.2026

### Neu

- **Kontaktdaten der Mieter im Mietvertrag:** Je Mieter gibt es im Entwurf die freiwilligen Felder **E-Mail** und **Telefon**. Im Vertragskopf stehen sie wie beim Vermieter als eigene Zeilen unter Name, Geburtsdatum und bisheriger Anschrift; leere Felder erscheinen nicht. Eine ungültige E-Mail-Adresse meldet das Formular am Feld.
- Neue Entwürfe übernehmen beides vom Mieter, der Vertragsentwurf für Interessenten aus deren Angaben. In schon angelegten Entwürfen bleiben die Felder leer, bis Sie sie ausfüllen. Erzeugte Verträge, der Mustertext und die Vorlage 1.6 ändern sich nicht.

## 0.2.114 – 29.12.2026

### Neu

- **Belegung im Mietvertrag (Vorlage 1.6):** Der Paragraph zu Untervermietung und Tierhaltung heißt jetzt „Belegung, Untervermietung, Tierhaltung und bauliche Veränderungen“ und beginnt mit einem Absatz zur Belegung: Der Mieter teilt mit, wenn weitere Personen auf Dauer einziehen, und eine Überbelegung ist nicht gestattet (ohne feste Grenze je Zimmer). Der Satz zur Aufnahme naher Angehöriger steht nun dort. Alle anderen Texte und die Paragraphennummern bleiben gleich.
- Neues freiwilliges Feld **Personen bei Einzug** im Abschnitt Mietsache; die Zahl steht dann im Vertrag. Vorbelegt mit den „Personen im Haushalt“ des Mietverhältnisses, beim Vertragsentwurf für Interessenten mit deren Angabe, sonst mit der Zahl der Mieter. Sind es weniger Personen als Mieter, warnt das Formular.
- Noch nicht erzeugte Entwürfe bekommen den neuen Absatz beim Erzeugen (ohne Zahl, solange das Feld leer ist). Schon erzeugte Verträge ändern sich nicht.

## 0.2.113 – 29.12.2026

### Neu

- **Unterschriftsbild im Mietvertrag:** In der Rückfrage „Vertrag erzeugen?“ setzt der Haken **Meine Unterschrift einsetzen** das hinterlegte Bild in das Feld des Vermieters. Es gibt ihn nur bei unbefristeten Verträgen ohne Staffel- oder Indexmiete und ohne Kündigungsverzicht über ein Jahr, weil das Gesetz sonst Schriftform verlangt; andernfalls nennt die Rückfrage den Grund. Der Haken ist nie vorbelegt, das Feld des Mieters bleibt leer. Für API-Keys, Assistenten und KI gelten dieselben Sperren wie bei den übrigen Schreiben mit Bild.
- **Mietvertrag per E-Mail senden:** Am erzeugten Vertrag und in der Liste am Mietverhältnis öffnet **Per E-Mail senden** einen Entwurf an die Mieter mit dem PDF als Anhang. Gesendet wird erst nach der Vorschau.

### Geändert

- Das PDF des Mietvertrags beginnt direkt mit dem Vertrag; das Hinweisblatt davor entfällt. Der Aufhebungsvertrag behält seins. Was vor dem Vertragsschluss zu tun ist, steht jetzt in der Hilfe.
- In der Rückfrage „Vertrag erzeugen?“ entfällt der Satz zum Muster der App. Nach dem Erzeugen steht die Seite oben bei **PDF öffnen** und **Per E-Mail senden**.

## 0.2.112 – 29.12.2026

### Behoben

- Zeitraum eines Mietverhältnisses oder einer Selbstnutzung: Liegt der Beginn in der Zukunft, steht „ab 01.01.2027“ statt „seit 01.01.2027“.

## 0.2.111 – 28.12.2026

### Neu

- Schlüssel einer Einheit (Art und Anzahl) pflegen Sie jetzt an der Wohnung selbst: **Bearbeiten** an den Stammdaten, Abschnitt „Schlüssel“. Ist noch nichts eingetragen, bietet das Formular die Schlüssel aus dem letzten abgeschlossenen Übergabeprotokoll oder dem letzten Mietvertrag der App an.
- Neue Vertragsbedingungen, Mietverträge und Übergabeprotokolle beginnen mit diesen Schlüsseln und bleiben änderbar. In gespeicherten Vertragsbedingungen ohne Anzahl steht der Knopf **Schlüssel der Wohnung übernehmen**.
- REST und MCP: Feld `schluessel` an `wohnungen` lesen und schreiben (`get_wohnung`, `create_wohnung`, `update_wohnung`).

### Geändert

- Übergabeprotokoll: „Haustürschlüssel“ gilt als die übliche Art „Haustür“ und steht nicht doppelt da.

### Behoben

- Übergabeprotokoll: Stand eine übliche Schlüsselart zweimal im Entwurf, fehlte die zweite Zeile nach dem Neuladen.

### Intern

- Migration `schluessel`: neue Spalte `Wohnung.schluessel` (JSON, Vorgabe leere Liste). Vorhandene Daten bleiben unverändert.

## 0.2.110 – 28.12.2026

### Geändert

- Mietvertrag: Der Vermerk am Ende der Vorschau und in der Fußzeile des PDFs heißt jetzt „Fassung 1.5, Stand …“ statt „Mustervorlage …“.

## 0.2.109 – 28.12.2026

### Neu

- Zahlt eine öffentliche Stelle die Miete, laden Sie den Bescheid am Interessenten mit **Bescheid hochladen** selbst hoch – ohne Link und bei jedem offenen Stand. Er steht unter „Nachweise“, ist geschützt wie ein Nachweis aus dem Link und verschwindet mit dem Interessenten. Nur in der Web-Oberfläche, nicht über REST und MCP.
- Nachweise am Interessenten lassen sich einzeln entfernen; dabei steht, ob sie über den Link kamen oder von der Verwaltung.

### Behoben

- Der Link „Nachweise und Vertragsdaten“ nahm den Nachweis der Kostenübernahme nur an, wenn am Link „zahlt vollständig und direkt“ angekreuzt war. Jetzt genügt, dass am Interessenten oder in der Selbstauskunft steht, dass eine öffentliche Stelle zahlen soll. Das gilt auch für schon erzeugte Links.

### Intern

- Test zu den Hinweisen nach entzogener Zuordnung scheiterte montags an der Wochenübersicht; die Erwartung wird jetzt aus der Liste berechnet.
- Migration `nachweis`: `InteressentUnterlage.linkId` darf leer sein (von der Verwaltung hochgeladen). Vorhandene Daten bleiben unverändert.
- Datenschutztexte Fassung 31.

## 0.2.108 – 27.12.2026

### Behoben

- Das Unterschriftsbild steht im Mietangebot nicht mehr über die halbe Seitenbreite, sondern wie in den Briefen klein über der Linie (höchstens rund 4,6 × 1,4 cm; in den Briefen bisher 6 × 1,7 cm).
- Im Mietangebot steht vor dem Datum der Ort aus der Anschrift des Vermieters („Ort, Datum“ war ohne Ort). Vorlage 1.2.

## 0.2.107 – 27.12.2026

### Neu

- **Dokumente per E-Mail senden:** Jedes abgelegte Dokument lässt sich aus der Dokumentenliste, von seiner Seite und aus der Dateiansicht per E-Mail senden. Den Empfänger tragen Sie ein oder übernehmen ihn aus den Mietern, Kontakten und der Hausverwaltung des Orts; weitere Dokumente lassen sich anhängen.
- **Mietangebot und Vertragsentwurf an Interessenten senden:** Knopf am Schreiben auf der Seite des Interessenten, Empfänger und Anrede vorbelegt. Danach steht dort, wann und an wen es ging. Die E-Mails verschwinden mit dem Interessenten bzw. bei der Übernahme als Mieter.
- **Nebenkostenabrechnung von ihrer Seite aus senden:** „Per E-Mail senden“ nimmt das zuletzt erzeugte Schreiben, alle Mieter mit Adresse sind vorbelegt. Den Status ändert das nicht; die Seite bietet danach „Als versendet markieren“ an.

Wie bisher geht nichts von selbst hinaus: Entwurf, Vorschau, Klick auf „Jetzt senden“. Selbstauskunft und Nachweise lassen sich nicht senden.

### Geändert

- Versandvermerke stehen jetzt auch in den Dokumentenlisten an Objekt und Einheit.
- Datenschutzhinweise ergänzt (Fassung 30).

### Technisch

- Migration `pdfversand` (rein ergänzend): Arten `INTERESSENT` und `DOKUMENT`, Bezüge auf Interessent, Einheit und Objekt an `AusgehendeMail`, `interessentSchreibenId` am Anhang, zwei CHECK-Bedingungen.
- REST, MCP und Worker laden weiterhin weder Versand noch Entwürfe; der Wächter-Test kennt die neuen Dateien.
## 0.2.106 – 27.12.2026

### Neu

- **Unterschriftsbild je Eigentümer:** Auf der Seite eines Eigentümers lässt sich ein Bild seiner Unterschrift hinterlegen (PNG oder JPEG, mit Vorschau). Die App macht das Papier durchsichtig und schneidet den Rand ab (abschaltbar); Ort und Gerät der Aufnahme werden nicht gespeichert.
- **Haken beim Erzeugen eines Schreibens:** „Unterschriftsbild einsetzen“ setzt das Bild zwischen Gruß und Namen. Es gibt ihn bei Zahlungserinnerung, Mahnung, Nebenkostenabrechnung, Kautionsabrechnung, Mieterhöhungsverlangen, Indexanpassung, Bestätigung einer Kündigung, Bestätigung des Auszugs, Terminankündigung, Mietangebot zur Vorlage und Handwerkerauftrag – nur, wenn das Schreiben genau einen Vermieter hat und für ihn ein Bild hinterlegt ist. Je Schreiben lässt sich am Eigentümer festlegen, ob der Haken vorbelegt ist (Standard: aus).
- **Nie bei Schriftform und im Zweifel:** Mietvertrag, Aufhebungsvertrag, Vertragsentwurf, Wohnungsgeberbestätigung und Übergabeprotokoll bekommen kein Bild. Das Bild ersetzt keine eigenhändige Unterschrift.
- Sehen, pflegen und einsetzen dürfen das Bild nur Administratoren und mit dem Eigentümer verknüpfte Personen in der Web-Oberfläche. API-Keys, Assistenten und Hintergrundabläufe erzeugen nie ein Schreiben mit Bild und kommen nicht an das Bild; auch die Datei eines solchen Schreibens gibt es für sie nicht (`GET /api/v1/dokumente/{id}/datei` → 403). An eine KI geht ein Schreiben mit Bild nie, auch nicht aus der Oberfläche. Jede Änderung und jedes Einsetzen steht im Protokoll, und das Dokument vermerkt das Bild.

### Technisch

- Migration `unterschrift` (nur ergänzend): Tabelle `Unterschriftsbild`, Spalten `Dokument.mitUnterschriftsbild` und `InteressentSchreiben.mitUnterschriftsbild`.
- Täglicher Abgleich der Ablage: Mietangebote und Vertragsentwürfe an Interessenten zählen nicht mehr als „ohne Verweis“.
- Datenschutzerklärung: Unterschriftsbild ergänzt (Fassung 30).

## 0.2.105 – 27.12.2026

### Technisch

- Betrifft nur die Entwicklung: Der Browser-Durchlauf besteht aus sechs unabhängigen Gruppen (`e2e/<gruppe>.spec.ts`), die gleichzeitig laufen, lokal und im Workflow, jede mit eigener Datenbank und eigenem Entwicklungsserver. Einzelne Schritte: `npm run test:browser -- --schritt "<Teil des Titels>"`.
- Tests ohne Datenbank haben 20 statt 5 Sekunden Zeit; PDF-Tests liefen unter Last ins Limit.
- Datenbank-Transaktionen dürfen 20 statt 5 Sekunden dauern. Auf einem ausgelasteten Rechner konnte zum Beispiel „Schreiben erzeugen“ mit „Das hat nicht geklappt“ enden, weil das Ablegen des PDFs zu lange brauchte.
- Lint: Berichte und Mitschnitte des Browser-Durchlaufs werden nicht mehr mitgeprüft (nach einem roten Lauf schlug sonst der Lint an fremdem JavaScript an).

## 0.2.104 – 27.12.2026

### Behoben

- **Aus geöffneten Dateien führt immer ein Weg zurück:** In der installierten App und am Handy öffnen Vertragsentwurf, Mietangebot, Nachweise, Verträge, Protokolle, Fotos und andere Dateien jetzt in einer eigenen Ansicht mit „Zurück“, Dateiname und „Herunterladen“. Vorher füllte die Datei das Fenster, und die App ließ sich nur noch schließen. Gilt auch im Mieterbereich. Am Rechner öffnet sich wie bisher ein neuer Tab.

### Neu

- **Dateiansicht:** Bilder lassen sich durch Antippen vergrößern. PDFs erscheinen am Rechner in der Seite; am Handy, wo Browser sie nicht zuverlässig innerhalb einer Seite zeigen, stehen dafür drei Knöpfe: „Anzeigen“ öffnet das PDF im ganzen Fenster, und die Zurück-Geste führt wieder in die Ansicht; „Teilen“ gibt es an ein anderes Programm (nur, wenn der Browser das kann, höchstens 50 MB); „Herunterladen“ speichert es.

### Technisch

- Adressen `/datei/<Art>/<Ids>` und `/mein/datei/<Art>/<Ids>` mit fester Tabelle der Datei-Arten (`src/lib/datei-ansicht.ts`); Links auf Dateien nur noch über `DateiVerweis`.
- Kopfzeilen: PDF-Antworten erlauben das Einbetten durch die App selbst (`frame-ancestors 'self'` statt `'none'`); fremde Seiten bleiben ausgesperrt. Die Seiten-Richtlinie nennt `frame-src 'self'` ausdrücklich, das galt schon über `default-src`.
- Das Protokoll geschützter Dokumente, Nachweise und Schreiben zählt wie bisher einen Eintrag je Abruf der Datei; die Ansicht selbst erzeugt keinen.

## 0.2.103 – 27.12.2026

### Neu

- **Fehlende CO2-Angaben:** Enthält eine Nebenkostenabrechnung Heiz- oder Warmwasserkosten, aber keine CO2-Kosten oder keinen Anteil des Vermieters, steht das oben und an den Heizkosten, mit dem Kürzungsrecht des Mieters (3 %, § 7 Abs. 4 CO2KostAufG). Sie tragen die Angaben ein oder wählen „Trifft nicht zu“ mit einem Grund; das bleibt beim Neurechnen erhalten und lässt sich zurücknehmen. Gilt für Zeiträume, die ab dem 01.01.2023 beginnen. Die App kürzt nichts; versendete Abrechnungen bleiben unverändert.
- **Hinweise über REST und MCP:** `get_abrechnung` nennt in `hinweise`, was die Oberfläche an der Abrechnung zeigt (Kennung, Text, betroffene Posten); nur lesen.
- **Zahlen an den Reitern der Einheit:** „Vermietung“ und „Zähler & Dokumente“.

### Geändert

- **Neuvermietung, Nebenkosten ermitteln:** Kabelgebühren sind als „seit 01.07.2024 nicht mehr umlagefähig“ gekennzeichnet und stehen nicht mehr im Vorschlag. Ist es nur Betriebsstrom, nehmen Sie den Posten über die Gruppe wieder hinein.
- Der Reiter „Überblick“ der Einheit steht nicht mehr in der Adresse; alte Links gelten weiter.

### Technisch

- Migration `co2angaben`, rein ergänzend: `co2AusnahmeGrund` und `co2AusnahmeText` an der `Abrechnung`.

## 0.2.102 – 27.12.2026

### Neu

- **Strom der Wohnung aus einer Anlage des Hauses** (z. B. Blockheizkraftwerk): Schalter in den Vertragsbedingungen und im Mietvertrag, Standard aus, mit Risikohinweis. An ist der Strom in der Vorauszahlung auf Betriebskosten enthalten, nicht in den Heizkosten, und ein kurzer Absatz im Vertrag sagt das. Nicht für Solaranlagen.
- **Mietangebot:** Mit dem Schalter steht der Strom in den kalten Nebenkosten mit Anmerkung; die Bruttokaltmiete rechnet ohne ihn.
- **Nebenkostenabrechnung:** Hinweis, wenn ein Posten nach Strom der Wohnung aussieht und der Vertrag in der App ihn nicht regelt.

### Geändert

- **Mietvertrag, Vorlage 1.5:** Ohne den Schalter ist der Text wortgleich zu 1.4; erzeugte Verträge ändern sich nicht. Mietangebot, Vorlage 1.1: ohne den Schalter wortgleich zu 1.0.
- Wissen: „Strom aus einer Anlage des Hauses“ ergänzt um den Schalter, die kürzeren Fristen für Stromrechnungen und das verbleibende Risiko.
## 0.2.101 – 26.12.2026

### Geändert

- **Mietverhältnis mit Reitern:** Übersicht, Geld, Vertrag, Abrechnungen, Dokumente & Post und Vorgänge statt einer langen Seite, mit Zahlen an den Reitern. Die Übersicht nennt zuerst, was offen ist (Rückstand, Mahnung, Kündigung, fällige Abrechnung, Kaution, Schäden, Aufgaben) mit Link an die Stelle, dann Saldo, nächste Fälligkeit und Kaution; am Handy stehen Mieter und Vertragsdaten darunter.
- **Aufgaben am Mietverhältnis:** Im Reiter „Vorgänge“ stehen neben den Schäden die offenen Aufgaben zu diesem Mietverhältnis; neue bekommen es vorbelegt.
- Links aus Mietrückständen, Fristen, Erinnerungen (auch `ziel` über MCP), „Was noch fehlt“, Kontoabgleich und Dialogen führen direkt auf den passenden Reiter. Alte Links führen weiter ans Ziel.
- Reiter sehen überall gleich aus und sind am Handy mindestens 44 Pixel hoch (Einheit, Buchungen, Einstellungen).

### Behoben

- Reiterleiste am Handy: Wer sofort nach dem Öffnen wischt, wird nicht mehr zum ersten Reiter zurückgeworfen; ein schneller Tipp ging dabei verloren.

### Technisch

- Gemeinsamer Kern der Reiter an Wohnobjekt und Mietverhältnis: `src/lib/detail-reiter.ts`.
## 0.2.100 – 26.12.2026

### Neu

- **Kabelgebühren nach dem 30.06.2024:** Hinweis an Posten der Kostenart 15 in Nebenkosten- und Hausgeldabrechnung und in den Hauskosten. Liegt der Stichtag im Zeitraum, schlägt die App die Aufteilung nach Tagen vor. Sie übernehmen sie, nehmen den Posten aus der Umlage oder bestätigen den Betrag. Versendete Abrechnungen bleiben unverändert und zeigen nur einen Hinweis.
- **Prüfpunkt „Verbrauchserfassung fernablesbar?“** am Wohnobjekt (Reiter „Geld“) mit Stand, Quelle, Notiz und Angabe zur monatlichen Verbrauchsinformation. Solange er offen ist, steht er unter „Was noch fehlt“ und an den Heizkosten der Abrechnung: bis 31.12.2026 mit der Frist, danach mit dem Kürzungsrecht des Mieters. Die App kürzt nicht.
- REST und MCP: `wohnobjekte` lesen und schreiben den Prüfpunkt; `hinweise` der Hauskosten nennen den Kabel-Stichtag.

### Geändert

- „Verteilung aktualisieren“ lässt Posten unberührt, die nicht umlagefähig sind. Bisher konnte ein geänderter Betrag der Quelle sie wieder umlagefähig machen.
- Wissen: „Kabelanschluss und Glasfaser“ und „Heizkosten nach Verbrauch“ ergänzt; Hilfe „Nebenkostenabrechnung erstellen“.

### Technisch

- Migration `stichtage`, rein ergänzend: Prüfpunkt am `Wohnobjekt`, `stichtagBestaetigt` und `umlagefaehigBis` am `Abrechnungsposten`, `stichtagBestaetigt` am `Hauskostenposten`. Weitere Stichtage dieser Art sind ein Eintrag in `src/lib/nebenkosten/stichtage.ts`.

## 0.2.99 – 26.12.2026

### Neu

- **Vertragsbedingungen an der Neuvermietung:** Zustand, Schönheits- und Kleinreparaturen, Räume, Schlüssel, Betriebskosten, Mietzeit, Mieterhöhung, Konto und Anlagen lassen sich vor der Übernahme festlegen. Vertragsentwurf und Mietvertrag sind daraus vorbelegt; weicht der Vertrag ab, steht das oben und am Feld. „Was noch fehlt“ nennt, was im Entwurf offen bliebe. Ohne Bedingungen bleibt alles wie bisher.
- **Umlageschlüssel je Kostenart** im Mietvertrag, dazu „wie in der Eigentümergemeinschaft“ (§ 556a Abs. 3 BGB). Am Wohnobjekt gibt es dafür eine Vorgabe, mit Vorschlag aus den Hauskosten oder der letzten Abrechnung.
- **Sonstige Betriebskosten:** Vorschlag aus der letzten versendeten Nebenkostenabrechnung, ohne Beträge und ohne Haushaltsstrom.
- **Klausel für neu entstehende Betriebskosten**, wählbar, Standard aus: nur für Kostenarten, die der Vertrag nennt, mit Hinweis auf die ungeklärte Rechtslage.
- **Nebenkostenabrechnung:** Hinweis, wenn ein Posten anders verteilt ist, als der von der App erzeugte Mietvertrag es sagt.
- Wissen: neuer Artikel „Strom aus einer Anlage des Hauses“; „Welche Kosten Sie umlegen dürfen“ und „Schönheitsreparaturen“ (jetzt mit Kleinreparaturen) ergänzt.

### Geändert

- **Mietvertrag, Vorlage 1.4:** § „Betriebskosten“ kennt Schlüssel je Kostenart, „wie in der Eigentümergemeinschaft“ und die Klausel für neue Kosten. Ohne diese Angaben ist der Text wortgleich zu 1.3; erzeugte Verträge ändern sich nicht.
- **Haushaltsstrom** aus dem Angebot steckt nicht mehr in der Vorauszahlung auf Betriebskosten von Vertragsentwurf und Mietvertrag. Vor dem Erzeugen weist die App darauf hin; eine Regelung zur Stromlieferung erzeugt sie nicht.
- Kleinreparaturen: Hinweis schon über 100 € je Reparatur (bisher über 120 €), weil Amtsgerichte 120 € verschieden beurteilt haben; Fundstellen in Code und Wissen.

### Technisch

- Migration `bedingungen`, rein ergänzend: `Neuvermietung.vertragsbedingungen`, `Wohnobjekt.umlageVorgabe`.
- Vorbelegung des Mietvertrags aus dem Bestand liegt in `src/server/mietvertrag/bestand.ts`.

## 0.2.98 – 26.12.2026

### Geändert

- **Wohnobjekt mit Reitern:** Übersicht, Einheiten, Dokumente, Geld, Vorgänge und Zustand statt einer langen Seite, mit Zahlen an den Reitern. Die Übersicht zeigt Einheiten und offene Vorgänge in Kürze. Hauskosten öffnen Sie jetzt im Reiter „Geld“. Kaufkandidaten behalten ihre Reiter. Alte Links führen auf den passenden Reiter.
- **Übersicht am Handy:** Einheiten und „Was steht an“ stehen vor Stammdaten und Eigentümer.
- **Lange Listen kurz:** Auf den Seiten von Wohnobjekt, Einheit, Mietverhältnis, Eigentümer, Kontakt, Neuvermietung und Schaden stehen je Liste nur die ersten Einträge offen, „Weitere … anzeigen“ klappt den Rest auf.
- **Dokumentenliste:** je Abschnitt bzw. Jahr die fünf neuesten, Abschnitte lassen sich zuklappen, niedrigere Zeilen am Handy. Lange Listen laden erst beim Ausklappen, Suchen oder Filtern ganz.
- **Titel gesammelt vorschlagen:** Statt eines Knopfs je Zeile gibt es „Titel für … Dokumente vorschlagen“ über der Liste. Übernommen wird nur, was angehakt ist.

### Behoben

- Wer an einem Wohnobjekt nur einzelne Einheiten sehen darf, bekam auf dessen Seite einen Fehler; jetzt sieht er Übersicht und Einheiten.
## 0.2.97 – 26.12.2026

### Neu

- **Bereich „Wissen“** im Menü neben der Hilfe: 19 kurze Fachartikel fürs Vermieten – an Leistungsbezieher (Jobcenter, Sozialamt, Wohngeld), Vertrag, Kündigung und Schönheitsreparaturen, Mieterhöhung und Mietpreisbremse, Nebenkosten, Heiz- und CO2-Kosten, Kabelanschluss, Kaution. Jeder nennt Stand, Quellen mit Fundstelle und Lesedatum und was offen bleibt. Einordnung, keine Rechtsberatung; örtliche Werte stehen nicht darin.
- **Eigene Notizen** je Artikel oder ohne Artikel, z. B. zuständige Stelle oder örtliche Obergrenzen, mit „Gilt bis / prüfen am“ (danach ein Hinweis am Artikel). Alle Personen der Verwaltung lesen sie; schreiben und löschen dürfen Bearbeiter und Administratoren mit uneingeschränktem Zugriff. Updates ändern sie nicht.
- „Mehr dazu im Wissen“ an Mietanpassung, Kündigung, Kaution, Nebenkostenabrechnung, Neuvermietung und Mietangebot sowie bei Interessenten, deren Miete eine öffentliche Stelle zahlt.
- Die Suche findet Artikel und Notizen (Quelle „Wissen“).
- Schnittstellen: `wissensartikel` (nur lesen) und `wissensnotizen` (lesen, anlegen, ändern) über REST und MCP.

### Geändert

- Neue Hilfe „Wissen: Fachartikel und eigene Notizen“. Datenschutzerklärung, Fassung 29: eigene Notizen.
- **Mietvertrag, Vorlage 1.3:** § „Mietzeit und Kündigung“ nennt bei unbefristeten Verträgen die gesetzlichen Kündigungsfristen im Klartext (§ 573c Abs. 1 BGB), als Wiedergabe des Gesetzes. Der übrige Text ist wortgleich zu 1.2; erzeugte Verträge ändern sich nicht.
- In der Ansicht „Eigenheim“ fehlt „Wissen“ im Menü; die Adressen bleiben erreichbar.

### Technisch

- Migration `wissen`, rein ergänzend: `WissenNotiz`.

## 0.2.96 – 26.12.2026

### Neu

- **Neuvermietung:** ein Vorgang je Einheit mit Angebot, Exposé, Besichtigungen, Interessenten und Links. Beginnen an der Einheit, im Exposé oder am endenden Mietverhältnis; mit dem ersten Interessenten beginnt sie von selbst. Unter Mieter › Interessenten stehen jetzt die Neuvermietungen, die Interessenten einzeln unter „Alle Interessenten einzeln“.
- **Ein Angebot für alles:** Kaltmiete, Nebenkosten, Kaution, frei ab, Haustiere und die Vorgaben für Links stehen einmal in der Neuvermietung. Alle Link-Dialoge, das Exposé und „Als Mieter übernehmen“ sind daraus vorbelegt.
- **Abschließen:** Die Übernahme als Mieter schließt die Neuvermietung ab und widerruft den offenen Link; von Hand geht es als vermietet oder ohne Vermietung (dann sind alle offenen Interessenten abgesagt). Danach ist der Vorgang nur noch lesbar.
- **Nebenkosten getrennt:** kalte Nebenkosten, Heizkosten und, falls er über die Nebenkosten läuft, Haushaltsstrom, dazu die Bruttokaltmiete. Vorschlag aus der letzten versendeten Nebenkostenabrechnung mit Rechenweg; Posten lassen sich vor dem Übernehmen umschieben.
- **Wenn das Amt die Miete übernimmt:** „Mietangebot“ als PDF zum Vorlegen und der Mietvertrag als gekennzeichneter Entwurf ohne Unterschrift, beides ab „will anmieten“ und ohne Mietverhältnis; Schrittfolge am Interessenten, Hinweis im Link-Dialog und im öffentlichen Formular. Beim Übernehmen als Mieter bleibt das letzte Mietangebot auf Wunsch als Dokument am Mietverhältnis.

### Geändert

- Ein Interessent lässt sich gleich mit Stand und Besichtigungstermin anlegen. Auf seiner Seite ist der zum Stand passende Link hervorgehoben.
- Miete, Kaution und „frei ab“ sind im Exposé nur noch zu sehen. Vorhandene Werte gehen ins Angebot über; für Einheiten ohne Neuvermietung bleiben sie als Vorschlag.
- „Offene Links“: Filter und Spalte Neuvermietung.
- REST und MCP: neu `neuvermietungen` (lesen, Angebot ändern). `exposes` nimmt `kaltmieteCent`, `nebenkostenCent`, `kautionCent` und `freiAb` nicht mehr an, sondern nennt den neuen Weg.
- Datenschutzerklärung, Fassung 28: Mietangebot und Vertragsentwurf für Interessenten.

### Technisch

- Migration `neuvermietung`, rein ergänzend: `Neuvermietung`, `InteressentSchreiben`, Verweise an `Interessent` und `InteressentLink`, `Interessent.amtZahlt`. Sie überführt vorhandene Interessenten und Links: je Einheit eine Neuvermietung, offen, solange jemand offen ist oder der offene Link gilt. Die vier alten Spalten am Exposé bleiben, werden aber nicht mehr geschrieben.

## 0.2.95 – 26.12.2026

### Neu

- **E-Mails senden:** Schreiben an Mieter als PDF, Aufträge an Handwerker mit Fotos des Schadens und Antworten auf eingegangene E-Mails. Jede E-Mail beginnt als Entwurf, zeigt in einer Vorschau Absender, Empfänger, Text und Anhänge und geht erst mit „Jetzt senden“ hinaus. Nichts wird von selbst gesendet; API-Keys, Assistenten und der Worker können es nicht.
- **Versandwege je Eigentümer:** auf der Seite des Eigentümers, mehrere mit eigener Bezeichnung – ein SMTP-Server (TLS oder STARTTLS) oder das eigene Gmail-Postfach nach dem Schritt „Senden erlauben“, jeweils mit „Testnachricht an mich“. Anlegen dürfen sie Administratoren und Personen, deren Zugang mit dem Eigentümer verknüpft ist. Über ein Gmail-Postfach sendet nur die Person, der es gehört.
- **Standard je Objekt:** Karte „E-Mail-Versand“ am Wohnobjekt; ohne Standard wählen Sie den Versandweg im Entwurf. Bei einer Einheit stehen nur die Versandwege ihrer Eigentümer zur Wahl, beim ganzen Objekt die aller Beteiligten.
- Ohne Versandweg ändert sich nichts; bestehende Gmail-Verbindungen lesen weiter nur.
- **Versandvermerk** am Schreiben und am Dokument (wann, von wem, an wen, über welchen Versandweg und mit welcher Adresse) und Liste **Post › Gesendet** mit offenen Entwürfen; gesendete E-Mails auch am Mietverhältnis, am Schaden und an der beantworteten E-Mail.
- Den Status „versendet“ (Abrechnung, Mahnung, Mieterhöhung) setzt weiter ein Mensch; „Als versendet vermerken“ ist nach einer E-Mail mit Tag und Weg vorbelegt.
- Bestätigt der Server den Empfang nicht, steht „unklar“ da – die App sendet nie von selbst ein zweites Mal.

### Geändert

- Datenschutzerklärung und Nutzungsbedingungen, Fassung 27: gesendete E-Mails und der jeweilige Empfänger (Google, eingetragene Mailserver).
- Neue Hilfe „E-Mails senden“.

### Technisch

- Migration `mailversand`, rein ergänzend: `Versandweg`, `ObjektVersandweg`, `AusgehendeMail`, `AusgehenderAnhang`, `GmailVerbindung.scopes`, `Email.referenzen`.
- Neue Abhängigkeit `nodemailer` 11 (MIT-0) samt `@types/nodemailer` (Entwicklung). Neuer Eintrag in `overrides`: `next-auth` und `@auth/core` nennen nodemailer nur als wahlfreien Partner in Version 7 oder 8 (für Anmeldelinks per E-Mail, die die App nicht nutzt); alle Versionen bis 10.1.3 haben gemeldete Sicherheitslücken. Beim nächsten Update von next-auth prüfen, ob der Eintrag entfallen kann.

## 0.2.94 – 25.12.2026

### Neu

- **Ansicht je Person:** „Eigenheim“, „Vermietung“ oder „Beides“ (Vorgabe), umschaltbar im Menü unter Ihrem Namen und unter Konto. „Eigenheim“ blendet alles rund ums Vermieten aus (Mieter, Mietkonto, Nebenkostenabrechnung, Interessenten, Exposé, Steuer-Report für Vermietung …), „Vermietung“ das, was nur selbst Genutztes betrifft. Nur eine Anzeige: Daten, Rechte, Erinnerungen und Schnittstellen bleiben gleich; Links und Suche führen weiter überallhin, dort steht dann ein Hinweis mit „Beides anzeigen“.
- **Zuschneiden vorschlagen:** Unter Konto lässt sich abschalten, dass die App beim Fotografieren von Blättern den erkannten Zuschnitt vorauswählt. Zuschneiden von Hand und „Vorschlag übernehmen“ bleiben.

### Geändert

- **Links sind überall als solche zu erkennen:** Akzentfarbe mit kleinem Pfeil, im Satz nur Farbe; Symbole für Telefon, E-Mail, neues Fenster und Download. Zeilen und Karten, die zu einer Seite führen, sind ganz anklickbar, mit Pfeil rechts und farbiger Randmarke. Aktionen mit Text sind immer Knöpfe mit Rand.
- Je Zeile gibt es dafür nur noch ein Ziel: Der Mieter in der Einheitenliste, die Einheit in Mieter- und Abrechnungsliste, die Orte im Adressbuch und in der Suche und die Unterlagen bei Kaufkandidaten stehen als Text da und sind auf der Seite des Eintrags verlinkt.
- **Übernommener Mietvertrag:** Ist am Mietverhältnis ein außerhalb der App erstellter Vertrag gekennzeichnet, entfällt der große Kasten „Noch kein Mietvertrag erstellt“; „Mietvertrag erstellen“ steht als kleiner Knopf daneben. Beim Kennzeichnen erklärt ein Hinweis, dass bei einem vom Voreigentümer übernommenen Vertrag dessen Unterschrift zählt. Hilfe: „Bestehenden Mietvertrag übernehmen“.
- **Selbstauskunft als PDF** enthält nur noch die Prüfangaben: Bankverbindung und Notfallkontakt stehen weiter am Mietverhältnis, aber nicht mehr im PDF (Vorlage 1.1). Bereits erzeugte PDFs ändern sich nicht. Datenschutzerklärung, Fassung 26.
- **Geschützte Dokumente** (Selbstauskunft, übernommene Nachweise) können neben Administratoren auch Bearbeiter des Objekts löschen, nur in der Web-Oberfläche. Andere Dokumente löschen weiter nur Administratoren bzw. Bearbeiter an eigenen Objekten.

### Technisch

- Migration `ansicht`, rein ergänzend: `User.ansicht`, `User.zuschnittVorschlagen`.

## 0.2.93 – 25.12.2026

### Neu

- **Interessenten:** An jeder Einheit (Reiter „Vermietung“) und unter Mieter › Interessenten stehen Anfragen mit Stand, Besichtigungstermin (als Aufgabe), interner Notiz und Verlauf; mehrere künftige Vertragspartner gehören zu einem Eintrag. Offene Interessenten erscheinen auch im Adressbuch.
- **Links ohne Konto** für die Selbstauskunft, getrennt nach drei Zeitpunkten (vor der Besichtigung, bei Anmietungsinteresse, nach der Entscheidung) nach der Orientierungshilfe der Datenschutzkonferenz; dazu ein offener Link für Aushang oder Anzeige. 14 Tage gültig (höchstens 30), bis dahin änderbar, jederzeit widerrufbar. Die App verschickt nichts.
- **PIN für persönliche Links** (auf Wunsch): sechs Ziffern von der App, einmal zusammen mit dem Link gezeigt, auf anderem Weg weiterzugeben. Ohne PIN zeigt der Link nichts; nach fünf falschen Eingaben ist er gesperrt, bis Sie entsperren oder eine neue PIN erzeugen.
- **Übersicht „Offene Links“** unter Mieter: alle gültigen Links über alle Einheiten mit Ablauf, zuletzt geöffnet, Eingang, PIN und Sperre; widerrufen, entsperren, neue PIN; Filter und auf Wunsch die beendeten der letzten 30 Tage. An der Einheit stehen ihre Links.
- **Eingaben sind Vorschläge:** Bisheriger und neuer Wert nebeneinander, je Feld oder gesammelt zu übernehmen. **„Als Mieter übernehmen“** legt nach einer Prüfmaske Mietverhältnis, Mieter, Bankverbindung, Notfallkontakt und die Aufgabe zur Wohnungsgeberbestätigung an und bietet danach den Entwurf des Mietvertrags an.
- **Selbstauskunft und Nachweise am Mietverhältnis:** Beim Übernehmen werden die Antworten zu einem PDF „Selbstauskunft vom …“, Nachweise zu Dokumenten mit Löschdatum ein Jahr nach Mietbeginn (je Nachweis änderbar oder abwählbar). Beide sind geschützt: nie für Mieter, keine Texterkennung, KI oder Suche, über REST und MCP nur als Tatsache; jeder Abruf steht im Protokoll.
- **Löschdatum für Dokumente** („Bearbeiten“): Abzeichen in der Liste und täglicher Hinweis ab diesem Tag; gelöscht wird nur durch Sie.
- **Geburtsdatum und bisherige Anschrift** am Mieter (nur Verwaltung), für den Mietvertrag; auch über REST und MCP.
- **Nachweise** (PDF oder Foto) nur nach der Entscheidung, geprüft und von den Dokumenten getrennt: keine Texterkennung, keine KI, keine Suche, nicht über REST oder MCP; jeder Abruf steht im Protokoll.
- **Löschfristen:** sechs Monate nach Absage oder Rückzug, vier Wochen (einstellbar) nach dem Vertrag für nicht übernommene Nachweise, mit täglich wiederholtem Hinweis unter „Was steht an“. Nach dem Vertragsschluss bleiben am Interessenten nur Name, Stand, Verlauf und der Verweis auf das Mietverhältnis. Gelöscht wird nur nach Bestätigung, dann vollständig.
- **Wohnungsgeberbestätigung** (§ 19 BMG) am Mietverhältnis: PDF mit genau den vorgeschriebenen Angaben, Angaben für den Onlinedienst zum Kopieren mit Anleitung, Stand mit Zuordnungsmerkmal, Aufgabe mit Frist beim Anlegen eines Mietverhältnisses, Link zum Onlinedienst am Wohnobjekt. Für den Auszug ein freiwilliges Schreiben „Bestätigung des Auszugs“.
- **Bankverbindung des Mieters** am Mietverhältnis (für Guthaben und die Rückzahlung der Kaution).
- **Neuer Hinweis-Anlass „Interessenten“:** neue Angaben, fällige Löschungen, gesperrte Links, Links kurz vor dem Ablauf ohne Angaben; ohne Namen. Dazu „Löschdatum von Dokumenten“.
- **REST und MCP:** `interessenten` lesen, Stand und Notizen ändern; `einladungslinks` nur lesen, ohne Link und PIN. Selbstauskunft, Bankverbindung und Nachweise sind nicht abrufbar.

### Geändert

- Aufgaben zum Auszug: achter, nicht vorausgewählter Schritt „Auszug bestätigen (freiwillig)“.
- Der Entwurf eines Mietvertrags übernimmt Geburtsdatum und bisherige Anschrift vom Mieter.
- Datenschutzerklärung und Nutzungsbedingungen: Abschnitt „Für Mietinteressenten“, Fassung 25.

### Technisch

- Migration `interessenten`, rein ergänzend: `Interessent`, `InteressentPerson`, `InteressentLink`, `InteressentEingang`, `InteressentUnterlage`, `InteressentVerlauf`, `MieterBankverbindung`; neue Spalten an `Mietverhaeltnis`, `Wohnobjekt` und `Aufgabe`.
- Migration `interessenten2`, rein ergänzend: PIN, Sperre und „zuletzt geöffnet“ an `InteressentLink`; `Mieter.geburtsdatum`, `Mieter.bisherigeAnschrift`; `Dokument.geschuetzt` (mit CHECK), `Dokument.loeschenAb`.

## 0.2.92 – 25.12.2026

### Neu

- **Zuschneiden auch aus dem Eingang:** Fotos von Blättern, die schon im Eingang liegen (z. B. vom Handy geteilt), bekommen beim Zuordnen, beim Buchen als Beleg, als Kaufkandidat und beim Zusammenfügen denselben Vorschlag wie beim Hochladen, mit „Ecken ändern“ und „Original behalten“. Das Foto im Eingang verschwindet erst nach dem erfolgreichen Ablegen.
- **Dokumentenliste, Abschnitt „Rechnungen und Belege“** (je Jahr, das neueste offen): Kategorie Rechnung, dazu Dokumente an einer Buchung und Angebote oder Rechnungen an einem Schaden. REST und MCP: neuer Wert `rechnungen` im Feld `abschnitt`; diese Dokumente standen bisher meist unter `sonstiges`.

### Geändert

- **Mietkonto kürzer:** Offenes, noch nicht Fälliges und die letzten drei Monate stehen da, ältere bezahlte Monate als eine Zeile mit Anzahl und Summe zum Aufklappen; von den Zahlungen die letzten drei. Auch im Mieterbereich.
- **Gespeicherter Beleg an einem anderen Ort** hält andere Änderungen nicht mehr auf (Buchung, Abschreibung, Wirtschaftsgut, Vertrag, Zählerstand, Kündigung, Vertragsdokument, Unterlage, Mietspiegel). Am Feld steht, wo das Dokument jetzt liegt, mit Sprung dorthin.
- Kein neues Paket, keine Migration.

## 0.2.91 – 25.12.2026

### Neu

- **Fotografierte Blätter zuschneiden:** Beim Hochladen sucht die App auf jedem Foto die Ecken des Blatts und zeigt den zugeschnittenen, entzerrten Stand als Vorschlag mit Vorher und Nachher. Gespeichert wird der Vorschlag ohne weiteren Schritt, „Original behalten“ genügt für das Gegenteil. Ist das Blatt nicht sicher erkannt, bleibt das Original.
- **Dialog „Zuschneiden“:** Ecken mit Finger, Maus oder Pfeiltasten verschieben (mit Lupe), um 90° drehen, auf Wunsch Papier aufhellen; mehrere Fotos der Reihe nach. Gilt überall, wo Fotos zu einem Dokument werden, nicht in der Kategorie „Foto“ und nicht bei Schadens-, Exposé- und Übergabefotos.

### Geändert

- Einzelne Fotos und Fotos ohne „Als ein Dokument (PDF) ablegen“ erscheinen auch im Eingang mit Vorschau in der Liste.
- Kein neues Paket, keine Migration; gerechnet wird im Browser, der Server prüft die Bilder wie bisher.
## 0.2.90 – 25.12.2026

### Neu

- **Mitteilungen aufs Gerät für Mieter:** Mieter schalten unter „Konto“ ein, dass sich ihr Gerät meldet, wenn es Neues zu einer Schadensmeldung gibt (Status, Termin, Mitteilung der Verwaltung, auch über einen API-Key). Der Text ist fest und nennt nichts aus der Meldung. Mehrere Änderungen kurz nacheinander ergeben eine Mitteilung (je Meldung höchstens alle 15 Minuten, 10 je Mietverhältnis und Tag); zwischen 21 und 7 Uhr kommt keine, sie folgt am Morgen. Gesperrte Zugänge bekommen nichts, ihre Geräte werden abgemeldet.
- **Einstellungen › Erinnerungen:** Administratoren schalten die Mitteilungen an Mieter ab (Vorgabe: an).
- **Kontakte „für alle Objekte“ und zusätzlich an einzelnen:** Ein allgemeiner Kontakt bleibt überall wählbar, wenn er einem Objekt zugeordnet wird, zum Beispiel, damit dessen Mieter ihn sehen. Das Kennzeichen setzen Administratoren auf der Kontaktkarte.

### Geändert

- **Offener Notfall bleibt sichtbar:** Er steht unter „Was steht an“, bis der Schaden abgeschlossen ist, auch wenn der Mieter etwas nachreicht, und erinnert jeden Morgen erneut, bis jemand beauftragt ist, ein Termin steht oder die Dringlichkeit herabgesetzt wird.
- „Neues zu Ihrer Meldung“ im Mieterbereich nennt den Titel der Meldung.
- `allgemein` eines Kontakts (REST, MCP, Adressbuch-Filter) heißt „für alle Objekte wählbar“, nicht mehr „ohne Objekt“; `wohnobjektIds` kann dabei gefüllt sein.
- Datenschutzerklärung und Nutzungsbedingungen (Fassung 24): Mitteilungen aufs Gerät für Mieter.
- Migration `nacharbeit7` (rein ergänzend): `Kontakt.fuerAlleObjekte` (bisher allgemeine Kontakte bekommen es), `PushAbo.fuerMieter`, `Erinnerung.wiederholtAm`, Tabelle `MieterMitteilung`.
## 0.2.89 – 25.12.2026

### Neu

- **Dokumentauswahl:** Wer in einem Dialog ein vorhandenes Dokument wählt (unterschriebener Vertrag, Kündigung, Anlage, Schaden, Belege, Unterlagen, Papierprotokoll, Mietspiegel), bekommt statt des Auswahlmenüs eine Liste mit Suche: Passendes oben, der Rest nach Kategorie, je Eintrag Titel, Kategorie, Datum, Ort (bei mehreren Orten mit Bezeichnung der Einheit) und Stand. Am Handy als Blatt von unten.
- **Dokumentenliste in Abschnitten** an Mietverhältnis, Einheit und Wohnobjekt: Verträge, Abrechnungen je Jahr, Schreiben, Fotos und Protokolle, Sonstiges; ab zehn Dokumenten mit Suche und Filtern.
- **Ältere Fassungen eingeklappt:** Dasselbe Schreiben mehrfach erzeugt oder dieselbe Abrechnung mehrfach abgelegt erscheint als ein Eintrag. Gelöscht oder geändert wird nichts.
- **Lesbare Titel:** Vorschlag beim Hochladen und Zuordnen; an vorhandenen Dokumenten mit Dateinamen als Titel „Titel vorschlagen“.
- **REST und MCP:** `dokumente` in der Liste mit `abschnitt`, `fassungVon` und `aeltereFassungen`.

### Geändert

- Ein Dokument ohne Titel heißt nicht mehr wie die Datei, sondern wie der Vorschlag (auch über REST und MCP). Exposé-Fotos und E-Mail-Anhänge behalten den Dateinamen.

## 0.2.88 – 25.12.2026

### Neu

- **Adressbuch** (Kontakte › Adressbuch): Kontakte, Mieter, Eigentümer und Hausverwaltungen in einer Liste mit Telefon und E-Mail zum Antippen, Filter nach Art und Ort, Suche auch über Telefonnummern in jeder Schreibweise. Jede Person sieht nur, was sie auch am Ursprung sieht; frühere Mieter sind ausgeblendet, ihre Zahl steht dabei.
- **Kontakte an mehreren Objekten oder allgemein:** Ein Hausmeister gilt für mehrere Häuser, ein Handwerker für alle. Die Freigabe für Mieter gilt je Objekt. Allgemeine Kontakte sehen alle Personen der Verwaltung, ändern nur Administratoren.
- **Kontaktkarte** mit Stammdaten, zugeordneten Objekten und Schäden, Aufgaben, Buchungen aus Schäden und E-Mails.
- **Gewerke und „bevorzugt“** bei Handwerkern und Versorgern; der Schadensdialog bietet bevorzugte mit passendem Gewerk zuerst an, dann die übrigen am Objekt, dann allgemeine.
- **Hinweis auf doppelte Kontakte** beim Anlegen (E-Mail, Telefonnummer, Name mit Firma) mit dem Angebot, den vorhandenen zuzuordnen.
- **REST und MCP:** `adressbuch` (nur lesen); `kontakte` mit `wohnobjektIds`, `allgemein`, `gewerke`, `bevorzugt` und Filter `allgemein`.

### Geändert

- REST/MCP: `wohnobjektId` eines Kontakts ist nur noch gesetzt, wenn er genau einem (sichtbaren) Objekt zugeordnet ist; alle stehen in `wohnobjektIds`.
- Der Menüpunkt „Kontakte“ öffnet das Adressbuch. Treffer der Suche und Einträge im AuditLog führen zur Kontaktkarte.
- E-Mails eines Kontakts mit mehreren Objekten oder ohne Objekt werden dem Kontakt, aber keinem Ort zugeordnet.
- Zuständig für eine Aufgabe kann auch ein allgemeiner Kontakt sein.
- Migration `kontakte`: neue Tabelle `KontaktObjekt` (bisherige Zuordnungen werden kopiert), `gewerke` und `bevorzugt` am Kontakt; der CHECK „genau ein Ort“ wird zu „nicht Mietverhältnis und Objekt zugleich“. Die Spalten `wohnobjektId` und `fuerMieter` am Kontakt bleiben und werden mitgeführt.

## 0.2.87 – 25.12.2026

### Neu

- **Notfall kommt sofort:** Meldet ein Mieter einen Notfall, geht die Mitteilung aufs Gerät gleich hinaus und auch in der Ruhezeit (Anlass „Schadensmeldung eines Mieters“; abgeschaltet kommt auch im Notfall nichts). Der Text bleibt neutral.
- **Mieter sehen den Handwerkertermin** (Tag und Zeitfenster, nicht wer kommt) an ihrer Meldung und auf der Übersicht „Neues zu Ihrer Meldung“, wenn sich Status oder Termin ändern oder eine Mitteilung dazukommt, auch über einen API-Key. Der Hinweis bleibt je Konto, bis die Meldung geöffnet ist. Eine E-Mail verschickt die App nicht.
- **Überholte Bestätigung einer Kündigung:** Nennt das Schreiben an den Mieter ein anderes Ende als das geltende, weist die Karte „Kündigung und Auszug“ darauf hin; „Bestätigung neu erzeugen“ legt ein neues an.
- REST/MCP: `kuendigungen` mit `bestaetigungEnde` und `bestaetigungUeberholt`, `schaeden` mit `buchungRolle` und `kosten.erstattungVersicherungCent`, Anlass `schaden-notfallmeldung`.

### Geändert

- **Kündigung zurücknehmen:** Wurde das Mietende nach der ersten Kündigung von Hand oder über einen Aufhebungsvertrag gesetzt, gilt nach dem Zurücknehmen der zweiten wieder dieses Ende (bisher das der ersten). Der im Dialog genannte Tag wird beim Speichern verglichen.
- **Erhaltene Erstattung** im Versicherungsfall zählt nur Einnahmen, die als Erstattung der Versicherung gebucht oder verknüpft sind. Schon verknüpfte Einnahmen haben noch keine Angabe; „Woher?“ unter „Kosten“ trägt sie nach.
- Der Hinweis „Neue Angaben des Mieters“ verschwindet auch, wenn Handwerker oder Termin eingetragen werden.
- Datenschutzerklärung (Fassung 23): Termin, Lesestand und sofortige Mitteilung bei Notfällen.
- Migration `nacharbeit6` (rein ergänzend): `SchadenGesehen`, Felder an `Schaden`, `Kuendigung` und `Buchung`.

## 0.2.86 – 25.12.2026

### Neu

- **Schäden** (Reiter neben Aufgaben und Verträgen) am Wohnobjekt oder an der Einheit: Dringlichkeit, Kategorie, Fotos, Status mit Verlauf, interne Notiz getrennt von der Mitteilung an den Mieter. Offene Schäden stehen auch an Objekt, Einheit und Mietverhältnis.
- **Mieter melden Schäden selbst** im Mieterbereich, mit bis zu sechs Fotos (neu kodiert, ohne Aufnahmeort und Gerät), sehen Stand und Mitteilungen und können ergänzen. Bei „Notfall“ steht sofort der Hinweis, zusätzlich anzurufen. Begrenzt auf zehn Meldungen je Mietverhältnis und Tag.
- **Handwerker, Termin, Kosten:** Kontakt wählen oder neu anlegen, Angebot und Rechnung, Ausgabe aus dem Schaden buchen oder vorhandene Buchung verknüpfen, Summe von Ausgaben und Erstattungen.
- **Kostenträger** mit Vormerkung einer Forderung und Wegen zu Einbehalt und Einnahme; **Versicherungsfall** mit Vertrag, Schadennummer, Stand und Erstattung.
- **Schreiben:** Auftrag an den Handwerker bzw. Bitte um ein Angebot und Terminankündigung an den Mieter (Mustertexte 1.0).
- **Erinnerungen:** neue Anlässe „Schadensmeldung eines Mieters“ und „Offene Schäden“ (Notfälle, 14 Tage ohne Bewegung).
- **REST und MCP:** `schaeden` lesen, anlegen, ändern; Texte der Mieter sind als Texte Dritter gekennzeichnet. Löschen, Mitteilungen an den Mieter und Schreiben nur in der Web-Oberfläche.

### Geändert

- Datenschutzerklärung (Fassung 22) und Nutzungsbedingungen: Schadensmeldungen mit Fotos.
- Eine Einheit, ein Objekt oder ein Mietverhältnis mit Schäden lässt sich erst löschen, wenn diese gelöscht sind.
- Migration `schaeden` (rein ergänzend): `Schaden`, `SchadenVerlauf`, `SchadenFoto`, `schadenId` an `Dokument`, `Buchung` und `Aufgabe`.
## 0.2.85 – 25.12.2026

### Neu

- **Kündigungen beider Seiten:** Neben der Kündigung der einen Seite lässt sich eine der anderen erfassen (auch über REST und MCP). Sind beide bestätigt, gilt das frühere Ende; beim Zurücknehmen gilt das der verbleibenden, ohne beide das von vorher. Die Karte „Kündigung und Auszug“ zeigt beide und kennzeichnet, welche das Mietende bestimmt.
- **Hinweis auf zu spät fällige Aufgaben zum Auszug**, wenn eine zweite Kündigung das Mietende nach vorn verschiebt; geändert wird keine.
- REST/MCP: `kuendigungen` liefert `bestimmtMietende`.

### Geändert

- **Aufhebungsvertrag** (Vorlage 1.1): Eine stillschweigende Verlängerung ist ausgeschlossen (§ 545 BGB). Die übrigen Texte sind wortgleich; erzeugte Verträge bleiben, offene Entwürfe nehmen beim Erzeugen die neue Fassung.
- **Aufgabe „Nebenkosten für die Mietzeit abrechnen“:** Vorgeschlagen ist der letzte Tag der gesetzlichen Abrechnungsfrist (§ 556 Abs. 3 BGB), bei Abrechnung nach Kalenderjahr der 31.12. des Folgejahres (bisher 30.06.). Schon angelegte Aufgaben bleiben.
- **Schreiben „Bestätigung Ihrer Kündigung“** (Mustertext 1.1): Endet das Mietverhältnis wegen der Kündigung des Vermieters früher, nennt es beide Tage; der Dialog weist vorher darauf hin.
- Migration `nacharbeit5`: Der Teil-Index an `Kuendigung` gilt je Mietverhältnis und Seite (neuer Index, alter entfällt; keine Datenänderung).

## 0.2.84 – 24.12.2026

### Neu

- **Kündigung erfassen** am Mietverhältnis (Karte „Kündigung und Auszug“): wer, Art, Form, Zugang, Dokument. Bei ordentlicher Kündigung rechnet die App das Mietende mit Rechenweg und Vorschrift (dritter Werktag, § 573c und § 193 BGB; Verlängerung für den Vermieter; kürzere Frist des Mieters und Kündigungsausschluss laut Vertrag). Bestätigen setzt das Mietende, Zurücknehmen stellt das vorige wieder her. Ein Kündigungsschreiben erzeugt die App nicht.
- **Schreiben „Bestätigung Ihrer Kündigung“** (Mustertext 1.0) bei Kündigung durch den Mieter.
- **Aufgaben zum Auszug:** sieben Vorschläge mit Fälligkeit aus dem Mietende, einzeln abwählbar, nie doppelt.
- **Aufhebungsvertrag** (Vorlage 1.0) als Entwurf mit Vorschau, PDF und unterschriebenem Exemplar; das Mietende lässt sich übernehmen, sobald beide Seiten unterschrieben haben.
- **REST und MCP:** `kuendigungen` (erfassen, lesen, ändern) und `pruefe_kuendigungsfrist` bzw. `GET …/kuendigungsfrist`; bestätigen und zurücknehmen nur in der Web-Oberfläche.
- **Hauskosten:** Die Begründung einer Ausnahme lässt sich auch an einem schon abgerechneten Posten ändern (nicht löschen).

### Geändert

- **Mietvertrag kopieren:** Anschrift der Mietsache und Konto kommen neu aus der Einheit, alles Übrige bleibt.
- **Schlüssel „direkt“:** Ein Betrag unter 1,00 € für eine schon abgerechnete Einheit zählt wie Ausnehmen und braucht eine Begründung (bisher nur 0 €).
- **Mietende und Mietanpassung:** Mietstufen nach dem Mietende bleiben gespeichert, wirken aber nicht mehr (auch die „heutige Miete“ bleibt die zuletzt geltende). Ein offenes Mieterhöhungsverlangen erscheint bei feststehendem Mietende als Hinweis an beiden Stellen; zurückgezogen wird nichts von selbst.
- Datenschutzerklärung: Kündigung und Aufhebungsvertrag ergänzt (gemeinsam mit 0.2.83 jetzt Fassung 21).
- Migration `kuendigung` (rein ergänzend): `Kuendigung`, `Aufhebungsvertrag`, Felder an `Mietverhaeltnis`, `Aufgabe` und `Vertragsunterschrift`.

## 0.2.83 – 24.12.2026

### Neu

- **Mieterhöhung prüfen (§ 558 BGB):** Am Mietverhältnis nennt die App nach den eingetragenen Werten die höchstmögliche neue Kaltmiete aus Kappungsgrenze (20 oder 15 %) und ortsüblicher Vergleichsmiete, den frühesten Zugang, Zustimmungsfrist und Beginn der neuen Miete, mit Rechenweg und Vorschrift. Das Mieterhöhungsverlangen kommt als PDF mit Begründung (Mietspiegel, Mietdatenbank, Gutachten oder drei Vergleichswohnungen) und vorbereiteter Zustimmungserklärung. Die neue Miete gilt erst mit „Zustimmung erhalten“.
- **Indexmiete (§ 557b BGB):** neue Miete aus zwei Ständen des Verbraucherpreisindex mit Schreiben; nach dem Versand „Neue Miete übernehmen“. Die beschlossene, noch nicht verkündete Begrenzung über 3 % ist eingebaut, aber abgeschaltet, bis unter Einstellungen ein Datum steht.
- **Staffelmiete (§ 557a BGB):** alle vereinbarten Staffeln auf einmal als künftige Mietstufen erfassen, mit Warnung bei weniger als einem Jahr Abstand.
- **Kappungsgrenze und Vergleichsmiete:** dazu Verordnung, „gilt bis“ und Art der Begründung.
- **Erinnerungen** zum Ende der Zustimmungsfrist, zu einer noch nicht übernommenen Indexanpassung und vor der nächsten Staffel.
- REST/MCP (nur lesen): `mieterhoehungen`, `mietanpassung` am Mietverhältnis und „Mieterhöhung prüfen“ (`pruefe_mieterhoehung`), das nur rechnet.

### Geändert

- Mietstufen: neuer Grund „Vergleichsmiete“. Ändert sich die Vorauszahlung, ziehen schon eingetragene künftige Staffeln mit.
- Datenschutzerklärung: Mietanpassung und Mieterhöhungsverlangen ergänzt (Fassung 20).
- Migration `mieterhoehung` (rein ergänzend): Tabellen `Mietanpassung` und `Mieterhoehung`, Felder an `Wohnobjekt` und `Wohnung`, Grund `VERGLEICHSMIETE`.

## 0.2.82 – 24.12.2026

### Geändert (nur Entwicklung)

- **`npm test` läuft parallel:** gut 2 statt 9 Minuten. Jeder Arbeiter bekommt eine eigene Kopie der Test-Datenbank, die automatisch angelegt und gelöscht wird.
- **Browser-Durchlauf ohne Wackler:** Die Laufkennung kann keine Kurznamen wie „EG“ mehr enthalten, Überschriften werden genau gesucht, und der Durchlauf verlässt eine Seite erst, wenn laufende Antworten fertig sind.
- **Abfragen in Transaktionen** laufen an vier Stellen nacheinander statt gleichzeitig (Vorbereitung auf `pg` 9).
- Kommentare zum Kontoauszug nennen das Format richtig: Export aus Finanzblick.

## 0.2.81 – 24.12.2026

### Neu

- **Hauskosten nachtragen, Ausnahme mit Begründung:** Betrifft ein nachgetragener oder geänderter Posten eine schon abgerechnete Einheit nicht („Aufzug nur für OG und DG“), lässt sie sich mit einer Begründung (10 bis 300 Zeichen) ausnehmen. Die Begründung steht beim Posten und im Protokoll. REST/MCP: `ausnahmeBegruendung` je Posten.
- **Person oder Gesellschaft** am Eigentümer und beim Betreiber: bestimmt „ich“ oder „wir“ in Schreiben. Ohne Angabe gilt wie bisher die Erkennung am Namen; die Seite des Eigentümers zeigt, was die App annimmt. REST/MCP: `personenart` (nur lesen).
- **Hinweis beim Einlesen eines Kontoauszugs:** Passen automatisch gebuchte Vorauszahlungen nicht mehr zu einer versendeten Nebenkostenabrechnung (Grundlage „gezahlt“), nennt die Zusammenfassung des Imports die Abrechnung mit beiden Beträgen und Link; REST/MCP: `hinweise`.

### Geändert

- **0 € beim Schlüssel „direkt“** (oder kein Betrag) für eine schon abgerechnete Einheit zählt wie Ausnehmen und braucht dieselbe Begründung. Ebenso der Wechsel eines Postens von „nur Stellplätze“ auf einzelne Wohnungen.
- **Mietvertrag, Vorlage 1.2:** Neue Entwürfe nennen die Anschrift der Einheit (Hausnummer, Zusatz) und das Konto nach der Regel aller Schreiben (Einheit, Wohnobjekt, Vermieter); der Wortlaut ist unverändert. Ältere und kopierte Entwürfe behalten ihre Angaben und bekommen einen Hinweis, erzeugte Verträge ändern sich nicht.
- Datenschutzerklärung: Angabe „Person oder Gesellschaft“ ergänzt (Fassung 19).
- Migration `nacharbeit3` (rein ergänzend): `Eigentuemer.personenart`, `Vermieterangaben.personenart`, `Hauskostenposten.ausnahmeBegruendung`.

## 0.2.80 – 24.12.2026

### Neu

- **Schreiben zur Nebenkostenabrechnung neu aufgebaut** (Mustertext 2.0): kurze Rechnung im Anschreiben, Verwendungszweck, Kontaktzeile, Anlagen. Die Aufstellung nennt je Kostenart die Kosten des Hauses, die Verteilung mit Mengen und Einheit (m², m³, kWh), „Wohnung im Jahr“, „Ihre Mietzeit“ und den Anteil. Bei Teil-Mietzeit stehen Betreff, Kopfzeile, Titel und Verwendungszweck auf der Mietzeit; bei ganzer Mietzeit entfallen die doppelten Spalten.
- **Abrechnung des Messdienstes anhängen:** Im Dialog des Schreibens ein Dokument der Abrechnung (oder der Hausgeldabrechnung) und den Seitenbereich wählen, z. B. „1–8“. Verschlüsselte und beschädigte PDFs lehnt die App mit klarer Meldung ab.
- **Anrede je Mieter:** Herr, Frau, eigene Anredezeile oder keine Angabe (dann wie bisher „Guten Tag …“), mit Vorschau im Formular. Gilt für alle Schreiben; im Anschriftfeld steht „Herrn“ bzw. „Frau“.
- **Anschrift der Einheit:** eigene Hausnummer und Zusatz („Lindenallee 12, App. 3“ statt „Lindenallee 12 + 14“) in allen Schreiben.
- **Abweichendes Konto für Mietzahlungen** je Wohnobjekt und je Einheit (Reihenfolge: Einheit, Wohnobjekt, Eigentümer, Betreiber). Ändern nur Administratoren in der Web-Oberfläche. „Einrichten“ berücksichtigt die Reihenfolge.
- **REST und MCP:** Anrede, Anschrift der Einheit, `mengenEinheit` je Posten; nur lesen: `bankverbindung`, `versendetAm`, `ergebnisFaelligAm`, `einheitBetragCent`, `zeitEinheit`.

### Geändert

- **„ich“ statt „wir“**, wenn der Vermieter eine einzelne Person ist – in allen Schreiben an Mieter (Zahlungserinnerung und Mahnung 1.2, Kautionsabrechnung 1.2). Absender in einer Zeile, Ort vor dem Datum, Name am Ende einmal. Version und Stand des Mustertexts stehen nicht mehr auf dem Papier, sondern im Dialog und in den Angaben der PDF-Datei.
- **Verteilung mit Zählerständen:** Kamen die Stände eines Mieterwechsels erst nach dem Anlegen der Abrechnung dazu, blieb „Verteilung aktualisieren“ bei Tagen bzw. Gradtagen, weil der Ersatz als Wahl gespeichert war. Jetzt gelten die Zählerstände. Strom der Wohnung wird nach dem Stromzähler geteilt, Gerätekosten immer nach Tagen, Grundkosten der Heizung nach Gradtagen. Zähler mit verschiedenen Einheiten werden nicht mehr zusammengezählt.
- **Fälligkeit im Mietkonto** ist das Zahlungsziel des Schreibens (vorher fest 30 Tage nach dem Versand). An einer versendeten Abrechnung gilt die Fälligkeit des Mietkontos.
- Von Hand eingetragene Anteile (z. B. 65,4 von 245 m²) erscheinen in ihrer Menge; vorher zeigte die Aufstellung ein Hundertstel davon. Schlüssel und Anteile einer Hausgeldabrechnung bleiben beim Übernehmen erhalten.
- Datenschutzerklärung: Anrede und abweichende Bankverbindung ergänzt (Fassung 18).
- Migration `schreiben2` (rein ergänzend): `Mieter.anrede`, `anredeNachname`, `anredeFrei`; `Wohnung.anschriftStrasse`, `anschriftZusatz`; Tabelle `Bankverbindung`; `Abrechnungsposten.einheitBetragCent`, `mengenEinheit`, `zeitEinheit`.

## 0.2.79 – 24.12.2026

### Neu

- **Kaution ohne Schreiben erledigt:** Ist das Mietverhältnis beendet und das Guthaben nach einer Rückzahlung oder einem Einbehalt 0, steht die Kaution als „zurückgezahlt“ da; Hinweis, Verjährung und Erinnerung entfallen. Für nie erfasste oder bar zurückgegebene Kautionen gibt es **„Als erledigt markieren“** mit Datum und Begründung, jederzeit zurücknehmbar (REST `POST /api/v1/kautionen/{id}/erledigt`, MCP `setze_kaution_erledigt`).
- **Rückfrage beim Ändern der Mietzeit:** Betrifft ein neuer Beginn oder ein neues Ende den Zeitraum einer versendeten Nebenkostenabrechnung, verlangt die App eine Bestätigung (REST/MCP: `mietzeitBestaetigt`). Die Abrechnung merkt sich jetzt die Mietzeit beim Versand: Gezahlte Vorauszahlungen bleiben gebunden, auch wenn das Mietverhältnis nachträglich früher endet. Bei früher versendeten Abrechnungen ist sie unbekannt; dort gilt weiter die heutige.
- **Hinweis bei abweichenden Vorauszahlungen:** Wird nach dem Versand eine Vorauszahlung nachgetragen oder zugeordnet, nennen die Rückmeldung (auch im Kontoabgleich) und die Abrechnung beide Beträge und den Weg.
- **Überleitung im Steuer-Report:** Was zwischen Jahresmappe und Report liegt, steht aufklappbar auf der Seite, bisher nur im PDF für den Steuerberater.

### Geändert

- **Kilometersatz am Jahreswechsel:** Ohne eigenen Satz für ein Jahr rechnet „Anfahrt erfassen“ mit dem letzten bekannten und weist darauf hin („Satz aus 2026 übernommen – bitte prüfen“), statt abzulehnen. Einstellungen › Steuer zeigt, bis wann Sätze hinterlegt sind.
- **Hauskosten nachtragen:** Eine schon abgerechnete Einheit bleibt an neuen und geänderten Posten beteiligt; sie ist fest angekreuzt, REST und MCP lehnen das Ausnehmen ab. Ihr Anteil bleibt beim Vermieter.
- **Möbel in vermieteten Wohnungen:** erster Vorschlag 10 Jahre (AfA-Tabelle Gastgewerbe, „Möbel, übrige“); 13 Jahre wie bei Büromöbeln bleibt wählbar.
- **Ortswahl in Filtern wirkt sofort**, in allen Listen wie in der Jahresmappe. Bei ungespeicherten Eingaben im Detailfeld fragt die App vorher.
- Lange Rückmeldungen bleiben länger stehen.
- Eine ergänzende Migration (`kaution2`), keine neuen Abhängigkeiten.

## 0.2.78 – 24.12.2026

### Neu

- **Ortsauswahl im App-Design** statt des nativen Menüs: Einheiten stehen eingerückt mit Kurznamen („WE 2514“) unter ihrem Wohnobjekt, das selbst wählbar ist; Suche ab acht Einträgen. Am Handy ein Blatt von unten, am Rechner ein Aufklappfeld, ganz mit der Tastatur bedienbar. Gilt in Jahresmappe (die Wahl wirkt sofort, ohne Neuladen; andere Filter bleiben), Buchungen, Darlehen, Grundsteuer, Aufgaben, Verträgen, Abrechnungen, Dokumenten, Eingang, Postfach, Suche, Kontoabgleich, Einheiten und Mietern.
- **„Anlegen und weiterer Eintrag“** beim Anlegen im Detailfeld (Buchung, Aufgabe, Vertrag, Darlehen, Grundsteuer, Kautionsbewegung, Kontakt, Zähler, Zählerstand, Dokument, Hauskosten- und Abrechnungsposten, Anfahrt, bewegliches Wirtschaftsgut): Das Feld bleibt offen, der neue Eintrag ist markiert. Stehen bleibt nur, was sich wiederholt (Buchung: Ort, Datum, Art), nie Betrag oder Beleg.

### Geändert

- **Tabellen am Handy sind Karten:** Nichts wird mehr abgeschnitten oder scrollt waagerecht (zuerst Grundsteuer; auch Buchungen, Aufgaben, Mieter, Verträge, Darlehen, Richtwerte und weitere). Bearbeiten und Löschen liegen hinter drei Punkten; Gesperrtes bleibt mit Schloss und Erklärung.
- **Listen neben dem Detailfeld** (Fenster von 1280 bis 1536 px) zeigen nur die wichtigsten Spalten, der Rest steht unter dem Titel; Filterleisten klappen ein. Bei langen Orten wird der Name des Wohnobjekts gekürzt, die Einheit bleibt lesbar.
- **„steuerrelevant“** ist überall gefüllt in Petrol, „nicht steuerrelevant“ grau.
- **Eigentümer einer Einheit:** Das Kennzeichen „geerbt“ entfällt (der Hinweis „Vom Wohnobjekt übernommen.“ steht schon darüber); eigene Anteile tragen „abweichend“. In Texten heißt es „vom Objekt“. Feldnamen in REST und MCP bleiben.
- **„Abbrechen“ verwirft sofort**, im Detailfeld und auf Formularseiten. Die Rückfrage kommt weiter bei anderem Eintrag, Link, „Zurück“, Kreuz, Escape, Reiterwechsel und beim Neuladen.
- Nach „Dokument hochladen“ und „Kautionsbewegung erfassen“ ist der neue Eintrag markiert. Ein Link auf einen Eintrag, den die Ansicht nicht zeigt, meldet das sofort statt nach vier Sekunden.
- Keine Migration, keine neuen Abhängigkeiten.

## 0.2.77 – 24.12.2026

### Neu

- **Bewegliche Wirtschaftsgüter abschreiben** (Wunsch des Eigentümers): Möbel, Einbauküche oder Geräte bekommen an der Einheit (Reiter „Geld“) oder am Objekt eine eigene Abschreibung mit Kaufpreis, Datum und Nutzungsdauer in Jahren. Die App rechnet gleiche Jahresbeträge ab dem Monat der Anschaffung, im letzten Jahr den Rest. Beispiel: 2.000 € über 10 Jahre ab Oktober 2023 → 2023: 50 €, 2024 bis 2032: je 200 €, 2033: 150 €. Im Steuer-Report steht das in einer eigenen Rubrik, getrennt vom Gebäude. „Abgegangen am“ beendet die Abschreibung; ein Restwert steht unter „Bitte prüfen“ und wird nicht abgesetzt. Vorschläge für die Nutzungsdauer kommen aus den amtlichen AfA-Tabellen; bis 800 € netto weist das Formular auf den Sofortabzug hin.
- **Anfahrt erfassen** (Wunsch des Eigentümers): Knopf direkt an der Einheit, mit Tag, Strecke und Grund. Die Entfernung ist am Objekt hinterlegt (neues Feld), der Betrag ergibt sich aus Strecke und Kilometersatz des Jahres (Vorgabe 0,30 € je gefahrenem Kilometer, einstellbar unter Einstellungen › Steuer). Gespeichert wird eine normale Buchung der Kategorie Fahrtkosten; gilt die Fahrt für mehrere Einheiten desselben Objekts, wird der Betrag aufgeteilt.
- **PDF für den Steuerberater:** Der Steuer-Report erzeugt je Jahr ein Dokument mit einer Summe: Deckblatt, Gliederung je Einheit, Abschreibungen, „Bitte prüfen“, Buchungen je Rubrik mit Beleg-Kennung. Eine Überleitung erklärt in Zahlen, warum die Jahresmappe (volle Belegbeträge) andere Summen nennt. Für alle Objekte oder ein einzelnes, auch je Eigentümer; als PDF, als ZIP zusammen mit den Belegen oder als Dokument am Objekt. Nur in der Web-Oberfläche.
- **REST und MCP:** `abschreibungen` mit `art` (`GEBAEUDE`, `BEWEGLICH`), `nutzungsdauerJahre` und `dokumentId`; `wohnobjekte` mit `entfernungKm`; Anfahrt über `POST /api/v1/wohnungen/{id}/anfahrt` bzw. `erfasse_anfahrt`.

### Geändert

- Gebäude-Abschreibungen können ebenfalls einen Beleg tragen; die Rückfrage beim Löschen eines Dokuments nennt Abschreibungen mit.
- Migration `steuer2` (rein ergänzend): `Abschreibung.art`, `nutzungsdauerJahre`, `dokumentId`; `Wohnobjekt.entfernungZehntelKm`; Tabelle `KilometersatzAnpassung`. Bestehende Reihen sind Gebäude.

## 0.2.76 – 24.12.2026

### Geändert

- **Keine großen Popups mehr** (Richtlinie des Eigentümers): Einträge wie Buchung, Aufgabe, Vertrag, Kontakt, Darlehen, Grundsteuer, Abschreibung, Zähler, Mietstufe, Eigentümer oder Dokument (auch Hochladen und Fotos im Eingang zusammenfügen) öffnen im **Detailfeld** rechts neben der Seite. Die Liste bleibt bedienbar, der gewählte Eintrag ist markiert. Am Handy und in schmalen Fenstern füllt das Formular den Bildschirm, oben steht „Zurück“.
- **Große Formulare haben eine eigene Seite** mit Abschnitten und festen Knöpfen: Mietverhältnis, Wohnobjekt, Haus, Einheit, Abrechnung, Kaufkandidat, Kaution abrechnen, Exposé-Angaben, Umsatz aufteilen, Person einladen, KI-Vorschlag übernehmen. Kurze Fragen, Formulare bis fünf Felder und das Löschen bleiben Popups; sie sind nie höher als der Bildschirm.
- **Adresse:** Offene Formulare stehen in der Adresse (`?formular=…` bzw. eigene Seite). Neu laden zeigt dasselbe, „Zurück“ im Browser schließt, Filter bleiben erhalten.
- **Ungespeicherte Eingaben:** Wer ein Detailfeld oder eine Formularseite mit geänderten Feldern verlässt (anderer Eintrag, Link, Zurück, Schließen, Abbrechen), wird gefragt „Änderungen verwerfen?“; beim Neuladen fragt der Browser.
- Vorschau des Mietvertrags steht neben dem Formular statt darüber.
- Alle Formulare mit ihrer Stufe: `docs/dialoge.md`; ein Test verlangt den Eintrag für jede neue Datei mit einem Formular. Felder, Prüfungen und Rechte unverändert, keine Migration.

### Behoben

- Ein Popup, das direkt nach dem Schließen wieder aufging, konnte sich sofort wieder schließen (verspätetes Ereignis des Browsers).

## 0.2.75 – 24.12.2026

### Neu

- **Mehrere Fotos werden ein PDF** (Entscheidung des Eigentümers): Wer für ein Dokument mehrere Fotos wählt oder am Handy nacheinander aufnimmt, bekommt ein PDF mit einer A4-Seite je Foto. Gilt beim Hochladen an Objekt, Einheit, Mietverhältnis und Abrechnung, beim unterschriebenen Exemplar samt Nachträgen und Anlagen, beim Beleg der Buchung und bei „Aus Exposé anlegen“. Das Feld zeigt die Seiten mit kleiner Vorschau; Reihenfolge ändern, Seiten hinzufügen und entfernen geht mit Knöpfen, auch per Tastatur. Ein einzelnes Foto bleibt ein Bild. Höchstens 30 Fotos, zusammen 25 MB; der Browser verkleinert sie vor dem Hochladen. Fotos und PDFs gemischt werden mit Hinweis abgelehnt.
- **Eingang:** „Dateien in den Eingang legen“ bietet bei mehreren Fotos „Als ein Dokument (PDF) ablegen“ an. Einzeln geteilte Fotos lassen sich im Eingang mit „Fotos zu einem PDF zusammenfügen“ nachträglich verbinden; gerade gemeinsam geteilte sind schon in der richtigen Reihenfolge vorgewählt.
- **REST:** `POST /api/v1/dokumente` und `POST /api/v1/eingang` nehmen das Feld `datei` mehrfach an, wenn alle Dateien Fotos sind.
- Standort und Gerät aus den Fotos kommen nicht ins PDF. Die Texterkennung liest die PDFs wie gescannte.

### Behoben

- **Teilen über 26 MB:** Zusammen mehr als 26 MB große Dateien (z. B. zehn Handyfotos) wurden beim Teilen und beim Ablegen in den Eingang als „unvollständig oder unlesbar“ abgelehnt, obwohl 60 MB erlaubt sind. Next.js schnitt die Anfrage im Proxy ab; das Teilen-Ziel läuft jetzt nicht mehr durch den Proxy.
- Keine Migration, keine neuen Abhängigkeiten.

## 0.2.74 – 23.12.2026

### Geändert

- **Hauskosten: neue Posten nach dem Versand erlaubt** (Entscheidung des Eigentümers): Ist die Abrechnung eines Mieters versendet oder erledigt, sind nur noch die darin abgerechneten Posten fest (Ändern, Entfernen), dazu Jahr, Zeitraum und das Löschen der ganzen Hauskosten. Neue Posten (von Hand oder aus Buchungen) lassen sich ergänzen, noch nicht abgerechnete ändern und entfernen. Sie gehen in die noch nicht versendeten Abrechnungen ein; die versendete bleibt unverändert. Verteilt wird weiter über alle beteiligten Einheiten: Der Anteil des schon abgerechneten Mieters bleibt beim Vermieter (Beispiel: Winterdienst 100,00 € bei zwei gleich großen Wohnungen, eine schon abgerechnet → der andere Mieter trägt 50,00 €, der Vermieter 50,00 €). Die Seite weist darauf hin. REST und MCP (`update_hauskosten`) folgen derselben Regel; Posten tragen dort `fest` (nur lesen).

### Neu

- **Erfasste Grundsteuer in versendeter Abrechnung ist fest** (Entscheidung des Eigentümers): Steckt die Jahres-Grundsteuer einer Einheit als Posten in einer versendeten oder erledigten Nebenkostenabrechnung, lassen sich Jahr und Betrag nicht ändern und der Eintrag nicht löschen; Aktenzeichen und Notiz bleiben frei. In der Liste steht ein Schloss mit Grund und Weg, im Dialog sind die festen Felder ausgegraut. Gilt für Web, REST und MCP (`update_grundsteuer`, `422`). Beim Löschen einer Grundsteuer, die nur in einem Entwurf steckt, erhöht sich dessen Version (kein stiller Versand mit dem Stand davor).
- Keine Migration.

## 0.2.73 – 23.12.2026

### Neu

- **Buchungen an Objekt und Einheit gekürzt** (Entscheidung des Eigentümers: „Erste Buchungen anzeigen, Rest nach Ausklappen“): Es stehen die acht neuesten da, „Weitere … anzeigen“ klappt den Rest an Ort und Stelle auf; daneben „Alle … unter Buchungen“. Zahl und Summen gelten für alle Buchungen, gedruckt wird alles. Unter „Buchungen“ unverändert.

### Geändert

- **Objektseite:** Steht rechts viel (Einheiten, Buchungen und Darlehen am Objekt), stehen Vergleichsmiete, Energieausweis und Kontakte links unter Stammdaten, Eigentümer und „Wer sieht“; bei wenig Inhalt bleiben sie als Reihe darunter. Am Handy unverändert. Der Server entscheidet aus der Zahl der Einträge (`src/lib/objekt-aufteilung.ts`), nichts springt beim Laden.
- **Buchungsliste:** In breiten Tabellen (ab 80 rem) haben Beschreibung, Mieter, Beleg und Steuer (steuerrelevant, § 35a, verteilt) eigene Spalten; der Ort bricht nicht mehr um. Gilt unter „Buchungen“, an Einheit und Objekt.
- **Steuer-Report:** „Bitte prüfen“ mit den Erläuterungen und die Zusammenfassung stehen auf breiten Monitoren nebeneinander; die Buchungen zeigen Beschreibung und Beleg als Spalten. Grundsteuer-Liste mit Höchstbreite.
- **Einrichten:** nicht mehr Spalten, als sich gut füllen lassen (`src/lib/ausgewogene-spalten.ts`). **Kaufrechner:** auf sehr breiten Fenstern (ab 3200 px) Eingaben ein Drittel, Ergebnis zwei Drittel.
- **Mieterbereich:** Mietvertrag, Vermieter und Wohnung bzw. die Karten unter „Konto“ stehen in einer Reihe; Höchstbreite 72 statt 64 rem.
- **Geführte Nebenkostenabrechnung:** Jeder Schritt ist so breit wie sein Inhalt: Kosten mit Beträgen in Spalten, Verteilung mit dem Rechenweg neben dem Posten, Ergebnis in bis zu drei Karten. Die Knöpfe eines Schritts stehen immer oben links unter der Schrittleiste.
- **Meldungen** (Fristen, Hinweise, Sperren) sind überall höchstens so breit, wie ihr Text lesbar ist (44 rem). Leere Listen, Tabellen mit wenigen Spalten (Eigentümer, Hausverwaltungen, Grundsteuer) und Karten mit Text links und Knopf rechts (offene Nebenkostenabrechnungen, Vorschläge der KI, „Bitte prüfen“) haben eine Höchstbreite.
- **Was steht an:** Gruppen untereinander, die Hinweise darin in Spalten. **Übersicht:** nur so viele Spalten, wie sich gut füllen lassen. **Jahresmappe:** auf sehr breiten Monitoren eine Zeile je Eintrag.

## 0.2.72 – 23.12.2026

### Neu

- **Versendete Nebenkostenabrechnung ist fest** (Entscheidung des Eigentümers): Im Status „versendet“ oder „erledigt“ lassen sich Posten, Beträge, Zeitraum, Grundlage, Vorauszahlungen, CO2-Angaben und Mietverhältnis nicht mehr ändern und die Abrechnung nicht löschen; ebenso die Hauskosten, aus denen einer ihrer Posten stammt (Kopf außer der Notiz, Posten, Übernahme aus Buchungen, Löschen). Damit ist der Umweg um die Sperre gebundener Buchungen geschlossen. Frei bleiben Status, Notiz (eigener Knopf), Versanddatum und Fälligkeit, Dokumente und ihre Freigabe, die neue Vorauszahlung als Mietstufe. Gilt auf allen Wegen: Web, geführter Weg, Grundsteuer übernehmen, KI-Vorschlag, REST `PATCH` und MCP `update_abrechnung`/`update_hauskosten` (`422` mit Feldern, Grund und Weg). Regeln in `src/lib/abrechnung-sperre.ts`, Datenbank-Seite in `src/server/dienste/abrechnung-fest.ts`. Hausgeld-Abrechnungen bleiben in jedem Status änderbar; löschen lassen sie sich nicht, solange sie Grundlage einer versendeten Nebenkostenabrechnung sind.
- **Oberfläche:** Hinweis oben mit dem Weg, gesperrte Knöpfe tragen ein Schloss und erklären sich (`GesperrtKnopf`, ersetzt `LoeschenGesperrt`). Im Dialog einer gesperrten Buchung sind Art, Kategorie, Betrag, Datum, Mietverhältnis und „steuerrelevant“ von Anfang an ausgegraut.
- **Rückfrage beim Löschen einer Buchung** nennt Posten von Abrechnungen im Entwurf (bzw. „erhalten“) und von Hauskosten, die ihre Herkunft verlieren (gebündelt je Seite).
- **Verteilung (§ 82b EStDV) nur mit Bestätigung ändern**, wenn das Jahr der Zahlung abgelaufen ist: aufheben, andere Zahl der Jahre, Rest ansetzen oder zurücknehmen (Haken im Dialog; REST/MCP `verteilungBestaetigt`, sonst `422`). Im laufenden Jahr und beim erstmaligen Verteilen ohne Rückfrage.

### Geändert

- **Zurück auf Entwurf** entfernt neben dem Versanddatum auch die eingetragene Fälligkeit (sie konnte sonst nach dem erneuten Versand vor diesem liegen).
- **Gleichzeitigkeit:** Löschen, Ändern und Zurücknehmen von Buchungen sperren in ihrer Transaktion erst die betroffenen Abrechnungen (`FOR UPDATE`) und prüfen dann; ein gleichzeitiger Versand wartet. Verliert eine Abrechnung im Entwurf dabei eine Buchung, steigt ihre Version: Wer sie mit dem Stand davor versendet, bekommt „inzwischen geändert“.
- **Angesetzten Rest zurücknehmen:** Haken „Rest der Verteilung in … angesetzt“ im Buchungsdialog – die App verwies bisher auf den Steuer-Report, wo es das nicht gab; „nicht verteilen“ scheiterte an einem angesetzten Rest.
- Keine Migration.

## 0.2.71 – 23.12.2026

### Geändert

- **Breite Monitore werden genutzt** (Richtlinie des Eigentümers): Übersichten, Listen und Detailseiten nehmen das ganze Fenster ein, der Rand wächst mit; die feste Obergrenze von 1152 px entfällt. Formulare, Einstellungen, Hilfe, Suche und E-Mail-Text bleiben in lesbarer Breite. Reiterleiste und Seitenkopf stehen auf jeder Seite an derselben linken Kante, der Inhalt ist nicht mehr mittig.
- **Mietverhältnis:** links Vertrag, Miete, Mieter, Kontakte, Übergaben und Kaution, rechts Mietkonto und Listen; das Mietkonto zeigt ab mittlerer Breite eine Zeile statt einer Karte je Monat, auf breiten Monitoren stehen Saldo und Zahlungen daneben. Am Handy bleibt die Reihenfolge.
- **Spalten nach Platz:** Übersicht, Wohnobjekt, Einheit, Abrechnung, Kaufrechner, Zustand, „Was steht an“, „Einrichten“, Steuer-Report und Hauskosten legen ihre Karten in so viele Spalten, wie hineinpassen, möglichst gleich lang.
- **Tabellen zeigen mehr:** In breiten Tabellen kommen Spalten dazu, die bisher fehlten oder klein unter dem Titel standen: Einheiten (Art, Nutzung), Mieter (Kontakt, Vorauszahlung, Warmmiete), Abrechnungen (Mieter, Zeitraum, Vorauszahlungen), Aufgaben (Ort, Kategorie, Zuständig), Verträge (Art, Anbieter, Ort), Darlehen (Betrag, Zinssatz, Rate, Laufzeit), Eigentümer und Hausverwaltungen (Anschrift). Die Jahresmappe zeigt Kennzeichen und Verweise neben dem Titel. Welche Spalten erscheinen, richtet sich nach der Breite der Tabelle, nicht nach der des Fensters.
- Beschreibungen, Notizen und Hinweise haben auch auf breiten Seiten eine Höchstbreite (etwa 90 Zeichen).

### Behoben

- Seite eines Eigentümers ließ sich am Handy waagerecht verschieben (lange E-Mail-Adresse).

## 0.2.70 – 23.12.2026

### Neu

- **Gebundene Buchungen gesperrt** (Entscheidung des Eigentümers: „sperren mit Erklärung“): Eine Buchung in einer versendeten bzw. erledigten Nebenkostenabrechnung (Posten mit Herkunft aus ihr, über einen Hauskosten-Posten, oder Vorauszahlung der Mietzeit bei Grundlage „tatsächlich gezahlt“) oder mit steuerlicher Verteilung, deren erstes Jahr abgelaufen ist, lässt sich weder löschen noch im Kontoabgleich zurücknehmen (auch nicht mit Bestätigung); Art, Kategorie, Betrag, Datum, Mietverhältnis und „steuerrelevant“ bleiben fest (`422`, auch über REST `PATCH /api/v1/buchungen/{id}` und MCP `update_buchung`). Die Meldung nennt Grund und Weg („erst die Abrechnung auf „Entwurf“ zurücksetzen“ bzw. „erst die Verteilung aufheben“). Beschreibung, Beleg, § 35a und die Verteilung selbst bleiben änderbar. Nicht gebunden: Entwurf/„erhalten“, Hausgeld-Abrechnungen, Vorauszahlungen bei Soll oder eigenem Betrag, Zahlungen einer Nachzahlung. Regeln als reine Funktionen mit Datenbank-Bedingung in `src/lib/buchung-sperre.ts`, gebündelt geladen in `src/server/dienste/buchung-sperre.ts` (drei Abfragen je Seite).
- **Buchungsliste:** Bei gesperrten Buchungen steht statt „Löschen“ ein Schloss; es erklärt den Grund im Tooltip und in einem Dialog (mit Verweis auf die Abrechnung).
- **Zurücknehmen-Dialog:** gesperrte Buchungen stehen mit Grund und Weg da, der Knopf ist nicht bedienbar; REST `nurPruefen` nennt `gesperrt` (gesamt und je Buchung). Übrige Rückfragen (geändert, Beleg, Abrechnung im Entwurf, Hauskosten, Kautions-Einbehalt, Verteilung im laufenden Jahr) bleiben „nur mit Bestätigung“.

### Geändert

- **Jahresbetrag-Schutz auch bei einzelnen Grundsteuer-Umsätzen** (`vorhanden.ts` Regel 3, `pruefeSchonGebucht`): Ein nicht aufgeteilter Grundsteuer-Umsatz an einer Einheit mit erfasster Jahres-Grundsteuer des Umsatzjahres vergleicht wie die Aufteilungs-Zeilen mit der Viertelrate (Befund erst ab 75 % des Jahresbetrags). Beispiel: Jahresbetrag 186,40 €, Quartalsrate von Hand 46,60 €, Umsatz 15,22 € → kein Befund; Jahresbuchung 186,40 € → Befund. Ohne erfasste Jahres-Grundsteuer und für andere Kategorien unverändert.
- Keine Migration.

## 0.2.69 – 23.12.2026

### Geändert

- Wohnobjekt-Seite neu aufgeteilt: links nur noch Stammdaten, Eigentümer und „Wer sieht dieses Objekt“ neben den Einheiten; Vergleichsmiete, Energieausweis und Kontakte stehen als Reihe über die volle Breite darunter (vorher eine lange linke Spalte neben einer kurzen rechten).
- Nebenkostenabrechnung für einen Stellplatz: „Fläche der Mietsache“ statt „Wohnfläche der Mietsache“.
- **Keine nachträgliche Mitteilung für schon Gesehenes** (Entscheidung des Eigentümers „Keine Mitteilung mehr“): Hinweise, die beim Aufruf von „Was steht an“ bzw. der Glocke (Merker „Hinweise neu bestimmen“) oder mit „Jetzt prüfen“ entstehen, gelten als zugestellt (`gesendetAm` beim Anlegen, auch für „ausgeglichen“ und die Wochenübersicht); der nächste Lauf des Workers schickt dafür keine Mitteilung mehr aufs Gerät. Eine Stelle: `gleicheAb` mit `ohneVersand` (`src/server/erinnerungen/abgleich.ts`). Was im Worker entsteht, geht wie bisher hinaus – auch eine spätere, dringendere Stufe (Nebenkostenfrist 90 → 30 → 7 Tage ist je Stufe ein neuer Hinweis). Keine Migration.
- **Nebenkostenabrechnung je Art der Einheit:** Die Aufstellung nennt die Mietsache nach ihrer Art – „Wohnfläche Ihres Hauses“, „Miteigentumsanteil des Hauses“, „Anteil des Stellplatzes laut Jahresabrechnung“, „CO2-Kosten Ihres Hauses“; beim Stellplatz „Wohnfläche der Mietsache“. Für Wohnungen bleibt der Wortlaut gleich. Eine Stelle für das Wort je Art und Fall: `mietsacheWort` (`src/lib/nutzung.ts`), genutzt auch von `mietsacheText` (Zahlungserinnerung, Mahnung, Kaution) und dem Schreiben zur Nebenkostenabrechnung (beide doppelten Tabellen entfallen). Mustertext der Nebenkostenabrechnung 1.2 (Fußzeile). Erinnerung, Mahnung, Kaution, Übergabe und Exposé nannten die Art schon richtig (unverändert, Vorlagen-Versionen bleiben); der Mietvertrag bleibt unverändert.
- **Dateinamen der Jahresmappe:** Exporte heißen `Jahresmappe_2025_steuerlich_….zip` bzw. `.pdf` statt `Belege_2025_…`; Adresse `/belege`, Feld- und Werkzeugnamen bleiben.
- **Datenschutz und Impressum:** „Einheit“ bzw. „Ihre Mietsache“/„die gemietete Einheit“ statt „Wohnung“, wo der Oberbegriff gemeint ist (Datenschutz: vier Stellen, Impressum: „Verwaltung von Einheiten (Wohnungen, Häuser, Stellplätze) und Mietverhältnissen“); inhaltlich unverändert. Rechtstexte Fassung 16.

## 0.2.68 – 23.12.2026

### Neu

- **Unterschriebenes Exemplar am erzeugten Mietvertrag** (Entscheidung des Eigentümers „Ja, mit Zustand Unterschrieben“): Auf der Vertragsseite und in der Liste am Mietverhältnis „Unterschriebenes Exemplar anhängen“ – Datei hochladen bzw. am Handy fotografieren (eine Datei je Dokument) oder ein abgelegtes Dokument des Mietverhältnisses bzw. der Einheit wählen (Kategorie Mietvertrag zuerst; das erzeugte PDF und schon verknüpfte Dokumente nicht). Datum der Unterschrift (Pflicht, nicht in der Zukunft; bewusst keine Untergrenze, nur ein Hinweis, wenn es vor dem Erzeugen liegt), Unterzeichner (Vermieter, Mieter, beide vorbelegt, mindestens eine Seite), Notiz. Zustand gerechnet, nie gespeichert (`src/lib/mietvertrag/unterschrift.ts`): „unterschrieben“ (beide Seiten mit Dokument), „teilweise unterschrieben“ (eine Seite), sonst „erzeugt“; wird das Dokument gelöscht, fällt der Vertrag sichtbar zurück. Das erzeugte PDF heißt „Fassung ohne Unterschrift“. Ändern, Lösen (Dokument bleibt). Kopieren eines unterschriebenen Vertrags warnt; Erzeugen eines neuen Vertrags an einem Mietverhältnis mit unterschriebenem Vertrag verlangt eine ausdrückliche Bestätigung (auch im Dienst).
- **Nachträge und Anlagen** je Vertrag (Art, Bezeichnung, Datum, Unterzeichner, „gilt ab“), nach Datum; Hinweis „Miete geändert? Mietstufe anpassen“ – der Nachtrag ändert nichts von selbst.
- **Extern erstellte Verträge:** Ein Dokument am Mietverhältnis bzw. an der Einheit lässt sich als geltenden, unterschriebenen Vertrag kennzeichnen (dieselbe Datenstruktur, ohne erzeugten Vertrag, je Mietverhältnis einer); am Mietverhältnis steht „Geltender Vertrag: unterschrieben am … von …“.
- **Erinnerung „Mietvertrag noch nicht unterschrieben“** unter „Was steht an“ (neuer Schalter in den Einstellungen, Push über den vorhandenen Weg mit neutralem Text) und auf „Einrichten“ (empfohlen): 14 Tage nach dem Erzeugen, solange nicht vollständig unterschrieben; nicht für beendete Mietverhältnisse, nicht abgeschaltet („wird nicht unterschrieben / anderer Vertrag gilt“), nicht bei gekennzeichnetem externem Vertrag. Liegt ein später abgelegtes Dokument „Mietvertrag“ am Mietverhältnis, kommt der mildere Hinweis „Unterschriebenes Exemplar verknüpfen?“ mit diesem Dokument als Vorschlag.
- **Für Mieter freigeben** über denselben Schalter wie am Dokument, nur in der Web-Oberfläche, nie von selbst; im Mieterbereich als „Mietvertrag (unterschrieben)“ bzw. mit Art und Datum, das erzeugte PDF als „Fassung ohne Unterschrift“.
- REST `/api/v1/vertragsdokumente` und MCP `liste_vertragsdokumente`, `get_vertragsdokument`, `create_vertragsdokument`, `update_vertragsdokument` (nur Verknüpfen schon hochgeladener Dokumente, keine Freigabe); `get_mietverhaeltnis` liefert `mietvertrag` (Zustand je Vertrag, geltender Vertrag, Erinnerung).
- Migration `vertrag` (rein ergänzend): Enum `VertragsdokumentArt`, Tabelle `Vertragsunterschrift` (Teil-Indizes: ein Exemplar je Vertrag bzw. ein externer Vertrag je Mietverhältnis; CHECK mindestens eine Seite, Bezeichnung außer beim Vertrag), Spalte `Mietvertragsentwurf.unterschriftErinnerungAus`.

## 0.2.67 – 23.12.2026

### Neu

- **Kontoabgleich: Zurücknehmen für alle bestätigten Umsätze** (Entscheidung des Eigentümers; nur in der Web-Oberfläche ab Bearbeiter, über REST nur das Vorab-Prüfen): nicht mehr nur automatisch Gebuchtes, sondern auch von Hand bestätigte, verknüpfte, aufgeteilte und „nur Restschuld nachgeführt“-Umsätze. Gelöscht werden nur Buchungen, die der Umsatz angelegt hat (Status GEBUCHT bzw. Aufteilungszeile ohne „verknüpft“); vorher vorhandene, nur verknüpfte bleiben und sind wieder frei. Kaution: die Bewegung wird gelöscht; Mietkonto rechnet neu. Darlehen: Restschuld zurück auf den Stand davor, wenn dieser Umsatz sie gesetzt hat und sie unverändert ist (der vorherige Stand wird ab jetzt am erledigten Umsatz vermerkt), sonst „Restschuld bitte prüfen“. Geänderte Buchungen (Version, Beleg, Abrechnung, Hauskosten, Steuer-Verteilung, Kautions-Einbehalt) nur mit ausdrücklicher Bestätigung, die Rückfrage nennt sie. Eine beim Bestätigen neu gemerkte Zuordnung lässt sich mit löschen. Danach liegt der Umsatz offen in der Prüfliste und wird neu bewertet („schon gebucht?“ mit dem bisherigen Vorschlag). Rechte wie Bestätigen (ab Bearbeiter, auch per Schreib-Key) – bisher nur Web-Sitzung. Dienst `src/server/dienste/kontoabgleich-zuruecknehmen.ts`; Import-Seite listet alle erledigten Umsätze; REST `POST /api/v1/kontoumsaetze/{id}/zuruecknehmen` (mit `nurPruefen`), `get_kontoimport`/REST nennen `erledigt`. Kein MCP-Werkzeug (das bisherige Zurücknehmen gab es dort nicht).
- **Gemeinsame Grundsteuer-Lastschrift von selbst erkennen** (nur Vorschlag, nie sofort): Ein Ausgang ohne gemerkte Zuordnung, dessen Betrag den Raten (Viertel, offener Rest bzw. Jahresbetrag) genau einer Teilmenge von mindestens zwei Einheiten desselben Wohnobjekts oder derselben Eigentümer entspricht, kommt mit fertiger Aufteilung in die Prüfliste („Betrag entspricht den Raten von WE 2 und WE 3“); „Aufteilung merken“ wird angeboten. Gesucht je Wohnobjekt bzw. Eigentümer-Gruppe mit höchstens 12 Einheiten (größere Gruppen: kein Versuch); ohne Anhaltspunkt (Grundsteuer, Gemeinde, Stadt, Kasse, Aktenzeichen) nur bei Betrag auf den Cent; mehrere passende Kombinationen → Hinweis „mehrere Aufteilungen möglich“. Regeln: `src/lib/kontoabgleich/gemeinsam.ts`.

### Geändert

- **Jahresbetrag-Schutz bei aufgeteilten Grundsteuer-Zeilen entschärft** (`vorhanden.ts` Regel 3): Für eine Zeile an einer Einheit mit erfasster Jahres-Grundsteuer gilt die Viertelrate als Maßstab – Befund erst ab 75 % des Jahresbetrags (Beispiel: Quartalsrate 46,60 € neben Zeile 15,22 € kein Befund; Jahresbuchung 186,40 € weiter Befund). Sonst unverändert.
- Keine Migration (die Unterscheidung „angelegt/verknüpft“ ergibt sich aus Status und Aufteilungszeilen; Restschuld-Vermerk und gemerkte Zuordnung stehen im gekürzten Vorschlag).

## 0.2.66 – 23.12.2026

### Geändert

- **„Was steht an“ nach neuer Zuordnung sofort:** Ordnet ein Administrator einer Person Eigentümer oder Freigaben zu (Seite „Zugriff“, Einladen mit Zuordnung), entzieht sie oder ändert ihre Rolle, setzt dieselbe Transaktion einen Merker an der Person (`User.hinweiseVorgemerktAm`, Migration `nachzug`, eine ergänzende Spalte; neue Konten tragen ihn von Anfang an, bestehende einmalig). Beim nächsten Seitenaufruf bestimmen Glocke und „Was steht an“ ihre Hinweise einmal mit dem Lauf des Workers für diese Person (ohne Mitteilung ans Gerät) und löschen den Merker. Ohne Merker kein Abgleich beim Aufruf – auch nicht mehr bei jeder Ansicht für Personen ohne Hinweis (Schwäche aus „einstieg2“). Der Merker kommt aus der Abfrage der Sitzung, ohne Merker braucht die Glocke keine zusätzliche Abfrage. Hinweise zu entzogenen Objekten fehlten in der Liste schon bisher (Sicht beim Lesen); jetzt stimmt auch der Zähler der Glocke sofort.
- **„Einheit“ statt „Wohnung“** auch im Übergabeprotokoll (PDF: „Einheit“, „Keine Zähler in dieser Einheit.“), in der Hilfe, in Meldungen (Grundsteuer, Abrechnungen, Buchungen, Aufgaben, Dokumente, Übergabe, Hauskosten), im Änderungsprotokoll und in der Beschreibung der App. „Wohnung“ bleibt, wo die Art gemeint ist, in festen Fachwörtern, in Rechtstexten und in den Schreiben an Mieter.
- **Meldung „gibt es nicht“** für jede Ortsart grammatisch richtig („Dieses Wohnobjekt …“, „Diese Einheit …“, „Dieses Mietverhältnis …“, „Diese Abrechnung …“) aus einer Stelle (`ortGibtEsNicht` in `src/lib/dokument-ort.ts`), statt „Diese(s) Einheit gibt es nicht.“.
- **Jahresmappe:** Überschrift, Knöpfe an Einheit und Wohnobjekt, Hilfe und PDF heißen „Jahresmappe“ (Untertitel „Belege nach Jahr …“); Adresse `/belege` und Dateinamen der Exporte bleiben.
- **Einheit, Reiter „Geld“ und „Zähler & Dokumente“:** Abrechnungen bzw. Dokumente so breit wie die übrigen Tabellen des Reiters; im „Überblick“ Aufgaben so breit wie die Verträge, die Kaufdaten so breit wie die Karten darüber.

## 0.2.65 – 23.12.2026

### Neu

- **Kontoabgleich: Auf mehrere Einheiten aufteilen** (Entscheidung des Eigentümers „Ja, mit gemerkter Aufteilung“): Ein offener Umsatz – etwa die Grundsteuer zweier Wohnungen in einer Lastschrift – lässt sich in der Prüfliste auf Einheiten bzw. Wohnobjekte aufteilen (Zeilen aus Ort und Betrag, gemeinsam Kategorie und Beschreibung, Restanzeige mit „Rest übernehmen“). Je Zeile eine Buchung, alle mit dem einen Umsatz verknüpft; „Schon gebucht?“ je Zeile mit „verknüpfen“ bzw. „trotzdem buchen“. Nicht für Miete/Nebenkosten (Mietkonto) und Darlehensraten (ein Darlehen, Restschuld).
- **Vorschlag nach erfasster Jahres-Grundsteuer** (`src/lib/kontoabgleich/aufteilung.ts`): kumuliert gerundet, sodass die Zeilen die Rate und über das Jahr je Einheit genau den Jahresbetrag ergeben (Beispiel 72,95 € / 72,97 € aus 3 × 36,47 € und 36,51 €); Ersatz gleichmäßig oder nach Wohnfläche, deutlich als Vorschlag.
- **Aufteilung merken:** gemerkte Zuordnung der Art „Aufteilung“ (Gegenkonto als keyed Hash, optional Schlüssel aus dem Verwendungszweck) mit Regel nach Jahres-Grundsteuer, festen Anteilen (Promille), gleichmäßig oder nach Wohnfläche. Künftige Umsätze kommen als Vorschlag mit ausgerechneter Aufteilung; sofort gebucht nur nach Jahres-Grundsteuer, wenn alle Jahresbeträge erfasst sind, die Rate offen ist und keine Zeile schon gebucht ist. Zuordnungen zeigen die Teile; Bearbeiten (Kategorie, Regel, Schlüssel, feste Anteile) und Löschen. Zurücknehmen löscht alle Buchungen einer automatisch gebuchten Aufteilung.
- REST `POST /api/v1/kontoumsaetze/{id}/aufteilen` (mit `nurPruefen`), MCP `teile_kontoumsatz_auf`; `vorschlag.aufteilung` in der Prüfliste.
- Beispieldaten: Grundsteuer für Lindenhof WE 3 und eine gemeinsame Abbuchung WE 2 + WE 3 in `e2e/daten/kontoauszug-beispiel.csv`.
- Migration `aufteilen` (rein ergänzend): Wert `AUFGETEILT` in `KontoZuordnungArt`, Enum `KontoAufteilRegel`, Spalten `KontoZuordnung.kategorie` und `regel`, Tabelle `KontoZuordnungTeil` (Ort je Teil, Promille; CHECK genau ein Ort, 0–1000).

## 0.2.64 – 23.12.2026

### Behoben

- **Erster Tag ohne Sackgasse:** Eine eingeladene Person mit eingeschränktem Zugriff, aber ohne Eigentümer, sah unter Wohnobjekte „Legen Sie zuerst das Wohnobjekt an …“ ohne Knopf, und Einrichten meldete „7 von 7 nötigen Punkten erledigt“. Jetzt wählt der Administrator Eigentümer und Freigaben gleich im Dialog „Person einladen“ (Hinweis, wenn beides fehlt); die Personenliste zeigt „ohne Zuordnung – sieht nichts“ und „Zugriff“ als Knopf, die Seite „Zugriff“ erklärt, was fehlt, und Einrichten führt die Person als nötigen Punkt. Leere Seiten (Wohnobjekte, Einheiten, Mieter, Abrechnungen) sagen über einen gemeinsamen Baustein (`LeereListe`, Regeln in `src/lib/einrichtung/leere-seite.ts`), was dorthin gehört, nennen die Reihenfolge („Erst ein Wohnobjekt anlegen“) und ohne Recht zum Anlegen denselben Text wie die Übersicht. Einrichten meldet ohne Wohnobjekt nicht mehr „alles erledigt“.
- **Nachgetragene alte Mietverhältnisse ohne Scheinrückstand:** Ein Mietverhältnis mit Beginn 01.01.2024 zeigte sofort alle Monate als Rückstand (z. B. 10.400 €). Liegt der Beginn vor dem Vormonat (mehr als einen Kalendermonat zurück), fragt „Mietverhältnis anlegen“ jetzt „Mietkonto führen ab“ (Vorgabe: Erster des laufenden Monats, Alternative „ab Mietbeginn“) und optional nach einem Anfangsstand (Rückstand oder Guthaben). Monate davor gelten als ausgeglichen – kein Rückstand, keine Erinnerung, kein Mahnwesen. Regeln an einer Stelle: `src/lib/mietkonto/konto-ab.ts`. Über REST und MCP pflegbar (`kontoAb`, `kontoAnfangssaldoCent`); keine Migration (die Spalten gab es schon). Im Mieterbereich erklärt ein Satz den Startpunkt.
- **„Was steht an“ bei der ersten Anmeldung leer:** Hinweise entstanden erst mit dem Lauf des Workers. Hatte eine Person noch nie einen Hinweis, gleicht die Seite jetzt beim ersten Aufruf einmal sofort ab (dieselbe Funktion wie „Jetzt prüfen“, ohne Mitteilung ans Gerät); der leere Zustand sagt, wann wieder geprüft wird.

### Geändert

- **Neue Vorauszahlung:** Kein Vorschlag mehr, sobald am Mietverhältnis ein Ende eingetragen ist, auch wenn es in der Zukunft liegt (Entscheidung des Eigentümers); der Grund nennt das Datum.
- **Einrichten:** neue Prüfungen „Wohnobjekte ohne Eigentümer“, „Vermieter ohne Bankverbindung“ (je Eigentümer bzw. Betreiber-Angaben, nach derselben Regel wie die Schreiben: `bankFuerSchreiben` in `src/lib/schreiben/bankverbindung.ts`) und „Personen mit eingeschränktem Zugriff ohne Zuordnung“.
- **Beispieldaten:** Clara Beispiel und die Betreiber-Angaben haben eine (erfundene) Bankverbindung, jedes Beispiel-Objekt im Bestand einen Eigentümer; ältere Beispieldaten werden beim nächsten `npm run beispieldaten` ergänzt.
- Hilfe: neuer Abschnitt „Erster Tag und alte Mietverhältnisse nachtragen“.

## 0.2.63 – 23.12.2026

### Geändert

- **Menü mit zehn Punkten** statt achtzehn (Entscheidung des Eigentümers): Übersicht; Bestand: Objekte (Reiter Wohnobjekte | Einheiten), Mieter, Kontakte (Hausverwaltungen | Eigentümer); Geld: Buchungen (Buchungen | Darlehen | Grundsteuer | Kontoabgleich), Abrechnungen (Alle | Nebenkosten | Hausgeld), Steuer (Steuer-Report | Jahresmappe); Vorgänge: Aufgaben (Aufgaben | Verträge), Post (Postfach | Eingang); Kauf: Kaufkandidaten; Suche oben, Einstellungen · Hilfe unten. Alle Adressen bleiben; eine Reiterleiste über der Seite wechselt zwischen ihnen, der Menüpunkt ist auch auf Unterseiten aktiv. Der Eingang (ab Bearbeiter) zeigt seinen Zähler am Menüpunkt „Post“ und am Reiter. Abweichend von der Skizze: Darlehen und Grundsteuer sind eigene Reiter unter Buchungen (es gab sie schon als Reiter der Finanzen), „Belege“ ist die Jahresmappe und steht nur unter Steuer, Abrechnungen hat zusätzlich „Alle“ (die Liste trennte Nebenkosten und Hausgeld bisher nur per Filter).
- **Einheit mit fünf Reitern** statt zehn: Überblick (mit Aufgaben), Vermietung (mit Übergaben), Geld (mit Abrechnungen), Zähler & Dokumente (mit E-Mails), Exposé; „Kauf“ nur bei Kaufkandidaten und bei gekauften Einheiten mit Kaufrechnung, sonst stehen die Kaufdaten im Überblick. Frühere Adressen (`?reiter=zaehler`, `aufgaben`, `abrechnungen`, `emails`, `kauf`) leiten einmal auf den neuen Reiter mit Sprung zum Abschnitt.
- **Übersicht:** offene Nebenkostenabrechnungen gebündelt – eine Zeile je Wohnobjekt mit Anzahl, aufklappbar; der Knopf heißt „Erstellen“ ohne und „Weiter“ mit Entwurf (eine Regel, `src/lib/fristen-buendel.ts`, auch am Mietverhältnis).
- **Buchungen starten im laufenden Jahr** statt „alle Jahre“; „alle Jahre“ bleibt wählbar, Links mit anderem Filter (z. B. „Alle … unter Buchungen“ von der Einheit) zeigen weiter alle Jahre.
- **Am Mietverhältnis ein Knopf** für die Nebenkostenabrechnung („erstellen“ bzw. „… weiter“ zum Entwurf); von Hand anlegen geht an der Einheit im Reiter „Geld“ und unter Abrechnungen.
- Begriffe: in Listen, Feldern und Ortsauswahl „Einheit“ statt „Wohnung“ (Adressen, Datenmodell, API- und MCP-Namen bleiben); bei Mietern kein Filter Bestand/Kandidaten/Verworfen mehr (alte Adressen mit `?objektstatus=` gelten weiter).

### Behoben

- **Menü bei geringer Höhe:** Vorher überdeckte die Leiste „Weitere Einträge“ Menüpunkte (bei 900 px Höhe z. B. „Verträge“); jetzt gibt es sie nicht mehr, und die zehn Punkte passen bei 1280×720 ohne Scrollen.
- **Übergabe am Handy:** Vorher überdeckte die feste Leiste „Zurück / Abschließen“ das Unterschriftsfeld, die üblichen Schlüsselarten waren nach dem Neuladen verschwunden und Neuladen führte auf Schritt 1; jetzt steht die Leiste im Schritt „Unterschriften“ unter den Feldern, die Schlüsselarten bleiben (Anzahl 0 wird weiter nicht gespeichert) und der Schritt steht in der Adresse (`?schritt=`).
- **Handy-Menü:** Die Glocke lag im aufgeklappten Menü über dem Schließen-Knopf (das Ausblenden am Link griff nicht); jetzt ist sie dort ausgeblendet wie vorgesehen.

## 0.2.62 – 23.12.2026

### Behoben

- **Vorschlag neue Vorauszahlung:** Vorher wurden die Kosten des Mieters nach Tagen aufs Jahr hochgerechnet, obwohl Heizkosten nach Gradtagen oder Verbrauch geteilt sind (Mietzeit nur im Winter → zu hoch, nur im Sommer → zu niedrig); jetzt sind die Jahreskosten der Einheit ÷ 12 die Grundlage, „So gerechnet“ zeigt die Rechnung (Beispiel Ulmenstraße OG: 151 € statt 135 €).
- **Beendete Mietverhältnisse:** Vorher bot die Nebenkostenabrechnung auch nach dem Auszug eine neue Vorauszahlung samt Knopf „Übernehmen“ an, der erst beim Speichern scheiterte; jetzt gibt es dort keinen Vorschlag, keinen Knopf und keinen Absatz im Schreiben.
- **Kautionsabrechnung vor dem Auszug:** Vorher schrieb das Schreiben „haben wir zurückerhalten“ und „haben überwiesen“, auch wenn Rückgabe und Überweisung erst bevorstanden; jetzt passt die Zeitform zum Datum des Schreibens, vor dem Auszug weist der Dialog darauf hin und erzeugt die Abrechnung nur nach Bestätigung (mit Vorbehalt für Ansprüche aus der Rückgabe).
- **Mahnung während der Frist der Erinnerung:** Vorher ließ sich eine Mahnung am Tag der Erinnerung erzeugen, mit einer Frist vor der Frist der Erinnerung; jetzt nur nach ausdrücklicher Bestätigung und immer mit einer Frist nach der der Erinnerung (Regel in `src/lib/mahnwesen/reihenfolge.ts`); „Stand“ liegt nie in der Zukunft.
- **Mahnung, Einwände:** Der Satz „… bis zu diesem Datum mit“ nennt jetzt das Datum.
- **Anzeige der Vorauszahlungen:** „16 Mietzahlung(en)“ zählte jede Mietzahlung doppelt (Miete und Vorauszahlung); jetzt steht dort die Zahl der Buchungen „Nebenkosten-Vorauszahlung“. Beim Schlüssel „Personen“ heißt der Zeitanteil „Personentage“ statt „Tage“.

### Neu

- **Anschrift nach Auszug** am Mietverhältnis (Straße, PLZ, Ort; Formular, REST, MCP): Schreiben mit einem Datum nach dem Mietende (Nebenkostenabrechnung, Zahlungserinnerung, Mahnung, Kautionsabrechnung) gehen dorthin; fehlt sie, sagt der Dialog „Neue Anschrift fehlt – das Schreiben geht an die alte Anschrift“. Eine Stelle bestimmt den Empfänger: `src/lib/schreiben/empfaenger.ts`. Migration `schreiben` (rein ergänzend, drei optionale Spalten).
- **Bankverbindung** des Vermieters auch bei Guthaben und Kautionsauszahlung; Hinweis im Dialog der Nebenkostenabrechnung, wenn keine IBAN hinterlegt ist.
- Verlauf der Zahlungserinnerungen und Mahnungen zeigt bei Teilzahlung „davon noch offen …“; vor einer neuen Erinnerung trotz offener Mahnung ein Hinweis.
- Kautionsabrechnung: Hinweis „Zinsen noch nicht erfasst“, wenn die Kaution auf einem Sparbuch oder Kautionskonto liegt.
- Mustertexte: Nebenkosten-Schreiben, Zahlungserinnerung/Mahnung und Kautionsabrechnung in Fassung 1.1 (Stand 23.12.2026). Hilfe: neuer Abschnitt „Schreiben an Mieter: Anschrift, Daten, Reihenfolge“.

## 0.2.61 – 23.12.2026

**Behoben**
- **Kontoabgleich buchte doppelt:** Bisher galt eine von Hand erfasste Buchung nur als „schon gebucht“, wenn sie denselben Betrag hatte und höchstens drei Tage entfernt lag. So wurde z. B. das Hausgeld vom 15.11. sofort gebucht, obwohl es am 01.11. schon von Hand gebucht war (13 Monatsbeträge im Jahr), und die Zinsen einer Darlehensrate, obwohl die Jahreszinsen laut Jahreskontoauszug schon erfasst waren. Jetzt wird nur noch sofort gebucht, wenn es am selben Ort für denselben Monat keine noch nicht verknüpfte Buchung derselben Art gibt, im Jahr kein Jahresbetrag erfasst ist (mindestens das Dreifache) und – bei Mieten – der Monat nicht schon bezahlt ist (sonst „Doppelzahlung?“). Diese Fälle stehen in der Prüfliste mit „Mit vorhandener Buchung verknüpfen“; „Trotzdem buchen“ nur mit ausdrücklichem Haken, nie gesammelt. Darlehensraten: neu „Nur Restschuld nachführen“; beim Verknüpfen wird die Restschuld ebenfalls nachgeführt. Die Zusammenfassung eines Imports nennt die Zahl dieser Fälle.
- **Steuer-Report – Grundsteuer:** Lag im Jahr nur eine Grundsteuer-Rate als Buchung vor, fiel die erfasste Jahres-Grundsteuer still weg (z. B. 78,10 € statt 312,40 €). Es zählen weiter die Buchungen (Entscheidung des Eigentümers), aber „Bitte prüfen“ meldet jetzt die Abweichung („78,10 € gebucht, 312,40 € erfasst – fehlen Raten?“), auch in der CSV.
- **Steuer-Report – Rücklage laut Kontoauszug:** Abgezogen wurde nur der Anteil der eingelesenen Hausgeld-Zahlungen, ohne Hinweis, dass von Hand gebuchte Zahlungen fehlen (z. B. 70 € statt 840 €). Jetzt ist der Abzug als „unvollständig“ gekennzeichnet und „Bitte prüfen“ nennt „Rücklagenanteil nur für 1 von 13 Hausgeld-Zahlungen bekannt“.
- Kontoabgleich: Eine Buchung am Wohnobjekt (ohne Einheit), etwa Jahreszinsen, verhindert jetzt auch die Sofortbuchung an einer Einheit dieses Objekts.
- Sonderumlage: Kategorie (Instandhaltung oder Hausgeld) beim Buchen wählbar statt still Instandhaltung.
- Beispiel-Installation: Der Import der Beispiel-CSV bucht nichts mehr doppelt und zeigt die neuen Fälle (Hausgeld schon gebucht, Jahreszinsen erfasst, Doppelzahlung).

## 0.2.60 – 23.12.2026

### Behoben

- **Abrechnungsfrist bei ausgezogenen Mietern.** Die Liste „Nebenkostenabrechnungen offen“ und die Erinnerung rechneten die Frist bei einem vorhandenen Entwurf ab dem Ende der Mietzeit (Auszug 31.03.2025 → „Frist 31.03.2026, abgelaufen“). Maßgeblich ist das Ende des Abrechnungszeitraums (§ 556 Abs. 3 Satz 2 BGB): Frist 31.12.2026. Die Seite der Abrechnung selbst rechnete schon richtig.

## 0.2.59 – 23.12.2026

- **Seitenumbruch in PDFs:** Grußformel und Unterschrift bleiben in allen Schreiben (Zahlungserinnerung, Mahnung, Abrechnung der Mietkaution, Anschreiben der Nebenkostenabrechnung) mit dem letzten Absatz davor auf einer Seite, im Mietvertrag Überschrift „Unterschriften“, Ort/Datum und alle Unterschriftsfelder (neuer Baustein `zusammenhalten` im PDF-Satz).

## 0.2.58 – 23.12.2026

- **Kontoabgleich** (neue Seite unter Geld › Kontoabgleich): Kontoauszug als CSV-Datei der Bank hochladen (kein Bankzugang; die Datei wird nicht gespeichert). Die App erkennt Mietzahlungen, Zahlungen zur Nebenkostenabrechnung, Miete mit Nachzahlung, Darlehensraten, Hausgeld, Sonderumlagen, Abrechnungsergebnisse der Hausverwaltung, Grundsteuer und Kautionen.
- **Sichere Treffer** (bekannte IBAN und passender Betrag) werden sofort gebucht: Miete Monat für Monat, Darlehensrate in Zins und Tilgung mit nachgeführter Restschuld (nie durch eine ältere Zeile), Hausgeld an der Einheit, Grundsteuer. Alles andere kommt mit Begründung in die **Prüfliste**: Buchen, Andere Zuordnung wählen, Mit vorhandener Buchung verknüpfen (statt doppelt), Nicht buchen (auf Wunsch als Regel), gleichartige gesammelt buchen.
- **Kaution** (Anbindung an das Paket „kaution“): Kautions-Umsätze werden als Kautionsbewegung am Mietverhältnis erfasst (keine Buchung). Einzahlung von der gemerkten IBAN in Höhe einer offenen Rate bzw. des Rests: sofort; sonst Vorschlag. Weiterleitung auf das Kautionskonto (Ausgang an eine andere IBAN): nie gebucht. Rückzahlung an den Mieter: nur als Vorschlag. Zurücknehmen löscht die Bewegung wieder.
- Kaution am Mietverhältnis: lange Texte in der Liste der Bewegungen als aufklappbarer Text unter der Zeile, Betrag und Knöpfe bleiben rechts.
- **Zuordnung merken** beim Bestätigen (IBAN → Mietverhältnis oder Darlehen, Vertragsnummer bzw. Kassenzeichen → Einheit); Zuordnungen und Regeln ansehen, von Hand hinterlegen und löschen. Dieselbe Datei erneut einlesen bucht nichts doppelt (Fingerabdruck je Umsatz). Zusammenfassung je Import mit **Zurücknehmen** der automatischen Buchungen.
- **Steuer-Report:** Rücklagenanteil aus den Hausgeld-Zahlungen laut Kontoauszug als vorläufige Zuführung (nach Hausgeld-Abrechnung und Wirtschaftsplan).
- Gespeichert: IBANs nie im Klartext (Schlüssel und Maske); Name, Verwendungszweck und IBAN nur bei offenen Vorschlägen, gelöscht bei Erledigung, spätestens nach 90 Tagen (tägliche Wartung).
- Einrichten: neue Prüfung „Noch kein Kontoauszug eingelesen“ (möglich). Hilfe: neuer Abschnitt „Kontoabgleich“.
- REST/MCP: `kontoimporte` (einlesen per Datei oder JSON), `kontoumsaetze` mit `buchen`, `verknuepfen`, `uebergehen`; MCP `lese_kontoauszug_ein`, `bestaetige_kontoumsatz`, `verknuepfe_kontoumsatz`, `uebergehe_kontoumsatz`.
- Migration `konto` (rein ergänzend): Tabellen `Kontoimport`, `Kontoumsatz`, `KontoZuordnung`, `KontoRegel`, `KontoProfil`.
## 0.2.57 – 23.12.2026

- **Kaution** am Mietverhältnis (neuer Bereich): Art (Sparbuch/Kautionskonto, Bürgschaft, bar/sonstige) mit Bank und Konto, Bewegungen (Einzahlung des Mieters, Zinsgutschrift, Einbehalt mit Grund und Text, Rückzahlung) und der gerechnete Stand (eingegangen, Zinsen, einbehalten, zurückgezahlt, Guthaben, offen gegenüber dem vereinbarten Betrag). Die drei Raten nach § 551 Abs. 2 BGB mit Fälligkeit (Regel des Mietkontos), Hinweis „nicht vollständig eingegangen“ nach der Schonfrist, Hinweise bei mehr als drei Kaltmieten (§ 551 Abs. 1) und bei erreichter Schwelle des § 569 Abs. 2a BGB – nur Hinweise. Kautionsbewegungen sind keine Buchungen und zählen weder im Mietkonto noch im Steuer-Report.
- **Kaution abrechnen** (geführter Weg am Mietverhältnis mit Ende): Zinsen, Einbehalte – vorgeschlagen aus offener Miete und offenen Nachzahlungen laut Mietkonto, Mängel des Auszugsprotokolls als Erinnerung ohne Betrag, vorläufiger Einbehalt für die ausstehende Nebenkostenabrechnung –, Bankverbindung des Mieters (nur fürs Schreiben, nicht gespeichert), Rückzahlung. Auf Rückfrage entsteht die passende Einnahme am Mietverhältnis (Miete bzw. Nebenkosten-Abrechnung gleichen das Mietkonto aus; Schäden als „Sonstige“, steuerrelevant – bitte prüfen). Schreiben **Abrechnung der Mietkaution** als PDF (eigener Mustertext 1.0) als Dokument am Mietverhältnis, nicht für Mieter freigegeben. Status offen / abgerechnet / zurückgezahlt.
- **Zahlungserinnerung und Mahnung** am Mietkonto bei Rückstand: offene Beträge je Monat, Frist (10 bzw. 7 Tage, änderbar), Zusatztext; PDF mit eigenem Mustertext (Erinnerung freundlich, Mahnung bestimmt mit Frist und Vorbehalt weiterer Rechte, „gekreuzt … gegenstandslos“), keine Mahngebühren, keine Verzugszinsen, nichts wird verschickt. Verlauf mit „als versendet vermerken“ (Datum, Weg) und „erledigt durch Zahlung am …“; sachlicher Hinweis bei erreichter Schwelle des § 543 Abs. 2 Satz 1 Nr. 3 BGB (kein Kündigungsschreiben).
- **Was steht an:** neue Anlässe „Kaution nicht vollständig“, „Kaution abrechnen“ (mit der Frist des § 548 BGB ab Rückgabe) und „Frist einer Zahlungserinnerung oder Mahnung abgelaufen“; Schalter „Kaution“ und „Frist einer Zahlungserinnerung oder Mahnung“ in den Einstellungen.
- **Einrichten:** neue Prüfungen „Kaution vereinbart, aber kein Eingang erfasst“ und „Kaution als Buchung erfasst“ (Buchungen „Sonstige“ mit „Kaution“ in der Beschreibung – nur Hinweis, nichts wird umgebucht).
- **Zählerstand mit Foto:** beim Erfassen und Bearbeiten optional ein Foto der Ablesung (am Handy mit der Kamera; JPEG, PNG, WebP), abgelegt als Dokument „Protokoll“ am Ort des Zählers, kleine Vorschau in der Standliste; beim Löschen des Stands bleibt das Dokument. Stände aus Übergabeprotokollen bleiben unberührt.
- REST/MCP: neue Arten `kautionen` (lesen), `kautionsbewegungen` (lesen, anlegen; Einbehalt mit `buchungAnlegen`), `mahnschreiben` (lesen); `zaehlerstaende` mit `dokumentId` (fehlt = bleibt, `null` entfernt). Schreiben erzeugt nur ein Mensch in der Web-Oberfläche. Dienstfunktion `erfasseKautionszahlung` für die Anbindung des Kontoabgleichs.
- Datenschutzerklärung (Fassung 14): Kaution mit Anlage und Bewegungen, Verlauf der Zahlungserinnerungen und Mahnungen, Foto der Ablesung.
- Migration `kaution` (rein ergänzend): Tabellen `Kaution`, `Kautionsbewegung`, `Mahnschreiben` (mit CHECK-Bedingungen), Feld `Zaehlerstand.dokumentId`.

## 0.2.56 – 22.12.2026

- **Einrichten** (neue Seite `/einrichten`): Fortschritt („7 von 10 nötigen Punkten erledigt“) und die Liste **Was noch fehlt** nach Bereichen – je Punkt Wichtigkeit (nötig, empfohlen, möglich), Nutzen in einem Satz und die betroffenen Einträge mit Link direkt zur Stelle, an der man es nachträgt. Geprüft werden u. a. Betreiber-Angaben, Wohnobjekte ohne Einheit, Einheiten ohne Wohnfläche, Wohnobjekte ohne Bundesland oder Baujahr, Gebäude ohne Energieausweis-Angabe, vermietete Einheiten ohne Eigentümer, Mietverhältnisse ohne E-Mail eines Mieters, ohne Kaution oder ohne Personenzahl (wenn nach Personen umgelegt wird), alte Mietkonten ohne „Konto geführt ab“, Mietbuchungen ohne Mietverhältnis, vermietete Einheiten ohne Abschreibung, Hausgeld des Vorjahres ohne Angabe zur Rücklage, Einheiten ohne Zähler, Zähler ohne Stand im letzten Jahr, Automatik (Texterkennung, KI, Gmail) und Mitteilungen am Gerät. Fristen bleiben unter „Was steht an“.
- Jede Prüfung lässt sich je Person mit **Brauche ich nicht** ausblenden und unter „Ausgeblendet“ wieder einblenden. Eingeschränkte Personen sehen nur Punkte zu ihren Objekten, Betreiber, Eigentum und Automatik nur Administratoren; Kaufkandidaten zählen nicht.
- **Übersicht:** Karte „Einrichten“, solange Nötiges fehlt (je Person wegklickbar, kommt mit neuen nötigen Punkten zurück). Ohne Wohnobjekt zeigt die Übersicht statt leerer Karten einen **geführten Einstieg** in fünf Schritten (Wohnobjekt → Einheit → vermietet oder selbst genutzt → Mietverhältnis mit Mieter → erste Mietzahlung), der zu den vorhandenen Dialogen führt; eingeschränkte Personen ohne Eigentümer bekommen einen passenden Hinweis.
- Einstieg ohne eigenen Menüpunkt: Hilfe › **Erste Schritte** (neuer Abschnitt ganz oben), Einstellungen › Allgemein › Einrichten und der Link unter der Übersicht. Begriffe in leeren Zuständen vereinheitlicht (Einheit statt Wohnung).
- REST/MCP: neue lesende Art `einrichtung` (`GET /api/v1/einrichtung`, `liste_einrichtung`, `get_einrichtungspunkt`; Filter `pruefung`, `wichtigkeit`, `ausgeblendete`; blättert, mit `fortschritt`).
- **Was steht an:** Nach „Gelesen“ und „Alle gelesen“ steht 10 Sekunden lang **Rückgängig machen** in der Rückmeldung; es setzt genau die eben markierten Hinweise wieder auf ungelesen (Wunsch des Eigentümers).
- Migration `einstieg` (rein ergänzend): Tabelle `EinrichtungAusblendung` (ausgeblendete Prüfungen und weggeklickte Karte je Person).
## 0.2.55 – 22.12.2026

- Buchungsdialog: Hinweis unter „Steuerrelevant“ berichtigt (Nebenkosten-Vorauszahlungen zählen seit 0.2.42 mit); unter Finanzen ist das Datum beim Anlegen mit heute vorbelegt.

- **Beleg beim Buchen hochladen:** Im Buchungsdialog (Anlegen und Bearbeiten) neben „vorhandenes Dokument“ das Feld „Oder neuen Beleg hochladen“ – am Handy auch Foto mit der Kamera. Die Datei wird als Dokument der Kategorie Rechnung am Ort der Buchung abgelegt (Titel aus der Beschreibung, sonst „Kategorie vom Datum“; Belegdatum = Datum der Buchung), in derselben Transaktion als Beleg verknüpft, der Text wie bei jedem Upload ausgelesen. Gleiche Datei schon am Ort (auch an einem Mietverhältnis oder einer Abrechnung der Wohnung): das vorhandene Dokument wird verknüpft, mit Hinweis. Fehler: Datei unpassend (Typ, 25 MB, Foto über 250 Megapixel) → Meldung am Dateifeld, Eingaben bleiben, keine Buchung; Buchung scheitert → kein Dokument, keine Datei. Rechte wie Buchung ändern und Dokument anlegen am Ort (auch eingeschränkte Sicht).
- **Eingang „Als Beleg buchen“:** Ort und Buchungsangaben (Art, Kategorie, Betrag, Datum, Beschreibung, § 35a wie im Buchungsdialog) – Dokument und Buchung entstehen in einem Schritt, der Eintrag ist erledigt. Die Felder werden nicht aus der Datei geraten; kein KI-Aufruf.
- **Beleg hinzufügen** an Ausgaben ohne Beleg in der Buchungsliste (öffnet den Dialog am Dateifeld) und Filter **Beleg: ohne Beleg** (nur Ausgaben) – dieselbe Regel wie die Lücken der Jahresmappe (`src/lib/belege/ohne-beleg.ts`).
- REST/MCP: Filter `beleg=ohne` für `buchungen` bzw. `liste_buchungen`; der empfohlene Weg „Beleg und Buchung“ (Datei mit Ziel und `kategorie` `RECHNUNG` hochladen, dann `create_buchung` mit `dokumentId`) steht in `docs/api.md` und im MCP-Anweisungstext – kein neues Werkzeug, mit echtem Aufruf getestet.
- Keine Migration. Datenschutzerklärung unverändert: keine neuen Daten, kein neuer Empfänger.

## 0.2.54 – 22.12.2026

- **Bitte prüfen gebündelt:** Gleichartige Hinweise im Steuer-Report stehen je Art in einer Zeile, z. B. „9 vermietete Einheiten ohne Abschreibung“ mit der Fundstelle einmal und den Einheiten aufklappbar als Links direkt zum Abschnitt „Abschreibung (Gebäude)“. Hinweise mit eigener Aktion (Wirtschaftsplan, „Rest in diesem Jahr ansetzen“) bleiben je Einheit einzeln. Die Überschrift zählt Fälle, nicht Zeilen: „Bitte prüfen (12 Fälle)“.
- **Bewusst ohne Abschreibung** an der Einheit (Abschnitt „Abschreibung (Gebäude)“, optional mit kurzem Grund) oder direkt aus dem Report („Bewusst ohne“ je Einheit): Für die Einheit entfällt der Hinweis „keine Abschreibung erfasst“, am Abschnitt steht der Vermerk. Das Anlegen einer Abschreibungsreihe an der Einheit oder am Objekt setzt ihn zurück (mit Hinweis im Dialog); solange eine Reihe besteht, lässt er sich nicht setzen. Beispieldaten: TG-Stellplatz 7 und Garage 1.
- CSV des Reports: „Bitte prüfen“ bleibt je Einheit eine Zeile, neue Spalten am Ende: Art, Zusammenfassung (Titel der gebündelten Zeile), Einheit-Id, Objekt-Id.
- REST/MCP: `wohnungen` liefern `ohneAbschreibung` und `ohneAbschreibungGrund`; `update_wohnung` bzw. `PATCH` setzt sie (abwärtsverträglich, fehlt = bleibt; mit Reihe `422`).
- Migration `hinweise` (rein ergänzend): `Wohnung.ohneAbschreibung` (Standard `false`) und `Wohnung.ohneAbschreibungGrund`.

## 0.2.53 – 22.12.2026

- **Steuer-Report nach Anlage V:** Gliederung in Anlehnung an die Anlage V ohne Zeilennummern (Mieteinnahmen, Umlagen, sonstige Einnahmen; Abschreibung, Schuldzinsen, Erhaltungsaufwendungen, umlagefähige laufende Kosten, nicht umlagefähige Kosten und Verwaltung, sonstige Werbungskosten), je Rubrik aufklappbar bis zur Buchung mit Beleg, jede gerechnete Zahl mit „So gerechnet“; Zusammenfassung mit Einnahmen und Werbungskosten. Überschlag, keine Steuerberatung.
- **Erhaltungsrücklage** (BFH, Urteil vom 14.01.2025, IX R 19/24): Zuführung und aus der Rücklage bezahlte Erhaltung an der Hausgeld-Abrechnung (von Hand oder als KI-Vorschlag); der Report zieht die Zuführung vom Hausgeld ab und setzt die bezahlte Erhaltung an. Ohne Abrechnung: Hinweis „Rücklagenanteil unbekannt“ und Feld für die geplante Zuführung laut Wirtschaftsplan (vorläufig).
- **Abschreibung:** Abschreibungsreihen an Einheit oder Objekt (Bemessung, Satz aus dem Baujahr vorbelegt, Beginn, Ende); die App rechnet den Jahresbetrag monatsgenau im ersten und letzten Jahr, bei Selbstnutzung anteilig. „In den Bestand übernehmen“ schlägt eine Reihe aus dem Kaufszenario vor (abwählbar).
- **Verteilung** größerer Erhaltungsaufwendungen auf 2–5 Jahre (§ 82b EStDV) je Instandhaltungs-Buchung; „Rest in diesem Jahr ansetzen“ bei Ende der Vermietung auf Knopfdruck.
- **Bitte prüfen** oben im Report: fehlende Rücklagen-Angabe, vermietete Einheit ohne Abschreibung, Instandhaltung über der 15-Prozent-Grenze in den ersten drei Jahren, Miete unter 66 % der Vergleichsmiete, offener Verteilungsrest, Tilgung als steuerrelevant.
- CSV des Reports um „Bitte prüfen“ und die Gliederung ergänzt (neue Abschnitte am Ende, vorhandene Spalten unverändert). Jahresmappe (Sicht „steuerlich“) zeigt Abschreibung und verteilte Teile als eigene Zeilen ohne Beleg.
- REST/MCP: neue Art `abschreibungen` (`liste_abschreibungen`, `get_abschreibung`, `create_abschreibung`, `update_abschreibung`); Abrechnung mit `ruecklageZufuehrungCent`, `ruecklageEntnahmeCent`, `ruecklageStandCent`; Buchung mit `verteilungJahre`, `restAnsetzenJahr` (abwärtsverträglich, fehlt = bleibt).
- Das erzeugte Schreiben der Nebenkostenabrechnung steht zusätzlich in der Dokumentenliste des Mietverhältnisses unter „Vertrag und Korrespondenz“ (dasselbe Dokument). Die Abrechnungsfrist wird an einer Stelle gerechnet; die Erinnerung nutzt die Fristen der Nebenkostenabrechnung (auch abweichende Abrechnungszeiträume), Stufen und Schlüssel bleiben.
- Migration `steuer` (rein ergänzend): Felder an Abrechnung und Buchung mit CHECK, Tabellen `Abschreibung` und `Ruecklagenplan`. Vorhandene Daten bleiben gültig; ohne neue Angaben rechnet der Report wie bisher, nur mit Hinweisen.
- Datenschutzerklärung unverändert: Der KI-Auftrag liefert zwei Felder mehr zurück; es gehen keine neuen Daten hinaus und es kommt kein Empfänger dazu.

## 0.2.52 – 22.12.2026

- **Nebenkostenabrechnung erstellen:** geführter Weg am Mietverhältnis in fünf Schritten (Zeitraum, Kosten, Verteilung, Vorauszahlungen, Ergebnis und Schreiben), jederzeit unterbrechbar. Kosten aus der Hausgeldabrechnung (Eigentumswohnung in einer WEG), aus den Ausgaben-Buchungen (Haus, Stellplatz) oder aus den neuen **Hauskosten** eines Mehrparteienhauses ohne WEG; Kostenarten nach § 2 Betriebskostenverordnung, Schlüssel Wohnfläche, Personen, Einheiten, Verbrauch, Miteigentum, laut Hausverwaltung, direkt, eigener Anteil; jede Zahl mit „So gerechnet“.
- **Mieterwechsel:** Kosten der Einheit auf alle Zeiträume (Leerstand und Selbstnutzung trägt der Vermieter), verbrauchsabhängige nach Zählerständen, ersatzweise Heizkosten nach Gradtagen, sonst nach Tagen – mit Vermerk.
- **Schreiben als PDF** mit eigenem Mustertext (Version 1.0, ohne Rechtsberatung): Anschreiben, Aufstellung, Erläuterung der Schlüssel, Vorauszahlungen, Ergebnis, CO2-Aufteilung, Anlage § 35a; abgelegt an der Abrechnung, nicht freigegeben. Nur in der Web-Oberfläche.
- **Vorauszahlungen:** Soll und gezahlt nebeneinander, Vorgabe begründet, eigener Betrag möglich; **neue Vorauszahlung** als Vorschlag, auf Knopfdruck als Mietstufe „Betriebskosten“.
- **Frist** (§ 556 Abs. 3 BGB) auf der Übersicht und unter Abrechnungen: „Abrechnung JJJJ für … noch nicht versendet – Frist …“.
- Personenzahl am Mietverhältnis; Grundsteuer wird nicht doppelt vorgeschlagen, wenn sie schon aus Buchung, Hauskosten oder Hausgeldabrechnung kommt.
- REST/MCP: Posten und Abrechnungen mit Kostenart, Schlüssel, Anteilen und Aufteilung (abwärtsverträglich), neue Art `hauskosten` (`liste_hauskosten`, `get_hauskosten`, `create_hauskosten`, `update_hauskosten`); `personen` am Mietverhältnis. KI-Auswertung schlägt je Posten die Kostenart vor.
- Migration `nebenkosten` (rein ergänzend): Spalten an Posten, Abrechnung und Mietverhältnis, Tabellen `Hauskosten` und `Hauskostenposten`, Grund `BETRIEBSKOSTEN`. Vorhandene Abrechnungen bleiben unverändert gültig.
- Datenschutzerklärung unverändert: Der KI-Auftrag liefert nur ein Feld mehr zurück, es gehen keine neuen Daten hinaus und es kommt kein Empfänger dazu.
## 0.2.51 – 22.12.2026

Erinnerungen: Die App meldet sich von selbst, statt dass man Fälliges nur beim Öffnen der Übersicht sieht.
Entscheidungen des Eigentümers (Formular vom 22.12.2026): Mitteilung am Gerät und in der App, jede Person für ihre
Objekte, Anlässe Aufgaben und Verträge, Mietrückstände, Fristen, Wochenübersicht.

### Neu

- **Glocke und „Was steht an“.** Glocke mit Zähler der ungelesenen Hinweise oben in der Seitenleiste bzw. in der
  Kopfzeile am Handy; Seite `/was-steht-an` mit den Gruppen Neu, Überfällig, Diese Woche (bis Sonntag) und Später, je
  Hinweis Sprung zum Ziel (markiert gelesen) und „Gelesen“, dazu „Alle gelesen“ und „Jetzt prüfen“. Die Karten der
  Übersicht bleiben.
- **Anlässe:** fällige und überfällige Aufgaben; Kündigungstermine von Verträgen (Vorlauf 30 Tage, je Person 1–90);
  Mietrückstände nach der Schonfrist und einmal „ausgeglichen“; Ende der Zinsbindung (ab zwölf Monate vorher),
  Ablauf des Energieausweises (ab 90 Tage vorher und danach, bis ein gültiger eingetragen ist), Ende befristeter Mietverhältnisse (ab 90 Tage vorher), Frist der
  Nebenkostenabrechnung (31.12. des Folgejahres, Hinweise 90, 30 und 7 Tage vorher; eigene kleine Regel, nach dem
  Zusammenführen mit „nebenkosten“ umzustellen); Wochenübersicht montags ab 7 Uhr. Je Person nur Objekte im eigenen
  Bereich, nie Kaufkandidaten; Mieter bekommen nichts.
- **Mitteilung am Gerät (Web Push).** Unter **Einstellungen › Erinnerungen** (neuer Bereich, alle Rollen) je Person:
  Anlässe an/aus, Vorlauf, Wochenübersicht, Ruhezeit (Vorgabe 21–7 Uhr, danach gebündelt), Mitteilungen an/aus und
  „mit Einzelheiten“ (sonst neutrale Texte ohne Namen und Beträge), Mitteilungen auf diesem Gerät einschalten mit
  klarem Hinweis, wenn das Gerät es nicht kann (iPhone nur als installierte App, Erlaubnis verweigert), Liste der
  Geräte mit „Entfernen“ und „Probemitteilung senden“. Administratoren schalten Mitteilungen für die ganze
  Installation ab.
- **Worker:** Job `erinnerungen` alle 15 Minuten (Abgleich je Person, Versand); die tägliche Wartung löscht alte
  Hinweise nach 90 Tagen.
- **REST/MCP:** lesende Art `erinnerungen` (`GET /api/v1/erinnerungen`, `liste_erinnerungen`, `get_erinnerung`) mit
  den eigenen Hinweisen – „Was steht an?“ für Assistenten.

### Technik

- Migration `erinnerungen` (rein ergänzend): Tabellen `Erinnerung` und `PushAbo`, Feld `User.erinnerungsEinstellungen`.
- Web Push ohne Bibliothek: Verschlüsselung nach RFC 8291 (aes128gcm) und VAPID (RFC 8292) mit `node:crypto`,
  geprüft gegen RFC 8291 Anhang A; keine neue Abhängigkeit. Versand nur über `src/server/abruf/` an die Push-Dienste
  von Google, Mozilla, Apple und Microsoft (feste Liste, geprüfte öffentliche Adresse, keine Weiterleitungen);
  der Transport kann dafür POST mit Rumpf. Abonnements und der private VAPID-Schlüssel liegen verschlüsselt.
- Service Worker Fassung 2: `push` und `notificationclick` (nur Pfade der eigenen App), nichts im Cache.
- Rechtstexte Fassung 13: Push-Dienste der Browser-Hersteller als Empfänger, gespeicherte Abonnements, Abschalten.
- Neue Dienste in `mieter-rechte.db.test.ts` und `sicht-rechte.db.test.ts`; je Anlass ein Test, dass eine
  eingeschränkte Person keine Hinweise zu fremden Objekten bekommt (`src/server/erinnerungen/erinnerungen.db.test.ts`).

## 0.2.50 – 22.12.2026

Mietverlauf und Mietkonto: Die App beantwortet jetzt „Hat Mieter X gezahlt?“, und eine Mieterhöhung überschreibt die
alte Miete nicht mehr. Fachliche Regeln vom Eigentümer entschieden (Formular vom 22.12.2026).

### Neu

- **Mietstufen (Mietverlauf).** Kaltmiete und Nebenkosten-Vorauszahlung gelten je Stufe ab einem Datum, mit Grund
  (Vereinbarung, Mietspiegel, Indexmiete, Staffelmiete, Modernisierung, Sonstiges) und Notiz. Am Mietverhältnis die Karte
  „Miete“ mit „Miete ändern ab …“, Korrigieren und Löschen (außer der ersten Stufe). Die Migration macht die heutige
  Miete jedes Mietverhältnisses zur ersten Stufe ab Mietbeginn. Die Felder „Kaltmiete“ und „Vorauszahlung“ am
  Mietverhältnis sind die heute gültige Stufe; eine künftige Stufe übernimmt der Worker an ihrem Tag.
- **Mietkonto** je Mietverhältnis, gerechnet, nicht gespeichert: fällige Miete je Kalendermonat ab Mietbeginn,
  fällig am dritten Werktag (Samstage und bundesweite Feiertage zählen nicht; landesrechtliche Feiertage nicht
  berücksichtigt), Teilmonate und Stufenwechsel taggenau, Monats-Anpassung mit Grund (z. B. Mietminderung).
  Zahlungen (Buchungen Miete, Nebenkosten-Vorauszahlung, Nebenkosten-Abrechnung am Mietverhältnis) werden automatisch
  mit der ältesten offenen Forderung verrechnet. Nachzahlung bzw. Guthaben einer versendeten Nebenkostenabrechnung
  stehen als Forderung bzw. Gutschrift darin, fällig 30 Tage nach dem Versand (änderbar). Saldo groß, Monate als
  Karten (blätterbar), angepasste Monate, letzte Zahlungen.
- **Mietzahlung erfassen** (ersetzt „Zahlung erfassen“): Datum und Betrag; die App verteilt Monat für Monat ab dem
  ältesten offenen Monat (je Monat erst Kaltmiete, dann Vorauszahlung), danach auf bis zu 12 kommende Monate mit der
  dann gültigen Stufe; ein Rest zählt als Miete. Der Dialog zeigt die Aufteilung vor dem Speichern; gebucht werden
  höchstens zwei Buchungen (Summe Miete, Summe Vorauszahlung). Vorbelegt mit dem offenen Betrag des ältesten offenen
  Monats. Beispiel: 640 € + 130 €, Überweisung 1.540 € → 1.280 € Miete, 260 € Vorauszahlung.
- **Abrechnungen im Mietkonto:** Buchungen „Nebenkosten-Abrechnung“ werden zuerst mit den Abrechnungen verrechnet;
  eine Mietzahlung bedient keine Nachzahlung. „Erledigt“ gilt als ausgeglichen – kein Rückstand und kein Guthaben,
  gleich ob Zahlungen dazu gebucht sind (eine Erstattung über das Guthaben hinaus bleibt als Fehlbetrag nur im Saldo).
- **Mietbuchungen zuordnen:** Mietbuchungen an der Einheit ohne Mietverhältnis in dessen Laufzeit ordnet „Zuordnen“ am
  Mietkonto nach einer Rückfrage (Anzahl, Zeitraum, Summe) zu.
- **Altbestand:** „Konto führen ab …“ mit optionalem Anfangssaldo; frühere Monate und Zahlungen zählen nicht. Eine
  Rückfrage zeigt vorher, was sich am Saldo ändert.
- **Rückstände:** Karte „Mietrückstände“ auf der Startseite (nur nach der Schonfrist, je Mietverhältnis Betrag und seit
  wann), in der Mieterliste der Stand des Kontos und der Filter „Mietkonto: mit Rückstand“. Schonfrist unter
  Einstellungen › Allgemein › Mietkonto (Vorgabe 7 Tage, nur Administratoren).
- **Mieterbereich:** Schalter je Mietverhältnis „Mietkonto für Mieter sichtbar“ (Vorgabe aus, nur ein Mensch in der
  Web-Oberfläche); dann sieht der Mieter unter „Mietkonto“ Fälliges, Gezahltes und den Saldo, ohne Gründe und Notizen.
- **Abrechnung:** „Versendet am“ und „Ergebnis fällig am“ (gesetzt beim Wechsel auf „versendet“, änderbar); daneben
  die Vorauszahlungen laut Miete und die tatsächlich gezahlten Vorauszahlungen des Zeitraums.
- **REST/MCP:** Mietverhältnisse mit `mietstufen` und `konto` (Saldo, Rückstand, ältester offener Monat); neue Arten
  `mietstufen` (lesen, anlegen, ändern) und `mietkonten` (nur lesen, Forderungen und Zahlungen geblättert); MCP-Werkzeug
  `erfasse_mietzahlung` und `POST /api/v1/mietverhaeltnisse/{id}/mietzahlung`. `update_mietverhaeltnis` mit
  `kaltmieteCent`/`nebenkostenVorauszahlungCent` ändert (abwärtsverträglich) die heute gültige Stufe.
- **Kaufrechner am Bestand:** Link „Finanzierung durchrechnen“ bei den Darlehen bzw. Finanzen des Wohnobjekts (auch ohne
  gespeichertes Szenario, z. B. für eine Anschlussfinanzierung).

### Geändert

- Der Vorschlag der Vorauszahlungen in der Nebenkostenabrechnung rechnet mit den damals gültigen Stufen (taggenau)
  statt mit der heutigen Vorauszahlung; Einzug mitten im Monat zählt anteilig statt gar nicht.
- Die Vorbelegung eines neuen Mietvertragsentwurfs nimmt die Miete der ersten Stufe (Mietbeginn).
- Der Hinweis im Buchungsdialog bei einer Warmmiete verweist auf „Mietzahlung erfassen“.
- Datenschutzerklärung: Mietverlauf, Monats-Anpassungen und Mietkonto (auch im Mieterbereich); Fassung 12.

## 0.2.49 – 22.12.2026

Fehler und kleine Verbesserungen aus der Bewertung aus Anwendersicht (Version 0.2.47).

### Behoben

- **Grundsteuer nicht mehr doppelt in der Nebenkostenabrechnung.** Steht schon ein von Hand angelegter Posten, dessen
  Bezeichnung „Grundsteuer“ enthält (ohne Herkunft), bietet die Seite statt „Als Posten übernehmen“ nun „Vorhandenen
  Posten mit der Grundsteuer verknüpfen“ an: Der Posten bekommt die Herkunft und den Betrag aus der Grundsteuer
  (Bezeichnung und „umlagefähig“ bleiben). Übernehmen, Verknüpfen und Aktualisieren fragen vorher mit den Beträgen
  nach; AuditLog `grundsteuer_verknuepfen`.
- **Keine Nebenkostenabrechnung für einen Zeitraum ohne Mietverhältnis.** Der Dienst lehnt einen Zeitraum ohne
  Überschneidung mit dem Mietverhältnis ab (Meldung am Jahr bzw. am Zeitraum, mit der Laufzeit). Am Mietverhältnis
  ist das letzte abgeschlossene Jahr vorgeschlagen, in dem es lief (sonst das laufende).
- **Kartenköpfe:** Passen Titel und Knöpfe nicht nebeneinander, rutschen die Knöpfe unter den Titel (vorher lag
  „Vergleichsmiete eintragen“ über der Überschrift).
- **Keine React-Meldung „Encountered a script tag …“ auf „Nicht gefunden“.** Ursache: Bricht eine Seite mit
  `notFound()` vor dem ersten Senden ab, schickt Next.js nur eine Fehlerhülle und React baut die Seite im Browser auf;
  das Farbschema-Skript im Kopf wäre dort nie gelaufen (auf solchen Seiten fehlte auch das dunkle Schema). Das Skript
  ist jetzt eine Client-Komponente: im Server-HTML unverändert (mit Nonce, ohne Aufblitzen), im Browser ein
  Datenblock, und ein Layout-Effekt setzt das Schema vor dem ersten Zeichnen. CSP unverändert.

### Verbessert

- **Buchungen:** Beim Anlegen steht das Datum auf heute. Bei „Miete“ und „Nebenkosten-Vorauszahlung“ an einer Einheit
  ist das am Buchungsdatum einzige laufende Mietverhältnis vorbelegt (änderbar). Entspricht eine „Miete“ genau
  Kaltmiete plus Vorauszahlung, weist der Dialog darauf hin, Miete und Vorauszahlung getrennt zu buchen.
- **Mietverhältnis:** Knopf „Zahlung erfassen“ (Buchungsdialog mit Einheit, Mietverhältnis, Kategorie „Miete“ und der
  Kaltmiete); im Dialog „Nebenkostenabrechnung anlegen“ steht die Laufzeit.
- **Leere Einheit:** Im Überblick „Jetzt vermieten“ und „Selbst genutzt eintragen“. Der Reiter heißt kurz
  „Vermietung“ (vorher „Mietverhältnisse und Nutzung“, am Handy abgeschnitten).
- **Seitenleiste:** Suche fest oben, Einstellungen und Hilfe fest unten; nur die Gruppen dazwischen scrollen, mit
  Verlauf und „Weitere Einträge“, solange unten etwas verborgen ist. „Eingang“ steht immer im Menü (Zähler nur bei
  Inhalt); der leere Eingang erklärt, wie etwas hineinkommt und dass nach 30 Tagen entfernt wird.
- **Wohnobjekt im Bestand:** Kaufrechner, Vorschläge, Besichtigung und Unterlagen erscheinen als Reiter nur, wenn es
  dazu Inhalt gibt (z. B. aus der Zeit als Kandidat); „Zustand“ bleibt, die Adressen bleiben erreichbar (Unterlagen im
  Bestand nur mit Inhalt). Neue Dienstfunktion `kaufInhaltAmObjekt`.
- **Wohnobjekt anlegen:** „Eigentümergemeinschaft (WEG)“ als bewusste Auswahl ohne Vorgabe; bei gleichem Namen wie
  ein vorhandenes Objekt ein Hinweis, erneutes „Anlegen“ legt trotzdem an. Das Bundesland steht in den Stammdaten.
- **Eingeschränkte Person:** Hinweis auf der Übersicht „Sie sehen Ihre eigenen und die für Sie freigegebenen
  Objekte“, einmal wegklickbar (localStorage; Datenschutzerklärung ergänzt, Fassung 11).
- **Begriff:** „Anteil Vermieter“ (CO2-Kosten) überall statt teils „Anteil Eigentümer“.
- **PDF für die Bank:** Nach dem Erzeugen bietet die Dokumentseite „PDF öffnen“ an.
- **Vergleich der Kaufkandidaten:** kein ★ mehr beim Eigenkapital; stehen Vermietung und Eigennutzung nebeneinander,
  weist ein Hinweis darauf hin, dass die Kennzahlen nicht vergleichbar sind; die Nutzung steht in jedem Kopf.
- **Filter am Handy:** Auf Finanzen, Einheiten, Mieter, Verträge, Aufgaben und Postfach sind die Filter in Handybreite
  eingeklappt („Filter (2 aktiv)“), die Ergebnisse kommen zuerst.
## 0.2.48 – 22.12.2026

### Antwortform geändert (REST und MCP)

- **Alle Listen blättern einheitlich.** `GET /api/v1/{art}` und jedes MCP-Werkzeug `liste_…` liefern jetzt ein Objekt
  `{ eintraege, gesamt, offset, anzahl, weiter, hinweis }` statt einer bloßen Liste. Neu betroffen: Hausverwaltungen,
  Wohnobjekte, Wohnungen, Mietverhältnisse, Selbstnutzungen, Kontakte, Darlehen, Grundsteuer, Abrechnungen, Eingang,
  Exposés, Energieausweise, Zähler, Zählerstände, Übergabeprotokolle. Programme lesen die Einträge aus `eintraege`.
  Seite über `offset` und `anzahl` (1–200, Standard 200). Gezählt und geblättert wird in der Datenbank mit denselben
  Bedingungen wie die Liste (Sicht, Bestand, Filter); Wohnobjekte, Kontakte und Zählerstände werden nach dem Laden
  geblättert.
- Buchungen, Aufgaben und Verträge verstehen weiter `seite` (abwärtsverträglich) und zusätzlich `offset`/`anzahl`;
  die Antwort trägt zusätzlich `offset`, `anzahl` und `weiter`, Summen bleiben.
- `get_email` bzw. `GET /api/v1/emails/{id}`: Text abschnittsweise wie bei Dokumenten (`textAb`, `textLaenge`,
  Fortsetzung in `textNaechsterAb`, Gesamtlänge in `textLaenge`); der erste Abschnitt (50.000 Zeichen) kommt ohne
  Option mit, `text=false` lässt ihn weg. Vorher bis 200.000 Zeichen auf einmal.
- Filter werden bei REST und MCP gleich geprüft (Texte getrimmt, deutsche Meldungen).

### Hintergrund

- Gmail-Abruf: Eine nicht lesbare Nachricht (gelöscht, kein Zugriff, zu groß) beendet den Lauf nicht mehr; sie wird
  übersprungen, im Ergebnis gezählt (Einstellungen › Automatik › Gmail) und 7 Tage lang nicht erneut versucht. Ein
  nicht lesbarer Anhang bleibt mit Vermerk an der E-Mail. Zehn nicht lesbare Nachrichten hintereinander gelten als
  Störung (Lauf endet wie bisher).
- Gmail-Abruf: Treffer, die beim Lesen auf keine hinterlegte Adresse passen (z. B. Subdomains bei „@domain“), werden
  30 Tage lang ohne Abruf übergangen (bis sich die Adressliste ändert). Mehr als 20 Seiten je Suche: Der nächste Lauf
  setzt an der gemerkten Seite fort, statt jedes Mal an derselben Grenze zu enden.
- Neuer täglicher Job „wartung“: erledigte und fehlgeschlagene Jobs älter als 30 Tage werden gelöscht; Reste
  abgebrochener Uploads (`.tmp`, älter als eine Stunde) werden entfernt; Dateien ohne Verweis und Einträge ohne Datei
  werden nur gezählt und unter Einstellungen › Automatik › Ablage angezeigt (nur Administratoren).
- KI-Auswertung nachsichtig: Überlange Texte werden gekürzt, mehr als 200 Posten abgeschnitten, einzelne ungültige
  Werte weggelassen – jeweils in den Hinweisen des Ergebnisses vermerkt. Vorher verwarf ein einziges zu langes Feld die
  ganze Auswertung.

### Anzeige

- Beträge überall gleich: „1.234,50 €“ mit geschütztem Leerzeichen vor „€“ und echtem Minuszeichen „−“, in Oberfläche
  und PDFs (auch im Mietvertrag und in der Belegübersicht). Prozent ebenso („3,50 %“), mit den bisherigen
  Nachkommastellen. CSV-Exporte bleiben unverändert.

### Behoben

- REST: Ein JSON-Rumpf über der Grenze wird abgelehnt, bevor er ganz gelesen ist (`content-length` vorab, dann
  begrenzt); die Grenze zählt Bytes.
- Abrechnung ändern mit Feldern und Status: Scheitert der Status, sagt die Meldung „Felder gespeichert (neue version …),
  Status nicht: …“.
- KI-Fehler eines Dokuments, dessen Job schon aufgeräumt ist: fester Text statt keiner Meldung.

### Intern

- Migration `pflege3` (rein ergänzend): `GmailVerbindung.abrufGedaechtnis`, Tabelle `Systemzustand`, Indizes
  `AuditLog(aktion, zeitpunkt)` und `Job(typ, erstelltAm)`.
- Doppelte Helfer zusammengeführt: `schnittstellen/gemeinsam.ts`, `http-begrenzt.ts`, `html-entitaeten.ts` (eine
  Tabelle für E-Mails und Anzeigen), `legeKiVorschlagAn`, `ortExistiert`/`verlangeFinanzOrt`, `hundertstelQm`,
  `leseProzentInBp`/`formatiereBp`.
- Lange Dateien geteilt (öffentliche Namen bleiben erreichbar): siehe Commit „pflege3 Teil 7“.

## 0.2.47 – 22.12.2026

### Neu

- **Reiter in der Adresse.** Der gewählte Reiter steht als `?reiter=` in der Adresse (ohne neuen Verlaufseintrag):
  Links auf einen Reiter derselben Seite wirken, „Zurück“ landet wieder auf dem Reiter.
- **Einheit lädt nur den geöffneten Reiter** (Reiter als Links, Platzhalter beim Wechsel); die Seite ist in Dateien
  je Reiter geteilt, die Rechte am Ort werden einmal ermittelt und durchgereicht. Finanzen ebenso (der Steuer-Report
  wird nur im Reiter „Steuer-Report“ berechnet).
- **Fehler- und Nicht-gefunden-Seiten** für Verwaltung, Mieterbereich und öffentliche Seiten (deutsch, ohne
  technische Einzelheiten, „Erneut versuchen“, Rückweg). **Ladeseiten** nur für Finanzen, Aufgaben, Verträge, Suche
  und Mieter: Mit `loading.tsx` beginnt die Antwort sofort, danach gäbe es keinen 404-Status und keine
  Server-Weiterleitung mehr (Detailseiten und `/mein` bleiben deshalb ohne).
- **Dialoge sicherer.** Escape und Klick neben den Dialog schließen nicht mehr, wenn etwas eingegeben wurde
  („Abbrechen“ schließt immer). Bei einem Versionskonflikt bleiben die Eingaben stehen, der Dialog bekommt den neuen
  Stand und den Hinweis „Wurde inzwischen geändert – bitte prüfen und erneut speichern“. Nach dem Speichern erscheint
  eine kurze Rückmeldung (`role="status"`, verschwindet von selbst).
- **Löschen einheitlich und mit Folgen.** Alle Lösch-Rückfragen nutzen `LoeschenDialog` (Knopf „Löschen“, bei
  Entwürfen „Verwerfen“). Wohnobjekt: die Rückfrage zählt auf, was per Cascade mitgeht (Szenarien, Besichtigungen,
  Bauteil-Zustände, Unterlagen, Hinweise, Vorschläge, Eigentumsanteile, Freigaben, Energieausweis, Vermieterangaben),
  das AuditLog hält es fest. Eigentümer: wie viele Zugänge die Verknüpfung verlieren (auch im AuditLog). Dokument:
  Verweise als Beleg an Buchungen, Verträgen und Abrechnungsposten (nur sichtbare). Selbstnutzung nennt den Zeitraum.
- **Verkleinerte Fotos.** Kacheln (Exposé-Galerie, Übergabe, Besichtigung, Bereinigung, Mieterbereich) laden
  `?klein=1` (längste Kante 480 px, JPEG) über dieselben Datei-Routen und Rechte; Original beim Öffnen. Ohne sharp
  das Original, zu große Bilder ohne Vorschau; `private, no-cache` mit ETag.

### Verbessert

- Unabhängige Abfragen parallel (Übersicht, Wohnobjekt und seine Reiter, Kaufrechner, Dokument, Besichtigung,
  Hausverwaltung, Eigentümer).
- „Auswahl auch mit Kaufkandidaten“ bleibt beim Filtern und Blättern erhalten (Postfach, Finanzen, Aufgaben, Verträge).
- Bausteine statt Kopien: `Seitenwahl` (Blättern), `LeererZustand` kompakt, `formatiereZeitpunkt` (Europe/Berlin),
  ein Hook für die Ränder der Reiterleisten; überflüssige `export` und „use client“ entfernt.
## 0.2.46 – 22.12.2026

### Behoben

- Abhängigkeit `mysql2` (kommt mit dem Prisma-Werkzeug, wird von der App nicht ausgeführt) per `overrides` auf 3.27.0 angehoben; `npm audit` meldete seit dem 22.12.2026 einen Sicherheitshinweis (GHSA-f763-mv98-7rv9).
- MCP: `update_sanierung` und `update_unterlagenliste` nehmen `base_version` 0 für den ersten Eintrag (vorher abgelehnt).
- KI-Anstöße (Zustand, WEG-Prüfung, Exposé auslesen, Vergleichsmiete): Doppelklick legt nur noch einen Auftrag an.
- „PDF für die Bank“ gibt den Platz für Exporte auch bei einem Fehler frei (vorher bis zum Neustart belegt).
- E-Mail-Regel ändern und Importzeitraum: Versionskonflikt als 409 wie überall (vorher 422).
- Dokument an einen fremden Ort: abgelehnt, bevor die Datei abgelegt wird.
- Kauf am 29.02.: Zinsbindung endet am 28.02. des Zieljahres (vorher 01.03.); ebenso „Zinsbindung endet bald“.
- Beginn der Finanzierung im Kaufrechner und Stichjahr der Sanierungsschätzung unabhängig von der Zeitzone des Servers.
- Gleichzeitiges erstes Erfassen eines Bauteils (Besichtigung, Vorschlag übernehmen): 409 statt 500.
- Vergleichsmiete übernehmen mit ungültiger Zielversion: 400 statt 500; REST `vergleichsmiete-vorschlagen` mit
  ungültigem JSON: 400 statt stillem Leerwert.
- KI über die Claude API: keine Wiederholungen im SDK mehr (die Job-Schicht wiederholt; ein Aufruf dauerte sonst länger
  als die Sperre des Jobs); zu große Datei (413) endgültig mit der Meldung „zu groß für die KI“.
- Texterkennung: ein fehlgeschlagener Verfügbarkeitstest gilt höchstens 5 Minuten (vorher bis zum Neustart).
- Sammel-PDF: Stimmt die Seitenzahl der Übersicht nicht, bricht der Export mit Meldung ab statt falscher Seitenverweise.

### Geschwindigkeit

- Kaufkandidaten-Liste, Vergleich, Sanierungs-, Besichtigungs- und Vorschlagslisten laden je Seite gesammelt statt je
  Eintrag; Umkehrfragen rechnen je Kaufpreis einmal; Steuer-Report und Anteile gruppieren einmal; Exposé-PDF lädt die
  Einheit einmal; Dokumente ändern und löschen ohne Text und KI-Ergebnis; Abrechnungsseite ohne KI-Rohdaten.
- Änderungsprotokoll: Auswahl der Objektarten und Aktionen je Prozess 5 Minuten gemerkt (neue Arten erscheinen im
  Filter mit bis zu 5 Minuten Verzug).

### Aufgeräumt

- Eine Funktion für „1.234,56 €“ ohne Intl (`centText` in `src/lib/geld.ts`, im Kaufrechner als `euro`); Grundsteuer-
  Anteil rechnet über `anteiligCent`/`tageImJahrVon`; `TAG_MS`, `tageImJahr` und `plusJahre` in `src/lib/datum.ts`.
- Ungenutzte Exporte entfernt (`KI_GRUNDLAGE_TEXT`, `KLAPPTEXT_ZEILEN`, `ORT_RECHTE`, `absenderName`, `KI_ZU_DATEN`),
  verrutschte Doc-Kommentare gerichtet.
- Rechtsstände an der Quelle nachgelesen (22.12.2026): AfA-Sätze nach § 7 Abs. 4 Satz 1 Nr. 2 EStG (Stand jetzt im
  Hinweis „Baujahr unbekannt“), Grunderwerbsteuer aller Länder (Bremen und Thüringen nicht mehr „bitte prüfen“),
  15-Prozent-Grenze nach § 6 Abs. 1 Nr. 1a EStG.

## 0.2.45 – 21.12.2026

### Neu

- **Zustand und Sanierung (Kaufrechner Stufe 3).** Reiter „Zustand“ am Wohnobjekt: je Bauteil (17 Bauteile von Heizung
  bis Außenanlagen) Zustand, Erneuerungsjahr, Menge, eigener Betrag, Gemeinschaftseigentum, Notiz; Vorschlag aus dem
  Alter; Schätzung aus groben Richtwerten als Spanne und Ansatz, sofort fällig und mittelfristig, getrennt nach Sonder-
  und Gemeinschaftseigentum. Pflichten beim Eigentümerwechsel nach dem Gebäudemodernisierungsgesetz (§ 35, § 69 GModG, Stand 21.12.2026) bei Häusern als Hinweis. Richtwerte anpassbar
  unter Einstellungen › Kaufrechner (nur Administratoren).
- **Im Kaufrechner:** „Aus Sanierungsschätzung übernehmen“ (Aufstellung, ersetzt beim erneuten Übernehmen nur die
  eigenen Zeilen), mittelfristige Maßnahmen als Option in der Rücklage; Ergebnisgruppe **15-Prozent-Grenze** mit Ampel,
  Spielraum und Option „Erhaltungsaufwand im ersten Jahr abziehen“; Gruppe **„Mit diesem Kauf“** (Bestand heute gegenüber
  mit Kauf, auch je Eigentümer); **„PDF für die Bank“** (Finanzierungsübersicht als Dokument am Objekt, Bestand und
  Steuerwirkung nur auf Wunsch).
- **Besichtigung am Handy** (Reiter am Kandidaten): je Bauteil Zustand, Notiz, Fotos (Dokumente am Objekt), Fragenliste
  mit eigenen Fragen; Abschließen überträgt gewählte Zustände und setzt den Kandidaten auf „Besichtigt“.
- **Unterlagenliste** je Kandidat (nach WEG, Haus, Vermietung) mit Status und Dokument, Fortschritt in der
  Kandidatenliste; **WEG-Unterlagen auf Warnzeichen prüfen** (KI) mit Übernahme als „Hinweise aus den Unterlagen“
  (abhaken, in die Notiz, Betrag ins Szenario).
- KI-Vorschlag zum Zustand aus Exposé oder Foto; Assistent über MCP `create_sanierungsvorschlag`.
- REST/MCP: `sanierungen` und `unterlagenlisten` (lesen, ein Bauteil bzw. Punkt setzen), `besichtigungen`,
  `unterlagenhinweise` (lesen), `sanierungsvorschlaege`; REST `dokumente/{id}/sanierung-vorschlagen` und `/weg-pruefen`.

### Geändert

- **15-Prozent-Grenze genauer:** Basis sind jetzt die Anschaffungskosten des Gebäudes einschließlich anteiliger
  Kaufnebenkosten (vorher nur der Gebäudeanteil des Kaufpreises), verglichen werden die Ausgaben der ersten drei Jahre
  ohne Umsatzsteuer (vorher brutto). Bestehende Szenarien können dadurch bei knappen Fällen anders eingestuft werden.
- Datenschutzerklärung Fassung 10: Zustand, Besichtigungen mit Fotos, Unterlagen und Hinweise; KI-Prüfung von
  Exposés, Fotos und WEG-Unterlagen.

## 0.2.44 – 21.12.2026

### Neu

- **Exposé auslesen (Kaufrechner Stufe 2).** Reiter „Exposé“ am Kaufkandidaten: Verkaufs-Exposés (neue
  Dokumentkategorie „Verkaufs-Exposé“) hochladen, vom Handy teilen oder „Aus Exposé anlegen“ (Datei oder Eintrag im
  Eingang; im Eingang „Als Kaufkandidat“). „Exposé auslesen“ schickt das Dokument an die KI; das Ergebnis ist ein
  **Vorschlag** mit Fundstelle je Angabe. Prüf-Dialog: Vorschlag neben dem heutigen Wert, je Angabe ankreuzbar
  (vorangekreuzt nur, wo heute leer), „Übernehmen“ schreibt in einem Zug Objekt, erste Einheit, Energieausweis,
  Anbieter als Kontakt und Hauptszenario; erledigte Vorschläge bleiben sichtbar.
- **Assistent über MCP:** `create_exposevorschlag` (auch REST `POST /api/v1/exposevorschlaege`) legt einen Vorschlag an –
  am Kandidaten oder als neuer Kandidat „Zu prüfen“; gekennzeichnet „von Assistent eingetragen – bitte prüfen“.
- **Anzeige abrufen:** einmaliger Abruf des hinterlegten Anzeige-Links auf Knopfdruck mit strengen Schutzregeln
  (nur öffentliche https-Adressen, robots.txt, ehrlicher User-Agent, keine Umgehung von Sperren, 10 s, 3 MB, je Kandidat
  alle 10 Minuten); große Portale lehnen meist ab – dann als PDF speichern und hochladen.
- **Ortsübliche Vergleichsmiete** als Spanne je m² am Wohnobjekt bzw. an der Einheit, von Hand oder per KI aus einem
  hochgeladenen Mietspiegel (neue Kategorie „Mietspiegel“); Schalter „Mietpreisbremse gilt hier“ und „abgesenkte
  Kappungsgrenze 15 %“. Im Kaufrechner die Gruppe „Miete im Vergleich“ (Einordnung, zulässige Miete nach §§ 556d–556f
  BGB mit Warnung, Kappungsgrenze bei vermietet gekauften Objekten); an der Einheit die Karte „Miete im Vergleich“.
- REST/MCP: Vergleichsmiete-Felder an `wohnobjekte`/`wohnungen`, `get_szenario` mit `mieteVergleich`,
  `dokumente/{id}/expose-auslesen` und `/vergleichsmiete-vorschlagen` (nur REST, nicht MCP).

### Geändert

- Kaufrechner am Handy: schmale, mitlaufende Kurzzusammenfassung (Monatsrate, Überschuss bzw. Belastung, nötige
  Miete) am unteren Rand, ein Tipp springt zum Ergebnis.
- Reiter „Kaufrechner“ (und „Exposé“) erscheinen nicht mehr für Personen, denen nur einzelne Einheiten eines Objekts
  gehören (vorher Link auf eine 404-Seite).
- Datenschutzerklärung Fassung 9: Abruf einer vom Nutzer angegebenen Anzeige (IP-Adresse des Servers geht an den
  Anbieter der Seite), Exposé und Mietspiegel an die KI.

## 0.2.43 – 21.12.2026

### Neu

- **Kaufkandidaten.** Wohnobjekte haben einen Status: Bestand (wie bisher) oder Kaufkandidat (zu prüfen,
  Kaufinteresse, besichtigt, Angebot abgegeben) bzw. verworfen. Neuer Menüpunkt „Kaufkandidaten“: Liste mit Status,
  Ort, Kaufpreis, Fläche und Kennzahlen des Hauptszenarios (am Handy als Karten), Anlegen in einem Schritt (Objekt mit
  Bundesland und Link zur Anzeige, erste Einheit, Angebotsdaten → Szenario „Angebot“), Status mit einem Klick,
  „Verwerfen“ mit optionaler Notiz. Dokumente, Fotos, Kontakte und Aufgaben hängen wie gewohnt am Objekt.
- **Kandidaten zählen nirgends mit.** Übersicht, Listen Wohnobjekte/Einheiten/Mieter (Filter „Bestand | Kandidaten
  | Verworfen | Alle“), Finanzen-Summen, Darlehen, Grundsteuer, Steuer-Report, Jahresmappe und die Gmail-Adresssuche
  enthalten nur den Bestand; Auswahllisten beim Zuordnen zeigen Kandidaten mit dem Schalter „Auswahl auch mit
  Kaufkandidaten“. Die Suche findet sie, gekennzeichnet. Umgesetzt an einer Stelle (`src/server/access/bestand.ts`).
- **Kaufrechner** als Reiter am Wohnobjekt (Kandidat und Bestand, z. B. Anschlussfinanzierung): Kaufnebenkosten mit
  Grunderwerbsteuer je Bundesland (Tabelle Stand 01.07.2025, bitte prüfen, überschreibbar), Eigenkapital und bis zu
  fünf Darlehen (Sollzins, anfängliche Tilgung oder feste Rate, Zinsbindung, Sondertilgung, tilgungsfreie Zeit,
  Anschlusszins), Monatsrate, schuldenfrei (Monat/Jahr), Zinsen, Restschuld, Tilgungsverlauf als Diagramm, Tabelle und
  CSV; Vermietung mit Kaufpreisfaktor, Renditen, Überschuss vor/nach Steuern (AfA aus dem Baujahr, persönlicher
  Grenzsteuersatz je Szenario), Eigenkapitalrendite; Umkehrfragen „nötige Miete“ und „höchster Kaufpreis“;
  Eigennutzung mit Belastung im Vergleich zur bisherigen Miete; Stresstest. Rechnet beim Tippen mit, Speichern
  ausdrücklich; mehrere Szenarien je Objekt, kopierbar, ein Hauptszenario.
- **Vergleich** der Hauptszenarien aller Kandidaten bzw. aller Szenarien eines Objekts (breit als Tabelle, am Handy
  zum Wischen; bester Wert je Zeile mit ★).
- **Gekauft – in den Bestand übernehmen** (nur Web-Oberfläche; ADMIN bzw. wer das Objekt ändern darf): Status
  Bestand, Kaufpreis und Kaufdatum in die Einheiten (nur wo leer), gewählte Darlehen als Darlehen am Objekt; nichts
  doppelt (bedingter Statuswechsel), AuditLog `in-bestand`.
- **REST/MCP:** Wohnobjekte mit `status`, `bundesland`, `angebotspreisCent`, `anzeigeUrl` und Filter `status`
  (Listen ohne Filter zeigen wie die Oberfläche nur den Bestand); neue Art `szenarien` (lesen, anlegen, ändern;
  `get_szenario` liefert das berechnete Ergebnis, z. B. die nötige Miete). Übernahme in den Bestand nicht über Keys.
- **Übersicht:** Administratoren sehen einen Hinweis, wenn E-Mail-Adressen eingeschränkter Personen auf Bestätigung
  warten, mit Verweis auf Einstellungen › Automatik › Gmail.
- **Datenschutzerklärung** (Fassung 8): Angebotsdaten, Anzeige-Link und Rechenszenarien mit dem angenommenen
  Grenzsteuersatz genannt (neue Datenart; kein neuer Empfänger).
- Migration `kaufrechner` (rein ergänzend): `Wohnobjekt.status` (Vorgabe `BESTAND`), `bundesland`,
  `angebotspreisCent`, `anzeigeUrl` mit CHECK-Bedingungen; Tabelle `Szenario` (Eingaben als JSON, höchstens ein
  Hauptszenario je Objekt).

## 0.2.42 – 21.12.2026

### Behoben

- **Nebenkosten-Vorauszahlungen sind steuerrelevant.** Bisher legte die App Vorauszahlungen der Mieter in der
  Vorgabe als „nicht steuerrelevant“ an („durchlaufende Posten“); im Steuer-Report fehlten sie damit bei den
  Einnahmen, während Hausgeld und Grundsteuer als Ausgaben zählten. Jetzt ist nur noch die Tilgung in der Vorgabe
  nicht steuerrelevant (Oberfläche, REST und MCP). Der Haken bleibt je Buchung änderbar.
- **Bestand:** Eine Migration ohne Schemaänderung stellt alle bestehenden Einnahmen der Kategorie
  „Nebenkosten-Vorauszahlung“ einmalig auf „steuerrelevant“ – außer an Einheiten, die am Buchungsdatum selbst
  genutzt waren – und vermerkt die Anzahl im AuditLog. Wer Vorauszahlungen bewusst ausgenommen hatte, nimmt den
  Haken danach wieder heraus.

## 0.2.41 – 21.12.2026

Korrekturen aus einem Sicherheitsdurchgang. Eine Migration (rein ergänzend: Feld `emailUnbestaetigtVon` an
Hausverwaltung, Kontakt und Mieter).

### Sicherheit

- **E-Mail-Adressen von Personen mit eingeschränktem Zugriff:** Setzt oder ändert eine solche Person die Adresse
  eines Mieters, Kontakts oder einer Hausverwaltung, gilt sie zunächst nur für ihr eigenes Gmail-Postfach. Andere
  Postfächer suchen und ordnen erst nach Bestätigung durch einen Administrator (Einstellungen › Automatik › Gmail,
  „E-Mail-Zuordnung bestätigen“, mit Hinweis, wenn die Adresse schon anderswo steht). Bestehende Adressen gelten als
  bestätigt.
- **Vermerke zu Mail-Anhängen** („schon vorhanden“, „auch an anderem Ort“, Bereinigung) speichern keinen Titel mehr;
  die Anzeige nennt ihn nur, wenn das Dokument im Bereich des Lesers liegt. Ältere Vermerke zeigen Personen mit
  eingeschränktem Zugriff ohne Titel. Deren eigenes Postfach sucht vorhandene Inhalte nur in ihrem Bereich.
- **Mietvertragsentwurf:** Für Personen mit eingeschränktem Zugriff übernimmt die Vorbelegung von Miteigentümern,
  für die sie nicht handeln, nur Name und Anschrift. Gespeicherte Entwürfe bleiben unverändert.
- **Bilder in PDFs:** Vor jedem Einbetten werden die Maße aus dem Dateikopf geprüft (höchstens 250 Megapixel,
  unbearbeitet höchstens 50 Megapixel); sonst steht „Bild zu groß, nicht im PDF“ an der Stelle (Sammel-PDF, Exposé,
  Übergabeprotokoll). Fotos für Protokoll und Exposé werden beim Hochladen über 250 Megapixel abgelehnt,
  Unterschriften schon beim Setzen über 4096 px Kante bzw. 4 Megapixel.
- **Versuchsgrenzen auf der Konto-Seite:** zweiten Faktor einrichten und abschalten (gemeinsam mit der Anmeldung
  höchstens 10 Versuche in 15 Minuten), Passwort ändern (höchstens 5 Versuche in 15 Minuten).
- **AUTH_SECRET** braucht mindestens 32 Zeichen. In `production` startet die App sonst nicht (verständliche
  Meldung), in Entwicklung und Tests gibt es eine Warnung. **Vor dem Update prüfen:** Ein neuer Wert beendet alle
  Sitzungen und macht mit dem alten Wert verschlüsselte Geheimnisse unlesbar (docs/betrieb/sicherung.md).
- **Mieter nach dem Auszug:** Dokumente und Kontakte „für alle Mieter des Objekts“ sieht ein Mieter nur, solange sein
  Mietverhältnis läuft (bis einschließlich zum letzten Tag); Eigenes bleibt bis zur Sperre des Zugangs sichtbar.
- **Mieter-Link:** Ein Link einer Person mit eingeschränktem Zugriff wird beim Einlösen erneut geprüft (Mieter noch im
  Bereich, Konto ohne Zugänge außerhalb); sonst gilt er als ungültig.
- **Notiz am Eigentümer** nur noch für Administratoren in der Web-Oberfläche, nicht über REST, MCP oder Keys.
- **Absender für Begrenzungen:** maßgeblich ist der letzte Eintrag von `X-Forwarded-For` (genau ein eigener
  Reverse-Proxy davor), sonst `X-Real-IP`.
- **Lastgrenzen:** Textauszug aus PDFs höchstens 500 Seiten und 60 Sekunden (Teiltext mit Vermerk); höchstens zwei
  Exporte der Jahresmappe und vier TIFF-Vorschauen gleichzeitig (sonst „bitte erneut versuchen“, HTTP 429).
- **Sammel-PDF ohne aktive Inhalte:** Aus angehängten PDFs entfallen Seiten-Aktionen, Links, Formularfelder sowie
  Medien- und Datei-Annotationen; übrige Annotationen verlieren ihre Aktionen.
- **Gemischtes Eigentum:** Hat ein Wohnobjekt keine eigenen Anteile und gehören seine Einheiten verschiedenen
  Eigentümern, dürfen Personen mit eingeschränktem Zugriff die Einträge am Objekt lesen, aber nicht ändern (Entscheidung
  des Eigentümers „Alle lesen, nur du änderst“).
- Kleinere Texte für Personen mit eingeschränktem Zugriff (Gmail-Karte ohne Server-Hinweise und ohne Verweis auf
  Regeln, Startseite, „Bearbeiten“ an der Hausverwaltung nur mit Änderungsrecht).

### Betrieb und Härtung

Härtung des Betriebs aus dem Sicherheitsdurchgang (Docker, Compose, GitHub Actions).

> **Beim Aktualisieren beachten**
>
> - **Zu tun ist nichts außer dem üblichen Aktualisieren des Stacks** (Portainer: Pull and redeploy bzw. Branch
>   `deploy`). Die Datenbank, die Dokumente und die Dumps bleiben, wo sie sind; beim ersten Start übernimmt `backup` den
>   Ordner `backups/` samt alten Dumps (Eigentümer uid 1001, Rechte 700/600). Ablauf: `docs/betrieb/sicherung.md`,
>   „Update einer bestehenden Installation“.
> - `/api/health` antwortet nur noch `{"status":"ok"}` bzw. `{"status":"fehler"}` (200/503), ohne `datenbank` und
>   `version`. Wer eine Überwachung auf diese Felder eingestellt hat, prüft künftig nur den Statuscode.
> - Wer die Dumps auf dem Host nicht als root liest (Sicherungssoftware ohne root), braucht Leserecht über uid 1001.
> - Reverse Proxy: Die App nimmt künftig den **letzten** Eintrag von `X-Forwarded-For` als Absender. Mit genau einem
>   Proxy davor (Caddy, nginx, Synology, Traefik) ist nichts zu tun; nginx-Konfigurationen nach altem Beispiel
>   funktionieren weiter, empfohlen ist `proxy_set_header X-Forwarded-For $remote_addr;`. Steht noch ein Proxy davor
>   (z. B. Cloudflare): `docs/betrieb/reverse-proxy.md`, Abschnitt „Genau ein Reverse Proxy davor“.

- **Datenordner getrennt:** `app` und `worker` binden nur noch `${DATA_ROOT}/app` ein, `backup` nur `backups/` und
  `app/`, `db` nur `postgres/` (derselbe Ordner wie bisher, jetzt direkt als PGDATA). Dumps nur für den Eigentümer
  lesbar (umask 077, Ordner 700, Dateien 600).
- **Dienst `backup` ohne root:** übernimmt beim Start als root nur `backups/` und den Ordner `app/` selbst und läuft
  dann als uid 1001 (gosu). Anforderungen in `app/.backup` nur mit festem Namensmuster `request-[A-Za-z0-9_-]{1,64}`
  und nur als echte Dateien; Links werden nie verfolgt, Antwortdateien werden exklusiv neu angelegt; ist
  `app/.backup` selbst ein Link, bearbeitet `backup` nichts und meldet es.
- **Container gehärtet:** `no-new-privileges` und `cap_drop: [ALL]` für alle vier Dienste, zurück nur, was der Start
  braucht (`app`/`worker`: CHOWN, DAC_READ_SEARCH, KILL für docker-init, SETUID, SETGID; `backup`: dieselben ohne
  KILL; `db`: zusätzlich FOWNER). `app`, `worker` und `backup` mit schreibgeschütztem Dateisystem, `/tmp` (und bei
  `app` `.next/cache`) als tmpfs. Der Entrypoint legt `files/` und `.backup/` jetzt als uid 1001 an (kein
  DAC_OVERRIDE nötig).
- **Feste Versionen:** Basis-Images mit Tag und Digest (`node:24-alpine@sha256:…` im Dockerfile,
  `postgres:17-alpine@sha256:…` in den Compose-Dateien), Actions in `images.yml` auf volle Commit-SHA mit Version als
  Kommentar. Dependabot zusätzlich für `docker-compose` (ohne neue Postgres-Hauptversion).
- **Healthcheck ohne Einzelheiten:** `/api/health` ohne Version und Datenbank-Feld (Test `route.test.ts`); die Version
  sehen Angemeldete in der Oberfläche.
- **Entwicklung:** Die Entwicklungs-Datenbank (`docker-compose.dev.yml`) lauscht nur noch an `127.0.0.1` (wirkt beim
  nächsten `up`; der Container wird dabei neu angelegt, die Daten im Volume bleiben). `.gitignore` ohne
  Konfliktmarker.
- **Doku:** `docs/betrieb/reverse-proxy.md` (`X-Forwarded-For`, Caddy hinter Cloudflare mit `trusted_proxies`),
  `sicherung.md` (Rechte und Ordner, Update), `abhaengigkeiten.md` (feste Stände), `portainer.md`, `fehlersuche.md`.

## 0.2.40 – 21.12.2026

Eigener Zugang für Eigentümer (Teil 2 der Eigentümer): Personen mit eingeschränkter Sicht sehen nur eigene und
freigegebene Objekte.

- **Zugriff je Person** (Einstellungen › Zugang › Zugriff, nur Administratoren): „alles“ wie bisher oder
  „eingeschränkt“ mit den Eigentümern, für die die Person handelt, und Freigaben einzelner Wohnobjekte zum Lesen oder
  Bearbeiten; schon beim Einladen wählbar, mit Zusammenfassung „sieht 3 Objekte: …“. Am Eigentümer „Personen mit
  Zugang“, am Wohnobjekt „Wer sieht dieses Objekt“. Wirkt ab der nächsten Anfrage, auch für API-Keys.
- **Bereich:** Einheiten mit Anteil eines eigenen Eigentümers, Einträge am Objekt bei Eigentum am Objekt, freigegebene
  Objekte ganz; gehören in einem Objekt nur einzelne Einheiten, ist es eine Hülle (Stammdaten, Hausverwaltung,
  Kontakte, Energieausweis). Alles andere verhält sich wie nicht vorhanden – in allen Diensten, Seiten, REST und MCP,
  in Listen, Summen, Übersicht, Suche, Steuer-Report, Jahresmappe und Export.
- **Rechte:** Rolle als Obergrenze; ändern an eigenen und zum Bearbeiten freigegebenen Orten; an eigenen Orten
  zusätzlich löschen (nicht das Wohnobjekt), Mieter-Zugänge, KI-Auswertung und ein eigenes Gmail-Postfach (Konto;
  nur Post zu Adressen der eigenen Objekte, ohne Regeln). Neue Wohnobjekte gehören zu 100 % dem eigenen Eigentümer.
  E-Mail-Regeln bleiben für eingeschränkte Personen gesperrt. Keine Übernahme fremder Mieter-Konten über Links.
- **Oberfläche:** Knöpfe nach dem Recht am Ort (nur-lesen-Objekte ohne Bearbeiten), Konto „Ihr Zugriff“, Hilfe
  „Eingeschränkter Zugriff“. Test-Anmeldung zusätzlich als eingeladene Person (gleiche Schranke); Beispieldaten mit
  einer eingeschränkten Person für „Bernd Beispiel“.
- **Datenmodell** (Migration `zugang`, rein ergänzend): `Einladung.eingeschraenkt`, `EinladungEigentuemer`,
  `ObjektFreigabe`, `Email.abgerufenVonId`. Datenschutzerklärung (Fassung 7): Eigentümer und Miteigentümer mit eigenem
  Zugang.
- **Tests:** Vollständigkeits-Test aller Dienstfunktionen mit fremden Daten, REST über die Arten-Registry und alle
  MCP-Werkzeuge mit dem Key einer eingeschränkten Person, Positiv-Tests, Browser-Schritt.

## 0.2.39 – 21.12.2026

Mehrere Eigentümer bzw. Vermieter: Immobilien Dritter mitverwalten, Miteigentum in Prozent (Teil 1; der Zugang für
Eigentümer selbst folgt als Teil 2).

- **Neue Seite „Eigentümer“** (Navigation „Bestand“): Name oder Firma, Anschrift, vertreten durch, E-Mail, Telefon,
  Bankverbindung, Notiz und optional Steuer-ID bzw. Steuernummer – verschlüsselt gespeichert, nur für
  Administratoren auf der Detailseite sichtbar, nie in Listen, Suche, REST/MCP oder AuditLog. Detail mit allen
  Objekten und Einheiten samt Anteil. Anlegen, Ändern, Löschen (nur ohne Anteile) und Zuordnen nur Administratoren.
- **Karte „Eigentümer“** an Wohnobjekt und Einheit mit Dialog für alle Anteile des Ortes (laufende Summe, genau
  100 %, z. B. 33,33/33,33/33,34). Anteile an einer Einheit ersetzen die des Objekts; „Abweichend festlegen“ und
  „Auf Objekt zurücksetzen“.
- **Vermieter in Dokumenten:** neue Mietverträge (mehrere Vermieter gemeinsam, Konto für die Miete unter den
  Eigentümern mit IBAN wählbar, Vorgabe der erste mit IBAN), Kontakt-Vorschlag im Exposé, Übergabeprotokoll-PDF
  (Zeile „Vermieter“) und Mieterbereich (Karte „Ihr Vermieter“ mit Name, Anschrift, E-Mail, Telefon) nennen die
  Eigentümer der Einheit; ohne Eigentümer wie bisher die Angaben des Betreibers. Mietvertrag: neues Angaben-Feld
  `weitereVermieter` mit Vorgabe (alte Entwürfe bleiben lesbar); die Vorlagentexte bleiben wortgleich, nur der
  Vorspann sagt bei mehreren „nachfolgend gemeinsam „Vermieter““ und es gibt je Vermieter ein Unterschriftsfeld.
- **Einstellungen › Allgemein › Betreiber** (vorher „Vermieter“, Anker `#vermieter` unverändert): nur noch die
  Angaben des Betreibers für Impressum, Datenschutzerklärung und als Rückfall ohne Eigentümer; abweichende Angaben je
  Wohnobjekt entfallen zugunsten der Eigentümer.
- **Filter „Eigentümer“** (`?eigentuemer=`) in Wohnobjekten, Einheiten, Mietern und Finanzen (Buchungen, Darlehen,
  Grundsteuer). **Steuer-Report je Eigentümer** (auch CSV): Beträge mit seinem Anteil am jeweiligen Ort, ganze Cent
  ohne Rundungsverlust (die Reports aller Eigentümer ergeben zusammen den Gesamtreport), Anteil je Zeile, Kopf nennt
  den Eigentümer. Ohne Wahl unverändert.
- **Suche** findet Eigentümer (Name, Anschrift). **REST/MCP** nur lesen: `eigentuemer` (`liste_eigentuemer`,
  `get_eigentuemer`, mit Bankverbindung, ohne Steuer-ID); `get_wohnobjekt` und `get_wohnung` liefern `eigentuemer`
  mit Anteilen und Herkunft.
- **Migration `eigentuemer`** (rein ergänzend): Tabellen `Eigentuemer` und `Eigentumsanteil` (CHECK genau ein Ort,
  Anteil > 0 und ≤ 100). Bestand: jede abweichende Vermieter-Angabe eines Wohnobjekts wird ein Eigentümer mit 100 %
  an diesem Objekt, die Angaben für alle Wohnobjekte zusätzlich ein Eigentümer mit 100 % an allen übrigen Objekten.
- Datenschutzerklärung nennt die Kategorie „Eigentümer, deren Immobilien verwaltet werden“ (Fassung 6).
- **Belege nach Jahr je Eigentümer** (nach dem Zusammenführen mit 0.2.38): Wahl „Eigentümer“ (`eigentuemer`, auch im
  Export, in REST und MCP) zusätzlich zu Sicht, Jahr, Bereich und Filtern. Nur Objekte und Einheiten mit seinem
  Anteil; Einträge mit vollem Betrag und Anteil je Zeile, Summen mit seinem Anteil (gleiche Regel und Cent-Funktion
  wie der Steuer-Report, beide Sichten; Summe der Mappen aller Eigentümer = Gesamtmappe). Überschrift, Deckblatt,
  Übersicht (PDF/CSV), Dateiname (`Belege_2025_steuerlich_gesamt_Name.zip`) und AuditLog nennen den Eigentümer.
- Bekannte Grenzen: kein Zeitbezug der Anteile (Kauf/Verkauf im Jahr); Orte ohne Eigentümer zählen im Steuer-Report
  und in der Jahresmappe je Eigentümer bei niemandem (sie werden genannt); die Jahresliste der Mappe richtet sich
  nicht nach dem Eigentümer.

## 0.2.38 – 21.12.2026

Belege nach Jahr in zwei Sichten: „steuerlich“ und „angefallen“ getrennt (Wunsch des Eigentümers, Frage nach der
Jahresabrechnung).

- **Umschalter oben auf der Seite „Belege“**: *Steuerlich* (Vorgabe; Zu- und Abflussprinzip – Buchungen und ihre
  Belege im Jahr der Zahlung, Dokumente ohne Buchung im Jahr des Belegdatums mit „keine Zahlung erfasst“) und
  *Angefallen* (Dokumente nach Belegdatum, Abrechnungen im Abrechnungsjahr, Buchungen beim Jahr ihres Belegs mit
  „bezahlt am …“, ohne Beleg „nach Zahlungsdatum“; jeder Eintrag in genau einem Jahr). Jahresliste, Summen, Lücken
  und Export richten sich nach der Sicht.
- **Jahresabrechnung**: In der Sicht *Steuerlich* bleibt die Abrechnung als Nachweis im Abrechnungsjahr (Vermerk,
  dass Nachzahlung bzw. Guthaben im Jahr der Zahlung zählt, oder „keine Zahlung erfasst“) und steht zusätzlich im
  Jahr der Zahlung, wenn eine Buchung ein Dokument der Abrechnung als Beleg hat. § 35a-Posten zählen nur im
  Abrechnungsjahr; keine Buchung wird doppelt summiert.
- **Neue Lücke** (Sicht *Steuerlich*): Belege ohne erfasste Zahlung (Rechnungen ohne Buchung, Abrechnungen mit
  Ergebnis ≠ 0 ohne Zahlung).
- **Export** (ZIP, Sammel-PDF): Sicht im Dateinamen (`Belege_2025_steuerlich_…`), auf dem Deckblatt, in der Übersicht
  (Vermerke je Zeile) und im AuditLog-Eintrag.
- **REST/MCP** (`belege`, `get_belegmappe`, `liste_belege`): Parameter `sicht`; neue Felder `jahrNach`,
  `zahlungInAnderemJahr`, `ohneZahlung`, `nachweisZahlung`, `zahlungen`, `vermerke`, `luecken.belegeOhneZahlung`
  (`docs/api.md`).
- Beschreibungen von Buchungen in der Mappe über den Klapptext statt einzeilig gekürzt.
- Beispieldaten: Nachzahlung zur Hausgeldabrechnung 2025 im März 2026 (Abrechnungsdokument als Beleg) und eine
  Rechnung ohne Zahlung.
- Intern: Variablen umbenannt, die die Geheimnis-Suche von GitHub als „HashiCorp Vault Service Token“ meldete
  (Muster `s.` + 24 Zeichen); ein Test prüft die Quelltexte unter `src/` auf dieses Muster.

## 0.2.37 – 21.12.2026

Belege nach Jahr („Jahresmappe“) für Steuererklärung und Steuerberater – in der App und als ZIP oder Sammel-PDF.

- **Neue Seite „Belege“** (Navigation „Geld“, Einstieg „Belege nach Jahr“ auf der Seite eines Wohnobjekts und einer
  Einheit): Jahr (nur Jahre mit Einträgen, neuestes zuerst), Bereich (alle Objekte, Wohnobjekt mit Einheiten,
  Einheit mit Mietverhältnissen und Abrechnungen), Filter steuerrelevant / § 35a und nach Art. Je Jahr Summen
  (Einnahmen, Ausgaben, davon steuerrelevant, § 35a mit Lohnanteil aus Buchungen und aus Abrechnungsposten), Hinweise
  auf Lücken (Ausgaben ohne Beleg, Dokumente ohne Belegdatum) und Selbstnutzung, darunter Karten je Art: Buchungen,
  Rechnungen, Abrechnungen (mit ihren Dokumenten), Bescheide und Korrespondenz, Sonstiges – nach Datum, mit
  Kennzeichen und Verweisen zum Öffnen und Herunterladen. Beträge stehen voll da; die anteilige Rechnung bleibt beim
  Steuer-Report.
- **Jahr eines Eintrags:** Buchung nach Datum, Abrechnung und ihre Dokumente nach Abrechnungsjahr (auch bei Zeitraum
  über den Jahreswechsel), Beleg einer Buchung im Jahr der Buchung (Rechnung vom Dezember, bezahlt im Januar → neues
  Jahr), sonst Belegdatum, ersatzweise Tag des Hochladens („ohne Belegdatum“). Keine Schemaänderung: genutzt wird der
  vorhandene Beleg an der Buchung.
- **Export** der aktuellen Auswahl (nur Web-Sitzung ab Betrachter, Eintrag „exportieren“ im AuditLog): **ZIP**
  gestreamt mit Ordnern je Art, Dateinamen „JJJJ-MM-TT_Titel.ext“, `Uebersicht.pdf` und `Uebersicht.csv` (wie die
  CSV des Steuer-Reports, mit Schutz vor Formeln); **Sammel-PDF** mit Deckblatt, Übersicht mit Seitenangaben und den
  Belegen (PDF-Seiten angehängt, Bilder als Seiten). Nicht Einbettbares (Textdateien, verschlüsselte oder defekte
  PDFs, fehlende Dateien) steht mit „nicht im PDF enthalten, siehe ZIP“ in der Übersicht. Grenzen (ZIP 2000 Dateien
  bzw. 2 GB, PDF 300 Dateien bzw. 200 MB) mit klarer Meldung statt stillem Kürzen.
- **REST/MCP (nur lesen, auch Lese-Key):** Art `belege` – `GET /api/v1/belege?jahr=…` seitenweise mit Summen und
  Lücken, `GET /api/v1/belege/{jahr}` als Übersicht; MCP `liste_belege`, `get_belegmappe`. Kein Datei-Export über
  Keys.
- **Neue Abhängigkeit:** `@cantoo/pdf-lib` (MIT, gepflegte Fortführung von pdf-lib, das seit 2021 keine Versionen mehr
  bekommt) zum Anhängen von PDF-Seiten an das Sammel-PDF. Das ZIP schreibt die App selbst („store“, Prüfsumme über
  `zlib.crc32` aus Node), ohne weitere Abhängigkeit.
- Beispieldaten: Belege für zwei Jahre (Rechnungen als Beleg, Bescheid, Quittung als Foto, Zahlungsnachweis als
  Textdatei ohne Belegdatum, Rechnung vom Dezember bezahlt im Januar, Mieten des Vorjahres).
## 0.2.36 – 21.12.2026

Lange Freitexte in Listen aufklappbar, vor allem für die Handy-Ansicht.

- **Gekürzte Beschreibungen und Notizen:** In Listen stehen lange Freitexte höchstens drei Zeilen hoch; darunter
  klappt **mehr anzeigen** den ganzen Text auf, **weniger** wieder zu. Der Knopf erscheint nur, wenn der Text
  tatsächlich abgeschnitten ist (gemessen, auch nach Drehen oder Größenänderung). Ohne JavaScript bleibt der Text
  gekürzt lesbar; beim Drucken steht er ungekürzt. Neuer Baustein `Klapptext` (`src/components/ui/klapptext.tsx`).
- Eingesetzt bei: Buchungen (Finanzen, Finanzen am Ort, Steuer-Report), Dokumenten am Ort (die Notiz des Dokuments
  steht jetzt auch in der Liste), Abrechnungsposten (Verwaltung und Mieterbereich), Aufgaben und Verträgen (bisher
  fest auf zwei Zeilen ohne Aufklappen), Darlehen, Grundsteuer, Kontakten, Zählerständen, Selbstnutzung im
  Zeitstrahl und im Eingang (bisher zwei Zeilen). Die aufklappbaren Notizen auf Detailseiten bleiben unverändert.
- Hilfe (Kurzanleitung) und Funktionsdoku ergänzt.

## 0.2.35 – 20.12.2026

Nachzug zur Texterkennung: erkannter Text an die KI, Anstoß über MCP, TIFF-Dateien.

- **Erkannter Text an die KI:** Kann der KI-Endpunkt keine Dateien lesen (OpenAI-kompatible und lokale Modelle ohne
  „kann Dateien lesen“), geht bei Bildern und gescannten PDFs jetzt der **per Texterkennung gelesene Text** – mit dem
  Hinweis an das Modell, dass er Lesefehler enthalten kann (bisher: Ablehnung bei Bildern). Endpunkte mit Dateizugriff
  bekommen weiter die Datei, ohne den erkannten Text zusätzlich (genauer, und das Modell muss nicht zwischen Bild und
  womöglich falschem Text abwägen); gescannte PDFs gehen dort jetzt wieder als Datei statt als erkannter Text. Vor dem
  Senden steht am Dokument, **was** gesendet wird (Datei, ausgelesener Text oder „der per Texterkennung gelesene Text …
  kann Fehler enthalten“); am Ergebnis und am Vorschlag der Abrechnung „Grundlage war der per Texterkennung gelesene
  Text … am Original prüfen“. Fehlt der Text noch, kommt ein Hinweis statt eines sicher scheiternden Auftrags:
  Texterkennung abwarten, starten, nach einem Fehler erneut starten oder „auf diesem Server keine Texterkennung“. Eine
  Regel für Oberfläche, Dienst und Auswertung: `planeKiSenden` (`src/lib/ki-grundlage.ts`).
- **REST/MCP:** Dokumente tragen `kiGrundlage` (`DATEI`, `TEXT`, `TEXTERKENNUNG`) und bei erkanntem Text
  `kiHinweis`; `POST /api/v1/dokumente/{id}/ki-auswertung` antwortet ohne nötigen Text mit `422` und Hinweis.
- **Texterkennung über MCP:** neues Werkzeug `starte_texterkennung` (nur Schreib-Key, ein Dokument; Rechte und
  Ablehnungen wie `POST /api/v1/dokumente/{id}/texterkennung`, ohne Texterkennung auf dem Server Fehler 409). Ergebnis
  später über `get_dokument` (`texterkennung.status`). Kein Massen-Anstoß – der Nachlauf bleibt Administratoren in
  der Web-Oberfläche vorbehalten. MCP-Anweisungstext und docs/api.md ergänzt (dort auch der REST-Anstoß aus 0.2.34).
- **TIFF:** Uploads, Eingang/Teilen, Upload über REST/MCP und Mail-Anhänge nehmen TIFF an (`.tif`, `.tiff`; erkannt an
  `II*\0` bzw. `MM\0*`, kein BigTIFF; Größe wie sonst). Die Texterkennung liest TIFF – auch mehrseitig und mit
  LZW-, CCITT-G4- oder JPEG-Kompression, im Image geprüft – mit Seitenlimit und Zeitlimit je Seite wie bei PDFs;
  Seiten und Maße stammen aus dem Dateikopf (Schutz vor Pixelbomben auf jeder Seite). An die KI geht bei TIFF immer
  der erkannte Text (kein Endpunkt nimmt TIFF an). Browser zeigen TIFF nicht an: die Datei wird immer als Download
  ausgeliefert, die Seite des Dokuments zeigt eine **Vorschau der ersten Seite** (JPEG über sharp, eigene Route mit
  denselben Kopfzeilen); ohne sharp nur Herunterladen mit Hinweis. TIFF kann kein Foto, kein Grundriss und kein Foto im
  Übergabeprotokoll sein (die PDFs erwarten JPEG, PNG, WebP).
- **Image:** zusätzlich `tiff-tools` (etwa 0,5 MB; `tiffcp` löst die Seiten mehrseitiger TIFF). Image gemessen
  480,9 → 481,6 MB.
- **sharp in package.json:** als `optionalDependencies` in der Version der Lock-Datei (0.35.6, unverändert; Next bringt
  dieselbe mit). Im Image geprüft: lädt im Arbeitsverzeichnis der App, Worker-Bündel und Prisma-CLI unberührt, ohne
  sharp laufen Texterkennung und PDFs weiter.
- **Migration `textki`** (rein ergänzend): `Dokument.kiGrundlage` (Enum `KiGrundlage`).
- **Datenschutzerklärung:** unverändert (Begründung im Bericht des Pakets: „die Datei bzw. ihr ausgelesener Text“ umfasst
  den per Texterkennung ausgelesenen Text, der laut Abschnitt „Dokumente“ ebenfalls „ausgelesen“ heißt; Empfänger und
  Anlass bleiben gleich).
## 0.2.34 – 20.12.2026

Texterkennung (OCR) für gescannte PDFs ohne Textebene und Fotos von Schriftstücken, lokal im Worker.

- **Texterkennung beim Hochladen:** Ist der ausgelesene Text eines PDFs nahezu leer (unter 30 Zeichen je Seite) oder
  ist das Dokument ein Bild (JPEG, PNG, WebP; nicht Kategorie „Foto“ oder „Exposé“, keine Bilder unter 600 Pixel
  Kantenlänge), folgt ein eigener Job „texterkennung“: tesseract mit deutschen Sprachdaten und Lage-Erkennung, PDFs
  Seite für Seite über `pdftoppm`. Der Text steht am Dokument mit der Herkunft **„per Texterkennung“** (neues Feld
  `textQuelle`), ist durchsuchbar (Treffer tragen „Text per Texterkennung“) und geht wie anderer Text an die KI. Die
  Originaldatei bleibt unverändert. Gilt für Uploads, Eingang, Upload über REST/MCP und Mail-Anhänge (Bild-Anhänge
  bekommen dafür jetzt auch den Job „Text auslesen“).
- **Schutz:** Aufruf ohne Shell mit Argumentliste, schmale Umgebung (keine Geheimnisse an die Programme), Zeitlimit je
  Seite (`OCR_TIMEOUT_SECONDS`, 120 s) und je Lauf (8 Minuten), nur die ersten `OCR_MAX_PAGES` Seiten (20; vermerkt
  „nur die ersten N von M Seiten“), Dateien bis `OCR_MAX_MB` (25), Bilder höchstens 60 Megapixel (Maße aus dem
  Dateikopf), Seitenbilder höchstens 3508 Pixel Kantenlänge, Arbeitsordner im Temp-Ordner (immer gelöscht), immer nur
  ein Lauf, `nice -n 19` und ein Thread. Fehler am Dokument, höchstens zwei Versuche.
- **Ohne Programme** (Entwicklung unter Windows, Tests, ältere Images) oder mit `OCR_ENABLED=false`: Status
  „Texterkennung nicht verfügbar“, sonst ändert sich nichts.
- **Nachlauf für den Bestand:** Einstellungen › Automatik › **Texterkennung** (nur Administratoren) zeigt Dokumente
  ohne Text, davon geeignete, geplante, erkannte und gescheiterte (mit Meldung) und startet den Nachlauf. Der Worker
  reiht immer nur zwei Jobs gleichzeitig ein; mehrfach auslösbar ohne Doppeltes.
- **Am Dokument:** Abzeichen und Hinweis „per Texterkennung – kann Fehler enthalten“, Stand, Seiten, Fehler und
  „Texterkennung (erneut) starten“ (ab Bearbeiter; nicht bei Dokumenten mit Textebene).
- **REST/MCP:** Dokumente tragen `textQuelle` und `ocrStatus`, der Einzelabruf zusätzlich `texterkennung` (Status,
  Seiten, Hinweis, Fehler, Zeitpunkt) und bei erkanntem Text `textHinweis`. Anstoß je Dokument über
  `POST /api/v1/dokumente/{id}/texterkennung` (Schreib-Key, `202`, ohne Texterkennung `409`); über MCP nur lesen.
- **Image:** zusätzlich `tesseract-ocr`, `tesseract-ocr-data-deu`, `tesseract-ocr-data-osd`, `poppler-utils`
  (Alpine); nicht `ocrmypdf` (etwa 330 statt 70 MB, das PDF wird nicht neu geschrieben).
- **Migration `ocr`** (rein ergänzend): `Dokument.textQuelle`, `ocrStatus`, `ocrSeiten`, `ocrSeitenGesamt`,
  `ocrFehler`, `ocrAm`; vorhandener Text gilt als Auszug; CHECK `Dokument_textquelle_mit_text` und `Dokument_ocr_seiten`.
- **Datenschutzerklärung:** Satz zur Texterkennung (lokal, nichts geht nach außen), Fassung 5.
- Neue Variablen `OCR_ENABLED`, `OCR_MAX_PAGES`, `OCR_MAX_MB`, `OCR_TIMEOUT_SECONDS` (docs/betrieb/variablen.md);
  Fehlersuche und Hinweis zu Last und Dauer des Nachlaufs in docs/betrieb/fehlersuche.md; Hilfe-Abschnitt
  „Texterkennung“; Beispieldaten mit einem erzeugten gescannten Brief.
## 0.2.33 – 20.12.2026

- **Mail-Import ohne Signaturbilder:** Eingebettete Bilder (Signaturen, Logos, Symbole, Zählpixel) werden kein
  Dokument mehr. Ursache bisher: Bilder, die Outlook/Exchange oder eine zitierende Antwort mit
  `Content-Disposition: attachment` sendet, obwohl der HTML-Teil sie per `cid:` anzeigt, galten als Anhang – dazu
  kam jedes Signaturbild in jeder Antwort erneut. Regel: lesbare Bilder unter 4 KB immer; sonst Bilder mit Merkmal
  (inline, `cid:`-Verweis, Content-ID ohne „attachment“, Outlook-Name image001.png) bis 400 px längste Kante (ohne
  lesbare Maße bis 50 KB). Größere Bilder bleiben Anhänge (eingefügte Fotos, Handyfotos aus Apple Mail).
  Übersprungenes steht aufklappbar an der E-Mail.
- **Doppelte Anhänge:** Liegt derselbe Inhalt am selben Ort schon als Dokument, entsteht kein zweites; die E-Mail
  verweist auf das vorhandene (auch innerhalb derselben Mail und bei weitergeleiteten PDFs). An einem anderen Ort
  wird wie bisher abgelegt, mit Hinweis. Das Ergebnis des Abrufs zählt nicht abgelegte Bilder und schon vorhandene Anhänge.
- **Postfach › Bereinigen** (nur Administratoren): Vorschau der Signaturbilder im Bestand (klein oder dasselbe Bild in
  mindestens drei E-Mails) und doppelter Dokumente am selben Ort, mit Bildchen, Auswahl und Bestätigung. Verwendete
  oder bearbeitete Dokumente sind nie dabei; gelöscht wird über den vorhandenen Weg (AuditLog, Datei bleibt, solange
  ein anderes Dokument sie nutzt), an der E-Mail bleibt ein Vermerk. Nicht über REST/MCP.
- **REST/MCP: Blättern statt stillem Abschneiden.** `liste_dokumente` / `GET /api/v1/dokumente` und `liste_emails` /
  `GET /api/v1/emails` liefern jetzt ein Objekt `{ eintraege, gesamt, offset, anzahl, weiter, hinweis }` mit den
  Filtern `offset` und `anzahl` (bisher eine Liste, nach 200 Einträgen ohne Hinweis abgeschnitten; E-Mails waren gar
  nicht blätterbar). **Änderung der Antwortform:** Programme, die eine Liste erwarten, lesen `eintraege`. Neue Filter:
  Dokumente `von`, `bis`, `ohneText`, `ausEmail`, `suche`; E-Mails `von`, `bis`, `absender`, `suche`. Buchungen,
  Aufgaben und Verträge (schon mit `seite`) tragen zusätzlich `hinweis`. MCP-Anweisungstext und Werkzeugbeschreibungen
  nennen die Antwortform.
- Beispieldaten: eine Outlook-artige Antwort mit Signaturbild und erneut angehängtem Wirtschaftsplan, ein als Anhang
  gesendetes Logo und eine doppelt hochgeladene Hausordnung (Kandidaten der Bereinigung).
## 0.2.32 – 20.12.2026

- **Notizen zum Aufklappen:** Die Notiz an Wohnobjekt, Einheit, Mietverhältnis, Hausverwaltung, Abrechnung und Dokument
  steht nicht mehr in voller Länge zwischen den Stammdaten, sondern als eigener Block darunter: eingeklappt mit einer
  Zeile Vorschau, ein Klick zeigt den ganzen Text. Leere Notizen erscheinen nicht.

## 0.2.31 – 20.12.2026

- **Buchung an einer selbst genutzten Einheit:** Ist die Einheit am Buchungsdatum selbst genutzt, ist „Steuerrelevant“
  (zählt für die Vermietung) zunächst nicht angehakt; der Haken lässt sich setzen. § 35a bleibt davon unabhängig.
  Bestehende Buchungen ändern sich nicht.

## 0.2.30 – 20.12.2026

Exposé für die Neuvermietung: Fotos, Grundriss, Angaben und Energieausweis an der Einheit, daraus ein PDF zum
Herunterladen. Kein öffentlicher Link; 3D-Modelle baut die App nicht, ein externer Rundgang lässt sich verlinken.

### Bestand

- **Reiter „Exposé“** an jeder Einheit: **Fotos** hochladen (mehrere auf einmal, am Handy aus Kamera oder Galerie,
  höchstens 40), Reihenfolge ändern, **Titelbild** wählen, Bildunterschrift ändern, entfernen. Fotos sind Dokumente
  der neuen Kategorie **Foto** an der Einheit (nur JPEG, PNG, WebP) und stehen nicht mehr in der Dokumentenliste.
- **Grundriss** (neue Kategorie, Bild oder PDF) mit Vorschau; der gewählte erscheint im Exposé – nur als Bild
  (Hinweis bei einem PDF-Grundriss).
- **Angaben fürs Exposé:** Überschrift, Objektbeschreibung, Ausstattung (Text, feste Merkmale wie Balkon,
  Einbauküche, Keller, Aufzug, barrierearm … und eigene Punkte), Lage, Sonstiges, Kaltmiete, Nebenkosten, Kaution,
  frei ab, Kontakt, Link auf einen 3D-Rundgang (nur https). Vorschläge aus den Daten: Miete aus dem letzten
  Mietverhältnis, Kontakt aus den Vermieter-Angaben, Überschrift aus Zimmern, Art und Ort.
- **Energieausweis** (Pflichtangaben für Immobilienanzeigen nach § 87 GEG): Art, Endenergiekennwert, wesentlicher
  Energieträger, Baujahr, Effizienzklasse, gültig bis oder „liegt noch nicht vor“. Er gilt für das Gebäude: bei
  Wohnungen am Wohnobjekt (auch auf dessen Seite), bei einem Haus an der Einheit; Stellplätze brauchen keinen.
- **Exposé erzeugen (PDF):** Titelseite mit Titelbild und Eckdaten, Beschreibung, Ausstattung, Fotos, Grundriss,
  Energieausweis, Rundgang als Link und QR-Code, Kontakt, Stand. Ohne Angaben zu Mietern. Fehlen Pflichtangaben
  aus dem Energieausweis, zeigt die App vorher einen deutlichen Hinweis (erzeugen geht nach Bestätigung trotzdem).
  Das PDF wird heruntergeladen und als Dokument der neuen Kategorie **Exposé** an der Einheit abgelegt (nicht für
  Mieter freigegeben). Für Stellplätze ein schlichtes Exposé ohne Energieausweis.

### PDFs

- Fotos im Exposé und im **Übergabeprotokoll** werden verkleinert, nach der Kamera-Drehung ausgerichtet und WebP
  umgewandelt (bisher unverkleinert bzw. WebP als Platzhalter). Dafür dient `sharp`, das Next.js schon mitbringt –
  keine neue Abhängigkeit; fehlt es, bleibt es beim bisherigen Verhalten.

### Schnittstellen

- REST und MCP: neue Arten `exposes` (Id = Id der Einheit; `get_expose`, `create_expose`, `update_expose`) und
  `energieausweise` – ein KI-Assistent kann so den Beschreibungstext aus den Daten vorschlagen und eintragen. Fotos
  und Grundriss über die vorhandenen Upload-Wege mit Kategorie `FOTO` bzw. `GRUNDRISS`. Das PDF erzeugt nur ein
  Mensch in der Web-Oberfläche. Dokument-Kategorien `FOTO`, `GRUNDRISS`, `EXPOSE`.

### Rechtliches

- Datenschutzerklärung (Fassung 4): Fotos und Grundrisse der Einheiten und Exposés unter den gespeicherten
  Dokumenten; Hinweis, dass Fotos bewohnter Einheiten Gegenstände der Bewohner zeigen können und die App Exposés
  nicht veröffentlicht.

### Technik

- Migration `expose` (rein ergänzend): Tabellen `Expose` und `Energieausweis` (CHECK: genau ein Ort, Angaben nur bei
  vorliegendem Ausweis, Klasse A+ bis H, Beträge ≥ 0), Enum-Werte `FOTO`, `GRUNDRISS`, `EXPOSE`.
- Hilfe-Abschnitt „Exposé für die Neuvermietung“ (`/hilfe#expose`), Beispieldaten (leere „Whg. 2“ mit Fotos,
  Grundriss und Angaben; Bilder per Code erzeugt), Funktionsdoku, Browser-Durchlauf (Foto, Angaben,
  Energieausweis, PDF).

## 0.2.29 – 20.12.2026

Neben Wohnungen gibt es Häuser und Stellplätze; Wohnobjekte haben eine Angabe zur WEG; selbst genutzte Zeiträume
werden getrennt von Mietverhältnissen erfasst und zählen nicht zum Steuer-Report für Vermietung.

### Bestand

- **Einheiten:** Jede Einheit hat eine Art – **Wohnung** (Standard, alle bisherigen), **Haus** (mit
  Grundstücksfläche) oder **Stellplatz / Garage** (ohne Wohnfläche und Zimmer). Navigation und Liste heißen jetzt
  **Einheiten** (Adresse `/wohnungen` bleibt), mit Filtern nach Art und Nutzung; Überschriften, Brotkrumen und
  Knöpfe nennen die Art („Haus bearbeiten“, „Einheit anlegen“).
- **WEG am Wohnobjekt:** Schalter „Wohnungseigentümergemeinschaft (WEG)“. Alle bestehenden Wohnobjekte gelten als
  „mit WEG“ – es ändert sich nichts. Ohne WEG entfallen Miteigentumsanteil, Nummer laut Teilungserklärung und eine
  neue Hausgeld-Abrechnung; vorhandene Angaben und Abrechnungen bleiben sichtbar und änderbar.
- **Haus anlegen** unter Wohnobjekte: selbstständiges Haus in einem Schritt (Wohnobjekt ohne WEG mit einer Einheit
  „Haus“), optional „selbst genutzt ab“. Häuser in einer WEG sind Einheiten der Art Haus im Wohnobjekt.
- **Selbstnutzung:** im Reiter „Mietverhältnisse und Nutzung“ Zeiträume eintragen, ändern, löschen; keine
  Überschneidung mit Mietverhältnissen (in beiden Richtungen geprüft). Zustand heute: vermietet, selbst genutzt
  oder leer – in Übersicht, Wohnobjekten, Einheiten, Suche und über REST/MCP; selbst genutzt zählt nicht als leer.
- **Stellplatz:** vermietbar; der Mietvertrag-Mustertext (Wohnraum) wird dafür nicht angeboten (Hinweis), das
  Übergabeprotokoll beginnt mit dem Raum „Stellplatz / Garage“. Bei einem Haus setzt der Mietvertrag „das Haus“ ein.

### Finanzen und Abrechnungen

- **Steuer-Report:** Ausgaben und erfasste Grundsteuer einer Einheit zählen taggenau nur für die Tage ohne
  Selbstnutzung (Betrag × Tage ÷ Tage des Jahres), Einnahmen voll; Hinweis je Einheit und an der Buchung („anteilig
  von …“). Neuer Teil für selbst genutzte Einheiten: Posten der Hausgeldabrechnungen mit Kennzeichen **§ 35a EStG**
  (haushaltsnahe Dienstleistung, Handwerkerleistung) mit Lohnanteil und Summen – ohne Steuerberechnung. CSV ebenso.
- **Posten** einer Abrechnung tragen optional das § 35a-Kennzeichen und den Lohnanteil; die KI-Auswertung schlägt es
  vor, wenn die Abrechnung es ausweist.
- Eine Nebenkostenabrechnung an Mieter darf keinen selbst genutzten Zeitraum enthalten; Hausgeld gibt es auch für
  selbst genutzte Einheiten.

- **§ 35a an Buchungen:** Ausgaben tragen optional das Kennzeichen haushaltsnahe Dienstleistung bzw.
  Handwerkerleistung mit Lohnanteil (höchstens der Betrag) – etwa die Handwerkerrechnung für eine PV-Anlage am selbst
  genutzten Haus. Unabhängig vom Haken „steuerrelevant“ (der gilt der Vermietung); der Dialog bietet das Feld nur an,
  wenn die Einheit im Jahr der Buchung selbst genutzt ist, am Wohnobjekt nur bei genau einer Einheit. Kennzeichen
  „§ 35a“ in der Liste; im Steuer-Report stehen solche Buchungen neben den Posten der Hausgeldabrechnungen mit
  Summen je Kennzeichen, auch für ein selbstständiges Haus ohne WEG. CSV: zusätzliche letzte Spalte „Herkunft“ und
  Summenzeilen im § 35a-Abschnitt.
- **Buchungen am Objekt mit genau einer Einheit** (selbstständiges Haus) zählen im Steuer-Report wie Buchungen dieser
  Einheit: Ausgaben taggenau anteilig („anteilig von …“), eine Grundsteuer-Buchung am Objekt ersetzt die erfasste
  Grundsteuer. Bei mehreren Einheiten bleibt es beim Hinweis.

### Mietvertrag

- **Vorlage 1.1** mit Mietsache „Haus“: „das Haus … auf dem Grundstück …“, mitvermietet das ganze Grundstück oder
  ein beschriebener Teil (mit Fläche), und ein Paragraph „Garten, Wege und Wartung“ für Gartenpflege, Reinigung und
  Winterdienst sowie Schornsteinfeger und Wartung – je „keine Regelung“, „der Mieter“ oder „der Vermieter“; was der
  Mieter übernimmt, wird nicht zusätzlich umgelegt. Warnung, wenn der Mieter die Wartung selbst beauftragen soll.
  Neue Entwürfe für Häuser nutzen die Art „Haus“ (statt „Anderes: das Haus“); Texte für Wohnungen bleiben gleich.
  Erzeugte Verträge bleiben unverändert.

### Schnittstellen

- REST und MCP: `art`, `grundstuecksflaecheQm`, `nutzung` an Wohnungen, `weg` an Wohnobjekten, neue Art
  `selbstnutzungen` (`liste_/get_/create_/update_selbstnutzung`), `selbstGenutzt` in der Übersicht, § 35a-Felder an
  Posten und an Buchungen (`steuerermaessigung`, `lohnanteilCent`). Migrationen `haeuser` und `steuer` (rein
  ergänzend).

## 0.2.28 – 20.12.2026

Die Einstellungen sind in Bereiche mit eigener Adresse gegliedert; „Gmail verbinden“ nennt bei Fehlern den Grund;
der Gmail-Abruf bleibt unter der Grenze je Minute und setzt nach einer Begrenzung fort; E-Mail-Regeln lassen sich
bearbeiten.

### Einstellungen

- Reiter statt einer langen Seite: **Allgemein** (`/einstellungen`: Vermieter, App), **Zugang**
  (`/einstellungen/zugang`: Personen und Einladungen), **Automatik** (`/einstellungen/automatik`: Gmail, KI),
  **Schnittstellen** (`/einstellungen/schnittstellen`: API-Keys, Verbinden) und **AuditLog**
  (`/einstellungen/audit`). Am Handy lässt sich die Reiterleiste waagerecht schieben.
- Rechte wie bisher: Allgemein und Schnittstellen für alle Rollen der Verwaltung, Zugang, Automatik und AuditLog nur
  für Administratoren – andere Rollen sehen diese Reiter nicht und bekommen unter der Adresse „nicht gefunden“.
- Alte Lesezeichen wie `/einstellungen#gmail` oder `#personen` führen zum neuen Bereich; `#vermieter` und `#app`
  bleiben auf Allgemein. Jede Seite lädt nur noch ihre eigenen Daten.

### Gmail

- **Gmail verbinden** unterscheidet die häufigen Ursachen und zeigt je einen festen Text mit Abhilfe: Häkchen „E-Mails
  ansehen“ nicht gesetzt, Gmail API im Google-Projekt nicht aktiviert, kein Refresh-Token, Client-Id/Secret falsch,
  Weiterleitungs-URI nicht eingetragen (mit der eigenen Adresse), Code nicht angenommen. Alles andere bleibt „Einzelheiten
  im Server-Log“. Von Google wird weiterhin nichts gespiegelt; der Abruf im Worker verhält sich wie bisher.
- Der Gmail-Abschnitt sagt, woher die gesuchten Adressen kommen, und verweist für weitere Adressen oder Domains auf
  **Postfach › Regeln**.
- **Abruf und Ratenbegrenzung:** Der Abruf hält von sich aus Abstand (höchstens die Hälfte der 6.000 Quota-Einheiten
  je Nutzer und Minute laut Gmail-Dokumentation; eine Nachricht kostet 60, eine Liste 5, ein Anhang 20 Einheiten) und
  dauert höchstens 6 Minuten je Lauf. Antwortet Google trotzdem mit 429 oder 403 `rateLimitExceeded`/
  `userRateLimitExceeded`/`RESOURCE_EXHAUSTED`, wartet er (Retry-After bzw. 2, 4, 8, 16 s) und versucht es bis zu
  fünfmal; hilft das nicht, wird der Job zurückgestellt statt endgültig abgebrochen. Tägliche Grenzen
  (`dailyLimitExceeded`, `quotaExceeded`) werden nicht wiederholt.
- Bricht ein Lauf ab, steht der Teilfortschritt im Ergebnis („12 neu, …, Abruf wird fortgesetzt“) statt des alten
  Ergebnisses; der nächste Lauf macht weiter. Bei Ratenbegrenzung steht dort ein fester Text („Google begrenzt die
  Zahl der Abrufe je Minute; der Abruf wird automatisch fortgesetzt.“) statt der Meldung von Google.
- Betrieb: Fehlersuche um eine Tabelle „Gmail verbinden“ und eine Zeile zur Ratenbegrenzung ergänzt.

### Postfach

- E-Mail-Regeln lassen sich mit dem Stift **bearbeiten** (Adresse bzw. Domain und Ort; ab Bearbeiter, mit Version).
  Auf Wunsch werden vorhandene Mails des neuen Musters gleich zugeordnet; von Hand zugeordnete bleiben, Mails der
  bisherigen Adresse bleiben, wo sie sind. Eine geänderte Adresse holt der nächste Abruf für den Importzeitraum nach.
- Hilfe: „E-Mails aus Gmail“ ergänzt (Regeln bearbeiten, weitere Adressen, Fehler beim Verbinden); die Wege zu den
  Einstellungen in allen Hilfe-Abschnitten auf die neue Gliederung angepasst.
## 0.2.27 – 20.12.2026

Die Oberfläche wird vor jedem Image im Browser durchgespielt; dazu `npm audit` im Workflow und zwei Korrekturen
für schmale Bildschirme.

### Entwicklung und Betrieb

- **Browser-Durchlauf** `npm run test:browser` (Playwright, `e2e/`, nicht Teil von `npm test`): Test-Anmeldung als
  Admin, Wohnobjekt, Wohnung und Mietverhältnis anlegen, Dokument hochladen und für Mieter freigeben,
  Übergabeprotokoll aufnehmen und mit Unterschriften auf Papier abschließen, Listen „Wohnungen“ und „Mieter“,
  Einladungslink, Passwort setzen und Anmeldung als Mieter mit Mieteransicht. Jede Seite ohne CSP-Verstöße und
  Konsolenfehler. Läuft gegen `DATABASE_URL` (Name auf `_dev`), legt Datensätze mit eindeutigen Namen an.
- Workflow `images.yml`: neuer Job **Browser-Durchlauf** (eigene Datenbank `immo_dev`); das Image entsteht nur, wenn
  Prüfungen und Durchlauf grün sind. Im Job „Prüfen“ neu `npm audit --omit=dev --audit-level=high`.
- `npm audit` meldete die ReDoS-Lücke GHSA-7589-6fvf-x4pw in `effect` 3.20.0 (über `prisma` → `@prisma/config`, auch
  in der Prisma-CLI des Images). Behoben mit `overrides` auf `effect` ^3.22.6; die Prisma-CLI im Image übernimmt die
  `overrides` aus `package.json`.
- Test-Mieter für die Entwicklung: `scripts/test-mieter.ts <email> <passwort>` legt einen Mieter mit Zugang an bzw.
  setzt sein Passwort zurück – nur mit derselben Schranke wie die Test-Anmeldung. Der Skill `ansehen` meldet sich
  damit über `--als mieter` als Mieter an (`.claude/skills/projekt.json`, `ansehen.anmeldungen`).

### Oberfläche

- Mieter-Bereich, Dokumente: Titel und Angaben brechen am Handy um, statt abgeschnitten zu werden (Datum war nicht
  zu sehen).
- Übergabeprotokoll-Ansicht: Am Handy steht die Lage eines Zählers unter der Art; der Zählerstand rutschte vorher aus
  dem Bild.
- Rückfrage-Dialoge ohne Formular (z. B. „Protokoll abschließen?“): Abstand zwischen Text und Knöpfen.
## 0.2.26 – 20.12.2026

Betrieb: Dependabot hält die Abhängigkeiten aktuell; die Funktionsdoku (PDF für Außenstehende) entsteht per Befehl
aus dem Repository, mit Beispieldaten und frischen Bildern.

### Behoben

- **Gmail-Abruf brach mit „Ungültige Id von Gmail“ ab**, sobald eine Mail einen Anhang hatte: Die Längenprüfung
  ließ für Anhang-Ids nur 200 Zeichen zu, echte Ids von Gmail sind mehrere hundert Zeichen lang. Neu bis 4000
  Zeichen, weiterhin nur base64url-Zeichen. Aufgefallen beim ersten Abruf gegen ein echtes Postfach; der
  nachgestellte Google-Dienst der Tests lieferte kurze Ids.

### Betrieb

- **Dependabot** (`.github/dependabot.yml`): montags npm, GitHub Actions und das Basis-Image im `Dockerfile`, alle PRs
  gegen `aufbau`. Minor und Patch je Ökosystem in einer Sammel-PR, zusammengehörige Pakete (Prisma, Next, React, MCP)
  gemeinsam, offene PRs begrenzt (5/3/2). `next-auth` (festgenagelte Beta) und neue Node-Hauptversionen sind
  ausgenommen. Umgang mit den PRs: `docs/betrieb/abhaengigkeiten.md`.

### Entwicklung

- **`npm run beispieldaten`**: legt erfundene Beispieldaten in die Entwicklungs-Datenbank – zwei Wohnobjekte,
  Wohnungen, Mietverhältnisse, Kontakte, Zähler mit Ständen, Abrechnungen mit Dokumenten, E-Mails, Aufgaben,
  Verträge, Finanzen, Übergabeprotokolle (abgeschlossen auf Papier und Entwurf), Mietvertragsentwurf und einen
  Zugang für eine Beispiel-Mieterin. Nur wenn der Datenbankname auf `_dev` endet und `NODE_ENV` nicht `production`
  ist; alles über die Dienste (Prüfungen und AuditLog wie in der App); mehrfach aufrufbar.
- **`npm run doku`**: Beispieldaten, Bilder mit Playwright über einen eigenen Entwicklungsserver (als Test-Admin und
  als Mieterin), daraus das PDF `doku/Immobilienverwaltung-Funktionen-<version>.pdf` (Ordner ignoriert). Kein
  Abschnitt wird über einen Seitenwechsel getrennt. Inhalt gegen den Stand geprüft: neu sind die KI-Endpunkte,
  das Übergabeprotokoll und der Dokument-Upload über MCP, die KI-Auswertung über REST, der zweite Faktor und die
  Sicherung vor jeder Schemaänderung; Abschnitte 8 und 9 haben jetzt Bilder.
- `holeTestAdmin` (Test-Anmeldung) ist für die Beispieldaten herausgelöst; Verhalten unverändert.

## 0.2.24 – 20.12.2026

Ein KI-Assistent kann Übergabeprotokolle als Entwurf über MCP und REST eintragen, z. B. aus einem alten
Papierprotokoll. Abschließen geht weiter nur in der App – neu auch mit „Unterschriften liegen auf Papier vor“.

### Schnittstellen

- Neue MCP-Werkzeuge (nur mit Schreib-Key): **create_uebergabeprotokoll** (Entwurf am Mietverhältnis mit Art, Datum,
  Anwesenden, Räumen mit Zustand und Mängeln, Schlüsseln, Zählerständen und Bemerkungen in einem Aufruf) und
  **update_uebergabeprotokoll** (nur Entwürfe, mit `base_version`; Räume, Schlüssel und Zählerstände ersetzen jeweils
  die ganze Liste). **get_uebergabeprotokoll** liefert den vollständigen Entwurf zur Kontrolle.
- Fotos: `anfordern_dokument_upload` und `upload_dokument` mit dem neuen Ziel `uebergabeprotokollId` (optional
  `raumIndex`, `beschriftung`) – mit den Grenzen für Protokoll-Fotos (JPEG, PNG, WebP, 25 MB, 40 je Protokoll).
- REST: `POST`/`PATCH /api/v1/uebergabeprotokolle`, `POST /api/v1/uebergabeprotokolle/{id}/fotos`.
- Abschließen, Unterschreiben, Fotos entfernen, Verwerfen und Löschen gibt es über Schnittstellen nicht; die
  Server-Anweisungen und Werkzeugbeschreibungen sagen: „Der Assistent legt den Entwurf an; ein Mensch prüft und
  schließt ihn in der App ab.“ Ein abgeschlossenes Protokoll ist auch für Keys unveränderlich.

### Oberfläche

- Per Key eingetragene Entwürfe sind am Mietverhältnis und auf der Protokollseite als „von Assistent/Programm
  eingetragen – bitte prüfen“ gekennzeichnet (aus dem Änderungsprotokoll).
- Abschließen mit **Unterschriften liegen auf Papier vor**: Hinweis (Pflicht), Datum, optional der Scan am
  Mietverhältnis; Ansicht und PDF zeigen „Auf Papier unterschrieben am … (siehe Dokument …)“ statt der Unterschriften.
- Hilfe: „Zähler und Übergabeprotokoll“ und „API-Keys, REST und MCP“ mit dem Ablauf für den Assistenten.

### Datenbank

- Migration `protokoll_mcp`: drei Spalten für die Unterschriften auf Papier; die Prüfbedingung für abgeschlossene
  Protokolle erlaubt sie (nur gelockert).

### Rechtliches

- Datenschutzerklärung und Nutzungsbedingungen nennen das Eintragen von Übergabeprotokoll-Entwürfen durch Programme
  und KI-Assistenten (Fassung 3).

## 0.2.23 – 20.12.2026

Zwei neue Listen im Bestand: alle Wohnungen und alle Mieter auf einen Blick.

### Oberfläche

- Die Spalte „Mieter“ beider Listen sortiert nach dem **Nachnamen** (letztes Wort des Namens; Firmen und Namen mit Komma wie erfasst).
- **Wohnungen** (`/wohnungen`): alle Wohnungen über alle Wohnobjekte mit Lage, Wohnfläche und aktuellem Mieter
  („nicht vermietet“, bei künftigem Beginn „ab TT.MM.JJJJ“); oben Anzahl, davon vermietet und leer, Summe der
  Wohnfläche. Filter Wohnobjekt und vermietet/leer, Sortierung nach Wohnobjekt, Wohnung, Fläche oder Mieter per Klick
  auf die Spaltenüberschrift. Zeile führt zur Wohnung, der Mieter zum Mietverhältnis.
- **Mieter** (`/mieter`): eine Zeile je Mietverhältnis – wer von wann bis wann in welcher Wohnung wohnt oder
  gewohnt hat, mit Abzeichen „aktuell“, „früher“ oder „künftig“ und Kaltmiete. Filter Status (Standard aktuell),
  Wohnobjekt und Name; Sortierung nach Mieter, Wohnung oder Beginn. Zeile führt zum Mietverhältnis.
- Filter und Sortierung stehen in der Adresse (als Lesezeichen speicherbar); Namen mit Umlauten werden deutsch
  sortiert. Beide Seiten in der Navigation unter „Bestand“; auf der Übersicht führen die Kacheln „Wohnungen“ und
  „Vermietet / leer“ dorthin.

### Schnittstellen

- Die **Freigabe für Mieter** ändert nur noch ein Mensch in der Web-Oberfläche (Entscheidung des Eigentümers):
  `PATCH /api/v1/dokumente/{id}`, der Upload über REST und das MCP-Werkzeug `update_dokument` nehmen `fuerMieter`
  nicht mehr an (`400`, unbekanntes Feld); der Dienst lehnt eine Angabe über einen API-Key zusätzlich ab (`403`).
  Lesen bleibt.

## 0.2.22 – 20.12.2026

Ein KI-Assistent kann Dokumente über MCP hochladen, lesen und selbst zuordnen.

### Schnittstellen

- Neue MCP-Werkzeuge (nur mit Schreib-Key): **anfordern_dokument_upload** liefert eine einmalige Upload-Adresse
  (10 Minuten, genau einmal, höchstens 25 MB) samt `curl`-Befehl – die Datei geht direkt vom Rechner zur App, nicht
  durch das Modell; **upload_dokument** legt selbst geschriebenen Text oder sehr kleine Dateien (Base64, höchstens
  1 MB) ab; **liste_eingang**, **get_eingang** (mit Text der Datei) und **ordne_eingang_zu**.
- Ohne Ziel landet die Datei im Eingang der Person, der der Key gehört; mit Ziel (Wohnobjekt, Wohnung,
  Mietverhältnis oder Abrechnung samt Titel, Kategorie, Datum, Rolle) direkt als Dokument – mit denselben Prüfungen
  wie beim Upload in der Oberfläche. Die Server-Anweisungen beschreiben den Ablauf; im Zweifel bleibt die Datei im
  Eingang.
- REST: `GET/POST /api/v1/eingang`, `GET /api/v1/eingang/{id}?text=1`, `POST /api/v1/eingang/{id}/zuordnen`.
- Sicherheit: Token nur als Prüfwert gespeichert, nie im Änderungsprotokoll; unbekannte, abgelaufene und benutzte
  Adressen bekommen dieselbe Absage; Fehlversuche und Anfragen je Absender begrenzt. Kein Laden von fremden
  Adressen, kein Löschen oder Verwerfen über MCP, Neues ist nie für Mieter freigegeben.

### Rechtliches

- Datenschutzerklärung und Nutzungsbedingungen nennen das Hochladen und Zuordnen durch Programme und
  KI-Assistenten (Fassung 2). Ein Test wacht über Cookies, Browser-Speicher und Abrufe nach außen.

## 0.2.21 – 19.12.2026

Datenschutz, Nutzungsbedingungen und Impressum als öffentliche Seiten.

### Rechtliches

- Drei Seiten ohne Anmeldung: **/datenschutz**, **/nutzungsbedingungen** und **/impressum** (für Suchmaschinen
  gesperrt). Google verlangt die ersten beiden für den OAuth-Zustimmungsbildschirm.
- Die Texte beschreiben, was diese Installation tut, und folgen dem Stand: eingerichtete Anmeldewege, Gmail
  verbunden (bzw. früher abgerufene E-Mails gespeichert, mit Zusage „Limited Use“), wirksame KI als fremder Dienst
  oder im eigenen Netz (ohne Namen und Adresse), API-Keys/MCP, Mieter als eigene Gruppe, Cookies und Speicher im
  Browser, Speicherdauer und Sicherungen. Stand und Fassung stehen auf jeder Seite.
- Betreiber sind die Vermieter-Angaben für alle Wohnobjekte (Name, Anschrift, vertreten durch, E-Mail, Telefon –
  nie die Bankverbindung). Ohne Angaben steht im Impressum ein deutlicher Hinweis; unter **Einstellungen › Vermieter**
  sehen Administratoren, wenn Angaben oder die E-Mail-Adresse fehlen.
- Links auf der Anmeldeseite, den Einladungs- und Zwei-Faktor-Seiten, unten in der Seitenleiste und im
  Mieter-Bereich. Neuer Hilfe-Abschnitt „Datenschutz, Nutzungsbedingungen und Impressum“.

## 0.2.20 – 19.12.2026

Hilfe übersichtlich, „Als App installieren“ als Knopf.

### Hilfe

- Zwei Reiter: **Anleitung** und **Änderungsprotokoll** (das Protokoll steht nicht mehr neben der Anleitung;
  direkt erreichbar über `/hilfe?reiter=protokoll`).
- Die 16 Abschnitte stehen in sechs Gruppen (Erste Schritte; Bestand und Kontakte; Dokumente und Abrechnungen;
  Finanzen, Aufgaben und Verträge; Mieter; Einrichtung und Schnittstellen), jeweils mit Kurzbeschreibung und
  einklappbar; offen ist zunächst nur die Kurzanleitung. „Alle öffnen / Alle schließen“.
- Inhaltsübersicht: am Computer eine mitlaufende Spalte links, auf dem Handy eine Auswahl „Zu Abschnitt springen“.
- Filterfeld „Hilfe durchsuchen“ (Titel, Kurzbeschreibung und Text; Groß-/Kleinschreibung und Umlaute egal; bei bis
  zu drei Treffern werden sie aufgeklappt).
- Jeder Abschnitt hat einen festen Anker, z. B. `/hilfe#app-installieren`; der Link öffnet den Abschnitt.

### App installieren

- Knopf **Als App installieren** unter **Einstellungen › App** (alle Rollen), im Mieter-Bereich unter **Konto** und
  im Hilfe-Abschnitt „Als App installieren“. Bietet der Browser die Installation an (Chrome, Edge), öffnet der Knopf
  dessen Dialog; auf iPhone/iPad steht die Anleitung „Teilen → Zum Home-Bildschirm“, in Firefox am Computer und ohne
  HTTPS ein Hinweis, warum es dort nicht geht; in der installierten App „Die App ist installiert“.
- Dezenter Hinweis auf der Übersicht (und im Mieter-Bereich), solange die App mit einem Tipp installierbar ist;
  „Ausblenden“ merkt sich der Browser.

## 0.2.19 – 19.12.2026

Härtung: Sicherung vor Migrationen verpflichtend, Sicherheits-Kopfzeilen, eigener Schlüssel für gespeicherte
Geheimnisse, strengere Anmeldung, vollständiger Rechte-Test.

### Betrieb (bitte lesen)

- **Ohne laufenden Dienst `backup` startet die App nicht mehr, wenn Migrationen anstehen** (Exit 1 mit Meldung; bisher
  ging es ohne Dump weiter). Ausnahmen: leere Datenbank (Erstinstallation) und ausdrücklich `BACKUP_BEFORE_MIGRATE=false`
  ([sicherung.md](docs/betrieb/sicherung.md)).
- Neu, empfohlen: **`GEHEIMNIS_SCHLUESSEL`** — eigener Schlüssel für Gmail-Token, KI-Keys und TOTP-Geheimnisse (bisher
  `AUTH_SECRET`). Nachträglich setzen geht ohne Datenverlust; `AUTH_SECRET` bleibt unverändert und wird zum Lesen alter
  Werte weiter gebraucht. Mindestens 32 Zeichen, sonst starten App und Worker nicht.

### Sicherheit

- Alle Antworten: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy` (Kamera nur für die App selbst, Mikrofon, Standort usw. aus), `X-Frame-Options: DENY`,
  `Cross-Origin-Opener-Policy`; HSTS (ein Jahr), wenn `AUTH_URL` mit `https://` beginnt.
- Seiten: Content-Security-Policy mit Nonce je Anfrage (Skripte nur mit Nonce, keine Einbettung in fremde Seiten,
  keine Plugins). Alle Seiten werden dafür dynamisch erzeugt.
- Ausgelieferte Dateien (Dokumente, Eingang, Fotos, Unterschriften, Mieter-Dokumente): eigene Richtlinie — Bilder und
  Downloads in einer Sandbox ohne Skripte, PDFs nicht einbettbar (Betrachter des Browsers bleibt nutzbar).
- Anmeldung mit GitHub/Google: nur mit einer beim Anbieter verifizierten Adresse, die zugleich die Adresse des Kontos
  ist (vor der Kontoverknüpfung über gleiche E-Mail geprüft). Abrufe bei GitHub mit 10 s Zeitlimit; Fehler brechen die
  Anmeldung mit Meldung ab statt still ohne Adresse weiterzumachen.

### Intern

- `mieter-rechte.db.test.ts`: zusätzlich Betrachter und READ-Key gegen alle schreibenden Dienste (403, kein AuditLog);
  Vollständigkeitstest über alle exportierten Funktionen in `src/server/dienste/` mit begründeten Ausnahmen;
  `starteGmailVerbindung` und `schliesseGmailVerbindungAb` neu im Rechte-Test.
- Datei-Routen von Eingang und Mieter-Dokumenten nutzen `dateiAntwort` (gleiche Kopfzeilen überall).
- Skill `paket-abschliessen`: meldet nicht eingecheckte Änderungen im Hauptrepo als eigene Zeile (WARNUNG).
- Skills unter `.claude/skills/` aus der Skills-Vorlage 1.0.0 übernommen: Projektwerte in `projekt.json`, Abgleich mit
  der Vorlage per `abgleich.mjs`; `ansehen` meldet je Seite CSP-Verstöße und Konsolenfehler (`--streng`: FEHLER).

## 0.2.18 – 19.12.2026

Protokoll als PDF: Ein abgeschlossenes Übergabeprotokoll liegt als PDF am Mietverhältnis.

### Neu

- Beim **Abschließen** eines Übergabeprotokolls entsteht ein PDF (Angaben, Zählerstände als Tabelle, Schlüssel, Räume mit Zustand und Mängeln, Fotos je Raum nebeneinander, Bemerkungen, beide Unterschriften als Bild mit Namen, Abschlusszeitpunkt, Hinweis „keine qualifizierte elektronische Signatur“). Es wird als Dokument der Kategorie „Protokoll“ am Mietverhältnis abgelegt und ist für den Mieter freigegeben. Lässt sich das PDF nicht erzeugen, bleibt das Protokoll Entwurf und die Meldung nennt den Grund.
- Protokoll-Seite: „PDF öffnen“; für Protokolle ohne PDF (vor dieser Version abgeschlossen oder Dokument gelöscht) „PDF erzeugen“ (ab Bearbeiter). Die Druckansicht bleibt.
- Mieter-Bereich: „PDF öffnen“ beim abgeschlossenen Protokoll (über die freigegebenen Dokumente).
- Löschen eines Protokolls (Administrator) löscht das PDF-Dokument mit.

### Intern

- Datenmodell: `Uebergabeprotokoll.dokumentId` (`SET NULL`). Migration `protokoll_pdf`.
- PDF-Grundlage: `bilderReihe` (Bilder nebeneinander, EXIF-Drehung, Platzhalter für nicht lesbare Bilder wie WebP), Unterschriftsfelder optional mit gezeichnetem Bild. PDF-Satz in `src/server/uebergabe/pdf.ts`, Dienst `uebergabe-pdf.ts`.
- `loescheDokumentInTx` in `dokumente.ts` (Löschen eines Dokuments in einer fremden Transaktion).

## 0.2.17 – 19.12.2026

Mietvertrag erstellen: Am Mietverhältnis entsteht über ein Formular ein Wohnraummietvertrag als PDF.

### Neu

- Mietverhältnis › **Mietvertrag erstellen** (ab Bearbeiter, nur Web-Oberfläche): Entwurf vorbelegt aus Vermieter-Angaben, Wohnobjekt, Wohnung, Mietern, Kaltmiete, Vorauszahlung, Kaution und Beginn. Formular unter `/mietvertraege/[id]` in neun Abschnitten (Parteien, Mietsache, Mietzeit, Miete, Betriebskosten, Zahlung und Kaution, Zustand und Reparaturen, Anlagen und Sondervereinbarungen, Ort und Datum), Fehler und Warnungen direkt am Feld, Zwischenspeichern, Vorschau des Vertragstexts, „Vertrag erzeugen“ mit Rückfrage.
- Wahlmöglichkeiten: unbefristet, mit beiderseitigem Kündigungsverzicht (höchstens vier Jahre) oder Zeitmietvertrag mit gesetzlichem Grund; Angabe zur Mietpreisbremse; gesetzliche Mieterhöhung, Staffel- oder Indexmiete; Betriebskosten als Vorauszahlung oder Pauschale, Heizkosten getrennt; Lastschrift; Bar-, Sparbuch- oder Bürgschaftskaution; Zustand bei Übergabe; Schönheitsreparaturen gesetzlich oder (nur bei renovierter Übergabe) laufend beim Mieter; Kleinreparaturen mit Grenzen je Fall und Jahr; Anlagen; Sondervereinbarungen.
- Das PDF (Hinweisblatt „nicht Teil des Vertrags“, dann der Vertrag mit Seitenzahlen und Unterschriftsfeldern) wird als Dokument der Kategorie „Mietvertrag“ am Mietverhältnis abgelegt; der Entwurf ist danach gesperrt und lässt sich als neuer Entwurf kopieren. Der Vertragstext ist ein eigener Mustertext der App (Vorlage 1.0), keine Rechtsberatung.
- Einstellungen › **Vermieter**: Name, Anschrift, Vertretung, Kontakt und Bankverbindung (IBAN mit Prüfziffer) für alle Wohnobjekte, optional abweichend je Wohnobjekt; ändern nur Administratoren, alle anderen sehen nur, ob Angaben vorhanden sind.
- Hilfe-Abschnitt „Mietvertrag erstellen“.

### Intern

- Datenmodell: `Vermieterangaben`, `Mietvertragsentwurf` (Angaben als JSON mit versioniertem Zod-Schema, Vorlagenversion, Status `ENTWURF`/`ERZEUGT`, Dokument `SET NULL`); Entwürfe zählen zur Löschsperre des Mietverhältnisses. Migration `mietvertrag`.
- PDF-Grundlage `src/server/pdf/` mit pdfkit 0.21 (reines JavaScript, ohne Browser): Seitenrahmen A4, eingebettete Schrift Inter (statische Schnitte aus der Schrift der App), Kopf- und Fußzeile mit „Seite x von y“, Abschnitte ohne Zählung, Titel, Überschriften (nie allein am Seitenende), Absätze mit Randmarke, Listen, Tabellen mit wiederholtem Kopf, Hinweiskasten, Bilder, Unterschriftsfelder. `pdfkit` ist in `serverExternalPackages`, die Schriftdateien kommen über `outputFileTracingIncludes` ins Image.
- Mustertext und Logik rein unter `src/lib/mietvertrag/` (Vorbelegung, Prüfregeln, Bausteine, Zusammenbau mit Nummerierung und Querverweisen), PDF-Satz in `src/server/mietvertrag/pdf.ts`.

## 0.2.16 – 19.12.2026

Zähler und Übergabeprotokoll: Zähler je Wohnung mit Ständen und Verbrauch; Übergabeprotokoll bei Ein- und Auszug am Handy.

### Neu

- Reiter **Zähler** an der Wohnung: Strom, Gas, Kalt-/Warmwasser, Wärme, Heizkostenverteiler mit Zählernummer (je Ort und Art eindeutig), Einheit nach Art; Stände mit Datum und Quelle (Ablesung, Abrechnung, manuell, Übergabe), neueste zuerst mit Verbrauch seit dem vorherigen Stand. Ein Stand unter dem letzten früheren ist erlaubt, verlangt aber eine Notiz und wird gekennzeichnet. Allgemeinzähler auf der Seite des Wohnobjekts.
- **Übergaben** am Mietverhältnis: Protokoll bei Einzug und Auszug, aufgenommen als Schrittfolge fürs Handy (Angaben, Zählerstände mit letztem Stand als Hinweis und Zähler direkt anlegen, Schlüssel, Räume mit Zustand, Mängeln und Kamera-Fotos, Zusammenfassung, Unterschriften von Vermieter und Mieter im Zeichenfeld). Jeder Schritt speichert sofort; ändert sich der Inhalt nach dem Unterschreiben, werden die Unterschriften zurückgesetzt. „Abschließen“ (mit Rückfrage) legt die Zählerstände mit Quelle „Übergabe“ an; danach ist das Protokoll unveränderlich. Je Mietverhältnis ein abgeschlossenes Einzugs- und Auszugsprotokoll; Entwürfe lassen sich verwerfen, abgeschlossene löscht nur ein Administrator.
- **Druckansicht** `/uebergaben/[id]/drucken` ohne Navigation (A4, Räume nicht über Seitenumbrüche geteilt), drucken oder als PDF speichern über den Browser.
- Mieter-Bereich: Reiter „Übergaben“ mit den abgeschlossenen Protokollen des eigenen Mietverhältnisses samt Fotos und Unterschriften.
- REST und MCP: Arten `zaehler` und `zaehlerstaende` (lesen, anlegen, ändern mit `base_version`), `uebergabeprotokolle` nur lesend ohne Bilddaten (`liste_uebergabeprotokolle`, `get_uebergabeprotokoll`).
- Hilfe-Abschnitt „Zähler und Übergabeprotokoll“ (Internetverbindung am Übergabeort nötig; Unterschrift am Gerät ist keine qualifizierte elektronische Signatur), Hinweis in der Mieter-Hilfe.

### Intern

- Migration `zaehler_uebergabe` (rein ergänzend): Tabellen `Zaehler`, `Zaehlerstand`, `Uebergabeprotokoll`, `ProtokollFoto`; CHECKs für genau einen Ort, Quelle `UEBERGABE` genau mit Protokoll, vollständigen Abschluss; Teil-Eindeutigkeit „ein abgeschlossenes Protokoll je Mietverhältnis und Art“.
- Dateiablage: `raeumeDateiAuf` zählt Fotos und Unterschriften der Protokolle mit. Datei-Routen `/api/uebergaben/[id]/…` und `/api/mein/uebergaben/[id]/…` (`nosniff`, `private, no-store`).
- Löschsperren: Zähler an Wohnung und Wohnobjekt, Übergabeprotokolle am Mietverhältnis.
- Daten der Protokoll-Ansicht an einer Stelle (`ladeUebergabeAnsicht` in `src/server/dienste/uebergabe-ansicht.ts`) für Ansicht, Druck, Mieter-Bereich und einen späteren PDF-Export.

## 0.2.15 – 19.12.2026

Suchquellen: Die Suche findet auch Aufgaben und Verträge.

### Neu

- Suche (Seite, REST `GET /api/v1/suche`, MCP `suche`): Quellen `aufgaben` (Titel, Beschreibung, Kategorie; Treffer mit Status, Fälligkeit und Ort, Link auf die gefilterte Aufgabenliste; erledigte nach den offenen) und `vertraege` (Name, Anbieter, Vertragsnummer, Notiz; Treffer mit Kategorie und Ort, Link auf die gefilterte Vertragsliste). Ort-Filter wie bei den übrigen Quellen.
- REST `GET /api/v1/dokumente` und MCP `liste_dokumente`: Filter `mitUntergeordneten` liefert bei `wohnobjekt`, `wohnung` und `mietverhaeltnis` auch die Dokumente der untergeordneten Orte; Standard wie bisher.

### Intern

- Aufzählungen, die mehrere Pakete ergänzen (Arten, Werkzeug- und Quellenlisten, Reiter, Listen in `docs/api.md`), stehen mit einem Eintrag je Zeile; Regel in `AGENTS.md`.
- Skill `paket-pruefen` prüft zuerst das Prisma-Schema (`prisma validate`); der REST-Test der Verträge rechnet von einem festen Datum aus.
- Image-Bau: GitHub Actions baut nach erfolgreicher Prüfung bei jedem Push auf `main` die Images `soschlegel/immo-handler-app` und `-worker` und legt sie auf Docker Hub ab (`latest`, Version, Commit; Portainer nur mit gesetztem Webhook-Geheimnis); `docker-compose.yml` kann sie ziehen oder selbst bauen; README mit „Umstieg vom alten Stand“. Noch am selben Tag abgelöst, siehe „Betrieb“.

### Betrieb

Betrieb wie beim Digital Brain (Entscheidung des Eigentümers vom 19.12.2026). Anleitung: `docs/betrieb/`.

- **Image von ghcr.io statt Docker Hub:** ein Image `ghcr.io/soschlegel/immo-handler` für `app` und `worker` (Startbefehl `server` bzw. `worker`), rund 400 MB statt zwei Images mit zusammen über 1 GB: Next standalone, Worker als eine gebündelte Datei, Prisma-CLI ohne Studio-Oberfläche. Tags `latest` (main), `sha-<7>`, bei Git-Tags `v*` Version und `<major>.<minor>`. Das Paket ist auf ghcr.io anfangs **privat**: einmalig auf „Public“ stellen oder Portainer an ghcr.io anmelden.
- **Workflow `images.yml`** (ersetzt `pruefung.yml`): Prüfen mit Postgres und Datenbank-Tests → Image → Branch `deploy` auf den gebauten Commit nachziehen. Läuft bei Push auf `main`, bei Tags `v*` und von Hand; Pull Requests werden nicht mehr eigens geprüft.
- **Portainer-Git-Stack auf Branch `deploy`** mit GitOps updates (Polling) statt Webhook. `docker-compose.yml` enthält nur fertige Images und keine Datei-Mounts aus dem Repository; selbst bauen mit `docker-compose.build.yml`. Variablen kommen aus dem Stack (Vorlage `stack.env.example`), nicht mehr aus `.env`; neu Pflicht: `DATA_ROOT` und `AUTH_URL`.
- **Alle Daten unter `DATA_ROOT`** (`postgres/`, `app/`, `backups/`) statt der Volumes `db_daten` und `daten`. Wer den bisherigen Docker-Stack schon mit Daten betreibt: vorher sichern, Dump in den neuen Stack einspielen und die Dateien des Volumes `daten` nach `DATA_ROOT/app/` kopieren (`docs/betrieb/sicherung.md`).
- **Dienst `backup`:** Dump beim Start, alle `BACKUP_EVERY_HOURS` Stunden (Standard 24, Aufbewahrung `BACKUP_KEEP_DAYS` = 30 Tage) und vor jeder Migration auf Anforderung der App.
- **Migrationen wendet jetzt die App beim Start an** (vorher der Worker), nach dem Warten auf die Datenbank und dem Dump; der Worker startet erst, wenn die App gesund ist. App und Worker starten als root, richten `DATA_ROOT/app` für uid 1001 ein und laufen dann als Nutzer `immo`.
- App-Port standardmäßig nur an `127.0.0.1` gebunden (`APP_BIND`, `APP_PORT`).
- Nicht mehr verwendet: die Docker-Hub-Images `soschlegel/immo-handler-app`/`-worker`, die Geheimnisse `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `PORTAINER_WEBHOOK_URL` und die Variablen `IMMO_IMAGE_APP`, `IMMO_IMAGE_WORKER`, `IMMO_IMAGE_TAG`, `IMMO_ENV_FILE`.

## 0.2.14 – 19.12.2026

Abschluss: Docker-Betrieb geprüft und dokumentiert, Gesamtdurchgang über die Oberfläche (hell, dunkel, schmal, breit), bekannte Schwächen behoben.

### Neu

- AuditLog: Kanal „System“ für Einträge aus Hintergrundjobs (Gmail-Abruf, Aufräumen des Eingangs), als Filter und Anzeige; der Aufräum-Job des Eingangs schreibt einen Eintrag, sobald er etwas entfernt (Anzahl, ohne Dateinamen).
- Einstellungen › Personen: „zuletzt …“ zeigt die letzte erfolgreiche Anmeldung (GitHub/Google, Passwort der Mieter, Test-Anmeldung), erfasst ab dieser Version.
- AuditLog: Links auch zu Dokument, Abrechnung, E-Mail, Kontakt und Mieter (Seite ihres Orts), Aufgabe, Vertrag, Darlehen, Grundsteuer, Buchung und E-Mail-Regel (Sammelseiten); Detailschlüssel lesbar („Rolle vorher“ statt `rolleVorher`).
- Seitenleiste in Gruppen mit dezenten Zwischenüberschriften (Bestand, Vorgänge, Geld, Ablage); Adressen unverändert.
- Prüf-Workflow mit Postgres-Dienst: Datenbank-Tests laufen in GitHub Actions mit (vorher übersprungen).

### Geändert

- Docker: Worker-Image nur mit Laufzeit-Paketen, Prisma-CLI und tsx (rund 840 statt 1.410 MB); Compose bricht ohne `AUTH_SECRET` oder `ADMIN_EMAILS` mit Meldung ab, der Worker prüft die Umgebung wie die App; `PORT` ist im Container fest 3000; andere Umgebungsdatei über `IMMO_ENV_FILE`.
- MCP: Die Herkunftsprüfung vergleicht `Origin` mit dem eigenen Ursprung aus `AUTH_URL` statt mit dem Host der Anfrage (hinter einem Reverse Proxy wurden Browser-Clients sonst fälschlich abgewiesen; fremde Herkunft und `Origin: null` bleiben abgelehnt).
- Postfach: E-Mails, bei denen nur die Hausverwaltung erkannt wurde, zeigen „Hausverwaltung · Name“ statt „nicht zugeordnet“; der Filter heißt „nur ohne Ort“ (Wirkung unverändert).
- Einheitliche Begriffe: Filter mit „Filter zurücksetzen“ und „Anwenden“, „Grundsteuer anlegen“, „Rolle ändern“.
- Hellmodus: Fehler-, Erfolgs- und Warnfarbe etwas dunkler, damit Abzeichen und Summen den Kontrast 4,5 : 1 erreichen.

### Behoben

- Übersicht: lange Bezeichnungen ließen die Karten in 390 px über den Rand laufen.
- Seiten mit Tabellen in einer halben Spalte liefen waagerecht über (unsichtbare Spaltenbeschriftung); Dokument- und E-Mail-Listen blenden Spalten jetzt nach ihrer eigenen Breite aus.
- Reiterleisten (Wohnung, Finanzen, Mieter-Bereich) in schmalen Fenstern: Verlauf am Rand zeigt weitere Reiter, der aktive Reiter wird ins Bild gescrollt.
- Wohnobjekt: Aufgaben, Verträge, Dokumente und E-Mails über die volle Breite, keine Lücke unter der kurzen Spalte.
- Seitenleiste reicht bei langen Seiten bis ganz nach unten und bleibt beim Scrollen stehen.
- Buchungstabellen: Knöpfe liefen in 390 px aus dem Bild. Personentabelle: Knöpfe in 390 px unter der Person.
- Handy-Menü: Fokus beim Öffnen ins Menü, beim Schließen zurück auf den Menü-Knopf.
- Der Datenbank-Test zu Fristen der Verträge rechnete vom heutigen Datum und konnte an Monatsenden fehlschlagen (jetzt festes Datum).

## 0.2.13 – 19.12.2026

Suche und Schnittstellen 2: Die Seite Suche findet Dokumente (auch ihren ausgelesenen Text), E-Mails, Stammdaten, Abrechnungen und Buchungen. Dokumente und Abrechnungen sind über REST und MCP erreichbar, Upload und KI-Auswertung über REST.

### Neu

- Seite **Suche** (`/suche`, auch als Link `?q=…`): Postgres-Volltext mit deutscher Konfiguration (Wortformen, Umlaute), bei Namen und Adressen genügt der Anfang. Filter nach Quelle und Ort (Wohnobjekt, Wohnung, Mietverhältnis), Treffer je Quelle nach Relevanz und Datum, je Gruppe begrenzt mit „mehr“, Auszug mit hervorgehobenen Treffern (als Text gerendert, nie als HTML). Für Mieter gibt es keine Suche.
- REST `GET /api/v1/suche` und MCP-Werkzeug `suche` (Auszüge in Daten-Markierungen).
- REST `dokumente`: Liste (Filter Ort, Kategorie), Einzeln mit KI-Status und Zusammenfassung, ausgelesener Text auf Wunsch (`?text=1`, abschnittsweise), Datei (`/datei`), Upload als `multipart/form-data` mit denselben Prüfungen wie in der Oberfläche (Grenze vor und beim Lesen, `413`), Ändern und Umhängen mit `base_version`, KI-Auswertung anstoßen (`/ki-auswertung`, `202`; ohne eingerichtete KI `409`).
- REST `abrechnungen`: Liste (Filter Wohnung, Mietverhältnis, Jahr, Art, Status), Einzeln mit Posten, CO2-Feldern und Dokumenten, Anlegen, Ändern (Posten per Id) und Status über `PATCH`, KI-Vorschläge lesen (`/ki-vorschlaege`). Übernehmen bleibt der Oberfläche vorbehalten.
- MCP: `liste_dokumente`, `get_dokument` (Text mit Zeichen-Offset), `update_dokument`, `liste_abrechnungen`, `get_abrechnung`, `create_abrechnung`, `update_abrechnung`. Kein Upload, keine Datei, keine KI über MCP.
- Hilfe: Abschnitt „Suche“, API-Keys um Dokumente, Abrechnungen und Suche ergänzt.

### Technik

- Migration `suche`: GIN-Indizes über Ausdrücke (`to_tsvector('german', …)`) für Dokumente (Titel, Dateiname, Notiz, Text bis 300 000 Zeichen) und E-Mails (Betreff, Absender, Text); Tabellen unverändert.

## 0.2.12 – 18.12.2026

Aufgaben und Verträge (aus dem Altbestand „Tickets“ und „Verträge“ übernommen, Entscheidung des Eigentümers vom 18.12.2026); dazu die Grundsteuer als Vorschlag in der Nebenkostenabrechnung.

### Neu

- Navigation „Aufgaben“ (`/aufgaben`): Aufgaben an einer Wohnung oder am Wohnobjekt mit Status (offen, in Arbeit, wartet, erledigt), Priorität, Fälligkeit, Kategorie, optional Mietverhältnis der Wohnung und zuständigem Kontakt des Wohnobjekts (z. B. Hausmeister). Liste mit Filtern (Status, Priorität, Ort, überfällig, bald fällig), standardmäßig die offenen, fälligste zuerst; Abzeichen für Priorität, „überfällig“ und „bald fällig“ (7 Tage); Status direkt in der Zeile ändern (beim Wechsel auf „erledigt“ wird das Datum gesetzt, beim Zurücksetzen geleert).
- Postfach: „Aufgabe aus dieser E-Mail“ übernimmt Betreff und Zuordnung; die Aufgabe verweist auf die E-Mail.
- Navigation „Verträge“ (`/vertraege`): Versicherungen, Verwaltung, Versorgung, Wartung, Telekommunikation und Sonstiges an einer Wohnung, am Wohnobjekt oder übergreifend, mit Anbieter, Vertragsnummer, Laufzeit, Kündigungsfrist, automatischer Verlängerung, Jahreskosten, „umlagefähig“ (Angabe) und Beleg aus den Dokumenten des Orts. Summe der Jahreskosten; Abzeichen „Kündigung bis …“, wenn der späteste Kündigungstermin in den nächsten 90 Tagen liegt (bei automatischer Verlängerung für das nächste Ende).
- Wohnung: Reiter „Aufgaben“, Verträge im Überblick. Wohnobjekt: Abschnitte „Aufgaben am Objekt“ und „Verträge am Objekt“.
- Übersicht: Karten „Offene Aufgaben“ (fälligste zuerst, höchstens 5) und „Verträge mit Handlungsbedarf“, nur wenn es Einträge gibt.
- Nebenkostenabrechnung: Ist für die Wohnung die Grundsteuer des Abrechnungsjahres erfasst, bietet die Seite sie als Posten an; übernommen wird erst auf Knopfdruck, anteilig nach Tagen des Zeitraums (taggenau, Schaltjahr beachtet, kaufmännisch gerundet). Der Posten merkt sich seine Herkunft; weicht die Grundsteuer später ab, zeigt die Seite „Aktualisieren“. Summen und Ergebnis werden danach neu berechnet. Mieter sehen den Posten wie jeden anderen.
- REST `/api/v1/aufgaben`, `/api/v1/vertraege` (Listen mit Filtern und Seiten, einzeln, `POST`, `PATCH` mit `base_version`, Statuswechsel per `PATCH`) und MCP `liste_`/`get_`/`create_`/`update_` dafür. Kein Löschen über Keys.
- Hilfe: Abschnitt „Aufgaben und Verträge“, Absatz zur Grundsteuer bei den Abrechnungen.

### Geändert

- Wohnobjekte, Wohnungen und Mietverhältnisse mit Aufgaben (Wohnobjekte und Wohnungen auch mit Verträgen) lassen sich erst löschen, wenn diese entfernt sind.
- Löschen von Aufgaben und Verträgen ab Bearbeiter über die Web-Oberfläche, nie über Keys.

## 0.2.11 – 18.12.2026

App-Installation: Die Immobilienverwaltung lässt sich als App installieren und erscheint auf Android im Teilen-Menü. Geteilte Dateien landen in einem persönlichen Eingang und werden dort einem Ort zugeordnet.

### Neu

- Installierbar (Web-App-Manifest, Icons 192/512 px und „maskable“, Apple-Touch-Icon): Android und Computer über „App installieren“, iPhone über „Zum Home-Bildschirm“. Mieter können ihren Bereich ebenso installieren; der Start führt sie nach `/mein`.
- Service Worker (nur im Produktivbetrieb): speichert ausschließlich statische Dateien (Build-Dateien, Schrift, Icons) in einem Cache je Version und löscht alte Caches; Seiten, API-Antworten, Dokumente und Server Actions nie. Ohne Verbindung erscheint eine schlichte Offline-Seite.
- Teilen-Ziel (Android, installierte App): PDF, JPEG, PNG, WebP und Text (bis 10 Dateien, je 25 MB, zusammen 60 MB) gehen in den **Eingang** des angemeldeten Nutzers (ab Bearbeiter). Ohne Anmeldung führt das Teilen zur Anmeldung (das Geteilte ist dann verloren), Mieter und Betrachter bekommen einen Hinweis. Anfragen fremder Seiten werden abgelehnt.
- Seite **Eingang** (`/eingang`): eigene Einträge mit Vorschau, „Zuordnen“ (Ort, Titel, Kategorie, Datum, bei Abrechnungen die Rolle → Dokument mit Text-Auszug wie beim Hochladen), „Verwerfen“ und „Dateien in den Eingang legen“ (Hochladen ohne Android). Höchstens 50 offene Einträge; nach 30 Tagen räumt ein täglicher Job auf. Die Seitenleiste zeigt den Eingang mit Zähler, sobald etwas darin liegt.
- Mieterzugang: Beim „Passwort zurücksetzen“ eines Mieters mit zweitem Faktor kann ein Administrator diesen zugleich entfernen (Geheimnis und Wiederherstellungscodes gelöscht, alle Sitzungen beendet, AuditLog ohne Geheimnisse). Für Verwalter-Konten gibt es das nicht.
- Hilfe: Abschnitt „Als App installieren und Dateien teilen“, Hinweise in der Mieter-Hilfe und im Abschnitt Mieterzugang.

### Geändert

- Eine abgelegte Datei wird erst entfernt, wenn weder ein Dokument noch ein Eintrag im Eingang auf sie verweist.

## 0.2.10 – 18.12.2026

Finanzen: Darlehen, Grundsteuer und Buchungen je Wohnung oder Wohnobjekt erfassen und daraus je Jahr einen Steuer-Report ziehen (Ansicht und CSV).

### Neu

- Navigation „Finanzen“ (`/finanzen`) mit den Reitern Buchungen, Darlehen, Grundsteuer und Steuer-Report.
- Buchungen (Einnahmen und Ausgaben) an einer Wohnung oder am Wohnobjekt: Kategorie passend zur Art (z. B. Miete nur als Einnahme), Betrag, Datum, Beschreibung, optional das Mietverhältnis der Wohnung und ein Beleg aus den Dokumenten des Orts. „Steuerrelevant“ ist je Kategorie vorbelegt (Tilgung und Nebenkosten-Vorauszahlungen nein) und überschreibbar. Liste mit Filtern (Jahr, Ort, Art, Kategorie, steuerrelevant), Summen (Einnahmen, Ausgaben, Saldo) und Seiten.
- Darlehen an einer Wohnung oder am Wohnobjekt: Bank, Darlehensnummer, Betrag, Zinssatz, Zinsbindung, monatliche Rate, Laufzeit, Restschuld mit Stichtag. Hinweis, wenn die Zinsbindung in den nächsten zwölf Monaten endet oder abgelaufen ist.
- Grundsteuer je Wohnung und Jahr (Jahresbetrag, Aktenzeichen).
- Steuer-Report je Jahr: steuerrelevante Einnahmen und Ausgaben nach Kategorie, Grundsteuer und Überschuss – gesamt, je Wohnung und getrennt für Buchungen am Wohnobjekt; die einzelnen Buchungen mit Beleg. Die erfasste Grundsteuer zählt nur, wenn sie nicht schon als Buchung erfasst ist. CSV-Download (UTF-8 mit BOM, Semikolon, deutsches Zahlen- und Datumsformat, Schutz gegen Formeln in Zellen); nur über die Web-Oberfläche.
- Wohnung: neuer Reiter „Finanzen“ mit Darlehen, Grundsteuer und Buchungen. Wohnobjekt: Abschnitt „Darlehen und Buchungen am Objekt“, sobald es welche gibt, sonst nur die Knöpfe zum Anlegen.
- REST `/api/v1/darlehen`, `/api/v1/grundsteuer`, `/api/v1/buchungen` (Liste mit Filtern, einzeln, `POST`, `PATCH` mit `base_version`; Buchungsliste mit Seite und Summen) und MCP `liste_`/`get_`/`create_`/`update_` dafür. Kein Löschen und kein Steuer-Report über Keys.
- Hilfe: Abschnitt „Finanzen und Steuer-Report“.

### Geändert

- Wohnobjekte, Wohnungen und Mietverhältnisse mit Darlehen, Grundsteuer oder Buchungen lassen sich erst löschen, wenn diese entfernt sind.
- Löschen von Darlehen, Grundsteuer und Buchungen ab Bearbeiter über die Web-Oberfläche (wie Kontakte), nie über Keys.

### Behoben

- Steuer-Report: „ohne Beleg“ steht nicht mehr unter jeder Buchung, sondern als Zahl in der Überschrift; ohne steuerrelevante Buchungen erscheint ein Hinweis statt einer leeren Tabelle.
- Steuer-Report: öffnet mit dem laufenden Jahr statt mit dem Vorjahr.

## 0.2.9 – 18.12.2026

Abrechnungsteile: Eine Abrechnung besteht aus mehreren Dokumenten (Hausgeldabrechnung, Heizkostenabrechnung des Messdienstes …). Jedes Dokument bekommt eine Rolle und liefert einen eigenen KI-Vorschlag; die Abrechnung führt die CO2-Kosten mit dem Anteil des Eigentümers.

### Neu

- Dokumente an einer Abrechnung: Auswahl „Rolle in der Abrechnung“ (Hausgeldabrechnung, Heizkostenabrechnung, Anschreiben, Beleg, Sonstiges) beim Hochladen und unter „Bearbeiten“ (ab Bearbeiter). Die Dokumentenliste der Abrechnung zeigt die Rolle als Abzeichen und ist nach Rolle sortiert. Beim Umhängen an einen anderen Ort als eine Abrechnung fällt die Rolle weg.
- Abrechnung: CO2-Kosten gesamt, Anteil des Eigentümers in Prozent und Euro, Messdienst. Der Euro-Betrag wird aus Kosten × Prozent vorgeschlagen (kaufmännisch gerundet, live im Formular); ein eingegebener Betrag hat Vorrang. Bei Nebenkosten: Ergebnis = umlagefähig − Anteil Vermieter an den CO2-Kosten − Vorauszahlungen, mit nachvollziehbarer Rechnung auf der Seite. Der Anteil darf nicht größer sein als die CO2-Kosten oder die umlagefähigen Kosten. Bei Hausgeld sind die CO2-Werte nur Angabe. Baut eine Nebenkostenabrechnung auf einer Hausgeld-Abrechnung mit CO2-Werten auf, bietet das Formular deren Werte zum Übernehmen an.
- KI-Vorschläge je Dokument: Jedes ausgewertete Dokument hat einen eigenen Block mit Vorschau (welche Felder sich ändern, welche Posten dazukommen oder ersetzt werden) und „Vorschlag übernehmen“. Übernommen werden nur die Felder der Rolle (Hausgeldabrechnung: Zeitraum, Summen, Posten; Heizkostenabrechnung: Messdienst, CO2-Kosten, Posten; andere: nur Posten). Posten anderer Dokumente und von Hand angelegte bleiben; Posten desselben Dokuments werden nach Rückfrage ersetzt. Summen und Ergebnis werden danach aus allen Posten neu vorgeschlagen.
- Posten zeigen ihre Herkunft (Titel des Dokuments als kleiner Verweis).
- KI-Auswertung erkennt zusätzlich die Art des Dokuments, den Messdienst und die CO2-Werte aus dem Abschnitt zur CO2-Kostenaufteilung. Die erkannte Art wird als Rolle nur vorgeschlagen und im Dialog auf Wunsch gesetzt.
- Mieter sehen in ihrer Nebenkostenabrechnung die Zeile „Anteil Vermieter an den CO2-Kosten“ und die Rechnung zum Ergebnis (ohne Messdienst und Herkunft der Posten).
- Hilfe: Abschnitt „Abrechnungen aus mehreren Dokumenten“.

### Geändert

- Beim Ändern einer Abrechnung behalten Posten ihre Id und Herkunft (Abgleich per Id statt vollständigem Ersetzen).
- „Vorschlag übernehmen“ ersetzt nicht mehr alle Posten der Abrechnung, sondern nur die des jeweiligen Dokuments. Ältere KI-Ergebnisse ohne erkannte Art gelten wie bisher als Hausgeldabrechnung.

### Behoben

- Abrechnung: Die Karte „Angaben“ ist so hoch wie „Beträge“ daneben; bei CO2-Angaben bleibt links keine Lücke mehr.

## 0.2.8 – 18.12.2026

Gmail: Ein Administrator verbindet sein Gmail-Postfach nur lesend; die App holt regelmäßig ausschließlich die E-Mails hinterlegter Adressen, ordnet sie zu und legt Anhänge als Dokumente ab.

### Neu

- Einstellungen, Abschnitt „Gmail“ (nur für Administratoren): verbinden (eigene Zustimmung bei Google, nur Lesezugriff `gmail.readonly`), Zustand (verbunden, „neu verbinden nötig“), letzter Abruf mit Ergebnis und Fehler, Importzeitraum (3, 12, 36 Monate oder alles), „Jetzt abrufen“, „Trennen“ (widerruft den Zugriff bei Google) und die Liste der Adressen, nach denen gesucht wird.
- Abruf im Hintergrund alle 15 Minuten: nur Mails von, an oder in Kopie an die E-Mail-Adressen der Hausverwaltungen, Kontakte, Mieter und der Regeln. Andere Mails werden nie abgerufen oder gespeichert; im Postfach wird nichts gesendet, markiert oder gelöscht. Neue Adressen werden für den Importzeitraum nachgeholt.
- Automatische Zuordnung: Regel (Adresse vor Domain), Mieter (Mietverhältnis zum Datum der Mail), Kontakt (dessen Ort), Hausverwaltung (bei genau einem Wohnobjekt auch dieses). Bei eigenen Mails zählen die Empfänger.
- Anhänge (PDF, Bilder, Text bis 25 MB, Prüfung am Inhalt) werden Dokumente der Kategorie Korrespondenz am Ort der E-Mail; andere Anhänge werden mit Name und Grund an der E-Mail vermerkt, eingebettete Bilder übersprungen.
- Postfach: Liste mit Filtern (nicht zugeordnet, Ort, Absender, Zeitraum, Suche in Betreff und Absender), seitenweise; E-Mail als reiner Text (keine Links, keine Bilder, kein HTML), Anhänge, „Zuordnen“ von Hand (bleibt bei weiteren Abrufen), „Regel für diesen Absender“ (vorhandene Mails wahlweise gleich mit zuordnen), Unterseite „Regeln“. E-Mails löschen nur Administratoren.
- Abschnitt bzw. Reiter „E-Mails“ an Wohnobjekt, Wohnung (eigene und die ihrer Mietverhältnisse) und Mietverhältnis; Übersicht: Karte „Neueste E-Mails“.
- REST `GET /api/v1/emails` (Filter `wohnobjekt`, `wohnung`, `mietverhaeltnis`, `zugeordnet`) und `GET /api/v1/emails/{id}`; MCP `liste_emails`, `get_email`. Nur lesen; Betreff, Absender und Text stehen in MCP zwischen Daten-Markierungen.
- Hilfe: Abschnitt „E-Mails aus Gmail“.

### Geändert

- Hilfe: jeder Abschnitt liegt in einer eigenen Datei (`src/app/(app)/hilfe/abschnitte/`); Inhalte unverändert.
- Dokumente aus E-Mail-Anhängen zeigen die E-Mail, aus der sie stammen.

### Behoben

- Mietverhältnis: zwei unabhängige Spalten statt einer Lücke unter „Vertrag“; die E-Mails stehen in voller Breite, der Betreff wird nicht mehr abgeschnitten. In schmaler Ansicht ragt der Knopf „Nebenkostenabrechnung anlegen“ nicht mehr über den Rand.

## 0.2.7 – 18.12.2026

Zugang für Mieter: Mieter sehen ihr eigenes Mietverhältnis in einem getrennten Bereich. Zweiter Faktor für alle Konten.

### Neu

- Mieter-Bereich unter `/mein`: Eckdaten des eigenen Mietverhältnisses (Wohnung, Anschrift, Zeitraum, Kaltmiete, Vorauszahlung, Kaution, Mitmieter), für Mieter freigegebene Dokumente, Nebenkostenabrechnungen ab Status „Versendet“ mit Posten und Summen, freigegebene Ansprechpartner. Nur lesen. Hat jemand Zugänge zu mehreren Mietverhältnissen, zeigt `/mein` eine Auswahl.
- Mieter melden sich auf der Anmeldeseite unter „Als Mieter anmelden“ mit E-Mail-Adresse und Passwort an. Nach fünf falschen Passwörtern ist das Konto 15 Minuten gesperrt; Mieter-Sitzungen gelten 7 Tage. Passwort ändern unter `/mein/konto`.
- Seite des Mietverhältnisses (nur Administratoren): je Mieter Bereich „Zugang“ mit Einladungslink erzeugen (einmal angezeigt, 7 Tage gültig, einmal verwendbar), Passwort zurücksetzen (neuer Link), Sperren (beendet sofort alle Sitzungen), Entsperren und Entfernen. Es wird keine E-Mail verschickt.
- Dokumente: Schalter „Für Mieter freigeben“ im Dialog „Bearbeiten“ (ab Bearbeiter) für Dokumente am Mietverhältnis, an Nebenkostenabrechnungen und am Wohnobjekt (dort für alle Mieter des Objekts); Abzeichen „für Mieter“ in den Listen. Beim Umhängen an die Wohnung oder eine Hausgeld-Abrechnung fällt die Freigabe weg.
- Kontakte am Wohnobjekt: Schalter „Für alle Mieter des Objekts sichtbar“.
- Zweiter Faktor (Code aus einer Authenticator-App, TOTP) für alle Konten, freiwillig: einrichten unter „Konto und zweiter Faktor“ im Nutzer-Menü (`/konto`) bzw. unter `/mein/konto`, mit 10 Wiederherstellungscodes. Gilt für Anmeldungen mit GitHub, Google und Passwort, nicht für API-Keys.
- Hilfe: Abschnitt „Zugang für Mieter“.

### Geändert

- Beim Ändern eines Mietverhältnisses behalten vorhandene Mieter ihre Id (Formular, REST und MCP geben sie mit); nur entfernte Mieter werden gelöscht. Einen Mieter mit aktivem Zugang zu entfernen oder seine E-Mail-Adresse zu ändern, wird mit Hinweis abgelehnt.
- Einstellungen › Personen zeigt Mieter-Konten als „Mieter-Konto“; sie lassen sich nicht zu Verwaltern machen und haben keine API-Keys. Eine Anmeldung mit GitHub oder Google mit der Adresse eines Mieter-Kontos wird abgelehnt.

## 0.2.6 – 18.12.2026

KI-Endpunkte: Administratoren wählen in den Einstellungen, welche KI Dokumente auswertet – Anthropic oder ein lokales bzw. anderes Modell über eine OpenAI-kompatible Adresse (Ollama, LM Studio).

### Neu

- Einstellungen, Abschnitt „KI“ (nur für Administratoren): KI-Endpunkte anlegen, bearbeiten, löschen, aktivieren und deaktivieren; höchstens einer ist aktiv. Zustand in einem Satz („Keine KI eingerichtet“, „Aktiv: …“, „Aus der Umgebung: …“).
- Art „OpenAI-kompatibel“: Anfrage an `{Adresse}/chat/completions` mit strukturierter Ausgabe (JSON-Schema); lehnt der Server das ab, zweiter Versuch im JSON-Modus. Ohne „Kann Dateien lesen“ geht nur der ausgelesene Text des Dokuments an das Modell.
- „Verbindung testen“ schickt eine kleine Anfrage und zeigt Dauer bzw. Fehlermeldung; das Ergebnis steht am Endpunkt.
- Der API-Key eines Endpunkts wird verschlüsselt gespeichert und nie wieder angezeigt (nur „Key hinterlegt“ bzw. die letzten 4 Zeichen). Beim Bearbeiten bleibt er erhalten, wenn das Feld leer bleibt; bei einer neuen Adresse muss er neu eingegeben werden.
- Am Dokument stehen die Fehlermeldung einer gescheiterten Auswertung und welcher Endpunkt (Name, Modell) ausgewertet hat.
- Hilfe: Abschnitt „KI einrichten“.

### Geändert

- Ist der KI-Endpunkt nicht erreichbar (Netzfehler, Zeitlimit, 5xx, 429), wird die Auswertung zurückgestellt, ohne einen Versuch zu verbrauchen – höchstens 24 Stunden lang. Abgelehnte Anfragen (401, 403, 404, 400) enden sofort mit Meldung.
- `ANTHROPIC_API_KEY` aus der Umgebung gilt nur noch, solange in den Einstellungen kein KI-Endpunkt angelegt ist.

## 0.2.5 – 18.12.2026

Kontakte am Wohnobjekt und am Mietverhältnis.

### Neu

- Wohnobjekt: Abschnitt „Kontakte“ unter den Stammdaten für WEG-Verwaltung, Mietverwaltung, Hausmeister, Verwaltungsbeirat (Vertretung der Eigentümergemeinschaft), Handwerker, Versorger und Sonstige – mit Name oder Firma, Bezeichnung, E-Mail, Telefon, Mobil, Anschrift und Notiz. Nach Rolle gruppiert; E-Mail und Telefon sind anklickbar.
- Mietverhältnis: Abschnitt „Weitere Kontakte“ unter den Mietern für Personen, die nicht Vertragspartner sind (Bürge, Betreuer, Angehörige, Ansprechpartner, Sonstige).
- Kontakte anlegen und ändern ab der Rolle Bearbeiter, löschen ab Bearbeiter in der Web-Oberfläche. Wohnobjekte und Mietverhältnisse mit Kontakten lassen sich erst löschen, wenn die Kontakte entfernt sind.
- REST `/api/v1/kontakte` und MCP-Werkzeuge `liste_kontakte`, `get_kontakt`, `create_kontakt`, `update_kontakt`; `get_wohnobjekt` und `get_mietverhaeltnis` liefern die Kontakte mit. Kein Löschen über Keys.

## 0.2.4 – 18.12.2026

Verwaltung: Administratoren schalten weitere Personen in der Oberfläche frei und sehen das AuditLog.

### Neu

- Einstellungen, Abschnitt „Personen und Einladungen“ (nur für Administratoren): Personen per E-Mail-Adresse mit Rolle freischalten, Rolle ändern, aussperren und wieder freischalten. Die Liste zeigt alle Nutzer und Einladungen mit Rolle, Anmelde-Anbieter, letzter Sitzung und Zahl aktiver API-Keys; Adressen aus `ADMIN_EMAILS` sind gekennzeichnet und lassen sich weder herabstufen noch aussperren.
- Eine Rollenänderung gilt sofort, auch in einer bereits geöffneten Sitzung und für die API-Keys der Person. Aussperren beendet alle Sitzungen der Person und widerruft ihre aktiven API-Keys; ihre Einträge im AuditLog bleiben erhalten.
- Administratoren können sich nicht selbst aussperren oder herabstufen; es bleibt immer mindestens ein Administrator.
- AuditLog unter Einstellungen › AuditLog: alle Änderungen, neueste zuerst, 50 je Seite, Filter nach Zeitraum, Person, Kanal (Web oder API-Key), Objektart und Aktion. Noch vorhandene Objekte sind verlinkt.
- Hilfe: Abschnitt „Personen freischalten“.

### Geändert

- Die Rolle einer Web-Sitzung richtet sich bei jeder Anfrage auch nach der aktuellen Freischaltung (`ADMIN_EMAILS`, Einladung).

### Behoben

- Beim Anlegen des ersten API-Keys schloss sich der Dialog sofort, und der Key wurde nicht angezeigt.

## 0.2.3 – 18.12.2026

Schnittstellen: Programme und KI-Assistenten greifen mit einem API-Key auf die Stammdaten zu.

### Neu

- Einstellungen: API-Keys anlegen (Name, Rechte „Lesen“ oder „Schreiben“, optional gültig bis), Liste mit Präfix, Status und letzter Nutzung, Widerrufen mit Rückfrage. Der Key wird nur direkt nach dem Anlegen einmal angezeigt; gespeichert wird nur ein Hash. Administratoren sehen und widerrufen alle Keys.
- REST-API unter `/api/v1`: Übersicht, Hausverwaltungen, Wohnobjekte, Wohnungen und Mietverhältnisse lesen; mit Schreib-Key anlegen und ändern (`base_version` gegen gleichzeitige Änderungen). Beträge in Cent, Datum `JJJJ-MM-TT`. Kein Löschen.
- MCP-Server unter `/api/mcp` (Streamable HTTP) für KI-Assistenten mit denselben Lese- und Schreibmöglichkeiten; gespeicherte Texte werden als Daten gekennzeichnet.
- Ein Key hat höchstens die Rechte seiner Person; eine Herabstufung wirkt sofort. Höchstens 120 Anfragen je Minute und Key, höchstens 20 aktive Keys je Person. Schreibzugriffe über Keys stehen mit Key-Präfix im Änderungsprotokoll.
- Hilfe: Abschnitt „API-Keys, REST und MCP“; Beschreibung der API in `docs/api.md`.

## 0.2.2 – 18.12.2026

Dokumente und Abrechnungen.

### Neu

- Dokumente (PDF, JPEG, PNG, WebP, Text bis 25 MB) an Wohnobjekt, Wohnung, Mietverhältnis oder Abrechnung hochladen, ansehen, herunterladen, bearbeiten und umhängen. Der Dateityp wird am Inhalt geprüft; umbenannte Dateien werden abgelehnt. Gleiche Dateien werden nur einmal abgelegt.
- Der Text von PDF- und Textdateien wird im Hintergrund ausgelesen und ist am Dokument einsehbar.
- Abrechnungen: Hausgeld (von der Hausverwaltung, je Wohnung und Jahr) und Nebenkosten (an den Mieter, je Mietverhältnis und Jahr) mit Posten. Summen, Vorauszahlungen (aus dem Mietvertrag) und Ergebnis werden vorgeschlagen und lassen sich überschreiben. Status Entwurf, Erhalten, Versendet, Erledigt.
- Seite „Abrechnungen“ nach Jahr mit Filter nach Art und Status; Detailseite mit Posten, Summen und Dokumenten.
- KI-Auswertung (optional, Claude API): Ein Dokument „an die KI senden“; Beträge, Zeitraum und Posten erscheinen als Vorschlag an der Abrechnung und werden erst nach Bestätigung übernommen.
- Reiter „Abrechnungen“ und „Dokumente“ an der Wohnung, Dokumente am Wohnobjekt, Abrechnungen und Dokumente am Mietverhältnis.
- Übersicht: Karte „Offene Abrechnungen“.
- Hintergrund-Worker (`npm run worker`) mit Warteschlange in der Datenbank und automatischer Wiederholung.
- Hilfe: Abschnitt „Dokumente und Abrechnungen“.

## 0.2.1 – 18.12.2026

Stammdaten: Der Bestand lässt sich vollständig erfassen.

### Neu

- Hausverwaltungen: Liste, Anlegen, Detailseite mit Kontaktdaten und betreuten Wohnobjekten.
- Wohnobjekte: Karten mit Adresse, Hausverwaltung und Zahl der vermieteten und leeren Wohnungen; Detailseite mit Wohnungen, aktuellem Mieter und Miete.
- Wohnungen: Reiter Überblick, Kauf (Kaufdatum, Kaufpreis, Notar, Grundbuch) und Mietverhältnisse als Zeitstrahl mit sichtbarem Leerstand.
- Mietverhältnisse mit mehreren Mietern (E-Mail, Telefon), Kaltmiete, Nebenkosten-Vorauszahlung und Kaution; Bearbeiten und Beenden. Überschneidende Zeiträume werden abgelehnt.
- Übersicht mit echten Kennzahlen: Wohnobjekte, Wohnungen, vermietet/leer, Kaltmiete im Monat.
- Beträge in Euro im deutschen Format („1.234,56“), Datumsangaben als TT.MM.JJJJ.
- Gleichzeitige Änderungen werden erkannt („Wurde inzwischen geändert“); Löschen nur für Administratoren und nur, wenn nichts mehr daran hängt.
- Hilfe: Abschnitt „Bestand erfassen“.

### Geändert

- Bereiche, die noch entstehen, zeigen „Folgt in einer späteren Version“ statt interner Paketnummern.

## 0.2.0 – 18.12.2026

Neuaufbau als Paket 0 „Fundament“. Der bisherige Stand (Express-Backend, Vite-Frontend, Passwort-Anmeldung) ist entfernt.

### Neu

- Anmeldung mit GitHub oder Google; nur freigeschaltete, beim Anbieter bestätigte E-Mail-Adressen.
- Rollen Betrachter, Bearbeiter und Administrator; die Rolle wird bei jeder Anmeldung abgeglichen.
- Neue Oberfläche mit Seitenleiste, mobilem Menü sowie hellem und dunklem Erscheinungsbild.
- Seiten Übersicht und Hilfe; die übrigen Bereiche sind vorbereitet und folgen in den nächsten Paketen.
- Vollständiges Datenmodell für Wohnobjekte, Wohnungen, Mietverhältnisse, Abrechnungen, Dokumente und E-Mails.
- Änderungsprotokoll aller schreibenden Aktionen (AuditLog).
- Healthcheck unter `/api/health` und Betrieb als Docker-Stack.
