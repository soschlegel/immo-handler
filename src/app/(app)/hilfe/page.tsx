import type { Metadata } from "next";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { EinfachesMarkdown } from "@/lib/markdown";
import { akteurFuerSeite } from "@/server/access/akteur";
import { ladeAenderungsprotokoll } from "@/server/aenderungsprotokoll";
import { VERSION } from "@/version";

export const metadata: Metadata = { title: "Hilfe" };

export default async function HilfeSeite() {
  await akteurFuerSeite();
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
          <KarteKopf titel="Kontakte" className="border-t" />
          <KarteInhalt className="space-y-3 text-sm leading-relaxed">
            <p>
              Auf der Seite eines <strong>Wohnobjekts</strong> stehen unter den Stammdaten die{" "}
              <strong>Kontakte</strong> des Hauses: WEG-Verwaltung, Mietverwaltung, Hausmeister, Verwaltungsbeirat
              (Vertretung der Eigentümergemeinschaft), Handwerker, Versorger. Am <strong>Mietverhältnis</strong> stehen
              unter den Mietern <strong>weitere Kontakte</strong> – Personen, die nicht Vertragspartner sind, etwa Bürge,
              Betreuer oder Angehörige. Die Auswahl der Rolle zeigt nur, was an den jeweiligen Ort passt.
            </p>
            <p>
              Mit <strong>Kontakt anlegen</strong> erfassen Sie Name oder Firma, optional eine Bezeichnung (z. B.
              „Vorsitzender Beirat“), E-Mail, Telefon, Mobil, Anschrift und Notiz. E-Mail-Adressen und Telefonnummern
              lassen sich direkt anklicken. Bearbeiten und Löschen über die Symbole neben dem Kontakt; löschen dürfen
              Bearbeiter und Administratoren. Ein Wohnobjekt oder Mietverhältnis mit Kontakten lässt sich erst löschen,
              wenn die Kontakte entfernt sind. Die Hausverwaltung als Firma bleibt wie bisher am Wohnobjekt.
            </p>
          </KarteInhalt>
          <KarteKopf titel="Dokumente und Abrechnungen" className="border-t" />
          <KarteInhalt className="space-y-3 text-sm leading-relaxed">
            <p>
              <strong>Dokumente</strong> laden Sie dort hoch, wo sie hingehören: am Wohnobjekt, an der Wohnung (Reiter{" "}
              <strong>Dokumente</strong>), am Mietverhältnis oder an einer Abrechnung. Erlaubt sind PDF, JPEG, PNG, WebP
              und Textdateien bis 25 MB. Auf der Seite eines Dokuments können Sie es ansehen, herunterladen, umbenennen
              und über <strong>Bearbeiten → Gehört zu</strong> an einen anderen Ort hängen. Den Text von PDFs liest das
              Programm kurz nach dem Hochladen im Hintergrund aus.
            </p>
            <p>
              <strong>Abrechnungen</strong> gibt es als <em>Hausgeld</em> (Jahresabrechnung der Hausverwaltung, eine je
              Wohnung und Jahr) und als <em>Nebenkosten</em> (Abrechnung an den Mieter, eine je Mietverhältnis und Jahr).
              Anlegen unter <strong>Abrechnungen</strong>, im Reiter <strong>Abrechnungen</strong> der Wohnung oder am
              Mietverhältnis. Tragen Sie die Posten ein; bleiben Gesamtkosten, umlagefähiger Anteil, Vorauszahlungen
              oder Ergebnis leer, werden sie aus den Posten bzw. der Nebenkosten-Vorauszahlung des Mietvertrags
              berechnet. Eingegebene Werte haben Vorrang. Ein positives Ergebnis ist eine Nachzahlung, ein negatives ein
              Guthaben. Den Stand halten Sie über <strong>Status ändern</strong> fest.
            </p>
            <p>
              <strong>An die KI senden:</strong> Auf der Seite eines Dokuments oder der Abrechnung schickt dieser Knopf
              genau dieses eine Dokument an die eingerichtete KI (siehe <strong>KI einrichten</strong>) – je nach KI die
              Datei (PDF oder Bild) oder den ausgelesenen Text. Es werden keine weiteren Daten aus der Verwaltung
              mitgeschickt – keine Namen, Beträge oder anderen Dokumente. Zurück kommen Art, Jahr, Zeitraum, Beträge,
              Posten, Hinweise und eine kurze Zusammenfassung. Das Ergebnis erscheint an der Abrechnung als{" "}
              <strong>Vorschlag</strong>; erst mit <strong>Vorschlag übernehmen</strong> und einer Bestätigung werden
              Werte und Posten eingetragen. Ist keine KI eingerichtet, ist der Knopf ausgegraut.
            </p>
          </KarteInhalt>
          {await import("./abschnitte/abrechnungsteile").then(({ AbrechnungsteileHilfe }) => <AbrechnungsteileHilfe />)}
          <KarteKopf titel="KI einrichten" className="border-t" />
          <KarteInhalt className="space-y-3 text-sm leading-relaxed">
            <p>
              Administratoren legen unter <strong>Einstellungen › KI</strong> fest, welche KI Dokumente auswertet.
              Ohne Einrichtung gibt es keine KI-Auswertung; alles andere funktioniert wie gewohnt.
            </p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong>Anthropic:</strong> API-Key der Claude API und Modell (z. B.{" "}
                <code className="font-mono text-xs">claude-opus-5-5</code>). Liest PDFs und Bilder direkt.
              </li>
              <li>
                <strong>OpenAI-kompatibel:</strong> für lokale Modelle mit Ollama oder LM Studio oder andere Anbieter.
                Adresse z. B. <code className="font-mono text-xs">http://localhost:11434/v1</code> (Ollama) oder{" "}
                <code className="font-mono text-xs">http://localhost:1234/v1</code> (LM Studio), dazu der Modellname
                wie beim Server und – falls verlangt – ein API-Key.
              </li>
            </ul>
            <p>
              Mit <strong>Verbindung testen</strong> schickt das Programm eine kleine Anfrage und zeigt Dauer bzw.
              Fehlermeldung. Mit <strong>Aktivieren</strong> gilt der Endpunkt; höchstens einer ist aktiv. Sind Endpunkte
              angelegt, aber keiner aktiv, wertet keine KI aus. Gibt es gar keinen Endpunkt, gilt wie bisher{" "}
              <code className="font-mono text-xs">ANTHROPIC_API_KEY</code> aus der Umgebung des Servers, falls gesetzt.
            </p>
            <p>
              <strong>Lokale Modelle und gescannte Dokumente:</strong> Ohne den Haken <em>Kann Dateien lesen</em> geht nur
              der ausgelesene Text an das Modell. Gescannte PDFs und Fotos haben keinen auslesbaren Text – sie lassen
              sich dann nicht auswerten; die Auswertung endet mit einem Hinweis. Mit dem Haken gehen Bilder als Bild an
              das Modell (nur sinnvoll bei Modellen mit Bildverarbeitung); PDFs mit Text gehen weiterhin als Text, nur
              PDFs ohne Text als Datei. Kleine lokale Modelle liefern oft ungenauere Beträge als große – den Vorschlag
              deshalb immer prüfen.
            </p>
            <p className="text-gedaempft">
              Der API-Key wird verschlüsselt gespeichert und nie wieder angezeigt; beim Bearbeiten bleibt er erhalten,
              wenn das Feld leer bleibt. Ändern Sie die Adresse auf einen anderen Server, muss der Key neu eingegeben
              werden. Adressen im eigenen Netz und <code className="font-mono text-xs">localhost</code> sind bewusst
              erlaubt, weil nur Administratoren sie einstellen können. Weiterleitungen folgt das Programm nicht. Ist der
              Endpunkt nicht erreichbar, versucht es die Auswertung bis zu 24 Stunden lang später erneut.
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
          <KarteKopf titel="Zugang für Mieter" className="border-t" />
          <KarteInhalt className="space-y-3 text-sm leading-relaxed">
            <p>
              Mieter können unter <strong>/mein</strong> ihr eigenes Mietverhältnis ansehen: Zeitraum, Miete,
              Vorauszahlung, Kaution und die Namen der Mitmieter, die für sie freigegebenen Dokumente, die
              Nebenkostenabrechnungen ab Status „Versendet“ und die freigegebenen Ansprechpartner. Notizen, Kaufdaten,
              ausgelesene Texte, KI-Ergebnisse, Hausgeld-Abrechnungen und andere Mietverhältnisse sehen sie nie. Ändern
              können Mieter nichts.
            </p>
            <p>
              <strong>Zugang anlegen:</strong> Als Administrator auf der Seite des Mietverhältnisses beim Mieter{" "}
              <strong>Einladungslink erzeugen</strong> wählen (der Mieter braucht eine E-Mail-Adresse). Der Link wird nur
              einmal angezeigt; kopieren und dem Mieter selbst schicken. Er gilt 7 Tage und einmal; ein neuer Link macht
              ältere ungültig. Über den Link legt der Mieter sein Passwort fest und meldet sich danach auf der
              Anmeldeseite unter <strong>Als Mieter anmelden</strong> an. Passwort vergessen: <strong>Passwort
              zurücksetzen</strong> erzeugt einen neuen Link und meldet den Mieter überall ab.
            </p>
            <p>
              <strong>Sperren</strong> beendet sofort alle Sitzungen des Mieters; <strong>Entsperren</strong> gibt den
              Zugang mit dem bisherigen Passwort wieder frei. Einen Mieter mit aktivem Zugang können Sie erst nach dem
              Sperren aus dem Mietverhältnis entfernen; seine E-Mail-Adresse lässt sich erst nach dem Entfernen des
              Zugangs ändern. Nach dem Ende des Mietverhältnisses bleibt der Zugang zum Lesen bestehen, bis Sie ihn
              sperren.
            </p>
            <p>
              <strong>Freigeben:</strong> Im Dialog <strong>Bearbeiten</strong> eines Dokuments den Schalter{" "}
              <strong>Für Mieter freigeben</strong> setzen (ab Rolle Bearbeiter). Das geht für Dokumente am
              Mietverhältnis, an einer Nebenkostenabrechnung und am Wohnobjekt (dort für alle Mieter des Objekts), nicht an
              der Wohnung oder an einer Hausgeld-Abrechnung. Kontakte am Wohnobjekt geben Sie mit dem Schalter{" "}
              <strong>Für alle Mieter des Objekts sichtbar</strong> frei. Freigegebenes trägt in den Listen das Abzeichen
              „für Mieter“.
            </p>
            <p className="text-gedaempft">
              Mieter-Konten erscheinen unter Einstellungen › Personen als „Mieter-Konto“; sie lassen sich nicht zu
              Verwaltern machen und haben keine API-Keys. Einen zweiten Faktor (Code aus einer Authenticator-App)
              richten Sie für Ihr eigenes Konto über Ihren Namen unten in der Seitenleiste › <strong>Konto und zweiter
              Faktor</strong> ein.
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
