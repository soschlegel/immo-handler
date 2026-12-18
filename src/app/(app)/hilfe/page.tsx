import type { Metadata } from "next";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { EinfachesMarkdown } from "@/lib/markdown";
import { ladeAenderungsprotokoll } from "@/server/aenderungsprotokoll";
import { VERSION } from "@/version";

export const metadata: Metadata = { title: "Hilfe" };

export default async function HilfeSeite() {
  const protokoll = await ladeAenderungsprotokoll();
  return (
    <>
      <Seitenkopf titel="Hilfe" beschreibung={`Kurzanleitung und Änderungsprotokoll · Version ${VERSION}`} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Karte className="self-start">
          <KarteKopf titel="Kurzanleitung" />
          <KarteInhalt className="space-y-3 text-sm leading-relaxed">
            <p>
              Die Immobilienverwaltung bündelt Wohnobjekte, Wohnungen, Mietverhältnisse, Abrechnungen,
              Dokumente und die E-Mails der Hausverwaltung an einem Ort.
            </p>
            <p>
              Links in der Seitenleiste finden Sie alle Bereiche. Bereiche, die noch entstehen, sind mit
              „Folgt in einer späteren Version“ gekennzeichnet.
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
          </KarteInhalt>
          <KarteKopf titel="Bestand erfassen" className="border-t" />
          <KarteInhalt className="text-sm leading-relaxed">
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
            <p className="mt-3 text-gedaempft">
              Beträge in Euro eingeben, z. B. „850“ oder „1.234,56“. Hat jemand anderes dieselben Daten inzwischen
              geändert, erscheint ein Hinweis; dann die Seite neu laden und die Änderung wiederholen.
            </p>
          </KarteInhalt>
          <KarteKopf titel="API-Keys, REST und MCP" className="border-t" />
          <KarteInhalt className="space-y-3 text-sm leading-relaxed">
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
            <p className="text-gedaempft">
              Höchstens 120 Anfragen je Minute und Key. Änderungen über Keys stehen mit dem Key-Präfix im
              Änderungsprotokoll.
            </p>
          </KarteInhalt>
          <KarteKopf titel="Personen freischalten" className="border-t" />
          <KarteInhalt className="space-y-3 text-sm leading-relaxed">
            <p>
              Anmelden darf sich nur, wer freigeschaltet ist. Als Administrator wählen Sie unter{" "}
              <strong>Einstellungen › Personen und Einladungen</strong> den Knopf <strong>Person einladen</strong>, tragen
              die E-Mail-Adresse ein, mit der sich die Person bei GitHub oder Google anmeldet, und wählen die Rolle. Eine
              E-Mail wird nicht verschickt; sagen Sie der Person selbst Bescheid.
            </p>
            <p>
              <strong>Rolle</strong> ändert die Rechte sofort, auch in einer bereits geöffneten Sitzung.{" "}
              <strong>Aussperren</strong> entfernt die Freischaltung, beendet alle Sitzungen der Person und widerruft ihre
              API-Keys; später lässt sie sich wieder freischalten. Adressen aus der Umgebungsvariablen{" "}
              <code className="font-mono text-xs">ADMIN_EMAILS</code> sind immer Administrator und lassen sich nur dort
              ändern. Sich selbst können Sie weder aussperren noch herabstufen.
            </p>
            <p className="text-gedaempft">
              Unter <strong>Einstellungen › AuditLog</strong> sehen Administratoren jede Änderung mit Zeitpunkt, Person und
              Kanal (Web oder API-Key mit Präfix) und können nach Zeitraum, Person, Kanal, Objektart und Aktion filtern.
            </p>
          </KarteInhalt>
        </Karte>
        <Karte>
          <KarteKopf titel="Änderungsprotokoll" />
          <KarteInhalt>
            {protokoll ? (
              <EinfachesMarkdown text={protokoll} ohneErsteUeberschrift />
            ) : (
              <p className="text-sm text-gedaempft">Das Änderungsprotokoll ist nicht verfügbar.</p>
            )}
          </KarteInhalt>
        </Karte>
      </div>
    </>
  );
}
