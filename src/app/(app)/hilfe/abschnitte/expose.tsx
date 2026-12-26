// Hilfe-Abschnitt „Exposé für die Neuvermietung“ (Paket „Exposé“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Expose: HilfeAbschnitt = {
  id: "expose",
  gruppe: "bestand",
  titel: "Exposé für die Neuvermietung",
  kurz: "Fotos, Grundriss, Beschreibung, Energieausweis-Angaben und das Exposé als PDF zum Herunterladen.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        An jeder Einheit gibt es den Reiter <strong>Exposé</strong>. Dort sammeln Sie alles für eine Anzeige und erzeugen
        daraus ein <strong>PDF</strong>, das Sie an Interessenten weitergeben. Die App veröffentlicht nichts: Es gibt keinen
        öffentlichen Link, das PDF verschicken oder hochladen Sie selbst.
      </p>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <strong>Fotos:</strong> <strong>Fotos hinzufügen</strong> nimmt mehrere Bilder auf einmal (JPEG, PNG, WebP; am Handy
          aus Kamera oder Galerie), höchstens 40, je Bild höchstens 250 Megapixel. Mit den Pfeilen ändern Sie die Reihenfolge, der Stern macht ein Foto zum{" "}
          <strong>Titelbild</strong> (sonst das erste), der Stift ändert die Bildunterschrift. Fotos sind Dokumente der
          Kategorie „Foto“ an der Einheit; sie stehen nur im Reiter Exposé, nicht in der Dokumentenliste.
        </li>
        <li>
          <strong>Grundriss:</strong> als Bild oder PDF hochladen; der mit „Fürs Exposé“ gewählte (sonst der neueste)
          erscheint im Exposé – aber nur als Bild. Ein PDF-Grundriss lässt sich öffnen, kommt aber nicht ins Exposé.
        </li>
        <li>
          <strong>Angaben:</strong> Überschrift, Beschreibung, Ausstattung (Text, feste Merkmale wie Balkon oder Einbauküche
          und eigene Punkte), Lage, Sonstiges; dazu Kontakt und ein Link zu einem
          externen 3D-Rundgang (nur https, im PDF als Link und QR-Code). Leere Felder füllt die App mit Vorschlägen: Kontakt aus den Eigentümern
          der Einheit (ohne Eigentümer: Angaben des Betreibers). Kaltmiete, Nebenkosten, Kaution und „frei ab“ kommen aus dem Angebot der Neuvermietung und
          sind hier nur zu sehen. Läuft keine, gelten die Werte der letzten, sonst Vorschläge aus früheren Angaben.
        </li>
        <li>
          <strong>Energieausweis:</strong> Art (Bedarf oder Verbrauch), Kennwert in kWh/(m²·a), wesentlicher Energieträger,
          Baujahr und Effizienzklasse laut Ausweis, gültig bis – oder „liegt noch nicht vor“. Der Ausweis gilt für das
          Gebäude: bei Wohnungen am Wohnobjekt (auch auf dessen Seite änderbar, gilt für alle Wohnungen darin), bei einem
          Haus an der Einheit. Stellplätze brauchen keinen.
        </li>
      </ul>
      <p>
        <strong>Exposé erzeugen (PDF)</strong> setzt Titelseite mit Titelbild und Eckdaten, Beschreibung, Ausstattung,
        Fotos, Grundriss, Energieausweis, Rundgang und Kontakt mit Stand-Datum. Fotos werden dafür verkleinert. Das PDF wird
        heruntergeladen und zusätzlich als Dokument „Exposé“ an der Einheit abgelegt (nicht für Mieter freigegeben). Fehlen
        Pflichtangaben aus dem Energieausweis, weist die App vorher deutlich darauf hin: Wer eine Immobilienanzeige
        schaltet und einen Energieausweis hat, muss diese Angaben nennen (§ 87 Gebäudeenergiegesetz). Erzeugen geht dann
        trotzdem, etwa für einen Entwurf. Keine Rechtsberatung.
      </p>
      <p>
        Das Exposé enthält keine Angaben zu Mietern. Achten Sie bei Fotos einer noch bewohnten Einheit darauf, dass keine
        persönlichen Dinge der Mieter zu sehen sind, und fragen Sie vor dem Fotografieren.
      </p>
      <p>
        Ein KI-Assistent kann über die Schnittstelle (MCP <code>get_expose</code>, <code>update_expose</code>) die Daten der
        Einheit lesen, einen Beschreibungstext vorschlagen und eintragen; Fotos lädt er wie Dokumente mit der Kategorie
        FOTO hoch. Das PDF erzeugen nur Sie in der App. Rechte: ändern ab Bearbeiter, Fotos entfernen ab Bearbeiter in
        der App; Betrachter sehen alles, Mieter nichts davon.
      </p>
    </>
  ),
};
