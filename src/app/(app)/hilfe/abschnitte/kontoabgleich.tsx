// Hilfe-Abschnitt „Kontoabgleich“ (Paket „konto“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Kontoabgleich: HilfeAbschnitt = {
  id: "kontoabgleich",
  gruppe: "finanzen",
  titel: "Kontoabgleich",
  kurz: "Kontoauszug als CSV-Datei einlesen: Mieten, Darlehensraten, Hausgeld und Grundsteuer werden erkannt, sichere Treffer sofort gebucht.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        <strong>Wozu.</strong> Statt jede Mietzahlung, Darlehensrate und Hausgeld-Überweisung von Hand zu erfassen, lesen Sie
        die Umsätze Ihres Bankkontos ein. Die App erkennt, was zur Vermietung gehört, bucht sichere Treffer sofort und legt
        den Rest mit Vorschlag und Begründung zur Prüfung vor.
      </p>
      <p>
        <strong>Datei hochladen.</strong> Exportieren Sie im Online-Banking die Umsätze als <strong>CSV-Datei</strong> und
        laden Sie sie unter <strong>Buchungen › Kontoabgleich</strong> hoch (bis 5 MB). Spalten wie Buchungsdatum, Empfänger,
        Verwendungszweck, Betrag und IBAN erkennt die App bei gängigen Exporten selbst; sonst ordnen Sie die Spalten einmal
        zu, und die App merkt sich das für diese Kopfzeile. Ist das Datum mehrdeutig (z. B. 01/02/2026), fragt sie nach.
      </p>
      <p>
        <strong>Sofort gebucht</strong> wird nur bei <strong>bekannter IBAN und passendem Betrag</strong>: Miete in Höhe der
        Warmmiete des Monats laut Mietkonto (auch des Folgemonats, wenn am Monatsende gezahlt wird), Darlehensrate mit
        Tilgung + Zins = Betrag laut Verwendungszweck, Hausgeld in Höhe des bisherigen Hausgelds (Hausgeld + Rücklage),
        Grundsteuer in Höhe der Jahres- bzw. Vierteljahresrate der erfassten Grundsteuer – und nur, wenn es am selben Ort
        für denselben Monat noch <strong>keine Buchung derselben Art</strong> gibt und im Jahr kein Jahresbetrag erfasst
        ist (siehe „Schon gebucht?“). Eine Mietzahlung wird wie „Mietzahlung erfassen“ Monat für Monat verteilt.
      </p>
      <p>
        <strong>In die Prüfliste</strong> kommt alles andere – mit Vorschlag und Begründung: unbekannte IBAN, abweichender
        Betrag, Miete mit Nachzahlung (mit Aufteilung), Sonderumlage (steuerlich je nach Zweck), Abrechnungsergebnis der
        Hausverwaltung, Kaution (siehe unten). Je Umsatz: <strong>Buchen</strong>, <strong>Andere Zuordnung wählen</strong> oder{" "}
        <strong>Nicht buchen</strong>; gleichartige Vorschläge lassen sich gesammelt buchen.
      </p>
      <p>
        <strong>Zuordnung merken.</strong> Beim Bestätigen merkt sich die App auf Wunsch die IBAN zum Mietverhältnis (auch,
        wenn eine andere Person für den Mieter zahlt), die Vertragsnummer der Hausverwaltung zur Einheit, das Kassenzeichen
        zur Grundsteuer bzw. die IBAN zum Darlehen. Erst danach bucht sie gleichartige Umsätze ohne Rückfrage. Unter{" "}
        <strong>Zuordnungen und Regeln</strong> sehen und löschen Sie das Gemerkte und können eine IBAN von Hand hinterlegen.
      </p>
      <p>
        <strong>Nicht buchen.</strong> Umsätze ohne Bezug zur Vermietung (Zinsen der Bank, private Zahlungen) markieren Sie
        als „nicht buchen“, auf Wunsch als Regel (Gegenseite, IBAN oder Stichwort im Verwendungszweck); solche Umsätze
        erscheinen künftig nicht mehr.
      </p>
      <p>
        <strong>Schon gebucht? Verknüpfen statt doppelt buchen.</strong> Die App bucht nicht von selbst, wenn am selben Ort
        (Einheit bzw. Objekt; bei Mieten dasselbe Mietverhältnis; bei Darlehen der Ort des Darlehens; Buchungen am Wohnobjekt ohne Einheit zählen für jede seiner Einheiten mit) schon eine noch nicht
        verknüpfte Buchung derselben Art besteht – <strong>im selben Monat</strong> (z. B. Hausgeld von Hand am 01.11.,
        Überweisung am 15.11.) oder <strong>als Jahresbetrag</strong> (eine Buchung im Jahr mit mindestens dem Dreifachen,
        z. B. „Zinsen laut Jahreskontoauszug“). Bei Mieten zusätzlich, wenn der Monat schon bezahlt ist und die Zahlung als
        Vorauszahlung in künftige Monate liefe (<strong>Doppelzahlung?</strong>). Solche Umsätze stehen in der Prüfliste mit
        <strong>Mit vorhandener Buchung verknüpfen</strong>; <strong>Trotzdem buchen</strong> geht nur mit ausdrücklichem
        Haken, gesammelt gebucht werden sie nie. Die Zusammenfassung eines Imports nennt ihre Zahl. Dieselbe oder eine
        überlappende Datei erneut einlesen ist unbedenklich: bekannte Umsätze werden übersprungen und gezählt.
      </p>
      <p>
        <strong>Auf mehrere Einheiten aufteilen.</strong> Bucht die Gemeinde die Grundsteuer zweier Wohnungen in{" "}
        <strong>einer</strong> Lastschrift ab (oder zahlen Sie eine Rechnung für mehrere Einheiten), wählen Sie in der
        Prüfliste <strong>Auf mehrere Einheiten aufteilen</strong>: je Zeile ein Ort (Einheit oder Wohnobjekt, an dem Sie
        buchen dürfen) und ein Betrag, dazu eine gemeinsame Kategorie und Beschreibung. Die Zeilen müssen zusammen genau den
        Betrag ergeben; der Rest steht unter den Zeilen, <strong>Rest übernehmen</strong> trägt ihn in eine Zeile ein. Als
        Vorschlag (bitte prüfen) teilt die App <strong>nach der erfassten Jahres-Grundsteuer</strong> der Einheiten,{" "}
        <strong>gleichmäßig</strong> oder <strong>nach Wohnfläche</strong>. Nach Grundsteuer rechnet sie über das Jahr: Was
        bei einer Einheit schon gebucht ist, zählt mit, und die letzte Rate gleicht Rundungen aus – zusammen ergeben die
        Raten je Einheit genau ihren Jahresbetrag (z. B. 72,95 € und 72,97 € aus Raten zu 36,47 € und 36,51 €). Fehlt für
        eine Einheit die Grundsteuer des Jahres, teilen Sie von Hand. Je Zeile prüft die App „Schon gebucht?“: Eine Zeile
        mit Befund übernimmt auf Wunsch die vorhandene Buchung (<strong>verknüpfen</strong>) oder wird nach ausdrücklicher
        Bestätigung <strong>trotzdem gebucht</strong>. Ergebnis: je Zeile eine Buchung, alle mit dem einen Umsatz
        verknüpft. Nicht aufteilen lassen sich Mieten und Nebenkosten (das Mietkonto verteilt sie je Mietverhältnis) und
        Darlehensraten (sie gehören zu genau einem Darlehen und führen dessen Restschuld nach).
      </p>
      <p>
        <strong>Aufteilung merken.</strong> Mit <strong>Aufteilung merken</strong> erkennt die App künftige Umsätze
        desselben Gegenkontos (auf Wunsch nur mit einem Wert im Verwendungszweck, etwa dem Kassenzeichen) und legt sie mit
        ausgerechneter Aufteilung in die Prüfliste – nach Jahres-Grundsteuer, festen Anteilen, gleichmäßig oder nach
        Wohnfläche. Sofort gebucht wird nur nach Jahres-Grundsteuer, wenn für alle Einheiten die Grundsteuer des Jahres
        erfasst ist, der Betrag der offenen Rate entspricht (ein Viertel der Jahressumme bzw. der Rest des Jahres) und in
        keiner Zeile schon etwas gebucht ist. Unter <strong>Zuordnungen und Regeln</strong> sehen Sie die Orte der
        Aufteilung und können Kategorie, Regel, Schlüssel und feste Anteile ändern oder die Aufteilung löschen.
        Zurücknehmen einer automatisch gebuchten Aufteilung löscht alle ihre Buchungen.
      </p>
      <p>
        <strong>Zurücknehmen.</strong> Die Zusammenfassung eines Imports nennt, was gebucht, schon bekannt, zur Prüfung und
        übergangen ist. Jede automatische Buchung lässt sich dort einzeln zurücknehmen: die Buchungen werden gelöscht, der
        Umsatz kommt wieder in die Prüfliste.
      </p>
      <p>
        <strong>Darlehensrate.</strong> Die Rate wird in Zins und Tilgung geteilt (beide am Ort des Darlehens), die Restschuld
        auf den im Verwendungszweck genannten Saldo gesetzt – nur, wenn der Umsatz neuer ist als der bisherige Stand. Beim
        Zurücknehmen bleibt die Restschuld; ändern Sie sie bei Bedarf am Darlehen. Sind die Zinsen des Jahres schon als
        Jahresbetrag erfasst, wählen Sie in der Prüfliste <strong>Nur Restschuld nachführen</strong> (nichts wird gebucht)
        oder verknüpfen.
      </p>
      <p>
        <strong>Hausgeld und Rücklage.</strong> Gebucht wird das volle Hausgeld an der Einheit. Nennt die Hausverwaltung im
        Verwendungszweck den Rücklagenanteil („Hausgeld 686,56 Ruecklage 203,44“), gilt die Summe des Jahres im Steuer-Report
        als <strong>vorläufige Zuführung</strong> zur Rücklage, bis die Hausgeld-Abrechnung erfasst ist. Ein von Hand
        eingetragener Wert laut Wirtschaftsplan hat Vorrang. Trägt nicht jede Hausgeld-Zahlung des Jahres einen Anteil aus
        dem Kontoauszug (z. B. nur eine von 13 eingelesen), zieht der Report den bekannten Teil ab, kennzeichnet ihn als
        „unvollständig“ und nennt die Einheit unter „Bitte prüfen“.
      </p>
      <p>
        <strong>Was gespeichert wird.</strong> Die Datei selbst nicht (nur Dateiname, Zeitpunkt, Zahlen, Zeitraum und eine
        Prüfsumme). Für erledigte Umsätze nur Fingerabdruck, Datum, Betrag, Status und die Buchungen, für übergangene nur der
        Fingerabdruck. Für offene Vorschläge zusätzlich Name der Gegenseite, Verwendungszweck und die IBAN – die IBAN nie im
        Klartext, angezeigt nur maskiert (z. B. DE…2051). Diese Angaben werden mit der Erledigung gelöscht, spätestens nach
        90 Tagen. Importe und Vorschläge sieht nur die Person, die eingelesen hat. Assistenten können über die Schnittstelle
        mit Schreib-Key einlesen und buchen.
      </p>
      <p>
        <strong>Grenzen.</strong> Die App hat keinen Zugang zu Ihrem Bankkonto; Umsätze kommen nur über die hochgeladene
        Datei.
      </p>
      <p>
        <strong>Kaution.</strong> Umsätze mit dem Stichwort „Kaution“ werden nicht gebucht, sondern als{" "}
        <strong>Kautionsbewegung</strong> am Mietverhältnis erfasst (ohne Wirkung auf Mietkonto und Steuer-Report). Eine
        Einzahlung von der gemerkten IBAN des Mieters in Höhe einer offenen Rate bzw. des offenen Rests der vereinbarten
        Kaution erfasst die App sofort; sonst schlägt sie sie vor. Eine Überweisung an eine andere IBAN gilt als
        Weiterleitung auf das Kautionskonto und wird nicht gebucht (auf Wunsch als Regel merken); eine Überweisung an den
        Mieter bzw. nach dem Mietende in Höhe des Guthabens schlägt sie als Rückzahlung vor – nie automatisch.
      </p>
    </>
  ),
};
