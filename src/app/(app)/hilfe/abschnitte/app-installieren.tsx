// Hilfe-Abschnitt „Als App installieren und Dateien teilen“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const AppInstallieren: HilfeAbschnitt = {
  titel: "Als App installieren und Dateien teilen",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Die Immobilienverwaltung lässt sich wie eine App auf dem Startbildschirm ablegen; sie öffnet sich dann in
        einem eigenen Fenster ohne Adressleiste. Voraussetzung ist eine Verbindung über HTTPS. Daten werden dabei
        nicht auf dem Gerät gespeichert: Ohne Internetverbindung erscheint nur ein Hinweis „Keine Verbindung“.
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <strong>Android (Chrome):</strong> Menü ⋮ → <strong>Zum Startbildschirm hinzufügen</strong> bzw.{" "}
          <strong>App installieren</strong>.
        </li>
        <li>
          <strong>iPhone und iPad (Safari):</strong> Teilen-Symbol → <strong>Zum Home-Bildschirm</strong>.
        </li>
        <li>
          <strong>Computer (Chrome, Edge):</strong> Symbol „App installieren“ rechts in der Adressleiste oder Menü →{" "}
          <strong>Installieren</strong>.
        </li>
      </ul>
      <p>
        <strong>Teilen an die App (nur Android):</strong> Nach der Installation steht „Immobilien“ im Teilen-Menü
        anderer Apps. Ein geteiltes PDF oder Foto (auch Text- und WebP-Dateien, bis zu 10 Dateien, je höchstens 25 MB, zusammen höchstens 60 MB je Teilen)
        landet in Ihrem persönlichen <strong>Eingang</strong>. Auf dem iPhone und am Computer gibt es dieses
        Teilen-Ziel nicht; dort legen Sie Dateien auf der Seite <strong>Eingang</strong> über{" "}
        <strong>Dateien in den Eingang legen</strong> ab. Teilen und den Eingang gibt es ab der Rolle Bearbeiter.
      </p>
      <p>
        Im <strong>Eingang</strong> ordnen Sie jeden Eintrag mit <strong>Zuordnen</strong> einem Wohnobjekt, einer
        Wohnung, einem Mietverhältnis oder einer Abrechnung zu (mit Titel, Kategorie, Datum und bei einer Abrechnung
        der Rolle). Daraus wird ein gewöhnliches Dokument am gewählten Ort; der Eintrag verschwindet aus dem Eingang.
        <strong> Verwerfen</strong> entfernt einen Eintrag. Den Eingang sieht nur, wer die Dateien geteilt hat; Einträge,
        die 30 Tage liegen bleiben, werden automatisch entfernt. Höchstens 50 Einträge können offen sein. Die
        Seitenleiste zeigt den Eingang mit der Zahl der offenen Einträge, sobald etwas darin liegt.
      </p>
      <p>
        Waren Sie beim Teilen nicht angemeldet, führt die App zur Anmeldung – das Geteilte ist dann verloren. Bitte
        nach der Anmeldung noch einmal teilen.
      </p>
    </>
  ),
};
