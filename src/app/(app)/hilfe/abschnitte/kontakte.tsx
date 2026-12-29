// Hilfe-Abschnitt „Kontakte“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Kontakte: HilfeAbschnitt = {
  id: "kontakte",
  gruppe: "bestand",
  titel: "Adressbuch und Kontakte",
  kurz: "Alle Adressen in einer Liste; Hausmeister, Handwerker, Verwaltung an einem oder mehreren Häusern oder allgemein.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        <strong>Adressbuch.</strong> Unter <strong>Kontakte › Adressbuch</strong> stehen Kontakte, Mieter, Eigentümer und
        Hausverwaltungen in einer Liste mit Telefon und E-Mail zum Antippen. Die Suche findet Name, Firma, Bezeichnung, E-Mail, Gewerk
        und Telefonnummern in jeder Schreibweise; dazu filtern Sie nach Art und Ort. Von den Mietern erscheinen zunächst nur aktuelle
        und künftige, frühere blenden Sie ein. Der Name führt dorthin, wo die Angaben gepflegt werden: Mieter am Mietverhältnis,
        Eigentümer und Hausverwaltungen auf ihrer Seite, alle anderen auf ihrer <strong>Kontaktkarte</strong>.
      </p>
      <p>
        <strong>Kontakte</strong> haben eine Rolle. Am Haus sind das WEG-Verwaltung, Mietverwaltung, Hausmeister, Verwaltungsbeirat
        (Vertretung der Eigentümergemeinschaft), Handwerker und Versorger; am <strong>Mietverhältnis</strong> stehen unter den Mietern
        <strong> weitere Kontakte</strong> – Personen, die nicht Vertragspartner sind, etwa Bürge, Betreuer oder Angehörige. Anlegen
        geht im Adressbuch, am Wohnobjekt und am Mietverhältnis. Passt ein vorhandener Kontakt (gleiche E-Mail, gleiche Nummer oder
        gleicher Name mit gleicher Firma), fragt die App nach: Sie ordnen ihn dem Haus zu oder legen trotzdem neu an.
      </p>
      <p>
        <strong>Mehrere Häuser oder allgemein.</strong> Ein Kontakt gilt für ein Haus, für mehrere oder als{" "}
        <strong>allgemeiner</strong> Kontakt für alle. Auch ein allgemeiner lässt sich zusätzlich einzelnen Häusern zuordnen, etwa damit
        deren Mieter ihn sehen; er bleibt dabei überall wählbar. Das Kennzeichen „Für alle Objekte wählbar“ setzen oder entfernen
        Administratoren auf der Kontaktkarte. Zuordnen und entfernen Sie Häuser auf der Kontaktkarte unter
        „Gilt für“, dort auch, ob die Mieter des jeweiligen Hauses den Kontakt sehen. Allgemeine Kontakte sehen alle Personen der
        Verwaltung; anlegen, ändern und löschen können sie nur Administratoren, Mieter sehen sie nur, wenn sie an ihrem Haus dafür freigegeben sind. Kontakte an einem Mietverhältnis
        bleiben an diesem.
      </p>
      <p>
        <strong>Handwerker und Versorger</strong> tragen Gewerke und auf Wunsch das Kennzeichen „bevorzugt“. Bei einem Schaden stehen
        bevorzugte mit passendem Gewerk oben, dann die übrigen Kontakte des Hauses, zuletzt die allgemeinen, die nicht auch an diesem Haus stehen.
      </p>
      <p>
        Die <strong>Kontaktkarte</strong> zeigt auch, was mit dem Kontakt läuft: Schäden, Aufgaben, E-Mails und die Buchungen der
        Schäden, für die er beauftragt ist. Löschen dürfen Bearbeiter und Administratoren; Schäden, Aufgaben und E-Mails bleiben dabei
        erhalten. Ein Wohnobjekt oder Mietverhältnis mit Kontakten lässt sich erst löschen, wenn die Kontakte entfernt sind. Die
        Hausverwaltung als Firma bleibt wie bisher am Wohnobjekt.
      </p>
      <p>
        <strong>Doppelte Kontakte.</strong> Auf der Kontaktkarte führt <strong>Mit anderem Kontakt zusammenführen</strong> zwei Kontakte zu einem zusammen.
        Der geöffnete bleibt; „Tauschen“ dreht das um. Die Vorschau zeigt, welche leeren Angaben gefüllt werden, welche abweichenden entfallen und was
        umgehängt wird: Schäden, Aufgaben, E-Mails und Zuordnungen zu Häusern. Danach ist der andere Kontakt gelöscht; rückgängig machen lässt sich das nicht.
        Es geht für zwei Kontakte an Häusern (oder allgemeine) und für zwei Kontakte am selben Mietverhältnis, wenn Sie den einen ändern und den anderen löschen
        dürfen. Mieter, Eigentümer, Hausverwaltungen und Interessenten sind keine Kontakte und bleiben davon unberührt.
      </p>
    </>
  ),
};
