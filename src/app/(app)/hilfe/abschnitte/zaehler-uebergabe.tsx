// Hilfe-Abschnitt „Zähler und Übergabeprotokoll“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const ZaehlerUebergabe: HilfeAbschnitt = {
  id: "zaehler-uebergabe",
  gruppe: "mieter",
  titel: "Zähler und Übergabeprotokoll",
  kurz: "Zähler und Ablesungen; Übergabeprotokoll bei Ein- und Auszug.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Im Reiter <strong>Zähler</strong> einer Wohnung legen Sie Strom-, Gas-, Wasser- und Wärmezähler sowie
        Heizkostenverteiler mit Zählernummer an; die Einheit (kWh, m³, Einheiten) ist je Art vorgegeben und änderbar.
        Zähler fürs ganze Haus (z. B. Treppenhauslicht) stehen als <strong>Allgemeinzähler</strong> auf der Seite des
        Wohnobjekts. Mit <strong>Stand erfassen</strong> tragen Sie Ablesungen mit Datum ein; die Liste zeigt die Stände
        neueste zuerst mit dem Verbrauch seit dem vorherigen Stand. Ist ein Stand niedriger als der letzte frühere (etwa
        nach einem Zählertausch oder Überlauf), ist das erlaubt, verlangt aber eine Notiz und wird gekennzeichnet. Einen
        Zähler mit Ständen löschen Sie nicht, sondern setzen „ausgebaut am“.
      </p>
      <p>
        Bei Ein- und Auszug nehmen Sie am Mietverhältnis unter <strong>Übergaben</strong> ein Protokoll auf – gedacht
        fürs Handy vor Ort: Angaben, Zählerstände (der letzte Stand steht als Hinweis daneben, fehlende Zähler legen Sie
        direkt an), Schlüssel, Räume mit Zustand, Mängeln und Fotos aus der Kamera, Zusammenfassung, zum Schluss
        unterschreiben Vermieter und Mieter mit dem Finger auf dem Bildschirm. Jeder Schritt wird beim Weitergehen sofort
        gespeichert; einen angefangenen Entwurf setzen Sie später fort oder verwerfen ihn. Ändert sich nach dem
        Unterschreiben noch etwas, werden beide Unterschriften zurückgesetzt. <strong>Am Übergabeort ist eine
        Internetverbindung nötig; die App speichert nichts offline.</strong> Fotos: JPEG, PNG oder WebP, je Foto
        höchstens 25 MB, höchstens 40 je Protokoll.
      </p>
      <p>
        Mit <strong>Abschließen</strong> (nach Rückfrage) werden die Zählerstände mit der Quelle „Übergabe“ an den
        Zählern gespeichert; danach lässt sich das Protokoll von niemandem mehr ändern. Je Mietverhältnis gibt es
        höchstens ein abgeschlossenes Einzugs- und ein Auszugsprotokoll. Beim Abschließen entsteht außerdem ein{" "}
        <strong>PDF</strong> mit Fotos und beiden Unterschriften, das als Dokument „Protokoll“ am Mietverhältnis liegt und
        für den Mieter freigegeben ist; WebP-Fotos erscheinen darin nur als Hinweis mit Dateinamen. Fehlt das PDF (bei
        älteren Protokollen oder nach Löschen des Dokuments), legen Sie es auf der Seite des Protokolls mit{" "}
        <strong>PDF erzeugen</strong> an. Die <strong>Druckansicht</strong> drucken Sie
        über den Browser oder speichern sie dort als PDF. Die Unterschrift am Gerät ist ein gespeichertes Bild, keine
        rechtlich bindende (qualifizierte) elektronische Signatur; wer das braucht, druckt das Protokoll aus und lässt es
        zusätzlich auf Papier unterschreiben.
      </p>
      <p>
        Lesen dürfen alle Personen der Verwaltung; Zähler und Stände anlegen und ändern Bearbeiter und Administratoren,
        auch über API-Keys. Protokolle aufnehmen, unterschreiben und abschließen geht nur in der Web-Oberfläche ab der
        Rolle Bearbeiter; über REST und MCP sind Protokolle nur lesbar (ohne Bilder). Ein abgeschlossenes Protokoll löscht
        nur ein Administrator, samt seinen Zählerständen und Fotos. Mieter sehen im Mieter-Bereich die abgeschlossenen
        Protokolle ihres Mietverhältnisses mit Fotos und Unterschriften, aber keine Entwürfe und keine sonstigen
        Zählerstände.
      </p>
    </>
  ),
};
