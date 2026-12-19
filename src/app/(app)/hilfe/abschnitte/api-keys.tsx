// Hilfe-Abschnitt „API-Keys, REST und MCP“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const ApiKeys: HilfeAbschnitt = {
  id: "api-keys",
  gruppe: "einrichtung",
  titel: "API-Keys, REST und MCP",
  kurz: "Zugriff für Programme und KI-Assistenten über REST und MCP.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Unter <strong>Einstellungen</strong> legen Sie API-Keys an. Ein Key mit Recht <strong>Lesen</strong> darf
        alles lesen, ein Key mit <strong>Schreiben</strong> zusätzlich anlegen und ändern – aber nie mehr als Ihre
        eigene Rolle erlaubt. Löschen und Verwaltung gehen nur in der Web-Oberfläche. Der Key erscheint nur einmal
        direkt nach dem Anlegen; bewahren Sie ihn wie ein Passwort auf und widerrufen Sie ihn, sobald er nicht mehr
        gebraucht wird.
      </p>
      <p>
        <strong>REST</strong> für Programme: Adressen unter <code className="font-mono text-xs">/api/v1</code>, z. B.{" "}
        <code className="font-mono text-xs">/api/v1/wohnobjekte</code>, mit dem Kopf{" "}
        <code className="font-mono text-xs">Authorization: Bearer immo_…</code>. Beträge sind ganze Cent, Datumsangaben{" "}
        <code className="font-mono text-xs">JJJJ-MM-TT</code>; beim Ändern die zuletzt gelesene{" "}
        <code className="font-mono text-xs">version</code> als <code className="font-mono text-xs">base_version</code>{" "}
        mitschicken.
      </p>
      <p>
        <strong>MCP</strong> für KI-Assistenten (z. B. Claude): Adresse{" "}
        <code className="font-mono text-xs">/api/mcp</code> mit demselben Kopf. Der Assistent sieht Werkzeuge zum
        Lesen und, mit Schreib-Key, zum Anlegen und Ändern. Beispiele zum Kopieren stehen in den Einstellungen unter{" "}
        <strong>Verbinden</strong>.
      </p>
      <p>
        <strong>Dokumente und Abrechnungen</strong> (ab 0.2.13): Über REST lassen sich Dokumente mit einem Schreib-Key
        hochladen (<code className="font-mono text-xs">POST /api/v1/dokumente</code> als Formular mit Datei), ihre
        Angaben ändern, die Datei herunterladen und die <strong>KI-Auswertung anstoßen</strong>{" "}
        (<code className="font-mono text-xs">POST /api/v1/dokumente/…/ki-auswertung</code>). Abrechnungen samt Posten
        lassen sich lesen, anlegen und ändern, KI-Vorschläge lesen. Einen KI-Vorschlag <strong>übernehmen</strong> geht
        nur hier in der Oberfläche. Über MCP gibt es Dokumente nur zum Lesen und Ändern – kein Hochladen, keine Datei,
        keine KI. Die <strong>Suche</strong> steht über <code className="font-mono text-xs">/api/v1/suche?q=…</code> und
        das MCP-Werkzeug <code className="font-mono text-xs">suche</code> bereit.
      </p>
      <p className="text-gedaempft">
        Höchstens 120 Anfragen je Minute und Key. Änderungen über Keys stehen mit dem Key-Präfix im
        Änderungsprotokoll.
      </p>
    </>
  ),
};
