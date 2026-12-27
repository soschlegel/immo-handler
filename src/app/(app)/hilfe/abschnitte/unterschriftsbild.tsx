// Hilfe-Abschnitt „Unterschriftsbild in Schreiben“ (Paket „unterschrift“; Liste und Reihenfolge: ./index.ts). Die Listen kommen aus der
// Zuordnung im Code (src/lib/unterschrift/arten.ts).

import { bildErlaubt, UNTERSCHRIFT_ARTEN } from "@/lib/unterschrift/arten";
import type { HilfeAbschnitt } from "./typ";

const arten = Object.entries(UNTERSCHRIFT_ARTEN);
const liste = (mit: boolean) => (
  <ul className="list-disc space-y-1 pl-5">
    {arten
      .filter(([art]) => bildErlaubt(art) === mit)
      .map(([art, e]) => (
        <li key={art}>
          {e.text} <span className="text-gedaempft">– {e.norm}</span>
        </li>
      ))}
  </ul>
);

export const Unterschriftsbild: HilfeAbschnitt = {
  id: "unterschriftsbild",
  gruppe: "bestand",
  titel: "Unterschriftsbild in Schreiben",
  kurz: "Bild der Unterschrift je Eigentümer hinterlegen und per Haken in Schreiben setzen, für die das Gesetz keine Schriftform verlangt.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        <strong>Das Bild ersetzt keine eigenhändige Unterschrift.</strong> Wo das Gesetz Schriftform verlangt, muss der Aussteller selbst
        auf dem Papier unterschreiben (§ 126 BGB). In solche Schreiben setzt die App das Bild nie ein, und es lässt sich dort auch nicht
        einschalten. Bei den übrigen verlangt das Gesetz keine Form, oder es genügt die Textform: ein lesbares Schreiben, das den Absender nennt
        (§ 126b BGB). Sie gelten auch ohne Bild.
      </p>
      <p>
        <strong>Hinterlegen:</strong> auf der Seite des Eigentümers in der Karte <strong>Unterschriftsbild</strong>. Am besten mit dunklem
        Stift auf weißes Papier unterschreiben und gerade von oben fotografieren (PNG oder JPEG, bis 10 MB). Die App macht das Papier
        durchsichtig und schneidet den leeren Rand ab; das lässt sich abschalten. Gespeichert wird genau das Bild aus der Vorschau, ohne
        Ort und Gerät der Aufnahme.
      </p>
      <p>
        <strong>Einsetzen:</strong> Beim Erzeugen eines Schreibens erscheint der Haken <strong>Unterschriftsbild einsetzen</strong>. Das Bild
        steht dann im PDF zwischen Gruß und Namen, im Mietangebot auf der Unterschriftszeile. Unter <strong>Vorgaben ändern</strong> legen Sie fest, bei welchen Schreiben der Haken
        schon gesetzt ist; ohne Vorgabe ist er aus, und ändern lässt er sich immer. Das Dokument vermerkt, dass ein Bild eingesetzt wurde.
      </p>
      <p>
        <strong>Mehrere Eigentümer:</strong> Der Haken erscheint nur, wenn das Schreiben genau einen Vermieter hat und das ein Eigentümer mit
        hinterlegtem Bild ist. Gehört die Einheit mehreren oder steht der Betreiber als Vermieter im Schreiben, gibt es ihn nicht; dann bitte
        selbst unterschreiben.
      </p>
      <p>
        <strong>Wer darf das?</strong> Sehen, hinterlegen, ersetzen, löschen und einsetzen dürfen das Bild nur Administratoren und Personen,
        deren Zugang mit dem Eigentümer verknüpft ist, und nur in der Web-Oberfläche. API-Keys, Assistenten und Hintergrundabläufe kommen
        nicht an das Bild und erzeugen kein Schreiben damit; auch die Datei eines Schreibens mit Bild gibt es für sie nicht. An eine KI geht ein solches Schreiben nie, auch nicht auf Klick. Jede Änderung und
        jedes Einsetzen steht im Protokoll. Löschen Sie das Bild, bleiben schon erzeugte Schreiben, wie sie sind.
      </p>
      <p>
        <strong>Schreiben mit Bild</strong> (Gesetze gelesen am 27.12.2026):
      </p>
      {liste(true)}
      <p>
        <strong>Immer ohne Bild:</strong>
      </p>
      {liste(false)}
      <p>
        Verlangt Ihr Mietvertrag für Erklärungen eine strengere Form als das Gesetz, lassen Sie den Haken weg und unterschreiben Sie selbst.
        Das ist keine Rechtsberatung.
      </p>
    </>
  ),
};
