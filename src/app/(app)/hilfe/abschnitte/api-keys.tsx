// Hilfe-Abschnitt „API-Keys, REST und MCP“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const ApiKeys: HilfeAbschnitt = {
  id: "api-keys",
  gruppe: "einrichtung",
  titel: "API-Keys, REST und MCP",
  kurz: "Zugriff für Programme und KI-Assistenten über REST und MCP; Dokumente zuordnen und Übergabeprotokolle eintragen lassen.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Unter <strong>Einstellungen › Schnittstellen</strong> legen Sie API-Keys an. Ein Key mit Recht <strong>Lesen</strong> darf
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
        Lesen und, mit Schreib-Key, zum Anlegen und Ändern. Beispiele zum Kopieren stehen unter <strong>Einstellungen › Schnittstellen</strong> im Abschnitt{" "}
        <strong>Verbinden</strong>.
      </p>
      <p>
        <strong>Dokumente und Abrechnungen</strong> (ab 0.2.13): Über REST lassen sich Dokumente mit einem Schreib-Key
        hochladen (<code className="font-mono text-xs">POST /api/v1/dokumente</code> als Formular mit Datei), ihre
        Angaben ändern, die Datei herunterladen und die <strong>KI-Auswertung anstoßen</strong>{" "}
        (<code className="font-mono text-xs">POST /api/v1/dokumente/…/ki-auswertung</code>). Abrechnungen samt Posten
        lassen sich lesen, anlegen und ändern, KI-Vorschläge lesen. Einen KI-Vorschlag <strong>übernehmen</strong> geht
        nur hier in der Oberfläche. Über MCP gibt es keine Datei zum Herunterladen und keine KI-Auswertung. Die{" "}
        <strong>Suche</strong> steht über <code className="font-mono text-xs">/api/v1/suche?q=…</code> und das
        MCP-Werkzeug <code className="font-mono text-xs">suche</code> bereit.
      </p>
      <p>
        <strong>Listen</strong> (jetzt alle, früher nur Dokumente und E-Mails) kommen seitenweise (höchstens 200 je Seite) mit{" "}
        <code className="font-mono text-xs">gesamt</code>, <code className="font-mono text-xs">weiter</code> und einem{" "}
        <code className="font-mono text-xs">hinweis</code>, wenn es mehr gibt; die nächste Seite holt{" "}
        <code className="font-mono text-xs">offset</code> (Wert aus <code className="font-mono text-xs">weiter</code>), die
        Seitengröße <code className="font-mono text-xs">anzahl</code>. Nichts wird mehr still abgeschnitten. Statt alles
        durchzublättern, lässt sich eingrenzen: Dokumente nach Ort, Kategorie, Zeitraum (<code className="font-mono text-xs">von</code>/
        <code className="font-mono text-xs">bis</code>), <code className="font-mono text-xs">ohneText</code>,{" "}
        <code className="font-mono text-xs">ausEmail</code> und <code className="font-mono text-xs">suche</code> im Titel; E-Mails
        nach Ort, Zeitraum, Absender und Suchbegriff. Buchungen, Aufgaben und Verträge verstehen zusätzlich wie bisher{" "}
        <code className="font-mono text-xs">seite</code>. Der Text einer E-Mail kommt wie bei Dokumenten abschnittsweise (
        <code className="font-mono text-xs">textAb</code>, <code className="font-mono text-xs">textLaenge</code>).
      </p>
      <p>
        <strong>Dokumente vom Assistenten zuordnen lassen</strong> (ab 0.2.22): Mit einem Schreib-Key kann ein
        KI-Assistent Dateien selbst hochladen, lesen und dem richtigen Wohnobjekt, der Einheit, dem Mietverhältnis oder
        der Abrechnung zuordnen. Hat er Zugriff auf Ihre Dateien und eine Shell (z. B. Claude Code), fordert er mit{" "}
        <code className="font-mono text-xs">anfordern_dokument_upload</code> eine einmalige Upload-Adresse an (10
        Minuten gültig, genau einmal) und lädt die Datei mit <code className="font-mono text-xs">curl</code> direkt hoch;
        Text, den er selbst schreibt, legt er mit <code className="font-mono text-xs">upload_dokument</code> ab. Ohne
        Ziel landet die Datei in <strong>Ihrem Eingang</strong> – dort sehen Sie sie auch in der Oberfläche und können
        sie verwerfen.
      </p>
      <ol className="list-decimal space-y-1 pl-5">
        <li>Sie: „Lade die Scans aus C:\Scans hoch und ordne sie zu.“</li>
        <li>
          Assistent: Upload-Adresse anfordern, Datei hochladen, dann{" "}
          <code className="font-mono text-xs">liste_eingang</code> und{" "}
          <code className="font-mono text-xs">get_eingang</code> mit Text.
        </li>
        <li>
          Er sucht das Ziel (<code className="font-mono text-xs">liste_mietverhaeltnisse</code>,{" "}
          <code className="font-mono text-xs">suche</code>) und ordnet mit{" "}
          <code className="font-mono text-xs">ordne_eingang_zu</code> zu – mit Titel, Kategorie und Datum.
        </li>
        <li>Ist er unsicher, lässt er die Datei im Eingang und fragt Sie.</li>
      </ol>
      <p>
        Falsch Zugeordnetes hängt er mit <code className="font-mono text-xs">update_dokument</code> um. Die Freigabe für
        Mieter setzt oder ändert kein Programm und kein Assistent (auch nicht über{" "}
        <code className="font-mono text-xs">update_dokument</code> oder die REST-API) – das geht nur hier in der
        Oberfläche. Löschen und Verwerfen gehen ebenfalls nur hier. Dateien von fremden Internet-Adressen lädt die App
        bewusst nicht. Prüfen Sie seine Zuordnungen; alle Schritte stehen mit dem Key-Präfix im Änderungsprotokoll.
      </p>
      <p>
        <strong>Übergabeprotokoll vom Assistenten eintragen lassen</strong> (ab 0.2.24): Mit einem Schreib-Key kann ein
        KI-Assistent ein Ein- oder Auszugsprotokoll als <strong>Entwurf</strong> anlegen, z. B. aus einem alten
        Papierprotokoll, das er als PDF oder Foto gelesen hat. Der Assistent legt den Entwurf an; ein Mensch prüft und
        schließt ihn in der App ab.
      </p>
      <ol className="list-decimal space-y-1 pl-5">
        <li>Sie: „Trag das Einzugsprotokoll aus C:\Scans\Einzug-2019.pdf für Frau Müller ein.“</li>
        <li>
          Assistent: Scan als Dokument am Mietverhältnis hochladen (Kategorie Protokoll), Zähler der Einheit mit{" "}
          <code className="font-mono text-xs">liste_zaehler</code> suchen, fehlende mit{" "}
          <code className="font-mono text-xs">create_zaehler</code> anlegen.
        </li>
        <li>
          <code className="font-mono text-xs">create_uebergabeprotokoll</code> mit Art, Datum, Anwesenden, Räumen
          (Zustand, Mängel), Schlüsseln, Zählerständen und Bemerkungen; Fotos mit{" "}
          <code className="font-mono text-xs">anfordern_dokument_upload</code> und{" "}
          <code className="font-mono text-xs">uebergabeprotokollId</code> (optional Raum).
        </li>
        <li>
          Er liest das Ergebnis mit <code className="font-mono text-xs">get_uebergabeprotokoll</code> und korrigiert mit{" "}
          <code className="font-mono text-xs">update_uebergabeprotokoll</code>.
        </li>
        <li>
          Sie: Entwurf am Mietverhältnis öffnen (Hinweis „bitte prüfen“), vergleichen und abschließen – bei Unterschriften
          auf Papier mit „Unterschriften liegen auf Papier vor“ und dem Scan.
        </li>
      </ol>
      <p>
        Über REST: <code className="font-mono text-xs">POST</code>/<code className="font-mono text-xs">PATCH /api/v1/uebergabeprotokolle</code>{" "}
        und Fotos mit <code className="font-mono text-xs">POST /api/v1/uebergabeprotokolle/…/fotos</code>. Abschließen,
        Unterschreiben, Fotos entfernen, Verwerfen und Löschen gehen nur in der Web-Oberfläche; ein abgeschlossenes
        Protokoll ändert auch ein Key nicht mehr.
      </p>
      <p className="text-gedaempft">
        Höchstens 120 Anfragen je Minute und Key. Änderungen über Keys stehen mit dem Key-Präfix im
        Änderungsprotokoll.
      </p>
    </>
  ),
};
