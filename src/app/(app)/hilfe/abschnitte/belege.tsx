// Hilfe-Abschnitt „Belege nach Jahr“ (Paket „belege“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Belege: HilfeAbschnitt = {
  id: "belege",
  gruppe: "finanzen",
  titel: "Belege nach Jahr (Jahresmappe)",
  kurz: "Buchungen und Dokumente eines Jahres je Einheit, Objekt oder gesamt – ansehen und als ZIP oder PDF für den Steuerberater.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Unter <strong>Belege</strong> (bei „Geld“) sehen Sie für ein Jahr alles beisammen, was für die Steuererklärung
        oder den Steuerberater zählt: <strong>Buchungen</strong>, <strong>Rechnungen</strong>,{" "}
        <strong>Abrechnungen</strong> (mit ihren Dokumenten), <strong>Bescheide und Korrespondenz</strong> und{" "}
        <strong>Sonstiges</strong> wie Kauf- oder Mietverträge. Wählen Sie das Jahr und den Bereich: alle Objekte, ein
        Wohnobjekt (mit allen Einheiten) oder eine Einheit (mit ihren Mietverhältnissen und Abrechnungen). Auf der Seite
        eines Wohnobjekts und einer Einheit führt <strong>Belege nach Jahr</strong> direkt dorthin. Die Jahresliste
        enthält nur Jahre, in denen es Einträge gibt.
      </p>
      <p>
        <strong>Welches Jahr?</strong> Eine Buchung zählt im Jahr ihres Datums. Eine Abrechnung und ihre Dokumente zählen
        im Abrechnungsjahr – auch wenn der Zeitraum über den Jahreswechsel reicht. Ein Dokument, das Beleg einer Buchung
        ist, steht im Jahr der Buchung (die Rechnung vom Dezember, bezahlt im Januar, gehört ins neue Jahr). Alle übrigen
        Dokumente zählen nach ihrem Belegdatum; fehlt es, nach dem Tag des Hochladens – dann mit dem Hinweis „ohne
        Belegdatum“. Fotos, Grundrisse und Exposés gehören nicht in die Mappe.
      </p>
      <p>
        Oben stehen die <strong>Summen</strong> des Jahres: Einnahmen, Ausgaben, davon steuerrelevant und die Beträge
        nach § 35a EStG mit Lohnanteil (aus Buchungen und aus den Posten der Abrechnungen). Die Beträge stehen immer
        voll da; die anteilige Rechnung bei Selbstnutzung oder für Buchungen am Objekt macht der{" "}
        <a href="#finanzen" className="text-akzent underline-offset-4 hover:underline">
          Steuer-Report
        </a>
        . Hinweise zeigen <strong>Lücken</strong>: Ausgaben ohne Beleg und Dokumente ohne Belegdatum. Mit den Filtern{" "}
        <strong>steuerrelevant</strong> (Buchungen mit dem Haken, ihre Belege, alle Abrechnungen) und{" "}
        <strong>§ 35a</strong> sowie nach Art grenzen Sie die Mappe ein.
      </p>
      <p>
        <strong>Als ZIP herunterladen</strong> liefert die Dateien der aktuellen Auswahl in Ordnern je Art (Dateinamen
        „Datum_Titel“), dazu <em>Uebersicht.pdf</em> und <em>Uebersicht.csv</em> (für Excel oder LibreOffice).{" "}
        <strong>Als PDF herunterladen</strong> setzt alles in ein Sammel-PDF: Deckblatt und Übersicht mit Seitenangaben,
        danach die Belege; Bilder werden als Seiten eingefügt. Was sich nicht einfügen lässt (z. B. Textdateien oder
        verschlüsselte PDFs), steht in der Übersicht mit „nicht im PDF enthalten, siehe ZIP“. Sehr große Auswahlen
        lassen sich nicht in einem Stück exportieren – dann erscheint ein Hinweis, die Auswahl enger zu fassen. Jeder
        Export wird im AuditLog vermerkt. Ansehen und herunterladen dürfen alle Rollen ab Betrachter; Mieter nicht.
      </p>
    </>
  ),
};
