// Hilfe-Abschnitt „Exposé auslesen und Vergleichsmiete“ (Paket „kauf2“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const ExposeVergleichsmiete: HilfeAbschnitt = {
  id: "expose-vergleichsmiete",
  gruppe: "finanzen",
  titel: "Exposé auslesen und Vergleichsmiete",
  kurz: "Angaben aus einem Verkaufs-Exposé übernehmen (KI, Assistent oder Link), ortsübliche Vergleichsmiete, Mietpreisbremse und Kappungsgrenze.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Am Kaufkandidaten gibt es den Reiter <strong>Exposé</strong>. Dort liegen die Verkaufs-Exposés (Dokumente der
        Kategorie „Verkaufs-Exposé“), der Link zur Anzeige und alle <strong>Vorschläge</strong>. Ein Vorschlag ändert nie
        etwas von selbst: Sie sehen je Angabe den Vorschlag mit der Fundstelle im Exposé neben dem heutigen Wert, kreuzen an,
        was stimmt, und übernehmen in einem Zug – in Objekt (Anschrift, Baujahr, Bundesland, Angebotspreis), erste Einheit
        (Art, Fläche, Zimmer, Lage), Energieausweis (nur wenn noch keiner besteht), den Anbieter als Kontakt und das
        Hauptszenario (Kaufpreis, Provision, Miete, Hausgeld). Vorangekreuzt ist nur, was heute leer ist; weicht ein
        Vorschlag von einem vorhandenen Wert ab, entscheiden Sie bewusst. Hat sich inzwischen etwas geändert, wird nichts
        übernommen – bitte neu laden. Übernommene und verworfene Vorschläge bleiben mit Datum und Person sichtbar.
      </p>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <strong>Exposé hochladen oder teilen:</strong> Unter Kaufkandidaten „Aus Exposé anlegen“ (Datei oder Eintrag aus
          dem Eingang), im Eingang „Als Kaufkandidat“ oder am Kandidaten „Exposé hochladen“. Danach „Exposé auslesen“: Die
          KI liest die Angaben aus (nur dieses Dokument geht an sie, wie bei Abrechnungen). Nach etwa einer Minute steht der
          Vorschlag bereit.
        </li>
        <li>
          <strong>Assistent über MCP:</strong> Ein KI-Assistent mit Schreib-Key kann ein Exposé selbst lesen und das
          Ergebnis mit <code>create_exposevorschlag</code> eintragen – am Kandidaten oder als neuer Kandidat „Zu prüfen“.
          Solche Vorschläge sind als „von Assistent oder Programm eingetragen – bitte prüfen“ gekennzeichnet.
        </li>
        <li>
          <strong>Anzeige abrufen:</strong> Mit hinterlegtem Link ruft „Anzeige abrufen“ die Seite einmal ab und legt den
          Text (bzw. das PDF) als Exposé ab. Die App nennt sich dabei ehrlich, beachtet die robots.txt der Seite, ruft nur
          öffentliche https-Adressen ab und versucht nichts, wenn die Seite ablehnt. <strong>Große Portale lehnen das meist
          ab</strong> – dann die Anzeige im Browser als PDF speichern und hochladen oder vom Handy teilen. Je Kandidat höchstens
          ein Abruf alle 10 Minuten.
        </li>
      </ul>
      <p>
        <strong>Ortsübliche Vergleichsmiete:</strong> Am Wohnobjekt (Vorgabe für alle Einheiten) bzw. abweichend an einer
        Einheit tragen Sie die Spanne je m² ein – von Hand oder per KI aus einem hochgeladenen <strong>Mietspiegel</strong>
        („Vergleichsmiete vorschlagen“ am Dokument; die KI bekommt Ort, Baujahr, Fläche, Zimmer und Lage der Einheit, keine
        Angaben zu Personen). Dazu am Objekt die Schalter „Mietpreisbremse gilt hier“ und „abgesenkte Kappungsgrenze 15 %“ –
        ob sie gelten, legt die Verordnung Ihres Landes fest.
      </p>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <strong>Im Kaufrechner (Vermietung):</strong> Gruppe „Miete im Vergleich“ – geplante Miete je m² gegenüber der
          Spanne; mit Mietpreisbremse die zulässige Miete bei Neuvermietung (Vergleichsmiete + 10 %, höhere Vormiete bleibt
          erlaubt; nicht bei Erstbezug nach dem 1.10.2014 oder nach umfassender Modernisierung) und eine Warnung, wenn die
          geplante Miete darüber liegt. Gerechnet wird mit dem Mittelwert, ohne ihn mit dem Oberwert der Spanne (dann kann die
          tatsächliche Grenze niedriger liegen). Die nötige Miete zeigt, ob sie innerhalb der zulässigen liegt.
        </li>
        <li>
          <strong>Vermietet gekauft:</strong> Höchstens + 20 % (bzw. 15 %) in drei Jahren und nie über die Vergleichsmiete;
          der Rechner zeigt die Erhöhungsrunden und ab wann die nötige Miete erreichbar wäre. Die erste Erhöhung geht frühestens
          15 Monate nach Beginn bzw. der letzten Erhöhung.
        </li>
        <li>
          <strong>An der Einheit im Bestand:</strong> Karte „Miete im Vergleich“ mit der heutigen Kaltmiete je m² gegenüber der
          Spanne und möglichen Erhöhungen.
        </li>
      </ul>
      <p className="text-gedaempft">
        Alles ist ein Überschlag mit Ihren Angaben – keine Rechtsberatung. Am Handy steht unten eine schmale Leiste mit
        Monatsrate, Überschuss und nötiger Miete; ein Tipp springt zum Ergebnis.
      </p>
    </>
  ),
};
