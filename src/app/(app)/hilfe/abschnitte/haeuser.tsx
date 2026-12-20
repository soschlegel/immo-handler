// Hilfe-Abschnitt „Häuser, Stellplätze und Selbstnutzung“ (Paket „Häuser“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Haeuser: HilfeAbschnitt = {
  id: "haeuser",
  gruppe: "bestand",
  titel: "Häuser, Stellplätze und Selbstnutzung",
  kurz: "Einheiten der Art Wohnung, Haus oder Stellplatz; Wohnobjekte mit oder ohne WEG; selbst genutzte Zeiträume.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Ein Wohnobjekt enthält <strong>Einheiten</strong>: <strong>Wohnungen</strong>, <strong>Häuser</strong> (mit
        Grundstücksfläche) und <strong>Stellplätze</strong> bzw. Garagen (ohne Wohnfläche und Zimmer). Die Art wählen Sie
        beim Anlegen mit <strong>Einheit anlegen</strong> und können sie später ändern. Die Liste{" "}
        <strong>Einheiten</strong> zeigt alle Arten und lässt sich nach Art und Nutzung filtern.
      </p>
      <p>
        Am Wohnobjekt steht, ob es eine <strong>Wohnungseigentümergemeinschaft (WEG)</strong> gibt. Ohne WEG entfallen in
        den Formularen Miteigentumsanteil und Nummer laut Teilungserklärung, und eine Hausgeld-Abrechnung lässt sich nicht
        neu anlegen; schon erfasste Angaben und Abrechnungen bleiben erhalten und sichtbar. Wohnobjekte von vor dieser
        Änderung gelten als „mit WEG“.
      </p>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <strong>Selbstständiges Haus</strong> (ohne WEG): unter Wohnobjekte <strong>Haus anlegen</strong> – Name und
          Anschrift nur einmal, die App legt das Wohnobjekt ohne WEG mit genau einer Einheit „Haus“ an. Optional gleich
          „Selbst genutzt ab“ eintragen.
        </li>
        <li>
          <strong>Häuser in einer WEG</strong> (z. B. Reihenhäuser einer Gemeinschaft): ein Wohnobjekt mit WEG und darin
          je Haus eine Einheit der Art „Haus“.
        </li>
        <li>
          <strong>Stellplatz oder Garage</strong>: Einheit der Art „Stellplatz“; vermieten geht wie bei Wohnungen. Den
          Mietvertrag-Mustertext der App (Wohnraum) gibt es dafür nicht (für ein Haus schon, siehe{" "}
          <a href="#mietvertrag" className="text-akzent underline-offset-4 hover:underline">
            Mietvertrag
          </a>
          ) – einen eigenen Vertrag legen Sie als Dokument ab.
          Ein Übergabeprotokoll beginnt mit dem einen Raum „Stellplatz / Garage“.
        </li>
      </ul>
      <p>
        <strong>Selbstnutzung:</strong> Nutzen Sie eine Einheit selbst, tragen Sie im Reiter{" "}
        <strong>Mietverhältnisse und Nutzung</strong> mit <strong>Selbstnutzung eintragen</strong> den Zeitraum ein (bis
        leer = offen). Er darf sich weder mit einem Mietverhältnis noch mit einer anderen Selbstnutzung derselben Einheit
        überschneiden. Daraus ergibt sich der Zustand an jedem Tag: <em>vermietet</em> (ein Mietverhältnis läuft),{" "}
        <em>selbst genutzt</em> oder <em>leer</em>. Übersicht, Listen und Suche zeigen ihn so an; selbst genutzte
        Einheiten zählen nicht als Leerstand.
      </p>
      <p>
        Buchungen, Darlehen und Grundsteuer erfassen Sie für selbst genutzte Einheiten wie sonst. Im Steuer-Report für
        Vermietung zählen sie nur für die Tage ohne Selbstnutzung (siehe{" "}
        <a href="#finanzen" className="text-akzent underline-offset-4 hover:underline">
          Finanzen und Steuer-Report
        </a>
        ); bei einem selbstständigen Haus gilt das auch für Buchungen am Wohnobjekt. Handwerkerrechnungen und
        haushaltsnahe Dienstleistungen für die selbst genutzte Einheit kennzeichnen Sie an der Buchung nach § 35a (
        <a href="#steuer-35a" className="text-akzent underline-offset-4 hover:underline">
          mehr dazu
        </a>
        ). Eine Nebenkostenabrechnung an Mieter umfasst nur vermietete Zeiträume; die Hausgeld-Abrechnung (mit WEG) gibt
        es auch für selbst genutzte Einheiten.
      </p>
    </>
  ),
};
