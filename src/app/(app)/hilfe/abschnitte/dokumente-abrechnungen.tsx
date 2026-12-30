// Hilfe-Abschnitt „Dokumente und Abrechnungen“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const DokumenteAbrechnungen: HilfeAbschnitt = {
  id: "dokumente-abrechnungen",
  gruppe: "dokumente",
  titel: "Dokumente und Abrechnungen",
  kurz: "Dokumente hochladen und zuordnen, Hausgeld- und Nebenkostenabrechnungen.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        <strong>Dokumente</strong> laden Sie dort hoch, wo sie hingehören: am Wohnobjekt, an der Einheit
        oder am Mietverhältnis (überall im Reiter <strong>Dokumente &amp; Post</strong>) oder an einer Abrechnung. Erlaubt sind PDF, JPEG, PNG, WebP,
        TIFF (auch mehrseitig, vom Scanner) und Textdateien bis 25 MB. TIFF zeigen Browser nicht an: Die Seite des
        Dokuments zeigt dafür eine Vorschau der ersten Seite, die Datei selbst gibt es zum Herunterladen. Auf der Seite eines Dokuments können Sie es ansehen, herunterladen, umbenennen
        und über <strong>Bearbeiten → Gehört zu</strong> an einen anderen Ort hängen. Den Text von PDFs liest das
        Programm kurz nach dem Hochladen im Hintergrund aus.
      </p>
      <p id="fotos-als-pdf">
        <strong>Mehrere Fotos, ein PDF:</strong> Haben Sie einen Brief oder Vertrag Seite für Seite fotografiert, wählen
        Sie im Feld „Datei“ alle Fotos zusammen aus oder fügen mit <strong>Seite hinzufügen</strong> bzw. am Handy mit{" "}
        <strong>Foto aufnehmen</strong> eine Seite nach der anderen an. Die Liste zeigt die Seiten; mit den Pfeilen ändern
        Sie die Reihenfolge, mit dem Kreuz entfernen Sie eine Seite. Beim Hochladen entsteht ein PDF mit einer A4-Seite je
        Foto. Möglich sind bis zu 30 Fotos (JPEG, PNG, WebP), zusammen höchstens 25 MB; große Fotos verkleinert der
        Browser vorher. Standort und Gerät aus den Fotos kommen nicht ins PDF. Ein einzelnes Foto bleibt ein Bild. PDFs
        und Fotos lassen sich nicht mischen, und in der Kategorie „Foto“ bleibt jedes Foto ein eigenes Dokument. Dasselbe
        Feld gibt es beim Beleg im Buchungsformular und beim unterschriebenen Mietvertrag.
      </p>
      <p id="fotos-zuschneiden">
        <strong>Blätter zuschneiden:</strong> Auf Fotos sucht die App die vier Ecken des Blatts. Findet sie sie sicher,
        zeigt die Liste Vorher und Nachher als <strong>Vorschlag</strong>; so wird gespeichert, ohne dass Sie etwas tun
        müssen. <strong>Original behalten</strong> lässt das Foto, wie es ist, <strong>Ecken ändern</strong> öffnet das
        Foto groß: Ziehen Sie die Ecken mit Finger oder Maus (die Lupe zeigt die Stelle) oder verschieben Sie sie mit den
        Pfeiltasten. Dort lässt sich das Blatt auch drehen und mit <strong>Papier aufhellen</strong> von Schatten und
        Farbstich befreien. Steht dort „Blatt nicht sicher erkannt“ (z. B. weißes Papier auf hellem Tisch oder ein
        abgeschnittenes Blatt), bleibt das Original, bis Sie die Ecken selbst setzen. Bei mehreren Fotos führt{" "}
        <strong>Zuschnitt der Reihe nach prüfen</strong> durch alle Seiten. Wer lieber selbst entscheidet, schaltet unter <strong>Konto</strong> „Zuschneiden vorschlagen“ aus: Dann bleibt jedes Foto, bis Sie es zuschneiden. Gespeichert wird nur das Ergebnis; das
        ungeschnittene Foto behalten Sie bei Bedarf selbst. In der Kategorie „Foto“ schneidet die App nicht zu, ebenso
        wenig Schadensfotos und Fotos für Exposé und Übergabe. Am besten gelingt es mit dem ganzen Blatt im Bild auf dunklem
        Grund. Fotos, die schon im Eingang liegen, etwa vom Handy geteilt, bekommen denselben Vorschlag beim Zuordnen, beim
        Buchen als Beleg und beim Zusammenfügen; das Foto im Eingang verschwindet erst, wenn das Dokument abgelegt ist.
      </p>
      <p>
        Fotos werden so abgelegt, wie sie hochgeladen wurden; Handyfotos können Aufnahmeort und -zeit enthalten, die beim
        Weitergeben der Datei mitgehen.
      </p>
      <p>
        <strong>Titel:</strong> Nach der Wahl der Datei schlägt die App einen lesbaren Titel vor, etwa „Nebenkostenabrechnung
        2024 – WE 12“. <strong>Vorschlag übernehmen</strong> setzt ihn ein, danach lässt er sich ändern. Bleibt das Feld leer,
        gilt der Vorschlag. Sehen Titel vorhandener Dokumente nach Dateinamen aus, tragen sie in der Liste ein kleines Zeichen, und
        darüber steht <strong>Titel für … Dokumente vorschlagen</strong>: Die Vorschläge erscheinen neben den bisherigen Titeln und
        lassen sich ändern; übernommen wird nur, was Sie anhaken.
      </p>
      <p>
        <strong>Die Liste</strong> an Mietverhältnis, Einheit und Wohnobjekt ist geteilt in Verträge, Abrechnungen,
        Rechnungen und Belege (beide je Jahr, das neueste offen), Schreiben, Fotos und Protokolle sowie Sonstiges. Unter
        „Rechnungen und Belege“ steht alles mit der Kategorie „Rechnung“, dazu Dokumente, die an einer Buchung hängen oder
        an einem Schaden als Angebot oder Rechnung. Je Abschnitt stehen die fünf neuesten da,{" "}
        <strong>Weitere … anzeigen</strong> klappt den Rest auf; mit einem Klick auf die Überschrift klappt der ganze Abschnitt zu. Eine
        Suche zeigt immer alle Treffer. Ab zehn Dokumenten stehen darüber eine Suche und
        Filter nach Abschnitt, Jahr und Freigabe für Mieter. Haben Sie dasselbe Schreiben mehrfach erzeugt oder dieselbe
        Abrechnung mehrfach abgelegt, zeigt die Liste die neueste und darunter „1 ältere Fassung“ zum Aufklappen. Das ist nur
        die Anzeige: Jede Fassung bleibt erhalten. Im Zweifel stehen Dokumente einzeln.
      </p>
      <p>
        <strong>Alle Dokumente</strong> über alle Orte stehen unter <strong>Post &amp; Dokumente › Dokumente</strong>, auch über die Suche („Alle
        Dokumente“) und den Verweis <strong>Alle Dokumente</strong> am Wohnobjekt, an der Einheit und am Mietverhältnis; von dort ist
        der Ort schon gesetzt. Filtern lässt sich nach Titel oder Dateiname, Ort (mit allem darunter), Art, Jahr, „für Mieter
        freigegeben“ und „ohne Belegdatum“. Das Jahr zählt wie in der Jahresmappe, Sicht „angefallen“: Abrechnungsjahr, sonst Belegdatum, ohne
        Belegdatum die erste Buchung oder der Tag des Hochladens. Der Ort in der Zeile führt an die Stelle, an der das Dokument liegt; der Stift
        ändert Titel, Art, Ort und Freigabe. Dokumente von Kaufkandidaten und verworfenen Objekten zeigt der Schalter darüber. Sie sehen nur, was
        Sie auch am Ort sehen.
      </p>
      <p>
        <strong>Ein vorhandenes Dokument wählen</strong> (Beleg, unterschriebener Vertrag, Anlage …): Oben steht, was zum Dialog
        passt, alles andere hinter <strong>Weitere Dokumente anzeigen</strong>. Liegt ein gespeicherter Beleg inzwischen an
        einem anderen Ort, bleibt er verknüpft; ein Hinweis am Feld nennt den Ort und führt zum Dokument. Die Suche findet Titel, Dateinamen, Kategorie
        und Jahr.
      </p>
      <p>
        <strong>Abrechnungen</strong> gibt es als <em>Hausgeld</em> (Jahresabrechnung der Hausverwaltung, eine je
        Einheit und Jahr) und als <em>Nebenkosten</em> (Abrechnung an den Mieter, eine je Mietverhältnis und Jahr).
        Anlegen unter <strong>Abrechnungen</strong> (Reiter Alle, Nebenkosten, Hausgeld), im Reiter{" "}
        <strong>Geld</strong> der Einheit oder des Mietverhältnisses (dort geführt mit{" "}
        <strong>Nebenkostenabrechnung erstellen</strong> bzw. <strong>weiter</strong>, wenn ein Entwurf besteht). Tragen Sie die Posten ein; bleiben Gesamtkosten, umlagefähiger Anteil, Vorauszahlungen
        oder Ergebnis leer, werden sie aus den Posten bzw. der Nebenkosten-Vorauszahlung des Mietvertrags
        berechnet. Eingegebene Werte haben Vorrang. Ein positives Ergebnis ist eine Nachzahlung, ein negatives ein
        Guthaben. Den Stand halten Sie über <strong>Status ändern</strong> fest.
      </p>
      <p>
        <strong>An die KI senden:</strong> Auf der Seite eines Dokuments oder der Abrechnung schickt dieser Knopf
        genau dieses eine Dokument an die eingerichtete KI (siehe <strong>KI einrichten</strong>) – je nach KI die
        Datei (PDF oder Bild) oder den ausgelesenen Text. Es werden keine weiteren Daten aus der Verwaltung
        mitgeschickt – keine Namen, Beträge oder anderen Dokumente. Zurück kommen Art, Jahr, Zeitraum, Beträge,
        Posten, Hinweise und eine kurze Zusammenfassung. Das Ergebnis erscheint an der Abrechnung als{" "}
        <strong>Vorschlag</strong>; erst mit <strong>Vorschlag übernehmen</strong> und einer Bestätigung werden
        Werte und Posten eingetragen. Ist keine KI eingerichtet, ist der Knopf ausgegraut.
      </p>
    </>
  ),
};
