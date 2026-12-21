// Hilfe-Abschnitt „Kurzanleitung“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Kurzanleitung: HilfeAbschnitt = {
  id: "kurzanleitung",
  gruppe: "erste-schritte",
  titel: "Kurzanleitung",
  kurz: "Aufbau der App, Seitenleiste, Erscheinungsbild und Rollen.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Die Immobilienverwaltung bündelt Wohnobjekte, Wohnungen, Mietverhältnisse, Abrechnungen,
        Dokumente und die E-Mails der Hausverwaltung an einem Ort.
      </p>
      <p>
        Links in der Seitenleiste finden Sie alle Bereiche, gruppiert nach Bestand (Wohnobjekte, Hausverwaltungen),
        Vorgänge (Aufgaben, Verträge), Geld (Abrechnungen, Finanzen) und Ablage (Postfach, Eingang, Suche).
      </p>
      <p>
        Lange Beschreibungen und Notizen in Listen (Buchungen, Dokumente, Abrechnungsposten, Aufgaben, Verträge,
        Zählerstände, Kontakte) sind nach drei Zeilen gekürzt; <strong>mehr anzeigen</strong> klappt den ganzen Text
        auf, <strong>weniger</strong> wieder zu. Der vollständige Text steht außerdem auf der jeweiligen Detailseite
        bzw. im Bearbeiten-Dialog.
      </p>
      <p>
        Unten in der Seitenleiste, neben der Versionsnummer, wählen Sie helles oder dunkles Erscheinungsbild;
        abmelden können Sie über Ihren Namen unten in der Seitenleiste.
      </p>
      <p>
        Rollen: <strong>Betrachter</strong> sehen alles, <strong>Bearbeiter</strong> dürfen zusätzlich anlegen
        und ändern, <strong>Administratoren</strong> dürfen außerdem löschen und verwalten Nutzer und
        Einstellungen.
      </p>
    </>
  ),
};
