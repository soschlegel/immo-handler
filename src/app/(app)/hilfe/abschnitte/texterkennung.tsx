// Hilfe-Abschnitt „Texterkennung“ (Paket „ocr“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Texterkennung: HilfeAbschnitt = {
  id: "texterkennung",
  gruppe: "dokumente",
  titel: "Texterkennung (gescannte PDFs und Fotos)",
  kurz: "Text aus Scans und Fotos von Briefen gewinnen, damit Suche und KI ihn finden.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Viele Dokumente sind Scans: PDFs, die nur Bilder der Seiten enthalten, oder Handyfotos eines Briefs. Ihr Text
        steckt im Bild. Nach dem Hochladen liest der Hintergrund-Worker zuerst die Textebene aus; ist sie leer oder fast
        leer, folgt die <strong>Texterkennung</strong> (Tesseract, Deutsch). Der erkannte Text steht danach unter
        „Ausgelesener Text“ am Dokument und ist in der <strong>Suche</strong> auffindbar.
      </p>
      <p>
        <strong>An die KI:</strong> Kann der eingerichtete KI-Endpunkt Dateien lesen (Claude API, Endpunkte mit
        „kann Dateien lesen“), geht weiter die Datei selbst – das Modell liest Bild bzw. Scan genauer als die
        Texterkennung. Kann er es nicht (viele lokale Modelle), geht stattdessen der per Texterkennung gelesene Text.
        Vor dem Senden steht am Dokument, was gesendet wird; am Ergebnis steht „Grundlage war der per Texterkennung
        gelesene Text“, damit Sie Beträge am Original prüfen. Läuft die Texterkennung noch, heißt es „abwarten“ statt
        einer Ablehnung. TIFF-Dateien nimmt kein KI-Endpunkt an: dort geht immer der erkannte Text.
      </p>
      <p>
        Erkannter Text ist mit <strong>„per Texterkennung“</strong> gekennzeichnet (am Dokument, in der Suche und in
        REST/MCP als <code className="font-mono text-xs">textQuelle: &quot;TEXTERKENNUNG&quot;</code>) und kann Fehler
        enthalten, besonders bei Zahlen, Umlauten und schlechten Scans. Beträge also immer im Original prüfen. Die
        Originaldatei bleibt unverändert.
      </p>
      <p>
        Erkannt werden PDF, JPEG, PNG, WebP und TIFF (auch mehrseitig, wie Scanner sie ablegen), nicht Dokumente der
        Kategorie „Foto“ (Räume fürs Exposé) und keine sehr kleinen Bilder (Logos). Von langen PDFs und TIFF nur die
        ersten Seiten (Standard 20, am Dokument vermerkt). Am
        Dokument startet „Texterkennung (erneut) starten“ sie von Hand, zum Beispiel nach einem Fehler; ein
        KI-Assistent mit Schreib-Key kann das über MCP für ein einzelnes Dokument (<code className="font-mono text-xs">starte_texterkennung</code>).
      </p>
      <p>
        Für Dokumente, die vor der Texterkennung abgelegt wurden, gibt es unter{" "}
        <strong>Einstellungen › Automatik › Texterkennung</strong> (nur Administratoren) die Zahl der Dokumente ohne
        Text, davon geeignete, und den Knopf für den Nachlauf. Der Worker arbeitet sie nacheinander im Hintergrund ab;
        mehrfaches Starten legt nichts doppelt an. Darunter zeigt der Abschnitt <strong>Ablage</strong> das Ergebnis des
        täglichen Abgleichs von Dateiablage und Datenbank (Dateien ohne Verweis, Einträge ohne Datei); gezählt wird nur,
        gelöscht werden allein Reste abgebrochener Uploads.
      </p>
      <p className="text-gedaempft">
        Die Texterkennung läuft auf dem eigenen Server; keine Datei und kein Text geht dafür nach außen. Fehlt sie
        (z. B. in der Entwicklung unter Windows), steht am Dokument „Texterkennung nicht verfügbar“.
      </p>
    </>
  ),
};
