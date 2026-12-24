// Hilfe-Abschnitt „Finanzen und Steuer-Report“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Finanzen: HilfeAbschnitt = {
  id: "finanzen",
  gruppe: "finanzen",
  titel: "Finanzen und Steuer-Report",
  kurz: "Buchungen, Darlehen, Grundsteuer und der Steuer-Report je Jahr.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Unter <strong>Buchungen</strong> (Reiter Buchungen, Darlehen, Grundsteuer) erfassen Sie{" "}
        <strong>Buchungen</strong> (Einnahmen und Ausgaben), <strong>Darlehen</strong> und die{" "}
        <strong>Grundsteuer</strong>. Die Liste der Buchungen startet im laufenden Jahr; „alle Jahre“ wählen Sie im
        Filter. Jede Buchung und jedes Darlehen gehört entweder zu einer Einheit oder zum Wohnobjekt selbst – etwa die
        Gebäudeversicherung, die nicht einer Einheit zugeordnet ist. Dieselben Angaben finden Sie im Reiter{" "}
        <strong>Geld</strong> einer Einheit und auf der Seite des Wohnobjekts.
      </p>
      <p>
        Eine Buchung hat Art, Kategorie, Betrag (immer positiv), Datum und optional eine Beschreibung, das Mietverhältnis
        (bei Mieteinnahmen) und einen <strong>Beleg</strong> aus den Dokumenten desselben Orts – bei einer Einheit auch
        aus den Dokumenten ihrer Mietverhältnisse und Abrechnungen. Welche Kategorien möglich sind, hängt von der Art ab
        (Miete nur als Einnahme, Instandhaltung nur als Ausgabe). Der Haken <strong>steuerrelevant</strong> ist
        vorbelegt: Nur die Tilgung zählt nicht, alles andere schon – auch die Nebenkosten-Vorauszahlungen der Mieter,
        denen Hausgeld und Grundsteuer als Ausgaben gegenüberstehen; Sie können ihn je Buchung
        ändern. Die Liste lässt sich nach Jahr, Ort, Art, Kategorie, „steuerrelevant“ und Beleg filtern und zeigt die
        Summen der Treffer. Bei Darlehen erscheint ein Hinweis, wenn die Zinsbindung in den nächsten zwölf Monaten endet.
      </p>
      <p id="beleg-buchen">
        <strong>Beleg beim Buchen hochladen</strong>: Im Buchungsformular wählen Sie entweder ein vorhandenes Dokument
        oder laden unter <strong>Oder neuen Beleg hochladen</strong> eine Datei hoch – am Handy auch direkt ein Foto mit
        der Kamera. Beim Speichern legt die App die Datei als Dokument der Kategorie <strong>Rechnung</strong> am Ort der
        Buchung ab (Titel aus der Beschreibung, Datum der Buchung) und verknüpft sie als Beleg; der Text wird wie bei
        jedem Upload ausgelesen. Liegt dieselbe Datei dort schon als Dokument, wird dieses verknüpft statt ein zweites
        angelegt (mit Hinweis). Passt die Datei nicht (Typ, mehr als 25 MB, Foto über 250 Megapixel), steht die Meldung
        am Dateifeld und Ihre Eingaben bleiben stehen; scheitert die Buchung, bleibt auch kein Dokument zurück. Ausgaben
        ohne Beleg zeigt der Filter <strong>Beleg: ohne Beleg</strong> (nur Ausgaben) – dieselbe Regel wie die Lücken der{" "}
        <a href="#belege" className="text-akzent underline-offset-4 hover:underline">
          Jahresmappe
        </a>
        ; an solchen Buchungen öffnet <strong>Beleg hinzufügen</strong> das Formular direkt am Dateifeld. Fotos und Scans
        von unterwegs, die im <strong>Eingang</strong> liegen, buchen Sie dort mit <strong>Als Beleg buchen</strong>:
        Ort und Buchungsangaben eintragen, und Dokument und Buchung entstehen in einem Schritt; der Eintrag ist danach
        erledigt. Die App rät dabei keine Beträge aus der Datei – die Felder füllen Sie selbst.
      </p>
      <p>
        Der <strong>Steuer-Report</strong> fasst ein Jahr zusammen: steuerrelevante Einnahmen und Ausgaben nach
        Kategorie, die Grundsteuer und den Überschuss – gesamt, je Einheit und getrennt für Buchungen am Wohnobjekt
        (sie werden nicht auf die Einheiten verteilt). Die erfasste Grundsteuer zählt nur, wenn es für die Einheit im
        selben Jahr keine Buchung der Kategorie Grundsteuer gibt – so wird nichts doppelt gezählt. Darunter stehen die
        einzelnen Buchungen mit Beleg. Mit <strong>CSV herunterladen</strong> erhalten Sie den Report für Excel oder
        LibreOffice (Semikolon, deutsches Zahlenformat). Gliederung in Anlehnung an die Anlage V, Erhaltungsrücklage,
        Abschreibung und verteilte Erhaltungsaufwendungen beschreibt{" "}
        <a href="#steuer-report" className="text-akzent underline-offset-4 hover:underline">
          Steuer-Report: Anlage V, Rücklage, Abschreibung, Verteilung
        </a>
        . Der Report rechnet keine Steuer aus – er ist ein Überschlag, keine Steuerberatung.
      </p>
      <p id="anfahrt">
        <strong>Anfahrt erfassen</strong>: Der Knopf steht oben an jeder Einheit. Sie geben Tag, Grund und Strecke an; die
        einfache Entfernung kommt vom Wohnobjekt (dort unter „Bearbeiten“ das Feld „Entfernung“, oder Sie speichern sie
        beim ersten Mal gleich mit). Vorgewählt sind Hin- und Rückfahrt. Der Betrag ergibt sich immer aus Strecke und
        Kilometersatz, z. B. 2 × 23 km × 0,30 € = 13,80 €. Haben Sie auf derselben Fahrt weitere Einheiten des Objekts
        besucht, kreuzen Sie sie an: Der Betrag wird gleichmäßig aufgeteilt, nicht doppelt gezählt. Gespeichert wird eine
        normale Buchung der Kategorie Fahrtkosten; die Beschreibung nennt Grund und Strecke. War die Einheit an dem Tag
        selbst genutzt, ist die Buchung nicht steuerrelevant.
      </p>
      <p>
        Der <strong>Kilometersatz</strong> steht je Jahr unter Einstellungen › Steuer. Mitgeliefert sind 0,30 € je{" "}
        <strong>gefahrenem</strong> Kilometer (Reisekosten, § 9 Abs. 1 Satz 3 Nr. 4a EStG mit § 5 Abs. 2
        Bundesreisekostengesetz, nachgelesen am 24.12.2026). Ist für ein späteres Jahr kein Satz eingetragen, rechnet die App mit dem letzten
        bekannten und zeigt „Satz aus 2026 übernommen – bitte prüfen“; die Einstellungen nennen, bis wann Sätze hinterlegt
        sind. Fahren Sie so
        regelmäßig zum Objekt, dass es selbst der Mittelpunkt Ihrer Vermietung ist (Bundesfinanzhof, Urteil vom
        01.12.2015, IX R 18/15), gilt stattdessen nur die Entfernungspauschale für die einfache Strecke (2026: 0,38 € je
        vollem Kilometer). Welcher Fall bei Ihnen vorliegt, entscheidet die App nicht – im Zweifel fragen Sie Ihren
        Steuerberater.
      </p>
      <p>
        <strong>Selbst genutzte Einheiten</strong> (siehe{" "}
        <a href="#haeuser" className="text-akzent underline-offset-4 hover:underline">
          Häuser, Stellplätze und Selbstnutzung
        </a>
        ): Der Steuer-Report gilt der Vermietung. Ausgaben einer Einheit und ihre erfasste Grundsteuer zählen{" "}
        <strong>taggenau anteilig</strong> für die Tage des Jahres ohne Selbstnutzung (vermietet oder leer): Betrag ×
        Tage ohne Selbstnutzung ÷ Tage des Jahres, kaufmännisch gerundet. Beispiel: bis 30.06. vermietet, ab 01.07. selbst
        bewohnt, Versicherung 365,00 € → 365,00 € × 181 ÷ 365 = 181,00 €. Einnahmen zählen voll. Eine das ganze Jahr
        selbst genutzte Einheit erscheint nicht. <strong>Buchungen am Wohnobjekt</strong>: Hat das Objekt genau eine
        Einheit (z. B. ein selbstständiges Haus), gelten sie als Buchungen dieser Einheit und zählen ebenso anteilig;
        eine Grundsteuer-Buchung am Objekt ersetzt dann die erfasste Grundsteuer der Einheit. Bei mehreren Einheiten
        werden sie nicht aufgeteilt (Hinweis, wenn eine Einheit des Objekts selbst genutzt wurde); sie entfallen nur,
        wenn alle Einheiten des Objekts das ganze Jahr selbst genutzt sind.
      </p>
      <p id="steuer-35a">
        <strong>§ 35a EStG (haushaltsnahe Dienstleistungen, Handwerkerleistungen)</strong>: Für selbst genutzte Einheiten
        listet ein eigener Teil des Reports die so gekennzeichneten Beträge des Jahres mit Lohnanteil und Summen je
        Kennzeichen. Sie stammen aus zwei Quellen: aus <strong>Posten der Hausgeldabrechnungen</strong> (Kennzeichen je
        Posten in der Abrechnung; die KI-Auswertung schlägt es vor, wenn die Abrechnung es ausweist) und aus{" "}
        <strong>Ausgabe-Buchungen</strong>, etwa der Handwerkerrechnung für eine PV-Anlage oder einen Heizungstausch im
        eigenen Haus. Das Feld „§ 35a EStG“ bietet das Buchungsformular an, wenn die Einheit im Jahr der Buchung selbst
        genutzt ist – auch am Wohnobjekt, wenn es nur diese eine Einheit hat. Tragen Sie den Lohnanteil laut Rechnung
        ein (Arbeits-, Maschinen- und Fahrtkosten ohne Material); er kann nicht größer sein als der Betrag.
      </p>
      <p>
        Das Kennzeichen ist <strong>unabhängig vom Haken „steuerrelevant“</strong>: „steuerrelevant“ heißt, die Buchung
        zählt für die Vermietung (Werbungskosten); § 35a gilt dem selbst genutzten Teil. Eine Handwerkerrechnung für
        eine ganzjährig selbst genutzte Einheit ist daher meist nicht steuerrelevant, aber nach § 35a gekennzeichnet.
        Wurde die Einheit im Jahr teils vermietet, kann eine Buchung beides sein – dann zählt sie im Vermietungsteil
        anteilig und steht im § 35a-Teil mit vollem Betrag. Die App rechnet weder die Ermäßigung noch die Aufteilung aus
        und prüft nicht, ob die Voraussetzungen erfüllt sind (z. B. unbare Zahlung, kein Neubau, keine öffentliche
        Förderung derselben Maßnahme); den Anteil bei gemischter Nutzung bestimmen Sie für die Steuererklärung selbst.
      </p>
      <p>
        Lesen dürfen alle Personen der Verwaltung, anlegen und ändern Bearbeiter und Administratoren, löschen ebenfalls
        Bearbeiter und Administratoren über die Web-Oberfläche. Über API-Keys gibt es Darlehen, Grundsteuer und
        Buchungen zum Lesen und Schreiben, aber weder Löschen noch Steuer-Report. Mieter sehen nichts davon. Eine
        Einheit, ein Wohnobjekt oder ein Mietverhältnis mit Finanzdaten lässt sich erst löschen, wenn diese entfernt
        sind.
      </p>
      <p>
        <strong>Gesperrte Buchungen.</strong> Eine Buchung, die in einer <strong>versendeten oder erledigten
        Nebenkostenabrechnung</strong> steht (ein Posten wurde aus ihr übernommen, auch über die Hauskosten, oder sie ist
        eine Vorauszahlung, gegen die die Abrechnung „tatsächlich gezahlt“ rechnet), lässt sich nicht löschen; Art,
        Kategorie, Betrag, Datum, Mietverhältnis und „steuerrelevant“ bleiben fest. In der Liste steht statt des
        Papierkorbs ein Schloss, das den Grund nennt. Weg: an der Abrechnung <strong>Status ändern</strong> auf
        „Entwurf“ – dann steht ihr Ergebnis nicht mehr im Mietkonto, und Posten und Vorauszahlungen lassen sich wieder
        bearbeiten. Ebenso gesperrt ist Erhaltungsaufwand, der <strong>steuerlich auf mehrere Jahre verteilt</strong> ist,
        sobald das erste Jahr vorbei ist (der Teil dieses Jahres kann schon in einer Steuererklärung stehen); beginnt die
        Verteilung im laufenden Jahr, sperrt nichts. Weg: an der Buchung „Steuerlich verteilen“ auf „nicht verteilen“
        (ein angesetzter Rest entfällt damit). Beim Bearbeiten sind die festen Felder ausgegraut; Beschreibung und
        Beleg lassen sich immer ändern.
      </p>
      <p>
        <strong>Vorauszahlung nachgetragen.</strong> Buchen Sie eine Nebenkosten-Vorauszahlung in den Zeitraum einer schon
        versendeten Abrechnung oder ordnen sie nachträglich zu, weist die App darauf hin, auch im Kontoabgleich. Die Abrechnung
        zeigt dann beide Beträge (z. B. gezahlt 300 €, abgerechnet gegen 200 €): Setzen Sie sie zurück und versenden sie neu,
        oder lassen Sie den Betrag als Guthaben im Mietkonto stehen.
      </p>
      <p>
        <strong>Gesperrte Grundsteuer.</strong> Steckt die erfasste Grundsteuer eines Jahres als Posten in einer versendeten
        oder erledigten Nebenkostenabrechnung, sind Jahr und Jahresbetrag fest und der Eintrag lässt sich nicht löschen;
        Aktenzeichen und Notiz bleiben änderbar. Weg: an der Abrechnung <strong>Status ändern</strong> auf „Entwurf“.
      </p>
      <p>
        <strong>Verteilung nachträglich ändern.</strong> Ist das Jahr der Zahlung vorbei, fragt die App nach, bevor Sie eine
        Verteilung aufheben, die Zahl der Jahre ändern oder den Rest ansetzen bzw. zurücknehmen: Ist das erste Jahr schon
        erklärt, ändern sich sonst die Zahlen der Folgejahre. Erst der Haken „Verteilung trotzdem ändern“ speichert.
      </p>
      <p>
        <strong>Buchung aus einem Entwurf löschen.</strong> Stammt aus der Buchung ein Posten einer Nebenkostenabrechnung im
        Entwurf oder der Hauskosten, nennt die Rückfrage ihn: Der Posten bleibt mit seinem Betrag stehen und verliert nur die
        Herkunft.
      </p>
    </>
  ),
};
