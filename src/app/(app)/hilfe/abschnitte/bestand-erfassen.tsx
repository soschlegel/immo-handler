// Hilfe-Abschnitt „Bestand erfassen“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";
import { Verweis } from "@/components/ui/verweis";

export const BestandErfassen: HilfeAbschnitt = {
  id: "bestand-erfassen",
  gruppe: "bestand",
  titel: "Bestand erfassen",
  kurz: "Hausverwaltung, Wohnobjekt, Einheiten (Wohnungen, Häuser, Stellplätze) und Mietverhältnisse der Reihe nach anlegen.",
  klasse: "text-sm leading-relaxed",
  inhalt: (
    <>
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          Unter <strong>Kontakte › Hausverwaltungen</strong> die Hausverwaltung mit Ansprechpartner und Kontaktdaten
          anlegen.
        </li>
        <li>
          Unter <strong>Wohnobjekte</strong> das Haus bzw. die Anlage anlegen, die Hausverwaltung auswählen und
          angeben, ob es eine WEG gibt. Ein selbstständiges Haus geht mit <strong>Haus anlegen</strong> in einem Schritt
          (siehe{" "}
          <Verweis imText href="#haeuser">Häuser, Stellplätze und Selbstnutzung</Verweis>
          ).
        </li>
        <li>
          Am Wohnobjekt im Reiter <strong>Einheiten</strong> mit <strong>Einheit anlegen</strong> jede eigene Wohnung, jedes Haus und jeden
          Stellplatz erfassen. Kaufdatum, Kaufpreis, Notar und Grundbuch stehen auf der{" "}
          <strong>Übersicht</strong> der Einheit (bei Kaufkandidaten und mit Kaufrechnung im Reiter <strong>Kauf</strong>).
        </li>
        <li>
          Welche <strong>Schlüssel</strong> es zur Einheit gibt (Art und Anzahl), tragen Sie auf der <strong>Übersicht</strong> mit{" "}
          <strong>Schlüssel eintragen</strong> ein (später <strong>ändern</strong>); der Verweis springt im Formular gleich an die Stelle. Ebenso führt
          „eintragen“ bei Lage, Wohnfläche oder Zimmern zum passenden Feld. Neue Vertragsbedingungen, Mietverträge und Übergabeprotokolle beginnen damit und bleiben dort änderbar. Ist noch nichts
          eingetragen, bietet das Formular die Schlüssel aus dem letzten abgeschlossenen Übergabeprotokoll oder dem letzten von der App erzeugten
          Mietvertrag an.
        </li>
        <li>
          Im Reiter <strong>Vermietung</strong> der Einheit (bei leerer Einheit auch auf der Übersicht mit <strong>Jetzt vermieten</strong>) jedes Mietverhältnis mit Beginn, Miete
          und mindestens einem Mieter anlegen, auch frühere; selbst genutzte Zeiten mit{" "}
          <strong>Selbstnutzung eintragen</strong>. Zeiträume dürfen sich nicht überschneiden; ein leeres Ende heißt
          unbefristet bzw. offen. Zeiten ohne beides erscheinen als Leerstand.
        </li>
        <li>
          Zieht ein Mieter aus, auf der Seite des Mietverhältnisses <strong>Beenden</strong> wählen und den
          letzten Miettag eintragen.
        </li>
      </ol>
      <p className="mt-3">
        Zum Nachsehen ohne Umweg über das Wohnobjekt: <strong>Einheiten</strong> listet alle Wohnungen, Häuser und
        Stellplätze mit Lage, Wohnfläche und aktuellem Mieter bzw. Selbstnutzung (oben die Summen; Filter auch nach Art
        und Nutzung), <strong>Mieter</strong> zeigt je Mietverhältnis, wer von wann bis wann in welcher Einheit wohnt
        oder gewohnt hat – zuerst die aktuellen, über den Filter auch frühere und künftige. Beide Listen lassen sich
        nach Wohnobjekt filtern und per Klick auf die Spaltenüberschrift
        sortieren; die Adresse mit Filter kann man als Lesezeichen speichern.
      </p>
      <p className="mt-3 text-gedaempft">
        Beträge in Euro eingeben, z. B. „850“ oder „1.234,56“. Hat jemand anderes dieselben Daten inzwischen
        geändert, erscheint ein Hinweis; dann die Seite neu laden und die Änderung wiederholen.
      </p>
    </>
  ),
};
