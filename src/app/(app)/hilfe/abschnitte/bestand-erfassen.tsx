// Hilfe-Abschnitt „Bestand erfassen“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const BestandErfassen: HilfeAbschnitt = {
  id: "bestand-erfassen",
  gruppe: "bestand",
  titel: "Bestand erfassen",
  kurz: "Hausverwaltung, Wohnobjekt, Wohnungen und Mietverhältnisse der Reihe nach anlegen.",
  klasse: "text-sm leading-relaxed",
  inhalt: (
    <>
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          Unter <strong>Hausverwaltungen</strong> die Hausverwaltung mit Ansprechpartner und Kontaktdaten
          anlegen.
        </li>
        <li>
          Unter <strong>Wohnobjekte</strong> das Haus anlegen und dabei die Hausverwaltung auswählen.
        </li>
        <li>
          Auf der Seite des Wohnobjekts mit <strong>Wohnung anlegen</strong> jede eigene Wohnung erfassen.
          Kaufdatum, Kaufpreis, Notar und Grundbuch stehen auf der Wohnung im Reiter <strong>Kauf</strong>.
        </li>
        <li>
          Im Reiter <strong>Mietverhältnisse</strong> der Wohnung jedes Mietverhältnis mit Beginn, Miete und
          mindestens einem Mieter anlegen, auch frühere. Zeiträume dürfen sich nicht überschneiden; ein leeres
          Ende heißt unbefristet. Zeiten ohne Mietverhältnis erscheinen als Leerstand.
        </li>
        <li>
          Zieht ein Mieter aus, auf der Seite des Mietverhältnisses <strong>Beenden</strong> wählen und den
          letzten Miettag eintragen.
        </li>
      </ol>
      <p className="mt-3">
        Zum Nachsehen ohne Umweg über das Wohnobjekt: <strong>Wohnungen</strong> listet alle Wohnungen mit Lage,
        Wohnfläche und aktuellem Mieter (oben die Summen), <strong>Mieter</strong> zeigt je Mietverhältnis, wer von
        wann bis wann in welcher Wohnung wohnt oder gewohnt hat – zuerst die aktuellen, über den Filter auch frühere
        und künftige. Beide Listen lassen sich nach Wohnobjekt filtern und per Klick auf die Spaltenüberschrift
        sortieren; die Adresse mit Filter kann man als Lesezeichen speichern.
      </p>
      <p className="mt-3 text-gedaempft">
        Beträge in Euro eingeben, z. B. „850“ oder „1.234,56“. Hat jemand anderes dieselben Daten inzwischen
        geändert, erscheint ein Hinweis; dann die Seite neu laden und die Änderung wiederholen.
      </p>
    </>
  ),
};
