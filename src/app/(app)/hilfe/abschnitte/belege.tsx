// Hilfe-Abschnitt „Jahresmappe“ (Belege nach Jahr; Pakete „belege“ und „sichten“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Belege: HilfeAbschnitt = {
  id: "belege",
  gruppe: "finanzen",
  titel: "Jahresmappe (Belege nach Jahr)",
  kurz: "Buchungen und Dokumente eines Jahres je Einheit, Objekt oder gesamt – steuerlich (nach Zahlung) oder nach Anfall, als ZIP oder PDF für den Steuerberater.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Unter <strong>Steuer › Jahresmappe</strong> sehen Sie für ein Jahr alles beisammen, was für die Steuererklärung
        oder den Steuerberater zählt: <strong>Buchungen</strong>, <strong>Rechnungen</strong>,{" "}
        <strong>Abrechnungen</strong> (mit ihren Dokumenten), <strong>Bescheide und Korrespondenz</strong> und{" "}
        <strong>Sonstiges</strong> wie Kauf- oder Mietverträge. Wählen Sie das Jahr und den Bereich: alle Objekte, ein
        Wohnobjekt (mit allen Einheiten) oder eine Einheit (mit ihren Mietverhältnissen und Abrechnungen). Auf der Seite
        eines Wohnobjekts und einer Einheit führt <strong>Jahresmappe</strong> direkt dorthin. Die Jahresliste
        enthält nur Jahre, in denen es Einträge gibt.
      </p>
      <p>
        <strong>Welches Jahr? Zwei Sichten.</strong> Oben schalten Sie zwischen <strong>Steuerlich</strong> und{" "}
        <strong>Angefallen</strong> um; die Jahresliste, die Summen und der Export richten sich nach der Sicht.
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <strong>Steuerlich</strong> (Vorgabe, für Steuererklärung und Steuerberater) folgt dem Zu- und Abflussprinzip:
          Eine Buchung zählt im Jahr ihrer Zahlung, ihr Beleg steht dort mit (die Rechnung vom Dezember, bezahlt im
          Januar, gehört ins neue Jahr). Ein Dokument ohne Buchung – etwa eine Rechnung, deren Zahlung noch nicht erfasst
          ist – steht im Jahr seines Belegdatums mit dem Vermerk „keine Zahlung erfasst“.
        </li>
        <li>
          <strong>Angefallen</strong> zeigt, wozu etwas wirtschaftlich gehört, egal wann gezahlt wurde: Dokumente nach
          Belegdatum, Abrechnungen samt Dokumenten im Abrechnungsjahr, Buchungen beim Jahr ihres Belegs. Liegt die
          Zahlung in einem anderen Jahr, steht „bezahlt am …“ an der Buchung; eine Buchung ohne Beleg steht im Jahr der
          Zahlung („nach Zahlungsdatum“). Jeder Eintrag steht hier in genau einem Jahr.
        </li>
      </ul>
      <p>
        <strong>Beispiel Jahresabrechnung:</strong> Die Hausgeldabrechnung 2025 kommt im Frühjahr 2026, die Nachzahlung
        geht im März 2026 hinaus. Erfassen Sie die Zahlung als Buchung und wählen Sie das Abrechnungsdokument als Beleg.
        In der Sicht <em>Angefallen</em> stehen Abrechnung, Dokumente und Nachzahlung in 2025 (mit „bezahlt am …“). In
        der Sicht <em>Steuerlich</em> steht die Abrechnung als Nachweis in 2025 mit dem Vermerk, dass die Nachzahlung
        steuerlich 2026 zählt; in 2026 stehen die Nachzahlung und noch einmal die Abrechnung mit dem Beleg der Zahlung.
        Gezählt wird die Nachzahlung nur einmal, in 2026; die § 35a-Posten der Abrechnung zählen im Abrechnungsjahr. Ist
        keine Zahlung erfasst, trägt die Abrechnung „keine Zahlung erfasst“. Ohne Belegdatum zählt ein Dokument nach dem
        Tag des Hochladens (Hinweis „ohne Belegdatum“). Fotos, Grundrisse und Exposés gehören nicht in die Mappe.
      </p>
      <p>
        Oben stehen die <strong>Summen</strong> des Jahres: Einnahmen, Ausgaben, davon steuerrelevant und die Beträge
        nach § 35a EStG mit Lohnanteil (aus Buchungen und aus den Posten der Abrechnungen). Die Beträge stehen immer
        voll da; die anteilige Rechnung bei Selbstnutzung oder für Buchungen am Objekt macht der{" "}
        <a href="#finanzen" className="text-akzent underline-offset-4 hover:underline">
          Steuer-Report
        </a>
        . Hinweise zeigen <strong>Lücken</strong>: Ausgaben ohne Beleg, Dokumente ohne Belegdatum und – in der Sicht
        Steuerlich – Belege ohne erfasste Zahlung (Rechnungen sowie Abrechnungen mit Nachzahlung oder Guthaben). Mit den
        Filtern{" "}
        <strong>steuerrelevant</strong> (Buchungen mit dem Haken, ihre Belege, alle Abrechnungen) und{" "}
        <strong>§ 35a</strong> sowie nach Art grenzen Sie die Mappe ein.
      </p>
      <p>
        Mit der Wahl <strong>Eigentümer</strong> enthält die Mappe nur Objekte und Einheiten, an denen dieser Eigentümer
        einen Anteil hat. Die einzelnen Buchungen und Belege stehen mit vollem Betrag da, jeweils mit seinem Anteil; die
        <strong> Summen</strong> rechnen jeden Betrag mit seinem Anteil am jeweiligen Ort (ganze Cent, die Mappen aller
        Eigentümer ergeben zusammen genau die Gesamtmappe). Überschrift, Deckblatt, Übersicht, Dateiname des Exports und
        der Eintrag im AuditLog nennen den Eigentümer.
      </p>
      <p>
        <strong>Als ZIP herunterladen</strong> liefert die Dateien der aktuellen Auswahl in Ordnern je Art (Dateinamen
        „Datum_Titel“), dazu <em>Uebersicht.pdf</em> und <em>Uebersicht.csv</em> (für Excel oder LibreOffice); die
        gewählte Sicht steht im Dateinamen (etwa <em>Jahresmappe_2025_steuerlich_gesamt.zip</em>) und auf dem
        Deckblatt.{" "}
        <strong>Als PDF herunterladen</strong> setzt alles in ein Sammel-PDF: Deckblatt und Übersicht mit Seitenangaben,
        danach die Belege; Bilder werden als Seiten eingefügt. Was sich nicht einfügen lässt (z. B. Textdateien oder
        verschlüsselte PDFs), steht in der Übersicht mit „nicht im PDF enthalten, siehe ZIP“. Sehr große Auswahlen
        lassen sich nicht in einem Stück exportieren – dann erscheint ein Hinweis, die Auswahl enger zu fassen. Jeder
        Export wird im AuditLog vermerkt. Ansehen und herunterladen dürfen alle Rollen ab Betrachter; Mieter nicht.
      </p>
    </>
  ),
};
