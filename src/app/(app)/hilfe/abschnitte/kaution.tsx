// Hilfe-Abschnitt „Kaution“ (Paket „kaution“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Kaution: HilfeAbschnitt = {
  id: "kaution",
  gruppe: "mieter",
  titel: "Kaution",
  kurz: "Vereinbarter Betrag, Raten, Anlage, Zinsen, Einbehalte und die Abrechnung der Kaution beim Auszug.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        <strong>Angaben und Eingänge.</strong> Den vereinbarten Betrag tragen Sie am Mietverhältnis ein (Bearbeiten). Im
        Reiter <strong>Geld</strong> unter <strong>Kaution</strong> halten Sie die Art fest (Sparbuch oder Kautionskonto, Bürgschaft, bar oder
        sonstige) mit Bank und Konto, und unter <strong>Bewegung erfassen</strong> jede Einzahlung des Mieters,
        Zinsgutschriften, Einbehalte und die Rückzahlung. Die Kaution ist <strong>kein Mietertrag</strong>: Ihre Bewegungen
        sind keine Buchungen, zählen nicht im Mietkonto und nicht im Steuer-Report.
      </p>
      <p>
        <strong>Raten.</strong> Der Mieter darf die Kaution in drei gleichen monatlichen Teilen zahlen: den ersten zu Beginn
        des Mietverhältnisses, die weiteren mit den beiden folgenden Mieten (§ 551 Abs. 2 BGB). Die App zeigt die drei Raten
        mit Fälligkeit (wie die Miete am dritten Werktag) und meldet nach der Schonfrist des Mietkontos, wenn die Kaution
        nicht vollständig eingegangen ist. Erreicht der fehlende Teil die zweifache Kaltmiete, steht ein Hinweis auf § 569
        Abs. 2a BGB dabei – was daraus folgt, lassen Sie bitte rechtlich prüfen. Übersteigt der vereinbarte Betrag das
        Dreifache der Kaltmiete der ersten Mietstufe (§ 551 Abs. 1 BGB), weist die App ebenfalls darauf hin. Bei einer
        Bürgschaft gibt es keine Raten.
      </p>
      <p>
        <strong>Abrechnen beim Auszug.</strong> Ist ein Ende eingetragen, führt <strong>Kaution abrechnen</strong> durch die
        Abrechnung: Zinsen bis heute, Einbehalte – vorgeschlagen werden offene Miete und offene Nachzahlungen aus versendeten
        Nebenkostenabrechnungen laut Mietkonto; Mängel aus dem Auszugsprotokoll erscheinen nur als Erinnerung, einen Betrag
        tragen Sie selbst ein; für die noch ausstehende Nebenkostenabrechnung können Sie einen vorläufigen Betrag einbehalten
        (angemessen, bitte prüfen). Auf Wunsch entsteht zu einem Einbehalt die passende Einnahme am Mietverhältnis: offene
        Miete als „Miete“, eine Nachzahlung als „Nebenkosten-Abrechnung“ (beides gleicht das Mietkonto aus), Schäden als
        „Sonstige“ (steuerrelevant; die steuerliche Behandlung bitte prüfen). Die App erzeugt das Schreiben{" "}
        <strong>Abrechnung der Mietkaution</strong> als PDF und legt es als Dokument am Mietverhältnis ab (nicht für Mieter
        freigegeben). Die Bankverbindung des Mieters geben Sie nur für das Schreiben ein; sie wird nicht gespeichert. Die
        Rückzahlung kann gleich als Bewegung erfasst werden, sonst später mit <strong>Rückzahlung erfassen</strong>.
      </p>
      <p>
        <strong>Status.</strong> „offen“ bis zur Abrechnung, „abgerechnet“ solange noch ein Guthaben oder ein vorläufiger
        Einbehalt besteht, „zurückgezahlt“ danach. Das Schreiben ist dafür nicht nötig: Ist das Mietverhältnis beendet und das
        Guthaben nach einer Rückzahlung oder einem Einbehalt 0, gilt die Kaution von selbst als zurückgezahlt. Liegt die Nebenkostenabrechnung vor, entfernen Sie den vorläufigen
        Einbehalt, erfassen den tatsächlichen Betrag als Einbehalt „Nachzahlung“ und den Rest als Rückzahlung.
      </p>
      <p>
        <strong>Als erledigt markieren.</strong> Für Kautionen, die nie erfasst oder bar zurückgegeben wurden, gibt es nach
        dem Mietende den Knopf <strong>Als erledigt markieren</strong> mit Datum und kurzer Begründung. Es entsteht kein
        Schreiben; der Hinweis auf die Abrechnung und die Erinnerung entfallen. Steht noch ein Guthaben in der App, bleibt es
        sichtbar. Die Markierung steht im Verlauf der Bewegungen und lässt sich jederzeit zurücknehmen.
      </p>
      <p>
        <strong>Fristen.</strong> Nach dem Ende des Mietverhältnisses erinnert die App unter „Was steht an“, solange die
        Kaution weder abgerechnet noch zurückgezahlt oder als erledigt markiert ist. Ersatzansprüche wegen Veränderungen oder Verschlechterungen der Mietsache verjähren
        sechs Monate nach der Rückgabe (§ 548 BGB); als Rückgabe nimmt die App das Datum des abgeschlossenen
        Auszugsprotokolls, sonst das Mietende. Eine feste Frist für die Rückzahlung der Kaution nennt die App nicht.
      </p>
      <p className="text-gedaempft">
        Muster ohne Rechtsberatung: Das Schreiben ist ein eigener Mustertext der App; prüfen Sie es vor dem Versand.
        Assistenten können über die Schnittstelle Bewegungen erfassen und den Stand lesen; das Schreiben erzeugt nur ein
        Mensch hier in der App.
      </p>
    </>
  ),
};
