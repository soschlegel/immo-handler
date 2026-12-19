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
        Lesen dürfen alle Personen der Verwaltung, anlegen und ändern Bearbeiter und Administratoren, löschen ebenfalls
        Bearbeiter und Administratoren über die Web-Oberfläche. Über API-Keys gibt es Darlehen, Grundsteuer und
        Buchungen zum Lesen und Schreiben, aber weder Löschen noch Steuer-Report. Mieter sehen nichts davon. Eine
        Wohnung, ein Wohnobjekt oder ein Mietverhältnis mit Finanzdaten lässt sich erst löschen, wenn diese entfernt
        sind.
      </p>
    </>
  ),
};
