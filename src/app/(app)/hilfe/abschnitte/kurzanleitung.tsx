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
        Links in der Seitenleiste finden Sie zehn Bereiche: <strong>Übersicht</strong>, unter Bestand{" "}
        <strong>Objekte</strong> (Wohnobjekte und Einheiten), <strong>Mieter</strong> und <strong>Kontakte</strong>{" "}
        (Hausverwaltungen und Eigentümer), unter Geld <strong>Buchungen</strong> (mit Darlehen, Grundsteuer und
        Kontoabgleich), <strong>Abrechnungen</strong> (Nebenkosten und Hausgeld) und <strong>Steuer</strong>{" "}
        (Steuer-Report und Jahresmappe), unter Vorgänge <strong>Aufgaben</strong> (mit Verträgen) und{" "}
        <strong>Post</strong> (Postfach und Eingang) sowie <strong>Kaufkandidaten</strong>. Zusammengehörige Seiten
        wechseln Sie über die Reiter oben auf der Seite; ihre Adressen sind dieselben wie früher. Die Suche steht fest
        oben, Einstellungen und Hilfe fest unten; ist der Bildschirm niedrig, scrollt die Leiste dazwischen für sich.
      </p>
      <p>
        Lange Beschreibungen und Notizen in Listen (Buchungen, Dokumente, Abrechnungsposten, Aufgaben, Verträge,
        Zählerstände, Kontakte) sind nach drei Zeilen gekürzt; <strong>mehr anzeigen</strong> klappt den ganzen Text
        auf, <strong>weniger</strong> wieder zu. Der vollständige Text steht außerdem auf der jeweiligen Detailseite
        bzw. im Bearbeiten-Dialog.
      </p>
      <p>
        <strong>Reiter</strong> (z. B. an einer Einheit oder unter Buchungen) stehen in der Adresse: Ein Lesezeichen
        oder „Zurück“ aus einem Dokument führt wieder auf denselben Reiter. An der Einheit lädt jeder Reiter erst beim
        Öffnen. Die Einheit hat fünf Reiter: <strong>Überblick</strong> (mit Verträgen und Aufgaben),{" "}
        <strong>Vermietung</strong> (Mietverhältnisse, Selbstnutzung, Übergaben), <strong>Geld</strong> (Buchungen,
        Darlehen, Grundsteuer, Abschreibung, Abrechnungen), <strong>Zähler &amp; Dokumente</strong> (mit E-Mails) und{" "}
        <strong>Exposé</strong>; bei Kaufkandidaten und gekauften Einheiten mit Kaufrechnung dazu{" "}
        <strong>Kauf</strong>. Ältere Lesezeichen auf frühere Reiter (z. B. „Zähler“) führen an die passende Stelle.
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
