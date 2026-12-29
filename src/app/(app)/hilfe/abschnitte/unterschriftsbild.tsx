// Hilfe-Abschnitt „Unterschriftsbild in Schreiben“ (Paket „unterschrift“; Liste und Reihenfolge: ./index.ts). Die Listen kommen aus der
// Zuordnung im Code (src/lib/unterschrift/arten.ts).

import { bildErlaubt, UNTERSCHRIFT_ARTEN } from "@/lib/unterschrift/arten";
import type { HilfeAbschnitt } from "./typ";

const arten = Object.entries(UNTERSCHRIFT_ARTEN);
const gruppe = (art: string, form: string) => (form === "bedingt" ? "bedingt" : bildErlaubt(art) ? "mit" : "ohne");
const liste = (welche: "mit" | "bedingt" | "ohne") => (
  <ul className="list-disc space-y-1 pl-5">
    {arten
      .filter(([art, e]) => gruppe(art, e.form) === welche)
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
        schon gesetzt ist (nicht beim Mietvertrag); ohne Vorgabe ist er aus, und ändern lässt er sich immer. Das Dokument vermerkt, dass ein Bild eingesetzt wurde.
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
        <strong>Schreiben mit Bild</strong> (Gesetze gelesen am 27. und 29.12.2026):
      </p>
      {liste("mit")}
      <p>
        <strong>Nur unter Bedingungen:</strong>
      </p>
      {liste("bedingt")}
      <p id="unterschriftsbild-mietvertrag">
        <strong>Mietvertrag:</strong> Der Haken <strong>Meine Unterschrift einsetzen</strong> steht in der Rückfrage „Vertrag erzeugen?“, wenn
        der Vertrag unbefristet ist, weder Staffel- noch Indexmiete enthält und ein Kündigungsverzicht höchstens ein Jahr ab Mietbeginn dauert.
        Sonst verlangt das Gesetz Schriftform, und ein Bild erfüllt sie nicht: Die Befristung, die Staffel oder der Index könnte unwirksam
        sein. Die Rückfrage nennt dann den Grund. Der Haken ist nie vorbelegt. Das Bild steht im Feld des Vermieters, das Feld des Mieters
        bleibt leer; fehlen Ort oder Datum in den Angaben, stehen dort der Ort aus der Anschrift des Vermieters und der heutige Tag. Freie
        Sondervereinbarungen prüft die App nicht: Steht dort eine feste Laufzeit oder eine vereinbarte Mieterhöhung, unterschreiben Sie selbst.
        Als unterschrieben gilt der Vertrag in der App erst mit dem angehängten Exemplar.
      </p>
      <p>
        <strong>Immer ohne Bild:</strong>
      </p>
      {liste("ohne")}
      <p>
        Verlangt Ihr Mietvertrag für Erklärungen eine strengere Form als das Gesetz, lassen Sie den Haken weg und unterschreiben Sie selbst.
        Das ist keine Rechtsberatung.
      </p>
    </>
  ),
};
