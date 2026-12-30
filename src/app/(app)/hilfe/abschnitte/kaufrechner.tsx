// Hilfe-Abschnitt „Kaufkandidaten und Kaufrechner“ (Paket „kaufrechner“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Kaufrechner: HilfeAbschnitt = {
  id: "kaufrechner",
  gruppe: "finanzen",
  titel: "Kaufkandidaten und Kaufrechner",
  kurz: "Objekte vor dem Kauf prüfen: Finanzierung, Laufzeit, Rendite, nötige Miete, höchster Kaufpreis – für Vermietung und Eigennutzung.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Unter <strong>Kaufkandidaten</strong> legen Sie Objekte an, die Sie prüfen oder kaufen möchten – in einem Schritt mit
        Anschrift, Bundesland, Baujahr, erster Einheit (Wohnung oder Haus, Fläche, Zimmer), Kaufpreis, Maklerprovision,
        Hausgeld, Miete und einem Link zur Anzeige (nur https; abgerufen wird er nur auf Knopfdruck, siehe „Exposé auslesen und Vergleichsmiete“). Daraus entsteht das Szenario
        „Angebot“ im Kaufrechner. Ein Kandidat ist ein gewöhnliches Wohnobjekt: Dokumente, Fotos, Energieausweis,
        Kontakte (z. B. der Makler) und Aufgaben („Besichtigung am …“) hängen Sie wie gewohnt an.
      </p>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <strong>Status mit einem Klick:</strong> Zu prüfen, Kaufinteresse, Besichtigt, Angebot abgegeben – oder
          <strong> Verwerfen</strong> (mit optionaler Notiz, die mit Datum an die Notiz des Objekts angehängt wird).
        </li>
        <li>
          <strong>Nicht im Bestand:</strong> Kandidaten und verworfene Objekte zählen in keiner Auswertung – nicht in der
          Übersicht, nicht in Finanzen, Steuer-Report und Belegen, und die Adressen ihrer Kontakte holen keine Post aus
          Gmail. Die Listen Wohnobjekte, Einheiten und Mieter zeigen sie über den Filter „Kandidaten“, „Verworfen“ oder
          „Alle“; Auswahllisten beim Zuordnen mit dem Schalter „Auswahl auch mit Kaufkandidaten“. Die Suche findet sie,
          gekennzeichnet.
        </li>
        <li>
          <strong>Kaufrechner:</strong> Reiter am Wohnobjekt – auch für Objekte im Bestand, z. B. für eine
          Anschlussfinanzierung (die Kaltmiete wird dann aus den laufenden Mietverhältnissen vorbelegt). Im Bestand
          erscheinen Kaufrechner, Vorschläge, Besichtigung und Unterlagen als Reiter nur, wenn es dazu schon etwas gibt. Links bzw. oben
          die Annahmen, rechts bzw. unten das Ergebnis; es rechnet beim Tippen mit, gespeichert wird mit „Speichern“.
          Mehrere Szenarien je Objekt, kopierbar; das <strong>Hauptszenario</strong> erscheint in der Liste und im
          Vergleich.
        </li>
        <li>
          <strong>Kauf:</strong> Grunderwerbsteuer mit dem Satz des Bundeslands (Tabelle mit Stand, bitte prüfen; je
          Szenario überschreibbar), Notar und Grundbuch (Vorgabe 2 %), Makler, sonstige Kosten, Renovierung, Anteil Grund
          und Boden (für die Abschreibung).
        </li>
        <li>
          <strong>Finanzierung:</strong> Eigenkapital und bis zu fünf Darlehen mit Sollzins, anfänglicher Tilgung oder
          fester Rate, Zinsbindung, Sondertilgung, tilgungsfreier Anlaufzeit und Anschlusszins (Vorgabe Sollzins + 1
          Prozentpunkt). „Beginn“ mit Monat und Jahr, ohne Angabe gilt dieser Monat. Passt Eigenkapital + Darlehen nicht zu den Gesamtkosten, zeigt der Rechner die Lücke;
          „Darlehen 1 anpassen“ gleicht sie aus. Ergebnis: Monatsrate, schuldenfrei (Monat/Jahr, nach der Zinsbindung mit
          gleicher Rate weiter), Zinsen gesamt, Restschuld je Darlehen, Tilgungsverlauf als Diagramm, Tabelle und CSV.
        </li>
        <li>
          <strong>Vermietung:</strong> Kaufpreisfaktor, Brutto- und Nettomietrendite, Überschuss vor und nach Steuern im
          Monat, steuerliches Ergebnis im ersten Jahr (Miete − Schuldzinsen − Abschreibung − Kosten) mit Ihrem
          Grenzsteuersatz, Eigenkapitalrendite. Die <strong>Umkehrfragen</strong> beantworten, welche Kaltmiete nötig wäre
          und welcher Kaufpreis höchstens passt, damit der Überschuss nicht negativ ist.
        </li>
        <li>
          <strong>Eigennutzung:</strong> monatliche Belastung im Vergleich zur bisherigen Miete, Laufzeit, getilgter Betrag
          nach 10 und 20 Jahren; keine Abschreibung, kein Abzug von Schuldzinsen. Handwerkerleistungen können nach § 35a
          EStG teilweise abziehbar sein.
        </li>
        <li>
          <strong>Stresstest:</strong> Anschlusszins + 2 Prozentpunkte, 3 Monate Leerstand im Jahr, Instandhaltung
          verdoppelt – jeweils mit den wichtigsten Zahlen vorher und nachher.
        </li>
        <li>
          <strong>Vergleich:</strong> die Hauptszenarien aller Kandidaten (oder alle Szenarien eines Objekts)
          nebeneinander; der beste Wert je Zeile ist mit ★ markiert (beim Eigenkapital nicht – weniger ist dort nicht
          einfach besser). Stehen Vermietung und Eigennutzung nebeneinander, weist ein Hinweis darauf hin, dass die
          Kennzahlen nicht vergleichbar sind. Am Handy zum Wischen.
        </li>
        <li>
          <strong>Gekauft – in den Bestand übernehmen:</strong> nur Administratoren bzw. wer das Objekt ändern darf, nur in
          der Web-Oberfläche. Setzt den Status auf Bestand, trägt Kaufpreis und Kaufdatum in die Einheiten ein (nur, wo noch
          keiner steht) und legt die gewählten Darlehen am Objekt an. Danach zählt das Objekt überall mit.
        </li>
      </ul>
      <p>
        Alles ist eine <strong>Überschlagsrechnung</strong> mit Ihren Annahmen – keine Steuer- oder Finanzberatung. Unter
        jeder Ergebnisgruppe steht, wie gerechnet wurde. Assistenten lesen Szenarien samt Ergebnis über MCP
        (<code>get_szenario</code>) und können z. B. die nötige Miete nennen.
      </p>
    </>
  ),
};
