// Hilfe-Abschnitt „Steuer-Report nach Anlage V“ (Paket „steuer“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const SteuerReport: HilfeAbschnitt = {
  id: "steuer-report",
  gruppe: "finanzen",
  titel: "Steuer-Report: Anlage V, Rücklage, Abschreibung, Verteilung",
  kurz: "Gliederung in Anlehnung an die Anlage V, Erhaltungsrücklage, Abschreibung, verteilte Erhaltungsaufwendungen und „Bitte prüfen“.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Der Steuer-Report unter <strong>Steuer › Steuer-Report</strong> ist eine <strong>Zusammenstellung für die
        Steuererklärung – ein Überschlag, keine Steuerberatung</strong>. Er rechnet nach Zu- und Abfluss aus Ihren
        Buchungen (Jahr der Zahlung), zieht selbst genutzte Zeiträume taggenau heraus und rechnet je Eigentümer nach
        Anteilen. Seit dieser Version gliedert er <strong>in Anlehnung an die Anlage V</strong> – bewusst ohne
        Zeilennummern, weil die sich jährlich ändern: Einnahmen (Mieteinnahmen, Umlagen, sonstige Einnahmen) und
        Werbungskosten (Abschreibung getrennt nach Gebäude und beweglichen Wirtschaftsgütern, Schuldzinsen, Erhaltungsaufwendungen, umlagefähige laufende Kosten, nicht
        umlagefähige Kosten und Verwaltung, sonstige Werbungskosten), darunter Summen und Überschuss. Jede Rubrik lässt
        sich aufklappen bis zur einzelnen Buchung mit Beleg; „So gerechnet“ zeigt den Rechenweg. Erstattungen an Mieter
        mindern die Umlagen, Erstattungen aus der Hausgeld-Abrechnung die laufenden Kosten.
      </p>
      <p>
        Der Report beginnt mit der <strong>Zusammenfassung</strong>, danach folgt „Bitte prüfen“. Die Gliederung je Einheit und die
        Liste der Buchungen sind zugeklappt; ein Tipp öffnet sie, die Links oben springen zum Abschnitt. Im PDF
        steht alles; der Ausdruck über den Browser nennt unter „Gesamt“ die Summen je Rubrik und danach je Einheit jede Buchung einmal, nach Datum. Mehrere Jahre nebeneinander zeigt <strong>Auswertungen › Steuer</strong>.
      </p>
      <p>
        <strong>Erhaltungsrücklage (Eigentumswohnungen):</strong> Nach dem Urteil des Bundesfinanzhofs vom 14.01.2025
        (IX R 19/24) ist das Geld, das in die Erhaltungsrücklage der Gemeinschaft fließt, im Jahr der Zahlung noch keine
        Werbungskost; abziehbar wird es erst, wenn die Gemeinschaft es für Erhaltungsmaßnahmen ausgibt. Tragen Sie darum
        an der <strong>Hausgeld-Abrechnung</strong> die <em>Zuführung zur Erhaltungsrücklage</em> und die <em>aus der
        Rücklage bezahlte Erhaltung</em> ein (jeweils Anteil Ihrer Einheit; die KI-Auswertung schlägt beides vor, wenn
        die Abrechnung es ausdrücklich nennt). Der Report zieht die Zuführung vom gebuchten Hausgeld ab und setzt die
        bezahlte Erhaltung als Erhaltungsaufwand an. Beispiel: Hausgeld 12 × 310 € = 3.720 €, Zuführung 780 € → 2.940 €
        als laufende Kosten. Fehlt die Abrechnung noch, rechnet der Report nicht still mit null: Das Hausgeld steht
        vorläufig voll da, und unter „Bitte prüfen“ können Sie die geplante Zuführung laut <strong>Wirtschaftsplan</strong>
        eintragen – sie gilt vorläufig, bis die Abrechnung vorliegt.
      </p>
      <p>
        <strong>Abschreibung (AfA):</strong> Im Reiter <strong>Geld</strong> einer Einheit (oder am Objekt) legen Sie
        eine Abschreibungsreihe an: Bemessungsgrundlage (Gebäudeanteil der Anschaffungskosten samt Nebenkosten, ohne
        Boden), Satz und Beginn, optional ein Ende (Ende der Vermietung oder Verkauf). Der Satz ist aus dem Baujahr
        vorbelegt (§ 7 Abs. 4 EStG: 3 % ab Fertigstellung 2023, 2 % für 1925 bis 2022, 2,5 % davor) und überschreibbar.
        Die App rechnet den Jahresbetrag, im ersten und letzten Jahr monatsgenau (ein Zwölftel je Monat, der Monat des
        Beginns zählt mit), nie über die Bemessungsgrundlage hinaus. Beispiel: 300.000 € zu 2 % ab 15.04. → 9/12 von
        6.000 € = 4.500 €. Mehrere Reihen sind möglich, etwa für nachträgliche Herstellungskosten. Wird ein Kaufkandidat
        übernommen, schlägt die Übernahme eine Reihe aus dem Szenario vor (abwählbar).
      </p>
      <p id="bewegliche-wirtschaftsgueter">
        <strong>Bewegliche Wirtschaftsgüter:</strong> Möbel, eine Einbauküche oder Geräte schreiben Sie getrennt vom
        Gebäude ab. Im selben Reiter legen Sie unter „Bewegliche Wirtschaftsgüter“ Bezeichnung, Kaufpreis (mit
        Umsatzsteuer, Lieferung und Aufbau), Datum und <strong>Nutzungsdauer in Jahren</strong> an, optional mit Beleg. Die
        App verteilt den Preis gleichmäßig (§ 7 Abs. 1 EStG); im ersten Jahr zählt ab dem Monat der Anschaffung je Monat
        ein Zwölftel, im letzten der Rest. Beispiel: 2.000 € über 10 Jahre ab Oktober 2023 → 2023: 50 €, 2024 bis 2032: je
        200 €, 2033: 150 €. Für Möbel in vermieteten Wohnungen schlägt die App zuerst 10 Jahre vor (AfA-Tabelle
        Gastgewerbe, „Möbel, übrige“), daneben 13 Jahre wie bei Büromöbeln. Die Vorschläge für die Nutzungsdauer stammen aus
        den AfA-Tabellen des Bundesfinanzministeriums und sind ein Anhaltspunkt; eine eigene Tabelle für vermietete Wohnungen gibt es nicht.
        Eine <strong>Einbauküche</strong> gilt samt Spüle, Herd und eingebauten Geräten als ein Wirtschaftsgut mit zehn
        Jahren (Bundesfinanzhof, Urteil vom 03.08.2016, IX R 14/15); frei stehende Geräte legen Sie einzeln an. Ist ein
        Gegenstand verkauft oder entsorgt, tragen Sie „Abgegangen am“ ein: Die Abschreibung endet mit diesem Monat, der
        Restwert erscheint unter „Bitte prüfen“ und wird nicht von selbst abgesetzt.
      </p>
      <p>
        <strong>Geringwertige Wirtschaftsgüter:</strong> Kostet ein selbstständig nutzbarer Gegenstand höchstens 800 €
        netto (bei 19 % Umsatzsteuer 952 € brutto), dürfen Sie ihn im Jahr der Anschaffung ganz absetzen (§ 9 Abs. 1 Satz 3
        Nr. 7 mit § 6 Abs. 2 EStG). Der Nettopreis zählt auch ohne Vorsteuerabzug (R 9b Abs. 2 EStR). Das Formular weist
        darauf hin; Sie entscheiden und buchen dann statt der Abschreibung eine normale Ausgabe.
      </p>
      <p>
        <strong>Größere Erhaltungsaufwendungen verteilen (§ 82b EStDV):</strong> Bei einer Ausgabe der Kategorie
        Instandhaltung können Sie „steuerlich verteilen auf 2 bis 5 Jahre“ wählen. Der Report setzt dann je Jahr den
        gleichen Teil an (Restcent im letzten Jahr), beginnend im Jahr der Zahlung; die Teile späterer Jahre stehen dort
        als eigene Zeile mit Verweis auf Buchung und Beleg. Endet die Vermietung im Verteilungszeitraum (Ende der
        Abschreibung oder Beginn einer Selbstnutzung), ist der Rest in diesem Jahr abzusetzen – der Report setzt das nicht
        selbst um, sondern weist darauf hin und bietet <strong>„Rest in diesem Jahr ansetzen“</strong> an.
      </p>
      <p>
        <strong>Bitte prüfen</strong> oben im Report sammelt Hinweise mit Fundstelle: fehlende Rücklagen-Angabe,
        vermietete Einheit ohne Abschreibung, Instandhaltung in den ersten drei Jahren über 15 % der Bemessungsgrundlage
        (anschaffungsnahe Herstellungskosten, § 6 Abs. 1 Nr. 1a EStG; netto mit angenommenen 19 % Umsatzsteuer, die App
        bucht nichts um), Kaltmiete unter 66 % einer erfassten Vergleichsmiete (§ 21 Abs. 2 EStG; nichts gerechnet),
        offener Verteilungsrest bei Ende der Vermietung, der Restwert eines abgegangenen Wirtschaftsguts und eine als
        steuerrelevant markierte Tilgung. Gleichartige
        Hinweise stehen <strong>gebündelt in einer Zeile</strong>, z. B. „3 vermietete Einheiten ohne Abschreibung“ –
        aufklappbar mit den Einheiten als Links direkt zum Abschnitt „Abschreibung (Gebäude)“. Hinweise mit eigener
        Aktion (Wirtschaftsplan eintragen, Rest ansetzen) bleiben je Einheit einzeln. Die Zahl in der Überschrift zählt
        <strong>Fälle</strong> (jede betroffene Einheit bzw. jeden Hinweis), nicht die Zeilen.
      </p>
      <p>
        <strong>Bewusst ohne Abschreibung:</strong> Hat eine vermietete Einheit keinen eigenen Gebäudeanteil (z. B. ein
        Stellplatz, dessen Anteil in der Wohnung steckt) oder ist sie bereits voll abgeschrieben, setzen Sie im Abschnitt
        „Abschreibung (Gebäude)“ der Einheit den Haken „Bewusst ohne Abschreibung“ mit optionalem kurzem Grund – oder
        direkt im Report mit „Bewusst ohne“ neben der Einheit. Dann erscheint für sie kein Hinweis mehr; am Abschnitt
        steht der Vermerk und lässt sich dort zurücknehmen. Legen Sie später doch eine Abschreibungsreihe an (an der
        Einheit oder am Objekt, die dann für alle seine Einheiten gilt), setzt die App den Vermerk zurück und sagt es
        beim Anlegen.
      </p>
      <p id="steuerberater-pdf">
        <strong>PDF für den Steuerberater:</strong> Der Knopf oben im Report erzeugt für das gewählte Jahr ein Dokument –
        für alle Objekte oder eines, beim Filter „Eigentümer“ mit dessen Anteil. Es enthält das Ergebnis je Bereich, die
        Gliederung je Einheit mit den Abschreibungen, „Bitte prüfen“ und im Anhang alle Buchungen je Rubrik mit
        Beleg-Kennung (B1, B2 …), jede einmal, nach Datum und Betrag. Wie Abschreibung, verteilter Erhaltungsaufwand und
        Rücklage gerechnet sind, zeigt die Herleitung bei der Einheit; der Anhang verweist darauf. Es gilt <strong>eine Summe: die des Reports</strong>. Die Jahresmappe nennt andere
        Summen, weil sie jede Buchung mit vollem Betrag zählt; die <strong>Überleitung</strong> im PDF zeigt Schritt für
        Schritt, was dazwischen liegt (nicht steuerrelevante Buchungen, Selbstnutzung, verteilte Teile, Erstattungen,
        Rücklage, Abschreibungen). Sie laden das PDF herunter, bekommen es als ZIP zusammen mit allen Belegen des Jahres
        oder legen es als Dokument am Objekt ab (nur für ein einzelnes Objekt, nicht für Mieter sichtbar). Dieselbe
        Überleitung steht aufklappbar am Ende des Reports.
      </p>
      <p>
        <strong>Grenzen:</strong> keine Steuerberatung; keine Zeilennummern und kein Ausfüllen des Vordrucks; keine degressive oder Sonder-AfA,
        keine kürzere Nutzungsdauer per Gutachten (Satz von Hand ändern); die zehn Tage um den Jahreswechsel bei
        regelmäßig wiederkehrenden Zahlungen (§ 11 EStG) berücksichtigt der Report nicht – maßgeblich ist das
        Buchungsdatum. Die <strong>CSV</strong> enthält zusätzlich die Gliederung (eine Zeile je Posten mit Rubrik,
        Betrag, Rechenweg, Buchungs- und Beleg-Id) und „Bitte prüfen“ (je Einheit eine Zeile mit Art, Zusammenfassung
        und Id). Die Jahresmappe zeigt in der Sicht „steuerlich“
        die Abschreibung und verteilte Teile als eigene Zeilen ohne Beleg. Den Report gibt es nur in der Web-Oberfläche (Summen je Jahr auch über REST und MCP, Art „auswertungen“);
        Abschreibungsreihen lassen sich auch über REST und MCP lesen, anlegen und ändern.
      </p>
    </>
  ),
};
