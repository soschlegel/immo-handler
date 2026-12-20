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
        Unter <strong>Finanzen</strong> erfassen Sie <strong>Buchungen</strong> (Einnahmen und Ausgaben),{" "}
        <strong>Darlehen</strong> und die <strong>Grundsteuer</strong>. Jede Buchung und jedes Darlehen gehört entweder zu
        einer Wohnung oder zum Wohnobjekt selbst – etwa die Gebäudeversicherung, die nicht einer Wohnung zugeordnet ist.
        Dieselben Angaben finden Sie im Reiter <strong>Finanzen</strong> einer Wohnung und auf der Seite des Wohnobjekts.
      </p>
      <p>
        Eine Buchung hat Art, Kategorie, Betrag (immer positiv), Datum und optional eine Beschreibung, das Mietverhältnis
        (bei Mieteinnahmen) und einen <strong>Beleg</strong> aus den Dokumenten desselben Orts – bei einer Wohnung auch
        aus den Dokumenten ihrer Mietverhältnisse und Abrechnungen. Welche Kategorien möglich sind, hängt von der Art ab
        (Miete nur als Einnahme, Instandhaltung nur als Ausgabe). Der Haken <strong>steuerrelevant</strong> ist
        vorbelegt: Tilgung und Nebenkosten-Vorauszahlungen zählen nicht, alles andere schon; Sie können ihn je Buchung
        ändern. Die Liste lässt sich nach Jahr, Ort, Art, Kategorie und „steuerrelevant“ filtern und zeigt die Summen
        der Treffer. Bei Darlehen erscheint ein Hinweis, wenn die Zinsbindung in den nächsten zwölf Monaten endet.
      </p>
      <p>
        Der <strong>Steuer-Report</strong> fasst ein Jahr zusammen: steuerrelevante Einnahmen und Ausgaben nach
        Kategorie, die Grundsteuer und den Überschuss – gesamt, je Wohnung und getrennt für Buchungen am Wohnobjekt
        (sie werden nicht auf die Wohnungen verteilt). Die erfasste Grundsteuer zählt nur, wenn es für die Wohnung im
        selben Jahr keine Buchung der Kategorie Grundsteuer gibt – so wird nichts doppelt gezählt. Darunter stehen die
        einzelnen Buchungen mit Beleg. Mit <strong>CSV herunterladen</strong> erhalten Sie den Report für Excel oder
        LibreOffice (Semikolon, deutsches Zahlenformat). Der Report rechnet keine Steuer aus (keine AfA, keine Anlage V).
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
        selbst genutzte Einheit erscheint nicht. Buchungen am Wohnobjekt werden nicht aufgeteilt (Hinweis, wenn eine
        Einheit des Objekts selbst genutzt wurde); sie entfallen nur, wenn alle Einheiten des Objekts das ganze Jahr
        selbst genutzt sind. Ein eigener Teil listet für selbst genutzte Einheiten die Posten der Hausgeldabrechnungen
        des Jahres, die als <strong>haushaltsnahe Dienstleistung</strong> oder <strong>Handwerkerleistung</strong> (§ 35a
        EStG) gekennzeichnet sind, mit Lohnanteil – das Kennzeichen setzen Sie je Posten in der Abrechnung, die
        KI-Auswertung schlägt es vor, wenn die Abrechnung es ausweist. Auch hier wird nichts ausgerechnet.
      </p>
      <p>
        Lesen dürfen alle Personen der Verwaltung, anlegen und ändern Bearbeiter und Administratoren, löschen ebenfalls
        Bearbeiter und Administratoren über die Web-Oberfläche. Über API-Keys gibt es Darlehen, Grundsteuer und
        Buchungen zum Lesen und Schreiben, aber weder Löschen noch Steuer-Report. Mieter sehen nichts davon. Eine
        Wohnung, ein Wohnobjekt oder ein Mietverhältnis mit Finanzdaten lässt sich erst löschen, wenn diese entfernt
        sind.
      </p>
    </>
  ),
};
