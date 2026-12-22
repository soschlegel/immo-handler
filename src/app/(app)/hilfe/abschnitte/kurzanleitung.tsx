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
        Die Immobilienverwaltung bündelt Wohnobjekte, Einheiten, Mietverhältnisse, Abrechnungen,
        Dokumente und die E-Mails der Hausverwaltung an einem Ort.
      </p>
      <p>
        Links in der Seitenleiste finden Sie alle Bereiche, gruppiert nach Bestand (Wohnobjekte, Hausverwaltungen),
        Vorgänge (Aufgaben, Verträge), Geld (Abrechnungen, Finanzen) und Ablage (Postfach, Eingang). Die Suche steht
        fest oben, Einstellungen und Hilfe fest unten; ist der Bildschirm niedrig, scrollt die Leiste dazwischen für sich.
      </p>
      <p>
        Lange Beschreibungen und Notizen in Listen (Buchungen, Dokumente, Abrechnungsposten, Aufgaben, Verträge,
        Zählerstände, Kontakte) sind nach drei Zeilen gekürzt; <strong>mehr anzeigen</strong> klappt den ganzen Text
        auf, <strong>weniger</strong> wieder zu. Der vollständige Text steht außerdem auf der jeweiligen Detailseite
        bzw. im Bearbeiten-Dialog.
      </p>
      <p>
        <strong>Reiter</strong> (z. B. an einer Einheit oder unter Finanzen) stehen in der Adresse: Ein Lesezeichen
        oder „Zurück“ aus einem Dokument führt wieder auf denselben Reiter. An der Einheit lädt jeder Reiter erst beim
        Öffnen.
      </p>
      <p>
        <strong>Dialoge:</strong> Nach dem Speichern erscheint unten kurz eine Rückmeldung (z. B. „Gespeichert“). Haben
        Sie etwas eingegeben, schließen Escape und ein Klick neben den Dialog ihn nicht mehr – dafür „Abbrechen“
        wählen. Hat inzwischen jemand anderes denselben Eintrag geändert, bleiben Ihre Eingaben stehen, der Dialog
        zeigt den neuen Stand mit einem Hinweis, und Sie speichern nach dem Prüfen erneut. Beim{" "}
        <strong>Löschen</strong> nennt die Rückfrage, was mitgeht (z. B. Szenarien und Besichtigungen eines
        Wohnobjekts, Zugänge zu einem Eigentümer oder Verweise auf ein Dokument als Beleg).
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
