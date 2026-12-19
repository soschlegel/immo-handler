// Hilfe-Abschnitt „Kontakte“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Kontakte: HilfeAbschnitt = {
  id: "kontakte",
  gruppe: "bestand",
  titel: "Kontakte",
  kurz: "Hausmeister, Verwaltung, Handwerker und weitere Kontakte an Haus und Mietverhältnis.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Auf der Seite eines <strong>Wohnobjekts</strong> stehen unter den Stammdaten die{" "}
        <strong>Kontakte</strong> des Hauses: WEG-Verwaltung, Mietverwaltung, Hausmeister, Verwaltungsbeirat
        (Vertretung der Eigentümergemeinschaft), Handwerker, Versorger. Am <strong>Mietverhältnis</strong> stehen
        unter den Mietern <strong>weitere Kontakte</strong> – Personen, die nicht Vertragspartner sind, etwa Bürge,
        Betreuer oder Angehörige. Die Auswahl der Rolle zeigt nur, was an den jeweiligen Ort passt.
      </p>
      <p>
        Mit <strong>Kontakt anlegen</strong> erfassen Sie Name oder Firma, optional eine Bezeichnung (z. B.
        „Vorsitzender Beirat“), E-Mail, Telefon, Mobil, Anschrift und Notiz. E-Mail-Adressen und Telefonnummern
        lassen sich direkt anklicken. Bearbeiten und Löschen über die Symbole neben dem Kontakt; löschen dürfen
        Bearbeiter und Administratoren. Ein Wohnobjekt oder Mietverhältnis mit Kontakten lässt sich erst löschen,
        wenn die Kontakte entfernt sind. Die Hausverwaltung als Firma bleibt wie bisher am Wohnobjekt.
      </p>
    </>
  ),
};
